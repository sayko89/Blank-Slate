import { body, withUser } from "@/lib/http";
import { setShare } from "@/lib/service";

export async function POST(req: Request) {
  const b = await body(req);
  return withUser((u) => setShare(u.id, b.on === true));
}
