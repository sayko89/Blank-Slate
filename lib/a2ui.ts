// A2UI (Agent-to-UI, https://a2ui.org) v1.0 uyumluluğu.
//
// Blank State'in tuvali zaten A2UI'nin ilkesine göre kurulu: model HTML üretmez, kataloğumuzdaki
// bileşenlerden seçip özelliklerini doldurur. Bu dosya aynı tuvali standart A2UI mesajlarına çevirir
// (dışa aktarma) ve A2UI mesajlarından geri kurar (içe aktarma). Böylece:
//   - Tuval, A2UI destekleyen başka bir istemcide (ör. kendi kataloğumuzu yükleyen bir renderer) çizilebilir.
//   - A2UI üreten bir ajanın çıktısı, aynı doğrulamadan (spec.ts) geçerek Blank State tuvaline alınabilir.
//
// Eşleme kuralları (A2UI v1.0):
//   - Her mesaj {"version":"1.0", <tek anahtar>} biçimindedir.
//   - Bileşenler düz bir liste (adjacency list): {id, component, ...özellikler}. Kök bileşenin id'si "root".
//   - Değişen veri (tablo satırları, liste maddeleri) bileşenin içine gömülmez; veri modeline yazılır ve
//     {"@path": "/tables/<id>/rows"} ile bağlanır.
//   - Kataloğumuz özel bir A2UI kataloğudur: CATALOG_ID ve a2uiCatalog().
import {
  ACCENTS, applyOps, COMPONENT_TYPES, isAccent,
  type CanvasComponent, type CanvasSpec, type ComponentType, type Layout, type Op,
} from "./spec";

export const A2UI_VERSION = "1.0";
export const CATALOG_ID = "https://blankstate-eta.vercel.app/a2ui/catalog.json";

/** Blank State bileşen türü → A2UI bileşen adı (UAX #31 uyumlu, PascalCase). */
export const A2UI_NAMES: Record<ComponentType, string> = {
  heading: "Heading", text: "Paragraph", note: "Note", checklist: "Checklist", table: "DataTable",
  form: "EntryForm", stat: "Stat", chart: "BarChart", divider: "Divider", countdown: "Countdown",
  clock: "Clock", weather: "Weather", link: "LinkCard", register: "CashRegister",
};
const FROM_NAME = Object.fromEntries(Object.entries(A2UI_NAMES).map(([k, v]) => [v, k])) as Record<string, ComponentType>;

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Bound = { "@path": string };
export type A2UIComponent = { id: string; component: string; [prop: string]: unknown };
export type A2UIMessage =
  | { version: string; createSurface: { surfaceId: string; catalogId?: string; components?: A2UIComponent[]; dataModel?: Record<string, unknown> } }
  | { version: string; updateComponents: { surfaceId: string; components: A2UIComponent[] } }
  | { version: string; updateDataModel: { surfaceId: string; path?: string; value: unknown } }
  | { version: string; deleteSurface: { surfaceId: string } };

const bind = (path: string): Bound => ({ "@path": path });
const isBound = (v: unknown): v is Bound => !!v && typeof v === "object" && typeof (v as Bound)["@path"] === "string";

// ---------------------------------------------------------------- dışa aktarma

/** Tek bir tuval kutusunu A2UI bileşenine çevirir; değişken veriyi veri modeline yazar. */
function toComponent(c: CanvasComponent, data: { tables: Record<string, unknown>; checklists: Record<string, unknown> }): A2UIComponent {
  const base = { id: c.id, component: A2UI_NAMES[c.type], layout: c.layout } as A2UIComponent;
  switch (c.type) {
    case "table":
      data.tables[c.id] = { rows: c.props.rows };
      return { ...base, title: c.props.title, columns: c.props.columns, rows: bind(`/tables/${c.id}/rows`) };
    case "checklist":
      data.checklists[c.id] = { items: c.props.items };
      return { ...base, title: c.props.title, items: bind(`/checklists/${c.id}/items`) };
    case "form":
      return { ...base, title: c.props.title, table: c.props.tableId, submitLabel: c.props.submitLabel };
    case "chart":
      return { ...base, title: c.props.title, table: c.props.tableId, labelColumn: c.props.labelColumn, valueColumn: c.props.valueColumn };
    case "register": {
      const { tableId, ...rest } = c.props;
      return { ...base, ...rest, table: tableId };
    }
    case "stat": {
      const { tableId, agg, ...rest } = c.props;
      return { ...base, ...rest, ...(tableId ? { table: tableId } : {}), ...(agg ? { aggregate: agg } : {}) };
    }
    default:
      return { ...base, ...(c.props as object) };
  }
}

/** Tuvali A2UI v1.0 mesaj akışına çevirir: createSurface → updateDataModel → updateComponents. */
export function toA2UI(spec: CanvasSpec, surfaceId = "blank-state"): A2UIMessage[] {
  const data = { tables: {} as Record<string, unknown>, checklists: {} as Record<string, unknown> };
  const components = spec.components.map((c) => toComponent(c, data));
  const root: A2UIComponent = { id: "root", component: "Board", columns: 12, children: spec.components.map((c) => c.id), ...(spec.accent ? { accent: spec.accent } : {}) };
  return [
    { version: A2UI_VERSION, createSurface: { surfaceId, catalogId: CATALOG_ID } },
    { version: A2UI_VERSION, updateDataModel: { surfaceId, path: "/", value: data } },
    { version: A2UI_VERSION, updateComponents: { surfaceId, components: [root, ...components] } },
  ];
}

/** JSON Lines (her satır bir mesaj): A2UI'nin akış biçimi. */
export const toA2UIJsonl = (spec: CanvasSpec, surfaceId?: string) =>
  toA2UI(spec, surfaceId).map((m) => JSON.stringify(m)).join("\n") + "\n";

// ---------------------------------------------------------------- içe aktarma

export class A2UIError extends Error {}

function pointerGet(model: unknown, path: string): unknown {
  if (path === "/" || path === "") return model;
  let cur: unknown = model;
  for (const raw of path.replace(/^\//, "").split("/")) {
    const key = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (cur == null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

function pointerSet(model: Record<string, unknown>, path: string | undefined, value: unknown): Record<string, unknown> {
  if (!path || path === "/") return (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const keys = path.replace(/^\//, "").split("/").map((k) => k.replace(/~1/g, "/").replace(/~0/g, "~"));
  const root = structuredClone(model);
  let cur: Record<string, unknown> = root;
  keys.slice(0, -1).forEach((k) => {
    if (!cur[k] || typeof cur[k] !== "object") cur[k] = {};
    cur = cur[k] as Record<string, unknown>;
  });
  const last = keys[keys.length - 1];
  if (value === null) delete cur[last]; else cur[last] = value;
  return root;
}

const resolve = (v: unknown, model: unknown) => (isBound(v) ? pointerGet(model, v["@path"]) : v);

/** A2UI bileşenini Blank State "add" işlemine çevirir. Doğrulamayı spec.ts yapar. */
function toOp(a: A2UIComponent, model: unknown): Op {
  const type = FROM_NAME[a.component];
  if (!type || !COMPONENT_TYPES.includes(type)) throw new A2UIError(`Katalogda olmayan bileşen: ${a.component}`);
  const { id, component: _c, layout, table, aggregate, ...rest } = a as A2UIComponent & { layout?: Partial<Layout>; table?: string; aggregate?: string };
  void _c;
  const props: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rest)) props[k] = resolve(v, model);
  if (table !== undefined) props.tableId = table;
  if (aggregate !== undefined) props.agg = aggregate;
  return { op: "add", id, type, props, ...(layout ? { layout } : {}) };
}

/**
 * A2UI mesajlarını (dizi ya da JSONL) Blank State tuvaline çevirir. Yalnızca bu kataloğu kabul eder;
 * her kutu spec.ts doğrulamasından geçer (bilinmeyen tür, kırık tablo bağı, güvensiz bağlantı reddedilir).
 */
export function fromA2UI(input: A2UIMessage[] | string, surfaceId?: string): CanvasSpec {
  let messages: A2UIMessage[];
  try {
    messages = typeof input === "string"
      ? input.split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l))
      : input;
  } catch {
    throw new A2UIError("A2UI içeriği okunamadı: her satır geçerli bir JSON nesnesi olmalı.");
  }
  if (!Array.isArray(messages) || messages.length === 0) throw new A2UIError("A2UI mesajı bulunamadı.");

  let sid = surfaceId;
  let catalog: string | undefined;
  const comps = new Map<string, A2UIComponent>();
  let model: Record<string, unknown> = {};

  for (const m of messages) {
    if (!m || typeof m !== "object") throw new A2UIError("Geçersiz A2UI mesajı.");
    if (m.version !== A2UI_VERSION) throw new A2UIError(`Desteklenen A2UI sürümü ${A2UI_VERSION}; gelen: ${String(m.version)}.`);
    const body = ("createSurface" in m && m.createSurface) || ("updateComponents" in m && m.updateComponents)
      || ("updateDataModel" in m && m.updateDataModel) || ("deleteSurface" in m && m.deleteSurface);
    if (!body) throw new A2UIError("Bilinmeyen A2UI mesaj türü.");
    sid ??= body.surfaceId;
    if (body.surfaceId !== sid) continue; // başka bir yüzeye ait

    if ("createSurface" in m) {
      catalog = m.createSurface.catalogId;
      if (m.createSurface.dataModel) model = structuredClone(m.createSurface.dataModel);
      for (const c of m.createSurface.components ?? []) comps.set(c.id, c);
    } else if ("updateDataModel" in m) {
      model = pointerSet(model, m.updateDataModel.path, m.updateDataModel.value);
    } else if ("updateComponents" in m) {
      for (const c of m.updateComponents.components) {
        if (!c || typeof c.id !== "string" || typeof c.component !== "string") throw new A2UIError("Bileşenin id ve component alanları zorunlu.");
        comps.set(c.id, { ...(comps.get(c.id) ?? {}), ...c });
      }
    } else if ("deleteSurface" in m) {
      comps.clear(); model = {};
    }
  }

  if (catalog !== CATALOG_ID) throw new A2UIError(`Bu tuval yalnızca Blank State kataloğunu (${CATALOG_ID}) çizebilir.`);
  const root = comps.get("root");
  if (!root || root.component !== "Board") throw new A2UIError("Kök bileşen (id: \"root\", component: \"Board\") eksik.");
  const children = Array.isArray(root.children) ? (root.children as string[]) : [];

  // Bağlı tablolar önce eklenmeli: grafik, özet ve form tabloya referans verir.
  const order = [...children].sort((a, b) => Number(comps.get(b)?.component === "DataTable") - Number(comps.get(a)?.component === "DataTable"));
  const ops: Op[] = order.map((id) => {
    const c = comps.get(id);
    if (!c) throw new A2UIError(`Kökün çocuğu tanımlı değil: ${id}`);
    return toOp(c, model);
  });
  if (isAccent(root.accent)) ops.push({ op: "theme", accent: root.accent });

  const spec = applyOps({ components: [] }, ops);
  // Görünen sırayı kökteki sıraya geri getir.
  const pos = new Map(children.map((id, i) => [id, i]));
  spec.components.sort((a, b) => (pos.get(a.id) ?? 0) - (pos.get(b.id) ?? 0));
  return spec;
}

// ---------------------------------------------------------------- katalog

const str = { type: "string" } as const;
const num = { type: "number" } as const;
const bool = { type: "boolean" } as const;
const pathRef = { $ref: "#/$defs/DataBinding" } as const;

function comp(name: string, description: string, props: Record<string, Json | object>, required: string[] = []) {
  return {
    type: "object",
    description,
    properties: { component: { const: name }, id: str, layout: { $ref: "#/$defs/GridLayout" }, ...props },
    required: ["component", "id", ...required],
    additionalProperties: false,
  };
}

/** Blank State'in özel A2UI v1.0 kataloğu (JSON Schema). public/a2ui/catalog.json bundan üretilir. */
export function a2uiCatalog() {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: CATALOG_ID,
    catalogId: CATALOG_ID,
    protocolVersion: A2UI_VERSION,
    title: "Blank State kataloğu",
    description: "Kullanıcının niyetinden kurulan, 12 sütunlu ızgaraya sabitlenen tuval kutuları.",
    instructions: "Kök bileşen Board'dur (id: root). Her kutu layout {x,y,w,h} ile 12 sütunlu ızgaraya yerleşir. Tablo satırları ve liste maddeleri veri modelinde tutulur ve @path ile bağlanır. Grafik, özet, form ve kasa bir DataTable'a id ile bağlanır.",
    components: {
      Board: comp("Board", "Tuvalin kendisi: çocuklarını 12 sütunlu ızgarada çizer.", {
        columns: { const: 12 }, children: { type: "array", items: str },
        accent: { type: "string", enum: Object.keys(ACCENTS) },
      }, ["children"]),
      Heading: comp("Heading", "Başlık", { text: str, level: { enum: [1, 2] } }, ["text"]),
      Paragraph: comp("Paragraph", "Düz metin", { text: str }, ["text"]),
      Note: comp("Note", "Renkli not kutusu", { text: str, tone: { enum: ["info", "warning", "success"] } }, ["text"]),
      Checklist: comp("Checklist", "İşaretlenebilir maddeler", {
        title: str,
        items: { oneOf: [pathRef, { type: "array", items: { type: "object", properties: { id: str, text: str, done: bool }, required: ["id", "text", "done"] } }] },
      }, ["items"]),
      DataTable: comp("DataTable", "Satır eklenip silinebilen tablo", {
        title: str,
        columns: { type: "array", items: { type: "object", properties: { key: str, label: str, type: { enum: ["text", "number", "date"] } }, required: ["key", "label", "type"] } },
        rows: { oneOf: [pathRef, { type: "array", items: { type: "object" } }] },
      }, ["columns", "rows"]),
      EntryForm: comp("EntryForm", "Bir DataTable'a satır ekleyen form", { title: str, table: str, submitLabel: str }, ["table"]),
      Stat: comp("Stat", "Tablodan hesaplanan özet sayı; limit aşılınca uyarır", {
        label: str, table: str, column: str, aggregate: { enum: ["sum", "count", "avg"] }, value: num, unit: str, limit: num,
      }, ["label"]),
      BarChart: comp("BarChart", "Bir DataTable'dan çubuk grafik", { title: str, table: str, labelColumn: str, valueColumn: str }, ["table", "labelColumn", "valueColumn"]),
      Divider: comp("Divider", "Ayırıcı çizgi", {}),
      Countdown: comp("Countdown", "Hedef tarihe geri sayım", { title: str, target: { type: "string", format: "date-time" }, start: { type: "string", format: "date-time" }, showProgress: bool }, ["target"]),
      Clock: comp("Clock", "Bir saat dilimindeki saat", { title: str, timeZone: str }, ["timeZone"]),
      Weather: comp("Weather", "Open-Meteo ile anlık hava durumu", { city: str, latitude: num, longitude: num }, ["city"]),
      CashRegister: comp("CashRegister", "Kasa: ürün düğmeleri ve sepet; satış bağlı DataTable'a satır olarak yazılır", {
        title: str, table: str, productColumn: str, qtyColumn: str, amountColumn: str, dateColumn: str,
        products: { type: "array", maxItems: 24, items: { type: "object", properties: { id: str, name: str, price: { type: "number", minimum: 0 } }, required: ["name", "price"] } },
      }, ["table", "productColumn", "amountColumn", "products"]),
      LinkCard: comp("LinkCard", "Dış bağlantı (yalnızca http/https)", { title: str, url: { type: "string", format: "uri", pattern: "^https?://" }, note: str }, ["url"]),
    },
    $defs: {
      DataBinding: { type: "object", properties: { "@path": str }, required: ["@path"], additionalProperties: false },
      GridLayout: {
        type: "object",
        properties: { x: { type: "integer", minimum: 0, maximum: 11 }, y: { type: "integer", minimum: 0 }, w: { type: "integer", minimum: 1, maximum: 12 }, h: { type: "integer", minimum: 1 } },
        required: ["x", "y", "w", "h"],
      },
    },
  };
}
