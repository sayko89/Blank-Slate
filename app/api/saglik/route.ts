// Sağlık kontrolü: depoya zararsız bir okuma yapar. Gizli anahtar ya da bağlantı hatalıysa 503 döner.
import { NextResponse } from "next/server";
import { storeKind } from "@/lib/server-store";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const started = Date.now();
  try {
    await store.findUserById("__saglik__");
    return NextResponse.json({ ok: true, depo: storeKind(), ms: Date.now() - started });
  } catch (e) {
    console.error("saglik", e);
    return NextResponse.json({ ok: false, depo: storeKind(), hata: "Depoya erişilemedi." }, { status: 503 });
  }
}
