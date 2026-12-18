import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import "./server-store";
import { store } from "./store";
import type { PublicUser } from "./types";

const COOKIE = "blankstate_session";
const MAX_AGE = 60 * 60 * 24 * 14; // 14 gün

function secret() {
  const s = process.env.BLANK_STATE_SESSION_SECRET;
  if (!s && process.env.NODE_ENV === "production") {
    throw new Error("BLANK_STATE_SESSION_SECRET ayarlanmalı (en az 32 karakter).");
  }
  return new TextEncoder().encode(s ?? "blankstate-yerel-gelistirme-anahtari-degistirin-lutfen");
}

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}
export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function startSession(userId: string) {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentUser(): Promise<PublicUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const u = payload.sub ? await store.findUserById(payload.sub) : null;
    return u ? { id: u.id, email: u.email, name: u.name } : null;
  } catch {
    return null;
  }
}
