import { body, withUser } from "@/lib/http";
import { userEdit } from "@/lib/service";
import type { Op } from "@/lib/spec";

export async function POST(req: Request) {
  const b = await body(req);
  const ops = (Array.isArray(b.ops) ? b.ops : []) as Op[];
  return withUser((u) => userEdit(u.id, ops, String(b.reason ?? "Düzenleme")));
}
