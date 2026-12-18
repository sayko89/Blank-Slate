// Statik demoda sunucu yok: /api/... çağrıları tarayıcı içinde aynı servis koduyla karşılanır.
import bcrypt from "bcryptjs";
import { hasStore, setStore, store } from "./store";
import { LocalStore } from "./store-local";
import * as service from "./service";
import { DemoAgent } from "./agent/demo";
import { OpError, type Op } from "./spec";
import type { CanvasState } from "./types";

export interface ApiResult { ok: boolean; status: number; data: any }

const SESSION = "blankstate:session";
const ok = (data: unknown): ApiResult => ({ ok: true, status: 200, data });
const fail = (status: number, error: string): ApiResult => ({ ok: false, status, data: { error } });
const agent = new DemoAgent();

async function sessionUser() {
  const id = localStorage.getItem(SESSION);
  return id ? store.findUserById(id) : null;
}

export async function localApi(path: string, body: Record<string, unknown> = {}): Promise<ApiResult> {
  if (!hasStore()) setStore(new LocalStore());
  try {
    switch (path) {
      case "/api/auth/register": {
        const email = String(body.email ?? "").trim().toLowerCase();
        const password = String(body.password ?? "");
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(400, "Geçerli bir e-posta adresi yaz.");
        if (password.length < 8) return fail(400, "Şifre en az 8 karakter olmalı.");
        try {
          const name = String(body.name ?? "").trim().slice(0, 60) || email.split("@")[0];
          const u = await store.createUser({ email, name, passwordHash: await bcrypt.hash(password, 8) });
          localStorage.setItem(SESSION, u.id);
          return ok({ ok: true });
        } catch (e) {
          if ((e as Error).message === "EMAIL_TAKEN") return fail(409, "Bu e-postayla bu tarayıcıda bir hesap var. Giriş yapmayı dene.");
          throw e;
        }
      }
      case "/api/auth/login": {
        const u = await store.findUserByEmail(String(body.email ?? ""));
        if (!u || !(await bcrypt.compare(String(body.password ?? ""), u.passwordHash))) return fail(401, "E-posta ya da şifre hatalı.");
        localStorage.setItem(SESSION, u.id);
        return ok({ ok: true });
      }
      case "/api/auth/logout":
        localStorage.removeItem(SESSION);
        return ok({ ok: true });
    }

    const user = await sessionUser();
    if (!user) return fail(401, "Oturum açman gerekiyor.");
    let st: CanvasState;
    switch (path) {
      case "/api/session": return ok({ id: user.id, email: user.email, name: user.name });
      case "/api/canvas": st = await service.getState(user.id); break;
      case "/api/chat": st = await service.chat(user.id, String(body.message ?? ""), agent); break;
      case "/api/proposals": st = await service.respondToProposal(user.id, String(body.id ?? ""), body.action === "accept" ? "accept" : "dismiss"); break;
      case "/api/canvas/edit": st = await service.userEdit(user.id, (Array.isArray(body.ops) ? body.ops : []) as Op[], String(body.reason ?? "Düzenleme")); break;
      case "/api/canvas/undo": st = await service.undo(user.id); break;
      case "/api/a2ui/import": st = await service.importA2UI(user.id, String(body.content ?? ""), typeof body.name === "string" ? body.name : undefined); break;
      case "/api/canvas/restore": st = await service.restoreVersion(user.id, String(body.id ?? "")); break;
      case "/api/canvas/settings": st = await service.setSuggestionLevel(user.id, body.suggestionLevel === 0 || body.suggestionLevel === 1 ? body.suggestionLevel : 2); break;
      default: return fail(404, "Bilinmeyen işlem.");
    }
    return ok(service.publicState(st));
  } catch (e) {
    if (e instanceof OpError) return fail(400, e.message);
    console.error(e);
    return fail(500, (e as Error).message || "Beklenmeyen bir hata oldu.");
  }
}
