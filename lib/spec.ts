// Sayfanın tek gerçek kaynağı: bildirimsel JSON şablon (spec).
// AI asla HTML/JS üretmez; yalnızca bu şablon üzerinde işlem (op) önerir.
// Her işlem burada doğrulanır, bu yüzden model hatalı bir şey üretse bile sayfa bozulmaz.

export type ColumnType = "text" | "number" | "date";
export interface Column { key: string; label: string; type: ColumnType }
export type Row = { id: string } & Record<string, string | number>;
export interface ChecklistItem { id: string; text: string; done: boolean }

export interface ComponentPropsMap {
  heading: { text: string; level: 1 | 2 };
  text: { text: string };
  note: { text: string; tone: "info" | "warning" | "success" };
  checklist: { title: string; items: ChecklistItem[] };
  table: { title: string; columns: Column[]; rows: Row[] };
  form: { title: string; tableId: string; submitLabel: string };
  stat: {
    label: string;
    tableId?: string;
    column?: string;
    agg?: "sum" | "count" | "avg";
    value?: number;
    unit?: string;
    limit?: number;
  };
  chart: { title: string; tableId: string; labelColumn: string; valueColumn: string };
  divider: Record<string, never>;
}

export type ComponentType = keyof ComponentPropsMap;
export const COMPONENT_TYPES = [
  "heading", "text", "note", "checklist", "table", "form", "stat", "chart", "divider",
] as const satisfies readonly ComponentType[];

export type CanvasComponent = {
  [K in ComponentType]: { id: string; type: K; props: ComponentPropsMap[K] };
}[ComponentType];

/** Tuvalin boya rengi (paletten seçilir). Grafik, özet çubuğu, başlık fırça çizgisi bu rengi kullanır. */
export const ACCENTS = {
  yesil: { label: "Yeşil", hex: "#2e7d4f" },
  mavi: { label: "Mavi", hex: "#1f4e9c" },
  turkuaz: { label: "Turkuaz", hex: "#17807e" },
  sari: { label: "Sarı", hex: "#c99400" },
  pembe: { label: "Pembe", hex: "#c84b73" },
  kirmizi: { label: "Kırmızı", hex: "#b8322a" },
  mor: { label: "Mor", hex: "#6b4aa0" },
  siyah: { label: "Siyah", hex: "#23262b" },
} as const;
export type Accent = keyof typeof ACCENTS;
export const isAccent = (a: unknown): a is Accent => typeof a === "string" && a in ACCENTS;

export interface CanvasSpec { components: CanvasComponent[]; accent?: Accent }

export type Op =
  | { op: "add"; type: ComponentType; props: unknown; afterId?: string | null; id?: string }
  | { op: "update"; id: string; props: unknown }
  | { op: "remove"; id: string }
  | { op: "theme"; accent: Accent };

export const TYPE_LABELS: Record<ComponentType, string> = {
  heading: "başlık", text: "metin", note: "not", checklist: "yapılacaklar listesi",
  table: "tablo", form: "form", stat: "özet sayı", chart: "grafik", divider: "ayraç",
};

/** afterId olarak verilirse bileşen sayfanın en başına eklenir. */
export const START = "__start__";

export function emptySpec(): CanvasSpec {
  return { components: [] };
}

let counter = 0;
export function newId(prefix = "c"): string {
  counter = (counter + 1) % 1e6;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

// ---------- normalization (defensive: input may come from an LLM) ----------

const str = (v: unknown, fallback = "", max = 2000): string =>
  typeof v === "string" ? v.slice(0, max) : typeof v === "number" ? String(v) : fallback;
const num = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) ? n : undefined;
};
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const slug = (s: string) =>
  s.toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s")
    .replace(/ö/g, "o").replace(/ç/g, "c").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "alan";

function normColumns(v: unknown): Column[] {
  const arr = Array.isArray(v) ? v : [];
  const seen = new Set<string>();
  const cols: Column[] = [];
  for (const raw of arr.slice(0, 12)) {
    const c = typeof raw === "string" ? { label: raw } : obj(raw);
    const label = str(c.label ?? c.key, "Alan", 60);
    let key = slug(str(c.key, label, 40));
    while (seen.has(key)) key += "_";
    seen.add(key);
    const type: ColumnType = c.type === "number" || c.type === "date" ? c.type : "text";
    cols.push({ key, label, type });
  }
  return cols.length ? cols : [{ key: "ad", label: "Ad", type: "text" }];
}

export function normRow(raw: unknown, columns: Column[]): Row {
  const r = obj(raw);
  const row: Row = { id: str(r.id, "") || newId("r") };
  for (const c of columns) {
    const v = r[c.key] ?? r[c.label];
    if (c.type === "number") row[c.key] = num(v) ?? 0;
    else row[c.key] = str(v, "", 300);
  }
  return row;
}

function normProps<K extends ComponentType>(type: K, raw: unknown, prev?: ComponentPropsMap[K]): ComponentPropsMap[K] {
  // update ops send partial props; merge over previous
  const p = { ...(prev as object | undefined), ...obj(raw) } as Record<string, unknown>;
  switch (type) {
    case "heading":
      return { text: str(p.text, "Başlık", 200), level: p.level === 2 ? 2 : 1 } as ComponentPropsMap[K];
    case "text":
      return { text: str(p.text, "") } as ComponentPropsMap[K];
    case "note": {
      const tone = p.tone === "warning" || p.tone === "success" ? p.tone : "info";
      return { text: str(p.text, ""), tone } as ComponentPropsMap[K];
    }
    case "checklist": {
      const items = (Array.isArray(p.items) ? p.items : []).slice(0, 200).map((it) => {
        const o = typeof it === "string" ? { text: it } : obj(it);
        return { id: str(o.id, "") || newId("i"), text: str(o.text, "", 300), done: o.done === true };
      });
      return { title: str(p.title, "Yapılacaklar", 120), items } as ComponentPropsMap[K];
    }
    case "table": {
      const columns = normColumns(p.columns);
      const rows = (Array.isArray(p.rows) ? p.rows : []).slice(0, 500).map((r) => normRow(r, columns));
      return { title: str(p.title, "Tablo", 120), columns, rows } as ComponentPropsMap[K];
    }
    case "form":
      return {
        title: str(p.title, "Yeni kayıt", 120),
        tableId: str(p.tableId, ""),
        submitLabel: str(p.submitLabel, "Kaydet", 40),
      } as ComponentPropsMap[K];
    case "stat": {
      const agg = p.agg === "count" || p.agg === "avg" ? p.agg : p.agg === "sum" ? "sum" : undefined;
      const out: ComponentPropsMap["stat"] = { label: str(p.label, "Toplam", 80) };
      if (p.tableId) out.tableId = str(p.tableId);
      if (p.column) out.column = str(p.column);
      if (agg) out.agg = agg;
      const value = num(p.value); if (value !== undefined) out.value = value;
      if (p.unit) out.unit = str(p.unit, "", 12);
      const limit = num(p.limit); if (limit !== undefined) out.limit = limit;
      return out as ComponentPropsMap[K];
    }
    case "chart":
      return {
        title: str(p.title, "Grafik", 120),
        tableId: str(p.tableId, ""),
        labelColumn: str(p.labelColumn, ""),
        valueColumn: str(p.valueColumn, ""),
      } as ComponentPropsMap[K];
    case "divider":
      return {} as ComponentPropsMap[K];
  }
  throw new Error(`Bilinmeyen bileşen türü: ${String(type)}`);
}

export function isComponentType(t: unknown): t is ComponentType {
  return typeof t === "string" && (COMPONENT_TYPES as readonly string[]).includes(t);
}

export class OpError extends Error {}

/** Applies one op to a spec, returning a new spec. Throws OpError with a human-readable message. */
export function applyOp(spec: CanvasSpec, op: Op): CanvasSpec {
  if (op.op === "theme") {
    if (!isAccent(op.accent)) throw new OpError(`Bilinmeyen renk: ${String(op.accent)}. Seçenekler: ${Object.keys(ACCENTS).join(", ")}`);
    return { ...spec, accent: op.accent };
  }
  const withAccent = (s: CanvasSpec): CanvasSpec => (spec.accent ? { ...s, accent: spec.accent } : s);
  return withAccent(applyStructural(spec, op));
}

function applyStructural(spec: CanvasSpec, op: Exclude<Op, { op: "theme" }>): CanvasSpec {
  const components = [...spec.components];
  if (op.op === "add") {
    if (!isComponentType(op.type)) throw new OpError(`Bilinmeyen bileşen türü: ${String(op.type)}`);
    if (components.length >= 40) throw new OpError("Sayfada en fazla 40 bileşen olabilir.");
    const id = op.id && !components.some((c) => c.id === op.id) ? op.id : newId();
    const comp = { id, type: op.type, props: normProps(op.type, op.props) } as CanvasComponent;
    checkRefs(comp, components);
    const idx = op.afterId === START ? -1 : op.afterId ? components.findIndex((c) => c.id === op.afterId) : -2;
    if (idx >= -1) components.splice(idx + 1, 0, comp);
    else components.push(comp);
    return { components };
  }
  const idx = components.findIndex((c) => c.id === op.id);
  if (idx < 0) throw new OpError(`Bu kimlikle bir bileşen yok: ${op.id}`);
  if (op.op === "remove") {
    const removed = components[idx];
    components.splice(idx, 1);
    // Bağlı bileşenleri (grafik, form, özet) de kaldır ki kırık referans kalmasın.
    if (removed.type === "table") {
      return { components: components.filter((c) => !("tableId" in c.props) || c.props.tableId !== removed.id) };
    }
    return { components };
  }
  const cur = components[idx];
  const props = normProps(cur.type, op.props, cur.props as never);
  // tablo sütunu değiştiyse mevcut satırları yeni sütunlara uyarla
  const next = { ...cur, props } as CanvasComponent;
  checkRefs(next, components);
  components[idx] = next;
  return { components };
}

function checkRefs(comp: CanvasComponent, all: CanvasComponent[]) {
  if (comp.type !== "form" && comp.type !== "chart" && comp.type !== "stat") return;
  const tableId = comp.props.tableId;
  if (!tableId) {
    if (comp.type === "stat") return; // sabit değerli özet
    throw new OpError(`${TYPE_LABELS[comp.type]} bir tabloya bağlanmalı (tableId).`);
  }
  const t = all.find((c) => c.id === tableId);
  if (!t || t.type !== "table") throw new OpError(`tableId geçerli bir tabloyu göstermiyor: ${tableId}`);
  const keys = t.props.columns.map((c) => c.key);
  if (comp.type === "chart") {
    if (!keys.includes(comp.props.labelColumn) || !keys.includes(comp.props.valueColumn))
      throw new OpError(`Grafik sütunları tabloda yok. Geçerli sütunlar: ${keys.join(", ")}`);
  }
  if (comp.type === "stat" && comp.props.column && !keys.includes(comp.props.column))
    throw new OpError(`Özet sütunu tabloda yok. Geçerli sütunlar: ${keys.join(", ")}`);
}

/** Applies ops in order; all-or-nothing. */
export function applyOps(spec: CanvasSpec, ops: Op[]): CanvasSpec {
  return ops.reduce(applyOp, spec);
}

// ---------- derived values (shared by UI and agent) ----------

export function computeStat(p: ComponentPropsMap["stat"], spec: CanvasSpec): number | null {
  if (!p.tableId) return p.value ?? null;
  const t = spec.components.find((c) => c.id === p.tableId);
  if (!t || t.type !== "table") return null;
  const rows = t.props.rows;
  if (p.agg === "count" || !p.column) return rows.length;
  const vals = rows.map((r) => Number(r[p.column!])).filter((n) => Number.isFinite(n));
  if (!vals.length) return 0;
  const sum = vals.reduce((a, b) => a + b, 0);
  return p.agg === "avg" ? sum / vals.length : sum;
}

export function chartSeries(p: ComponentPropsMap["chart"], spec: CanvasSpec): { label: string; value: number }[] {
  const t = spec.components.find((c) => c.id === p.tableId);
  if (!t || t.type !== "table") return [];
  const map = new Map<string, number>();
  for (const r of t.props.rows) {
    const label = String(r[p.labelColumn] ?? "").trim() || "Diğer";
    const v = Number(r[p.valueColumn]);
    map.set(label, (map.get(label) ?? 0) + (Number.isFinite(v) ? v : 0));
  }
  return [...map].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

/** Short human description of an op, for the decision log. */
export function describeOp(op: Op, spec: CanvasSpec): string {
  if (op.op === "theme") return `Tuvalin rengi ${ACCENTS[op.accent]?.label.toLocaleLowerCase("tr") ?? op.accent} yapıldı`;
  if (op.op === "add") {
    const title = obj(op.props).title ?? obj(op.props).text ?? obj(op.props).label;
    return `${TYPE_LABELS[op.type] ?? op.type} eklendi${title ? `: “${str(title, "", 60)}”` : ""}`;
  }
  const c = spec.components.find((x) => x.id === op.id);
  const name = c ? TYPE_LABELS[c.type] : "bileşen";
  return op.op === "remove" ? `${name} kaldırıldı` : `${name} güncellendi`;
}
