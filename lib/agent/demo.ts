// API anahtarı olmadan çalışan, kural tabanlı demo ajanı.
// Sunumda internet/anahtar sorunu yaşanmasın ve testler deterministik olsun diye var.
// Gerçek "anlama" Claude ajanında; bu ajan birkaç yaygın senaryoyu tanır.
import { ACCENTS, newId, START, type Accent, type CanvasComponent, type CanvasSpec, type ComponentType, type Op } from "../spec";
import type { Agent, AgentInput, AgentOutput, AppliedChange, DraftProposal } from "./types";
import { chartFor, gapSuggestions, statFor } from "./suggest";
import { applyOp } from "../spec";

const lower = (s: string) => s.toLocaleLowerCase("tr");
const today = () => new Date().toISOString().slice(0, 10);
const day = (d: number) => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };

const TYPE_WORDS: [RegExp, ComponentType][] = [
  [/grafi/, "chart"], [/tablo/, "table"], [/form/, "form"], [/liste|yapılacak/, "checklist"],
  [/başlı/, "heading"], [/not\b|notu/, "note"], [/özet|toplam/, "stat"], [/metin|yazı|paragraf/, "text"], [/ayraç|çizgi/, "divider"],
];

function typeIn(text: string): ComponentType | null {
  for (const [re, t] of TYPE_WORDS) if (re.test(text)) return t;
  return null;
}

const lastOf = <T extends ComponentType>(spec: CanvasSpec, t: T) =>
  [...spec.components].reverse().find((c): c is Extract<CanvasComponent, { type: T }> => c.type === t);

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

function todo(message: string): Result {
  const after = message.split(/[:\n]/).slice(1).join(" ");
  const items = after.split(/,|;| ve /).map((s) => s.trim()).filter((s) => s.length > 1).slice(0, 20);
  return {
    reply: items.length
      ? `${items.length} maddelik bir liste kurdum. Bitenleri işaretleyebilirsin.`
      : "Bir yapılacaklar listesi kurdum. Maddeleri sohbete yazabilir ya da listeye doğrudan ekleyebilirsin.",
    changes: [
      { op: { op: "add", type: "heading", props: { text: "Yapılacaklar", level: 1 } }, reason: "Sayfanın amacını belirtmek için" },
      {
        op: { op: "add", type: "checklist", props: { title: "Bu hafta", items: items.map((text) => ({ text, done: false })) } },
        reason: "İşlerini tek yerde takip etmek istedin",
      },
    ],
  };
}

// ---------- var olan sayfaya komutlar ----------

const COLOR_WORDS: [RegExp, Accent][] = [
  [/yeşil/, "yesil"], [/turkuaz/, "turkuaz"], [/mavi|lacivert/, "mavi"], [/sarı/, "sari"], [/pembe/, "pembe"],
  [/kırmızı/, "kirmizi"], [/mor\b/, "mor"], [/siyah/, "siyah"],
];

function commands(spec: CanvasSpec, msg: string, raw: string): Result | null {
  if (/renk|rengi|boya/.test(msg)) {
    const hit = COLOR_WORDS.find(([re]) => re.test(msg));
    if (hit) return { changes: [{ op: { op: "theme", accent: hit[1] }, reason: "Kullanıcı rengi seçti" }], reply: `Tuvali ${ACCENTS[hit[1]].label.toLocaleLowerCase("tr")} yaptım.`, skipGaps: true };
    return { changes: [], reply: `Hangi renk olsun? ${Object.values(ACCENTS).map((a) => a.label.toLocaleLowerCase("tr")).join(", ")} var; alttaki paletten de seçebilirsin.`, skipGaps: true };
  }
  const t = typeIn(msg);
  const table = lastOf(spec, "table");

  if (/\b(sil|kaldır|çıkar|istemiyorum)/.test(msg)) {
    if (!t) return { changes: [], reply: "Neyi kaldırayım? Örneğin “grafiği sil” ya da “formu kaldır” diyebilirsin.", skipGaps: true };
    const target = lastOf(spec, t);
    if (!target) return { changes: [], reply: "Sayfada öyle bir bölüm yok.", skipGaps: true };
    return { changes: [{ op: { op: "remove", id: target.id }, reason: "Kullanıcı kaldırılmasını istedi" }], reply: "Kaldırdım. Fikrini değiştirirsen “Geri al” ile geri getirebilirsin.", skipGaps: true };
  }

  const limitMatch = msg.match(/(limit|bütçe)[^\d]*([\d.]+)/);
  if (limitMatch && table) {
    const limit = Number(limitMatch[2].replace(/\./g, ""));
    const stat = lastOf(spec, "stat");
    if (stat) return { changes: [{ op: { op: "update", id: stat.id, props: { limit } }, reason: "Kullanıcı limit belirledi" }], reply: `Limiti ${limit.toLocaleString("tr-TR")} olarak ayarladım. Toplam bunu geçince özet kırmızıya döner.` };
    return { changes: [{ op: { op: "add", type: "stat", props: { ...statFor(table), limit }, afterId: START }, reason: "Kullanıcı limit belirledi" }], reply: `Toplamı ve ${limit.toLocaleString("tr-TR")} limitini en üste ekledim.` };
  }

  const heading = raw.match(/başlı[ğk][ıi]?\s*[:“"']?\s*(.+?)["”']?\s*(yap|olsun|koy)?\s*$/i);
  if (t === "heading" && heading && heading[1] && !/^(ekle|koy)$/i.test(heading[1])) {
    const text = heading[1].replace(/\s*(yap|olsun|koy)$/i, "").trim();
    const h = lastOf(spec, "heading");
    if (h) return { changes: [{ op: { op: "update", id: h.id, props: { text } }, reason: "Kullanıcı başlığı değiştirdi" }], reply: "Başlığı güncelledim." };
    return { changes: [{ op: { op: "add", type: "heading", props: { text, level: 1 }, afterId: START }, reason: "Kullanıcı başlık istedi" }], reply: "Başlığı ekledim." };
  }

  const noteMatch = raw.match(/not(?:u)?\s*(?:ekle|yaz)?\s*:\s*(.+)$/i);
  if (noteMatch) {
    return { changes: [{ op: { op: "add", type: "note", props: { text: noteMatch[1].trim(), tone: "info" } }, reason: "Kullanıcı not ekledi" }], reply: "Notu ekledim." };
  }

  const list = lastOf(spec, "checklist");
  const addItems = raw.match(/listeye\s*:?\s*(.+?)\s*(ekle)?$/i);
  if (list && addItems) {
    const items = addItems[1].split(/,|;| ve /).map((s) => s.trim()).filter(Boolean).map((text) => ({ text, done: false }));
    return { changes: [{ op: { op: "update", id: list.id, props: { items: [...list.props.items, ...items] } }, reason: "Kullanıcı maddeler ekledi" }], reply: `${items.length} madde ekledim.` };
  }

  if (table && t === "chart") {
    const p = chartFor(table);
    if (!p) return { changes: [], reply: "Grafik için tabloda sayısal bir sütun gerekiyor." };
    return { changes: [{ op: { op: "add", type: "chart", props: p, afterId: table.id }, reason: "Kullanıcı grafik istedi" }], reply: "Grafiği tablonun altına ekledim; tabloya yeni satır girdikçe güncellenir." };
  }
  if (table && t === "form") {
    return { changes: [{ op: { op: "add", type: "form", props: { title: "Yeni kayıt", tableId: table.id, submitLabel: "Ekle" }, afterId: START }, reason: "Kullanıcı form istedi" }], reply: "Formu en üste ekledim." };
  }
  if (table && t === "stat") {
    return { changes: [{ op: { op: "add", type: "stat", props: statFor(table), afterId: START }, reason: "Kullanıcı özet istedi" }], reply: "Toplamı en üste ekledim." };
  }
  return null;
}

// ---------- ajan ----------

export class DemoAgent implements Agent {
  async run(input: AgentInput): Promise<AgentOutput> {
    const raw = input.message.trim();
    const msg = lower(raw);
    const { spec } = input;

    let r: Result | null = spec.components.length ? commands(spec, msg, raw) : null;
    if (!r) {
      if (/harcama|bütçe|gider|masraf|para/.test(msg)) r = expenses();
      else if (/randevu|kuaför|berber|müşteri|rezervasyon|klinik|salon/.test(msg)) r = appointments();
      else if (/stok|envanter|ürün|depo/.test(msg)) r = stock();
      else if (/yapılacak|görev|todo|iş listesi|liste|plan/.test(msg)) r = todo(raw);
    }

    if (!r) {
      // Belirsiz istek: tahmin etme, biçim seçeneklerini sun (Elicitive UI yaklaşımı).
      const title = raw.length > 60 ? raw.slice(0, 57) + "…" : raw;
      const head = (text: string): Op => ({ op: "add", type: "heading", props: { text, level: 1 } });
      const add = (type: ComponentType, props: unknown): Op => ({ op: "add", type, props });
      return {
        mode: "demo",
        reply: spec.components.length
          ? "Bunu sayfaya nasıl yansıtacağımı tam çıkaramadım. Biraz daha anlatır mısın ya da aşağıdaki seçeneklerden birini seçer misin?"
          : "Bunu en iyi hangi biçimde tutarız? Bir seçenek seç ya da biraz daha anlat.",
        changes: [],
        proposals: input.maxProposals === 0 ? [] : [
          { title: "Madde madde bir liste mi?", description: "İşaretleyip ilerleyeceğin şeyler için.", ops: [head(title), add("checklist", { title: "Liste", items: [] })] },
          { title: "Satır satır bir tablo mu?", description: "Tarih, tutar gibi alanları olan kayıtlar için.", ops: [head(title), add("table", { title: "Kayıtlar", columns: [{ key: "ad", label: "Ad", type: "text" }, { key: "tarih", label: "Tarih", type: "date" }, { key: "not", label: "Not", type: "text" }], rows: [] })] },
          { title: "Serbest bir not sayfası mı?", description: "Fikirleri ve açıklamaları yazmak için.", ops: [head(title), add("text", { text: "" })] },
        ].slice(0, input.maxProposals).map((p) => ({ ...p, source: "choice" as const })),
      };
    }

    // ids for adds, then compute what's still missing on the resulting page
    let after = spec;
    for (const c of r.changes) {
      if (c.op.op === "add" && !c.op.id) c.op.id = newId();
      after = applyOp(after, c.op);
    }
    const proposals = r.proposals ?? (r.skipGaps ? [] : gapSuggestions(after, input.profile, input.maxProposals));
    return { mode: "demo", reply: r.reply, changes: r.changes, proposals };
  }
}
