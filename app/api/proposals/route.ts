import { body, withUser } from "@/lib/http";
import { respondToProposal } from "@/lib/service";

export async function POST(req: Request) {
  const b = await body(req);
  const action = b.action === "accept" ? "accept" : "dismiss";
  return withUser((u) => respondToProposal(u.id, String(b.id ?? ""), action));
}
