"use client";
// Bileşen kütüphanesi: AI yalnızca bunları kullanabilir. Hepsi düz metin olarak çizilir;
// model HTML ya da script enjekte edemez.
import { useState, type ReactNode } from "react";
import {
  chartSeries, computeStat, newId, TYPE_LABELS,
  type CanvasComponent, type CanvasSpec, type Column, type ComponentPropsMap, type Op, type Row,
} from "@/lib/spec";
import type { Proposal } from "@/lib/types";
import { primaryType } from "@/lib/agent/profile";

export type Edit = (ops: Op[], reason: string) => void;

const nf = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });
const fmtDate = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split("-").reverse().join(".") : v);
const fmtCell = (c: Column, v: unknown) =>
  c.type === "number" ? nf.format(Number(v) || 0) : c.type === "date" ? fmtDate(String(v ?? "")) : String(v ?? "");

function InlineText({ value, onSave, multiline, className, placeholder, label }: {
  value: string; onSave: (v: string) => void; multiline?: boolean; className?: string; placeholder: string; label: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  if (editing) {
    const commit = () => { setEditing(false); if (draft.trim() !== value) onSave(draft.trim()); };
    const common = {
      autoFocus: true, value: draft, "aria-label": label, className: "edit-field",
      onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
      onBlur: commit,
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === "Escape") { setDraft(value); setEditing(false); }
        if (e.key === "Enter" && (!multiline || e.metaKey || e.ctrlKey)) { e.preventDefault(); commit(); }
      },
    };
    return multiline ? <textarea rows={3} {...common} /> : <input {...common} />;
  }
  return (
    <div
      role="button" tabIndex={0} title="Düzenlemek için tıkla"
      className={`inline-edit ${className ?? ""} ${value ? "" : "placeholder"}`}
      onClick={() => { setDraft(value); setEditing(true); }}
      onKeyDown={(e) => { if (e.key === "Enter") { setDraft(value); setEditing(true); } }}
    >
      {value || placeholder}
    </div>
  );
}

function Checklist({ c, edit }: { c: Extract<CanvasComponent, { type: "checklist" }>; edit: Edit }) {
  const [text, setText] = useState("");
  const items = c.props.items;
  const set = (next: typeof items, reason: string) => edit([{ op: "update", id: c.id, props: { items: next } }], reason);
  const add = () => {
    const t = text.trim(); if (!t) return;
    set([...items, { id: newId("i"), text: t, done: false }], `Listeye eklendi: ${t}`);
    setText("");
  };
  const doneCount = items.filter((i) => i.done).length;
  return (
    <div>
      <p className="block-title">{c.props.title}{items.length > 0 && <span className="stat-label"> · {doneCount}/{items.length} tamam</span>}</p>
      <ul className="check-list">
        {items.map((it) => (
          <li key={it.id} className={`check-item ${it.done ? "done" : ""}`}>
            <input
              type="checkbox" checked={it.done} aria-label={it.text}
              onChange={() => set(items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)), `${it.done ? "İşaret kaldırıldı" : "Tamamlandı"}: ${it.text}`)}
            />
            <span className="check-text">{it.text}</span>
            <button className="row-del" aria-label={`${it.text} maddesini sil`} onClick={() => set(items.filter((x) => x.id !== it.id), `Listeden silindi: ${it.text}`)}>×</button>
          </li>
        ))}
      </ul>
      <form className="add-line" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Yeni madde" aria-label="Yeni madde" />
        <button className="btn" type="submit" disabled={!text.trim()}>Ekle</button>
      </form>
    </div>
  );
}

function emptyRow(cols: Column[]) {
  return Object.fromEntries(cols.map((c) => [c.key, c.type === "date" ? new Date().toISOString().slice(0, 10) : ""])) as Record<string, string>;
}
function toRow(cols: Column[], draft: Record<string, string>): Row {
  const r: Row = { id: newId("r") };
  for (const c of cols) r[c.key] = c.type === "number" ? Number(String(draft[c.key] ?? "").replace(",", ".")) || 0 : (draft[c.key] ?? "").trim();
  return r;
}
const hasContent = (cols: Column[], d: Record<string, string>) => cols.some((c) => c.type !== "date" && String(d[c.key] ?? "").trim());

function Table({ c, edit }: { c: Extract<CanvasComponent, { type: "table" }>; edit: Edit }) {
  const { columns, rows, title } = c.props;
  const [draft, setDraft] = useState(() => emptyRow(columns));
  const [newCol, setNewCol] = useState<{ label: string; type: Column["type"] } | null>(null);
  const setColumns = (next: Column[], reason: string) => edit([{ op: "update", id: c.id, props: { columns: next, rows } }], reason);
  const setRows = (next: Row[], reason: string) => edit([{ op: "update", id: c.id, props: { rows: next } }], reason);
  const add = () => {
    if (!hasContent(columns, draft)) return;
    setRows([...rows, toRow(columns, draft)], `${title}: satır eklendi`);
    setDraft(emptyRow(columns));
  };
  return (
    <div>
      <InlineText value={title} onSave={(v) => edit([{ op: "update", id: c.id, props: { title: v || "Tablo" } }], "Tablo adı düzenlendi")} className="block-title" placeholder="Tablo adı" label="Tablo adı" />
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key} className={col.type === "number" ? "num" : ""}>
                  <InlineText value={col.label} label={`Sütun adı: ${col.label}`} placeholder="Sütun"
                    onSave={(v) => v && setColumns(columns.map((x) => (x.key === col.key ? { ...x, label: v } : x)), `Sütun adı değişti: ${v}`)} />
                </th>
              ))}
              <th aria-label="İşlem" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr className="empty-row"><td colSpan={columns.length + 1}>Henüz kayıt yok. Aşağıdaki satırdan ilk kaydı ekle.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                {columns.map((col) => <td key={col.key} className={col.type === "number" ? "num" : ""}>{fmtCell(col, r[col.key])}</td>)}
                <td><button className="row-del" aria-label="Satırı sil" onClick={() => setRows(rows.filter((x) => x.id !== r.id), `${title}: satır silindi`)}>×</button></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              {columns.map((col) => (
                <td key={col.key}>
                  <input
                    type={col.type === "date" ? "date" : "text"} inputMode={col.type === "number" ? "decimal" : undefined}
                    aria-label={`Yeni satır: ${col.label}`} placeholder={col.label} value={draft[col.key] ?? ""}
                    onChange={(e) => setDraft({ ...draft, [col.key]: e.target.value })}
                    onKeyDown={(e) => { if (e.key === "Enter") add(); }}
                  />
                </td>
              ))}
              <td><button className="btn" onClick={add} disabled={!hasContent(columns, draft)}>Ekle</button></td>
            </tr>
          </tfoot>
        </table>
      </div>
      {newCol ? (
        <form className="add-line col-form" onSubmit={(e) => {
          e.preventDefault();
          if (!newCol.label.trim() || columns.length >= 12) return;
          setColumns([...columns, { key: newCol.label, label: newCol.label.trim(), type: newCol.type }], `Sütun eklendi: ${newCol.label.trim()}`);
          setNewCol(null);
        }}>
          <input autoFocus aria-label="Yeni sütunun adı" placeholder="Sütun adı, ör. Telefon" value={newCol.label} onChange={(e) => setNewCol({ ...newCol, label: e.target.value })} />
          <select aria-label="Sütun türü" value={newCol.type} onChange={(e) => setNewCol({ ...newCol, type: e.target.value as Column["type"] })}>
            <option value="text">Metin</option><option value="number">Sayı</option><option value="date">Tarih</option>
          </select>
          <button className="btn" type="submit" disabled={!newCol.label.trim()}>Sütunu ekle</button>
          <button className="btn btn-quiet" type="button" onClick={() => setNewCol(null)}>Vazgeç</button>
        </form>
      ) : (
        columns.length < 12 && <button className="btn btn-quiet add-col" onClick={() => setNewCol({ label: "", type: "text" })}>+ Sütun ekle</button>
      )}
    </div>
  );
}

function FormBlock({ c, spec, edit }: { c: Extract<CanvasComponent, { type: "form" }>; spec: CanvasSpec; edit: Edit }) {
  const table = spec.components.find((x) => x.id === c.props.tableId);
  const cols = table?.type === "table" ? table.props.columns : [];
  const [draft, setDraft] = useState(() => emptyRow(cols));
  const [ok, setOk] = useState(false);
  if (!table || table.type !== "table") return <p className="stat-label">Bu formun bağlı olduğu tablo kaldırılmış.</p>;
  return (
    <form
      className="form-card"
      onSubmit={(e) => {
        e.preventDefault();
        if (!hasContent(cols, draft)) return;
        edit([{ op: "update", id: table.id, props: { rows: [...table.props.rows, toRow(cols, draft)] } }], `${c.props.title}: kayıt eklendi`);
        setDraft(emptyRow(cols)); setOk(true); setTimeout(() => setOk(false), 2000);
      }}
    >
      <p className="block-title">{c.props.title}</p>
      <div className="form-grid">
        {cols.map((col) => (
          <label key={col.key}>
            {col.label}
            <input
              type={col.type === "date" ? "date" : "text"} inputMode={col.type === "number" ? "decimal" : undefined}
              value={draft[col.key] ?? ""} onChange={(e) => setDraft({ ...draft, [col.key]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <button className="btn btn-leaf" type="submit" disabled={!hasContent(cols, draft)}>{c.props.submitLabel}</button>
      {ok && <span className="form-ok" role="status">Kaydedildi, tabloya eklendi.</span>}
    </form>
  );
}

function Stat({ p, spec }: { p: ComponentPropsMap["stat"]; spec: CanvasSpec }) {
  const v = computeStat(p, spec);
  const over = p.limit !== undefined && v !== null && v > p.limit;
  const pct = p.limit ? Math.min(100, Math.round(((v ?? 0) / p.limit) * 100)) : null;
  return (
    <div className={`stat ${over ? "over" : ""}`}>
      <div className="stat-value">{v === null ? "—" : nf.format(v)}{p.unit && <span className="unit">{p.unit}</span>}</div>
      <div className="stat-label">
        {p.label}
        {p.limit !== undefined && <> · limit {nf.format(p.limit)}{p.unit ? ` ${p.unit}` : ""}</>}
      </div>
      {pct !== null && <div className="stat-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Limitin kullanılan kısmı"><span style={{ width: `${pct}%` }} /></div>}
      {over && <div className="stat-warn">Limit {nf.format((v ?? 0) - p.limit!)}{p.unit ? ` ${p.unit}` : ""} aşıldı.</div>}
    </div>
  );
}

function Chart({ p, spec }: { p: ComponentPropsMap["chart"]; spec: CanvasSpec }) {
  const data = chartSeries(p, spec);
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <figure style={{ margin: 0 }}>
      <figcaption className="block-title">{p.title}</figcaption>
      {data.length === 0 ? <p className="stat-label">Tabloya kayıt eklendikçe grafik dolacak.</p> : (
        <div className="bars">
          {data.map((d) => (
            <div className="bar-row" key={d.label}>
              <span className="bar-label" title={d.label}>{d.label}</span>
              <div className="bar-track"><div className="bar-fill" style={{ width: `${(d.value / max) * 100}%` }} /></div>
              <span className="bar-val">{nf.format(d.value)}</span>
            </div>
          ))}
        </div>
      )}
    </figure>
  );
}

export function BlockBody({ c, spec, edit }: { c: CanvasComponent; spec: CanvasSpec; edit: Edit }) {
  const save = (field: string, label: string) => (v: string) => edit([{ op: "update", id: c.id, props: { [field]: v } }], `${label} düzenlendi`);
  switch (c.type) {
    case "heading":
      return <InlineText value={c.props.text} onSave={save("text", "Başlık")} className={c.props.level === 2 ? "h2" : "h1"} placeholder="Başlık" label="Başlık" />;
    case "text":
      return <InlineText value={c.props.text} onSave={save("text", "Metin")} className="para" multiline placeholder="Buraya yazmak için tıkla" label="Metin" />;
    case "note":
      return <div className={`note tone-${c.props.tone}`}><InlineText value={c.props.text} onSave={save("text", "Not")} className="para" multiline placeholder="Not" label="Not" /></div>;
    case "checklist": return <Checklist c={c} edit={edit} />;
    case "table": return <Table c={c} edit={edit} />;
    case "form": return <FormBlock c={c} spec={spec} edit={edit} />;
    case "stat": return <Stat p={c.props} spec={spec} />;
    case "chart": return <Chart p={c.props} spec={spec} />;
    case "divider": return <hr className="divider" />;
  }
}

// ---------- ghost: kabul edilmemiş önerinin kurşun kalem taslağı ----------

function Sketch({ type }: { type: string }): ReactNode {
  switch (type) {
    case "chart":
      return <div className="sk-bars">{[90, 62, 40, 22].map((w) => <div key={w} className="sk-line" style={{ width: `${w}%`, height: 8 }} />)}</div>;
    case "stat":
      return <><div className="sk-big">∑</div><div className="sk-line" style={{ width: "60%" }} /></>;
    case "form":
      return <><div className="sk-box" /><div className="sk-box" /><div className="sk-line" style={{ width: "40%", opacity: .7 }} /></>;
    case "table":
      return <>{[0, 1, 2, 3].map((i) => <div key={i} className="sk-line" style={{ width: "100%", height: i === 0 ? 8 : 4 }} />)}</>;
    case "checklist":
      return <>{[70, 85, 55].map((w) => <div key={w} style={{ display: "flex", gap: 6, alignItems: "center" }}><div className="sk-box" style={{ width: 10, height: 10 }} /><div className="sk-line" style={{ width: `${w}%` }} /></div>)}</>;
    case "heading":
      return <div className="sk-line" style={{ width: "80%", height: 12 }} />;
    default:
      return <>{[90, 100, 60].map((w) => <div key={w} className="sk-line" style={{ width: `${w}%` }} />)}</>;
  }
}

export function Ghost({ p, onRespond, busy }: { p: Proposal; onRespond: (id: string, a: "accept" | "dismiss") => void; busy: boolean }) {
  const kind = primaryType(p.ops);
  return (
    <div className={`ghost ${kind ? "" : "is-update"}`} role="group" aria-label={`Öneri: ${p.title}`}>
      {kind && <div className="ghost-sketch" aria-hidden="true"><Sketch type={kind} /></div>}
      <div>
        <p className="ghost-title">{p.title}</p>
        {p.description && <p className="ghost-desc">{p.description}{kind ? ` (${TYPE_LABELS[kind]})` : ""}</p>}
        <div className="ghost-actions">
          <button className="btn btn-leaf" disabled={busy} onClick={() => onRespond(p.id, "accept")}>{kind ? "Ekle" : "Uygula"}</button>
          <button className="btn btn-quiet" disabled={busy} onClick={() => onRespond(p.id, "dismiss")}>Geç</button>
        </div>
      </div>
    </div>
  );
}
