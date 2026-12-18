import { TYPE_LABELS, type ComponentType, type Op } from "../spec";
import type { PreferenceProfile } from "../types";

export function profileSummary(p: PreferenceProfile): string {
  const fmt = (r: Partial<Record<ComponentType, number>>) =>
    Object.entries(r)
      .filter(([, n]) => n && n > 0)
      .map(([t, n]) => `${TYPE_LABELS[t as ComponentType]} ×${n}`)
      .join(", ");
  const a = fmt(p.accepted);
  const r = fmt(p.rejected);
  if (!a && !r) return "henüz bilinmiyor";
  return [a && `kabul ettikleri: ${a}`, r && `reddettikleri: ${r}`].filter(Boolean).join("; ");
}

/** Önerinin ana bileşen türü: eklediği ilk başlık dışı bileşen (yoksa ilk eklediği). */
export function primaryType(ops: Op[]): ComponentType | null {
  const adds = ops.filter((o): o is Extract<Op, { op: "add" }> => o.op === "add");
  return (adds.find((o) => o.type !== "heading") ?? adds[0])?.type ?? null;
}

/** Kullanıcı bu türü en az iki kez reddettiyse ve kabulden fazla reddettiyse önermeyi bırak. */
export function isUnwanted(p: PreferenceProfile, t: ComponentType | null): boolean {
  if (!t) return false;
  const r = p.rejected[t] ?? 0;
  const a = p.accepted[t] ?? 0;
  return r >= 2 && r > a;
}

export function preferenceScore(p: PreferenceProfile, t: ComponentType | null): number {
  if (!t) return 0;
  return (p.accepted[t] ?? 0) - (p.rejected[t] ?? 0);
}
