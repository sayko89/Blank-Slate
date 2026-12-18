import { NextResponse } from "next/server";
import { body, withUser } from "@/lib/http";
import { importA2UI, MAX_A2UI_BYTES } from "@/lib/service";

export async function POST(req: Request) {
  const b = await body(req);
  const content = typeof b.content === "string" ? b.content : "";
  const name = typeof b.name === "string" ? b.name : undefined;
  return withUser(async (u) => {
    if (!content.trim()) return NextResponse.json({ error: "Dosya boş ya da okunamadı." }, { status: 400 });
    if (content.length > MAX_A2UI_BYTES * 2) return NextResponse.json({ error: "Dosya çok büyük (en fazla 512 KB)." }, { status: 413 });
    return importA2UI(u.id, content, name);
  });
}
