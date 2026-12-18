"use client";
// Üst çubuktaki "Paylaş" paneli: salt okunur bağlantı ve A2UI olarak dışa aktarma.
import { useEffect, useRef, useState } from "react";
import type { CanvasSpec } from "@/lib/spec";
import { CATALOG_ID, toA2UIJsonl } from "@/lib/a2ui";
import { STATIC } from "@/lib/api";

export default function SharePanel({ spec, token, busy, setShare, importA2UI }: {
  spec: CanvasSpec; token: string | null; busy: boolean; setShare: (on: boolean) => void;
  importA2UI: (content: string, name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const url = token && typeof window !== "undefined" ? `${window.location.origin}/p/${token}` : "";

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* panoya erişim yoksa kullanıcı alandan kopyalar */ }
  };

  const [fileError, setFileError] = useState("");
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // aynı dosya tekrar seçilebilsin
    if (!file) return;
    if (file.size > 512 * 1024) { setFileError("Dosya 512 KB'tan büyük."); return; }
    setFileError("");
    importA2UI(await file.text(), file.name);
    setOpen(false); // önizleme tuvalde görünsün
  };

  const download = () => {
    const blob = new Blob([toA2UIJsonl(spec)], { type: "application/jsonl" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "blank-state-tuval.a2ui.jsonl";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="share" ref={ref}>
      <button className="btn" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>Paylaş</button>
      {open && (
        <div className="share-panel" role="dialog" aria-label="Paylaş ve dışa aktar">
          <section>
            <h3>Salt okunur bağlantı</h3>
            {STATIC ? (
              <p>Tarayıcı demosunda veriler yalnızca bu cihazda durduğu için bağlantı paylaşılamaz. Canlı sürümde kullanabilirsin.</p>
            ) : token ? (
              <>
                <p>Bağlantıya sahip herkes tuvalini görebilir; düzenleyemez. Sohbetin ve geçmişin görünmez.</p>
                <div className="share-row">
                  <input readOnly value={url} aria-label="Paylaşım bağlantısı" onFocus={(e) => e.currentTarget.select()} />
                  <button className="btn btn-leaf" onClick={copy}>{copied ? "Kopyalandı" : "Kopyala"}</button>
                </div>
                <button className="btn btn-quiet" disabled={busy} onClick={() => setShare(false)}>Paylaşımı kapat</button>
              </>
            ) : (
              <>
                <p>Tuvalini düzenlenemeyen bir bağlantıyla göster. Sohbetin, geçmişin ve hesap bilgin paylaşılmaz. İstediğin an kapatabilirsin.</p>
                <button className="btn btn-leaf" disabled={busy} onClick={() => setShare(true)}>Bağlantı oluştur</button>
              </>
            )}
          </section>
          <section>
            <h3>A2UI ile dışa ve içe aktar</h3>
            <p>Tuvali açık <a href="https://a2ui.org" target="_blank" rel="noopener noreferrer">A2UI 1.0</a> standardındaki mesajlar olarak indir ya da bir A2UI dosyasından kutu ekle. Kutular <a href={CATALOG_ID} target="_blank" rel="noopener noreferrer">Blank State kataloğuna</a> göre tanımlıdır.</p>
            <div className="share-actions">
              <button className="btn" onClick={download} disabled={spec.components.length === 0}>A2UI dosyasını indir (.jsonl)</button>
              <label className={`btn ${busy ? "is-disabled" : ""}`}>
                A2UI dosyasından yükle
                <input type="file" accept=".jsonl,.json,application/json,application/jsonl" className="visually-hidden" disabled={busy} onChange={pick} aria-label="A2UI dosyasından yükle" />
              </label>
            </div>
            <p className="share-hint">Yüklenen kutular hemen kaydedilmez: önce tuvalde önizlenir, Evet dersen eklenir.</p>
            {fileError && <p className="share-error" role="alert">{fileError}</p>}
          </section>
        </div>
      )}
    </div>
  );
}
