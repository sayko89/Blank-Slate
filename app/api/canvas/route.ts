import { withUser } from "@/lib/http";
import { getState } from "@/lib/service";

export async function GET() {
  return withUser((u) => getState(u.id));
}
