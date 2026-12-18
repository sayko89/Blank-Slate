// Claude ile çalışan ajan. Model sayfayı doğrudan yazmaz: araç (tool) çağırır,
// her çağrı spec.ts'te doğrulanır, hata olursa model hatayı görüp düzeltir.
import Anthropic from "@anthropic-ai/sdk";
import { ACCENTS, applyOp, COMPONENT_TYPES, newId, OpError, type Accent, type CanvasSpec, type ComponentType, type Op } from "../spec";
import type { Agent, AgentInput, AgentOutput, AppliedChange, DraftProposal } from "./types";
import { profileSummary } from "./profile";

const MODEL = process.env.BLANK_STATE_MODEL ?? "claude-sonnet-5-5";
const MAX_STEPS = 6;

const CATALOG = `
Bileşen kataloğu (type → props):
- heading: { text, level: 1|2 }
- text: { text }  — düz paragraf
- note: { text, tone: "info"|"warning"|"success" }  — vurgulu kutu
- checklist: { title, items: [{ text, done }] }
- table: { title, columns: [{ key, label, type: "text"|"number"|"date" }], rows: [{ <key>: değer }] }
- form: { title, tableId, submitLabel }  — bir tabloya satır ekleyen form; alanlar tablonun sütunlarından gelir
- stat: { label, tableId?, column?, agg?: "sum"|"count"|"avg", value?, unit?, limit? }  — tek bir özet sayı; limit aşılınca uyarı rengi alır
- chart: { title, tableId, labelColumn, valueColumn }  — tablodan çubuk grafik (aynı etiketler toplanır)
- divider: {}
- countdown: { title, target: ISO tarih-saat (Türkiye saati +03:00), showProgress }
- clock: { title, timeZone: IANA }
- weather: { city }
- link: { title, url (yalnızca https/http), note }
- register: { title, tableId, productColumn, qtyColumn?, amountColumn, dateColumn?, products: [{ name, price }] }  — kasa: ürün düğmeleri; satış bağlı tabloya satır olarak yazılır
Tuval rengi (set_color): ${Object.entries(ACCENTS).map(([k, v]) => `${k} (${v.label})`).join(", ")}. Şu anki: ${"${ACCENT}"}
Sütun key'leri küçük harf, Türkçe karaktersiz (ör. "tutar", "kategori").`;

function systemPrompt(input: AgentInput) {
  return `Sen "Blank State" adlı asistansın: kullanıcının yanında çalışan bir AI forward deployed engineer.
Kullanıcının boş bir sayfası var. Görevin, onun ihtiyacını anlayıp sayfayı adım adım işe yarar bir araca dönüştürmek.

Çalışma ilkelerin:
1. İstek netse en küçük işe yarar değişikliği hemen yap (add/update/remove araçları).
2. İstek belirsizse tahmin etme: değişiklik yapma, tek bir netleştirme sorusu sor ve gerekirse seçenekleri propose ile sun.
3. Her turun sonunda sayfayı bir adım ileri taşıyacak en fazla ${input.maxProposals} öneri yap (propose). Öneri kullanıcı onaylamadan uygulanmaz. ${input.maxProposals === 0 ? "Bu kullanıcı öneri istemiyor; propose kullanma." : ""}
4. Kullanıcı açıkça istemedikçe bileşen silme. Kullanıcının girdiği verilere (tablo satırları, liste öğeleri) dokunma.
5. Yanıtın kısa olsun: en fazla iki cümle, Türkçe, "sen" diliyle. Ne yaptığını söyle; teknik terim (JSON, id) kullanma.
6. Kullanıcının geçmiş tercihlerini dikkate al: reddettiği türleri tekrar tekrar önerme.

${CATALOG}

Kullanıcı tercihleri: ${profileSummary(input.profile)}

Tuvalin şu anki rengi: ${input.spec.accent ?? "yesil"}.

Mevcut sayfa (JSON):
${JSON.stringify(input.spec)}`;
}

const tools: Anthropic.Tool[] = [
  {
    name: "add_component",
    description: "Sayfaya yeni bir bileşen ekler. Dönen sonuçta yeni bileşenin id'si vardır; grafik/form/özet bağlamak için kullan.",
    input_schema: {
      type: "object",
      properties: {
        id: { type: "string", description: "İsteğe bağlı kısa kimlik, ör. 'harcamalar'. Aynı turda başka bileşenden referans vereceksen ver." },
        type: { type: "string", enum: [...COMPONENT_TYPES] },
        props: { type: "object", description: "Katalogdaki şemaya uygun özellikler." },
        after_id: { type: "string", description: "Bu bileşenin hemen altına ekle. \"__start__\" verirsen en üste, boşsa sona eklenir." },
        reason: { type: "string", description: "Kullanıcıya karar günlüğünde gösterilecek tek cümlelik gerekçe." },
      },
      required: ["type", "props", "reason"],
    },
  },
  {
    name: "update_component",
    description: "Var olan bir bileşenin özelliklerini günceller. Yalnızca değişen alanları gönder.",
    input_schema: {
      type: "object",
      properties: { id: { type: "string" }, props: { type: "object" }, reason: { type: "string" } },
      required: ["id", "props", "reason"],
    },
  },
  {
    name: "remove_component",
    description: "Bir bileşeni kaldırır. Yalnızca kullanıcı açıkça istediyse kullan.",
    input_schema: {
      type: "object",
      properties: { id: { type: "string" }, reason: { type: "string" } },
      required: ["id", "reason"],
    },
  },
  {
    name: "set_color",
    description: "Tuvalin boya rengini değiştirir (grafik, özet çubuğu, başlık çizgisi). Kullanıcı renk isterse ya da sayfanın konusuna uygun bir renk önermek istersen kullan.",
    input_schema: {
      type: "object",
      properties: { accent: { type: "string", enum: Object.keys(ACCENTS) }, reason: { type: "string" } },
      required: ["accent", "reason"],
    },
  },
  {
    name: "propose",
    description: "Kullanıcıya onaylayacağı bir sonraki adımı önerir. Öneri, kabul edilene kadar uygulanmaz. Başlık bir soru olmalı (ör. 'Kategori grafiği ekleyeyim mi?').",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        description: { type: "string", description: "Neden işine yarar, tek cümle." },
        anchor_id: { type: "string", description: "Önerinin sayfada yanında görüneceği bileşen." },
        changes: {
          type: "array",
          description: "Kabul edilince sırayla uygulanacak değişiklikler.",
          items: {
            type: "object",
            properties: {
              op: { type: "string", enum: ["add", "update", "remove", "theme"] },
              accent: { type: "string", enum: Object.keys(ACCENTS) },
              id: { type: "string" },
              type: { type: "string" },
              props: { type: "object" },
              after_id: { type: "string" },
            },
            required: ["op"],
          },
        },
      },
      required: ["title", "description", "changes"],
    },
  },
];

type ToolInput = Record<string, unknown>;

function toOp(name: string, input: ToolInput): Op {
  if (name === "set_color" || input.op === "theme") return { op: "theme", accent: String(input.accent) as Accent };
  if (name === "add_component" || input.op === "add") {
    return {
      op: "add",
      type: input.type as ComponentType,
      props: input.props ?? {},
      afterId: (input.after_id as string) ?? null,
      id: typeof input.id === "string" ? input.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || undefined : undefined,
    } as Op;
  }
  if (name === "update_component" || input.op === "update") return { op: "update", id: String(input.id), props: input.props ?? {} };
  return { op: "remove", id: String(input.id) };
}

export class ClaudeAgent implements Agent {
  private client: Pick<Anthropic, "messages">;
  /** client: testlerde sahte bir istemci vermek için. */
  constructor(apiKey: string, client?: Pick<Anthropic, "messages">) {
    this.client = client ?? new Anthropic({ apiKey });
  }

  async run(input: AgentInput): Promise<AgentOutput> {
    let spec: CanvasSpec = input.spec;
    const changes: AppliedChange[] = [];
    const proposals: DraftProposal[] = [];
    const messages: Anthropic.MessageParam[] = [
      ...input.history.slice(-10).map((m) => ({ role: m.role, content: m.text }) as Anthropic.MessageParam),
      { role: "user", content: input.message },
    ];
    // geçmiş user ile başlamalı ve roller sırayla gelmeli
    while (messages.length && messages[0].role !== "user") messages.shift();
    const merged: Anthropic.MessageParam[] = [];
    for (const m of messages) {
      const last = merged[merged.length - 1];
      if (last && last.role === m.role) last.content = `${last.content}\n\n${m.content}`;
      else merged.push({ ...m });
    }

    let reply = "";
    for (let step = 0; step < MAX_STEPS; step++) {
      const res = await this.client.messages.create({
        model: MODEL,
        max_tokens: 2048,
        system: systemPrompt({ ...input, spec }),
        tools,
        messages: merged,
      });
      const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
      if (text) reply = text;
      const uses = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      if (res.stop_reason !== "tool_use" || uses.length === 0) break;

      merged.push({ role: "assistant", content: res.content as Anthropic.ContentBlockParam[] });
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const u of uses) {
        const inp = (u.input ?? {}) as ToolInput;
        try {
          if (u.name === "propose") {
            if (proposals.length >= input.maxProposals) throw new OpError(`Bu turda en fazla ${input.maxProposals} öneri yapılabilir.`);
            const ops = (Array.isArray(inp.changes) ? inp.changes : []).map((c) => toOp("", c as ToolInput));
            if (!ops.length) throw new OpError("Öneri en az bir değişiklik içermeli.");
            // önerinin bugünkü sayfaya uygulanabildiğini kontrol et (kalıcı değil)
            ops.reduce(applyOp, spec);
            proposals.push({
              title: String(inp.title ?? "Bunu ekleyeyim mi?").slice(0, 120),
              description: String(inp.description ?? "").slice(0, 300),
              anchorId: typeof inp.anchor_id === "string" ? inp.anchor_id : undefined,
              ops,
              source: "agent",
            });
            results.push({ type: "tool_result", tool_use_id: u.id, content: "Öneri kullanıcıya gösterildi." });
          } else {
            const op = toOp(u.name, inp);
            if (op.op === "add" && !op.id) op.id = newId();
            spec = applyOp(spec, op);
            changes.push({ op, reason: String(inp.reason ?? "").slice(0, 200) });
            results.push({
              type: "tool_result",
              tool_use_id: u.id,
              content: op.op === "add" ? `Eklendi. id: ${op.id}` : "Tamam.",
            });
          }
        } catch (e) {
          const msg = e instanceof OpError ? e.message : "Geçersiz değişiklik.";
          results.push({ type: "tool_result", tool_use_id: u.id, content: `Hata: ${msg}`, is_error: true });
        }
      }
      merged.push({ role: "user", content: results });
    }

    return {
      reply: reply || (changes.length ? "Sayfayı güncelledim." : "Biraz daha anlatır mısın, sayfada ne görmek istersin?"),
      changes,
      proposals,
      mode: "claude",
    };
  }
}
