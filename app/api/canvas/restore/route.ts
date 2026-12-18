import { body, withUser } from "@/lib/http";
import { restoreVersion } from "@/lib/service";

export async function POST(req: Request) {
  const b = await body(req);
  return withUser((u) => restoreVersion(u.id, String(b.id ?? "")));
}
