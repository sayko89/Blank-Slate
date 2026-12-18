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

test("servis: sohbet → öneri kabul → evet ile kabul → geri al akışı", async () => {
  const uid = "u_test";
  const agent = new DemoAgent();
  let st = await service.chat(uid, "kuaför randevularımı yönetmek istiyorum", agent);
  assert.equal(st.versions.length, 2);
  assert.ok(st.proposals.length > 0);

  const first = st.proposals[0];
  st = await service.respondToProposal(uid, first.id, "accept");
  assert.equal(st.versions.length, 3);
  assert.equal(st.profile.accepted[first.ops[0].op === "add" ? first.ops[0].type : "text"], 1);

  const before = st.spec;
  const pending = st.proposals.length;
  st = await service.chat(uid, "evet", agent);
  assert.notDeepEqual(st.spec, before, "evet en son öneriyi kabul etmeli");
  assert.equal(st.versions.length, 4);

  st = await service.undo(uid);
  assert.deepEqual(st.spec, before);
  assert.ok(pending > 0);

  st = await service.chat(uid, "grafiği sil", agent);
  assert.ok(!st.spec.components.some((c) => c.type === "chart"));
});

test("servis: kullanıcı düzenlemesi sürüm ve günlük kaydı oluşturur", async () => {
  const uid = "u_edit";
  let st = await service.chat(uid, "yapılacaklar: süt al, fatura öde, spor", new DemoAgent());
  const list = st.spec.components.find((c) => c.type === "checklist")!;
  assert.equal(list.type === "checklist" && list.props.items.length, 3);
  if (list.type !== "checklist") return;
  const items = list.props.items.map((i, n) => (n === 0 ? { ...i, done: true } : i));
  st = await service.userEdit(uid, [{ op: "update", id: list.id, props: { items } }], "Madde işaretlendi");
  assert.equal(st.log.at(-1)!.actor, "user");
  assert.equal((st.spec.components.find((c) => c.id === list.id) as any).props.items[0].done, true);
});

test("servis: kullanıcı limiti kendisi koyunca bekleyen limit önerisi kalkar", async () => {
  const uid = "u_limit";
  const agent = new DemoAgent();
  let st = await service.chat(uid, "harcamalarımı takip etmek istiyorum", agent);
  const stat = st.proposals.find((p) => p.ops.some((o) => o.op === "add" && o.type === "stat"))!;
  st = await service.respondToProposal(uid, stat.id, "accept");
  assert.ok(st.proposals.some((p) => p.title === "Aylık limit koyalım mı?"));
  st = await service.chat(uid, "limiti 3000 yap", agent);
  assert.ok(!st.proposals.some((p) => p.title === "Aylık limit koyalım mı?"));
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

test("supabase deposu: PostgREST istekleri doğru kurulur, e-posta çakışması tanınır", async () => {
  const { SupabaseStore } = await import("../lib/store-supabase");
  const db: { users: any[]; canvases: Map<string, any> } = { users: [], canvases: new Map() };
  const calls: string[] = [];
  const fake = (async (url: string, init: any = {}) => {
    const u = new URL(url); const method = init.method ?? "GET"; calls.push(`${method} ${u.pathname}${u.search}`);
    assert.equal(init.headers.apikey, "anahtar"); assert.equal(init.headers.Authorization, "Bearer anahtar");
    const json = (b: unknown, status = 200) => new Response(b === null ? null : JSON.stringify(b), { status });
    if (u.pathname.endsWith("/users")) {
      if (method === "POST") {
        const row = JSON.parse(init.body);
        if (db.users.some((x) => x.email === row.email)) return json({ code: "23505" }, 409);
        const full = { ...row, created_at: "2026-12-18T00:00:00Z" }; db.users.push(full); return json([full], 201);
      }
      const email = u.searchParams.get("email")?.replace("eq.", ""); const id = u.searchParams.get("id")?.replace("eq.", "");
      return json(db.users.filter((x) => (email ? x.email === email : x.id === id)));
    }
    if (u.pathname.endsWith("/canvases")) {
      if (method === "POST") { const row = JSON.parse(init.body); db.canvases.set(row.user_id, row.state); return json(null, 201); }
      const id = u.searchParams.get("user_id")!.replace("eq.", "");
      return json(db.canvases.has(id) ? [{ state: db.canvases.get(id) }] : []);
    }
    return json({}, 404);
  }) as unknown as typeof fetch;

  const s = new SupabaseStore("https://ornek.supabase.co/", "anahtar", fake);
  const u = await s.createUser({ email: "Ayse@Ornek.com", name: "Ayşe", passwordHash: "h" });
  assert.equal(u.email, "ayse@ornek.com");
  await assert.rejects(s.createUser({ email: "ayse@ornek.com", name: "x", passwordHash: "h" }), /EMAIL_TAKEN/);
  assert.equal((await s.findUserByEmail("AYSE@ornek.com"))?.id, u.id);
  const fresh = await s.getCanvas(u.id);
  assert.equal(fresh.spec.components.length, 0);
  await s.saveCanvas({ ...fresh, spec: { components: [{ id: "h", type: "heading", props: { text: "Selam", level: 1 } }] } });
  assert.equal((await s.getCanvas(u.id)).spec.components.length, 1);
  assert.ok(calls.some((c) => c.startsWith("POST /rest/v1/canvases?on_conflict=user_id")));
});
