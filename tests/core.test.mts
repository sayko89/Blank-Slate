import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { mkdtempSync } from "node:fs";

process.env.BLANK_STATE_DATA_DIR = mkdtempSync(path.join(os.tmpdir(), "blankstate-test-"));

const { setStore } = await import("../lib/store");
const { FileStore } = await import("../lib/store-file");
setStore(new FileStore());
const { applyOp, applyOps, chartSeries, computeStat, emptySpec, OpError, START } = await import("../lib/spec");
const { DemoAgent } = await import("../lib/agent/demo");
const service = await import("../lib/service");

test("spec: geçersiz tür ve kırık referans reddedilir", () => {
  const s = emptySpec();
  assert.throws(() => applyOp(s, { op: "add", type: "script" as never, props: {} }), OpError);
  assert.throws(() => applyOp(s, { op: "add", type: "chart", props: { tableId: "yok" } }), OpError);
  assert.throws(() => applyOp(s, { op: "remove", id: "yok" }), OpError);
});

test("spec: LLM'den gelen kirli props normalize edilir", () => {
  const s = applyOp(emptySpec(), {
    op: "add", id: "t", type: "table",
    props: { title: 42, columns: ["Ürün Adı", { label: "Fiyat", type: "number" }], rows: [{ urun_adi: "Çay", fiyat: "12,5" }] },
  });
  const t = s.components[0];
  assert.equal(t.type, "table");
  if (t.type !== "table") return;
  assert.equal(t.props.title, "42");
  assert.deepEqual(t.props.columns.map((c) => c.key), ["urun_adi", "fiyat"]);
  assert.equal(t.props.rows[0].fiyat, 12.5);
});

test("spec: grafik ve özet tablodan hesaplanır, tablo silinince bağlılar da gider", () => {
  let s = applyOps(emptySpec(), [
    { op: "add", id: "t", type: "table", props: { columns: [{ key: "kategori", label: "Kategori" }, { key: "tutar", label: "Tutar", type: "number" }], rows: [{ kategori: "A", tutar: 5 }, { kategori: "B", tutar: 3 }, { kategori: "A", tutar: 2 }] } },
    { op: "add", id: "c", type: "chart", props: { tableId: "t", labelColumn: "kategori", valueColumn: "tutar" } },
    { op: "add", id: "s", type: "stat", props: { tableId: "t", column: "tutar", agg: "sum" }, afterId: START },
  ]);
  assert.equal(s.components[0].id, "s");
  assert.deepEqual(chartSeries((s.components.find((c) => c.id === "c") as any).props, s), [{ label: "A", value: 7 }, { label: "B", value: 3 }]);
  assert.equal(computeStat((s.components[0] as any).props, s), 10);
  s = applyOp(s, { op: "remove", id: "t" });
  assert.equal(s.components.length, 0);
});

test("demo ajanı: harcama isteği tablo kurar ve uygulanabilir öneriler getirir", async () => {
  const out = await new DemoAgent().run({ spec: emptySpec(), message: "Aylık harcamalarımı takip etmek istiyorum", history: [], profile: { accepted: {}, rejected: {}, suggestionLevel: 2 }, maxProposals: 3 });
  const spec = applyOps(emptySpec(), out.changes.map((c) => c.op));
  assert.ok(spec.components.some((c) => c.type === "table"));
  assert.equal(out.proposals.length, 3);
  for (const p of out.proposals) assert.doesNotThrow(() => applyOps(spec, p.ops));
});

test("demo ajanı: belirsiz istekte değişiklik yapmaz, seçenek sunar", async () => {
  const out = await new DemoAgent().run({ spec: emptySpec(), message: "kedimin mama düzeni", history: [], profile: { accepted: {}, rejected: {}, suggestionLevel: 2 }, maxProposals: 3 });
  assert.equal(out.changes.length, 0);
  assert.equal(out.proposals.length, 3);
});

test("demo ajanı: iki kez reddedilen tür bir daha önerilmez", async () => {
  const out = await new DemoAgent().run({ spec: emptySpec(), message: "harcamalar", history: [], profile: { accepted: {}, rejected: { form: 2 }, suggestionLevel: 2 }, maxProposals: 3 });
  assert.ok(!out.proposals.some((p) => p.ops.some((o) => o.op === "add" && o.type === "form")));
});

test("servis: niyet önce önizleme olur; Hayır kaybolur, Evet kaydeder (Z3, Z4)", async () => {
  const uid = "u_z4"; const agent = new DemoAgent();
  let st = await service.chat(uid, "Final sınavıma geri sayım koy: 15 Ocak 09:00", agent);
  assert.equal(st.spec.components.length, 0, "önizleme kaydedilmemeli");
  assert.equal(st.proposals.at(-1)!.source, "intent");
  assert.match(st.messages.at(-1)!.text, /Saklayayım mı\?/);
  st = await service.respondToProposal(uid, st.proposals.at(-1)!.id, "dismiss");
  assert.equal(st.spec.components.length, 0, "Hayır denince kutu kaybolmalı");
  assert.equal(st.profile.rejected.countdown, 1);

  st = await service.chat(uid, "Final sınavıma geri sayım koy: 15 Ocak 09:00", agent);
  st = await service.respondToProposal(uid, st.proposals.at(-1)!.id, "accept");
  const cd = st.spec.components.find((c) => c.type === "countdown")!;
  assert.ok(cd && cd.layout, "Evet denince kutu konumuyla kaydedilmeli");
  assert.equal(st.versions.length, 2);

  st = await service.chat(uid, "İstanbul hava durumu", agent);
  st = await service.chat(uid, "evet", agent);
  assert.ok(st.spec.components.some((c) => c.type === "weather"), "sohbette 'evet' de kaydetmeli");
  st = await service.undo(uid);
  assert.ok(!st.spec.components.some((c) => c.type === "weather"));
});

test("servis: var olan kutu yeni istekle iyileştirilir ve silinir (Z6)", async () => {
  const uid = "u_z6"; const agent = new DemoAgent();
  let st = await service.chat(uid, "yılbaşına geri sayım", agent);
  st = await service.chat(uid, "evet", agent);
  st = await service.chat(uid, "geri sayıma ilerleme çubuğu ekle", agent);
  assert.equal(st.proposals.at(-1)!.ops[0].op, "update");
  assert.match(st.messages.at(-1)!.text, /Değişikliği saklayayım mı\?/);
  st = await service.chat(uid, "evet", agent);
  const cd = st.spec.components.find((c) => c.type === "countdown")!;
  assert.equal(cd.type === "countdown" && cd.props.showProgress, true);
  st = await service.chat(uid, "geri sayımı sil", agent);
  assert.match(st.messages.at(-1)!.text, /Silinsin mi\?/);
  st = await service.chat(uid, "evet", agent);
  assert.equal(st.spec.components.length, 0);
});

test("servis: taşıma ve boyutlandırma kalıcıdır (Z5, Z7)", async () => {
  const uid = "u_z5"; const agent = new DemoAgent();
  await service.chat(uid, "not: hocaya mail at", agent);
  let st = await service.chat(uid, "evet", agent);
  const note = st.spec.components.find((c) => c.type === "note")!;
  await service.userEdit(uid, [{ op: "move", id: note.id, layout: { x: 5, y: 3, w: 6, h: 3 } }], "not taşındı");
  st = await service.getState(uid); // yeniden okuma = sayfayı yenileme
  assert.deepEqual(st.spec.components.find((c) => c.id === note.id)!.layout, { x: 5, y: 3, w: 6, h: 3 });
});

test("servis: kullanıcı düzenlemesi sürüm ve günlük kaydı oluşturur", async () => {
  const uid = "u_edit";
  await service.chat(uid, "yapılacaklar: süt al, fatura öde, spor", new DemoAgent());
  let st = await service.chat(uid, "evet", new DemoAgent());
  const list = st.spec.components.find((c) => c.type === "checklist")!;
  assert.equal(list.type === "checklist" && list.props.items.length, 3);
  if (list.type !== "checklist") return;
  const items = list.props.items.map((i, n) => (n === 0 ? { ...i, done: true } : i));
  st = await service.userEdit(uid, [{ op: "update", id: list.id, props: { items } }], "Madde işaretlendi");
  assert.equal(st.log.at(-1)!.actor, "user");
  assert.equal((st.spec.components.find((c) => c.id === list.id) as any).props.items[0].done, true);
});

test("claude ajanı: araç çağrılarını doğrular, hatayı modele geri bildirir", async () => {
  const { ClaudeAgent } = await import("../lib/agent/claude");
  const calls: any[] = [];
  const replies = [
    { stop_reason: "tool_use", content: [
      { type: "tool_use", id: "a", name: "add_component", input: { id: "h", type: "table", props: { title: "Satışlar", columns: [{ key: "urun", label: "Ürün" }, { key: "tutar", label: "Tutar", type: "number" }] }, reason: "satış takibi" } },
      { type: "tool_use", id: "b", name: "add_component", input: { type: "chart", props: { tableId: "h", labelColumn: "yok", valueColumn: "tutar" }, reason: "x" } },
    ] },
    { stop_reason: "tool_use", content: [
      { type: "tool_use", id: "c", name: "propose", input: { title: "Grafik ekleyeyim mi?", description: "d", changes: [{ op: "add", type: "chart", props: { tableId: "h", labelColumn: "urun", valueColumn: "tutar" } }] } },
    ] },
    { stop_reason: "end_turn", content: [{ type: "text", text: "Satış tablonu kurdum." }] },
  ];
  const fake = { messages: { create: async (req: any) => { calls.push(structuredClone(req)); return replies.shift(); } } } as any;
  const out = await new ClaudeAgent("x", fake).run({ spec: emptySpec(), message: "satışlarımı takip et", history: [], profile: { accepted: {}, rejected: {}, suggestionLevel: 2 }, maxProposals: 3 });
  assert.equal(out.changes.length, 1, "geçersiz grafik uygulanmamalı");
  assert.equal(out.proposals.length, 1);
  assert.equal(out.reply, "Satış tablonu kurdum.");
  const toolResults = calls[1].messages.at(-1).content;
  assert.match(toolResults[1].content, /Hata: Grafik sütunları tabloda yok/);
  assert.equal(toolResults[1].is_error, true);
});

test("supabase deposu: RPC çağrıları gizli anahtarla yapılır, e-posta çakışması tanınır", async () => {
  const { SupabaseStore } = await import("../lib/store-supabase");
  const users: any[] = []; const canvases = new Map<string, any>(); const calls: string[] = [];
  const fake = (async (url: string, init: any) => {
    const fn = new URL(url).pathname.split("/").pop()!; const a = JSON.parse(init.body); calls.push(fn);
    assert.equal(init.headers.apikey, "sb_publishable_x");
    assert.equal(init.headers.Authorization, undefined, "publishable anahtar Bearer olarak gönderilmez");
    const json = (b: unknown, status = 200) => new Response(status === 204 || b === null ? null : JSON.stringify(b), { status });
    if (a.p_secret !== "gizli") return json({ code: "42501", message: "yetkisiz" }, 403);
    switch (fn) {
      case "bs_create_user": {
        if (users.some((x) => x.email === a.p_email.toLowerCase())) return json({ code: "23505" }, 409);
        const row = { id: a.p_id, email: a.p_email.toLowerCase(), name: a.p_name, password_hash: a.p_password_hash, created_at: "x" };
        users.push(row); return json([row]);
      }
      case "bs_user_by_email": return json(users.filter((x) => x.email === a.p_email.toLowerCase()));
      case "bs_user_by_id": return json(users.filter((x) => x.id === a.p_id));
      case "bs_get_canvas": return json(canvases.get(a.p_user_id) ?? null);
      case "bs_save_canvas": canvases.set(a.p_user_id, a.p_state); return json(null, 204);
    }
    return json({}, 404);
  }) as unknown as typeof fetch;

  const s = new SupabaseStore("https://ornek.supabase.co/", "sb_publishable_x", "gizli", fake);
  const u = await s.createUser({ email: "Ayse@Ornek.com", name: "Ayşe", passwordHash: "h" });
  assert.equal(u.email, "ayse@ornek.com");
  await assert.rejects(s.createUser({ email: "ayse@ornek.com", name: "x", passwordHash: "h" }), /EMAIL_TAKEN/);
  assert.equal((await s.findUserByEmail("AYSE@ornek.com"))?.id, u.id);
  assert.equal((await s.getCanvas(u.id)).spec.components.length, 0);
  const fresh = await s.getCanvas(u.id);
  await s.saveCanvas({ ...fresh, spec: { components: [{ id: "h", type: "heading", props: { text: "Selam", level: 1 } }] } });
  assert.equal((await s.getCanvas(u.id)).spec.components.length, 1);
  const wrong = new SupabaseStore("https://ornek.supabase.co", "sb_publishable_x", "yanlis", fake);
  await assert.rejects(wrong.findUserById(u.id), /403/);
});
