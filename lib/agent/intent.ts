// Türkçe niyetlerden yapılandırılmış bilgi çıkaran saf yardımcılar (tarih, şehir, saat dilimi, adres).
// Kural motoru ve testler bunları kullanır; LLM'siz de doğru kutuya ulaşmak için.

export const lower = (s: string) => s.toLocaleLowerCase("tr");

const MONTHS: Record<string, number> = {
  ocak: 0, şubat: 1, subat: 1, mart: 2, nisan: 3, mayıs: 4, mayis: 4, haziran: 5,
  temmuz: 6, ağustos: 7, agustos: 7, eylül: 8, eylul: 8, ekim: 9, kasım: 10, kasim: 10, aralık: 11, aralik: 11,
};

// Saatler Türkiye saatiyle yorumlanır (UTC+3, yaz saati yok). Sunucu UTC'de çalışsa da
// "15 Ocak 09:00" İstanbul'da 09:00 olur.
const TR_OFFSET_H = 3;
function at(y: number, m: number, d: number, hh = 9, mm = 0) {
  return new Date(Date.UTC(y, m, d, hh - TR_OFFSET_H, mm, 0, 0));
}
function trToday(now: Date) {
  const t = new Date(now.getTime() + TR_OFFSET_H * 3600000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
}
function daysFromNow(now: Date, n: number, hh: number, mm: number) {
  const { y, m, d } = trToday(now);
  return at(y, m, d + n, hh, mm);
}

/** Bugünden sonraki ilk uygun yılı seçer ("15 Ocak" → gelecekteki 15 Ocak). */
function nextOccurrence(m: number, d: number, hh: number, mm: number, now: Date) {
  const { y } = trToday(now);
  let dt = at(y, m, d, hh, mm);
  if (dt.getTime() < now.getTime()) dt = at(y + 1, m, d, hh, mm);
  return dt;
}

/** Metindeki tarih/saat ifadesini bulur. Bulamazsa null. */
export function parseDate(text: string, now = new Date()): Date | null {
  const t = lower(text);
  const time = t.match(/(?:saat\s*)?(\d{1,2})[:.](\d{2})(?!\d)/);
  const hh = time ? Math.min(23, Number(time[1])) : 9;
  const mm = time ? Math.min(59, Number(time[2])) : 0;

  const iso = t.match(/(\d{4})-(\d{2})-(\d{2})(?:[t ](\d{2}):(\d{2}))?/);
  if (iso) return at(+iso[1], +iso[2] - 1, +iso[3], iso[4] ? +iso[4] : hh, iso[5] ? +iso[5] : mm);

  const dotted = t.match(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b/);
  if (dotted && !(time && dotted[0] === `${time[1]}.${time[2]}`)) {
    const d = +dotted[1], mo = +dotted[2] - 1;
    if (d >= 1 && d <= 31 && mo >= 0 && mo <= 11) {
      if (dotted[3]) { const y = +dotted[3] < 100 ? 2000 + +dotted[3] : +dotted[3]; return at(y, mo, d, hh, mm); }
      return nextOccurrence(mo, d, hh, mm, now);
    }
  }

  const named = t.match(/\b(\d{1,2})\s+(ocak|şubat|subat|mart|nisan|mayıs|mayis|haziran|temmuz|ağustos|agustos|eylül|eylul|ekim|kasım|kasim|aralık|aralik)[a-zçğıöşü']*(?:\s+(\d{4}))?/);
  if (named) {
    const d = +named[1], mo = MONTHS[named[2]];
    return named[3] ? at(+named[3], mo, d, hh, mm) : nextOccurrence(mo, d, hh, mm, now);
  }

  if (/yılbaşı|yeni yıl/.test(t)) return at(trToday(now).y + 1, 0, 1, 0, 0);
  const inDays = t.match(/(\d+)\s*gün\s*sonra/);
  if (inDays) return daysFromNow(now, +inDays[1], hh, mm);
  const inWeeks = t.match(/(\d+)\s*hafta\s*sonra/);
  if (inWeeks) return daysFromNow(now, 7 * +inWeeks[1], hh, mm);
  if (/(^|\s)yarın/.test(t)) return daysFromNow(now, 1, hh, mm);
  if (/haftaya/.test(t)) return daysFromNow(now, 7, hh, mm);
  return null;
}

// Şehirler: Türkçe ad → (geocoding için ad, saat dilimi)
const CITIES: [RegExp, string, string][] = [
  [/istanbul/, "İstanbul", "Europe/Istanbul"], [/ankara/, "Ankara", "Europe/Istanbul"], [/izmir/, "İzmir", "Europe/Istanbul"],
  [/samsun/, "Samsun", "Europe/Istanbul"], [/bursa/, "Bursa", "Europe/Istanbul"], [/antalya/, "Antalya", "Europe/Istanbul"],
  [/trabzon/, "Trabzon", "Europe/Istanbul"], [/eskişehir|eskisehir/, "Eskişehir", "Europe/Istanbul"], [/konya/, "Konya", "Europe/Istanbul"],
  [/adana/, "Adana", "Europe/Istanbul"], [/kayseri/, "Kayseri", "Europe/Istanbul"], [/gaziantep|antep/, "Gaziantep", "Europe/Istanbul"],
  [/diyarbakır|diyarbakir/, "Diyarbakır", "Europe/Istanbul"], [/erzurum/, "Erzurum", "Europe/Istanbul"], [/van\b/, "Van", "Europe/Istanbul"],
  [/seul|seoul/, "Seoul", "Asia/Seoul"], [/tokyo/, "Tokyo", "Asia/Tokyo"], [/londra|london/, "London", "Europe/London"],
  [/paris/, "Paris", "Europe/Paris"], [/berlin/, "Berlin", "Europe/Berlin"], [/amsterdam/, "Amsterdam", "Europe/Amsterdam"],
  [/new york|newyork/, "New York", "America/New_York"], [/los angeles/, "Los Angeles", "America/Los_Angeles"],
  [/dubai/, "Dubai", "Asia/Dubai"], [/pekin|beijing/, "Beijing", "Asia/Shanghai"], [/moskova|moscow/, "Moscow", "Europe/Moscow"],
  [/viyana|vienna/, "Vienna", "Europe/Vienna"], [/roma\b|rome/, "Rome", "Europe/Rome"], [/madrid/, "Madrid", "Europe/Madrid"],
  [/dublin/, "Dublin", "Europe/Dublin"], [/sidney|sydney/, "Sydney", "Australia/Sydney"], [/bakü|baku/, "Baku", "Asia/Baku"],
];

export interface City { name: string; timeZone: string }

/** Metindeki şehri bulur. Bilinen listede yoksa büyük harfle başlayan ilk kelimeyi dener. */
export function findCity(raw: string): City | null {
  const t = lower(raw);
  for (const [re, name, tz] of CITIES) if (re.test(t)) return { name, timeZone: tz };
  const cap = raw.match(/(?:^|\s)([A-ZÇĞİÖŞÜ][a-zçğıöşü]{2,})(?:['’][a-zçğıöşü]+)?/g);
  const STOP = /^(Hava|Saat|Bugün|Yarın|Final|Not|Bir|Bu|Şu|Benim|Lütfen|Geri|Kutu|Tuval)$/;
  const word = cap?.map((w) => w.trim().split(/['’]/)[0]).find((w) => !STOP.test(w));
  return word ? { name: word, timeZone: "" } : null;
}

/** Mesajdaki ilk web adresi (http/https ya da alan adı). */
export function findUrl(raw: string): string | null {
  const m = raw.match(/https?:\/\/[^\s"'<>]+/i) ?? raw.match(/\b(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|dev|io|app|edu|gov|tr|co|ai|me)(?:\.[a-z]{2})?(?:\/[^\s"'<>]*)?/i);
  return m ? m[0].replace(/[).,;]+$/, "") : null;
}

/** Geri sayım için akla yatkın bir başlık. */
export function countdownTitle(raw: string): string {
  const t = lower(raw);
  if (/final/.test(t)) return "Final sınavı";
  if (/vize/.test(t)) return "Vize";
  if (/bütünleme/.test(t)) return "Bütünleme";
  if (/sınav/.test(t)) return "Sınav";
  if (/yılbaşı|yeni yıl/.test(t)) return "Yılbaşı";
  if (/doğum gün/.test(t)) return "Doğum günü";
  if (/tatil/.test(t)) return "Tatil";
  if (/teslim|ödev|proje/.test(t)) return "Teslim";
  if (/mezuniyet/.test(t)) return "Mezuniyet";
  if (/staj/.test(t)) return "Staj başlangıcı";
  const before = raw.split(/geri\s*sayım|için|:/i)[0].trim();
  return before && before.length <= 40 ? before.charAt(0).toLocaleUpperCase("tr") + before.slice(1) : "Geri sayım";
}

/** "X: a, b ve c" ya da "X a, b, c" → maddeler. */
export function listItems(raw: string): string[] {
  const after = raw.includes(":") ? raw.split(":").slice(1).join(":") : "";
  return after.split(/,|;|\n| ve /).map((s) => s.trim()).filter((s) => s.length > 1).slice(0, 20);
}
