// İş mantığı: sohbet, öneri kabul/ret, kullanıcı düzenlemesi, geri alma.
// API route'ları yalnızca bu fonksiyonları çağırır.
import { applyOp, describeOp, ensureLayouts, newId, OpError, TYPE_LABELS, type CanvasSpec, type Op } from "./spec";
import { store, withLock } from "./store";
import { getAgent, agentMode } from "./agent";
import type { Agent } from "./agent/types";
import { gapSuggestions } from "./agent/suggest";
import { primaryType } from "./agent/profile";
import { MAX_LOG, MAX_MESSAGES, MAX_VERSIONS, type CanvasState, type ChatMessage, type Proposal } from "./types";
import { matchTemplate, type Template } from "./templates";
import { A2UIError, fromA2UI } from "./a2ui";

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

/** Önizleme başlığı: "Geri sayım · Final sınavı", "Hava durumu güncellenecek" gibi. */
function summarize(ops: Op[], spec: CanvasSpec): string {
  const parts = ops.map((o) => {
    if (o.op === "add") {
      const p = (o.props ?? {}) as Record<string, unknown>;
      const name = String(p.title ?? p.text ?? p.city ?? p.label ?? "").slice(0, 40);
      const label = TYPE_LABELS[o.type] ?? "kutu";
      return `${label.charAt(0).toLocaleUpperCase("tr")}${label.slice(1)}${name ? ` · ${name}` : ""}`;
    }
    const c = spec.components.find((x) => "id" in o && x.id === o.id);
    const label = c ? TYPE_LABELS[c.type] : "kutu";
    if (o.op === "remove") return `${label} silinecek`;
    if (o.op === "theme") return "Tuvalin rengi değişecek";
    if (o.op === "move") return `${label} taşınacak`;
    return `${label} güncellenecek`;
  });
  return parts.join(", ").slice(0, 120);
}

export async function getState(userId: string) {
  const st = await store.getCanvas(userId);
  return { ...st, spec: ensureLayouts(st.spec) };
}

// Yalnızca mesajın tamamı kısa bir onay/ret ise öneriye cevap sayılır ("ekle: süt" sayılmaz).
const YES = /^(evet|olur|tamam|kabul|ekle|ekleyelim|ekleyebilirsin|yap)(,?\s*(lütfen|ekle|olsun|ekleyelim|yap))?[.!\s]*$/i;
const NO = /^(hayır|hayir|gerek yok|istemem|istemiyorum|geç|gec|vazgeç|olmasın)(,?\s*(teşekkürler|sağ ol|gerek yok))?[.!\s]*$/i;

/** Şablon, ajan çıktısıyla aynı biçime çevrilir; tuval doluysa kutular mevcut olanların altına yerleşir. */
function templateOutput(t: Template, spec: CanvasSpec) {
  const bottom = Math.max(0, ...spec.components.map((c) => (c.layout ? c.layout.y + c.layout.h : 0)));
  const ops = t.build().map((op) => (op.op === "add" && op.layout ? { ...op, layout: { ...op.layout, y: (op.layout.y ?? 0) + bottom } } : op));
  return {
    reply: `${t.name} şablonunu hazırladım: ${t.blurb.toLocaleLowerCase("tr-TR")}. Örnek verileri kendi bilgilerinle değiştirebilir, istemediğin kutuyu silebilirsin.`,
    changes: ops.map((op) => ({ op, reason: "" })),
    proposals: [],
  };
}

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
    const tpl = matchTemplate(text);
    try {
      out = tpl ? templateOutput(tpl, state.spec) : await agent.run({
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

    // Z4: AI'ın ürettiği kutu doğrudan kaydedilmez; önce tuvalde önizleme olarak gösterilir
    // ve "Saklayayım mı?" diye sorulur. Evet → kaydedilir, Hayır → kaybolur.
    let drafts = out.proposals;
    if (out.changes.length) {
      const ops = out.changes.map((c) => (c.op.op === "add" && !c.op.id ? { ...c.op, id: newId() } : c.op));
      try {
        ops.reduce(applyOp, state.spec); // şemaya ve tuvale uyuyor mu? (kaydetmeden dener)
        drafts = [{ title: summarize(ops, state.spec), description: out.changes.map((c) => c.reason).filter(Boolean).join(" "), ops, source: "intent" as const }];
        const q = ops.every((o) => o.op === "remove") ? "Silinsin mi?" : ops.some((o) => o.op === "add") ? "Saklayayım mı?" : "Değişikliği saklayayım mı?";
        out.reply = `${out.reply} Önizlemesi tuvalde. ${q}`;
      } catch (e) {
        if (!(e instanceof OpError)) throw e;
        out.reply = `Bu isteği bir kutuya dönüştüremedim: ${e.message} Biraz farklı anlatır mısın?`;
        drafts = [];
      }
    }
    const proposalIds = addProposals(state, drafts);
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
    text: p.source === "intent" ? (fresh.length ? "Sakladım. Bir sonraki adım için bir önerim var." : "Sakladım. Kutuyu başlığından tutup taşıyabilir, köşesinden büyütebilirsin.") : (fresh.length ? "Ekledim. Sıradaki adım için bir önerim var." : "Ekledim."),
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
  if (viaChat || p.source === "intent") {
    pushMessage(state, { role: "assistant", text: p.source === "intent" ? "Tamam, saklamadım. Başka nasıl olsun istersin?" : "Tamam, eklemiyorum. Bunu hatırlayıp benzerlerini daha az önereceğim." });
  }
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

// ---------------------------------------------------------------- A2UI içe aktarma

export const MAX_A2UI_BYTES = 512 * 1024;

/**
 * A2UI dosyasından gelen kutuları doğrudan eklemez: sohbetteki istek gibi önce önizleme olur ve
 * "Saklayayım mı?" diye sorulur (Z4). Kimlikler yenilenir (mevcut kutularla çakışmasın), tablo bağları
 * yeni kimliklere taşınır, kutular mevcut tuvalin altına yerleşir. Hatalı dosya tuvale dokunmaz;
 * nedeni sohbette anlatılır (Z9).
 */
export async function importA2UI(userId: string, content: string, fileName = "A2UI dosyası") {
  return withLock(userId, async () => {
    const state = await store.getCanvas(userId);
    const name = fileName.replace(/[\r\n]/g, " ").slice(0, 80);
    pushMessage(state, { role: "user", text: `A2UI dosyasını içe aktar: ${name}` });
    const fail = async (why: string) => {
      pushMessage(state, { role: "assistant", text: `Bu dosyayı içe aktaramadım: ${why} Tuvaline dokunmadım.` });
      await store.saveCanvas(state);
      return state;
    };
    if (new TextEncoder().encode(content).length > MAX_A2UI_BYTES) return fail("Dosya 512 KB'tan büyük.");

    let imported: CanvasSpec;
    try {
      imported = fromA2UI(content);
    } catch (e) {
      if (e instanceof A2UIError || e instanceof OpError) return fail(e.message);
      throw e;
    }
    if (!imported.components.length) return fail("Dosyada tuvale eklenecek kutu yok.");

    const ids = new Map(imported.components.map((c) => [c.id, newId(c.type === "table" ? "tbl" : "c")]));
    const bottom = Math.max(0, ...ensureLayouts(state.spec).components.map((c) => c.layout!.y + c.layout!.h));
    // Tablolar önce: grafik, özet, form ve kasa ancak var olan bir tabloya bağlanabilir.
    const ordered = [...imported.components].sort((a, b) => Number(b.type === "table") - Number(a.type === "table"));
    const ops: Op[] = ordered.map((c) => {
      const props = { ...(c.props as Record<string, unknown>) };
      if (typeof props.tableId === "string") props.tableId = ids.get(props.tableId) ?? props.tableId;
      return { op: "add", id: ids.get(c.id), type: c.type, props, ...(c.layout ? { layout: { ...c.layout, y: c.layout.y + bottom } } : {}) } as Op;
    });
    if (!state.spec.components.length && imported.accent) ops.push({ op: "theme", accent: imported.accent });
    try {
      ops.reduce(applyOp, state.spec);
    } catch (e) {
      if (e instanceof OpError) return fail(e.message);
      throw e;
    }
    const n = imported.components.length;
    const [pid] = addProposals(state, [{ title: `A2UI dosyasından ${n} kutu`, description: name, ops, source: "intent" }]);
    pushMessage(state, { role: "assistant", text: `${name} dosyasındaki ${n} kutuyu okudum; hepsi doğrulamadan geçti. Önizlemesi tuvalde. Saklayayım mı?`, proposalIds: [pid] });
    await store.saveCanvas(state);
    return state;
  });
}

// ---------------------------------------------------------------- salt okunur paylaşım

export const SHARE_TOKEN = /^[A-Za-z0-9_-]{22,64}$/;

function shareToken() {
  const b = new Uint8Array(18); // 144 bit: tahmin edilemez
  globalThis.crypto.getRandomValues(b);
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Paylaşımı açar (varsa aynı bağlantıyı korur) ya da kapatır. Kapatınca eski bağlantı hemen çalışmaz olur. */
export async function setShare(userId: string, on: boolean) {
  return withLock(userId, async () => {
    const state = await store.getCanvas(userId);
    if (on && !state.share) state.share = { token: shareToken(), createdAt: new Date().toISOString() };
    if (!on) state.share = null;
    state.log.push({ id: newId("l"), at: now(), actor: "user", text: on ? "Tuval salt okunur bağlantıyla paylaşıldı" : "Paylaşım bağlantısı kapatıldı" });
    await store.saveCanvas(state);
    return state;
  });
}

/** Paylaşılan tuvalin yalnızca görünür kısmı: sohbet, geçmiş, öneriler ve kimlik bilgisi dışarı çıkmaz. */
export async function getShared(token: string) {
  if (!SHARE_TOKEN.test(token)) return null;
  const st = await store.findCanvasByShare(token);
  if (!st || st.share?.token !== token) return null;
  return { spec: ensureLayouts(st.spec), updatedAt: st.updatedAt };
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
    share: state.share?.token ?? null,
  };
}
export type PublicState = ReturnType<typeof publicState>;
