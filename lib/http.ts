import "./server-store";
import { NextResponse } from "next/server";
import { currentUser } from "./auth";
import { OpError } from "./spec";
import { publicState } from "./service";
import type { CanvasState, PublicUser } from "./types";

/** Oturum gerektiren route'lar için ortak sarmalayıcı. */
export async function withUser(fn: (u: PublicUser) => Promise<CanvasState | NextResponse>) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Oturum açman gerekiyor." }, { status: 401 });
  try {
    const out = await fn(user);
    return out instanceof NextResponse ? out : NextResponse.json(publicState(out));
  } catch (e) {
    if (e instanceof OpError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Beklenmeyen bir hata oldu." }, { status: 500 });
  }
}

export async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    return b && typeof b === "object" ? b : {};
  } catch {
    return {};
  }
}
