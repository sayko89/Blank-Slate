// Kasa (POS) yardımcıları: sepetten tablo satırı, POS'tan dışa aktarılan CSV'yi okuma ve
// "bir günü canlandır" simülasyonu. Hepsi saf fonksiyon: arayüzden bağımsız test edilir.
import type { CanvasComponent, Column, ComponentPropsMap, Row } from "./spec";

export type Product = ComponentPropsMap["register"]["products"][number];
type Table = Extract<CanvasComponent, { type: "table" }>;
type Register = ComponentPropsMap["register"];

export const MAX_POS_ROWS = 2000;

const lower = (s: string) => s.toLocaleLowerCase("tr-TR").trim();
const isoDay = (d: Date) => new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 10); // Türkiye günü

/** Tablonun sütunlarından kasaya uygun eşlemeyi bulur: ürün (metin), adet (sayı), tutar (sayı). */
export function guessColumns(columns: Column[]) {
  const nums = columns.filter((c) => c.type === "number");
  const texts = columns.filter((c) => c.type === "text");
  const by = (re: RegExp, list: Column[]) => list.find((c) => re.test(lower(c.label)) || re.test(c.key));
  // Tutar sütunu adından tanınmalı: "miktar" gibi bir sayı sütunu yanlışlıkla para sayılmasın.
  const amount = by(/tutar|fiyat|ücret|ucret|toplam|ciro|amount|total|price|tl\b/, nums);
  const qty = by(/adet|miktar|qty|quantity|sayı|sayi/, nums.filter((c) => c !== amount));
  const product = by(/ürün|urun|product|ad|isim|kalem|malzeme|açıklama|aciklama/, texts) ?? texts[0];
  const date = columns.find((c) => c.type === "date");
  return product && amount ? { productColumn: product.key, qtyColumn: qty?.key, amountColumn: amount.key, dateColumn: date?.key } : null;
}

/** Var olan satışlardan ürün ve birim fiyat listesi çıkarır (fiyat = tutar / adet, en sık görülen). */
export function productsFromTable(t: Table, map: { productColumn: string; qtyColumn?: string; amountColumn: string }, limit = 8): Product[] {
  const seen = new Map<string, number[]>();
  for (const r of t.props.rows) {
    const name = String(r[map.productColumn] ?? "").trim();
    const amount = Number(r[map.amountColumn]);
    const qty = map.qtyColumn ? Number(r[map.qtyColumn]) || 1 : 1;
    if (!name || !Number.isFinite(amount) || amount <= 0) continue;
    (seen.get(name) ?? seen.set(name, []).get(name)!).push(Math.round((amount / qty) * 100) / 100);
  }
  return [...seen].slice(0, limit).map(([name, prices], i) => ({ id: `p${i + 1}`, name, price: mode(prices) }));
}

function mode(xs: number[]) {
  const c = new Map<number, number>();
  for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
}

/** Sepeti (ürün kimliği → adet) bağlı tablonun satırlarına çevirir. Aynı ürün tek satır olur. */
export function saleRows(reg: Register, cart: Record<string, number>, now = new Date()): Omit<Row, "id">[] {
  const rows: Omit<Row, "id">[] = [];
  for (const p of reg.products) {
    const qty = Math.floor(cart[p.id] ?? 0);
    if (qty <= 0) continue;
    const row: Record<string, string | number> = { [reg.productColumn]: p.name, [reg.amountColumn]: Math.round(qty * p.price * 100) / 100 };
    if (reg.qtyColumn) row[reg.qtyColumn] = qty;
    if (reg.dateColumn) row[reg.dateColumn] = isoDay(now);
    rows.push(row);
  }
  return rows;
}

export const cartTotal = (reg: Register, cart: Record<string, number>) =>
  Math.round(reg.products.reduce((s, p) => s + (cart[p.id] ?? 0) * p.price, 0) * 100) / 100;

// ---------------------------------------------------------------- POS CSV

const HEADER = {
  product: /^(ürün|urun|ürün adı|urun adi|product|item|ad|isim|kalem|açıklama|aciklama|stok adı|stok adi)$/,
  qty: /^(adet|miktar|qty|quantity|sayı|sayi)$/,
  amount: /^(tutar|toplam|satır toplamı|satir toplami|ciro|amount|total|net tutar|kdv dahil tutar)$/,
  price: /^(fiyat|birim fiyat|unit price|price)$/,
  date: /^(tarih|date|işlem tarihi|islem tarihi|satış tarihi|satis tarihi)$/,
};

/** "1.234,50" (TR), "1,234.50" (EN), "1234.5" ve "₺1.234" gibi yazımları sayıya çevirir. */
export function parseAmount(s: string): number | null {
  let t = s.replace(/[^\d,.-]/g, "");
  if (!t) return null;
  const lastComma = t.lastIndexOf(","), lastDot = t.lastIndexOf(".");
  if (lastComma > lastDot) t = t.replace(/\./g, "").replace(",", ".");
  else if (lastDot > lastComma && lastComma !== -1) t = t.replace(/,/g, "");
  else if (lastComma === -1 && /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function splitCsv(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

function parseDay(s: string): string | null {
  const m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/) ;
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return iso ? iso[0] : null;
}

export class PosError extends Error {}

/**
 * Bir POS/yazar kasa programının dışa aktardığı CSV'yi kasanın bağlı olduğu tablonun satırlarına çevirir.
 * Ayraç (; , sekme) ve Türkçe/İngilizce başlıklar otomatik tanınır. Okunamayan satırlar atlanır ve sayılır.
 */
export function parsePosCsv(text: string, reg: Register): { rows: Omit<Row, "id">[]; skipped: number } {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new PosError("Dosyada başlık satırı ve en az bir satış olmalı.");
  const sep = [";", "\t", ","].map((s) => [s, splitCsv(lines[0], s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const head = splitCsv(lines[0], sep).map(lower);
  const col = (re: RegExp) => head.findIndex((h) => re.test(h));
  const iProduct = col(HEADER.product), iQty = col(HEADER.qty), iAmount = col(HEADER.amount), iPrice = col(HEADER.price), iDate = col(HEADER.date);
  if (iProduct < 0) throw new PosError("Ürün sütunu bulunamadı. Başlıklardan biri “Ürün”, “Ad” ya da “Product” olmalı.");
  if (iAmount < 0 && iPrice < 0) throw new PosError("Tutar sütunu bulunamadı. Başlıklardan biri “Tutar”, “Toplam” ya da “Fiyat” olmalı.");
  if (lines.length - 1 > MAX_POS_ROWS) throw new PosError(`En fazla ${MAX_POS_ROWS} satır aktarılabilir; dosyada ${lines.length - 1} var.`);

  const rows: Omit<Row, "id">[] = [];
  let skipped = 0;
  for (const line of lines.slice(1)) {
    const cells = splitCsv(line, sep);
    const name = (cells[iProduct] ?? "").slice(0, 120);
    const qty = iQty >= 0 ? parseAmount(cells[iQty] ?? "") ?? 1 : 1;
    const amount = iAmount >= 0 ? parseAmount(cells[iAmount] ?? "") : (parseAmount(cells[iPrice] ?? "") ?? NaN) * qty;
    if (!name || amount === null || !Number.isFinite(amount)) { skipped++; continue; }
    const row: Record<string, string | number> = { [reg.productColumn]: name, [reg.amountColumn]: Math.round(amount * 100) / 100 };
    if (reg.qtyColumn) row[reg.qtyColumn] = qty;
    if (reg.dateColumn && iDate >= 0) { const d = parseDay(cells[iDate] ?? ""); if (d) row[reg.dateColumn] = d; }
    rows.push(row);
  }
  if (!rows.length) throw new PosError("Hiçbir satış satırı okunamadı.");
  return { rows, skipped };
}

// ---------------------------------------------------------------- gün simülasyonu

export interface SimSale { at: string; productId: string; name: string; qty: number; amount: number }

/** Basit, tekrarlanabilir rastgele sayı üreteci (mulberry32). */
export function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Bir iş gününü sıkıştırılmış olarak canlandırır: sabah ve öğlen yoğun, öğleden sonra sakin.
 * Ucuz ürünler daha sık satılır. Gerçek veri değildir; kasanın ve bağlı kutuların nasıl çalıştığını göstermek içindir.
 */
export function simulateDay(products: Product[], seed = Date.now(), count = 12): SimSale[] {
  if (!products.length) return [];
  const r = rng(seed);
  const weights = products.map((p) => 1 / Math.sqrt(Math.max(p.price, 1)));
  const sum = weights.reduce((a, b) => a + b, 0);
  const hours = [8, 8, 9, 9, 10, 12, 12, 13, 13, 15, 16, 17, 18, 19];
  const sales: SimSale[] = [];
  for (let i = 0; i < count; i++) {
    let x = r() * sum, k = 0;
    while (x > weights[k] && k < products.length - 1) x -= weights[k++];
    const p = products[k];
    const qty = r() < 0.7 ? 1 : r() < 0.8 ? 2 : 3;
    const h = hours[Math.min(hours.length - 1, Math.floor((i / count) * hours.length))];
    const m = Math.floor(r() * 60);
    sales.push({ at: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`, productId: p.id, name: p.name, qty, amount: Math.round(qty * p.price * 100) / 100 });
  }
  return sales.sort((a, b) => a.at.localeCompare(b.at));
}

/** Simülasyonun satışlarını sepet biçimine (ürün → adet) çevirmeden, satır satır tabloya yazmak için. */
export function simRows(reg: Register, sales: SimSale[], now = new Date()): Omit<Row, "id">[] {
  return sales.map((s) => {
    const row: Record<string, string | number> = { [reg.productColumn]: s.name, [reg.amountColumn]: s.amount };
    if (reg.qtyColumn) row[reg.qtyColumn] = s.qty;
    if (reg.dateColumn) row[reg.dateColumn] = isoDay(now);
    return row;
  });
}
