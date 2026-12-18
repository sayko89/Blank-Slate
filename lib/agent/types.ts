import type { CanvasSpec, Op } from "../spec";
import type { ChatMessage, PreferenceProfile } from "../types";

export interface AgentInput {
  spec: CanvasSpec;
  message: string;
  history: ChatMessage[];
  profile: PreferenceProfile;
  maxProposals: number;
}

export interface AppliedChange { op: Op; reason: string }

export interface DraftProposal {
  title: string;
  description: string;
  ops: Op[];
  anchorId?: string;
  /** "gap": sayfadaki bir eksiklikten türetildi; eksiklik kapanınca kendiliğinden kalkar.
   *  "choice": birbirini dışlayan seçeneklerden biri; biri seçilince diğerleri kalkar. */
  source?: "gap" | "agent" | "choice" | "intent";
}

export interface AgentOutput {
  reply: string;
  /** Doğrulanmış ve sırayla uygulanabilir değişiklikler. */
  changes: AppliedChange[];
  proposals: DraftProposal[];
  mode: "claude" | "demo" | "llm";
}

export interface Agent {
  run(input: AgentInput): Promise<AgentOutput>;
}
