"use client";
// Atölye: şövale + tuval + raf (boya tüpleri) + tabure (palet ve stok kutusu).
import type { ReactNode } from "react";
import { ACCENTS, computeStat, TYPE_LABELS, type Accent, type CanvasComponent, type CanvasSpec } from "@/lib/spec";
import { PARTS } from "@/lib/parts";
import type { Op } from "@/lib/spec";

const nf = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const BAND: Record<string, string> = Object.fromEntries(PARTS.map((p) => [p.type, p.band]));
BAND.divider = "#8a8f98";

export function Easel({ accent, children, ledge }: { accent: Accent; children: ReactNode; ledge: ReactNode }) {
  return (
    <div className="easel">
      <div className="easel-crossbar wood" aria-hidden="true"><i /><i /><i /></div>
      <div className="easel-mast wood" aria-hidden="true" />
      <div className="easel-leg back wood" aria-hidden="true" />
      <div className="easel-leg left wood" aria-hidden="true" />
      <div className="easel-leg right wood" aria-hidden="true" />
      <div className="easel-lowbar wood" aria-hidden="true" />
      <article className="canvas" aria-label="Tuvalin" style={{ ["--accent" as string]: ACCENTS[accent].hex }}>
        {children}
      </article>
      {ledge}
    </div>
  );
}

export function Ledge({ spec, busy, onAdd, notice }: {
  spec: CanvasSpec; busy: boolean; onAdd: (op: Op, label: string) => void; notice: (msg: string) => void;
}) {
  return (
    <div className="ledge">
      <div className="ledge-wood wood" aria-hidden="true" />
      <div className="tubes" role="toolbar" aria-label="Tuvale parça ekle">
        {PARTS.map((p) => {
          const r = p.build(spec);
          const disabled = "disabled" in r;
          return (
            <button
              key={p.type}
              className={`tube ${disabled ? "is-off" : ""}`}
              style={{ ["--band" as string]: p.band }}
              title={disabled ? r.disabled : p.hint}
              aria-disabled={disabled || busy}
              aria-label={`${p.label} ekle${disabled ? ` (${r.disabled})` : ""}`}
              onClick={() => {
                if (busy) return;
                if ("disabled" in r) notice(r.disabled);
                else onAdd(r.op, p.label);
              }}
            >
              <span className="tube-crimp" aria-hidden="true" />
              <span className="tube-body">
                <span className="tube-band" aria-hidden="true" />
                <span className="tube-label">{p.label}<small aria-hidden="true">12 ml</small></span>
              </span>
              <span className="tube-cap" aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Palet üzerindeki boya lekelerinin yerleri (% cinsinden, paletin şekline göre).
const BLOB_POS: [number, number][] = [[16, 44], [27, 22], [45, 14], [64, 17], [80, 31], [84, 55], [70, 74], [33, 70]];

export function Palette({ accent, busy, onPick }: { accent: Accent; busy: boolean; onPick: (a: Accent) => void }) {
  return (
    <section className="palette-card" aria-labelledby="palette-title">
      <h2 id="palette-title" className="stool-title">Renk</h2>
      <div className="palette" role="radiogroup" aria-label="Tuvalin rengi">
        {/* önceki kullanımlardan kalan boya izleri */}
        <span className="palette-smear" aria-hidden="true" style={{ left: "20%", top: "56%", width: 58, height: 22, background: "#1f4e9c" }} />
        <span className="palette-smear" aria-hidden="true" style={{ left: "58%", top: "28%", width: 46, height: 18, background: "#c99400" }} />
        <span className="palette-smear" aria-hidden="true" style={{ left: "62%", top: "64%", width: 52, height: 20, background: "#c84b73" }} />
        <span className="palette-hole" aria-hidden="true" />

        {(Object.keys(ACCENTS) as Accent[]).map((k, i) => (
          <button
            key={k}
            role="radio"
            aria-checked={accent === k}
            aria-label={ACCENTS[k].label}
            title={ACCENTS[k].label}
            disabled={busy}
            className={`blob blob-${i % 4}`}
            style={{ left: `${BLOB_POS[i][0]}%`, top: `${BLOB_POS[i][1]}%`, background: ACCENTS[k].hex }}
            onClick={() => accent !== k && onPick(k)}
          />
        ))}
      </div>
      <p className="stool-note">Bir boyaya dokun: tuvaldeki grafikler, özet çubuğu ve başlığın altındaki fırça izi o renge boyanır.</p>
    </section>
  );
}

function detail(c: CanvasComponent, spec: CanvasSpec): string {
  switch (c.type) {
    case "table": return `${c.props.title} · ${c.props.rows.length} satır`;
    case "checklist": return `${c.props.title} · ${c.props.items.filter((i) => i.done).length}/${c.props.items.length} tamam`;
    case "stat": {
      const v = computeStat(c.props, spec);
      const over = c.props.limit !== undefined && v !== null && v > c.props.limit;
      return `${c.props.label} · ${v === null ? "—" : nf.format(v)}${c.props.unit ? ` ${c.props.unit}` : ""}${over ? " · limit aşıldı" : ""}`;
    }
    case "chart": return c.props.title;
    case "form": return c.props.title;
    case "heading": return c.props.text;
    case "note": case "text": return c.props.text ? c.props.text.slice(0, 40) : "boş";
    case "divider": return "";
  }
}

export function StockBox({ spec, onJump }: { spec: CanvasSpec; onJump: (id: string) => void }) {
  const tables = spec.components.filter((c) => c.type === "table").length;
  const rows = spec.components.reduce((n, c) => n + (c.type === "table" ? c.props.rows.length : 0), 0);
  return (
    <section className="stock-box" aria-labelledby="stock-title">
      <div className="stock-head">
        <h2 id="stock-title" className="stool-title">Tüp kutusu: tuvaldekiler</h2>
        <span className="stock-sum">{spec.components.length} parça{tables ? ` · ${tables} tablo, ${rows} kayıt` : ""}</span>
      </div>
      {spec.components.length === 0 ? (
        <p className="stock-empty">Kutu henüz boş. Tuvale eklediğin her parça burada, kaç kayıt içerdiğiyle birlikte görünür.</p>
      ) : (
        <ul className="stock-list">
          {spec.components.map((c) => (
            <li key={c.id}>
              <button onClick={() => onJump(c.id)}>
                <span className="mini-tube" style={{ ["--band" as string]: BAND[c.type] }} aria-hidden="true" />
                <span className="stock-type">{TYPE_LABELS[c.type].charAt(0).toLocaleUpperCase("tr") + TYPE_LABELS[c.type].slice(1)}</span>
                <span className="stock-detail">{detail(c, spec)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
