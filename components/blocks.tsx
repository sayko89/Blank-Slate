"use client";
// Bileşen kütüphanesi: AI yalnızca bunları kullanabilir. Hepsi düz metin olarak çizilir;
// model HTML ya da script enjekte edemez.
import { useEffect, useState, type ReactNode } from "react";
import {
  chartSeries, computeStat, newId, TYPE_LABELS,
  type CanvasComponent, type CanvasSpec, type Column, type ComponentPropsMap, type Op, type Row,
} from "@/lib/spec";
import type { Proposal } from "@/lib/types";
import { primaryType } from "@/lib/agent/profile";
import { cartTotal, parsePosCsv, PosError, saleRows, simRows, simulateDay, type SimSale } from "@/lib/pos";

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

// ---------- zaman ve dış veri kutuları ----------

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function Countdown({ p }: { p: ComponentPropsMap["countdown"] }) {
  const now = useNow(1000);
  const target = new Date(p.target).getTime();
  const start = new Date(p.start).getTime();
  const left = Math.max(0, target - now);
  const d = Math.floor(left / 86400000), h = Math.floor((left % 86400000) / 3600000);
  const m = Math.floor((left % 3600000) / 60000), sec = Math.floor((left % 60000) / 1000);
  const pct = target > start ? Math.min(100, Math.max(0, ((now - start) / (target - start)) * 100)) : 100;
  const when = new Date(p.target).toLocaleString("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="cd">
      <p className="box-title">{p.title}</p>
      {left === 0 ? <div className="cd-done">Zaman geldi.</div> : (
        <div className="cd-digits" role="timer" aria-label={`${d} gün ${h} saat ${m} dakika kaldı`}>
          {[[d, "gün"], [h, "saat"], [m, "dk"], [sec, "sn"]].map(([v, l]) => (
            <span key={l as string}><b>{String(v).padStart(2, "0")}</b><small>{l}</small></span>
          ))}
        </div>
      )}
      <div className="stat-label">{when}</div>
      {p.showProgress && (
        <div className="stat-bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Geçen süre">
          <span style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

function Clock({ p }: { p: ComponentPropsMap["clock"] }) {
  const now = useNow(1000);
  let time = "—", date = "";
  try {
    time = new Intl.DateTimeFormat("tr-TR", { timeZone: p.timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(now);
    date = new Intl.DateTimeFormat("tr-TR", { timeZone: p.timeZone, weekday: "long", day: "numeric", month: "long" }).format(now);
  } catch { /* geçersiz saat dilimi: kutu boş kalmasın */ }
  return (
    <div className="clock">
      <p className="box-title">{p.title}</p>
      <div className="clock-time">{time}</div>
      <div className="stat-label">{date}</div>
    </div>
  );
}

const WMO: Record<number, string> = {
  0: "Açık", 1: "Çoğunlukla açık", 2: "Parçalı bulutlu", 3: "Kapalı", 45: "Sisli", 48: "Kırağılı sis",
  51: "Hafif çisenti", 53: "Çisenti", 55: "Yoğun çisenti", 61: "Hafif yağmur", 63: "Yağmurlu", 65: "Kuvvetli yağmur",
  71: "Hafif kar", 73: "Karlı", 75: "Yoğun kar", 80: "Sağanak", 81: "Kuvvetli sağanak", 82: "Şiddetli sağanak",
  95: "Gök gürültülü fırtına", 96: "Dolu ihtimalli fırtına", 99: "Dolu ihtimalli fırtına",
};

type WeatherState = { status: "loading" } | { status: "error"; msg: string } | { status: "ok"; temp: number; desc: string; max: number; min: number; wind: number; place: string };

function Weather({ p }: { p: ComponentPropsMap["weather"] }) {
  const [st, setSt] = useState<WeatherState>({ status: "loading" });
  useEffect(() => {
    let alive = true;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    (async () => {
      try {
        let lat = p.latitude, lon = p.longitude, place = p.city;
        if (lat === undefined || lon === undefined) {
          const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(p.city)}&count=1&language=tr`, { signal: ctrl.signal }).then((r) => r.json());
          const hit = g?.results?.[0];
          if (!hit) throw new Error(`“${p.city}” adında bir yer bulunamadı.`);
          lat = hit.latitude; lon = hit.longitude; place = [hit.name, hit.country].filter(Boolean).join(", ");
        }
        const f = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`, { signal: ctrl.signal }).then((r) => {
          if (!r.ok) throw new Error("Hava durumu servisi yanıt vermedi.");
          return r.json();
        });
        if (!alive) return;
        setSt({
          status: "ok", place: place ?? p.city,
          temp: Math.round(f.current.temperature_2m), desc: WMO[f.current.weather_code] ?? "—",
          wind: Math.round(f.current.wind_speed_10m), max: Math.round(f.daily.temperature_2m_max[0]), min: Math.round(f.daily.temperature_2m_min[0]),
        });
      } catch (e) {
        if (!alive) return;
        const msg = (e as Error).name === "AbortError" ? "Hava durumu zaman aşımına uğradı. Birazdan tekrar dener." : (e as Error).message || "Hava durumu alınamadı.";
        setSt({ status: "error", msg });
      } finally { clearTimeout(timer); }
    })();
    return () => { alive = false; ctrl.abort(); clearTimeout(timer); };
  }, [p.city, p.latitude, p.longitude]);
  return (
    <div className="wx">
      <p className="box-title">Hava durumu · {st.status === "ok" ? st.place : p.city}</p>
      {st.status === "loading" && <p className="stat-label">Yükleniyor…</p>}
      {st.status === "error" && <p className="stat-warn" role="alert">{st.msg}</p>}
      {st.status === "ok" && (
        <>
          <div className="wx-now"><b>{st.temp}°</b><span>{st.desc}</span></div>
          <div className="stat-label">En yüksek {st.max}° · en düşük {st.min}° · rüzgâr {st.wind} km/sa</div>
        </>
      )}
    </div>
  );
}

function LinkBox({ p }: { p: ComponentPropsMap["link"] }) {
  const host = (() => { try { return new URL(p.url).hostname.replace(/^www\./, ""); } catch { return p.url; } })();
  return (
    <div className="lnk">
      <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className="lnk-a">
        <span className="box-title">{p.title}</span>
        <span className="stat-label">{host} ↗</span>
      </a>
      {p.note && <p className="para lnk-note">{p.note}</p>}
    </div>
  );
}


// ---------- kasa ----------

const tl = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Register({ c, spec, edit }: { c: Extract<CanvasComponent, { type: "register" }>; spec: CanvasSpec; edit: Edit }) {
  const p = c.props;
  const table = spec.components.find((x) => x.id === p.tableId);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [screen, setScreen] = useState<{ top: string; bottom: string } | null>(null);
  const [ring, setRing] = useState(0); // kaydedince çekmece animasyonu
  const [tape, setTape] = useState<SimSale[] | null>(null);
  const [shown, setShown] = useState(0);
  const total = cartTotal(p, cart);
  const items = p.products.filter((x) => cart[x.id]);

  // Simülasyon: satışlar fişe birer birer düşer, sonunda tek seferde tabloya yazılır.
  useEffect(() => {
    if (!tape) return;
    if (shown >= tape.length) {
      const sum = tape.reduce((s, x) => s + x.amount, 0);
      const t = setTimeout(() => {
        if (table?.type === "table") {
          edit([{ op: "update", id: table.id, props: { rows: [...table.props.rows, ...simRows(p, tape)] } }], `${p.title}: gün simülasyonu, ${tape.length} satış`);
        }
        setScreen({ top: "Z RAPORU", bottom: `${tape.length} satış · ${tl.format(sum)} TL` });
        setRing((r) => r + 1);
        setTape(null);
      }, 700);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      const s = tape[shown];
      setScreen({ top: `${s.at}  ${s.name} ×${s.qty}`, bottom: `${tl.format(tape.slice(0, shown + 1).reduce((a, x) => a + x.amount, 0))} TL` });
      setShown(shown + 1);
    }, 420);
    return () => clearTimeout(t);
  }, [tape, shown]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!table || table.type !== "table") return <p className="stat-label">Bu kasanın bağlı olduğu tablo kaldırılmış.</p>;

  const add = (id: string, d: number) => { setScreen(null); setCart((k) => ({ ...k, [id]: Math.max(0, (k[id] ?? 0) + d) })); };
  const save = () => {
    const rows = saleRows(p, cart);
    if (!rows.length) return;
    edit([{ op: "update", id: table.id, props: { rows: [...table.props.rows, ...rows] } }], `${p.title}: ${tl.format(total)} TL satış`);
    setScreen({ top: "SATIŞ KAYDEDİLDİ", bottom: `${tl.format(total)} TL` });
    setCart({}); setRing((r) => r + 1);
  };
  const simulate = () => { setCart({}); setShown(0); setTape(simulateDay(p.products)); setScreen({ top: "GÜN BAŞLIYOR", bottom: "0,00 TL" }); };
  const importCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 1024 * 1024) { setScreen({ top: "DOSYA ÇOK BÜYÜK", bottom: "En fazla 1 MB" }); return; }
    try {
      const { rows, skipped } = parsePosCsv(await f.text(), p);
      edit([{ op: "update", id: table.id, props: { rows: [...table.props.rows, ...rows].slice(-500) } }], `${p.title}: POS dosyasından ${rows.length} satış`);
      setScreen({ top: `${rows.length} SATIŞ AKTARILDI`, bottom: skipped ? `${skipped} satır okunamadı` : f.name.slice(0, 28) });
      setRing((r) => r + 1);
    } catch (err) {
      setScreen({ top: "AKTARILAMADI", bottom: err instanceof PosError ? err.message : "Dosya okunamadı." });
    }
  };

  const running = tape !== null;
  return (
    <div className="register">
      <p className="block-title">{p.title} <span className="reg-link">→ {table.props.title}</span></p>
      <div className={`reg-screen ${ring ? "is-ring" : ""}`} key={ring} role="status" aria-live="polite">
        <span>{screen?.top ?? (items.length ? items.map((x) => `${x.name} ×${cart[x.id]}`).join(" · ") : "SEPET BOŞ")}</span>
        <b>{screen?.bottom ?? `${tl.format(total)} TL`}</b>
      </div>
      {running ? (
        <ol className="reg-tape" aria-label="Simülasyon fişi">
          {tape!.slice(0, shown).map((s, i) => (
            <li key={i}><span>{s.at}</span><span>{s.name} ×{s.qty}</span><b>{tl.format(s.amount)}</b></li>
          ))}
        </ol>
      ) : (
        <div className="reg-keys">
          {p.products.map((x) => (
            <button key={x.id} className="reg-key" onClick={() => add(x.id, 1)} aria-label={`${x.name}, ${tl.format(x.price)} TL, sepete ekle`}>
              <span>{x.name}</span>
              <small>{tl.format(x.price)} TL</small>
              {cart[x.id] ? <i aria-hidden="true">{cart[x.id]}</i> : null}
            </button>
          ))}
        </div>
      )}
      {!running && items.length > 0 && (
        <ul className="reg-cart">
          {items.map((x) => (
            <li key={x.id}>
              <span>{x.name}</span>
              <button className="icon-btn" aria-label={`${x.name} bir azalt`} onClick={() => add(x.id, -1)}>−</button>
              <b>{cart[x.id]}</b>
              <button className="icon-btn" aria-label={`${x.name} bir artır`} onClick={() => add(x.id, 1)}>+</button>
            </li>
          ))}
        </ul>
      )}
      <div className="reg-actions">
        {running ? (
          <button className="btn" onClick={() => { setTape(null); setScreen({ top: "DURDURULDU", bottom: "Hiçbir şey kaydedilmedi" }); }}>Durdur</button>
        ) : (
          <>
            <button className="btn btn-leaf" disabled={!items.length} onClick={save}>Satışı kaydet</button>
            {items.length > 0 && <button className="btn btn-quiet" onClick={() => setCart({})}>Temizle</button>}
          </>
        )}
      </div>
      {!running && (
        <div className="reg-extra">
          <button className="btn btn-quiet" onClick={simulate} title="Örnek satışlarla bir iş gününü birkaç saniyede oynatır; sonunda satışlar tabloya yazılır">Bir günü canlandır</button>
          <label className="btn btn-quiet" title="Yazar kasa ya da POS programından dışa aktarılan CSV dosyası">
            POS dosyası (CSV)
            <input type="file" accept=".csv,text/csv,.txt" className="visually-hidden" onChange={importCsv} aria-label="POS dosyası yükle (CSV)" />
          </label>
        </div>
      )}
    </div>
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
    case "countdown": return <Countdown p={c.props} />;
    case "register": return <Register c={c} spec={spec} edit={edit} />;
    case "clock": return <Clock p={c.props} />;
    case "weather": return <Weather p={c.props} />;
    case "link": return <LinkBox p={c.props} />;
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
