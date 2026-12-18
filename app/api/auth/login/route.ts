import { NextResponse } from "next/server";
import { startSession, verifyPassword } from "@/lib/auth";
import { store } from "@/lib/store";
import "@/lib/server-store";
import { body } from "@/lib/http";

export async function POST(req: Request) {
  const b = await body(req);
  const user = await store.findUserByEmail(String(b.email ?? ""));
  if (!user || !(await verifyPassword(String(b.password ?? ""), user.passwordHash))) {
    return NextResponse.json({ error: "E-posta ya da şifre hatalı." }, { status: 401 });
  }
  await startSession(user.id);
  return NextResponse.json({ ok: true });
}
