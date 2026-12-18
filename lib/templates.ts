// Sektöre özel başlangıç şablonları. Bir şablon, boş tuvale birden çok kutuyu tek seferde
// yerleştiren hazır bir işlem listesidir. Yine önizleme olarak gelir ve "Saklayayım mı?" diye sorulur;
// yani ilk giriş boş tuvalle başlar (Z2) ve kullanıcı onaylamadan hiçbir şey kaydedilmez (Z4).
// Şablonlar LLM çağırmaz: deterministik, ücretsiz ve test edilebilir.
import { newId, type Layout, type Op } from "./spec";

export interface Template {
  id: "kafe" | "klinik" | "kulup";
  name: string;
  blurb: string;
  /** Sohbette bu şablonu çağıran ifadeler. */
  match: RegExp;
  build(now?: Date): Op[];
}

const L = (x: number, y: number, w: number, h: number): Layout => ({ x, y, w, h });
const iso = (d: Date) => d.toISOString().slice(0, 10);
const plusDays = (now: Date, n: number) => { const d = new Date(now); d.setDate(d.getDate() + n); return d; };
const item = (text: string) => ({ id: newId("i"), text, done: false });
const row = <T extends Record<string, string | number>>(r: T) => ({ id: newId("r"), ...r });

export const TEMPLATES: Template[] = [
  {
    id: "kafe",
    name: "Kafe",
    blurb: "Kasa, günlük satışlar, ciro, stok ve açılış listesi",
    match: /kafe|kahveci|kahve dükkan|cafe|pastane|fırın/u,
    build(now = new Date()) {
      const sales = newId("tbl"), stock = newId("tbl");
      return [
        { op: "add", type: "heading", layout: L(0, 0, 12, 2), props: { text: "Kafe paneli", level: 1 } },
        {
          op: "add", id: sales, type: "table", layout: L(4, 2, 8, 6),
          props: {
            title: "Bugünkü satışlar",
            columns: [
              { key: "urun", label: "Ürün", type: "text" },
              { key: "adet", label: "Adet", type: "number" },
              { key: "tutar", label: "Tutar (TL)", type: "number" },
            ],
            rows: [
              row({ urun: "Filtre kahve", adet: 42, tutar: 3780 }),
              row({ urun: "Latte", adet: 31, tutar: 3565 }),
              row({ urun: "Çay", adet: 58, tutar: 1450 }),
              row({ urun: "Kurabiye", adet: 24, tutar: 1440 }),
            ],
          },
        },
        {
          op: "add", type: "register", layout: L(0, 2, 4, 10),
          props: {
            title: "Kasa", tableId: sales, productColumn: "urun", qtyColumn: "adet", amountColumn: "tutar",
            products: [
              { id: "p1", name: "Filtre kahve", price: 90 }, { id: "p2", name: "Latte", price: 115 },
              { id: "p3", name: "Çay", price: 25 }, { id: "p4", name: "Kurabiye", price: 60 },
              { id: "p5", name: "Su", price: 20 }, { id: "p6", name: "Sandviç", price: 140 },
            ],
          },
        },
        { op: "add", type: "stat", layout: L(4, 8, 4, 4), props: { label: "Günün cirosu", tableId: sales, column: "tutar", agg: "sum", unit: "TL", limit: 12000 } },
        { op: "add", type: "chart", layout: L(8, 8, 4, 4), props: { title: "Ürünlere göre satış", tableId: sales, labelColumn: "urun", valueColumn: "tutar" } },
        {
          op: "add", id: stock, type: "table", layout: L(0, 12, 7, 5),
          props: {
            title: "Stok",
            columns: [
              { key: "malzeme", label: "Malzeme", type: "text" },
              { key: "miktar", label: "Miktar", type: "number" },
              { key: "birim", label: "Birim", type: "text" },
            ],
            rows: [
              row({ malzeme: "Çekirdek kahve", miktar: 6, birim: "kg" }),
              row({ malzeme: "Süt", miktar: 24, birim: "lt" }),
              row({ malzeme: "Bardak (12 oz)", miktar: 350, birim: "adet" }),
            ],
          },
        },
        { op: "add", type: "checklist", layout: L(7, 12, 5, 5), props: { title: "Açılış kontrolü", items: [item("Makineyi ısıt ve kalibre et"), item("Kasayı say"), item("Vitrini doldur"), item("Süt ve şurupları kontrol et")] } },
      ];
    },
  },
  {
    id: "klinik",
    name: "Klinik",
    blurb: "Randevu defteri, hızlı kayıt formu ve gün sonu listesi",
    match: /klinik|muayenehane|dişçi|diş hekim|veteriner|poliklinik|fizyoterap|psikolog/u,
    build(now = new Date()) {
      const appt = newId("tbl");
      return [
        { op: "add", type: "heading", layout: L(0, 0, 12, 2), props: { text: "Klinik günlüğü", level: 1 } },
        {
          op: "add", id: appt, type: "table", layout: L(0, 2, 8, 6),
          props: {
            title: "Randevular",
            columns: [
              { key: "danisan", label: "Danışan", type: "text" },
              { key: "tarih", label: "Tarih", type: "date" },
              { key: "saat", label: "Saat", type: "text" },
              { key: "islem", label: "İşlem", type: "text" },
            ],
            rows: [
              row({ danisan: "A. Yılmaz", tarih: iso(now), saat: "09:30", islem: "Kontrol" }),
              row({ danisan: "M. Demir", tarih: iso(now), saat: "11:00", islem: "İlk muayene" }),
              row({ danisan: "S. Kaya", tarih: iso(plusDays(now, 1)), saat: "14:15", islem: "Kontrol" }),
            ],
          },
        },
        { op: "add", type: "stat", layout: L(8, 2, 4, 2), props: { label: "Kayıtlı randevu", tableId: appt, column: "danisan", agg: "count" } },
        { op: "add", type: "clock", layout: L(8, 4, 4, 2), props: { title: "Şu an", timeZone: "Europe/Istanbul" } },
        { op: "add", type: "form", layout: L(0, 8, 6, 5), props: { title: "Yeni randevu", tableId: appt, submitLabel: "Randevuyu ekle" } },
        { op: "add", type: "checklist", layout: L(6, 8, 6, 5), props: { title: "Gün sonu", items: [item("Yarının randevularını hatırlat"), item("Sterilizasyonu kontrol et"), item("Kasayı kapat")] } },
      ];
    },
  },
  {
    id: "kulup",
    name: "Öğrenci kulübü",
    blurb: "Etkinlik geri sayımı, üye listesi ve kayıt formu",
    match: /kulüp|kulüb|topluluğ|topluluk|\bgdg\b|\bieee\b|\bacm\b/u,
    build(now = new Date()) {
      const members = newId("tbl");
      const event = plusDays(now, 14); event.setUTCHours(15, 0, 0, 0); // 18:00 Türkiye saati
      return [
        { op: "add", type: "heading", layout: L(0, 0, 12, 2), props: { text: "Kulüp panosu", level: 1 } },
        { op: "add", type: "countdown", layout: L(0, 2, 5, 3), props: { title: "Sonraki etkinlik", target: event.toISOString(), start: now.toISOString(), showProgress: true } },
        { op: "add", type: "note", layout: L(5, 2, 7, 3), props: { text: "Etkinlik duyurusunu bir hafta önce paylaş; konuşmacıya bir gün önce hatırlatma gönder.", tone: "info" } },
        {
          op: "add", id: members, type: "table", layout: L(0, 5, 7, 6),
          props: {
            title: "Üyeler",
            columns: [
              { key: "ad", label: "Ad soyad", type: "text" },
              { key: "bolum", label: "Bölüm", type: "text" },
              { key: "sinif", label: "Sınıf", type: "number" },
            ],
            rows: [
              row({ ad: "Ece A.", bolum: "Yazılım Müh.", sinif: 2 }),
              row({ ad: "Kerem T.", bolum: "Bilgisayar Müh.", sinif: 3 }),
              row({ ad: "Zeynep Y.", bolum: "Endüstri Müh.", sinif: 1 }),
            ],
          },
        },
        { op: "add", type: "form", layout: L(7, 5, 5, 6), props: { title: "Üye kaydı", tableId: members, submitLabel: "Kaydol" } },
        { op: "add", type: "checklist", layout: L(0, 11, 12, 3), props: { title: "Etkinlik hazırlığı", items: [item("Salon rezervasyonu"), item("Afiş ve duyuru"), item("Konuşmacıyla son görüşme"), item("İkram")] } },
      ];
    },
  },
];

/** Mesaj bir şablonu istiyor mu? Yalnızca "başlat / kur / şablon / işletiyorum" gibi bir niyetle birlikte eşleşir. */
export function matchTemplate(message: string): Template | null {
  const m = message.toLocaleLowerCase("tr-TR");
  const intent = /(?<!\p{L})(şablon\p{L}*|panel\p{L}*|başla\p{L}*|kur(?:ar|alım|abilir|ulsun|mak|)(?!\p{L})|hazırla\p{L}*|işlet\p{L}*|yönet\p{L}*|açtım|sahibiyim|çalışıyorum|başkan\p{L}*)/u.test(m);
  if (!intent) return null;
  return TEMPLATES.find((t) => t.match.test(m)) ?? null;
}

export const templateMessage = (t: Template) => `${t.name} şablonuyla başla`;
