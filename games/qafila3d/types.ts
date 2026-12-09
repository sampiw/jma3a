export type QafilaResource = "clay" | "wood" | "wool" | "wheat" | "ore";

export const RESOURCES: readonly QafilaResource[] = [
  "clay",
  "wood",
  "wool",
  "wheat",
  "ore",
] as const;

export interface QafilaResourceMeta {
  id: QafilaResource;
  emoji: string;
  labelAr: string;
  color: string;
  accentColor: string;
}

export const RESOURCE_META: Record<QafilaResource, QafilaResourceMeta> = {
  clay: {
    id: "clay",
    emoji: "🧱",
    labelAr: "طين",
    color: "#c25934",
    accentColor: "#e67e55",
  },
  wood: {
    id: "wood",
    emoji: "🪵",
    labelAr: "خشب",
    color: "#2d6a4f",
    accentColor: "#52b788",
  },
  wool: {
    id: "wool",
    emoji: "🐑",
    labelAr: "صوف",
    color: "#65a30d",
    accentColor: "#a3e635",
  },
  wheat: {
    id: "wheat",
    emoji: "🌾",
    labelAr: "قمح",
    color: "#d97706",
    accentColor: "#facc15",
  },
  ore: {
    id: "ore",
    emoji: "🪨",
    labelAr: "حجر",
    color: "#64748b",
    accentColor: "#94a3b8",
  },
};

export type QafilaTerrain = QafilaResource | "desert";

export const TERRAIN_META: Record<
  QafilaTerrain,
  { emoji: string; labelAr: string; color: string; accentColor: string }
> = {
  ...RESOURCE_META,
  desert: {
    emoji: "🏜️",
    labelAr: "صحراء",
    color: "#d4a373",
    accentColor: "#e9c46a",
  },
};

export type QafilaDevCardType =
  | "KNIGHT"
  | "ROAD_BUILDING"
  | "YEAR_OF_PLENTY"
  | "MONOPOLY"
  | "VICTORY_POINT";

export interface QafilaDevCardMeta {
  type: QafilaDevCardType;
  emoji: string;
  labelAr: string;
  descAr: string;
}

export const DEV_CARD_META: Record<QafilaDevCardType, QafilaDevCardMeta> = {
  KNIGHT: {
    type: "KNIGHT",
    emoji: "⚔️",
    labelAr: "فارس القافلة",
    descAr: "حرّك قاطع الطريق واسرق مورداً؛ 3 فرسان تمنحك أعظم جيش (+2 ن).",
  },
  ROAD_BUILDING: {
    type: "ROAD_BUILDING",
    emoji: "🛤️",
    labelAr: "شق الطريق",
    descAr: "ابنِ طريقين مجاناً على الفور لتوسيع إمبراطوريتك.",
  },
  YEAR_OF_PLENTY: {
    type: "YEAR_OF_PLENTY",
    emoji: "🌟",
    labelAr: "سنة الخير",
    descAr: "اختر أي موردين مجاناً مباشرة من خزينة القافلة.",
  },
  MONOPOLY: {
    type: "MONOPOLY",
    emoji: "👑",
    labelAr: "احتكار السوق",
    descAr: "اختر مورداً واستولِ على كل ما يملكه المنافسون منه.",
  },
  VICTORY_POINT: {
    type: "VICTORY_POINT",
    emoji: "🏆",
    labelAr: "وسام السلطان",
    descAr: "نقطة نصر سرية فورية (+1 ن) تُحتسب نحو الفوز.",
  },
};

export type QafilaBuildKey = "ROAD" | "VILLAGE" | "KASBAH" | "DEV_CARD";

export const BUILD_COSTS: Record<
  QafilaBuildKey,
  Partial<Record<QafilaResource, number>>
> = {
  ROAD: { clay: 1, wood: 1 },
  VILLAGE: { clay: 1, wood: 1, wool: 1, wheat: 1 },
  KASBAH: { wheat: 2, ore: 3 },
  DEV_CARD: { wool: 1, wheat: 1, ore: 1 },
};

export const INITIAL_PIECE_COUNTS = {
  ROADS: 15,
  VILLAGES: 5,
  KASBAHS: 4,
} as const;

export interface QafilaPlayerPalette {
  index: number;
  hex: string;
  nameAr: string;
  nameEn: string;
}

export const PLAYER_PALETTES: readonly QafilaPlayerPalette[] = [
  { index: 0, hex: "#ef4444", nameAr: "قرمزي مراكش", nameEn: "Marrakech Red" },
  { index: 1, hex: "#2563eb", nameAr: "أزرق ماجوريل", nameEn: "Majorelle Blue" },
  { index: 2, hex: "#a855f7", nameAr: "بنفسجي سلطاني", nameEn: "Sultan Purple" },
  { index: 3, hex: "#f8fafc", nameAr: "لؤلؤي أطلسي", nameEn: "Atlas Pearl" },
] as const;

export interface QafilaHex {
  id: number;
  q: number;
  r: number;
  x: number;
  z: number;
  terrain: QafilaTerrain;
  numberToken: number | null;
  vertexIds: number[];
  edgeIds: number[];
}

export interface QafilaBuilding {
  ownerId: string;
  kind: "VILLAGE" | "KASBAH";
}

export interface QafilaVertex {
  id: number;
  x: number;
  z: number;
  hexIds: number[];
  adjacentVertexIds: number[];
  edgeIds: number[];
  portId: number | null;
  building: QafilaBuilding | null;
}

export interface QafilaEdge {
  id: number;
  v1: number;
  v2: number;
  x: number;
  z: number;
  angle: number;
  hexIds: number[];
  ownerId: string | null;
}

export interface QafilaPort {
  id: number;
  kind: "ANY_3_1" | QafilaResource;
  ratio: 2 | 3;
  edgeId: number;
  vertexIds: [number, number];
  x: number;
  z: number;
  outX: number;
  outZ: number;
}

export interface QafilaDevCardInstance {
  id: string;
  type: QafilaDevCardType;
  boughtTurn: number;
}

export interface QafilaPlayerState {
  id: string;
  name: string;
  isBot: boolean;
  colorIndex: number;
  colorHex: string;
  resources: Record<QafilaResource, number>;
  devCards: QafilaDevCardInstance[];
  playedKnights: number;
  roadsRemaining: number;
  villagesRemaining: number;
  kasbahsRemaining: number;
  longestRoadLength: number;
}

export interface QafilaTradeOffer {
  id: string;
  fromPlayerId: string;
  toPlayerId: string | null;
  give: Partial<Record<QafilaResource, number>>;
  want: Partial<Record<QafilaResource, number>>;
  declinedBy: string[];
  createdAt: number;
}

export type QafilaPhase =
  | "SETUP_VILLAGE"
  | "SETUP_ROAD"
  | "ROLL"
  | "DISCARD"
  | "MOVE_BANDIT"
  | "STEAL"
  | "MAIN"
  | "ROAD_BUILDING_FREE"
  | "FINISHED";

export interface QafilaSettings {
  targetVp: 8 | 10 | 12;
  botFill: boolean;
  botDifficulty: "normal" | "smart";
  turnTimerSec: number;
  seed?: number;
}

export interface QafilaHarvestEvent {
  hexId: number;
  vertexId?: number;
  buildingKind?: "VILLAGE" | "KASBAH";
  playerId: string;
  resource: QafilaResource;
  amount: number;
}

export interface QafilaLastEvent {
  seq: number;
  kind: string;
  textAr: string;
  actorId?: string;
  vertexId?: number;
  edgeId?: number;
  hexId?: number;
}

export interface QafilaGameState {
  settings: QafilaSettings;
  rngState: number;
  hexes: QafilaHex[];
  vertices: QafilaVertex[];
  edges: QafilaEdge[];
  ports: QafilaPort[];
  banditHexId: number;
  players: Record<string, QafilaPlayerState>;
  turnOrder: string[];
  activePlayerIndex: number;
  setupStepIndex: number;
  lastSetupVillageVertexId: number | null;
  turnNumber: number;
  phase: QafilaPhase;
  returnPhaseAfterBandit: "ROLL" | "MAIN" | null;
  lastDice: [number, number] | null;
  lastHarvestEvents: QafilaHarvestEvent[];
  pendingDiscardPlayerIds: string[];
  pendingStealTargets: string[];
  freeRoadsRemaining: number;
  devDeck: QafilaDevCardType[];
  playedDevCardThisTurn: boolean;
  activeTradeOffer: QafilaTradeOffer | null;
  longestRoadHolderId: string | null;
  longestRoadLength: number;
  largestArmyHolderId: string | null;
  largestArmyCount: number;
  winnerId: string | null;
  lastEvent: QafilaLastEvent;
  eventLog: Array<{ seq: number; textAr: string }>;
}

export type QafilaAction =
  | { type: "PLACE_SETUP_VILLAGE"; vertexId: number }
  | { type: "PLACE_SETUP_ROAD"; edgeId: number }
  | { type: "ROLL_DICE" }
  | { type: "SUBMIT_DISCARD"; cards: Partial<Record<QafilaResource, number>> }
  | { type: "MOVE_BANDIT"; hexId: number }
  | { type: "STEAL_FROM"; targetPlayerId: string }
  | { type: "BUILD_ROAD"; edgeId: number }
  | { type: "BUILD_VILLAGE"; vertexId: number }
  | { type: "BUILD_KASBAH"; vertexId: number }
  | { type: "BUY_DEV_CARD" }
  | {
      type: "PLAY_DEV_CARD";
      cardId: string;
      resource?: QafilaResource;
      resources?: [QafilaResource, QafilaResource];
    }
  | { type: "BANK_TRADE"; give: QafilaResource; want: QafilaResource }
  | {
      type: "OFFER_TRADE";
      give: Partial<Record<QafilaResource, number>>;
      want: Partial<Record<QafilaResource, number>>;
      toPlayerId?: string | null;
    }
  | { type: "RESPOND_TRADE"; offerId: string; accept: boolean }
  | { type: "CANCEL_TRADE" }
  | { type: "END_TURN" }
  | { type: "BOT_STEP" }
  | { type: "REMATCH" };

export interface QafilaPublicPlayer {
  id: string;
  name: string;
  isBot: boolean;
  colorIndex: number;
  colorHex: string;
  resourceCount: number;
  devCardCount: number;
  publicVp: number;
  playedKnights: number;
  roadsRemaining: number;
  villagesRemaining: number;
  kasbahsRemaining: number;
  longestRoadLength: number;
  hasLongestRoad: boolean;
  hasLargestArmy: boolean;
}

export interface QafilaPublicViewData {
  settings: QafilaSettings;
  hexes: QafilaHex[];
  vertices: QafilaVertex[];
  edges: QafilaEdge[];
  ports: QafilaPort[];
  banditHexId: number;
  players: Record<string, QafilaPublicPlayer>;
  turnOrder: string[];
  activePlayerIndex: number;
  activePlayerId: string;
  setupStepIndex: number;
  turnNumber: number;
  phase: QafilaPhase;
  lastDice: [number, number] | null;
  lastHarvestEvents: QafilaHarvestEvent[];
  pendingDiscardPlayerIds: string[];
  pendingStealTargets: string[];
  freeRoadsRemaining: number;
  devDeckCount: number;
  playedDevCardThisTurn: boolean;
  activeTradeOffer: QafilaTradeOffer | null;
  longestRoadHolderId: string | null;
  longestRoadLength: number;
  largestArmyHolderId: string | null;
  largestArmyCount: number;
  winnerId: string | null;
  lastEvent: QafilaLastEvent;
  eventLog: Array<{ seq: number; textAr: string }>;
}

export interface QafilaPrivateViewData {
  myPlayerId: string;
  resources: Record<QafilaResource, number>;
  totalResources: number;
  devCards: QafilaDevCardInstance[];
  tradeRatios: Record<QafilaResource, number>;
  secretVp: number;
  publicVp: number;
  mustDiscardCount: number;
  legalSetupVillages: number[];
  legalSetupRoads: number[];
  legalRoads: number[];
  legalVillages: number[];
  legalKasbahs: number[];
  legalBanditHexes: number[];
  canAffordRoad: boolean;
  canAffordVillage: boolean;
  canAffordKasbah: boolean;
  canBuyDevCard: boolean;
  playableDevCardIds: string[];
}
