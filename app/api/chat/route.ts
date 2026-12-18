import { body, withUser } from "@/lib/http";
import { chat } from "@/lib/service";

export const maxDuration = 60;

export async function POST(req: Request) {
  const b = await body(req);
  return withUser((u) => chat(u.id, String(b.message ?? "")));
}
