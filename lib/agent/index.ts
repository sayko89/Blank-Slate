import { ClaudeAgent } from "./claude";
import { DemoAgent } from "./demo";
import { FallbackAgent, LlmAgent } from "./llm";
import type { Agent } from "./types";

export type AgentMode = "gemini" | "openrouter" | "claude" | "demo";

/** Hangi yapay zekâ kullanılacak: ilk tanımlı anahtar kazanır. BLANK_STATE_DEMO=1 her zaman kural motorunu seçer. */
export function agentMode(): AgentMode {
  if (process.env.BLANK_STATE_DEMO === "1") return "demo";
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.OPENROUTER_API_KEY) return "openrouter";
  if (process.env.ANTHROPIC_API_KEY) return "claude";
  return "demo";
}

export function getAgent(): Agent {
  const demo = new DemoAgent();
  switch (agentMode()) {
    case "gemini":
      return new FallbackAgent(new LlmAgent("gemini", process.env.GEMINI_API_KEY!, process.env.GEMINI_MODEL ?? "gemini-flash-latest"), demo);
    case "openrouter":
      return new FallbackAgent(new LlmAgent("openrouter", process.env.OPENROUTER_API_KEY!, process.env.OPENROUTER_MODEL ?? "meta-llama/llama-3.3-70b-instruct:free"), demo);
    case "claude":
      return new FallbackAgent(new ClaudeAgent(process.env.ANTHROPIC_API_KEY!), demo);
    default:
      return demo;
  }
}
