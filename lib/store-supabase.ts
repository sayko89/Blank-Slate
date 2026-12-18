// Supabase (Postgres) deposu. Sunucuda service role anahtarıyla PostgREST üzerinden çalışır;
// ek bir SDK gerektirmez. Tablolar: supabase/migrations/0001_blank_state.sql
import { newId } from "./spec";
import { freshCanvas, type Store, type StoredUser } from "./store";
import type { CanvasState } from "./types";

type Fetch = typeof fetch;

interface UserRow { id: string; email: string; name: string; password_hash: string; created_at: string }
const toUser = (r: UserRow): StoredUser => ({ id: r.id, email: r.email, name: r.name, passwordHash: r.password_hash, createdAt: r.created_at });

export class SupabaseStore implements Store {
  constructor(private url: string, private key: string, private fetcher: Fetch = fetch) {
    this.url = url.replace(/\/$/, "");
  }

  private async req(path: string, init: RequestInit = {}) {
    const res = await this.fetcher(`${this.url}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: this.key,
        Authorization: `Bearer ${this.key}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
      cache: "no-store",
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      const err = new Error(`Supabase ${res.status}: ${body.slice(0, 300)}`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    const text = await res.text(); // return=minimal yanıtları boş gövdeyle gelir
    return text ? JSON.parse(text) : null;
  }

  async findUserByEmail(email: string) {
    const rows = (await this.req(`users?email=eq.${encodeURIComponent(email.trim().toLowerCase())}&select=*`)) as UserRow[];
    return rows[0] ? toUser(rows[0]) : null;
  }

  async findUserById(id: string) {
    const rows = (await this.req(`users?id=eq.${encodeURIComponent(id)}&select=*`)) as UserRow[];
    return rows[0] ? toUser(rows[0]) : null;
  }

  async createUser(u: Omit<StoredUser, "id" | "createdAt">) {
    const row = { id: newId("u"), email: u.email.trim().toLowerCase(), name: u.name, password_hash: u.passwordHash };
    try {
      const rows = (await this.req("users", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) })) as UserRow[];
      return toUser(rows[0]);
    } catch (e) {
      if ((e as { status?: number }).status === 409) throw new Error("EMAIL_TAKEN"); // email unique ihlali
      throw e;
    }
  }

  async getCanvas(userId: string): Promise<CanvasState> {
    const rows = (await this.req(`canvases?user_id=eq.${encodeURIComponent(userId)}&select=state`)) as { state: CanvasState }[];
    return rows[0]?.state ?? freshCanvas(userId);
  }

  async saveCanvas(state: CanvasState) {
    const updatedAt = new Date().toISOString();
    await this.req("canvases?on_conflict=user_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ user_id: state.userId, state: { ...state, updatedAt }, updated_at: updatedAt }),
    });
  }
}
