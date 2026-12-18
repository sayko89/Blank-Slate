import type { CanvasSpec, ComponentType, Op } from "./spec";

/** AI'ın kullanıcı onayı bekleyen önerisi. Kabul edilirse ops uygulanır. */
export interface Proposal {
  id: string;
  title: string;        // "Kategori grafiği ekleyeyim mi?"
  description: string;  // neden faydalı olduğu
  ops: Op[];
  anchorId?: string;    // sayfada hangi bileşenin yanında görüneceği
  source?: "gap" | "agent" | "choice" | "intent";
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: string;
  proposalIds?: string[];
}

export interface Version {
  id: string;
  at: string;
  reason: string;
  actor: "ai" | "user";
  spec: CanvasSpec;
}

export interface LogEntry {
  id: string;
  at: string;
  actor: "ai" | "user";
  text: string;
}

/** Kabul/ret sayaçları: AI bir sonraki önerilerini buna göre seçer. */
export interface PreferenceProfile {
  accepted: Partial<Record<ComponentType, number>>;
  rejected: Partial<Record<ComponentType, number>>;
  /** 0: öneri yok, 1: az (turda en fazla 1), 2: çok (turda en fazla 3) */
  suggestionLevel: 0 | 1 | 2;
}

export interface CanvasState {
  userId: string;
  spec: CanvasSpec;
  versions: Version[];      // en yeni en sonda; ilk eleman boş sayfa
  proposals: Proposal[];    // bekleyen öneriler
  messages: ChatMessage[];
  log: LogEntry[];
  profile: PreferenceProfile;
  /** Salt okunur paylaşım bağlantısı. Yoksa ya da null ise tuval paylaşılmıyor. */
  share?: { token: string; createdAt: string } | null;
  updatedAt: string;
}

export interface PublicUser { id: string; email: string; name: string }

export const MAX_VERSIONS = 60;
export const MAX_MESSAGES = 80;
export const MAX_LOG = 200;
