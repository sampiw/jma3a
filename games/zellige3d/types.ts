export type ZelligeColor =
  | "cobalt"
  | "emerald"
  | "saffron"
  | "terracotta"
  | "obsidian";

export const ZELLIGE_COLORS: readonly ZelligeColor[] = [
  "cobalt",
  "emerald",
  "saffron",
  "terracotta",
  "obsidian",
] as const;

export const ZELLIGE_COLOR_META: Record<
  ZelligeColor,
  {
    nameAr: string;
    nameEn: string;
    hex: string;
    accentHex: string;
    darkHex: string;
    emoji: string;
    motif: "star" | "rosette" | "sunburst" | "lantern" | "arch";
  }
> = {
  cobalt: {
    nameAr: "أزرق فاس",
    nameEn: "Fez Cobalt",
    hex: "#1d4ed8",
    accentHex: "#60a5fa",
    darkHex: "#1e3a8a",
    emoji: "🔷",
    motif: "star",
  },
  emerald: {
    nameAr: "زمردي",
    nameEn: "Royal Emerald",
    hex: "#059669",
    accentHex: "#34d399",
    darkHex: "#064e3b",
    emoji: "💚",
    motif: "rosette",
  },
  saffron: {
    nameAr: "زعفراني",
    nameEn: "Saffron Gold",
    hex: "#d97706",
    accentHex: "#fde047",
    darkHex: "#78350f",
    emoji: "🌟",
    motif: "sunburst",
  },
  terracotta: {
    nameAr: "فخار مراكش",
    nameEn: "Marrakech Ruby",
    hex: "#dc2626",
    accentHex: "#fb7185",
    darkHex: "#7f1d1d",
    emoji: "♦️",
    motif: "lantern",
  },
  obsidian: {
    nameAr: "أونيكس أطلس",
    nameEn: "Atlas Onyx",
    hex: "#1e293b",
    accentHex: "#f59e0b",
    darkHex: "#020617",
    emoji: "🖤",
    motif: "arch",
  },
};

/**
 * Classic Azul 5x5 shifted diagonal wall blueprint.
 * Row r, Col c expects color ZELLIGE_COLORS[(c - r + 5) % 5].
 */
export const CLASSIC_WALL_PATTERN: readonly (readonly ZelligeColor[])[] = [
  ["cobalt", "saffron", "terracotta", "obsidian", "emerald"],
  ["emerald", "cobalt", "saffron", "terracotta", "obsidian"],
  ["obsidian", "emerald", "cobalt", "saffron", "terracotta"],
  ["terracotta", "obsidian", "emerald", "cobalt", "saffron"],
  ["saffron", "terracotta", "obsidian", "emerald", "cobalt"],
];

export const FLOOR_PENALTIES: readonly number[] = [-1, -1, -2, -2, -2, -3, -3];

export const PLAYER_PALETTES = [
  { hex: "#f59e0b", name: "الذهبي", accent: "#fde68a" },
  { hex: "#06b6d4", name: "الفيروزي", accent: "#a5f3fc" },
  { hex: "#f43f5e", name: "المرجاني", accent: "#fecdd3" },
  { hex: "#10b981", name: "الزمردي", accent: "#a7f3d0" },
] as const;

export type ZelligeMode = "CLASSIC" | "MASTER";
export type ZelligeBotDifficulty = "SMART" | "GRANDMASTER";
export type ZelligePhase = "DRAFTING" | "WALL_PLACE" | "FINISHED";

export interface ZelligeSettings {
  mode: ZelligeMode;
  botFill: boolean;
  targetPlayers: 2 | 3 | 4;
  botDifficulty: ZelligeBotDifficulty;
}

export interface PatternLineState {
  color: ZelligeColor | null;
  count: number;
  capacity: number; // 1..5
}

export type FloorToken = ZelligeColor | "first_player";

export interface ZelligePlayerState {
  id: string;
  nickname: string;
  avatarSeed: string;
  isBot: boolean;
  seatIndex: number;
  colorHex: string;
  accentHex: string;
  score: number;
  patternLines: PatternLineState[]; // length 5, capacities 1..5
  /** 5x5 grid: null if empty, or ZelligeColor if tiled */
  wall: (ZelligeColor | null)[][];
  floorLine: FloorToken[]; // max 7 slots
  completedRows: number;
  completedCols: number;
  completedColors: number;
  endGameBonus: {
    rows: number;
    cols: number;
    colors: number;
    total: number;
  };
  stats: {
    tilesPlaced: number;
    bestSingleTilePoints: number;
    floorPenaltiesTaken: number;
    firstPlayerTokensTaken: number;
  };
}

export interface ZelligeFactoryState {
  id: number;
  tiles: ZelligeColor[]; // 0 or 4 tiles
}

export interface ZelligeDraftFlight {
  seq: number;
  playerId: string;
  source: "factory" | "center";
  factoryId: number | null;
  color: ZelligeColor;
  takenCount: number;
  placedOnRow: number; // 0..4 or -1 for floor
  placedCount: number;
  overflowCount: number;
  tookFirstPlayer: boolean;
  spilledToCenter: ZelligeColor[];
}

export interface ZelligeTileScoreStep {
  playerId: string;
  row: number;
  col: number;
  color: ZelligeColor;
  points: number;
  horizontalChain: number;
  verticalChain: number;
  scoreAfter: number;
}

export interface ZelligeFloorPenaltyStep {
  playerId: string;
  penalty: number; // negative or 0
  tileCount: number;
  hadFirstPlayer: boolean;
  scoreAfter: number;
}

export interface ZelligeRoundResolution {
  seq: number;
  roundNumber: number;
  placements: ZelligeTileScoreStep[];
  penalties: ZelligeFloorPenaltyStep[];
  triggeredGameEnd: boolean;
}

export interface ZelligeEventLog {
  seq: number;
  kind:
    | "GAME_START"
    | "DRAFT"
    | "WALL_PLACE"
    | "ROUND_SCORE"
    | "NEW_ROUND"
    | "GAME_END";
  actorId?: string;
  textAr: string;
  timestamp: number;
}

export interface PendingWallChoice {
  playerId: string;
  row: number;
  color: ZelligeColor;
  legalCols: number[];
}

export interface ZelligeGameState {
  seed: number;
  rngState: number;
  settings: ZelligeSettings;
  phase: ZelligePhase;
  round: number;
  turnNumber: number;
  turnOrder: string[];
  activePlayerId: string;
  firstPlayerId: string;
  nextRoundFirstPlayerId: string | null;
  players: Record<string, ZelligePlayerState>;
  bag: ZelligeColor[];
  discardBox: ZelligeColor[];
  factories: ZelligeFactoryState[];
  centerPool: ZelligeColor[];
  centerHasFirstPlayerToken: boolean;
  /** Used in MASTER mode when a player has >=2 legal columns for a completed line */
  pendingWallChoices: PendingWallChoice[];
  lastDraft: ZelligeDraftFlight | null;
  lastRoundResolution: ZelligeRoundResolution | null;
  winnerId: string | null;
  eventSeq: number;
  lastEvent: ZelligeEventLog | null;
  recentEvents: ZelligeEventLog[];
}

export type ZelligeAction =
  | {
      type: "DRAFT_TILES";
      source: "factory" | "center";
      factoryId?: number;
      color: ZelligeColor;
      targetRow: number; // 0..4 for pattern line, -1 for floor
    }
  | {
      type: "CHOOSE_WALL_COLUMN";
      row: number;
      col: number;
    }
  | {
      type: "BOT_STEP";
    }
  | {
      type: "REMATCH";
    };

export interface ZelligePublicViewData {
  phase: ZelligePhase;
  round: number;
  turnNumber: number;
  mode: ZelligeMode;
  turnOrder: string[];
  activePlayerId: string;
  firstPlayerId: string;
  nextRoundFirstPlayerId: string | null;
  players: Record<string, ZelligePlayerState>;
  factories: ZelligeFactoryState[];
  centerPool: ZelligeColor[];
  centerHasFirstPlayerToken: boolean;
  bagCount: number;
  discardCount: number;
  pendingWallChoice: PendingWallChoice | null;
  lastDraft: ZelligeDraftFlight | null;
  lastRoundResolution: ZelligeRoundResolution | null;
  winnerId: string | null;
  lastEvent: ZelligeEventLog | null;
  recentEvents: ZelligeEventLog[];
}

export interface ZelligePrivateViewData {
  myPlayerId: string;
  isMyTurn: boolean;
  legalSources: Array<{
    source: "factory" | "center";
    factoryId: number | null;
    colors: ZelligeColor[];
  }>;
  legalRowsByColor: Record<ZelligeColor, number[]>; // includes 0..4 and always -1 (floor)
  pendingWallChoice: PendingWallChoice | null;
}
