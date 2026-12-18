import { test } from "node:test";
import assert from "node:assert/strict";

const { applyOps, emptySpec, OpError } = await import("../lib/spec");
const { TEMPLATES } = await import("../lib/templates");
const { cartTotal, guessColumns, parseAmount, parsePosCsv, PosError, productsFromTable, saleRows, simulateDay, simRows } = await import("../lib/pos");
const { DemoAgent } = await import("../lib/agent/demo");

const fixed = new Date("2026-12-18T10:00:00+03:00");
const cafe = () => applyOps(emptySpec(), TEMPLATES[0].build(fixed));
const regOf = (spec: any) => spec.components.find((c: any) => c.type === "register");
const tableOf = (spec: any, id: string) => spec.components.find((c: any) => c.id === id);

test("kasa: sepet satıra dönüşür, tutar = adet × fiyat, ciro kutusu güncellenir", () => {
  let spec = cafe();
  const reg = regOf(spec);
  const cart = { p2: 2, p3: 3 }; // 2 latte, 3 çay
  assert.equal(cartTotal(reg.props, cart), 2 * 115 + 3 * 25);
  const rows = saleRows(reg.props, cart, fixed);
  assert.deepEqual(rows, [{ urun: "Latte", tutar: 230, adet: 2 }, { urun: "Çay", tutar: 75, adet: 3 }]);
  const t = tableOf(spec, reg.props.tableId);
  spec = applyOps(spec, [{ op: "update", id: t.id, props: { rows: [...t.props.rows, ...rows] } }]);
  assert.equal(tableOf(spec, t.id).props.rows.length, 6);
});

test("kasa: şema bağları doğrular (tablo, tutar sayı, ürün listesi)", () => {
  const spec = cafe();
  const t = spec.components.find((c) => c.type === "table")!;
  const base = { title: "K", tableId: t.id, productColumn: "urun", amountColumn: "tutar", products: [{ name: "Çay", price: 25 }] };
  assert.throws(() => applyOps(spec, [{ op: "add", type: "register", props: { ...base, tableId: "yok" } }]), OpError);
  assert.throws(() => applyOps(spec, [{ op: "add", type: "register", props: { ...base, amountColumn: "urun" } }]), OpError);
  assert.throws(() => applyOps(spec, [{ op: "add", type: "register", props: { ...base, products: [] } }]), OpError);
  assert.throws(() => applyOps(spec, [{ op: "add", type: "register", props: { ...base, products: [{ name: "x", price: -5 }] } }]), OpError);
  // tablo silinince kasa da kalkar
  const after = applyOps(spec, [{ op: "remove", id: regOf(spec).props.tableId }]);
  assert.equal(regOf(after), undefined);
});

test("kasa: tablodan ürün ve birim fiyat çıkarılır; sohbetten kurulur ve ürün eklenir", async () => {
  const base = cafe();
  const spec = applyOps(base, [{ op: "remove", id: regOf(base).id }]);
  const t = spec.components.find((c) => c.type === "table")! as any;
  const map = guessColumns(t.props.columns)!;
  assert.deepEqual(map, { productColumn: "urun", qtyColumn: "adet", amountColumn: "tutar", dateColumn: undefined });
  assert.deepEqual(productsFromTable(t, map).map((p) => [p.name, p.price]), [["Filtre kahve", 90], ["Latte", 115], ["Çay", 25], ["Kurabiye", 60]]);

  const profile = { accepted: {}, rejected: {}, suggestionLevel: 0 as const };
  let s = spec;
  const run = async (m: string) => { const o = await new DemoAgent().run({ spec: s, message: m, history: [], profile, maxProposals: 0 }); s = applyOps(s, o.changes.map((c) => c.op)); return o; };
  await run("Kasa ekle");
  assert.equal(regOf(s).props.products.length, 4);
  await run("Kasaya ürün ekle: simit 20, ayran 30");
  assert.deepEqual(regOf(s).props.products.slice(-2).map((p: any) => [p.name, p.price]), [["Simit", 20], ["Ayran", 30]]);

  let empty = emptySpec();
  const o = await new DemoAgent().run({ spec: empty, message: "Bir yazar kasa istiyorum", history: [], profile, maxProposals: 0 });
  empty = applyOps(empty, o.changes.map((c) => c.op));
  assert.deepEqual(empty.components.map((c) => c.type), ["table", "register"]);
});

test("POS CSV: Türkçe ve İngilizce başlıklar, ; ve , ayraçlar, TR sayı biçimi; bozuk satır atlanır", () => {
  const reg = regOf(cafe()).props;
  const tr = "Tarih;Ürün Adı;Miktar;Birim Fiyat;Tutar\n18.12.2026;Latte;2;115,00;230,00\n18.12.2026;\"Sandviç; tavuklu\";1;140;140\n18.12.2026;;1;10;10\n18.12.2026;Çay;3;25;75";
  assert.throws(() => parsePosCsv("Tarih;Kod\n1;2", reg), PosError);
  const head = parsePosCsv(tr.replace("Ürün Adı", "Ürün"), reg);
  assert.equal(head.rows.length, 3);
  assert.equal(head.skipped, 1);
  assert.deepEqual(head.rows[1], { urun: "Sandviç; tavuklu", tutar: 140, adet: 1 });
  const en = "date,product,qty,price\n2026-12-18,Latte,2,115\n2026-12-18,Tea,1,25.5";
  assert.deepEqual(parsePosCsv(en, reg).rows.map((r) => r.tutar), [230, 25.5]);
  assert.equal(parseAmount("1.234,50"), 1234.5);
  assert.equal(parseAmount("1,234.50"), 1234.5);
  assert.equal(parseAmount("₺1.234"), 1234);
  assert.equal(parseAmount("abc"), null);
});

test("gün simülasyonu: tekrarlanabilir, saat sıralı, tutarlar fiyatla tutarlı", () => {
  const c0 = cafe();
  const reg = regOf(c0).props;
  const a = simulateDay(reg.products, 42), b = simulateDay(reg.products, 42);
  assert.deepEqual(a, b, "aynı tohum aynı gün");
  assert.equal(a.length, 12);
  assert.deepEqual([...a].sort((x, y) => x.at.localeCompare(y.at)), a);
  for (const s of a) assert.equal(s.amount, reg.products.find((p: any) => p.id === s.productId).price * s.qty);
  const rows = simRows(reg, a);
  const spec = applyOps(c0, [{ op: "update", id: reg.tableId, props: { rows } }]);
  assert.equal(tableOf(spec, reg.tableId).props.rows.length, 12);
});
