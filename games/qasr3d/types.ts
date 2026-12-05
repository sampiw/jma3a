export const BOARD_SIZE = 9;
export const WALL_GRID_SIZE = 8; // 0..7 intersections

export type GoalEdge = "TOP" | "BOTTOM" | "LEFT" | "RIGHT";
export type WallOrientation = "H" | "V";
export type QasrPhase = "PLAYING" | "FINISHED";
export type QasrBotDifficulty = "SMART" | "GRANDMASTER";

export interface GridPos {
  row: number; // 0 (North/Top) .. 8 (South/Bottom)
  col: number; // 0 (West/Left) .. 8 (East/Right)
}

export interface QasrWall {
  id: string; // `${orientation}:${row}:${col}`
  row: number; // 0..7
  col: number; // 0..7
  orientation: WallOrientation;
  ownerId: string;
  placedTurn: number;
}

export interface QasrPlayerPalette {
  index: number;
  hex: string;
  accentHex: string;
  glowHex: string;
  nameAr: string;
}

export const QASR_PLAYER_PALETTES: readonly QasrPlayerPalette[] = [
  {
    index: 0,
    hex: "#f59e0b",
    accentHex: "#fef08a",
    glowHex: "#fbbf24",
    nameAr: "الذهبي",
  },
  {
    index: 1,
    hex: "#ef4444",
    accentHex: "#fecdd3",
    glowHex: "#fb7185",
    nameAr: "الياقوتي",
  },
  {
    index: 2,
    hex: "#06b6d4",
    accentHex: "#a5f3fc",
    glowHex: "#22d3ee",
    nameAr: "الفيروزي",
  },
  {
    index: 3,
    hex: "#10b981",
    accentHex: "#a7f3d0",
    glowHex: "#34d399",
    nameAr: "الزمردي",
  },
] as const;

export const QASR_BOT_NAMES = [
  "سلطان المتاهة",
  "الوزير الحكيم",
  "حارس القصبة",
  "نجمة الأطلس",
] as const;

export interface QasrSettings {
  targetPlayers: 2 | 4;
  botFill: boolean;
  botDifficulty: QasrBotDifficulty;
  seed?: number;
}

export interface QasrPlayerState {
  id: string;
  name: string;
  isBot: boolean;
  colorIndex: number;
  colorHex: string;
  accentHex: string;
  pos: GridPos;
  startPos: GridPos;
  goalEdge: GoalEdge;
  wallsRemaining: number;
  movesMade: number;
  wallsPlaced: number;
}

export type QasrEventKind =
  | "GAME_START"
  | "MOVE_PAWN"
  | "JUMP_PAWN"
  | "PLACE_WALL"
  | "VICTORY"
  | "REMATCH";

export interface QasrGameEvent {
  seq: number;
  kind: QasrEventKind;
  actorId?: string;
  from?: GridPos;
  to?: GridPos;
  isJump?: boolean;
  wall?: QasrWall;
  textAr: string;
}

export interface QasrGameState {
  settings: QasrSettings;
  rngState: number;
  players: Record<string, QasrPlayerState>;
  turnOrder: string[];
  activePlayerIndex: number;
  turnNumber: number;
  phase: QasrPhase;
  walls: QasrWall[];
  winnerId: string | null;
  lastEvent: QasrGameEvent;
  eventLog: Array<{ seq: number; textAr: string }>;
}

export type QasrAction =
  | { type: "MOVE_PAWN"; row: number; col: number }
  | { type: "PLACE_WALL"; row: number; col: number; orientation: WallOrientation }
  | { type: "BOT_STEP" }
  | { type: "REMATCH" };

export interface LegalMoveOption {
  row: number;
  col: number;
  isJump: boolean;
  dr: number;
  dc: number;
}

export interface QasrPublicPlayer {
  id: string;
  name: string;
  isBot: boolean;
  colorIndex: number;
  colorHex: string;
  accentHex: string;
  pos: GridPos;
  goalEdge: GoalEdge;
  wallsRemaining: number;
  distanceToGoal: number;
  movesMade: number;
  wallsPlaced: number;
}

export interface QasrPublicViewData {
  settings: QasrSettings;
  players: Record<string, QasrPublicPlayer>;
  turnOrder: string[];
  activePlayerIndex: number;
  activePlayerId: string;
  turnNumber: number;
  phase: QasrPhase;
  walls: QasrWall[];
  shortestPaths: Record<string, GridPos[]>;
  inDangerZone: boolean;
  dangerPlayerIds: string[];
  winnerId: string | null;
  lastEvent: QasrGameEvent;
  eventLog: Array<{ seq: number; textAr: string }>;
}

export interface QasrPrivateViewData {
  myPlayerId: string;
  legalMoves: LegalMoveOption[];
  canPlaceWall: boolean;
  myGoalEdge: GoalEdge;
}
