export type DominoPip = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface DominoTile {
  id: string;
  /** Canonical lower or equal pip value (0..6) */
  a: DominoPip;
  /** Canonical higher or equal pip value (0..6) */
  b: DominoPip;
}

export type DominoSide = "left" | "right";

export interface PlacedDomino {
  id: string;
  tile: DominoTile;
  /** Pip value facing toward the left end of the chain */
  leftVal: DominoPip;
  /** Pip value facing toward the right end of the chain */
  rightVal: DominoPip;
  isDouble: boolean;
  playedBy: string;
  seq: number;
  side: DominoSide | "center";
}

export type DominoBotDifficulty = "SMART" | "GRANDMASTER";

export interface DominoSettings {
  targetPlayers: 2 | 3 | 4;
  targetScore: 50 | 100;
  botFill: boolean;
  botDifficulty: DominoBotDifficulty;
  seed?: number;
}

export type DominoPhase = "PLAYING" | "FINISHED";

export interface DominoPlayerState {
  id: string;
  name: string;
  isBot: boolean;
  seatIndex: number;
  colorHex: string;
  hand: DominoTile[];
  score: number;
  roundsWon: number;
  dominosCount: number;
  tilesPlayed: number;
  passesCount: number;
}

export interface DominoPublicPlayer {
  id: string;
  name: string;
  isBot: boolean;
  seatIndex: number;
  colorHex: string;
  handCount: number;
  score: number;
  roundsWon: number;
  dominosCount: number;
  tilesPlayed: number;
  passesCount: number;
}

export type DominoCalloutKind =
  | "DOMINO_WIN"
  | "BLOCKED_WIN"
  | "BLOCKED_TIE"
  | "DOUBLE_SLAM"
  | "DRAW_RESCUE"
  | "PASS_LOCK";

export interface DominoCalloutBanner {
  seq: number;
  kind: DominoCalloutKind;
  titleAr: string;
  subtitleAr: string;
  points: number;
  playerId?: string;
  colorHex?: string;
}

export interface DominoLastPlay {
  seq: number;
  playerId: string;
  playerName: string;
  seatIndex: number;
  tile: DominoTile;
  side: DominoSide | "center";
  isDouble: boolean;
  newLeftEnd: DominoPip;
  newRightEnd: DominoPip;
  chainLength: number;
}

export interface DominoRoundSummary {
  roundNumber: number;
  endReason: "DOMINO" | "BLOCKED" | "TIE";
  winnerId: string | null;
  winnerName: string | null;
  pointsAwarded: number;
  remainingPipsByPlayer: Record<string, number>;
  scores: Record<string, number>;
}

export interface DominoTileHint {
  tileId: string;
  playable: boolean;
  canPlayLeft: boolean;
  canPlayRight: boolean;
  isDouble: boolean;
  pipSum: number;
}

export interface DominoEventEntry {
  seq: number;
  textAr: string;
}

export interface DominoGameState {
  settings: DominoSettings;
  rngState: number;
  phase: DominoPhase;
  roundNumber: number;
  turnNumber: number;
  turnOrder: string[];
  activePlayerIndex: number;
  roundStarterIndex: number;
  players: Record<string, DominoPlayerState>;
  /** Ordered left-most (chain[0]) to right-most (chain[chain.length - 1]) */
  chain: PlacedDomino[];
  boneyard: DominoTile[];
  consecutivePasses: number;
  /** Pips each player is known to be missing this round (passed or drew when open) */
  missingPipsByPlayer: Record<string, DominoPip[]>;
  lastPlay: DominoLastPlay | null;
  lastCallout: DominoCalloutBanner | null;
  lastRoundSummary: DominoRoundSummary | null;
  winnerId: string | null;
  lastEvent: {
    seq: number;
    kind: string;
    textAr: string;
    actorId?: string;
  };
  eventLog: DominoEventEntry[];
}

export interface DominoPublicViewData {
  settings: DominoSettings;
  phase: DominoPhase;
  roundNumber: number;
  turnNumber: number;
  turnOrder: string[];
  activePlayerIndex: number;
  activePlayerId: string;
  players: Record<string, DominoPublicPlayer>;
  chain: PlacedDomino[];
  leftEnd: DominoPip | null;
  rightEnd: DominoPip | null;
  boneyardCount: number;
  consecutivePasses: number;
  lastPlay: DominoLastPlay | null;
  lastCallout: DominoCalloutBanner | null;
  lastRoundSummary: DominoRoundSummary | null;
  winnerId: string | null;
  lastEvent: DominoGameState["lastEvent"];
  eventLog: DominoEventEntry[];
}

export interface DominoPrivateViewData {
  myPlayerId: string;
  mySeatIndex: number;
  isMyTurn: boolean;
  hand: DominoTile[];
  tileHints: Record<string, DominoTileHint>;
  canDraw: boolean;
  canPass: boolean;
  hasPlayableTile: boolean;
}

export type DominoAction =
  | { type: "PLAY_TILE"; tileId: string; side?: DominoSide }
  | { type: "DRAW_TILE" }
  | { type: "PASS_TURN" }
  | { type: "BOT_STEP" }
  | { type: "REMATCH" };

export const DOMINO_SEAT_COLORS = [
  "#10b981", // Emerald
  "#f59e0b", // Saffron Gold
  "#38bdf8", // Majorelle Sky
  "#f43f5e", // Marrakech Rose
] as const;

export const PIP_NAME_AR: Record<DominoPip, string> = {
  0: "أبيض (0)",
  1: "واحد (1)",
  2: "جوج (2)",
  3: "ثلاثة (3)",
  4: "ربعة (4)",
  5: "خمسة (5)",
  6: "ستة (6)",
};
