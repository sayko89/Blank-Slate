// Supabase (Postgres) deposu. Tablolar dışarıya kapalıdır; sunucu yalnızca bs_* fonksiyonlarını
// PostgREST RPC ile çağırır ve her çağrıda gizli anahtarını (BLANK_STATE_DB_SECRET) gönderir.
// Bu yüzden service_role anahtarı gerekmez; herkese açık "publishable" anahtar yeterlidir.
// Şema: supabase/migrations/0001_blank_state.sql
import { newId } from "./spec";
import { freshCanvas, type Store, type StoredUser } from "./store";
import type { CanvasState } from "./types";

type Fetch = typeof fetch;
interface UserRow { id: string; email: string; name: string; password_hash: string; created_at: string }
const toUser = (r: UserRow): StoredUser => ({ id: r.id, email: r.email, name: r.name, passwordHash: r.password_hash, createdAt: r.created_at });

export class SupabaseStore implements Store {
  private url: string;
  constructor(url: string, private apiKey: string, private secret: string, private fetcher: Fetch = fetch) {
    this.url = url.replace(/\/$/, "");
  }

  private async rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const headers: Record<string, string> = { apikey: this.apiKey, "Content-Type": "application/json" };
    if (this.apiKey.startsWith("eyJ")) headers.Authorization = `Bearer ${this.apiKey}`; // eski JWT tipi anon anahtar
    const res = await this.fetcher(`${this.url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ p_secret: this.secret, ...args }),
      cache: "no-store",
    });
    const text = await res.text();
    if (!res.ok) {
      const err = new Error(`Supabase ${fn} ${res.status}: ${text.slice(0, 300)}`) as Error & { status?: number; code?: string };
      err.status = res.status;
      try { err.code = JSON.parse(text).code; } catch { /* düz metin */ }
      throw err;
    }
    return (text ? JSON.parse(text) : null) as T;
  }

  async findUserByEmail(email: string) {
    const rows = await this.rpc<UserRow[]>("bs_user_by_email", { p_email: email });
    return rows?.[0] ? toUser(rows[0]) : null;
  }

  async findUserById(id: string) {
    const rows = await this.rpc<UserRow[]>("bs_user_by_id", { p_id: id });
    return rows?.[0] ? toUser(rows[0]) : null;
  }

  async createUser(u: Omit<StoredUser, "id" | "createdAt">) {
    try {
      const rows = await this.rpc<UserRow[]>("bs_create_user", {
        p_id: newId("u"), p_email: u.email, p_name: u.name, p_password_hash: u.passwordHash,
      });
      return toUser(rows[0]);
    } catch (e) {
      const err = e as { status?: number; code?: string };
      if (err.status === 409 || err.code === "23505") throw new Error("EMAIL_TAKEN"); // e-posta zaten var
      throw e;
    }
  }

  async getCanvas(userId: string): Promise<CanvasState> {
    const state = await this.rpc<CanvasState | null>("bs_get_canvas", { p_user_id: userId });
    return state ?? freshCanvas(userId);
  }

  async findCanvasByShare(token: string): Promise<CanvasState | null> {
    return (await this.rpc<CanvasState | null>("bs_canvas_by_share", { p_token: token })) ?? null;
  }
  async saveCanvas(state: CanvasState) {
    await this.rpc<null>("bs_save_canvas", { p_user_id: state.userId, p_state: { ...state, updatedAt: new Date().toISOString() } });
  }
}
