// Sayfadaki "boşluklara" bakarak bir sonraki adımı öneren kural motoru.
// Hem demo modunda hem de bir öneri kabul edildikten sonra (her iki modda) kullanılır:
// böylece sayfa her adımdan sonra kendi gelişimini önermeye devam eder.
import { START, type CanvasComponent, type CanvasSpec, type Column, type ComponentPropsMap } from "../spec";
import type { PreferenceProfile } from "../types";
import type { DraftProposal } from "./types";
import { isUnwanted, preferenceScore, primaryType } from "./profile";

type Table = Extract<CanvasComponent, { type: "table" }>;

const MONEY = /tutar|ucret|fiyat|maliyet|tl|odeme/;
export const isMoney = (c: Column) => c.type === "number" && MONEY.test(c.key);
export const firstText = (t: Table) => t.props.columns.find((c) => c.type === "text");
export const firstNumber = (t: Table) => t.props.columns.find(isMoney) ?? t.props.columns.find((c) => c.type === "number");

function linked<T extends "chart" | "form" | "stat">(spec: CanvasSpec, type: T, tableId: string) {
  return spec.components.filter(
    (c): c is Extract<CanvasComponent, { type: T }> => c.type === type && (c.props as { tableId?: string }).tableId === tableId,
  );
}

export function chartFor(t: Table): ComponentPropsMap["chart"] | null {
  // tekrar eden bir metin sütunu (kategori, hizmet) etiket için en iyisi
  const num = firstNumber(t);
  const label = t.props.columns.find((c) => c.type === "text" && /kategori|hizmet|tur|urun|ders/.test(c.key)) ?? firstText(t);
  if (!num || !label) return null;
  return { title: `${label.label} bazında ${num.label.toLocaleLowerCase("tr")}`, tableId: t.id, labelColumn: label.key, valueColumn: num.key };
}

export function statFor(t: Table): ComponentPropsMap["stat"] {
  const num = firstNumber(t);
  if (!num) return { label: `${t.props.title}: kayıt sayısı`, tableId: t.id, agg: "count" };
  return { label: `Toplam ${num.label.toLocaleLowerCase("tr")}`, tableId: t.id, column: num.key, agg: "sum", unit: isMoney(num) ? "TL" : undefined };
}

export function gapSuggestions(spec: CanvasSpec, profile: PreferenceProfile, max: number): DraftProposal[] {
  if (max <= 0) return [];
  const out: DraftProposal[] = [];
  const tables = spec.components.filter((c): c is Table => c.type === "table");

  for (const t of tables) {
    const num = firstNumber(t);
    const stats = linked(spec, "stat", t.id);
    if (!stats.length) {
      out.push({
        title: num ? `Toplam ${num.label.toLocaleLowerCase("tr")} en üstte görünsün mü?` : "Kayıt sayısını özet olarak göstereyim mi?",
        description: "Tabloya her satır eklediğinde kendiliğinden güncellenir.",
        anchorId: t.id,
        ops: [{ op: "add", type: "stat", props: statFor(t), afterId: precedingId(spec, t.id) }],
      });
    }
    const chart = chartFor(t);
    if (chart && !linked(spec, "chart", t.id).length) {
      const label = t.props.columns.find((c) => c.key === chart.labelColumn)!;
      out.push({
        title: `${label.label} grafiği ekleyeyim mi?`,
        description: `Hangi ${label.label.toLocaleLowerCase("tr")} payının büyük olduğunu bir bakışta görürsün.`,
        anchorId: t.id,
        ops: [{ op: "add", type: "chart", props: chart, afterId: t.id }],
      });
    }
    if (!linked(spec, "form", t.id).length) {
      out.push({
        title: "Hızlı kayıt formu ekleyelim mi?",
        description: "Tabloyu açmadan tek satırlık bir formla yeni kayıt girersin.",
        anchorId: t.id,
        ops: [{ op: "add", type: "form", props: { title: `Yeni kayıt: ${t.props.title}`, tableId: t.id, submitLabel: "Ekle" }, afterId: precedingId(spec, t.id) }],
      });
    }
    const moneyStat = stats.find((s) => s.props.unit === "TL" && s.props.limit === undefined);
    if (num && isMoney(num) && moneyStat) {
      const total = t.props.rows.reduce((a, r) => a + (Number(r[num.key]) || 0), 0);
      const limit = Math.max(1000, Math.ceil((total * 1.25) / 1000) * 1000);
      out.push({
        title: "Aylık limit koyalım mı?",
        description: `Örneğin ${limit.toLocaleString("tr-TR")} TL. Toplam limiti geçince özet kırmızıya döner; sayıyı sohbette değiştirebilirsin.`,
        anchorId: moneyStat.id,
        ops: [{ op: "update", id: moneyStat.id, props: { limit, label: `${moneyStat.props.label} / limit` } }],
      });
    }
  }

  const lists = spec.components.filter((c) => c.type === "checklist");
  for (const l of lists) {
    if (l.type !== "checklist") continue;
    if (l.props.items.length >= 3 && !spec.components.some((c) => c.type === "note")) {
      out.push({
        title: "Haftanın odağını bir not olarak yazalım mı?",
        description: "Listenin üstünde, bu hafta neyin önemli olduğunu hatırlatan kısa bir kutu.",
        anchorId: l.id,
        ops: [{ op: "add", type: "note", props: { text: "Bu haftanın odağı: ", tone: "info" }, afterId: precedingId(spec, l.id) }],
      });
    }
  }

  if (spec.components.length && spec.components[0].type !== "heading") {
    out.push({
      title: "Sayfaya bir başlık koyalım mı?",
      description: "Sayfayı paylaştığında ne olduğu ilk bakışta anlaşılır.",
      anchorId: spec.components[0].id,
      ops: [{ op: "add", type: "heading", props: { text: "Sayfam", level: 1 }, afterId: START }],
    });
  }

  return out
    .filter((p) => !isUnwanted(profile, primaryType(p.ops)))
    .map((p, i) => ({ p, i, s: preferenceScore(profile, primaryType(p.ops)) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, max)
    .map(({ p }) => ({ ...p, source: "gap" as const }));
}

/** Bir bileşenin hemen üstüne eklemek için kullanılacak afterId. */
export function precedingId(spec: CanvasSpec, id: string): string {
  const i = spec.components.findIndex((c) => c.id === id);
  return i > 0 ? spec.components[i - 1].id : START;
}
