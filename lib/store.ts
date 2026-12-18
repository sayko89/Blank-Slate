// Depo arayüzü. Sunucuda dosya tabanlı depo (store-file.ts), GitHub Pages demosunda
// tarayıcı deposu (store-local.ts) kullanılır. Canlıya alırken aynı arayüzü
// Supabase/Postgres ile uygulamak yeterli.
import { emptySpec, newId } from "./spec";
import type { CanvasState } from "./types";

export interface StoredUser { id: string; email: string; name: string; passwordHash: string; createdAt: string }

export interface Store {
  findUserByEmail(email: string): Promise<StoredUser | null>;
  findUserById(id: string): Promise<StoredUser | null>;
  createUser(u: Omit<StoredUser, "id" | "createdAt">): Promise<StoredUser>;
  getCanvas(userId: string): Promise<CanvasState>;
  saveCanvas(state: CanvasState): Promise<void>;
  /** Paylaşım jetonuyla tuvali bulur (salt okunur sayfa için). */
  findCanvasByShare(token: string): Promise<CanvasState | null>;
}

// Aynı kullanıcı için eşzamanlı yazmaları sıraya koy (çift tıklama vb.).
const locks = new Map<string, Promise<unknown>>();
export async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  locks.set(key, run.catch(() => undefined));
  return run;
}

export function freshCanvas(userId: string): CanvasState {
  const now = new Date().toISOString();
  return {
    userId,
    spec: emptySpec(),
    versions: [{ id: newId("v"), at: now, reason: "Boş sayfa", actor: "user", spec: emptySpec() }],
    proposals: [],
    messages: [],
    log: [],
    profile: { accepted: {}, rejected: {}, suggestionLevel: 2 },
    updatedAt: now,
  };
}

let current: Store | null = null;
export function setStore(s: Store) { current = s; }
export function hasStore() { return current !== null; }
function cur(): Store {
  if (!current) throw new Error("Depo ayarlanmadı: önce setStore() çağrılmalı.");
  return current;
}

/** Ayarlanan depoya yönlendiren vekil: modüller `store.x()` diye kullanır. */
export const store: Store = {
  findUserByEmail: (e) => cur().findUserByEmail(e),
  findUserById: (id) => cur().findUserById(id),
  createUser: (u) => cur().createUser(u),
  getCanvas: (id) => cur().getCanvas(id),
  saveCanvas: (s) => cur().saveCanvas(s),
  findCanvasByShare: (t) => cur().findCanvasByShare(t),
};
