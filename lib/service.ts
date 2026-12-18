// İş mantığı: sohbet, öneri kabul/ret, kullanıcı düzenlemesi, geri alma.
// API route'ları yalnızca bu fonksiyonları çağırır.
import { applyOp, describeOp, newId, OpError, type CanvasSpec, type Op } from "./spec";
import { store, withLock } from "./store";
import { getAgent, agentMode } from "./agent";
import type { Agent } from "./agent/types";
import { gapSuggestions } from "./agent/suggest";
import { primaryType } from "./agent/profile";
import { MAX_LOG, MAX_MESSAGES, MAX_VERSIONS, type CanvasState, type ChatMessage, type Proposal } from "./types";

const now = () => new Date().toISOString();
export const maxProposals = (s: CanvasState) => [0, 1, 3][s.profile.suggestionLevel];

function commit(state: CanvasState, spec: CanvasSpec, reason: string, actor: "ai" | "user", logLines: string[]) {
  state.spec = spec;
  state.versions.push({ id: newId("v"), at: now(), reason, actor, spec });
  if (state.versions.length > MAX_VERSIONS) state.versions.splice(1, state.versions.length - MAX_VERSIONS);
  for (const text of logLines) state.log.push({ id: newId("l"), at: now(), actor, text });
  if (state.log.length > MAX_LOG) state.log.splice(0, state.log.length - MAX_LOG);
  // Artık uygulanamayan ya da gereksizleşen önerileri temizle
  // (ör. bağlı tablo silindiyse ya da kullanıcı limiti sohbetten kendisi koyduysa).
  const openGaps = new Set(gapSuggestions(spec, { ...state.profile, rejected: {} }, 99).map((g) => g.title));
  state.proposals = state.proposals.filter((p) => {
    if (p.source === "gap" && !openGaps.has(p.title)) return false;
    try { p.ops.reduce(applyOp, spec); return true; } catch { return false; }
  });
}

function pushMessage(state: CanvasState, m: Omit<ChatMessage, "id" | "at">) {
  const msg = { ...m, id: newId("m"), at: now() };
  state.messages.push(msg);
  if (state.messages.length > MAX_MESSAGES) state.messages.splice(0, state.messages.length - MAX_MESSAGES);
  return msg;
}

function addProposals(state: CanvasState, drafts: Omit<Proposal, "id" | "createdAt">[]): string[] {
  // Aynı başlıklı eski öneriyi yenisiyle değiştir; toplamda en fazla 4 bekleyen öneri tut.
  const ids: string[] = [];
  for (const d of drafts) {
    state.proposals = state.proposals.filter((p) => p.title !== d.title);
    const p: Proposal = { ...d, id: newId("p"), createdAt: now() };
    state.proposals.push(p);
    ids.push(p.id);
  }
  state.proposals = state.proposals.slice(-4);
  return ids.filter((id) => state.proposals.some((p) => p.id === id));
}

export async function getState(userId: string) {
  return store.getCanvas(userId);
}

// Yalnızca mesajın tamamı kısa bir onay/ret ise öneriye cevap sayılır ("ekle: süt" sayılmaz).
const YES = /^(evet|olur|tamam|kabul|ekle|ekleyelim|ekleyebilirsin|yap)(,?\s*(lütfen|ekle|olsun|ekleyelim|yap))?[.!\s]*$/i;
const NO = /^(hayır|hayir|gerek yok|istemem|istemiyorum|geç|gec|vazgeç|olmasın)(,?\s*(teşekkürler|sağ ol|gerek yok))?[.!\s]*$/i;

export async function chat(userId: string, message: string, agent: Agent = getAgent()) {
  return withLock(userId, async () => {
    const state = await store.getCanvas(userId);
    const text = message.trim().slice(0, 2000);
    if (!text) return state;
    pushMessage(state, { role: "user", text });

    // "evet"/"hayır" en son öneriye cevap sayılır: kullanıcı butona basmak zorunda kalmaz.
    const latest = state.proposals[state.proposals.length - 1];
    if (latest && (YES.test(text) || NO.test(text))) {
      if (YES.test(text)) acceptInto(state, latest.id);
      else dismissInto(state, latest.id, true);
      await store.saveCanvas(state);
      return state;
    }

    let out;
    try {
      out = await agent.run({
        spec: state.spec,
        message: text,
        history: state.messages.slice(0, -1),
        profile: state.profile,
        maxProposals: maxProposals(state),
      });
    } catch (e) {
      console.error("agent error", e);
      pushMessage(state, { role: "assistant", text: "Şu an yanıt üretemedim. Birkaç saniye sonra tekrar dener misin?" });
      await store.saveCanvas(state);
      return state;
    }

    if (out.changes.length) {
      let spec = state.spec;
      const lines: string[] = [];
      try {
        for (const c of out.changes) {
          const line = describeOp(c.op, spec);
          spec = applyOp(spec, c.op);
          lines.push(c.reason ? `${line}. ${c.reason}` : line);
        }
        commit(state, spec, text.length > 60 ? text.slice(0, 57) + "…" : text, "ai", lines);
      } catch (e) {
        if (!(e instanceof OpError)) throw e;
        out.reply = "Bu değişikliği uygulayamadım; isteğini biraz farklı anlatır mısın?";
        out.proposals = [];
      }
    }
    const proposalIds = addProposals(state, out.proposals);
    pushMessage(state, { role: "assistant", text: out.reply, proposalIds });
    await store.saveCanvas(state);
    return state;
  });
}

function acceptInto(state: CanvasState, proposalId: string) {
  const p = state.proposals.find((x) => x.id === proposalId);
  if (!p) throw new OpError("Bu öneri artık geçerli değil.");
  let spec = state.spec;
  const lines: string[] = [];
  for (const op of p.ops) {
    const withId: Op = op.op === "add" && !op.id ? { ...op, id: newId() } : op;
    lines.push(describeOp(withId, spec));
    spec = applyOp(spec, withId);
  }
  const t = primaryType(p.ops);
  if (t) state.profile.accepted[t] = (state.profile.accepted[t] ?? 0) + 1;
  state.proposals = state.proposals.filter((x) => x.id !== proposalId && !(p.source === "choice" && x.source === "choice"));
  commit(state, spec, `Öneri kabul edildi: ${p.title}`, "ai", lines.map((l) => `${l}. Önerini kabul ettin`));

  // Sayfa büyümeye devam etsin: yeni durumda eksik kalanı öner.
  const fresh = gapSuggestions(spec, state.profile, maxProposals(state))
    .filter((d) => !state.proposals.some((x) => x.title === d.title))
    .slice(0, 1);
  const ids = addProposals(state, fresh);
  pushMessage(state, {
    role: "assistant",
    text: fresh.length ? `Ekledim. Sıradaki adım için bir önerim var.` : "Ekledim.",
    proposalIds: ids,
  });
}

function dismissInto(state: CanvasState, proposalId: string, viaChat = false) {
  const p = state.proposals.find((x) => x.id === proposalId);
  if (!p) return;
  const t = primaryType(p.ops);
  if (t) state.profile.rejected[t] = (state.profile.rejected[t] ?? 0) + 1;
  state.proposals = state.proposals.filter((x) => x.id !== proposalId);
  state.log.push({ id: newId("l"), at: now(), actor: "user", text: `Öneri geçildi: ${p.title}` });
  if (viaChat) pushMessage(state, { role: "assistant", text: "Tamam, eklemiyorum. Bunu hatırlayıp benzerlerini daha az önereceğim." });
}

export async function respondToProposal(userId: string, proposalId: string, action: "accept" | "dismiss") {
  return withLock(userId, async () => {
    const state = await store.getCanvas(userId);
    if (action === "accept") acceptInto(state, proposalId);
    else dismissInto(state, proposalId);
    await store.saveCanvas(state);
    return state;
  });
}

/** Kullanıcının sayfada doğrudan yaptığı düzenleme (satır ekleme, işaretleme, silme). */
export async function userEdit(userId: string, ops: Op[], reason: string) {
  return withLock(userId, async () => {
    const state = await store.getCanvas(userId);
    let spec = state.spec;
    const lines: string[] = [];
    for (const op of ops.slice(0, 20)) {
      lines.push(describeOp(op, spec));
      spec = applyOp(spec, op);
    }
    commit(state, spec, reason.slice(0, 80) || "Düzenleme", "user", [reason || lines.join(", ")]);
    // Kullanıcı raftan yeni bir parça eklediyse sayfa yine bir sonraki adımı önersin.
    if (ops.some((o) => o.op === "add")) {
      const next = gapSuggestions(spec, state.profile, maxProposals(state))
        .filter((d) => !state.proposals.some((x) => x.title === d.title))
        .slice(0, 1);
      const ids = addProposals(state, next);
      if (ids.length) pushMessage(state, { role: "assistant", text: "Güzel bir başlangıç. Sıradaki adım için bir önerim var.", proposalIds: ids });
    }
    await store.saveCanvas(state);
    return state;
  });
}

export async function undo(userId: string) {
  return withLock(userId, async () => {
    const state = await store.getCanvas(userId);
    if (state.versions.length <= 1) return state;
    const removed = state.versions.pop()!;
    state.spec = state.versions[state.versions.length - 1].spec;
    state.log.push({ id: newId("l"), at: now(), actor: "user", text: `Geri alındı: ${removed.reason}` });
    await store.saveCanvas(state);
    return state;
  });
}

export async function restoreVersion(userId: string, versionId: string) {
  return withLock(userId, async () => {
    const state = await store.getCanvas(userId);
    const v = state.versions.find((x) => x.id === versionId);
    if (!v) throw new OpError("Sürüm bulunamadı.");
    commit(state, v.spec, `Eski sürüme dönüldü: ${v.reason}`, "user", [`Sayfa “${v.reason}” sürümüne döndürüldü`]);
    await store.saveCanvas(state);
    return state;
  });
}

export async function setSuggestionLevel(userId: string, level: 0 | 1 | 2) {
  return withLock(userId, async () => {
    const state = await store.getCanvas(userId);
    state.profile.suggestionLevel = level;
    if (level === 0) state.proposals = [];
    await store.saveCanvas(state);
    return state;
  });
}

export function publicState(state: CanvasState) {
  // Sürüm geçmişinin içindeki tam spec'leri istemciye gönderme; liste yeter.
  return {
    spec: state.spec,
    proposals: state.proposals,
    messages: state.messages,
    log: state.log.slice(-60),
    profile: state.profile,
    versions: state.versions.map(({ id, at, reason, actor }) => ({ id, at, reason, actor })),
    mode: agentMode(),
  };
}
export type PublicState = ReturnType<typeof publicState>;
