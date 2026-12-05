export type CartaSuit = "dheb" | "syouf" | "kissan" | "gourz";

export type CartaRank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 10 | 11 | 12;

export const CARTA_SUITS: readonly CartaSuit[] = [
  "dheb",
  "syouf",
  "kissan",
  "gourz",
] as const;

export const CARTA_RANKS: readonly CartaRank[] = [
  1, 2, 3, 4, 5, 6, 7, 10, 11, 12,
] as const;

export const SUIT_META: Record<
  CartaSuit,
  {
    nameAr: string;
    shortAr: string;
    emoji: string;
    primaryColor: string;
    accentColor: string;
  }
> = {
  dheb: {
    nameAr: "الفلوس",
    shortAr: "ذهب",
    emoji: "🪙",
    primaryColor: "#d97706",
    accentColor: "#fde047",
  },
  syouf: {
    nameAr: "السيوف",
    shortAr: "سيف",
    emoji: "⚔️",
    primaryColor: "#1d4ed8",
    accentColor: "#93c5fd",
  },
  kissan: {
    nameAr: "الكيسان",
    shortAr: "كاس",
    emoji: "🏆",
    primaryColor: "#b91c1c",
    accentColor: "#fca5a5",
  },
  gourz: {
    nameAr: "الزرواطة",
    shortAr: "كرز",
    emoji: "🪵",
    primaryColor: "#15803d",
    accentColor: "#86efac",
  },
};

export const RANK_LABEL_AR: Record<CartaRank, string> = {
  1: "آس",
  2: "جوج",
  3: "تلاتة",
  4: "ربعة",
  5: "خمسة",
  6: "ستة",
  7: "سبعة",
  10: "سوطا",
  11: "كابال",
  12: "ريي",
};

export interface CartaCard {
  id: string;
  suit: CartaSuit;
  rank: CartaRank;
}

export type RondaTeamId = "A" | "B";

export type RondaBotDifficulty = "SMART" | "GRANDMASTER";

export type RondaGameStyle = "CLASSIC" | "ROYAL_STAKES" | "ESTE_KNOCKOUT";

export const RONDA_GAME_STYLE_META: Record<
  RondaGameStyle,
  {
    nameAr: string;
    shortAr: string;
    emoji: string;
    defaultTargetScore: 11 | 21 | 41;
    badgeColor: string;
    descAr: string;
  }
> = {
  CLASSIC: {
    nameAr: "روندا القهوة الأصيلة",
    shortAr: "أصيلة",
    emoji: "🫖",
    defaultTargetScore: 21,
    badgeColor: "#10b981",
    descAr: "قواعد القهوة المغربية: 21 نقطة، روندا +1، ترينكا +5، إيستي +1/+5/+10، ميسا +1.",
  },
  ROYAL_STAKES: {
    nameAr: "روندا السلاطين ×2",
    shortAr: "السلاطين ×2",
    emoji: "👑",
    defaultTargetScore: 41,
    badgeColor: "#f59e0b",
    descAr: "بطولة 41 نقطة بمضاعفة النقط ×2: روندا +2، ترينكا +10، إيستي +2/+10/+20، ميسا +2!",
  },
  ESTE_KNOCKOUT: {
    nameAr: "تحدي الإيستي السريع",
    shortAr: "إيستي KO",
    emoji: "🔥",
    defaultTargetScore: 11,
    badgeColor: "#ef4444",
    descAr: "بليتز 11 نقطة! كل إيستي كيربحك +2 وكيسرق -1 من الخصم، وكل ميسا +2!",
  },
};

export type RondaPhase = "PLAYING" | "FINISHED";

export interface RondaSettings {
  targetPlayers: 2 | 4;
  targetScore: 11 | 21 | 41;
  gameStyle: RondaGameStyle;
  botFill: boolean;
  botDifficulty: RondaBotDifficulty;
  seed?: number;
}

export interface RondaPlayerState {
  id: string;
  name: string;
  isBot: boolean;
  seatIndex: number; // 0..1 in 2P, 0..3 in 4P
  teamId: RondaTeamId;
  colorHex: string;
  hand: CartaCard[];
  cardsCaptured: number;
  rondasCount: number;
  tringasCount: number;
  estesCount: number;
  missasCount: number;
}

export interface RondaPublicPlayer {
  id: string;
  name: string;
  isBot: boolean;
  seatIndex: number;
  teamId: RondaTeamId;
  colorHex: string;
  handCount: number;
  cardsCaptured: number;
  rondasCount: number;
  tringasCount: number;
  estesCount: number;
  missasCount: number;
}

export interface RondaEsteWindow {
  rank: CartaRank;
  /** 1 = normal Este (+1), 2 = Double Este (+5), 3 = Triple Este (+10) */
  nextLevel: 1 | 2 | 3;
  byPlayerId: string;
}

export type RondaAnnouncementKind = "RONDA" | "TRINGA";

export interface RondaAnnouncement {
  playerId: string;
  playerName: string;
  teamId: RondaTeamId;
  kind: RondaAnnouncementKind;
  rank: CartaRank;
  pointsAwarded: number;
  wonComparison: boolean;
}

export type RondaCalloutKind =
  | "RONDA"
  | "TRINGA"
  | "ESTE"
  | "DOUBLE_ESTE"
  | "TRIPLE_ESTE"
  | "MISSA"
  | "CARDS_BONUS";

export interface RondaCalloutBanner {
  seq: number;
  kind: RondaCalloutKind;
  titleAr: string;
  subtitleAr: string;
  points: number;
  teamId: RondaTeamId;
  playerId?: string;
}

export interface RondaLastPlay {
  seq: number;
  playerId: string;
  playerName: string;
  teamId: RondaTeamId;
  seatIndex: number;
  card: CartaCard;
  capturedCards: CartaCard[]; // cards taken from the table (excluding played card)
  isCapture: boolean;
  esteLevel: 0 | 1 | 2 | 3;
  estePoints: number;
  isMissa: boolean;
  missaPoints: number;
}

export interface RondaRoundSummary {
  deckRound: number;
  cardsA: number;
  cardsB: number;
  bonusTeam: RondaTeamId | null;
  bonusPoints: number;
  scoreA: number;
  scoreB: number;
}

export interface RondaEvent {
  seq: number;
  kind: string;
  textAr: string;
  actorId?: string;
}

export interface RondaGameState {
  settings: RondaSettings;
  rngState: number;
  phase: RondaPhase;
  deckRound: number;
  dealNumber: number; // 1..6 (2P) or 1..3 (4P) within current deck round
  turnNumber: number;
  turnOrder: string[];
  dealerIndex: number;
  activePlayerIndex: number;
  players: Record<string, RondaPlayerState>;
  deck: CartaCard[];
  tableCards: CartaCard[];
  capturedCards: Record<RondaTeamId, CartaCard[]>;
  scores: Record<RondaTeamId, number>;
  lastCaptureTeam: RondaTeamId | null;
  lastCapturePlayerId: string | null;
  esteWindow: RondaEsteWindow | null;
  /** Ranks already played/seen in the current 40-card deck (for card-counting AI) */
  seenRankCounts: Record<CartaRank, number>;
  lastPlay: RondaLastPlay | null;
  lastAnnouncements: RondaAnnouncement[];
  lastCallout: RondaCalloutBanner | null;
  lastRoundSummary: RondaRoundSummary | null;
  winnerTeam: RondaTeamId | null;
  lastEvent: RondaEvent;
  eventLog: Array<{ seq: number; textAr: string }>;
}

export interface RondaCardHint {
  cardId: string;
  canCapture: boolean;
  /** Total cards collected (played card + table chain) if canCapture is true */
  captureTotal: number;
  capturedTableCardIds: string[];
  isEste: boolean;
  esteLevel: 0 | 1 | 2 | 3;
  estePoints: number;
  isMissa: boolean;
  badgeText: string | null;
}

export interface RondaPublicViewData {
  settings: RondaSettings;
  gameStyle: RondaGameStyle;
  phase: RondaPhase;
  deckRound: number;
  dealNumber: number;
  turnNumber: number;
  turnOrder: string[];
  dealerIndex: number;
  activePlayerIndex: number;
  activePlayerId: string;
  players: Record<string, RondaPublicPlayer>;
  deckCount: number;
  tableCards: CartaCard[];
  capturedCounts: Record<RondaTeamId, number>;
  scores: Record<RondaTeamId, number>;
  esteWindow: RondaEsteWindow | null;
  lastPlay: RondaLastPlay | null;
  lastAnnouncements: RondaAnnouncement[];
  lastCallout: RondaCalloutBanner | null;
  lastRoundSummary: RondaRoundSummary | null;
  winnerTeam: RondaTeamId | null;
  lastEvent: RondaEvent;
  eventLog: Array<{ seq: number; textAr: string }>;
}

export interface RondaPrivateViewData {
  myPlayerId: string;
  myTeamId: RondaTeamId | null;
  mySeatIndex: number;
  isMyTurn: boolean;
  hand: CartaCard[];
  cardHints: Record<string, RondaCardHint>;
}

export type RondaAction =
  | { type: "PLAY_CARD"; cardId: string }
  | { type: "BOT_STEP" }
  | { type: "REMATCH" };

export const TEAM_PALETTE: Record<
  RondaTeamId,
  { nameAr: string; hex: string; lightHex: string; badgeBg: string }
> = {
  A: {
    nameAr: "الفريق الأخضر",
    hex: "#10b981",
    lightHex: "#6ee7b7",
    badgeBg: "rgba(16, 185, 129, 0.2)",
  },
  B: {
    nameAr: "الفريق الذهبي",
    hex: "#f59e0b",
    lightHex: "#fde68a",
    badgeBg: "rgba(245, 158, 11, 0.2)",
  },
};

export const SEAT_COLORS = ["#10b981", "#f59e0b", "#06b6d4", "#ef4444"] as const;
