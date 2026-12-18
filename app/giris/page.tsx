"use client";
import { useState } from "react";
import Sprout from "@/components/Sprout";
import { api, href, STATIC } from "@/lib/api";

export default function Giris() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError(null);
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const res = await api(`/api/auth/${mode === "login" ? "login" : "register"}`, data);
      if (!res.ok) throw new Error(res.data.error);
      window.location.href = href("/");
    } catch (err) {
      setError((err as Error).message || "Bağlantı kurulamadı.");
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <section className="auth-story">
        <div className="brand"><Sprout size={26} /> Blank State</div>
        <h1>Boş bir tuvalle başla.</h1>
        <p>Ne lazım olduğunu anlat. Blank State tuvalini kurar, her adımda bir sonrakini önerir; sen “ekle” ya da “geç” dersin. Tuval seninle birlikte büyür.</p>
        <div className="auth-demo" aria-hidden="true">
          <div className="sheet">
            <div className="h2" style={{ marginBottom: 14 }}>Aylık harcamalar</div>
            <div className="sk-line" style={{ width: "100%", height: 8, opacity: .8, background: "var(--ink)" }} />
            {[92, 74, 85].map((w) => <div key={w} className="sk-line" style={{ width: `${w}%`, height: 5, margin: "9px 0", opacity: .25, background: "var(--ink)" }} />)}
            <div className="ghost" style={{ margin: "18px 0 0" }}>
              <div className="ghost-sketch"><div className="sk-bars">{[90, 60, 35].map((w) => <div key={w} className="sk-line" style={{ width: `${w}%`, height: 8 }} />)}</div></div>
              <div>
                <p className="ghost-title">Kategori grafiği ekleyeyim mi?</p>
                <p className="ghost-desc">Hangi kategorinin payının büyük olduğunu bir bakışta görürsün.</p>
                <div className="ghost-actions"><span className="btn btn-leaf">Ekle</span><span className="btn btn-quiet">Geç</span></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="auth-form-wrap">
        <form className="auth-form" onSubmit={submit}>
          <h2>{mode === "login" ? "Tuvaline dön" : "Tuvalini oluştur"}</h2>
          {mode === "register" && (
            <label>Adın<input name="name" autoComplete="given-name" required /></label>
          )}
          <label>E-posta<input name="email" type="email" autoComplete="email" required /></label>
          <label>Şifre<input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} required /></label>
          {error && <p className="stat-warn" role="alert">{error}</p>}
          {STATIC && <p className="auth-switch">Bu bir tarayıcı demosu: hesabın ve tuvalin yalnızca bu tarayıcıda saklanır, hiçbir yere gönderilmez.</p>}
          <button className="btn btn-leaf" type="submit" disabled={busy} style={{ justifyContent: "center", padding: "10px" }}>
            {mode === "login" ? "Giriş yap" : "Hesap oluştur"}
          </button>
          <p className="auth-switch">
            {mode === "login" ? "Hesabın yok mu? " : "Zaten hesabın var mı? "}
            <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(null); }}>
              {mode === "login" ? "Hesap oluştur" : "Giriş yap"}
            </button>
          </p>
        </form>
      </div>
    </div>
  );
}
