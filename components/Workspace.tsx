"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PublicState } from "@/lib/service";
import type { PublicUser } from "@/lib/types";
import type { Op } from "@/lib/spec";
import { ACCENTS, TYPE_LABELS, type ComponentType } from "@/lib/spec";
import { BlockBody, Ghost } from "./blocks";
import { Easel, Ledge, Palette, StockBox } from "./Atelier";
import Sprout from "./Sprout";
import { api, href, STATIC } from "@/lib/api";

const STARTERS = [
  "Aylık harcamalarımı takip etmek istiyorum",
  "Kuaför salonumun randevularını yönetmek istiyorum",
  "Bu haftanın yapılacakları: rapor yaz, faturayı öde, spora git",
];

const timeFmt = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" });

export default function Workspace({ initial, user }: { initial: PublicState; user: PublicUser }) {
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [tab, setTab] = useState<"chat" | "history">("chat");
  const [view, setView] = useState<"sheet" | "chat">("sheet");
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const prevIds = useRef(new Set(initial.spec.components.map((c) => c.id)));
  const logRef = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState("");
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flashNotice = (msg: string) => {
    setNotice(msg);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 4000);
  };
  const jump = (id: string) => {
    if (window.matchMedia("(max-width: 960px)").matches) setView("sheet");
    requestAnimationFrame(() => {
      document.getElementById(`blk-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      setFresh(new Set([id]));
      setTimeout(() => setFresh(new Set()), 2600);
    });
  };

  // Yeni eklenen bileşenleri fosforlu kalemle kısa süre vurgula: neyin değiştiği görünsün.
  useEffect(() => {
    const ids = state.spec.components.map((c) => c.id);
    const added = ids.filter((id) => !prevIds.current.has(id));
    prevIds.current = new Set(ids);
    if (!added.length) return;
    setFresh(new Set(added));
    const t = setTimeout(() => setFresh(new Set()), 2600);
    return () => clearTimeout(t);
  }, [state.spec]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [state.messages.length, thinking]);

  async function call(path: string, body?: unknown) {
    setBusy(true); setError(null);
    try {
      const res = await api(path, body);
      if (res.status === 401) { window.location.href = href("/giris"); return; }
      if (!res.ok) throw new Error(res.data.error ?? "İşlem tamamlanamadı.");
      setState(res.data);
    } catch (e) {
      setError((e as Error).message || "Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.");
    } finally {
      setBusy(false); setThinking(false);
    }
  }

  const send = (text: string) => {
    const t = text.trim();
    if (!t || busy) return;
    setDraft("");
    // iyimser: kullanıcının mesajı hemen görünsün
    setState((s) => ({ ...s, messages: [...s.messages, { id: "tmp", role: "user", text: t, at: new Date().toISOString() }] }));
    setThinking(true);
    call("/api/chat", { message: t });
  };
  const edit = (ops: Op[], reason: string) => call("/api/canvas/edit", { ops, reason });
  const respond = (id: string, action: "accept" | "dismiss") => call("/api/proposals", { id, action });

  // Önerileri sayfada ilgili bileşenin altına yerleştir; bağı olmayanlar en sona.
  const ghostsByAnchor = useMemo(() => {
    const ids = new Set(state.spec.components.map((c) => c.id));
    const map = new Map<string, typeof state.proposals>();
    for (const p of state.proposals) {
      const key = p.anchorId && ids.has(p.anchorId) ? p.anchorId : "__end__";
      map.set(key, [...(map.get(key) ?? []), p]);
    }
    return map;
  }, [state.proposals, state.spec]);

  const pendingIds = new Set(state.proposals.map((p) => p.id));
  const empty = state.spec.components.length === 0;
  const accent = state.spec.accent ?? "yesil";
  const prefs = (["accepted", "rejected"] as const).map((k) =>
    Object.entries(state.profile[k]).filter(([, n]) => n).map(([t, n]) => `${TYPE_LABELS[t as ComponentType]} (${n})`).join(", "));

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><Sprout /> filiz</div>
        <span className="mode-pill" title={STATIC ? "GitHub Pages demosu: veriler yalnızca bu tarayıcıda saklanır, kural tabanlı demo ajanı çalışır" : state.mode === "demo" ? "API anahtarı yok: kural tabanlı demo ajanı çalışıyor" : "Claude ile çalışıyor"}>
          {STATIC ? "Tarayıcı demosu" : state.mode === "demo" ? "Demo modu" : "Claude"}
        </span>
        <div className="spacer" />
        <span className="seg-label" id="seg-label">Öneriler</span>
        <div className="segmented" role="group" aria-labelledby="seg-label">
          {(["Kapalı", "Az", "Çok"] as const).map((label, i) => (
            <button key={label} aria-pressed={state.profile.suggestionLevel === i} disabled={busy}
              onClick={() => call("/api/canvas/settings", { suggestionLevel: i })}>{label}</button>
          ))}
        </div>
        <button className="btn" onClick={() => call("/api/canvas/undo")} disabled={busy || state.versions.length <= 1}>Geri al</button>
        <span className="user-name">{user.name}</span>
        <button className="btn btn-quiet" onClick={async () => { await api("/api/auth/logout"); window.location.href = href("/giris"); }}>Çıkış</button>
      </header>

      <div className="workspace" data-view={view}>
        <div className="mobile-tabs" role="tablist">
          <button role="tab" aria-selected={view === "sheet"} onClick={() => setView("sheet")}>Tuval</button>
          <button role="tab" aria-selected={view === "chat"} onClick={() => setView("chat")}>Sohbet{state.proposals.length ? ` (${state.proposals.length} öneri)` : ""}</button>
        </div>

        <main className="atelier">
          <Easel
            accent={accent}
            ledge={<>
              <Ledge spec={state.spec} busy={busy} onAdd={(op, label) => edit([op], `${label} eklendi`)} notice={flashNotice} />
              <p className="ledge-notice" role="status">{notice}</p>
            </>}
          >
            {empty && (
              <div className="canvas-empty">
                <h1>Bu tuval boş.</h1>
                <p>Ne lazım olduğunu sohbete yaz ya da aşağıdaki raftan bir parça seç. Tuval ihtiyacına göre şekillenir ve her adımda sana bir sonrakini önerir.</p>
                <div className="starters">
                  {STARTERS.map((s) => <button key={s} className="starter" disabled={busy} onClick={() => send(s)}>{s}</button>)}
                </div>
              </div>
            )}
            {state.spec.components.map((c) => (
              <div key={c.id} id={`blk-${c.id}`}>
                <section className={`block ${fresh.has(c.id) ? "is-new" : ""}`} aria-label={TYPE_LABELS[c.type]}>
                  <div className="block-tools">
                    <button className="icon-btn" title="Kaldır" aria-label={`${TYPE_LABELS[c.type]} bileşenini kaldır`} disabled={busy}
                      onClick={() => edit([{ op: "remove", id: c.id }], `${TYPE_LABELS[c.type]} kaldırıldı`)}>×</button>
                  </div>
                  <BlockBody c={c} spec={state.spec} edit={edit} />
                </section>
                {(ghostsByAnchor.get(c.id) ?? []).map((p) => <Ghost key={p.id} p={p} onRespond={respond} busy={busy} />)}
              </div>
            ))}
            {(ghostsByAnchor.get("__end__") ?? []).map((p) => <Ghost key={p.id} p={p} onRespond={respond} busy={busy} />)}
          </Easel>

          <div className="stool">
            <Palette accent={accent} busy={busy} onPick={(a) => edit([{ op: "theme", accent: a }], `Renk: ${ACCENTS[a].label}`)} />
            <StockBox spec={state.spec} onJump={jump} />
          </div>
        </main>

        <aside className="pane-side">
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === "chat"} onClick={() => setTab("chat")}>Sohbet</button>
            <button role="tab" aria-selected={tab === "history"} onClick={() => setTab("history")}>Geçmiş</button>
          </div>

          {tab === "chat" ? (
            <div className="chat">
              <div className="chat-log" ref={logRef} aria-live="polite">
                {state.messages.length === 0 && (
                  <p className="chat-hint">Merhaba {user.name}. <strong>Ne lazım?</strong> Bir cümleyle anlatman yeterli; tuvali birlikte dolduralım.</p>
                )}
                {state.messages.map((m) => (
                  <div key={m.id} className={`msg ${m.role}`}>
                    {m.text}
                    {m.proposalIds && m.proposalIds.length > 0 && (
                      <div className="mini-proposals">
                        {m.proposalIds.map((pid) => {
                          const p = state.proposals.find((x) => x.id === pid);
                          if (!p) return null;
                          return (
                            <div key={pid} className={`mini-proposal ${pendingIds.has(pid) ? "" : "done"}`}>
                              <span>{p.title}</span>
                              <button className="btn btn-leaf" disabled={busy} onClick={() => respond(pid, "accept")}>Evet</button>
                              <button className="btn btn-quiet" disabled={busy} onClick={() => respond(pid, "dismiss")}>Hayır</button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
                {thinking && <p className="typing" role="status">Sayfanı düşünüyorum…</p>}
              </div>
              {error && <p className="error-line" role="alert">{error}</p>}
              <form className="composer" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
                <label className="sr-only" htmlFor="composer">Mesajın</label>
                <textarea
                  id="composer" value={draft} onChange={(e) => setDraft(e.target.value)}
                  placeholder={empty ? "Örn. Kafemin günlük satışlarını görmek istiyorum" : "Örn. grafiği sil, limiti 8000 yap, “evet”"}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(draft); } }}
                />
                <div className="composer-row">
                  <small>Enter gönderir, Shift+Enter yeni satır</small>
                  <button className="btn btn-leaf" type="submit" disabled={busy || !draft.trim()}>Gönder</button>
                </div>
              </form>
            </div>
          ) : (
            <div className="history">
              <section>
                <h2>Sayfanın sürümleri</h2>
                <ol className="timeline">
                  {[...state.versions].reverse().map((v, i) => (
                    <li key={v.id} className={v.actor}>
                      {v.reason}
                      <time dateTime={v.at}>{timeFmt.format(new Date(v.at))} · {v.actor === "ai" ? "Filiz" : "Sen"}</time>
                      {i > 0 && <button className="btn" disabled={busy} onClick={() => call("/api/canvas/restore", { id: v.id })}>Bu sürüme dön</button>}
                    </li>
                  ))}
                </ol>
              </section>
              <section>
                <h2>Karar günlüğü</h2>
                {state.log.length === 0 ? <p className="prefs">Sayfada bir şey değiştiğinde nedenleriyle burada görünür.</p> : (
                  <ol className="timeline">
                    {[...state.log].reverse().map((l) => (
                      <li key={l.id} className={l.actor}>{l.text}<time dateTime={l.at}>{timeFmt.format(new Date(l.at))}</time></li>
                    ))}
                  </ol>
                )}
              </section>
              <section>
                <h2>Öğrendiğim tercihler</h2>
                <p className="prefs">
                  {prefs[0] || prefs[1]
                    ? <>Kabul ettiklerin: {prefs[0] || "henüz yok"}.<br />Geçtiklerin: {prefs[1] || "henüz yok"}.<br />İki kez geçtiğin türleri artık önermiyorum.</>
                    : "Önerileri kabul ettikçe ya da geçtikçe neyi sevdiğini öğreneceğim."}
                </p>
              </section>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
