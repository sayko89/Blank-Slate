"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PublicState } from "@/lib/service";
import type { PublicUser } from "@/lib/types";
import type { Op } from "@/lib/spec";
import { ACCENTS, TYPE_LABELS, type ComponentType } from "@/lib/spec";
import Board from "./Board";
import SharePanel from "./SharePanel";
import { Easel, Ledge, Palette, StockBox } from "./Atelier";
import Sprout from "./Sprout";
import { api, href, STATIC } from "@/lib/api";
import { shouldAutoStart, useTour } from "./Tour";

import { TEMPLATES, templateMessage } from "@/lib/templates";

const STARTERS = [
  "Final sınavıma geri sayım koy: 15 Ocak 09:00",
  "İstanbul hava durumu",
  "Bugünkü yapılacaklarım: rapor yaz, faturayı öde, spora git",
];

const MODE_LABEL: Record<string, string> = { gemini: "Gemini Flash", openrouter: "OpenRouter", claude: "Claude", demo: "Kural motoru" };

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
  const tour = useTour({ base: state, setDraft, setView });
  const S = tour.display ?? state;
  useEffect(() => {
    if (shouldAutoStart(initial)) { const t = setTimeout(() => tour.start(), 700); return () => clearTimeout(t); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    const ids = S.spec.components.map((c) => c.id);
    const added = ids.filter((id) => !prevIds.current.has(id));
    prevIds.current = new Set(ids);
    if (!added.length) return;
    setFresh(new Set(added));
    const t = setTimeout(() => setFresh(new Set()), 2600);
    return () => clearTimeout(t);
  }, [S.spec]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [S.messages.length, thinking]);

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

  // Tuvalde yalnızca kullanıcının kendi isteğinden doğan değişiklik önizlenir; ek öneriler sohbette kalır.
  const preview = [...S.proposals].reverse().find((p) => p.source === "intent") ?? null;

  const pendingIds = new Set(S.proposals.map((p) => p.id));
  const empty = S.spec.components.length === 0;
  const accent = S.spec.accent ?? "yesil";
  const prefs = (["accepted", "rejected"] as const).map((k) =>
    Object.entries(S.profile[k]).filter(([, n]) => n).map(([t, n]) => `${TYPE_LABELS[t as ComponentType]} (${n})`).join(", "));

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><Sprout /> Blank State</div>
        <span className="mode-pill" title={STATIC ? "GitHub Pages demosu: veriler yalnızca bu tarayıcıda saklanır, kural tabanlı niyet motoru çalışır" : S.mode === "demo" ? "LLM anahtarı tanımlı değil: kural tabanlı niyet motoru çalışıyor" : `${MODE_LABEL[S.mode]} ile çalışıyor; yanıt vermezse kural motoruna geçer`}>
          {STATIC ? "Tarayıcı demosu" : MODE_LABEL[S.mode]}
        </span>
        <button className="btn btn-quiet how-top" onClick={() => tour.start()} disabled={tour.active}>Nasıl çalışır?</button>
        <div className="spacer" />
        <span className="seg-label" id="seg-label">Öneriler</span>
        <div className="segmented" role="group" aria-labelledby="seg-label">
          {(["Kapalı", "Az", "Çok"] as const).map((label, i) => (
            <button key={label} aria-pressed={S.profile.suggestionLevel === i} disabled={busy}
              onClick={() => call("/api/canvas/settings", { suggestionLevel: i })}>{label}</button>
          ))}
        </div>
        <button className="btn" onClick={() => call("/api/canvas/undo")} disabled={busy || S.versions.length <= 1}>Geri al</button>
        <SharePanel spec={S.spec} token={S.share ?? null} busy={busy} setShare={(on) => call("/api/share", { on })} importA2UI={(content, name) => call("/api/a2ui/import", { content, name })} />
        <span className="user-name">{user.name}</span>
        <button className="btn btn-quiet" onClick={async () => { await api("/api/auth/logout"); window.location.href = href("/giris"); }}>Çıkış</button>
      </header>

      <div className="workspace" data-view={view}>
        <div className="mobile-tabs" role="tablist">
          <button role="tab" aria-selected={view === "sheet"} onClick={() => setView("sheet")}>Tuval</button>
          <button role="tab" aria-selected={view === "chat"} onClick={() => setView("chat")}>Sohbet{S.proposals.length ? ` (${S.proposals.length} öneri)` : ""}</button>
        </div>

        <main className="atelier">
          <Easel
            accent={accent}
            ledge={<>
              <Ledge spec={S.spec} busy={busy} onAdd={(op, label) => edit([op], `${label} eklendi`)} notice={flashNotice} />
              <p className="ledge-notice" role="status">{notice}</p>
            </>}
          >
            <Board
              spec={S.spec}
              proposal={preview}
              busy={busy}
              fresh={fresh}
              edit={edit}
              respond={respond}
              empty={
                <div className="canvas-empty">
                  <h1>Bu tuval boş.</h1>
                  <p>Ne istediğini sohbete yaz: “Final sınavıma geri sayım koy”, “İstanbul hava durumu”, “Bugünkü yapılacaklarım”. Ya da aşağıdaki raftan bir tüpü tuvale sürükle.</p>
                  <div className="starters">
                    {STARTERS.map((s) => <button key={s} className="starter" disabled={busy} onClick={() => send(s)}>{s}</button>)}
                  </div>
                  <div className="templates" role="group" aria-label="Sektör şablonları">
                    <span className="templates-label">ya da bir şablonla başla</span>
                    {TEMPLATES.map((t) => (
                      <button key={t.id} className="template" disabled={busy} onClick={() => send(templateMessage(t))}>
                        <b>{t.name}</b>
                        <span>{t.blurb}</span>
                      </button>
                    ))}
                  </div>
                  <button className="btn how" onClick={() => tour.start()}>Nasıl çalıştığını 30 saniyede izle</button>
                </div>
              }
            />
          </Easel>

          <div className="stool">
            <Palette accent={accent} busy={busy} onPick={(a) => edit([{ op: "theme", accent: a }], `Renk: ${ACCENTS[a].label}`)} />
            <StockBox spec={S.spec} onJump={jump} />
          </div>
          <div className="floor" aria-hidden="true" />
        </main>

        <aside className="pane-side">
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === "chat"} onClick={() => setTab("chat")}>Sohbet</button>
            <button role="tab" aria-selected={tab === "history"} onClick={() => setTab("history")}>Geçmiş</button>
          </div>

          {tab === "chat" ? (
            <div className="chat">
              <div className="chat-log" ref={logRef} aria-live="polite">
                {S.messages.length === 0 && (
                  <p className="chat-hint">Merhaba {user.name}. <strong>Ne lazım?</strong> Bir cümleyle anlatman yeterli; tuvali birlikte dolduralım.</p>
                )}
                {S.messages.map((m) => (
                  <div key={m.id} className={`msg ${m.role}`}>
                    {m.text}
                    {m.proposalIds && m.proposalIds.length > 0 && (
                      <div className="mini-proposals">
                        {m.proposalIds.map((pid) => {
                          const p = S.proposals.find((x) => x.id === pid);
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
                  {[...S.versions].reverse().map((v, i) => (
                    <li key={v.id} className={v.actor}>
                      {v.reason}
                      <time dateTime={v.at}>{timeFmt.format(new Date(v.at))} · {v.actor === "ai" ? "Blank State" : "Sen"}</time>
                      {i > 0 && <button className="btn" disabled={busy} onClick={() => call("/api/canvas/restore", { id: v.id })}>Bu sürüme dön</button>}
                    </li>
                  ))}
                </ol>
              </section>
              <section>
                <h2>Karar günlüğü</h2>
                {S.log.length === 0 ? <p className="prefs">Sayfada bir şey değiştiğinde nedenleriyle burada görünür.</p> : (
                  <ol className="timeline">
                    {[...S.log].reverse().map((l) => (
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
      {tour.overlay}
    </div>
  );
}
