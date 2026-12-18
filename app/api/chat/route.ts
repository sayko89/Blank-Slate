import { NextResponse } from "next/server";
import { body, withUser } from "@/lib/http";
import { chat } from "@/lib/service";

export const maxDuration = 60;

export async function POST(req: Request) {
  const b = await body(req);
  const message = typeof b.message === "string" ? b.message.trim() : "";
  return withUser(async (u) => {
    if (!message) return NextResponse.json({ error: "Mesaj boş ya da okunamadı. Ne istediğini bir cümleyle yazar mısın?" }, { status: 400 });
    if (message.length > 2000) return NextResponse.json({ error: "Mesaj çok uzun (en fazla 2000 karakter)." }, { status: 400 });
    return chat(u.id, message);
  });
}
