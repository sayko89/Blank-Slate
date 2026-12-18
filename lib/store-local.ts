// GitHub Pages demosu için tarayıcı deposu: her şey bu tarayıcının localStorage'ında durur.
import { newId } from "./spec";
import { freshCanvas, type Store, type StoredUser } from "./store";
import type { CanvasState } from "./types";

const USERS = "blankstate:users";
const canvasKey = (id: string) => `blankstate:canvas:${id}`;

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    throw new Error("Tarayıcı depolaması dolu ya da kapalı; demo verisi kaydedilemedi.");
  }
}

export class LocalStore implements Store {
  async findUserByEmail(email: string) {
    const e = email.trim().toLowerCase();
    return read<StoredUser[]>(USERS, []).find((u) => u.email === e) ?? null;
  }
  async findUserById(id: string) {
    return read<StoredUser[]>(USERS, []).find((u) => u.id === id) ?? null;
  }
  async createUser(u: Omit<StoredUser, "id" | "createdAt">) {
    const users = read<StoredUser[]>(USERS, []);
    const email = u.email.trim().toLowerCase();
    if (users.some((x) => x.email === email)) throw new Error("EMAIL_TAKEN");
    const user: StoredUser = { ...u, email, id: newId("u"), createdAt: new Date().toISOString() };
    write(USERS, [...users, user]);
    return user;
  }
  async getCanvas(userId: string): Promise<CanvasState> {
    return read<CanvasState>(canvasKey(userId), freshCanvas(userId));
  }
  async saveCanvas(state: CanvasState) {
    write(canvasKey(state.userId), { ...state, updatedAt: new Date().toISOString() });
  }
  async findCanvasByShare(token: string) {
    for (const u of read<StoredUser[]>(USERS, [])) {
      const st = read<CanvasState | null>(canvasKey(u.id), null);
      if (st?.share?.token === token) return st;
    }
    return null;
  }
}
