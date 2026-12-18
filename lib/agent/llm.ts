// LLM ile "karar" ajanı: model HTML üretmez, kataloğumuzdan bir kutu seçip parametrelerini
// JSON olarak doldurur ("decision, not generate"). Gemini Flash ya da OpenRouter ile çalışır.
// Determinizm: temperature 0, sabit model, sabit istem ve şema.
// Güvenlik: çıktı şemaya uymazsa reddedilir (Z9); hiçbir çıktı doğrudan çalıştırılmaz.
import { COMPONENT_TYPES, isComponentType, newId, type CanvasSpec, type ComponentType, type Op } from "../spec";
import type { Agent, AgentInput, AgentOutput } from "./types";

export class LlmError extends Error {}

export interface Decision {
  reply: string;
  action: "create" | "update" | "delete" | "move" | "clarify";
  box?: { type: string; props: Record<string, unknown>; w?: number; h?: number };
  targetId?: string;
  props?: Record<string, unknown>;
  layout?: { x?: number; y?: number; w?: number; h?: number };
}

const CATALOG = `Kutu kataloğu (type → props):
- note: { text, tone: "info"|"warning"|"success" }
- checklist: { title, items: [{ text, done }] }  — yapılacaklar
- countdown: { title, target: ISO tarih-saat (Türkiye saati, +03:00), showProgress: boolean }
- clock: { title, timeZone: IANA, ör. "Europe/Istanbul", "Asia/Seoul" }
- weather: { city }  — anlık hava durumu
- link: { title, url: yalnızca https:// ya da http://, note }
- table: { title, columns: [{ key, label, type: "text"|"number"|"date" }], rows: [] }
- chart: { title, tableId, labelColumn, valueColumn }  — var olan bir tablodan
- stat: { label, tableId, column, agg: "sum"|"count"|"avg", unit, limit }
- register: { title, tableId, productColumn, qtyColumn, amountColumn, products: [{ name, price }] }  — kasa; satışları var olan bir tabloya yazar (tutar sütunu sayı)
- heading: { text, level: 1|2 }
- text: { text }`;

export function systemPrompt(spec: CanvasSpec, now = new Date()) {
  const boxes = spec.components.map((c) => ({ id: c.id, type: c.type, props: c.props, layout: c.layout }));
  return `Sen Blank State'in tuval asistanısın. Kullanıcının boş tuvaline, isteğinden bir kutu (widget) önerirsin.
Yalnızca aşağıdaki JSON nesnesini döndür; açıklama, markdown ya da kod bloğu yazma.

{"reply": "<en fazla iki cümle, Türkçe, sen dili>",
 "action": "create" | "update" | "delete" | "move" | "clarify",
 "box": {"type": "<katalogdan>", "props": {...}, "w": <1-12, isteğe bağlı>, "h": <1-16, isteğe bağlı>},   // create için
 "targetId": "<var olan kutunun id'si>",                                                                   // update/delete/move için
 "props": {...},                                                                                          // update için: yalnızca değişen alanlar
 "layout": {"x": 0-11, "y": >=0, "w": 1-12, "h": 1-16}}                                                   // move için

Kurallar:
1. Yeni bir şey isteniyorsa "create"; var olan kutuyu iyileştirme/değiştirme "update"; büyüt/küçült/taşı "move"; silme "delete".
2. İstek belirsizse tahmin etme: "clarify" döndür ve reply'da tek bir soru sor.
3. Tarihleri ISO biçiminde ve Türkiye saatiyle yaz (ör. "2027-01-15T09:00:00+03:00"). Bugün: ${now.toISOString()}.
4. Katalog dışında bir type kullanma. HTML, script ya da stil üretme.
5. Izgara 12 sütunlu; büyütmek için w/h'yi artır, küçültmek için azalt.

${CATALOG}

Tuvaldeki kutular (JSON):
${JSON.stringify(boxes)}`;
}

/** Model çıktısını ayrıştırır ve şekil olarak doğrular. Uymayan çıktı reddedilir. */
export function parseDecision(text: string): Decision {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const start = cleaned.indexOf("{"), end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new LlmError("Model bir kutu tanımı yerine düz metin döndürdü.");
  let d: unknown;
  try { d = JSON.parse(cleaned.slice(start, end + 1)); } catch { throw new LlmError("Modelin döndürdüğü JSON bozuk."); }
  const o = d as Record<string, unknown>;
  const actions = ["create", "update", "delete", "move", "clarify"];
  if (typeof o.action !== "string" || !actions.includes(o.action)) throw new LlmError("Model geçerli bir işlem seçmedi.");
  if (typeof o.reply !== "string") o.reply = "";
  if (o.action === "create") {
    const box = o.box as Decision["box"];
    if (!box || !isComponentType(box.type)) throw new LlmError(`Model katalogda olmayan bir kutu türü önerdi. Geçerli türler: ${COMPONENT_TYPES.join(", ")}`);
    if (!box.props || typeof box.props !== "object") throw new LlmError("Kutunun özellikleri eksik.");
  }
  if (["update", "delete", "move"].includes(o.action) && typeof o.targetId !== "string") throw new LlmError("Model hangi kutuyu değiştireceğini belirtmedi.");
  return o as unknown as Decision;
}

/** Kararı tuval işlemlerine çevirir. (Asıl doğrulama spec.ts'te, uygulanırken yapılır.) */
export function decisionToOps(d: Decision, spec: CanvasSpec): Op[] {
  switch (d.action) {
    case "create":
      return [{ op: "add", id: newId(), type: d.box!.type as ComponentType, props: d.box!.props, layout: d.box!.w || d.box!.h ? { w: d.box!.w, h: d.box!.h } : undefined } as Op];
    case "update": return [{ op: "update", id: d.targetId!, props: d.props ?? {} }];
    case "delete": return [{ op: "remove", id: d.targetId! }];
    case "move": {
      const cur = spec.components.find((c) => c.id === d.targetId)?.layout;
      return [{ op: "move", id: d.targetId!, layout: { ...cur, ...d.layout } }];
    }
    case "clarify": return [];
  }
}

type Provider = "gemini" | "openrouter";

async function withTimeout<T>(ms: number, fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fn(ctrl.signal);
  } catch (e) {
    if ((e as Error).name === "AbortError") throw new LlmError(`Yapay zekâ ${Math.round(ms / 1000)} saniye içinde yanıt vermedi (zaman aşımı).`);
    if (e instanceof LlmError) throw e;
    throw new LlmError("Yapay zekâ servisine ulaşılamadı.");
  } finally {
    clearTimeout(t);
  }
}

export class LlmAgent implements Agent {
  constructor(
    private provider: Provider,
    private apiKey: string,
    private model: string,
    private fetcher: typeof fetch = fetch,
    private timeoutMs = 20000,
  ) {}

  /** Tek bir çağrı: istem + kullanıcı mesajı → ham metin. */
  async complete(system: string, user: string): Promise<string> {
    return withTimeout(this.timeoutMs, async (signal) => {
      if (this.provider === "gemini") {
        const res = await this.fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`, {
          method: "POST", signal,
          headers: { "Content-Type": "application/json", "x-goog-api-key": this.apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: user }] }],
            generationConfig: { temperature: 0, responseMimeType: "application/json", maxOutputTokens: 1024 },
          }),
        });
        if (!res.ok) throw new LlmError(res.status === 429 ? "Yapay zekâ kotası doldu; biraz sonra tekrar dene." : `Yapay zekâ servisi hata verdi (${res.status}).`);
        const j = await res.json();
        const text = j?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
        if (!text) throw new LlmError("Yapay zekâ boş yanıt döndürdü.");
        return text;
      }
      const res = await this.fetcher("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST", signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}`, "X-Title": "Blank State" },
        body: JSON.stringify({
          model: this.model, temperature: 0, max_tokens: 1024,
          response_format: { type: "json_object" },
          messages: [{ role: "system", content: system }, { role: "user", content: user }],
        }),
      });
      if (!res.ok) throw new LlmError(res.status === 429 ? "Yapay zekâ kotası doldu; biraz sonra tekrar dene." : `Yapay zekâ servisi hata verdi (${res.status}).`);
      const j = await res.json();
      const text = j?.choices?.[0]?.message?.content ?? "";
      if (!text) throw new LlmError("Yapay zekâ boş yanıt döndürdü.");
      return text;
    });
  }

  async run(input: AgentInput): Promise<AgentOutput> {
    const raw = await this.complete(systemPrompt(input.spec), input.message);
    const d = parseDecision(raw);
    const ops = decisionToOps(d, input.spec);
    return {
      mode: "llm",
      reply: d.reply || (ops.length ? "Bir kutu hazırladım." : "Biraz daha anlatır mısın?"),
      changes: ops.map((op) => ({ op, reason: "" })),
      proposals: [],
    };
  }
}

/** LLM başarısız olursa (zaman aşımı, kota, bozuk çıktı) kural motoruyla devam eder ve bunu söyler. */
export class FallbackAgent implements Agent {
  constructor(private primary: Agent, private backup: Agent) {}
  async run(input: AgentInput): Promise<AgentOutput> {
    try {
      return await this.primary.run(input);
    } catch (e) {
      const why = e instanceof LlmError ? e.message : "Yapay zekâ beklenmedik bir hata verdi.";
      console.error("llm fallback:", (e as Error).message);
      const out = await this.backup.run(input);
      return { ...out, reply: `${why} Kural tabanlı motorla devam ettim: ${out.reply}` };
    }
  }
}
