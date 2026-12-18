"use client";
// Tuvalin ızgarası: kutular 12 sütunlu bir ızgarada sabitlenir (pin), başlığından tutularak taşınır,
// sağ alt köşesinden boyutlandırılır. AI'ın önerisi önce kesik çizgili bir önizleme olarak gelir
// ve "Saklayayım mı?" diye sorar.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  applyOps, ensureLayouts, GRID_COLS, SIZES, TYPE_LABELS,
  type CanvasComponent, type CanvasSpec, type Layout, type Op,
} from "@/lib/spec";
import type { Proposal } from "@/lib/types";
import { BlockBody, type Edit } from "./blocks";

export const ROW_H = 56;
export const GAP = 12;

interface Geometry { colW: number; width: number }

function useGeometry(ref: React.RefObject<HTMLDivElement | null>): Geometry {
  const [g, setG] = useState<Geometry>({ colW: 50, width: 700 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      setG({ width, colW: (width - GAP * (GRID_COLS - 1)) / GRID_COLS });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return g;
}

const px = (l: Layout, g: Geometry) => ({
  left: l.x * (g.colW + GAP),
  top: l.y * (ROW_H + GAP),
  width: l.w * g.colW + (l.w - 1) * GAP,
  height: l.h * ROW_H + (l.h - 1) * GAP,
});

/** Önizlemenin tuvaldeki etkisi: hangi kutular yeni, hangisi değişiyor, hangisi silinecek. */
function previewOf(spec: CanvasSpec, p: Proposal | null) {
  if (!p) return null;
  try {
    const after = ensureLayouts(applyOps(spec, p.ops));
    const beforeIds = new Set(spec.components.map((c) => c.id));
    const added = new Set(after.components.filter((c) => !beforeIds.has(c.id)).map((c) => c.id));
    const changed = new Set(p.ops.filter((o) => o.op === "update").map((o) => (o as { id: string }).id));
    const removed = new Set(p.ops.filter((o) => o.op === "remove").map((o) => (o as { id: string }).id));
    return { after, added, changed, removed };
  } catch {
    return null; // artık uygulanamayan öneri: önizleme gösterme
  }
}

type Drag = { id: string; mode: "move" | "resize"; startX: number; startY: number; base: Layout; cur: Layout };

export default function Board({
  spec, proposal, busy, fresh, edit, respond, empty, readOnly = false,
}: {
  spec: CanvasSpec;
  proposal: Proposal | null;
  busy: boolean;
  fresh: Set<string>;
  edit: Edit;
  respond: (id: string, a: "accept" | "dismiss") => void;
  empty: React.ReactNode;
  /** Paylaşım sayfası: taşıma, boyutlandırma ve düzenleme kapalı. */
  readOnly?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const g = useGeometry(ref);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 960px)");
    const on = () => setNarrow(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const base = useMemo(() => ensureLayouts(spec), [spec]);
  const pv = useMemo(() => previewOf(base, proposal), [base, proposal]);
  const shown = pv ? pv.after : base;
  // Silinecek kutu önizlemede kaybolmasın: kırmızı kesikli çizgiyle yerinde kalsın.
  const removedBoxes = pv ? base.components.filter((c) => pv.removed.has(c.id)) : [];
  const all: CanvasComponent[] = [...shown.components, ...removedBoxes];

  const rows = Math.max(9, ...all.map((c) => c.layout!.y + c.layout!.h)) + 2;
  const height = rows * (ROW_H + GAP);

  const toCells = (dx: number, dy: number) => ({ cx: Math.round(dx / (g.colW + GAP)), cy: Math.round(dy / (ROW_H + GAP)) });

  const onPointerDown = (e: React.PointerEvent, c: CanvasComponent, mode: Drag["mode"]) => {
    if (readOnly || busy || narrow || pv || e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ id: c.id, mode, startX: e.clientX, startY: e.clientY, base: c.layout!, cur: c.layout! });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const { cx, cy } = toCells(e.clientX - drag.startX, e.clientY - drag.startY);
    const c = spec.components.find((x) => x.id === drag.id)!;
    const sz = SIZES[c.type];
    const b = drag.base;
    const cur = drag.mode === "move"
      ? { ...b, x: Math.min(GRID_COLS - b.w, Math.max(0, b.x + cx)), y: Math.max(0, b.y + cy) }
      : { ...b, w: Math.min(GRID_COLS - b.x, Math.max(sz.minW, b.w + cx)), h: Math.min(16, Math.max(sz.minH, b.h + cy)) };
    if (cur.x !== drag.cur.x || cur.y !== drag.cur.y || cur.w !== drag.cur.w || cur.h !== drag.cur.h) setDrag({ ...drag, cur });
  };
  const onPointerUp = () => {
    if (!drag) return;
    const { cur, base: b, id, mode } = drag;
    setDrag(null);
    if (cur.x === b.x && cur.y === b.y && cur.w === b.w && cur.h === b.h) return;
    const name = TYPE_LABELS[spec.components.find((x) => x.id === id)!.type];
    edit([{ op: "move", id, layout: cur }], mode === "move" ? `${name} taşındı` : `${name} yeniden boyutlandırıldı`);
  };

  const nudge = (c: CanvasComponent, d: Partial<Layout>, label: string) => {
    const l = c.layout!;
    edit([{ op: "move", id: c.id, layout: { x: l.x + (d.x ?? 0), y: l.y + (d.y ?? 0), w: l.w + (d.w ?? 0), h: l.h + (d.h ?? 0) } }], `${TYPE_LABELS[c.type]} ${label}`);
  };

  const ordered = narrow ? [...all].sort((a, b) => a.layout!.y - b.layout!.y || a.layout!.x - b.layout!.x) : all;

  return (
    <div
      ref={ref}
      className={`board ${narrow ? "is-narrow" : ""} ${drag ? "is-dragging" : ""} ${readOnly ? "is-readonly" : ""}`}
      style={narrow ? undefined : { height, ["--row" as string]: `${ROW_H}px`, ["--gap" as string]: `${GAP}px`, ["--colw" as string]: `${g.colW}px` }}
      data-colw={g.colW}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
    >
      {all.length === 0 && empty}
      {drag && !narrow && <div className="board-shadow" style={px(drag.cur, g)} aria-hidden="true" />}
      {ordered.map((c) => {
        const isNew = pv?.added.has(c.id), isChanged = pv?.changed.has(c.id), isRemoved = pv?.removed.has(c.id);
        const isPreview = isNew || isChanged || isRemoved;
        const l = drag?.id === c.id ? drag.cur : c.layout!;
        const style = narrow ? undefined : px(l, g);
        const title = "title" in c.props && typeof c.props.title === "string" ? c.props.title : "text" in c.props && typeof c.props.text === "string" && c.type === "heading" ? c.props.text : "";
        return (
          <section
            key={c.id + (isRemoved ? "-x" : "")}
            id={`blk-${c.id}`}
            className={`box type-${c.type} ${fresh.has(c.id) ? "is-new" : ""} ${isPreview ? "is-preview" : ""} ${isRemoved ? "is-removing" : ""} ${drag?.id === c.id ? "is-held" : ""}`}
            style={style}
            aria-label={`${TYPE_LABELS[c.type]}${title ? `: ${title}` : ""}`}
          >
            {readOnly && <header className="box-bar"><span className="box-grip is-static">{TYPE_LABELS[c.type]}</span></header>}
            {!isPreview && !readOnly && (
              <header className="box-bar">
                <span
                  className="box-grip"
                  title="Tutup sürükleyerek taşı"
                  onPointerDown={(e) => onPointerDown(e, c, "move")}
                  aria-hidden="true"
                >⠿ {TYPE_LABELS[c.type]}</span>
                <span className="box-tools">
                  <button className="icon-btn" title="Küçült" aria-label={`${TYPE_LABELS[c.type]} kutusunu küçült`} disabled={busy}
                    onClick={() => nudge(c, { w: -1, h: c.layout!.h > SIZES[c.type].minH ? -1 : 0 }, "küçültüldü")}>−</button>
                  <button className="icon-btn" title="Büyüt" aria-label={`${TYPE_LABELS[c.type]} kutusunu büyüt`} disabled={busy}
                    onClick={() => nudge(c, { w: 1, h: 1 }, "büyütüldü")}>+</button>
                  <button className="icon-btn danger" title="Sil" aria-label={`${TYPE_LABELS[c.type]} kutusunu sil`} disabled={busy}
                    onClick={() => edit([{ op: "remove", id: c.id }], `${TYPE_LABELS[c.type]} silindi`)}>×</button>
                </span>
              </header>
            )}
            {/* Salt okunur sayfada kutuların içi tıklanamaz (bağlantı kutusu hariç); saat ve geri sayım yine çalışır. */}
            <div className="box-body" inert={readOnly && c.type !== "link" ? true : undefined}>
              <BlockBody c={c} spec={shown} edit={isPreview || readOnly ? () => {} : edit} />
            </div>
            {!isPreview && !narrow && !readOnly && (
              <span className="box-resize" title="Sürükleyerek boyutlandır" aria-hidden="true" onPointerDown={(e) => onPointerDown(e, c, "resize")} />
            )}
          </section>
        );
      })}
      {proposal && pv && <PreviewAsk p={proposal} pv={pv} g={g} narrow={narrow} busy={busy} respond={respond} />}
    </div>
  );
}

function PreviewAsk({ p, pv, g, narrow, busy, respond }: {
  p: Proposal; pv: NonNullable<ReturnType<typeof previewOf>>; g: Geometry; narrow: boolean; busy: boolean;
  respond: (id: string, a: "accept" | "dismiss") => void;
}) {
  // Soruyu önizlemenin hemen altına koy.
  const target = [...pv.added, ...pv.changed, ...pv.removed][0];
  const comp = pv.after.components.find((c) => c.id === target);
  const removing = pv.removed.size > 0 && pv.added.size === 0 && pv.changed.size === 0;
  const question = removing ? "Silinsin mi?" : pv.added.size ? "Saklayayım mı?" : "Değişikliği saklayayım mı?";
  const pos = !narrow && comp ? px(comp.layout!, g) : null;
  const style = pos ? { left: Math.min(pos.left, g.width - 300), top: pos.top + pos.height + 8 } : undefined;
  return (
    <div className={`ask ${pos ? "" : "is-static"}`} style={style} role="dialog" aria-label={question}>
      <div className="ask-text">
        <strong>{question}</strong>
        <span>{p.title}</span>
      </div>
      <div className="ask-actions">
        <button className="btn btn-leaf" disabled={busy} onClick={() => respond(p.id, "accept")}>Evet</button>
        <button className="btn" disabled={busy} onClick={() => respond(p.id, "dismiss")}>Hayır</button>
      </div>
    </div>
  );
}

export type { Op };
