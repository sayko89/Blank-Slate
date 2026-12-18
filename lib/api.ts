// İstemci tarafı API çağrısı: normalde sunucuya, GitHub Pages demosunda tarayıcı içindeki servise gider.
export const STATIC = process.env.NEXT_PUBLIC_BLANK_STATE_STATIC === "1";
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const href = (p: string) => `${BASE}${p}${STATIC && !p.endsWith("/") ? "/" : ""}`;

export async function api(path: string, body?: unknown, method: "GET" | "POST" = "POST"): Promise<{ ok: boolean; status: number; data: any }> {
  if (STATIC) {
    const { localApi } = await import("./local-api");
    return localApi(path, (body ?? {}) as Record<string, unknown>);
  }
  const res = await fetch(path, method === "GET" ? undefined : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
  let data: any = {};
  try { data = await res.json(); } catch { /* boş yanıt */ }
  return { ok: res.ok, status: res.status, data };
}
