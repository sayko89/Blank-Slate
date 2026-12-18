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
  /** Hedef tarihe geri sayım. showProgress: başlangıçtan hedefe ilerleme çubuğu. */
  countdown: { title: string; target: string; start: string; showProgress: boolean };
  /** Bir şehrin saati (IANA saat dilimi). */
  clock: { title: string; timeZone: string };
  /** Open-Meteo'dan anlık hava durumu (anahtar gerekmez). */
  weather: { city: string; latitude?: number; longitude?: number };
  /** Dış bağlantı (yalnızca http/https). */
  link: { title: string; url: string; note: string };
  /** Kasa: ürün düğmeleri ve sepet; satış bağlı tabloya satır olarak yazılır. */
  register: {
    title: string;
    tableId: string;
    productColumn: string;
    qtyColumn?: string;
    amountColumn: string;
    dateColumn?: string;
    products: { id: string; name: string; price: number }[];
  };
}

/** Izgara konumu: 12 sütunlu tuvalde x,y (sütun/satır), w,h (genişlik/yükseklik). */
export interface Layout { x: number; y: number; w: number; h: number }
export const GRID_COLS = 12;

export type ComponentType = keyof ComponentPropsMap;
export const COMPONENT_TYPES = [
  "heading", "text", "note", "checklist", "table", "form", "stat", "chart", "divider",
  "countdown", "clock", "weather", "link", "register",
] as const satisfies readonly ComponentType[];

export type CanvasComponent = {
  [K in ComponentType]: { id: string; type: K; props: ComponentPropsMap[K]; layout?: Layout };
}[ComponentType];

/** Her türün varsayılan ve en küçük boyutu (sütun × satır). */
export const SIZES: Record<ComponentType, { w: number; h: number; minW: number; minH: number }> = {
  heading: { w: 12, h: 2, minW: 3, minH: 1 },
  text: { w: 6, h: 3, minW: 2, minH: 1 },
  note: { w: 4, h: 2, minW: 2, minH: 1 },
  checklist: { w: 4, h: 5, minW: 3, minH: 2 },
  table: { w: 8, h: 6, minW: 4, minH: 3 },
  form: { w: 4, h: 5, minW: 3, minH: 3 },
  stat: { w: 3, h: 2, minW: 2, minH: 2 },
  chart: { w: 6, h: 4, minW: 3, minH: 2 },
  divider: { w: 12, h: 1, minW: 2, minH: 1 },
  countdown: { w: 4, h: 3, minW: 3, minH: 2 },
  clock: { w: 3, h: 2, minW: 2, minH: 2 },
  weather: { w: 4, h: 3, minW: 3, minH: 2 },
  link: { w: 3, h: 2, minW: 2, minH: 1 },
  register: { w: 4, h: 9, minW: 3, minH: 6 },
};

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
  | { op: "add"; type: ComponentType; props: unknown; afterId?: string | null; id?: string; layout?: Partial<Layout> }
  | { op: "update"; id: string; props: unknown }
  | { op: "remove"; id: string }
  | { op: "move"; id: string; layout: Partial<Layout> }
  | { op: "theme"; accent: Accent };

export const TYPE_LABELS: Record<ComponentType, string> = {
  heading: "başlık", text: "metin", note: "not", checklist: "yapılacaklar listesi",
  table: "tablo", form: "form", stat: "özet sayı", chart: "grafik", divider: "ayraç",
  countdown: "geri sayım", clock: "saat", weather: "hava durumu", link: "bağlantı", register: "kasa",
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
    case "countdown": {
      const target = isoDate(p.target ?? p.date ?? p.until);
      if (!target) throw new OpError("Geri sayım için geçerli bir hedef tarih gerekiyor (ör. 2027-01-15T09:00).");
      const start = isoDate(p.start) ?? new Date().toISOString();
      return { title: str(p.title, "Geri sayım", 120), target, start, showProgress: p.showProgress === true } as ComponentPropsMap[K];
    }
    case "clock": {
      const tz = str(p.timeZone ?? p.timezone, "Europe/Istanbul", 60);
      if (!validTimeZone(tz)) throw new OpError(`Bilinmeyen saat dilimi: ${tz}. Örnek: Europe/Istanbul, Asia/Seoul`);
      return { title: str(p.title, "Saat", 80), timeZone: tz } as ComponentPropsMap[K];
    }
    case "weather": {
      const city = str(p.city, "", 80).trim();
      if (!city) throw new OpError("Hava durumu için bir şehir adı gerekiyor.");
      const out: ComponentPropsMap["weather"] = { city };
      const lat = num(p.latitude), lon = num(p.longitude);
      if (lat !== undefined && lon !== undefined && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) { out.latitude = lat; out.longitude = lon; }
      return out as ComponentPropsMap[K];
    }
    case "link": {
      const url = safeUrl(p.url);
      if (!url) throw new OpError("Bağlantı yalnızca http:// ya da https:// ile başlayan bir adres olabilir.");
      return { title: str(p.title, new URL(url).hostname, 80), url, note: str(p.note, "", 200) } as ComponentPropsMap[K];
    }
    case "register": {
      const seen = new Set<string>();
      const products = (Array.isArray(p.products) ? p.products : []).slice(0, 24).flatMap((raw, i) => {
        const o = obj(raw);
        const name = str(o.name ?? o.label, "", 40).trim();
        const price = num(o.price);
        if (!name || price === undefined || price < 0 || price > 1_000_000) return [];
        let id = str(o.id, "", 20) || `p${i + 1}`;
        while (seen.has(id)) id += "_";
        seen.add(id);
        return [{ id, name, price: Math.round(price * 100) / 100 }];
      });
      if (!products.length) throw new OpError("Kasada en az bir ürün ve fiyatı olmalı.");
      const out: ComponentPropsMap["register"] = {
        title: str(p.title, "Kasa", 60),
        tableId: str(p.tableId, ""),
        productColumn: str(p.productColumn, ""),
        amountColumn: str(p.amountColumn, ""),
        products,
      };
      if (p.qtyColumn) out.qtyColumn = str(p.qtyColumn);
      if (p.dateColumn) out.dateColumn = str(p.dateColumn);
      return out as ComponentPropsMap[K];
    }
  }
  throw new Error(`Bilinmeyen bileşen türü: ${String(type)}`);
}

function isoDate(v: unknown): string | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  return y >= 1970 && y <= 2200 ? d.toISOString() : null;
}

function validTimeZone(tz: string) {
  try { new Intl.DateTimeFormat("tr-TR", { timeZone: tz }); return true; } catch { return false; }
}

/** Yalnızca http/https; javascript:, data: vb. reddedilir. */
export function safeUrl(v: unknown): string | null {
  if (typeof v !== "string") return null;
  let s = v.trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch { return null; }
}

// ---------- ızgara yerleşimi ----------

const overlaps = (a: Layout, b: Layout) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function clampLayout(type: ComponentType, l: Partial<Layout>, base?: Layout): Layout {
  const sz = SIZES[type];
  const int = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : d);
  const w = Math.min(GRID_COLS, Math.max(sz.minW, int(l.w, base?.w ?? sz.w)));
  const h = Math.min(16, Math.max(sz.minH, int(l.h, base?.h ?? sz.h)));
  const x = Math.min(GRID_COLS - w, Math.max(0, int(l.x, base?.x ?? 0)));
  const y = Math.min(400, Math.max(0, int(l.y, base?.y ?? 0)));
  return { x, y, w, h };
}

/** w×h boyutundaki kutu için en üstteki boş yer. */
export function firstFree(placed: Layout[], w: number, h: number): Layout {
  for (let y = 0; y < 500; y++) {
    for (let x = 0; x + w <= GRID_COLS; x++) {
      const cand = { x, y, w, h };
      if (!placed.some((p) => overlaps(p, cand))) return cand;
    }
  }
  return { x: 0, y: 500, w, h };
}

/** Sabit kutuyla çakışan kutuları aşağı iter (yalnızca aşağı; kullanıcının yerleştirdiği yerler korunur). */
export function resolveCollisions(components: CanvasComponent[], fixedId: string): CanvasComponent[] {
  const fixed = components.find((c) => c.id === fixedId)!;
  const placed: Layout[] = [fixed.layout!];
  const others = components.filter((c) => c.id !== fixedId).sort((a, b) => a.layout!.y - b.layout!.y || a.layout!.x - b.layout!.x);
  const moved = new Map<string, Layout>();
  for (const o of others) {
    const l = { ...o.layout! };
    for (let guard = 0; guard < 200; guard++) {
      const hit = placed.filter((p) => overlaps(p, l));
      if (!hit.length) break;
      l.y = Math.max(...hit.map((p) => p.y + p.h));
    }
    placed.push(l);
    if (l.y !== o.layout!.y) moved.set(o.id, l);
  }
  return components.map((c) => (moved.has(c.id) ? ({ ...c, layout: moved.get(c.id)! } as CanvasComponent) : c));
}

/** Eski kayıtlarda (konumsuz) bileşenlere sırayla yer açar. Konumu olanlara dokunmaz. */
export function ensureLayouts(spec: CanvasSpec): CanvasSpec {
  if (spec.components.every((c) => c.layout)) return spec;
  const placed: Layout[] = spec.components.filter((c) => c.layout).map((c) => c.layout!);
  const components = spec.components.map((c) => {
    if (c.layout) return c;
    const sz = SIZES[c.type] ?? { w: 6, h: 3 };
    const l = firstFree(placed, sz.w, sz.h);
    placed.push(l);
    return { ...c, layout: l } as CanvasComponent;
  });
  return { ...spec, components };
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
  const components = [...ensureLayouts(spec).components];
  if (op.op === "add") {
    if (!isComponentType(op.type)) throw new OpError(`Bilinmeyen bileşen türü: ${String(op.type)}`);
    if (components.length >= 40) throw new OpError("Tuvalde en fazla 40 kutu olabilir.");
    const id = op.id && !components.some((c) => c.id === op.id) ? op.id : newId();
    const sz = SIZES[op.type];
    let layout: Layout;
    const anchor = op.afterId && op.afterId !== START ? components.find((c) => c.id === op.afterId) : undefined;
    if (op.layout && (op.layout.x !== undefined || op.layout.y !== undefined)) layout = clampLayout(op.type, op.layout);
    else if (op.afterId === START) layout = clampLayout(op.type, { x: 0, y: 0, w: op.layout?.w, h: op.layout?.h });
    else if (anchor) layout = clampLayout(op.type, { x: anchor.layout!.x, y: anchor.layout!.y + anchor.layout!.h, w: op.layout?.w, h: op.layout?.h });
    else {
      const w = clampLayout(op.type, op.layout ?? {}).w, h = clampLayout(op.type, op.layout ?? {}).h;
      layout = firstFree(components.map((c) => c.layout!), w ?? sz.w, h ?? sz.h);
    }
    const comp = { id, type: op.type, props: normProps(op.type, op.props), layout } as CanvasComponent;
    checkRefs(comp, components);
    // sıra: okuma düzeni (y, x) — erişilebilirlik ve mobil görünüm bunu kullanır
    components.push(comp);
    return { components: sortByPosition(resolveCollisions(components, id)) };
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
  if (op.op === "move") {
    components[idx] = { ...cur, layout: clampLayout(cur.type, op.layout, cur.layout) } as CanvasComponent;
    return { components: sortByPosition(resolveCollisions(components, cur.id)) };
  }
  const props = normProps(cur.type, op.props, cur.props as never);
  // tablo sütunu değiştiyse mevcut satırları yeni sütunlara uyarla
  const next = { ...cur, props } as CanvasComponent;
  checkRefs(next, components);
  components[idx] = next;
  return { components };
}

function checkRefs(comp: CanvasComponent, all: CanvasComponent[]) {
  if (comp.type !== "form" && comp.type !== "chart" && comp.type !== "stat" && comp.type !== "register") return;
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
  if (comp.type === "register") {
    const col = (k: string | undefined) => (k ? t.props.columns.find((c) => c.key === k) : undefined);
    const prod = col(comp.props.productColumn), amt = col(comp.props.amountColumn);
    if (!prod || !amt || amt.type !== "number") throw new OpError(`Kasanın ürün ve tutar sütunları tabloda olmalı (tutar sayı). Geçerli sütunlar: ${keys.join(", ")}`);
    if (comp.props.qtyColumn && col(comp.props.qtyColumn)?.type !== "number") throw new OpError("Kasanın adet sütunu tabloda sayı türünde olmalı.");
    if (comp.props.dateColumn && col(comp.props.dateColumn)?.type !== "date") throw new OpError("Kasanın tarih sütunu tabloda tarih türünde olmalı.");
  }
  if (comp.type === "stat" && comp.props.column && !keys.includes(comp.props.column))
    throw new OpError(`Özet sütunu tabloda yok. Geçerli sütunlar: ${keys.join(", ")}`);
}

function sortByPosition(cs: CanvasComponent[]) {
  return [...cs].sort((a, b) => a.layout!.y - b.layout!.y || a.layout!.x - b.layout!.x);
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
  const name = c ? TYPE_LABELS[c.type] : "kutu";
  if (op.op === "move") {
    const before = c?.layout;
    const resized = before && ((op.layout.w ?? before.w) !== before.w || (op.layout.h ?? before.h) !== before.h);
    return `${name} ${resized ? "yeniden boyutlandırıldı" : "taşındı"}`;
  }
  return op.op === "remove" ? `${name} silindi` : `${name} güncellendi`;
}
