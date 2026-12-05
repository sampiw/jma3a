export type RamiSuit = "spades" | "hearts" | "diamonds" | "clubs";

export type RamiRank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export interface RamiCard {
  id: string;
  deckIndex: 0 | 1;
  suit: RamiSuit | "joker";
  rank: RamiRank | 0;
  isJoker: boolean;
}

export type RamiMeldType = "RUN" | "SET";

export interface RamiMeldSlot {
  card: RamiCard;
  effectiveSuit: RamiSuit;
  effectiveRank: RamiRank;
  pointValue: number;
}

export interface RamiTableMeld {
  id: string;
  ownerId: string;
  type: RamiMeldType;
  slots: RamiMeldSlot[];
  points: number;
  createdTurn: number;
  isAceHigh?: boolean;
}

export interface ValidatedMeld {
  type: RamiMeldType;
  slots: RamiMeldSlot[];
  points: number;
  isAceHigh?: boolean;
}

export interface LayoffOption {
  cardId: string;
  meldId: string;
  position: "START" | "END" | "AUTO";
  isJokerSwap: boolean;
  descriptionAr: string;
}

export interface SmartHandAnalysis {
  melds: ValidatedMeld[];
  totalPoints: number;
  cardIdsUsed: string[];
  leftoverCount: number;
}

export type RamiBotDifficulty = "SMART" | "GRANDMASTER";

export interface RamiSettings {
  openingThreshold: 71 | 51;
  escalatingThreshold: boolean;
  targetPlayers: 2 | 3 | 4;
  targetRounds: 1 | 3;
  botFill: boolean;
  botDifficulty: RamiBotDifficulty;
}

export type RamiPhase = "PLAYING" | "ROUND_END" | "FINISHED";

export type RamiTurnStep = "DRAW" | "PLAY";

export type RamiEmote = "🤨" | "😈" | "🫖" | "🔥";

export interface RamiPlayerState {
  id: string;
  name: string;
  isBot: boolean;
  seatIndex: number;
  colorHex: string;
  hand: RamiCard[];
  hasOpened: boolean;
  openedThisTurn: boolean;
  openingScore: number;
  totalPenalty: number;
  roundsWon: number;
  meldsLaidCount: number;
  layoffsCount: number;
  ramiSecCount: number;
}

export interface RamiPublicPlayer {
  id: string;
  name: string;
  isBot: boolean;
  seatIndex: number;
  colorHex: string;
  handCount: number;
  hasOpened: boolean;
  openingScore: number;
  totalPenalty: number;
  roundsWon: number;
  meldsLaidCount: number;
  layoffsCount: number;
  ramiSecCount: number;
}

export type RamiMoveKind =
  | "DRAW_STOCK"
  | "DRAW_DISCARD"
  | "OPEN_MELDS"
  | "LAY_MELD"
  | "LAY_OFF"
  | "JOKER_SWAP"
  | "DISCARD"
  | "RAMI"
  | "RAMI_SEC"
  | "RESHUFFLE";

export interface RamiLastMove {
  seq: number;
  actorId: string;
  kind: RamiMoveKind;
  cards: RamiCard[];
  meldId?: string;
  points?: number;
  textAr: string;
}

export type RamiCalloutKind =
  | "TAHBITA"
  | "LAY_MELD"
  | "TALAJ"
  | "JOKER_SWAP"
  | "RAMI"
  | "RAMI_SEC"
  | "RESHUFFLE";

export interface RamiCalloutBanner {
  seq: number;
  kind: RamiCalloutKind;
  titleAr: string;
  subtitleAr: string;
  actorId: string;
  points?: number;
}

export interface RamiEmoteEvent {
  seq: number;
  actorId: string;
  actorName: string;
  emote: RamiEmote;
}

export interface RamiRoundPlayerBreakdown {
  playerId: string;
  name: string;
  roundPenalty: number;
  totalPenalty: number;
  hasOpened: boolean;
  remainingCards: RamiCard[];
  isWinner: boolean;
}

export interface RamiRoundSummary {
  roundNumber: number;
  winnerId: string;
  winnerName: string;
  isRamiSec: boolean;
  isStalemate: boolean;
  breakdown: RamiRoundPlayerBreakdown[];
}

export interface RamiGameState {
  settings: RamiSettings;
  phase: RamiPhase;
  roundNumber: number;
  turnNumber: number;
  turnOrder: string[];
  dealerIndex: number;
  activePlayerIndex: number;
  turnStep: RamiTurnStep;
  currentThreshold: number;
  highestOpeningScore: number;
  players: Record<string, RamiPlayerState>;
  stock: RamiCard[];
  discardPile: RamiCard[];
  tableMelds: RamiTableMeld[];
  nextMeldSeq: number;
  rngState: number;
  lastMove: RamiLastMove | null;
  lastCallout: RamiCalloutBanner | null;
  lastEmote: RamiEmoteEvent | null;
  lastRoundSummary: RamiRoundSummary | null;
  roundHistory: RamiRoundSummary[];
  winnerId: string | null;
  lastEvent: {
    seq: number;
    kind: string;
    textAr: string;
    actorId?: string;
  };
  eventLog: Array<{ seq: number; textAr: string }>;
}

export interface RamiPublicViewData {
  settings: RamiSettings;
  phase: RamiPhase;
  roundNumber: number;
  turnNumber: number;
  turnOrder: string[];
  dealerIndex: number;
  activePlayerIndex: number;
  activePlayerId: string;
  turnStep: RamiTurnStep;
  currentThreshold: number;
  highestOpeningScore: number;
  players: Record<string, RamiPublicPlayer>;
  stockCount: number;
  discardCount: number;
  topDiscard: RamiCard | null;
  tableMelds: RamiTableMeld[];
  lastMove: RamiLastMove | null;
  lastCallout: RamiCalloutBanner | null;
  lastEmote: RamiEmoteEvent | null;
  lastRoundSummary: RamiRoundSummary | null;
  winnerId: string | null;
  lastEvent: {
    seq: number;
    kind: string;
    textAr: string;
    actorId?: string;
  };
  eventLog: Array<{ seq: number; textAr: string }>;
}

export interface RamiPrivateViewData {
  myPlayerId: string;
  mySeatIndex: number;
  isMyTurn: boolean;
  turnStep: RamiTurnStep;
  hasOpened: boolean;
  hand: RamiCard[];
  canDrawDiscard: boolean;
  drawDiscardReasonAr?: string;
  bestMelds: SmartHandAnalysis;
  layoffHints: Record<string, LayoffOption[]>;
  canAutoOpen: boolean;
  canAutoMeld: boolean;
}

export type RamiAction =
  | { type: "DRAW_STOCK" }
  | { type: "DRAW_DISCARD" }
  | { type: "OPEN_MELDS"; melds: string[][] }
  | { type: "LAY_MELD"; cardIds: string[] }
  | {
      type: "LAY_OFF";
      cardId: string;
      meldId: string;
      position?: "START" | "END" | "AUTO";
    }
  | { type: "DISCARD_CARD"; cardId: string }
  | { type: "NEXT_ROUND" }
  | { type: "SEND_EMOTE"; emote: RamiEmote }
  | { type: "BOT_STEP" }
  | { type: "REMATCH" };

export const RAMI_SUITS: RamiSuit[] = ["spades", "hearts", "diamonds", "clubs"];

export const RAMI_SUIT_META: Record<
  RamiSuit | "joker",
  { symbol: string; nameAr: string; color: string; isRed: boolean }
> = {
  spades: { symbol: "♠", nameAr: "بيك", color: "#0f172a", isRed: false },
  hearts: { symbol: "♥", nameAr: "كور", color: "#dc2626", isRed: true },
  diamonds: { symbol: "♦", nameAr: "كارو", color: "#dc2626", isRed: true },
  clubs: { symbol: "♣", nameAr: "تريفل", color: "#0f172a", isRed: false },
  joker: { symbol: "★", nameAr: "جوكر", color: "#9333ea", isRed: false },
};

export const RAMI_RANK_LABEL: Record<RamiRank | 0, string> = {
  0: "JK",
  1: "A",
  2: "2",
  3: "3",
  4: "4",
  5: "5",
  6: "6",
  7: "7",
  8: "8",
  9: "9",
  10: "10",
  11: "J",
  12: "Q",
  13: "K",
};

export const RAMI_SEAT_COLORS = ["#f59e0b", "#ef4444", "#10b981", "#3b82f6"];

export const RAMI_EMOTES: RamiEmote[] = ["🤨", "😈", "🫖", "🔥"];
