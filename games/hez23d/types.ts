export type CartaSuit = "dheb" | "syouf" | "kissan" | "gourz";

export type CartaRank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 10 | 11 | 12;

export interface CartaCard {
  id: string;
  suit: CartaSuit;
  rank: CartaRank;
}

export const CARTA_SUITS: readonly CartaSuit[] = [
  "dheb",
  "syouf",
  "kissan",
  "gourz",
] as const;

export const CARTA_RANKS: readonly CartaRank[] = [
  1, 2, 3, 4, 5, 6, 7, 10, 11, 12,
] as const;

export interface SuitMeta {
  id: CartaSuit;
  nameAr: string;
  nameFr: string;
  emoji: string;
  primaryColor: string;
  glowHex: string;
  darkHex: string;
  bgTint: string;
}

export const SUIT_META: Record<CartaSuit, SuitMeta> = {
  dheb: {
    id: "dheb",
    nameAr: "الفلوس",
    nameFr: "Dheb",
    emoji: "🪙",
    primaryColor: "#d97706",
    glowHex: "#fbbf24",
    darkHex: "#78350f",
    bgTint: "rgba(245, 158, 11, 0.24)",
  },
  syouf: {
    id: "syouf",
    nameAr: "السيوف",
    nameFr: "Syouf",
    emoji: "⚔️",
    primaryColor: "#2563eb",
    glowHex: "#60a5fa",
    darkHex: "#1e3a8a",
    bgTint: "rgba(59, 130, 246, 0.24)",
  },
  kissan: {
    id: "kissan",
    nameAr: "الكيسان",
    nameFr: "Kissan",
    emoji: "🏆",
    primaryColor: "#dc2626",
    glowHex: "#f87171",
    darkHex: "#7f1d1d",
    bgTint: "rgba(239, 68, 68, 0.24)",
  },
  gourz: {
    id: "gourz",
    nameAr: "الزرواطة",
    nameFr: "Gourz",
    emoji: "🪵",
    primaryColor: "#16a34a",
    glowHex: "#4ade80",
    darkHex: "#14532d",
    bgTint: "rgba(34, 197, 94, 0.24)",
  },
};

export const RANK_LABEL_AR: Record<CartaRank, string> = {
  1: "آس (سكت)",
  2: "جوج (هز 2)",
  3: "ثلاثة",
  4: "ربعة",
  5: "خمسة",
  6: "ستة",
  7: "سبعة (بدل)",
  10: "صوطا",
  11: "كابال",
  12: "الراي",
};

export const SEAT_COLORS = ["#10b981", "#f59e0b", "#38bdf8", "#f43f5e"] as const;

export type Hez2BotDifficulty = "SMART" | "GRANDMASTER";

export type Hez2GameStyle = "CLASSIC" | "NAR_CHAOS";

export interface Hez2Settings {
  targetPlayers: 2 | 3 | 4;
  targetWins: 1 | 3;
  botFill: boolean;
  botDifficulty: Hez2BotDifficulty;
  gameStyle: Hez2GameStyle;
  seed?: number;
}

export type Hez2Phase = "PLAYING" | "FINISHED";

export type Hez2Action =
  | { type: "PLAY_CARD"; cardId: string; chosenSuit?: CartaSuit }
  | { type: "DRAW_CARD" }
  | { type: "BOT_STEP" }
  | { type: "REMATCH" };

export type Hez2HintReason =
  | "CHAIN_TWO"
  | "WILD_SEVEN"
  | "MATCH_SUIT"
  | "MATCH_RANK"
  | "BLOCKED";

export interface Hez2CardHint {
  playable: boolean;
  reason: Hez2HintReason;
  requiresSuitPick: boolean;
  powerTagAr: string | null;
  isSpecial: boolean;
}

export type Hez2CalloutKind =
  | "HEZ_TWO"
  | "HEZ_CHAIN"
  | "HEZ_FORCED_DRAW"
  | "SKIP_ONE"
  | "SUIT_CHANGE"
  | "REVERSE_TEN"
  | "DOUBLE_TWELVE"
  | "RESHUFFLE"
  | "LAST_CARD"
  | "ROUND_WIN";

export interface Hez2CalloutBanner {
  seq: number;
  kind: Hez2CalloutKind;
  titleAr: string;
  subtitleAr: string;
  accentHex: string;
  playerId?: string;
  stackCount?: number;
  suit?: CartaSuit;
}

export interface Hez2LastPlay {
  seq: number;
  kind: "PLAY" | "DRAW";
  playerId: string;
  playerName: string;
  seatIndex: number;
  card?: CartaCard;
  chosenSuit?: CartaSuit;
  drawnCount?: number;
  pendingDrawAfter: number;
  skippedPlayerId?: string;
  skippedPlayerName?: string;
  reversedDirection?: boolean;
  extraTurnGranted?: boolean;
  triggeredReshuffle?: boolean;
}

export interface Hez2PlayerState {
  id: string;
  name: string;
  isBot: boolean;
  seatIndex: number;
  colorHex: string;
  hand: CartaCard[];
  wins: number;
  cardsPlayed: number;
  twosDropped: number;
  skipsLanded: number;
  sevensPlayed: number;
  cardsDrawn: number;
}

export interface Hez2PublicPlayer {
  id: string;
  name: string;
  isBot: boolean;
  seatIndex: number;
  colorHex: string;
  handCount: number;
  wins: number;
  cardsPlayed: number;
  twosDropped: number;
  skipsLanded: number;
  sevensPlayed: number;
  cardsDrawn: number;
}

export interface Hez2EventEntry {
  seq: number;
  textAr: string;
}

export interface Hez2GameState {
  settings: Hez2Settings;
  rngState: number;
  phase: Hez2Phase;
  roundNumber: number;
  turnNumber: number;
  turnOrder: string[];
  turnDirection: 1 | -1;
  starterIndex: number;
  activePlayerIndex: number;
  players: Record<string, Hez2PlayerState>;
  deck: CartaCard[];
  discardPile: CartaCard[];
  activeSuit: CartaSuit;
  pendingDraw: number;
  lastPlay: Hez2LastPlay | null;
  lastCallout: Hez2CalloutBanner | null;
  winnerPlayerId: string | null;
  lastEvent: {
    seq: number;
    kind: string;
    textAr: string;
    actorId?: string;
  };
  eventLog: Hez2EventEntry[];
}

export interface Hez2PublicViewData {
  settings: Hez2Settings;
  phase: Hez2Phase;
  roundNumber: number;
  turnNumber: number;
  turnOrder: string[];
  turnDirection: 1 | -1;
  activePlayerIndex: number;
  activePlayerId: string;
  players: Record<string, Hez2PublicPlayer>;
  deckCount: number;
  discardCount: number;
  topCard: CartaCard;
  discardPreview: CartaCard[];
  activeSuit: CartaSuit;
  pendingDraw: number;
  lastPlay: Hez2LastPlay | null;
  lastCallout: Hez2CalloutBanner | null;
  winnerPlayerId: string | null;
  lastEvent: {
    seq: number;
    kind: string;
    textAr: string;
    actorId?: string;
  };
  eventLog: Hez2EventEntry[];
}

export interface Hez2PrivateViewData {
  myPlayerId: string;
  mySeatIndex: number;
  isMyTurn: boolean;
  hand: CartaCard[];
  cardHints: Record<string, Hez2CardHint>;
  hasPlayableCard: boolean;
  drawCount: number;
  suitCounts: Record<CartaSuit, number>;
}
