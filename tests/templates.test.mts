import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.BLANK_STATE_DATA_DIR = mkdtempSync(join(tmpdir(), "bs-tpl-"));
const { setStore } = await import("../lib/store");
const { FileStore } = await import("../lib/store-file");
setStore(new FileStore());
const { applyOps, emptySpec, COMPONENT_TYPES } = await import("../lib/spec");
const { TEMPLATES, matchTemplate, templateMessage } = await import("../lib/templates");

const overlaps = (a: any, b: any) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test("şablonlar: her biri boş tuvale şemaya uygun, çakışmasız ve ızgara içinde kurulur", () => {
  assert.deepEqual(TEMPLATES.map((t) => t.id), ["kafe", "klinik", "kulup"]);
  for (const t of TEMPLATES) {
    const spec = applyOps(emptySpec(), t.build(new Date("2026-12-18T10:00:00+03:00")));
    assert.ok(spec.components.length >= 5, `${t.id}: en az 5 kutu`);
    for (const c of spec.components) {
      assert.ok(COMPONENT_TYPES.includes(c.type));
      assert.ok(c.layout!.x >= 0 && c.layout!.x + c.layout!.w <= 12, `${t.id}: ${c.type} ızgara dışında`);
    }
    const ls = spec.components.map((c) => c.layout!);
    for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) assert.ok(!overlaps(ls[i], ls[j]), `${t.id}: kutular çakışıyor`);
    // Grafik, özet ve form gerçekten tabloya bağlı
    const tables = new Set(spec.components.filter((c) => c.type === "table").map((c) => c.id));
    for (const c of spec.components) if ("tableId" in c.props && c.props.tableId) assert.ok(tables.has(c.props.tableId), `${t.id}: bağlı tablo yok`);
  }
});

test("şablonlar: sohbetten tanınır, sıradan isteklerle karışmaz", () => {
  assert.equal(matchTemplate("Bir kafe işletiyorum, panel kur")?.id, "kafe");
  assert.equal(matchTemplate("Diş hekimi muayenehanem için başlangıç hazırla")?.id, "klinik");
  assert.equal(matchTemplate("Öğrenci kulübümüzün başkanıyım")?.id, "kulup");
  for (const t of TEMPLATES) assert.equal(matchTemplate(templateMessage(t))?.id, t.id);
  assert.equal(matchTemplate("Kafede kurabiye yedim"), null, "niyet sözcüğü yoksa şablon açılmaz");
  assert.equal(matchTemplate("İstanbul hava durumu"), null);
});

test("şablonlar: önizleme olarak gelir, Evet ile tek seferde saklanır (Z4)", async () => {
  const svc = await import("../lib/service");
  const uid = "u-tpl";
  const s1 = await svc.chat(uid, "Kafe şablonuyla başla");
  const p = s1.proposals.at(-1)!;
  assert.equal(p.source, "intent");
  assert.equal(s1.spec.components.length, 0, "onaydan önce tuval boş kalır");
  assert.match(s1.messages.at(-1)!.text, /Saklayayım mı\?/);
  const s2 = await svc.respondToProposal(uid, p.id, "accept");
  assert.equal(s2.spec.components.length, 6);
});

test("şablon üzerinde sohbetle düzenleme: limit ve yeni sütun", async () => {
  const { DemoAgent } = await import("../lib/agent/demo");
  const profile = { accepted: {}, rejected: {}, suggestionLevel: 0 as const };
  let spec = applyOps(emptySpec(), TEMPLATES[0].build(new Date("2026-12-18T10:00:00+03:00")));
  const run = async (m: string) => { const o = await new DemoAgent().run({ spec, message: m, history: [], profile, maxProposals: 0 }); spec = applyOps(spec, o.changes.map((c) => c.op)); return o; };
  await run("Limiti 15000 yap");
  assert.equal((spec.components.find((c) => c.type === "stat")!.props as any).limit, 15000);
  await run("Satış tablosuna ödeme türü sütunu ekle");
  const sales = spec.components.find((c) => c.type === "table" && (c.props as any).title === "Bugünkü satışlar")!.props as any;
  assert.equal(sales.columns.at(-1).label, "Ödeme türü");
});
