"use client";
// Atölye: şövale + tuval + raf (boya tüpleri) + tabure (palet ve stok kutusu).
import { useRef, useState, type ReactNode } from "react";
import { ACCENTS, computeStat, GRID_COLS, SIZES, TYPE_LABELS, type ComponentType, type Accent, type CanvasComponent, type CanvasSpec } from "@/lib/spec";
import { PARTS } from "@/lib/parts";
import type { Op } from "@/lib/spec";

const nf = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const BAND: Record<string, string> = Object.fromEntries(PARTS.map((p) => [p.type, p.band]));
BAND.divider = "#8a8f98";
BAND.countdown ??= "#c84b73"; BAND.clock ??= "#23262b"; BAND.weather ??= "#17807e"; BAND.link ??= "#1f4e9c"; BAND.register ??= "#b8322a";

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

// ---------- sürükle-bırak: tüpü tuvalde istenen yere bırak ----------

interface DragState { label: string; band: string; x: number; y: number; over: boolean; cell: { left: number; top: number; width: number; height: number }; layout: { x: number; y: number } }

const ROW_H = 56, GAP = 12;

/** İmlecin altındaki ızgara hücresini bulur: kutu bırakılınca sol üst köşesi oraya oturur. */
function dropSlot(px: number, py: number, type: ComponentType) {
  const board = document.querySelector(".board") as HTMLElement | null;
  if (!board) return null;
  const r = board.getBoundingClientRect();
  const colW = Number(board.dataset.colw) || 50;
  const sz = SIZES[type];
  const over = px >= r.left && px <= r.right && py >= r.top - 20 && py <= r.bottom + 20;
  const x = Math.min(GRID_COLS - sz.w, Math.max(0, Math.floor((px - r.left) / (colW + GAP)) - Math.floor(sz.w / 2)));
  const y = Math.max(0, Math.floor((py - r.top) / (ROW_H + GAP)));
  return {
    over,
    layout: { x, y },
    cell: { left: r.left + x * (colW + GAP), top: r.top + y * (ROW_H + GAP), width: sz.w * colW + (sz.w - 1) * GAP, height: sz.h * ROW_H + (sz.h - 1) * GAP },
  };
}

export function Ledge({ spec, busy, onAdd, notice }: {
  spec: CanvasSpec; busy: boolean; onAdd: (op: Op, label: string) => void; notice: (msg: string) => void;
}) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const press = useRef<{ x: number; y: number; moved: boolean; id: number } | null>(null);
  const justDragged = useRef(false); // sürüklemenin sonundaki "click" olayını yok saymak için

  const autoScroll = (y: number) => {
    const sc = document.querySelector(".atelier") as HTMLElement | null;
    if (!sc) return;
    const r = sc.getBoundingClientRect();
    if (y < r.top + 70) sc.scrollBy(0, -14);
    else if (y > r.bottom - 70) sc.scrollBy(0, 14);
  };

  return (
    <div className="ledge">
      <div className="ledge-wood wood" aria-hidden="true" />
      <p className="ledge-hint">Tüpe dokun ya da tutup tuvalde istediğin yere sürükle.</p>
      <div className="tubes" role="toolbar" aria-label="Tuvale parça ekle">
        {PARTS.map((p) => {
          const r = p.build(spec);
          const disabled = "disabled" in r;
          const place = (layout?: { x: number; y: number }) => {
            if (busy) return;
            if ("disabled" in r) { notice(r.disabled); return; }
            const op = layout && r.op.op === "add" ? { ...r.op, afterId: undefined, layout } : r.op;
            onAdd(op, p.label);
          };
          return (
            <button
              key={p.type}
              className={`tube ${disabled ? "is-off" : ""} ${drag?.label === p.label ? "is-lifted" : ""}`}
              style={{ ["--band" as string]: p.band }}
              title={disabled ? r.disabled : `${p.hint}. Dokun ya da tuvale sürükle.`}
              aria-disabled={disabled || busy}
              aria-label={`${p.label} ekle${disabled ? ` (${r.disabled})` : ""}`}
              onPointerDown={(e) => {
                if (busy || disabled || e.button !== 0) return;
                press.current = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const pr = press.current;
                if (!pr || pr.id !== e.pointerId) return;
                if (!pr.moved && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) < 8) return;
                pr.moved = true;
                autoScroll(e.clientY);
                const slot = dropSlot(e.clientX, e.clientY, p.type);
                setDrag({ label: p.label, band: p.band, x: e.clientX, y: e.clientY, over: !!slot?.over, cell: slot?.cell ?? { left: 0, top: 0, width: 0, height: 0 }, layout: slot?.layout ?? { x: 0, y: 0 } });
              }}
              onPointerUp={(e) => {
                const pr = press.current;
                press.current = null;
                if (!pr || !pr.moved) return; // sürüklenmediyse onClick çalışır
                justDragged.current = true;
                setTimeout(() => { justDragged.current = false; }, 0);
                const slot = dropSlot(e.clientX, e.clientY, p.type);
                setDrag(null);
                if (slot?.over) place(slot.layout);
                else notice("Tüpü tuvalin üstüne bırakırsan eklenir.");
              }}
              onPointerCancel={() => { press.current = null; setDrag(null); }}
              onClick={() => {
                if (justDragged.current) return;
                place(); // dokunma, tıklama ya da klavye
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
      {drag && (
        <>
          {drag.over && <div className="drop-cell" style={drag.cell} aria-hidden="true"><span>{drag.label} buraya sabitlenecek</span></div>}
          <div className="drag-tube tube" style={{ ["--band" as string]: drag.band, left: drag.x, top: drag.y }} aria-hidden="true">
            <span className="tube-crimp" />
            <span className="tube-body"><span className="tube-band" /><span className="tube-label">{drag.label}<small>12 ml</small></span></span>
            <span className="tube-cap" />
          </div>
        </>
      )}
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
    case "countdown": return `${c.props.title} · ${new Date(c.props.target).toLocaleDateString("tr-TR")}`;
    case "clock": return `${c.props.title} · ${c.props.timeZone}`;
    case "weather": return c.props.city;
    case "link": return c.props.title;
    case "register": return `${c.props.title} · ${c.props.products.length} ürün`;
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
