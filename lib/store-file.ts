// Sunucu tarafı dosya deposu: data/ klasöründe JSON dosyaları.
import { promises as fs } from "node:fs";
import path from "node:path";
import { newId } from "./spec";
import { freshCanvas, withLock, type Store, type StoredUser } from "./store";
import type { CanvasState } from "./types";

const dataDir = () => process.env.BLANK_STATE_DATA_DIR ?? path.join(process.cwd(), "data");

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw e;
  }
}

async function writeJson(file: string, data: unknown) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmp, file); // atomik değiştirme: yarım yazılmış dosya kalmaz
}

export class FileStore implements Store {
  private get usersFile() { return path.join(dataDir(), "users.json"); }
  private canvasFile = (userId: string) => path.join(dataDir(), "canvas", `${userId.replace(/[^a-zA-Z0-9_-]/g, "")}.json`);

  private users() {
    return readJson<StoredUser[]>(this.usersFile, []);
  }
  async findUserByEmail(email: string) {
    const e = email.trim().toLowerCase();
    return (await this.users()).find((u) => u.email === e) ?? null;
  }
  async findUserById(id: string) {
    return (await this.users()).find((u) => u.id === id) ?? null;
  }
  createUser(u: Omit<StoredUser, "id" | "createdAt">) {
    return withLock("users", async () => {
      const users = await this.users();
      const email = u.email.trim().toLowerCase();
      if (users.some((x) => x.email === email)) throw new Error("EMAIL_TAKEN");
      const user: StoredUser = { ...u, email, id: newId("u"), createdAt: new Date().toISOString() };
      users.push(user);
      await writeJson(this.usersFile, users);
      return user;
    });
  }
  async getCanvas(userId: string) {
    return readJson<CanvasState>(this.canvasFile(userId), freshCanvas(userId));
  }
  async saveCanvas(state: CanvasState) {
    await writeJson(this.canvasFile(state.userId), { ...state, updatedAt: new Date().toISOString() });
  }
  async findCanvasByShare(token: string) {
    const dir = path.join(dataDir(), "canvas");
    const files = await fs.readdir(dir).catch(() => [] as string[]);
    for (const f of files) {
      const st = await readJson<CanvasState | null>(path.join(dir, f), null);
      if (st?.share?.token === token) return st;
    }
    return null;
  }
}
