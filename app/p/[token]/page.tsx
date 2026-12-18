// Salt okunur paylaşım sayfası. Jetonu bilen herkes tuvali görür; sohbet, geçmiş ve hesap bilgisi gösterilmez.
import "@/lib/server-store";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getShared } from "@/lib/service";
import SharedCanvas from "@/components/SharedCanvas";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Paylaşılan tuval · Blank State", robots: { index: false, follow: false } };

export default async function SharedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const shared = await getShared(token);
  if (!shared) notFound();
  return <SharedCanvas spec={shared.spec} updatedAt={shared.updatedAt} />;
}
