import { NextResponse } from "next/server";
import { hashPassword, startSession } from "@/lib/auth";
import { store } from "@/lib/store";
import "@/lib/server-store";
import { body } from "@/lib/http";

export async function POST(req: Request) {
  const b = await body(req);
  const email = String(b.email ?? "").trim().toLowerCase();
  const name = String(b.name ?? "").trim().slice(0, 60);
  const password = String(b.password ?? "");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: "Geçerli bir e-posta adresi yaz." }, { status: 400 });
  if (password.length < 8) return NextResponse.json({ error: "Şifre en az 8 karakter olmalı." }, { status: 400 });
  try {
    const user = await store.createUser({ email, name: name || email.split("@")[0], passwordHash: await hashPassword(password) });
    await startSession(user.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if ((e as Error).message === "EMAIL_TAKEN") return NextResponse.json({ error: "Bu e-postayla bir hesap var. Giriş yapmayı dene." }, { status: 409 });
    throw e;
  }
}
