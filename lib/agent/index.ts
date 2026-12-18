import { ClaudeAgent } from "./claude";
import { DemoAgent } from "./demo";
import type { Agent } from "./types";

export function agentMode(): "claude" | "demo" {
  return process.env.ANTHROPIC_API_KEY && process.env.BLANK_STATE_DEMO !== "1" ? "claude" : "demo";
}

export function getAgent(): Agent {
  return agentMode() === "claude" ? new ClaudeAgent(process.env.ANTHROPIC_API_KEY!) : new DemoAgent();
}
