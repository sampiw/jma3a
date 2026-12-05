export type GemColor = "diamond" | "sapphire" | "emerald" | "ruby" | "onyx";
export type TokenColor = GemColor | "gold";
export type CardTier = 1 | 2 | 3;

export const GEM_COLORS: readonly GemColor[] = [
  "diamond",
  "sapphire",
  "emerald",
  "ruby",
  "onyx",
];

export const ALL_TOKEN_COLORS: readonly TokenColor[] = [
  "diamond",
  "sapphire",
  "emerald",
  "ruby",
  "onyx",
  "gold",
];

export interface GemMeta {
  id: TokenColor;
  labelAr: string;
  shortAr: string;
  emoji: string;
  hex: string;
  lightHex: string;
  darkHex: string;
  textHex: string;
  ringHex: string;
}

export const GEM_META: Record<TokenColor, GemMeta> = {
  diamond: {
    id: "diamond",
    labelAr: "لؤلؤ",
    shortAr: "لؤلؤ",
    emoji: "💎",
    hex: "#e2e8f0",
    lightHex: "#ffffff",
    darkHex: "#94a3b8",
    textHex: "#0f172a",
    ringHex: "#cbd5e1",
  },
  sapphire: {
    id: "sapphire",
    labelAr: "ياقوت أزرق",
    shortAr: "أزرق",
    emoji: "🔷",
    hex: "#2563eb",
    lightHex: "#60a5fa",
    darkHex: "#1e3a8a",
    textHex: "#ffffff",
    ringHex: "#3b82f6",
  },
  emerald: {
    id: "emerald",
    labelAr: "زمرد",
    shortAr: "زمرد",
    emoji: "💚",
    hex: "#059669",
    lightHex: "#34d399",
    darkHex: "#064e3b",
    textHex: "#ffffff",
    ringHex: "#10b981",
  },
  ruby: {
    id: "ruby",
    labelAr: "ياقوت أحمر",
    shortAr: "أحمر",
    emoji: "♦️",
    hex: "#dc2626",
    lightHex: "#f87171",
    darkHex: "#7f1d1d",
    textHex: "#ffffff",
    ringHex: "#ef4444",
  },
  onyx: {
    id: "onyx",
    labelAr: "أونيكس",
    shortAr: "أسود",
    emoji: "⚫",
    hex: "#334155",
    lightHex: "#64748b",
    darkHex: "#0f172a",
    textHex: "#f8fafc",
    ringHex: "#94a3b8",
  },
  gold: {
    id: "gold",
    labelAr: "ذهب (جوكر)",
    shortAr: "ذهب",
    emoji: "🪙",
    hex: "#f59e0b",
    lightHex: "#fde68a",
    darkHex: "#92400e",
    textHex: "#1c1917",
    ringHex: "#fbbf24",
  },
};

export interface KenzCard {
  id: string;
  tier: CardTier;
  bonus: GemColor;
  points: number;
  cost: Partial<Record<GemColor, number>>;
  titleAr: string;
}

export interface KenzNoble {
  id: string;
  nameAr: string;
  titleAr: string;
  points: number; // Always 3 in authentic Splendor
  requirement: Partial<Record<GemColor, number>>;
  accentHex: string;
}

export type KenzBotDifficulty = "SMART" | "GRANDMASTER";
export type KenzPhase = "PLAYING" | "DISCARD" | "FINISHED";

export interface KenzSettings {
  targetPoints: 12 | 15 | 18;
  targetPlayers: 2 | 3 | 4;
  botFill: boolean;
  botDifficulty: KenzBotDifficulty;
  seed?: number;
}

export interface KenzPlayerPalette {
  nameAr: string;
  hex: string;
  glow: string;
}

export const KENZ_PLAYER_PALETTES: readonly KenzPlayerPalette[] = [
  { nameAr: "زمردي", hex: "#10b981", glow: "#34d399" },
  { nameAr: "ذهبي", hex: "#f59e0b", glow: "#fbbf24" },
  { nameAr: "ياقوتي", hex: "#ec4899", glow: "#f472b6" },
  { nameAr: "سماوي", hex: "#38bdf8", glow: "#7dd3fc" },
];

export interface KenzPlayerState {
  id: string;
  name: string;
  isBot: boolean;
  colorIndex: number;
  colorHex: string;
  tokens: Record<TokenColor, number>;
  discounts: Record<GemColor, number>;
  purchased: KenzCard[];
  reserved: KenzCard[];
  nobles: KenzNoble[];
  points: number;
}

export interface KenzEventFx {
  seq: number;
  kind:
    | "START"
    | "TAKE_GEMS"
    | "BUY_CARD"
    | "RESERVE_CARD"
    | "DISCARD_GEMS"
    | "NOBLE_VISIT"
    | "FINAL_ROUND"
    | "VICTORY";
  actorId?: string;
  textAr: string;
  gemsMoved?: Partial<Record<TokenColor, number>>;
  gemsDirection?: "TO_PLAYER" | "TO_BANK";
  cardId?: string;
  cardTier?: CardTier;
  cardSlotIndex?: number;
  cardBonus?: GemColor;
  cardPoints?: number;
  nobleId?: string;
  nobleNameAr?: string;
  isBigPlay?: boolean;
}

export interface KenzStanding {
  id: string;
  name: string;
  isBot: boolean;
  colorHex: string;
  points: number;
  purchasedCount: number;
  nobleCount: number;
  rank: number;
}

export interface KenzGameState {
  settings: KenzSettings;
  rngState: number;
  phase: KenzPhase;
  turnOrder: string[];
  activePlayerIndex: number;
  roundNumber: number;
  turnNumber: number;
  bank: Record<TokenColor, number>;
  decks: Record<CardTier, KenzCard[]>;
  market: Record<CardTier, Array<KenzCard | null>>;
  nobles: KenzNoble[];
  players: Record<string, KenzPlayerState>;
  mustDiscardCount: number;
  finalRoundTriggered: boolean;
  finalRoundTriggerPlayerId: string | null;
  winnerId: string | null;
  finalStandings: KenzStanding[];
  lastEvent: KenzEventFx;
  eventLog: Array<{ seq: number; textAr: string }>;
}

export type KenzAction =
  | { type: "TAKE_GEMS"; gems: Partial<Record<GemColor, number>> }
  | { type: "BUY_CARD"; cardId: string; fromReserved?: boolean }
  | { type: "RESERVE_CARD"; cardId?: string; tier?: CardTier }
  | { type: "DISCARD_GEMS"; gems: Partial<Record<TokenColor, number>> }
  | { type: "BOT_STEP" }
  | { type: "REMATCH" };

export interface KenzPublicPlayer {
  id: string;
  name: string;
  isBot: boolean;
  colorIndex: number;
  colorHex: string;
  tokens: Record<TokenColor, number>;
  totalTokens: number;
  discounts: Record<GemColor, number>;
  purchasedCount: number;
  reservedCount: number;
  nobles: KenzNoble[];
  points: number;
}

export interface KenzPublicViewData {
  settings: KenzSettings;
  phase: KenzPhase;
  turnOrder: string[];
  activePlayerIndex: number;
  activePlayerId: string;
  roundNumber: number;
  turnNumber: number;
  bank: Record<TokenColor, number>;
  deckCounts: Record<CardTier, number>;
  market: Record<CardTier, Array<KenzCard | null>>;
  nobles: KenzNoble[];
  players: Record<string, KenzPublicPlayer>;
  mustDiscardCount: number;
  finalRoundTriggered: boolean;
  finalRoundTriggerPlayerId: string | null;
  winnerId: string | null;
  finalStandings: KenzStanding[];
  lastEvent: KenzEventFx;
  eventLog: Array<{ seq: number; textAr: string }>;
}

export interface KenzCardPaymentInfo {
  canAfford: boolean;
  goldNeeded: number;
  missingTotal: number;
  byColor: Record<
    GemColor,
    {
      rawCost: number;
      discount: number;
      netCost: number;
      haveTokens: number;
      covered: boolean;
    }
  >;
}

export interface KenzPrivateViewData {
  myPlayerId: string;
  isMyTurn: boolean;
  tokens: Record<TokenColor, number>;
  totalTokens: number;
  discounts: Record<GemColor, number>;
  reserved: KenzCard[];
  purchasedCount: number;
  nobles: KenzNoble[];
  points: number;
  mustDiscardCount: number;
  canReserve: boolean;
  affordableCardIds: string[];
  cardPaymentMap: Record<string, KenzCardPaymentInfo>;
}
