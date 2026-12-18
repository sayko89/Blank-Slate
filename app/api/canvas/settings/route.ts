import { body, withUser } from "@/lib/http";
import { setSuggestionLevel } from "@/lib/service";

export async function POST(req: Request) {
  const b = await body(req);
  const level = b.suggestionLevel === 0 || b.suggestionLevel === 1 ? b.suggestionLevel : 2;
  return withUser((u) => setSuggestionLevel(u.id, level));
}
