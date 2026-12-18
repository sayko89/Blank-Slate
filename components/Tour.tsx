"use client";
// "Nasıl çalışır?" simülasyonu: sahte bir imleç gerçek arayüzde dolaşır, sohbete yazar,
// önizlemeyi "Evet" ile saklar, kutuyu taşıyıp büyütür, raftan tüp seçer, paletten renk değiştirir. Kullanıcının kendi
// verisine dokunmaz: tur boyunca ekranda geçici bir kopya gösterilir.
import { useCallback, useEffect, useRef, useState } from "react";
import { applyOp, applyOps, emptySpec, newId, type CanvasSpec } from "@/lib/spec";
import { DemoAgent } from "@/lib/agent/demo";
import { PARTS } from "@/lib/parts";
import type { PublicState } from "@/lib/service";
import type { ChatMessage, Proposal } from "@/lib/types";

const SEEN = "blankstate:tour-seen";
const REQUEST = "Final sınavıma geri sayım koy: 15 Ocak 09:00";

type Rect = { x: number; y: number; w: number; h: number };
interface Bubble { title: string; text: string; rect: Rect | null }

export interface TourApi {
  active: boolean;
  display: PublicState | null;
  start: () => void;
  overlay: React.ReactNode;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const narrow = () => typeof window !== "undefined" && window.matchMedia("(max-width: 960px)").matches;

export function shouldAutoStart(state: PublicState) {
  try {
    return state.spec.components.length === 0 && state.messages.length === 0 && !localStorage.getItem(SEEN);
  } catch {
    return false;
  }
}

/** Turda gösterilecek ara durumları, gerçek demo ajanı ve öneri motoruyla üretir. */
async function buildFrames(base: PublicState) {
  const now = new Date().toISOString();
  const msg = (role: ChatMessage["role"], text: string, proposalIds?: string[]): ChatMessage => ({ id: newId("m"), role, text, at: now, proposalIds });
  const frame = (spec: CanvasSpec, proposals: Proposal[], messages: ChatMessage[]): PublicState =>
    ({ ...base, spec, proposals, messages, versions: base.versions.slice(0, 1), log: [] });

  const empty = frame(emptySpec(), [], []);
  const out = await new DemoAgent().run({
    spec: emptySpec(), message: REQUEST, history: [],
    profile: { accepted: {}, rejected: {}, suggestionLevel: 0 }, maxProposals: 0,
  });
  const ops = out.changes.map((c) => (c.op.op === "add" && !c.op.id ? { ...c.op, id: newId() } : c.op));
  const intent: Proposal = { id: newId("p"), title: "Final sınavı için geri sayım", description: "", ops, source: "intent", createdAt: now };
  const m1 = [msg("user", REQUEST), msg("assistant", `${out.reply} Önizlemesi tuvalde. Saklayayım mı?`, [intent.id])];
  const afterChat = frame(emptySpec(), [intent], m1);

  const spec1 = applyOps(emptySpec(), ops);
  const m2 = [...m1, msg("assistant", "Sakladım. Kutuyu başlığından tutup taşıyabilir, köşesinden büyütebilirsin.")];
  const afterAccept = frame(spec1, [], m2);
  const box = spec1.components[0];
  const afterMove = frame(applyOp(spec1, { op: "move", id: box.id, layout: { ...box.layout!, x: 3, y: 1, w: box.layout!.w + 2, h: box.layout!.h + 1 } }), [], m2);
  const spec2 = afterMove.spec;

  const note = PARTS.find((p) => p.type === "note")!.build(spec2);
  const spec3 = "op" in note && note.op.op === "add"
    ? applyOp(spec2, { ...note.op, props: { text: "Sınavdan önce 3. ve 5. bölümü tekrar et.", tone: "info" } })
    : spec2;
  const afterNote = { ...afterMove, spec: spec3 };
  const afterColor = { ...afterNote, spec: applyOp(spec3, { op: "theme", accent: "pembe" }) };
  return { empty, afterChat, afterAccept, afterMove, afterNote, afterColor };
}

export function useTour(opts: {
  base: PublicState;
  setDraft: (s: string) => void;
  setView: (v: "sheet" | "chat") => void;
}): TourApi {
  const [display, setDisplay] = useState<PublicState | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number; click: boolean } | null>(null);
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const run = useRef(0);
  const { base, setDraft, setView } = opts;
  const TOTAL = 8;

  const stop = useCallback(() => {
    run.current++;
    setDisplay(null); setCursor(null); setBubble(null); setDone(false); setDraft("");
    try { localStorage.setItem(SEEN, "1"); } catch { /* yok say */ }
  }, [setDraft]);

  const start = useCallback(async () => {
    const id = ++run.current;
    const alive = () => run.current === id;
    const fast = reduced();
    const wait = (ms: number) => sleep(fast ? Math.min(ms, 900) : ms);
    const frames = await buildFrames(base);
    if (!alive()) return;
    setDone(false);
    setDisplay(frames.empty);

    const find = async (sel: string, view?: "sheet" | "chat"): Promise<Rect | null> => {
      if (view && narrow()) { setView(view); await sleep(120); }
      const el = document.querySelector(sel) as HTMLElement | null;
      if (!el) return null;
      el.scrollIntoView({ behavior: fast ? "auto" : "smooth", block: "center", inline: "nearest" });
      // kaydırma bitene kadar bekle: konum iki ölçümde aynı kalınca hazır
      let prev = el.getBoundingClientRect();
      for (let i = 0; i < 30; i++) {
        await sleep(60);
        const now = el.getBoundingClientRect();
        if (Math.abs(now.top - prev.top) < 0.5 && Math.abs(now.left - prev.left) < 0.5 && i > 1) break;
        prev = now;
      }
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    };
    const say = (n: number, title: string, text: string, rect: Rect | null) => { setStep(n); setBubble({ title, text, rect }); };
    // Tuval değişince öğeler yer değiştirir: vurguyu ve imleci yeni konuma taşı (kaydırmadan).
    const refresh = async (sel: string) => {
      await sleep(120);
      const el = document.querySelector(sel) as HTMLElement | null;
      if (!el) return;
      let prev = el.getBoundingClientRect();
      for (let i = 0; i < 25; i++) {
        await sleep(60);
        const now = el.getBoundingClientRect();
        if (Math.abs(now.top - prev.top) < 0.5 && Math.abs(now.left - prev.left) < 0.5 && i > 2) break;
        prev = now;
      }
      const b = el.getBoundingClientRect();
      const rect = { x: b.left, y: b.top, w: b.width, h: b.height };
      setBubble((bb) => (bb ? { ...bb, rect } : bb));
      setCursor((c) => (c ? { ...c, x: rect.x + Math.min(rect.w / 2, rect.w - 12), y: rect.y + rect.h / 2 } : c));
    };
    const moveTo = async (r: Rect | null) => {
      if (!r) return;
      setCursor({ x: r.x + Math.min(r.w / 2, r.w - 12), y: r.y + r.h / 2, click: false });
      await wait(950);
    };
    const click = async () => {
      setCursor((c) => (c ? { ...c, click: true } : c));
      await sleep(260);
      setCursor((c) => (c ? { ...c, click: false } : c));
    };

    let r = await find(".canvas", "sheet");
    setCursor(r ? { x: r.x + r.w / 2, y: r.y + r.h * 0.75, click: false } : null);
    say(1, "Bu senin tuvalin", "Boş başlar. Ne lazım olduğunu anlattıkça, ihtiyacına göre şekillenir.", r);
    await wait(3200); if (!alive()) return;

    r = await find("#composer", "chat");
    say(2, "Ne istediğini yaz", "Bir cümle yeter. Teknik bir şey bilmen gerekmiyor.", r);
    await moveTo(r); await click();
    for (let i = 1; i <= REQUEST.length; i++) {
      if (!alive()) return;
      setDraft(REQUEST.slice(0, i));
      await sleep(fast ? 4 : 38);
    }
    r = await find(".composer .btn-leaf", "chat");
    await moveTo(r); await click(); if (!alive()) return;
    setDraft(""); setDisplay(frames.afterChat);
    await wait(500);

    r = await find(".ask", "sheet");
    say(3, "Önce önizleme gelir", "Kesik çizgili kutu henüz kaydedilmedi. Beğenirsen Evet, istemezsen Hayır: Hayır dersen iz bırakmadan kaybolur.", r);
    await moveTo(r); await wait(3000); if (!alive()) return;

    r = await find(".ask .btn-leaf", "sheet");
    say(4, "Evet dedin, tuvale sabitlendi", "Geri sayım artık senin tuvalinde. Sayfayı yenilesen de, başka cihazdan girsen de yerinde durur.", r);
    await moveTo(r); await click(); if (!alive()) return;
    setDisplay(frames.afterAccept);
    await refresh(".board .box");
    await wait(2400); if (!alive()) return;

    r = await find(".board .box-grip", "sheet");
    say(5, "Tut, taşı, köşeden büyüt", "Kutuyu başlığından tutup sürükle; sağ alt köşesinden büyüt ya da küçült. Yeni yeri kaydedilir.", r);
    await moveTo(r); await click(); if (!alive()) return;
    setDisplay(frames.afterMove);
    await refresh(".board .box-resize");
    await wait(2600); if (!alive()) return;

    r = await find('.tube[aria-label^="Not ekle"]', "sheet");
    say(6, "Raftan kendin de ekleyebilirsin", "Her tüp bir parça: tablo, liste, grafik, not… Dokun ya da tutup tuvalde istediğin yere sürükle.", r);
    await moveTo(r); await click(); if (!alive()) return;
    setDisplay(frames.afterNote);
    await refresh('.tube[aria-label^="Not ekle"]');
    await wait(2600); if (!alive()) return;

    r = await find('.blob[aria-label="Pembe"]', "sheet");
    say(7, "Rengini paletten seç", "Bir boyaya dokun; grafikler, özet çubuğu ve başlık o renge boyanır.", r);
    await moveTo(r); await click(); if (!alive()) return;
    setDisplay(frames.afterColor);
    await refresh('.blob[aria-label="Pembe"]');
    await wait(2600); if (!alive()) return;

    r = await find(".stock-box", "sheet");
    say(8, "Tüp kutusu: tuvalde ne var?", "Her parçayı ve kaç kayıt tuttuğunu burada görürsün. Bir satıra dokunursan o parçaya gidersin.", r);
    await moveTo(r); await wait(3200); if (!alive()) return;

    setCursor(null);
    setDone(true);
    say(8, "Sıra sende", "Bu bir gösterimdi; tuvalin hâlâ boş. Sohbete ne istediğini yaz ya da raftan bir tüp seç.", null);
  }, [base, setDraft, setView]);

  // Pencere boyutu değişirse balonu merkeze al (konumlar eski kalmasın).
  useEffect(() => {
    if (!display) return;
    const onResize = () => setBubble((b) => (b ? { ...b, rect: null } : b));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [display]);

  useEffect(() => {
    if (!display) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") stop(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [display, stop]);

  let overlay: React.ReactNode = null;
  if (display) {
    const r = bubble?.rect;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const bw = Math.min(320, vw - 32);
    let left = vw / 2 - bw / 2, top = vh / 2 - 80;
    if (r) {
      left = Math.min(Math.max(16, r.x + r.w / 2 - bw / 2), vw - bw - 16);
      const below = r.y + r.h + 16;
      top = below + 150 < vh ? below : Math.max(16, r.y - 170);
      if (r.h > vh * 0.6) top = Math.min(vh - 190, r.y + 40);
    }
    overlay = (
      <>
        <div className="tour-shield" aria-hidden="true" />
        {r && <div className="tour-focus" style={{ left: r.x - 6, top: r.y - 6, width: r.w + 12, height: r.h + 12 }} />}
        {cursor && (
          <svg className={`tour-cursor ${cursor.click ? "click" : ""}`} style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 2l7.5 19 2.6-7.4L21 11z" fill="#1d2a44" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
        )}
        {bubble && (
          <div className="tour-bubble" role="dialog" aria-live="polite" aria-label="Nasıl çalışır" style={{ left, top, width: bw }}>
            <strong>{bubble.title}</strong>
            {bubble.text}
            <div className="tour-step">
              <span>{done ? "Gösterim bitti" : `Adım ${step} / ${TOTAL}`}</span>
              <span style={{ display: "flex", gap: 6 }}>
                {done ? (
                  <>
                    <button onClick={() => start()}>Tekrar izle</button>
                    <button onClick={stop} style={{ background: "var(--leaf)" }}>Başla</button>
                  </>
                ) : (
                  <button onClick={stop}>Atla</button>
                )}
              </span>
            </div>
          </div>
        )}
        {!done && (
          <div className="tour-pill" role="status">
            <span className="tour-pill-text">Nasıl çalıştığını gösteriyorum. Senin tuvaline dokunulmuyor.</span>
            <button className="btn" onClick={stop}>Atla (Esc)</button>
          </div>
        )}
      </>
    );
  }

  return { active: display !== null, display, start, overlay };
}
