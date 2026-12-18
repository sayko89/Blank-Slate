// Altın set + şema testi + LLM katmanı testleri.
// Kural motoru determinist olduğu için altın set her CI çalışmasında aynı sonucu verir.
// LLM için aynı set `npm run golden:llm` ile gerçek modele karşı (temperature 0) çalıştırılabilir.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { applyOps, emptySpec, COMPONENT_TYPES, safeUrl, resolveCollisions, clampLayout } = await import("../lib/spec");
const { DemoAgent } = await import("../lib/agent/demo");
const { parseDecision, decisionToOps, LlmAgent, FallbackAgent, LlmError } = await import("../lib/agent/llm");
const { parseDate } = await import("../lib/agent/intent");

type Golden = { id: string; mesaj: string; onceki?: string[]; beklenen: { islem: string; tur: string; enAz?: number } };
const golden: { niyetler: Golden[] } = JSON.parse(readFileSync(new URL("./golden.json", import.meta.url), "utf8"));
const profile = { accepted: {}, rejected: {}, suggestionLevel: 0 as const };
const OP_OF: Record<string, string> = { create: "add", update: "update", delete: "remove", move: "move" };

export async function runIntent(agent: { run: Function }, g: Golden) {
  let spec = emptySpec();
  for (const m of g.onceki ?? []) {
    const out = await agent.run({ spec, message: m, history: [], profile, maxProposals: 0 });
    spec = applyOps(spec, out.changes.map((c: any) => c.op));
  }
  const out = await agent.run({ spec, message: g.mesaj, history: [], profile, maxProposals: 0 });
  const ops = out.changes.map((c: any) => c.op);
  const after = applyOps(spec, ops); // şema testi: uygulanamazsa fırlatır
  return { spec, ops, after };
}

test("altın set: 10 niyetin hepsi doğru işlem ve kutu türüne dönüşür, şemaya uyar", async () => {
  assert.equal(golden.niyetler.length, 10);
  const agent = new DemoAgent();
  for (const g of golden.niyetler) {
    const { spec, ops, after } = await runIntent(agent, g);
    const typeOf = (o: any) => (o.op === "add" ? o.type : spec.components.find((c) => c.id === o.id)?.type);
    const matching = ops.filter((o: any) => o.op === OP_OF[g.beklenen.islem]);
    assert.ok(matching.length, `${g.id}: beklenen işlem ${g.beklenen.islem}, gelen ${ops.map((o: any) => o.op).join(",") || "yok"}`);
    assert.ok(matching.some((o: any) => typeOf(o) === g.beklenen.tur), `${g.id}: beklenen tür ${g.beklenen.tur}, gelen ${matching.map(typeOf).join(",")}`);
    for (const c of after.components) {
      assert.ok(COMPONENT_TYPES.includes(c.type), `${g.id}: katalog dışı tür`);
      assert.ok(c.layout && c.layout.x >= 0 && c.layout.x + c.layout.w <= 12, `${g.id}: yerleşim ızgara dışında`);
    }
    if (g.beklenen.enAz) {
      const box = after.components.find((c) => c.type === g.beklenen.tur) as any;
      assert.ok(box.props.items.length >= g.beklenen.enAz, `${g.id}: en az ${g.beklenen.enAz} madde`);
    }
  }
});

test("şema: javascript: bağlantısı ve çakışan kutular güvenli hâle getirilir", () => {
  assert.equal(safeUrl("javascript:alert(1)"), null);
  assert.equal(safeUrl("https://ornek.com/a"), "https://ornek.com/a");
  const a = { id: "a", layout: { x: 0, y: 0, w: 6, h: 3 } }, b = { id: "b", layout: { x: 3, y: 1, w: 6, h: 3 } };
  const out = resolveCollisions([a, b] as any, "a");
  const bb = out.find((c: any) => c.id === "b")!.layout;
  assert.ok(bb.y >= 3, "çakışan kutu aşağı itilir");
  const l = clampLayout("note", { x: 20, w: 40, h: -3 });
  assert.ok(l.x + l.w <= 12 && l.h >= 1);
});

test("tarih: Türkiye saatiyle okunur", () => {
  const now = new Date("2026-12-18T10:00:00+03:00");
  assert.equal(parseDate("15 Ocak 09:00", now)?.toISOString(), "2027-01-15T06:00:00.000Z");
  assert.equal(parseDate("yarın", now)?.toISOString().slice(0, 10), "2026-12-19");
  assert.equal(parseDate("kedim", now), null);
});

test("llm: bozuk, düz metin ve katalog dışı çıktılar reddedilir (Z9)", () => {
  assert.throws(() => parseDecision("Tabii, işte kutunuz!"), LlmError);
  assert.throws(() => parseDecision("{action: create"), LlmError);
  assert.throws(() => parseDecision('{"reply":"x","action":"create","box":{"type":"iframe","props":{}}}'), LlmError);
  assert.throws(() => parseDecision('{"reply":"x","action":"delete"}'), LlmError);
  const d = parseDecision('```json\n{"reply":"Hazır","action":"create","box":{"type":"note","props":{"text":"merhaba"}}}\n```');
  const spec = applyOps(emptySpec(), decisionToOps(d, emptySpec()));
  assert.equal(spec.components[0].type, "note");
});

test("llm: Gemini isteği temperature 0 ve sabit modelle gider, kararı uygular", async () => {
  let sent: any;
  const fake = (async (url: string, init: any) => {
    sent = { url, body: JSON.parse(init.body), headers: init.headers };
    const text = JSON.stringify({ reply: "Geri sayımı kurdum.", action: "create", box: { type: "countdown", props: { title: "Final", target: "2027-01-15T09:00:00+03:00", showProgress: true } } });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
  }) as typeof fetch;
  const out = await new LlmAgent("gemini", "test-anahtar", "gemini-flash-latest", fake).run({ spec: emptySpec(), message: "finale geri sayım", history: [], profile, maxProposals: 0 });
  assert.match(sent.url, /models\/gemini-flash-latest:generateContent$/);
  assert.equal(sent.body.generationConfig.temperature, 0);
  assert.equal(sent.headers["x-goog-api-key"], "test-anahtar");
  const spec = applyOps(emptySpec(), out.changes.map((c) => c.op));
  assert.equal(spec.components[0].type, "countdown");
});

test("llm: zaman aşımı ve kota hatasında kural motoruna düşer, kullanıcıya söyler (Z9)", async () => {
  const hang = ((_u: string, init: any) => new Promise((_r, rej) => init.signal.addEventListener("abort", () => rej(Object.assign(new Error("x"), { name: "AbortError" }))))) as typeof fetch;
  const slow = new FallbackAgent(new LlmAgent("gemini", "k", "m", hang, 50), new DemoAgent());
  const out = await slow.run({ spec: emptySpec(), message: "İstanbul hava durumu", history: [], profile, maxProposals: 0 });
  assert.match(out.reply, /zaman aşımı/);
  assert.equal((out.changes[0].op as any).type, "weather");

  const quota = (async () => new Response("{}", { status: 429 })) as typeof fetch;
  const out2 = await new FallbackAgent(new LlmAgent("openrouter", "k", "m", quota), new DemoAgent()).run({ spec: emptySpec(), message: "not: süt al", history: [], profile, maxProposals: 0 });
  assert.match(out2.reply, /kota/);
});
