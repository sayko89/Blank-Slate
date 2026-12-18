// Altın seti gerçek LLM'e karşı çalıştırır (temperature 0, sabit model).
// Kullanım: GEMINI_API_KEY=... npm run golden:llm   (ya da OPENROUTER_API_KEY)
// Anahtar yoksa çalışmadan çıkar. Sonuç tablosu README'ye kopyalanabilir.
import { readFileSync } from "node:fs";
import { applyOps, emptySpec } from "../lib/spec";
import { LlmAgent } from "../lib/agent/llm";

const gemini = process.env.GEMINI_API_KEY, openrouter = process.env.OPENROUTER_API_KEY;
if (!gemini && !openrouter) {
  console.log("GEMINI_API_KEY ya da OPENROUTER_API_KEY tanımlı değil; LLM altın testi atlandı.");
  process.exit(0);
}
const agent = gemini
  ? new LlmAgent("gemini", gemini, process.env.GEMINI_MODEL || "gemini-flash-latest")
  : new LlmAgent("openrouter", openrouter!, process.env.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct:free");

const OP_OF: Record<string, string> = { create: "add", update: "update", delete: "remove", move: "move" };
const golden = JSON.parse(readFileSync(new URL("../tests/golden.json", import.meta.url), "utf8"));
const profile = { accepted: {}, rejected: {}, suggestionLevel: 0 as const };
let pass = 0;
const rows: string[] = [];
for (const g of golden.niyetler) {
  const t0 = Date.now();
  let ok = false, note = "";
  try {
    let spec = emptySpec();
    for (const m of g.onceki ?? []) {
      const o = await agent.run({ spec, message: m, history: [], profile, maxProposals: 0 });
      spec = applyOps(spec, o.changes.map((c) => c.op));
    }
    const out = await agent.run({ spec, message: g.mesaj, history: [], profile, maxProposals: 0 });
    const ops = out.changes.map((c) => c.op) as any[];
    applyOps(spec, ops);
    const typeOf = (o: any) => (o.op === "add" ? o.type : spec.components.find((c) => c.id === o.id)?.type);
    ok = ops.some((o) => o.op === OP_OF[g.beklenen.islem] && typeOf(o) === g.beklenen.tur);
    note = ops.map((o) => `${o.op}:${typeOf(o)}`).join(", ") || "değişiklik yok";
  } catch (e) {
    note = (e as Error).message;
  }
  if (ok) pass++;
  rows.push(`| ${g.id} | ${g.mesaj} | ${g.beklenen.islem} ${g.beklenen.tur} | ${note} | ${ok ? "✅" : "❌"} | ${Date.now() - t0} ms |`);
}
console.log("| # | Niyet | Beklenen | Gelen | Sonuç | Süre |\n|---|---|---|---|---|---|\n" + rows.join("\n"));
console.log(`\n${pass}/${golden.niyetler.length} geçti`);
process.exit(pass === golden.niyetler.length ? 0 : 1);
