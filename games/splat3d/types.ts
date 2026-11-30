export type SplatTeam = "cyan" | "coral";

export type SplatWeaponId = "MARKER" | "SPLATTER" | "LONGSHOT";

export type SplatDamageSource = SplatWeaponId | "PAINT_BOMB";

export type CameraPerspective = "tps" | "fps";

export type SplatStance = "stand" | "crouch" | "air";

export type SplatMode = "TEAM_SPLAT" | "BEACON_BLITZ";

export type SplatMapId =
  | "casablanca_streets"
  | "grand_souk_district"
  | "medina_courtyard";

export const DEFAULT_SPLAT_MAP_ID: SplatMapId = "casablanca_streets";
export const DEFAULT_MAP_ID: SplatMapId = DEFAULT_SPLAT_MAP_ID;

export const SPLAT_MAP_ORDER: SplatMapId[] = [
  "casablanca_streets",
  "grand_souk_district",
  "medina_courtyard",
];

export type SplatMatchPhase = "LOBBY" | "PLAYING" | "GAME_OVER";

export type BeaconOwner = SplatTeam | "neutral" | "contested";

export interface TeamColorSpec {
  id: SplatTeam;
  nameEn: string;
  nameAr: string;
  primaryHex: string;
  secondaryHex: string;
  primaryInt: number;
  secondaryInt: number;
  glowHex: string;
  accentCss: string;
}

export const TEAM_COLORS: Record<SplatTeam, TeamColorSpec> = {
  cyan: {
    id: "cyan",
    nameEn: "Electric Cyan",
    nameAr: "الفريق السماوي",
    primaryHex: "#00f2fe",
    secondaryHex: "#0ea5e9",
    primaryInt: 0x00f2fe,
    secondaryInt: 0x0ea5e9,
    glowHex: "#67e8f9",
    accentCss: "text-cyan-300 border-cyan-400/60 bg-cyan-950/70",
  },
  coral: {
    id: "coral",
    nameEn: "Neon Coral",
    nameAr: "الفريق المرجاني",
    primaryHex: "#ff4b6e",
    secondaryHex: "#f97316",
    primaryInt: 0xff4b6e,
    secondaryInt: 0xf97316,
    glowHex: "#fda4af",
    accentCss: "text-rose-300 border-rose-400/60 bg-rose-950/70",
  },
};

export interface SplatWeaponConfig {
  id: SplatWeaponId;
  nameEn: string;
  nameAr: string;
  mag: number;
  fireIntervalMs: number;
  damage: number;
  headshotMult: number;
  speed: number;
  gravity: number;
  spread: number;
  adsSpread: number;
  pellets: number;
  reloadMs: number;
  range: number;
  recoilPitch: number;
  recoilYaw: number;
  splatRadius: number;
  adsFov: number;
  automatic: boolean;
}

export const WEAPON_ORDER: SplatWeaponId[] = ["MARKER", "SPLATTER", "LONGSHOT"];

export const WEAPONS: Record<SplatWeaponId, SplatWeaponConfig> = {
  MARKER: {
    id: "MARKER",
    nameEn: "Rapid Auto Marker",
    nameAr: "رشاش الصباغة السريع",
    mag: 28,
    fireIntervalMs: 115,
    damage: 22,
    headshotMult: 1.35,
    speed: 62,
    gravity: 6.5,
    spread: 0.018,
    adsSpread: 0.007,
    pellets: 1,
    reloadMs: 1350,
    range: 65,
    recoilPitch: 0.011,
    recoilYaw: 0.004,
    splatRadius: 0.65,
    adsFov: 54,
    automatic: true,
  },
  SPLATTER: {
    id: "SPLATTER",
    nameEn: "Spread Splattergun",
    nameAr: "مدفع الرشاش المزدوج",
    mag: 8,
    fireIntervalMs: 580,
    damage: 15,
    headshotMult: 1.25,
    speed: 50,
    gravity: 8.5,
    spread: 0.072,
    adsSpread: 0.048,
    pellets: 7,
    reloadMs: 1650,
    range: 30,
    recoilPitch: 0.036,
    recoilYaw: 0.012,
    splatRadius: 0.55,
    adsFov: 58,
    automatic: false,
  },
  LONGSHOT: {
    id: "LONGSHOT",
    nameEn: "Precision Sniper Marker",
    nameAr: "قناص الصباغة الدقيق",
    mag: 6,
    fireIntervalMs: 720,
    damage: 68,
    headshotMult: 1.5,
    speed: 105,
    gravity: 2.8,
    spread: 0.008,
    adsSpread: 0.001,
    pellets: 1,
    reloadMs: 1800,
    range: 155,
    recoilPitch: 0.042,
    recoilYaw: 0.006,
    splatRadius: 0.85,
    adsFov: 34,
    automatic: false,
  },
};

export interface PaintBombConfig {
  cooldownMs: number;
  radius: number;
  maxDamage: number;
  minDamage: number;
  throwSpeed: number;
  gravity: number;
  fuseMs: number;
  splatCount: number;
  splatRadius: number;
}

export const PAINT_BOMB_CONFIG: PaintBombConfig = {
  cooldownMs: 9000,
  radius: 5.8,
  maxDamage: 85,
  minDamage: 22,
  throwSpeed: 24,
  gravity: 18,
  fuseMs: 1550,
  splatCount: 10,
  splatRadius: 1.15,
};

export interface SplatUnit {
  id: string;
  name: string;
  team: SplatTeam;
  isBot: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  stance: SplatStance;
  hp: number;
  maxHp: number;
  weapon: SplatWeaponId;
  ammo: number;
  reloadingUntil: number;
  bombReadyAt: number;
  spawnShieldUntil: number;
  alive: boolean;
  respawnAt: number;
  tags: number;
  deaths: number;
  assists: number;
  streak: number;
  bestStreak: number;
  score: number;
  paintScore: number;
  hitTint: number;
  speedBoostUntil?: number;
  lastBounceAt?: number;
  lastFiredAt?: number;
  lastDamagedAt?: number;
  lastAttackerId?: string | null;
}

export interface SplatMoveInput {
  forward: number;
  right: number;
  yaw: number;
  pitch: number;
  jump: boolean;
  sprint: boolean;
  crouch: boolean;
}

export type ArenaSurfaceKind =
  | "floor"
  | "wall"
  | "cover"
  | "inflatable"
  | "platform"
  | "roof"
  | "interior_wall"
  | "ceiling";

export type ArenaBoxStyle =
  | "sandstone"
  | "kasbah"
  | "crate"
  | "balcony"
  | "fountain"
  | "pillar"
  | "trim"
  | "stucco_cream"
  | "stucco_terracotta"
  | "zellige_tile"
  | "hammam_marble"
  | "wood_roof"
  | "carpet_awning"
  | "shop_counter"
  | "sniper_parapet"
  | "metal_crate"
  | "window_sill"
  | "casa_artdeco"
  | "casa_alley_wall"
  | "casa_shop_shutter"
  | "casa_asphalt"
  | "casa_sidewalk"
  | "casa_cafe_tile"
  | "casa_rooftop"
  | "casa_wood_shutter"
  | "casa_balcony_rail";

/**
 * Axis-aligned architectural or cover volume in arena coordinates.
 * (x, z) is the horizontal center; y is the bottom elevation (top is y + h).
 */
export interface ArenaBox {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  surface: ArenaSurfaceKind;
  style: ArenaBoxStyle;
  teamTint?: SplatTeam;
  walkableTop?: boolean;
  buildingId?: string;
  isInterior?: boolean;
  accentHex?: string;
}

/**
 * Smooth walkable ramp connecting yLow to yHigh along `dir` (uphill direction).
 * (x, z) is the horizontal center; footprint spans [x - w/2, x + w/2] x [z - d/2, z + d/2].
 */
export interface ArenaRamp {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  yLow: number;
  yHigh: number;
  dir: "+x" | "-x" | "+z" | "-z";
  style: "sandstone" | "kasbah" | "carpet_stairs" | "wood_plank";
}

/**
 * Moroccan horseshoe archway with walkable opening and solid side pillars + top lintel.
 * orientation "ns" = players pass through along Z; "ew" = players pass through along X.
 */
export interface ArenaArch {
  id: string;
  x: number;
  y: number;
  z: number;
  span: number;
  height: number;
  thickness: number;
  pillarWidth: number;
  openingHeight: number;
  orientation: "ns" | "ew";
  accent?: SplatTeam | "gold";
}

export interface ArenaInflatable {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  shape: "bunker" | "cylinder" | "wedge";
  teamTint?: SplatTeam;
}

export interface ArenaLantern {
  id: string;
  x: number;
  y: number;
  z: number;
  height: number;
  colorHex: string;
  intensity: number;
}

export type ArenaBouncePadStyle = "flying_carpet" | "steam_geyser" | "neon_spring";

export interface ArenaBouncePad {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  launchVy: number;
  launchVx?: number;
  launchVz?: number;
  cooldownMs?: number;
  style: ArenaBouncePadStyle;
  labelAr?: string;
  labelEn?: string;
  colorHex?: string;
  teamTint?: SplatTeam;
}

export type ArenaZoneKind =
  | "plaza"
  | "building"
  | "rooftop"
  | "sniper_nest"
  | "hiding_spot"
  | "alley"
  | "spawn";

export interface ArenaZone {
  id: string;
  nameAr: string;
  nameEn: string;
  icon: string;
  kind: ArenaZoneKind;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  priority: number;
  team?: SplatTeam;
}

export type ArenaPropKind =
  | "giant_tagine"
  | "petit_taxi"
  | "cardboard_decoy"
  | "tea_table"
  | "hanout_shelf"
  | "hammam_basin"
  | "steam_vent"
  | "rolled_carpets"
  | "laundry_line"
  | "satellite_dish"
  | "water_tank"
  | "ac_unit"
  | "neon_sign"
  | "inflatable_camel"
  | "inflatable_chicken"
  | "market_stall"
  | "palm_tree"
  | "street_lamp"
  | "traffic_light"
  | "dumpster"
  | "cafe_awning"
  | "delivery_van"
  | "street_mural"
  | "clock_tower_top"
  | "cyber_booth"
  | "barber_pole";

export interface ArenaProp {
  id: string;
  kind: ArenaPropKind;
  x: number;
  y: number;
  z: number;
  rotY?: number;
  scale?: number;
  endX?: number;
  endY?: number;
  endZ?: number;
  textAr?: string;
  textEn?: string;
  colorHex?: string;
  teamTint?: SplatTeam;
  hasCollider?: boolean;
  colliderW?: number;
  colliderH?: number;
  colliderD?: number;
  walkableTop?: boolean;
}

export interface SolidCollider {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  surface: ArenaSurfaceKind;
  walkableTop: boolean;
}

export type PickupKind = "HEALTH" | "PAINT_REFILL" | "SPEED_BOOST";

export interface PickupNode {
  id: string;
  kind: PickupKind;
  x: number;
  y: number;
  z: number;
  respawnMs: number;
  available: boolean;
  respawnAt: number;
}

export interface BeaconConfig {
  x: number;
  y: number;
  z: number;
  radius: number;
  captureRatePerSec: number;
  scorePerTick: number;
  tickIntervalMs: number;
}

export interface SpawnPoint {
  id: string;
  team: SplatTeam;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export type ArenaWaypointTag =
  | "beacon"
  | "lane"
  | "ramp_bottom"
  | "ramp_top"
  | "balcony"
  | "cover"
  | "spawn"
  | "room"
  | "rooftop"
  | "sniper"
  | "hiding"
  | "bounce_pad";

export interface ArenaWaypoint {
  id: string;
  x: number;
  y: number;
  z: number;
  neighbors: string[];
  tag: ArenaWaypointTag;
}

export interface SplatMapTheme {
  skyTopHex: string;
  skyHorizonHex: string;
  fogColorHex: string;
  fogNear: number;
  fogFar: number;
  floorPrimaryHex: string;
  floorAccentHex: string;
  sunColorHex: string;
  ambientColorHex: string;
}

export interface SplatMapDefinition {
  id: SplatMapId;
  nameAr: string;
  nameEn: string;
  taglineAr: string;
  taglineEn: string;
  badgeAr?: string;
  badgeEn?: string;
  sizeLabel: string;
  featuresAr: string[];
  featuresEn: string[];
  halfX: number;
  halfZ: number;
  perimeterWallHeight: number;
  defaultRoofHeight: number;
  beacon: BeaconConfig;
  boxes: ArenaBox[];
  ramps: ArenaRamp[];
  arches: ArenaArch[];
  inflatables: ArenaInflatable[];
  lanterns: ArenaLantern[];
  bouncePads: ArenaBouncePad[];
  props: ArenaProp[];
  zones: ArenaZone[];
  spawns: SpawnPoint[];
  pickups: PickupNode[];
  waypoints: ArenaWaypoint[];
  colliders: SolidCollider[];
  theme: SplatMapTheme;
}

export interface ArenaRaycastHit {
  hit: true;
  dist: number;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  surface: ArenaSurfaceKind;
}

export interface UnitRaycastHit {
  unit: SplatUnit;
  dist: number;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  isHeadshot: boolean;
}

export interface SplatSettings {
  targetScore: number;
  matchDurationSec: number;
  botCount: number;
  friendlyFire: boolean;
  mode: SplatMode;
  mapId?: SplatMapId;
}

export interface SplatKillFeedItem {
  id: string;
  killerId: string;
  killerName: string;
  killerTeam: SplatTeam;
  victimId: string;
  victimName: string;
  victimTeam: SplatTeam;
  weapon: SplatDamageSource;
  isHeadshot: boolean;
  streak: number;
  at: number;
}

export interface SplatGameState {
  phase: SplatMatchPhase;
  mode: SplatMode;
  mapId: SplatMapId;
  round: number;
  startedAt: number;
  endsAt: number;
  elapsedSec: number;
  teamScores: {
    cyan: number;
    coral: number;
  };
  paintCoverage: {
    cyan: number;
    coral: number;
  };
  beaconOwner: BeaconOwner;
  beaconProgress: number; // -100 (coral) .. +100 (cyan)
  units: Record<string, SplatUnit>;
  pickups: PickupNode[];
  killFeed: SplatKillFeedItem[];
  leaderId: string | null;
  winnerId: string | null;
  winnerTeam: SplatTeam | "draw" | null;
  winnerSummaryAr: string | null;
  settings: SplatSettings;
}

export type SplatAction =
  | {
      type: "SYNC_CHECKPOINT";
      units?: Record<string, SplatUnit>;
      teamScores?: { cyan: number; coral: number };
      paintCoverage?: { cyan: number; coral: number };
      beaconOwner?: BeaconOwner;
      beaconProgress?: number;
      pickups?: PickupNode[];
      killFeed?: SplatKillFeedItem[];
      elapsedSec?: number;
      leaderId?: string | null;
    }
  | {
      type: "RECORD_SCORE";
      playerId?: string;
      team: SplatTeam;
      points: number;
      paintPoints?: number;
      isTag?: boolean;
      victimId?: string;
      weapon?: SplatDamageSource;
      isHeadshot?: boolean;
    }
  | {
      type: "UPDATE_SETTINGS";
      settings: Partial<SplatSettings>;
    }
  | {
      type: "END_MATCH";
      units?: Record<string, SplatUnit>;
      teamScores?: { cyan: number; coral: number };
      paintCoverage?: { cyan: number; coral: number };
      winnerId?: string | null;
      winnerTeam?: SplatTeam | "draw" | null;
      winnerSummaryAr?: string;
    }
  | {
      type: "REMATCH";
      mode?: SplatMode;
      mapId?: SplatMapId;
    };

export type SplatNetPacket =
  | {
      type: "pose";
      id: string;
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      yaw: number;
      pitch: number;
      stance: SplatStance;
      weapon: SplatWeaponId;
      t: number;
    }
  | {
      type: "shot";
      id: string;
      shooterId: string;
      team: SplatTeam;
      weapon: SplatWeaponId;
      ox: number;
      oy: number;
      oz: number;
      dx: number;
      dy: number;
      dz: number;
      at: number;
    }
  | {
      type: "bomb";
      id: string;
      throwerId: string;
      team: SplatTeam;
      ox: number;
      oy: number;
      oz: number;
      vx: number;
      vy: number;
      vz: number;
      fuseMs: number;
      at: number;
    }
  | {
      type: "hit";
      shooterId: string;
      targetId: string;
      weapon: SplatDamageSource;
      damage: number;
      isHeadshot: boolean;
      hx: number;
      hy: number;
      hz: number;
      nx: number;
      ny: number;
      nz: number;
    }
  | {
      type: "splat";
      x: number;
      y: number;
      z: number;
      nx: number;
      ny: number;
      nz: number;
      team: SplatTeam;
      radius: number;
    }
  | {
      type: "kill";
      item: SplatKillFeedItem;
      vx: number;
      vy: number;
      vz: number;
    }
  | {
      type: "world";
      arbiterId: string;
      seq: number;
      phase: SplatMatchPhase;
      mapId?: SplatMapId;
      endsAt: number;
      teamScores: { cyan: number; coral: number };
      paintCoverage: { cyan: number; coral: number };
      beaconOwner: BeaconOwner;
      beaconProgress: number;
      units: SplatUnit[];
      pickups: Array<{ id: string; available: boolean; respawnAt: number }>;
      winnerTeam?: SplatTeam | "draw" | null;
      winnerSummaryAr?: string | null;
    };

export type SplatHudZoneSummary = Pick<
  ArenaZone,
  "id" | "nameAr" | "nameEn" | "icon" | "kind"
>;

export interface SplatHudSnapshot {
  phase: SplatMatchPhase;
  mode: SplatMode;
  mapId: SplatMapId;
  currentZone?: SplatHudZoneSummary | null;
  remainingSec: number;
  targetScore: number;
  teamScores: {
    cyan: number;
    coral: number;
  };
  paintCoverage: {
    cyan: number;
    coral: number;
  };
  beaconOwner: BeaconOwner;
  beaconProgress: number;
  perspective: CameraPerspective;
  localUnit: SplatUnit | null;
  units: SplatUnit[];
  killFeed: SplatKillFeedItem[];
  isReloading: boolean;
  reloadProgress: number;
  bombCooldownFrac: number;
  spawnShieldRemainingMs: number;
  winnerTeam: SplatTeam | "draw" | null;
  winnerSummaryAr: string | null;
}
