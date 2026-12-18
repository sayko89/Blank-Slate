// API anahtarı olmadan çalışan, kural tabanlı niyet motoru.
// Canlı sitede LLM anahtarı yoksa bu çalışır; testlerde deterministik sonuç verir (golden set).
// Kullanıcının cümlesinden kataloğumuzdaki bir kutuyu seçer ve parametrelerini doldurur:
// "decision, not generate" — HTML üretmez, yalnızca şemaya uyan bir kutu tanımı döndürür.
import { ACCENTS, applyOp, newId, SIZES, START, type Accent, type CanvasComponent, type CanvasSpec, type ComponentType, type Op } from "../spec";
import type { Agent, AgentInput, AgentOutput, AppliedChange, DraftProposal } from "./types";
import { chartFor, gapSuggestions, statFor } from "./suggest";
import { countdownTitle, findCity, findUrl, listItems, lower, parseDate } from "./intent";
import { guessColumns, productsFromTable } from "../pos";

const today = () => new Date().toISOString().slice(0, 10);
const day = (d: number) => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };

/** Mesajda adı geçen kutu türü (düzenleme hedefini bulmak için). */
const TYPE_WORDS: [RegExp, ComponentType][] = [
  [/geri\s*sayım|sayaç/, "countdown"], [/hava/, "weather"], [/saat(?!e)/, "clock"], [/bağlantı|link|kısayol/, "link"],
  [/grafi/, "chart"], [/tablo/, "table"], [/form/, "form"], [/liste|yapılacak/, "checklist"],
  [/başlık kutu|başlığı(?!nı)/, "heading"], [/not\b|notu|nota/, "note"], [/özet|toplam/, "stat"], [/metin|yazı|paragraf/, "text"],
];

function typeIn(text: string): ComponentType | null {
  for (const [re, t] of TYPE_WORDS) if (re.test(text)) return t;
  return null;
}

const lastOf = <T extends ComponentType>(spec: CanvasSpec, t: T) =>
  [...spec.components].reverse().find((c): c is Extract<CanvasComponent, { type: T }> => c.type === t);

/** Düzenlenecek kutu: adı geçen türün son örneği; yoksa tuvaldeki tek (başlık dışı) kutu. */
function targetOf(spec: CanvasSpec, msg: string): CanvasComponent | null {
  const t = typeIn(msg);
  if (t) return lastOf(spec, t) ?? null;
  const real = spec.components.filter((c) => c.type !== "heading" && c.type !== "divider");
  return real.length === 1 ? real[0] : null;
}

interface Result { changes: AppliedChange[]; proposals?: DraftProposal[]; reply: string; skipGaps?: boolean }

// ---------- başlangıç şablonları ----------

function expenses(): Result {
  const id = newId("tbl");
  return {
    reply: "Harcamaların için bir tablo kurdum. Örnek satırları silip kendi harcamalarını ekleyebilirsin.",
    changes: [
      { op: { op: "add", type: "heading", props: { text: "Aylık harcamalar", level: 1 } }, reason: "Sayfanın ne için olduğunu belirtmek için" },
      {
        op: {
          op: "add", id, type: "table",
          props: {
            title: "Harcamalar",
            columns: [
              { key: "tarih", label: "Tarih", type: "date" },
              { key: "kategori", label: "Kategori", type: "text" },
              { key: "aciklama", label: "Açıklama", type: "text" },
              { key: "tutar", label: "Tutar", type: "number" },
            ],
            rows: [
              { tarih: day(-6), kategori: "Market", aciklama: "Haftalık alışveriş", tutar: 1250 },
              { tarih: day(-4), kategori: "Ulaşım", aciklama: "Kart dolumu", tutar: 400 },
              { tarih: day(-2), kategori: "Fatura", aciklama: "Elektrik", tutar: 680 },
              { tarih: day(-1), kategori: "Market", aciklama: "Manav", tutar: 320 },
            ],
          },
        },
        reason: "Harcamaları tarih, kategori ve tutarla takip etmek istedin",
      },
    ],
  };
}

/** "Kasa ekle": varsa satış tablosuna bağlanır, ürünleri ve fiyatları tablodaki satışlardan çıkarır; yoksa tabloyla birlikte kurar. */
function register(spec: CanvasSpec): Result {
  const tables = spec.components.filter((c): c is Extract<CanvasComponent, { type: "table" }> => c.type === "table");
  for (const t of [...tables].reverse()) {
    const map = guessColumns(t.props.columns);
    if (!map) continue;
    const products = productsFromTable(t, map);
    if (!products.length) continue;
    const props = { title: "Kasa", tableId: t.id, ...map, products };
    return {
      changes: [{ op: { op: "add", type: "register", props, afterId: t.id }, reason: "Kullanıcı kasa istedi" }],
      reply: `“${t.props.title}” tablosuna bağlı bir kasa hazırladım; ${products.length} ürünü ve fiyatını tablodaki satışlardan çıkardım. Ürüne dokunup satışı kaydedince tabloya satır olarak düşer.`,
    };
  }
  const id = newId("tbl");
  return {
    changes: [
      { op: { op: "add", id, type: "table", props: { title: "Satışlar", columns: [{ key: "urun", label: "Ürün", type: "text" }, { key: "adet", label: "Adet", type: "number" }, { key: "tutar", label: "Tutar (TL)", type: "number" }], rows: [] } }, reason: "Kasanın satışları yazacağı tablo" },
      { op: { op: "add", type: "register", props: { title: "Kasa", tableId: id, productColumn: "urun", qtyColumn: "adet", amountColumn: "tutar", products: [{ id: "p1", name: "Ürün 1", price: 50 }, { id: "p2", name: "Ürün 2", price: 100 }] } }, reason: "Kullanıcı kasa istedi" },
    ],
    reply: "Bir kasa ve satışların yazılacağı tabloyu hazırladım. Ürün adlarını ve fiyatlarını sohbette söyleyebilirsin, ör. “kasaya ürün ekle: simit 20, ayran 30”.",
  };
}

function appointments(): Result {
  const id = newId("tbl");
  return {
    reply: "Randevuların için bir defter kurdum. Yeni randevu eklemek için hızlı bir form da önerebilirim.",
    changes: [
      { op: { op: "add", type: "heading", props: { text: "Randevu defteri", level: 1 } }, reason: "Sayfanın amacını belirtmek için" },
      {
        op: {
          op: "add", id, type: "table",
          props: {
            title: "Randevular",
            columns: [
              { key: "musteri", label: "Müşteri", type: "text" },
              { key: "tarih", label: "Tarih", type: "date" },
              { key: "saat", label: "Saat", type: "text" },
              { key: "hizmet", label: "Hizmet", type: "text" },
              { key: "ucret", label: "Ücret", type: "number" },
            ],
            rows: [
              { musteri: "Ayşe K.", tarih: today(), saat: "10:00", hizmet: "Kesim", ucret: 600 },
              { musteri: "Zeynep A.", tarih: today(), saat: "11:30", hizmet: "Boya", ucret: 1800 },
              { musteri: "Elif T.", tarih: day(1), saat: "14:00", hizmet: "Kesim", ucret: 600 },
            ],
          },
        },
        reason: "Randevuları müşteri, saat ve hizmetle takip etmek istedin",
      },
    ],
  };
}

function stock(): Result {
  return {
    reply: "Stok takibi için bir tablo kurdum. Ürünlerini ve adetlerini girebilirsin.",
    changes: [
      { op: { op: "add", type: "heading", props: { text: "Stok takibi", level: 1 } }, reason: "Sayfanın amacını belirtmek için" },
      {
        op: {
          op: "add", id: newId("tbl"), type: "table",
          props: {
            title: "Ürünler",
            columns: [
              { key: "urun", label: "Ürün", type: "text" },
              { key: "adet", label: "Adet", type: "number" },
              { key: "birim_fiyat", label: "Birim fiyat", type: "number" },
            ],
            rows: [
              { urun: "Şampuan", adet: 12, birim_fiyat: 180 },
              { urun: "Saç boyası", adet: 30, birim_fiyat: 95 },
            ],
          },
        },
        reason: "Ürün ve adetleri takip etmek istedin",
      },
    ],
  };
}

function todo(raw: string): Result {
  const items = listItems(raw);
  const title = /bugün/.test(lower(raw)) ? "Bugün" : /hafta/.test(lower(raw)) ? "Bu hafta" : "Yapılacaklar";
  return {
    reply: items.length
      ? `${items.length} maddelik bir “${title}” listesi hazırladım. Bitenleri işaretleyebilirsin.`
      : `Bir “${title}” listesi hazırladım. Maddeleri listeye doğrudan yazabilirsin.`,
    changes: [{ op: { op: "add", type: "checklist", props: { title, items: items.map((text) => ({ text, done: false })) } }, reason: "İşlerini tek yerde takip etmek istedin" }],
  };
}

// ---------- yeni kutular: niyetten ----------

function countdown(raw: string): Result {
  const msg = lower(raw);
  const date = parseDate(raw);
  const fallback = new Date(Date.now() + 14 * 86400000);
  const title = countdownTitle(raw);
  return {
    reply: date
      ? `“${title}” için ${date.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })} tarihine geri sayım hazırladım.`
      : `“${title}” için bir geri sayım hazırladım. Tarihi söylemediğin için 14 gün sonrasına koydum; “tarihi 15 Ocak 09:00 yap” diyebilirsin.`,
    changes: [{ op: { op: "add", type: "countdown", props: { title, target: (date ?? fallback).toISOString(), showProgress: /ilerleme|çubuk/.test(msg) } }, reason: "Bir tarihe kalan süreyi görmek istedin" }],
  };
}

function weather(raw: string): Result {
  const city = findCity(raw);
  return {
    reply: city ? `${city.name} için hava durumu kutusu hazırladım.` : "Şehir söylemediğin için İstanbul'u koydum; “şehri Samsun yap” diyebilirsin.",
    changes: [{ op: { op: "add", type: "weather", props: { city: city?.name ?? "İstanbul" } }, reason: "Hava durumunu görmek istedin" }],
  };
}

function clock(raw: string): Result {
  const city = findCity(raw);
  const tz = city?.timeZone || "Europe/Istanbul";
  const name = city?.timeZone ? city.name : "İstanbul";
  return {
    reply: `${name} saatini gösteren bir kutu hazırladım.`,
    changes: [{ op: { op: "add", type: "clock", props: { title: name, timeZone: tz } }, reason: "Bir şehrin saatini görmek istedin" }],
  };
}

function link(raw: string, url: string): Result {
  const before = raw.split(url)[0].replace(/(bağlantı|link|kısayol)(sı|ını|ı)?\s*(ekle|koy)?/gi, "").replace(/[:\-–]+\s*$/, "").trim();
  const title = before && before.length <= 40 ? before.charAt(0).toLocaleUpperCase("tr") + before.slice(1) : "";
  return {
    reply: "Bağlantı kutusunu hazırladım; tıklayınca yeni sekmede açılır.",
    changes: [{ op: { op: "add", type: "link", props: { title: title || undefined, url } }, reason: "Sık açtığın bir sayfaya kısayol istedin" }],
  };
}

function note(raw: string): Result {
  const text = (raw.includes(":") ? raw.split(":").slice(1).join(":") : raw.replace(/^(not\s*(al|ekle|yaz)?|hatırlat(ma)?)\s*/i, "")).trim();
  return {
    reply: "Notunu hazırladım.",
    changes: [{ op: { op: "add", type: "note", props: { text: text || raw, tone: /acil|önemli|unutma/.test(lower(raw)) ? "warning" : "info" } }, reason: "Kısa bir not almak istedin" }],
  };
}

// ---------- var olan kutulara komutlar ----------

const COLOR_WORDS: [RegExp, Accent][] = [
  [/yeşil/, "yesil"], [/turkuaz/, "turkuaz"], [/mavi|lacivert/, "mavi"], [/sarı/, "sari"], [/pembe/, "pembe"],
  [/kırmızı/, "kirmizi"], [/mor\b/, "mor"], [/siyah/, "siyah"],
];

function edits(spec: CanvasSpec, msg: string, raw: string): Result | null {
  if (/renk|rengi|boya/.test(msg)) {
    const hit = COLOR_WORDS.find(([re]) => re.test(msg));
    if (hit) return { changes: [{ op: { op: "theme", accent: hit[1] }, reason: "Kullanıcı rengi seçti" }], reply: `Tuvali ${ACCENTS[hit[1]].label.toLocaleLowerCase("tr")} yapmayı önerdim.`, skipGaps: true };
    return { changes: [], reply: `Hangi renk olsun? ${Object.values(ACCENTS).map((a) => a.label.toLocaleLowerCase("tr")).join(", ")} var; alttaki paletten de seçebilirsin.`, skipGaps: true };
  }
  if (!spec.components.length) return null;

  if (/\b(sil|kaldır|çıkar)|istemiyorum/.test(msg)) {
    const target = targetOf(spec, msg);
    if (!target) return { changes: [], reply: "Hangi kutuyu sileyim? Örneğin “geri sayımı sil” ya da “hava durumunu kaldır” diyebilirsin.", skipGaps: true };
    return { changes: [{ op: { op: "remove", id: target.id }, reason: "Kullanıcı silinmesini istedi" }], reply: "Silinecek kutuyu kırmızıyla işaretledim.", skipGaps: true };
  }

  const editVerb = /ilerleme|çubu|büyüt|küçült|genişlet|daralt|taşı|başlığ|tarih|ertele|şehr|listeye|limit|bütçe|yap\b|olsun|değiştir/.test(msg);
  // "limiti 15000 yap": tür adı geçmese de limit bir özet kutusuna aittir.
  const target = editVerb ? (targetOf(spec, msg) ?? (/(limit|bütçe)[^\d]*\d/.test(msg) ? lastOf(spec, "stat") ?? null : null)) : null;
  if (!target) {
    // "kasaya ürün ekle: simit 20, ayran 30"
    const reg = lastOf(spec, "register");
    const prodMatch = raw.match(/kasa\S*\s+(?:ürün\S*\s+)?(?:ekle|koy)\s*:?\s*(.+)$/i) ?? raw.match(/kasa\S*\s*:\s*(.+)$/i);
    if (reg && prodMatch) {
      const add = prodMatch[1].split(/,|;| ve /).map((x) => x.trim().match(/^(.+?)\s+(\d+(?:[.,]\d+)?)\s*(?:tl|₺)?$/i)).filter(Boolean)
        .map((m, i) => ({ id: `p${reg.props.products.length + i + 1}`, name: m![1].charAt(0).toLocaleUpperCase("tr-TR") + m![1].slice(1), price: Number(m![2].replace(",", ".")) }));
      if (!add.length) return { changes: [], reply: "Ürünleri ad ve fiyatla yazar mısın? Örneğin “kasaya ürün ekle: simit 20, ayran 30”.", skipGaps: true };
      const keep = reg.props.products.filter((x) => !/^Ürün \d+$/.test(x.name) && !add.some((a) => lower(a.name) === lower(x.name)));
      return { changes: [{ op: { op: "update", id: reg.id, props: { products: [...keep, ...add].slice(0, 24) } }, reason: "Kullanıcı kasaya ürün ekledi" }], reply: `Kasaya ${add.length} ürün ekledim.`, skipGaps: true };
    }
    // "tabloya ödeme türü sütunu ekle" / "satış tablosuna ... sütunu ekle"
    const col = raw.match(/(?:^|\s)(?:\S*\s+)?tablo\S*\s+(.+?)\s+sütun\S*\s+(ekle|aç|koy)/i) ?? raw.match(/^(.+?)\s+sütun\S*\s+(ekle|aç|koy)/i);
    const tables = spec.components.filter((c): c is Extract<CanvasComponent, { type: "table" }> => c.type === "table");
    if (col && tables.length) {
      const bare = col[1].replace(/^(tabloya|tablosuna)\s+/i, "").trim();
      const label = bare.charAt(0).toLocaleUpperCase("tr-TR") + bare.slice(1);
      const words = msg.split(/\s+/);
      const table = tables.find((t) => words.some((w) => w.length > 3 && lower(t.props.title).includes(w.replace(/(sına|sine|ına|ine|na|ne|ya|ye)$/, "")))) ?? tables[0];
      if (table.props.columns.some((c) => lower(c.label) === lower(label))) return { changes: [], reply: `“${table.props.title}” tablosunda zaten “${label}” sütunu var.`, skipGaps: true };
      const type = /tutar|adet|fiyat|miktar|sayı|ücret|puan|yaş|sınıf/.test(lower(label)) ? "number" : /tarih|gün/.test(lower(label)) ? "date" : "text";
      const key = lower(label).replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "sutun";
      return { changes: [{ op: { op: "update", id: table.id, props: { columns: [...table.props.columns, { key, label, type }] } }, reason: "Kullanıcı sütun istedi" }], reply: `“${table.props.title}” tablosuna “${label}” sütununu ekledim.`, skipGaps: true };
    }
    // tablo bağlantılı eklemeler: "grafik ekle", "form ekle", "toplamı göster"
    const table = lastOf(spec, "table");
    const t = typeIn(msg);
    if (table && t === "chart") {
      const p = chartFor(table);
      if (!p) return { changes: [], reply: "Grafik için tabloda sayısal bir sütun gerekiyor." };
      return { changes: [{ op: { op: "add", type: "chart", props: p, afterId: table.id }, reason: "Kullanıcı grafik istedi" }], reply: "Tablonun altına bir grafik hazırladım; satır ekledikçe güncellenir." };
    }
    if (table && t === "form") return { changes: [{ op: { op: "add", type: "form", props: { title: "Yeni kayıt", tableId: table.id, submitLabel: "Ekle" } }, reason: "Kullanıcı form istedi" }], reply: "Tabloya kayıt ekleyen bir form hazırladım." };
    if (table && t === "stat") return { changes: [{ op: { op: "add", type: "stat", props: statFor(table), afterId: START }, reason: "Kullanıcı özet istedi" }], reply: "Tablonun toplamını gösteren bir özet hazırladım." };
    const list = lastOf(spec, "checklist");
    const addItems = raw.match(/listeye\s*:?\s*(.+?)\s*(ekle)?$/i);
    if (list && addItems) {
      const items = addItems[1].split(/,|;| ve /).map((s) => s.trim()).filter(Boolean).map((text) => ({ text, done: false }));
      return { changes: [{ op: { op: "update", id: list.id, props: { items: [...list.props.items, ...items] } }, reason: "Kullanıcı maddeler ekledi" }], reply: `Listeye ${items.length} madde ekledim.` };
    }
    return null;
  }

  const l = target.layout ?? { x: 0, y: 0, ...SIZES[target.type] };
  const upd = (props: Record<string, unknown>, reply: string, reason: string): Result =>
    ({ changes: [{ op: { op: "update", id: target.id, props }, reason }], reply, skipGaps: true });
  const move = (layout: Partial<typeof l>, reply: string): Result =>
    ({ changes: [{ op: { op: "move", id: target.id, layout: { ...l, ...layout } }, reason: "Kullanıcı kutunun yerini ya da boyutunu değiştirdi" }], reply, skipGaps: true });

  if (/büyüt|genişlet/.test(msg)) return move({ w: Math.min(12 - l.x, l.w + 2), h: l.h + 1 }, "Kutuyu büyütmeyi önerdim.");
  if (/küçült|daralt/.test(msg)) return move({ w: Math.max(SIZES[target.type].minW, l.w - 2), h: Math.max(SIZES[target.type].minH, l.h - 1) }, "Kutuyu küçültmeyi önerdim.");
  if (/taşı/.test(msg)) {
    if (/en üst|başa|yukarı/.test(msg)) return move({ y: /en üst|başa/.test(msg) ? 0 : Math.max(0, l.y - 2) }, "Kutuyu yukarı taşımayı önerdim.");
    if (/aşağı|alta|sona/.test(msg)) return move({ y: l.y + 3 }, "Kutuyu aşağı taşımayı önerdim.");
    if (/sağ/.test(msg)) return move({ x: 12 - l.w }, "Kutuyu sağa taşımayı önerdim.");
    if (/sol/.test(msg)) return move({ x: 0 }, "Kutuyu sola taşımayı önerdim.");
  }
  if (target.type === "countdown") {
    if (/ilerleme|çubu/.test(msg)) return upd({ showProgress: !/kaldır|gizle/.test(msg) }, "Geri sayıma ilerleme çubuğu ekledim; bugünden hedefe ne kadar yol alındığını gösterir.", "Kullanıcı ilerleme çubuğu istedi");
    const d = parseDate(raw);
    if (d && /tarih|ertele|yap|olsun|değiştir/.test(msg)) return upd({ target: d.toISOString() }, `Hedef tarihi ${d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })} yaptım.`, "Kullanıcı tarihi değiştirdi");
  }
  if ((target.type === "weather" || target.type === "clock") && /şehr|yap|olsun|değiştir/.test(msg)) {
    const city = findCity(raw.replace(/hava( durumu)?(nu|nı)?|saat(i|ini)?/gi, ""));
    if (city) {
      if (target.type === "weather") return upd({ city: city.name }, `Hava durumunu ${city.name} yaptım.`, "Kullanıcı şehri değiştirdi");
      if (city.timeZone) return upd({ title: city.name, timeZone: city.timeZone }, `Saati ${city.name} yaptım.`, "Kullanıcı şehri değiştirdi");
    }
  }
  const title = raw.match(/başlığ[ıi]n?[ıi]?\s*[:“"']?\s*(.+?)["”']?\s*(yap|olsun)?\s*$/i);
  if (title && title[1] && "title" in target.props) return upd({ title: title[1].replace(/\s*(yap|olsun)$/i, "").trim() }, "Başlığı güncellemeyi önerdim.", "Kullanıcı başlığı değiştirdi");
  if (title && title[1] && target.type === "heading") return upd({ text: title[1].trim() }, "Başlığı güncellemeyi önerdim.", "Kullanıcı başlığı değiştirdi");
  const limitMatch = msg.match(/(limit|bütçe)[^\d]*([\d.]+)/);
  if (limitMatch && target.type === "stat") {
    const limit = Number(limitMatch[2].replace(/\./g, ""));
    return upd({ limit }, `Limiti ${limit.toLocaleString("tr-TR")} yaptım; toplam bunu geçince özet kırmızıya döner.`, "Kullanıcı limit belirledi");
  }
  return null;
}

// ---------- ajan ----------

export class DemoAgent implements Agent {
  async run(input: AgentInput): Promise<AgentOutput> {
    const raw = input.message.trim();
    const msg = lower(raw);
    const { spec } = input;

    let r: Result | null = edits(spec, msg, raw);
    if (!r) {
      const url = findUrl(raw);
      if (url && /bağlantı|link|kısayol|ekle|koy|http|www/.test(msg)) r = link(raw, url);
      else if (/geri\s*sayım|kaç gün|sayaç|countdown|kalan süre/.test(msg) || (/(sınav|final|vize|yılbaşı|doğum günü|teslim|tatil)/.test(msg) && parseDate(raw))) r = countdown(raw);
      else if (/hava( durumu)?|sıcaklık|yağmur|derece/.test(msg)) r = weather(raw);
      else if (/\bsaat(i|ini)?\b|saat kaç|kaçta|dünya saati/.test(msg)) r = clock(raw);
      else if (/\bkasa|yazar kasa|\bpos\b|ödeme noktası/.test(msg)) r = register(spec);
      else if (/harcama|bütçe|gider|masraf/.test(msg)) r = expenses();
      else if (/randevu|kuaför|berber|müşteri|rezervasyon|klinik|salon/.test(msg)) r = appointments();
      else if (/stok|envanter|ürün|depo/.test(msg)) r = stock();
      else if (/yapılacak|görev|todo|iş listesi|liste|alışveriş/.test(msg)) r = todo(raw);
      else if (/^not\b|\bnot (al|bırak|ekle|yaz)|hatırlat|unutma/.test(msg)) r = note(raw);
    }

    if (!r) {
      // Belirsiz istek: tahmin etme, biçim seçeneklerini sun (Elicitive UI yaklaşımı).
      const title = raw.length > 60 ? raw.slice(0, 57) + "…" : raw;
      const add = (type: ComponentType, props: unknown): Op => ({ op: "add", type, props });
      return {
        mode: "demo",
        reply: "Bunu hangi kutuyla göstereyim? Bir seçenek seç ya da biraz daha anlat (ör. “15 Ocak'a geri sayım”, “Samsun hava durumu”).",
        changes: [],
        proposals: input.maxProposals === 0 ? [] : [
          { title: "Not olarak mı?", description: "Kısa bir hatırlatma kutusu.", ops: [add("note", { text: title, tone: "info" })] },
          { title: "Yapılacaklar listesi olarak mı?", description: "İşaretleyip ilerleyeceğin maddeler.", ops: [add("checklist", { title, items: [] })] },
          { title: "Tablo olarak mı?", description: "Tarih, tutar gibi alanları olan kayıtlar.", ops: [add("table", { title, columns: [{ key: "ad", label: "Ad", type: "text" }, { key: "tarih", label: "Tarih", type: "date" }, { key: "not", label: "Not", type: "text" }], rows: [] })] },
        ].slice(0, input.maxProposals).map((p) => ({ ...p, source: "choice" as const })),
      };
    }

    let after = spec;
    for (const c of r.changes) {
      if (c.op.op === "add" && !c.op.id) c.op.id = newId();
      after = applyOp(after, c.op);
    }
    const proposals = r.proposals ?? (r.skipGaps ? [] : gapSuggestions(after, input.profile, input.maxProposals));
    return { mode: "demo", reply: r.reply, changes: r.changes, proposals };
  }
}
