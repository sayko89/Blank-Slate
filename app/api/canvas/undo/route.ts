import { withUser } from "@/lib/http";
import { undo } from "@/lib/service";

export async function POST() {
  return withUser((u) => undo(u.id));
}
