import {
  ArenaArch,
  ArenaBox,
  ArenaInflatable,
  ArenaLantern,
  ArenaRamp,
  ArenaRaycastHit,
  ArenaSurfaceKind,
  ArenaWaypoint,
  BeaconConfig,
  PickupNode,
  SpawnPoint,
  SplatMoveInput,
  SplatTeam,
  SplatUnit,
  UnitRaycastHit,
} from "./types";

// ---------------------------------------------------------------------------
// Moroccan Medina Neon Sunset Courtyard — Constants & Physics Tuning
// ---------------------------------------------------------------------------

export const ARENA_HALF_X = 34; // 68m wide
export const ARENA_HALF_Z = 28; // 56m deep
export const BALCONY_HEIGHT = 2.6;
export const PERIMETER_WALL_HEIGHT = 6.5;

export const PLAYER_RADIUS = 0.42;
export const STAND_HEIGHT = 1.74;
export const CROUCH_HEIGHT = 1.15;
export const STAND_EYE_HEIGHT = 1.56;
export const CROUCH_EYE_HEIGHT = 0.92;
export const HEAD_ZONE_HEIGHT = 0.34;
export const STEP_UP_HEIGHT = 0.35;

export const BASE_MOVE_SPEED = 7.4;
export const SPRINT_MULT = 1.38;
export const CROUCH_MULT = 0.58;
export const SPEED_BOOST_MULT = 1.25;
export const JUMP_VELOCITY = 8.4;
export const GRAVITY = 23.5;

export const BEACON_CONFIG: BeaconConfig = {
  x: 0,
  y: 0,
  z: 0,
  radius: 4.8,
  captureRatePerSec: 28,
  scorePerTick: 2,
  tickIntervalMs: 2500,
};

// ---------------------------------------------------------------------------
// Symmetrical Arena Geometry (Exact mirror across X = 0 and Z = 0)
// ---------------------------------------------------------------------------

export const ARENA_BOXES: ArenaBox[] = [
  // Perimeter Kasbah Walls (height 6.5m)
  {
    id: "wall_north",
    x: 0,
    y: 0,
    z: -(ARENA_HALF_Z + 1),
    w: ARENA_HALF_X * 2 + 4,
    h: PERIMETER_WALL_HEIGHT,
    d: 2,
    surface: "wall",
    style: "kasbah",
  },
  {
    id: "wall_south",
    x: 0,
    y: 0,
    z: ARENA_HALF_Z + 1,
    w: ARENA_HALF_X * 2 + 4,
    h: PERIMETER_WALL_HEIGHT,
    d: 2,
    surface: "wall",
    style: "kasbah",
  },
  {
    id: "wall_west",
    x: -(ARENA_HALF_X + 1),
    y: 0,
    z: 0,
    w: 2,
    h: PERIMETER_WALL_HEIGHT,
    d: ARENA_HALF_Z * 2,
    surface: "wall",
    style: "kasbah",
    teamTint: "cyan",
  },
  {
    id: "wall_east",
    x: ARENA_HALF_X + 1,
    y: 0,
    z: 0,
    w: 2,
    h: PERIMETER_WALL_HEIGHT,
    d: ARENA_HALF_Z * 2,
    surface: "wall",
    style: "kasbah",
    teamTint: "coral",
  },

  // 2 Symmetrical Elevated Kasbah Balcony Platforms (y = 2.6m) on North & South flanks
  {
    id: "balcony_north",
    x: 0,
    y: 0,
    z: -18,
    w: 16,
    h: BALCONY_HEIGHT,
    d: 6.4,
    surface: "platform",
    style: "balcony",
    walkableTop: true,
  },
  {
    id: "balcony_south",
    x: 0,
    y: 0,
    z: 18,
    w: 16,
    h: BALCONY_HEIGHT,
    d: 6.4,
    surface: "platform",
    style: "balcony",
    walkableTop: true,
  },

  // Waist-high balcony parapet battlements (crouch-cover on elevated decks, center peek gap)
  {
    id: "parapet_nw",
    x: -5.2,
    y: BALCONY_HEIGHT,
    z: -15.1,
    w: 4.6,
    h: 1.05,
    d: 0.6,
    surface: "cover",
    style: "sandstone",
  },
  {
    id: "parapet_ne",
    x: 5.2,
    y: BALCONY_HEIGHT,
    z: -15.1,
    w: 4.6,
    h: 1.05,
    d: 0.6,
    surface: "cover",
    style: "sandstone",
  },
  {
    id: "parapet_sw",
    x: -5.2,
    y: BALCONY_HEIGHT,
    z: 15.1,
    w: 4.6,
    h: 1.05,
    d: 0.6,
    surface: "cover",
    style: "sandstone",
  },
  {
    id: "parapet_se",
    x: 5.2,
    y: BALCONY_HEIGHT,
    z: 15.1,
    w: 4.6,
    h: 1.05,
    d: 0.6,
    surface: "cover",
    style: "sandstone",
  },

  // Central Beacon Courtyard — 4 low sandstone cover walls framing the 4.8m beacon
  {
    id: "courtyard_cov_nw",
    x: -6.2,
    y: 0,
    z: -5.8,
    w: 3.6,
    h: 1.12,
    d: 0.9,
    surface: "cover",
    style: "fountain",
    walkableTop: true,
  },
  {
    id: "courtyard_cov_ne",
    x: 6.2,
    y: 0,
    z: -5.8,
    w: 3.6,
    h: 1.12,
    d: 0.9,
    surface: "cover",
    style: "fountain",
    walkableTop: true,
  },
  {
    id: "courtyard_cov_sw",
    x: -6.2,
    y: 0,
    z: 5.8,
    w: 3.6,
    h: 1.12,
    d: 0.9,
    surface: "cover",
    style: "fountain",
    walkableTop: true,
  },
  {
    id: "courtyard_cov_se",
    x: 6.2,
    y: 0,
    z: 5.8,
    w: 3.6,
    h: 1.12,
    d: 0.9,
    surface: "cover",
    style: "fountain",
    walkableTop: true,
  },

  // Team Spawn Anti-Camp Sandstone Walls (3 generous exit lanes around each)
  {
    id: "spawn_wall_west",
    x: -24.5,
    y: 0,
    z: 0,
    w: 1.2,
    h: 2.5,
    d: 6.4,
    surface: "wall",
    style: "sandstone",
    teamTint: "cyan",
  },
  {
    id: "spawn_wall_east",
    x: 24.5,
    y: 0,
    z: 0,
    w: 1.2,
    h: 2.5,
    d: 6.4,
    surface: "wall",
    style: "sandstone",
    teamTint: "coral",
  },

  // Waist-high Medina wooden crates (1.12m: full crouch cover, stand to peek/shoot over!)
  {
    id: "crate_nw",
    x: -20.5,
    y: 0,
    z: -6.2,
    w: 2.0,
    h: 1.12,
    d: 2.0,
    surface: "cover",
    style: "crate",
    walkableTop: true,
  },
  {
    id: "crate_sw",
    x: -20.5,
    y: 0,
    z: 6.2,
    w: 2.0,
    h: 1.12,
    d: 2.0,
    surface: "cover",
    style: "crate",
    walkableTop: true,
  },
  {
    id: "crate_ne",
    x: 20.5,
    y: 0,
    z: -6.2,
    w: 2.0,
    h: 1.12,
    d: 2.0,
    surface: "cover",
    style: "crate",
    walkableTop: true,
  },
  {
    id: "crate_se",
    x: 20.5,
    y: 0,
    z: 6.2,
    w: 2.0,
    h: 1.12,
    d: 2.0,
    surface: "cover",
    style: "crate",
    walkableTop: true,
  },

  // 4 Corner Kasbah Architectural Towers
  {
    id: "tower_nw",
    x: -28.0,
    y: 0,
    z: -22.0,
    w: 3.6,
    h: 4.4,
    d: 3.6,
    surface: "wall",
    style: "kasbah",
    teamTint: "cyan",
  },
  {
    id: "tower_sw",
    x: -28.0,
    y: 0,
    z: 22.0,
    w: 3.6,
    h: 4.4,
    d: 3.6,
    surface: "wall",
    style: "kasbah",
    teamTint: "cyan",
  },
  {
    id: "tower_ne",
    x: 28.0,
    y: 0,
    z: -22.0,
    w: 3.6,
    h: 4.4,
    d: 3.6,
    surface: "wall",
    style: "kasbah",
    teamTint: "coral",
  },
  {
    id: "tower_se",
    x: 28.0,
    y: 0,
    z: 22.0,
    w: 3.6,
    h: 4.4,
    d: 3.6,
    surface: "wall",
    style: "kasbah",
    teamTint: "coral",
  },
];

// 4 Smooth Walkable Ramps (2 per balcony, connecting flanks effortlessly to y = 2.6m)
export const ARENA_RAMPS: ArenaRamp[] = [
  {
    id: "ramp_nw",
    x: -11.75,
    z: -18,
    w: 7.5,
    d: 4.4,
    yLow: 0,
    yHigh: BALCONY_HEIGHT,
    dir: "+x",
    style: "sandstone",
  },
  {
    id: "ramp_ne",
    x: 11.75,
    z: -18,
    w: 7.5,
    d: 4.4,
    yLow: 0,
    yHigh: BALCONY_HEIGHT,
    dir: "-x",
    style: "sandstone",
  },
  {
    id: "ramp_sw",
    x: -11.75,
    z: 18,
    w: 7.5,
    d: 4.4,
    yLow: 0,
    yHigh: BALCONY_HEIGHT,
    dir: "+x",
    style: "sandstone",
  },
  {
    id: "ramp_se",
    x: 11.75,
    z: 18,
    w: 7.5,
    d: 4.4,
    yLow: 0,
    yHigh: BALCONY_HEIGHT,
    dir: "-x",
    style: "sandstone",
  },
];

// 4 Moroccan Sandstone Horseshoe Archways (walkable openings + solid pillars)
export const ARENA_ARCHES: ArenaArch[] = [
  {
    id: "arch_west",
    x: -16.5,
    y: 0,
    z: 0,
    span: 7.6,
    height: 5.4,
    thickness: 1.4,
    pillarWidth: 1.3,
    openingHeight: 4.0,
    orientation: "ew",
    accent: "cyan",
  },
  {
    id: "arch_east",
    x: 16.5,
    y: 0,
    z: 0,
    span: 7.6,
    height: 5.4,
    thickness: 1.4,
    pillarWidth: 1.3,
    openingHeight: 4.0,
    orientation: "ew",
    accent: "coral",
  },
  {
    id: "arch_north",
    x: 0,
    y: 0,
    z: -10.5,
    span: 7.0,
    height: 5.0,
    thickness: 1.3,
    pillarWidth: 1.2,
    openingHeight: 3.7,
    orientation: "ns",
    accent: "gold",
  },
  {
    id: "arch_south",
    x: 0,
    y: 0,
    z: 10.5,
    span: 7.0,
    height: 5.0,
    thickness: 1.3,
    pillarWidth: 1.2,
    openingHeight: 3.7,
    orientation: "ns",
    accent: "gold",
  },
];

// Waist-high Speedball Inflatables (height 1.12m)
export const ARENA_INFLATABLES: ArenaInflatable[] = [
  {
    id: "inf_mid_w",
    x: -11.0,
    y: 0,
    z: 0,
    w: 1.6,
    h: 1.12,
    d: 3.4,
    shape: "bunker",
    teamTint: "cyan",
  },
  {
    id: "inf_mid_e",
    x: 11.0,
    y: 0,
    z: 0,
    w: 1.6,
    h: 1.12,
    d: 3.4,
    shape: "bunker",
    teamTint: "coral",
  },
  {
    id: "inf_nw",
    x: -14.0,
    y: 0,
    z: -9.5,
    w: 2.2,
    h: 1.12,
    d: 2.2,
    shape: "cylinder",
    teamTint: "cyan",
  },
  {
    id: "inf_sw",
    x: -14.0,
    y: 0,
    z: 9.5,
    w: 2.2,
    h: 1.12,
    d: 2.2,
    shape: "cylinder",
    teamTint: "cyan",
  },
  {
    id: "inf_ne",
    x: 14.0,
    y: 0,
    z: -9.5,
    w: 2.2,
    h: 1.12,
    d: 2.2,
    shape: "cylinder",
    teamTint: "coral",
  },
  {
    id: "inf_se",
    x: 14.0,
    y: 0,
    z: 9.5,
    w: 2.2,
    h: 1.12,
    d: 2.2,
    shape: "cylinder",
    teamTint: "coral",
  },
  {
    id: "inf_outer_nw",
    x: -22.5,
    y: 0,
    z: -13.0,
    w: 2.8,
    h: 1.12,
    d: 1.6,
    shape: "wedge",
    teamTint: "cyan",
  },
  {
    id: "inf_outer_sw",
    x: -22.5,
    y: 0,
    z: 13.0,
    w: 2.8,
    h: 1.12,
    d: 1.6,
    shape: "wedge",
    teamTint: "cyan",
  },
  {
    id: "inf_outer_ne",
    x: 22.5,
    y: 0,
    z: -13.0,
    w: 2.8,
    h: 1.12,
    d: 1.6,
    shape: "wedge",
    teamTint: "coral",
  },
  {
    id: "inf_outer_se",
    x: 22.5,
    y: 0,
    z: 13.0,
    w: 2.8,
    h: 1.12,
    d: 1.6,
    shape: "wedge",
    teamTint: "coral",
  },
];

// Moroccan Neon & Sunset Amber Lantern Posts
export const ARENA_LANTERNS: ArenaLantern[] = [
  { id: "lan_c_nw", x: -8.6, y: 0, z: -6.2, height: 3.4, colorHex: "#ffb347", intensity: 1.4 },
  { id: "lan_c_ne", x: 8.6, y: 0, z: -6.2, height: 3.4, colorHex: "#ffb347", intensity: 1.4 },
  { id: "lan_c_sw", x: -8.6, y: 0, z: 6.2, height: 3.4, colorHex: "#ffb347", intensity: 1.4 },
  { id: "lan_c_se", x: 8.6, y: 0, z: 6.2, height: 3.4, colorHex: "#ffb347", intensity: 1.4 },
  { id: "lan_b_nw", x: -7.4, y: BALCONY_HEIGHT, z: -20.6, height: 2.8, colorHex: "#00f2fe", intensity: 1.2 },
  { id: "lan_b_ne", x: 7.4, y: BALCONY_HEIGHT, z: -20.6, height: 2.8, colorHex: "#ff4b6e", intensity: 1.2 },
  { id: "lan_b_sw", x: -7.4, y: BALCONY_HEIGHT, z: 20.6, height: 2.8, colorHex: "#00f2fe", intensity: 1.2 },
  { id: "lan_b_se", x: 7.4, y: BALCONY_HEIGHT, z: 20.6, height: 2.8, colorHex: "#ff4b6e", intensity: 1.2 },
  { id: "lan_w_n", x: -29.0, y: 0, z: -12.0, height: 3.8, colorHex: "#00f2fe", intensity: 1.3 },
  { id: "lan_w_s", x: -29.0, y: 0, z: 12.0, height: 3.8, colorHex: "#00f2fe", intensity: 1.3 },
  { id: "lan_e_n", x: 29.0, y: 0, z: -12.0, height: 3.8, colorHex: "#ff4b6e", intensity: 1.3 },
  { id: "lan_e_s", x: 29.0, y: 0, z: 12.0, height: 3.8, colorHex: "#ff4b6e", intensity: 1.3 },
];

export const ARENA_SPAWNS: SpawnPoint[] = [
  // Cyan Team (West side, facing East: yaw = -PI/2)
  { id: "sp_cyan_1", team: "cyan", x: -29.5, y: 0, z: -10.0, yaw: -Math.PI / 2 },
  { id: "sp_cyan_2", team: "cyan", x: -28.0, y: 0, z: -3.2, yaw: -Math.PI / 2 },
  { id: "sp_cyan_3", team: "cyan", x: -28.0, y: 0, z: 3.2, yaw: -Math.PI / 2 },
  { id: "sp_cyan_4", team: "cyan", x: -29.5, y: 0, z: 10.0, yaw: -Math.PI / 2 },
  // Coral Team (East side, facing West: yaw = +PI/2)
  { id: "sp_coral_1", team: "coral", x: 29.5, y: 0, z: -10.0, yaw: Math.PI / 2 },
  { id: "sp_coral_2", team: "coral", x: 28.0, y: 0, z: -3.2, yaw: Math.PI / 2 },
  { id: "sp_coral_3", team: "coral", x: 28.0, y: 0, z: 3.2, yaw: Math.PI / 2 },
  { id: "sp_coral_4", team: "coral", x: 29.5, y: 0, z: 10.0, yaw: Math.PI / 2 },
];

export function createInitialPickups(): PickupNode[] {
  return [
    {
      id: "pickup_health_n",
      kind: "HEALTH",
      x: 0,
      y: BALCONY_HEIGHT,
      z: -18,
      respawnMs: 14000,
      available: true,
      respawnAt: 0,
    },
    {
      id: "pickup_health_s",
      kind: "HEALTH",
      x: 0,
      y: BALCONY_HEIGHT,
      z: 18,
      respawnMs: 14000,
      available: true,
      respawnAt: 0,
    },
    {
      id: "pickup_speed_w",
      kind: "SPEED_BOOST",
      x: -18.5,
      y: 0,
      z: 0,
      respawnMs: 12000,
      available: true,
      respawnAt: 0,
    },
    {
      id: "pickup_speed_e",
      kind: "SPEED_BOOST",
      x: 18.5,
      y: 0,
      z: 0,
      respawnMs: 12000,
      available: true,
      respawnAt: 0,
    },
  ];
}

// ---------------------------------------------------------------------------
// Navigation Waypoint Graph (Used by Smart Bot AI)
// ---------------------------------------------------------------------------

export const ARENA_WAYPOINTS: ArenaWaypoint[] = [
  {
    id: "wp_beacon",
    x: 0,
    y: 0,
    z: 0,
    tag: "beacon",
    neighbors: ["wp_mid_w", "wp_mid_e", "wp_arch_n", "wp_arch_s", "wp_flank_nw", "wp_flank_ne", "wp_flank_sw", "wp_flank_se"],
  },
  {
    id: "wp_mid_w",
    x: -7.5,
    y: 0,
    z: 0,
    tag: "lane",
    neighbors: ["wp_beacon", "wp_arch_w_in", "wp_flank_nw", "wp_flank_sw"],
  },
  {
    id: "wp_mid_e",
    x: 7.5,
    y: 0,
    z: 0,
    tag: "lane",
    neighbors: ["wp_beacon", "wp_arch_e_in", "wp_flank_ne", "wp_flank_se"],
  },
  {
    id: "wp_arch_w_in",
    x: -16.5,
    y: 0,
    z: 0,
    tag: "lane",
    neighbors: ["wp_mid_w", "wp_spawn_w_n", "wp_spawn_w_s", "wp_flank_nw", "wp_flank_sw"],
  },
  {
    id: "wp_arch_e_in",
    x: 16.5,
    y: 0,
    z: 0,
    tag: "lane",
    neighbors: ["wp_mid_e", "wp_spawn_e_n", "wp_spawn_e_s", "wp_flank_ne", "wp_flank_se"],
  },
  {
    id: "wp_arch_n",
    x: 0,
    y: 0,
    z: -10.5,
    tag: "lane",
    neighbors: ["wp_beacon", "wp_flank_nw", "wp_flank_ne"],
  },
  {
    id: "wp_arch_s",
    x: 0,
    y: 0,
    z: 10.5,
    tag: "lane",
    neighbors: ["wp_beacon", "wp_flank_sw", "wp_flank_se"],
  },
  {
    id: "wp_flank_nw",
    x: -10.5,
    y: 0,
    z: -9.5,
    tag: "cover",
    neighbors: ["wp_beacon", "wp_mid_w", "wp_arch_n", "wp_arch_w_in", "wp_ramp_nw_bot"],
  },
  {
    id: "wp_flank_ne",
    x: 10.5,
    y: 0,
    z: -9.5,
    tag: "cover",
    neighbors: ["wp_beacon", "wp_mid_e", "wp_arch_n", "wp_arch_e_in", "wp_ramp_ne_bot"],
  },
  {
    id: "wp_flank_sw",
    x: -10.5,
    y: 0,
    z: 9.5,
    tag: "cover",
    neighbors: ["wp_beacon", "wp_mid_w", "wp_arch_s", "wp_arch_w_in", "wp_ramp_sw_bot"],
  },
  {
    id: "wp_flank_se",
    x: 10.5,
    y: 0,
    z: 9.5,
    tag: "cover",
    neighbors: ["wp_beacon", "wp_mid_e", "wp_arch_s", "wp_arch_e_in", "wp_ramp_se_bot"],
  },
  // Ramp bottoms -> Ramp tops -> Balconies
  {
    id: "wp_ramp_nw_bot",
    x: -17.0,
    y: 0,
    z: -18.0,
    tag: "ramp_bottom",
    neighbors: ["wp_flank_nw", "wp_spawn_w_n", "wp_ramp_nw_top"],
  },
  {
    id: "wp_ramp_nw_top",
    x: -7.0,
    y: BALCONY_HEIGHT,
    z: -18.0,
    tag: "ramp_top",
    neighbors: ["wp_ramp_nw_bot", "wp_balc_n"],
  },
  {
    id: "wp_balc_n",
    x: 0,
    y: BALCONY_HEIGHT,
    z: -18.0,
    tag: "balcony",
    neighbors: ["wp_ramp_nw_top", "wp_ramp_ne_top"],
  },
  {
    id: "wp_ramp_ne_top",
    x: 7.0,
    y: BALCONY_HEIGHT,
    z: -18.0,
    tag: "ramp_top",
    neighbors: ["wp_balc_n", "wp_ramp_ne_bot"],
  },
  {
    id: "wp_ramp_ne_bot",
    x: 17.0,
    y: 0,
    z: -18.0,
    tag: "ramp_bottom",
    neighbors: ["wp_flank_ne", "wp_spawn_e_n", "wp_ramp_ne_top"],
  },
  {
    id: "wp_ramp_sw_bot",
    x: -17.0,
    y: 0,
    z: 18.0,
    tag: "ramp_bottom",
    neighbors: ["wp_flank_sw", "wp_spawn_w_s", "wp_ramp_sw_top"],
  },
  {
    id: "wp_ramp_sw_top",
    x: -7.0,
    y: BALCONY_HEIGHT,
    z: 18.0,
    tag: "ramp_top",
    neighbors: ["wp_ramp_sw_bot", "wp_balc_s"],
  },
  {
    id: "wp_balc_s",
    x: 0,
    y: BALCONY_HEIGHT,
    z: 18.0,
    tag: "balcony",
    neighbors: ["wp_ramp_sw_top", "wp_ramp_se_top"],
  },
  {
    id: "wp_ramp_se_top",
    x: 7.0,
    y: BALCONY_HEIGHT,
    z: 18.0,
    tag: "ramp_top",
    neighbors: ["wp_balc_s", "wp_ramp_se_bot"],
  },
  {
    id: "wp_ramp_se_bot",
    x: 17.0,
    y: 0,
    z: 18.0,
    tag: "ramp_bottom",
    neighbors: ["wp_flank_se", "wp_spawn_e_s", "wp_ramp_se_top"],
  },
  // Spawn exit hubs
  {
    id: "wp_spawn_w_n",
    x: -25.0,
    y: 0,
    z: -8.5,
    tag: "spawn",
    neighbors: ["wp_arch_w_in", "wp_ramp_nw_bot", "wp_spawn_w_s"],
  },
  {
    id: "wp_spawn_w_s",
    x: -25.0,
    y: 0,
    z: 8.5,
    tag: "spawn",
    neighbors: ["wp_arch_w_in", "wp_ramp_sw_bot", "wp_spawn_w_n"],
  },
  {
    id: "wp_spawn_e_n",
    x: 25.0,
    y: 0,
    z: -8.5,
    tag: "spawn",
    neighbors: ["wp_arch_e_in", "wp_ramp_ne_bot", "wp_spawn_e_s"],
  },
  {
    id: "wp_spawn_e_s",
    x: 25.0,
    y: 0,
    z: 8.5,
    tag: "spawn",
    neighbors: ["wp_arch_e_in", "wp_ramp_se_bot", "wp_spawn_e_n"],
  },
];

// ---------------------------------------------------------------------------
// Precomputed Solid Collider Volumes (Boxes + Arch Pillars/Lintels + Inflatables)
// ---------------------------------------------------------------------------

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

function buildColliders(): SolidCollider[] {
  const out: SolidCollider[] = [];

  for (const b of ARENA_BOXES) {
    out.push({
      id: b.id,
      minX: b.x - b.w / 2,
      maxX: b.x + b.w / 2,
      minY: b.y,
      maxY: b.y + b.h,
      minZ: b.z - b.d / 2,
      maxZ: b.z + b.d / 2,
      surface: b.surface,
      walkableTop: Boolean(b.walkableTop),
    });
  }

  for (const inf of ARENA_INFLATABLES) {
    out.push({
      id: inf.id,
      minX: inf.x - inf.w / 2,
      maxX: inf.x + inf.w / 2,
      minY: inf.y,
      maxY: inf.y + inf.h,
      minZ: inf.z - inf.d / 2,
      maxZ: inf.z + inf.d / 2,
      surface: "inflatable",
      walkableTop: false,
    });
  }

  for (const arch of ARENA_ARCHES) {
    const halfSpan = arch.span / 2;
    const pOffset = halfSpan - arch.pillarWidth / 2;
    const lintelH = Math.max(0.4, arch.height - arch.openingHeight);

    if (arch.orientation === "ew") {
      // Walkable along X; pillars sit at z ± pOffset
      for (const side of [-1, 1] as const) {
        const pz = arch.z + side * pOffset;
        out.push({
          id: `${arch.id}_pillar_${side < 0 ? "n" : "s"}`,
          minX: arch.x - arch.thickness / 2,
          maxX: arch.x + arch.thickness / 2,
          minY: arch.y,
          maxY: arch.y + arch.height,
          minZ: pz - arch.pillarWidth / 2,
          maxZ: pz + arch.pillarWidth / 2,
          surface: "wall",
          walkableTop: false,
        });
      }
      // Top lintel spanning Z
      out.push({
        id: `${arch.id}_lintel`,
        minX: arch.x - arch.thickness / 2,
        maxX: arch.x + arch.thickness / 2,
        minY: arch.y + arch.openingHeight,
        maxY: arch.y + arch.openingHeight + lintelH,
        minZ: arch.z - halfSpan,
        maxZ: arch.z + halfSpan,
        surface: "wall",
        walkableTop: false,
      });
    } else {
      // Walkable along Z; pillars sit at x ± pOffset
      for (const side of [-1, 1] as const) {
        const px = arch.x + side * pOffset;
        out.push({
          id: `${arch.id}_pillar_${side < 0 ? "w" : "e"}`,
          minX: px - arch.pillarWidth / 2,
          maxX: px + arch.pillarWidth / 2,
          minY: arch.y,
          maxY: arch.y + arch.height,
          minZ: arch.z - arch.thickness / 2,
          maxZ: arch.z + arch.thickness / 2,
          surface: "wall",
          walkableTop: false,
        });
      }
      // Top lintel spanning X
      out.push({
        id: `${arch.id}_lintel`,
        minX: arch.x - halfSpan,
        maxX: arch.x + halfSpan,
        minY: arch.y + arch.openingHeight,
        maxY: arch.y + arch.openingHeight + lintelH,
        minZ: arch.z - arch.thickness / 2,
        maxZ: arch.z + arch.thickness / 2,
        surface: "wall",
        walkableTop: false,
      });
    }
  }

  return out;
}

export const ARENA_COLLIDERS: SolidCollider[] = buildColliders();

// ---------------------------------------------------------------------------
// Angle / Vector Helpers (Three.js YXZ convention: yaw=0 -> -Z, pitch>0 -> +Y)
// ---------------------------------------------------------------------------

export function yawPitchToDir(
  yaw: number,
  pitch: number
): { dx: number; dy: number; dz: number } {
  const cp = Math.cos(pitch);
  return {
    dx: -Math.sin(yaw) * cp,
    dy: Math.sin(pitch),
    dz: -Math.cos(yaw) * cp,
  };
}

export function dirToYawPitch(
  dx: number,
  dy: number,
  dz: number
): { yaw: number; pitch: number } {
  const horiz = Math.hypot(dx, dz);
  return {
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(dy, Math.max(1e-6, horiz)),
  };
}

export function getUnitEyeHeight(stance: SplatUnit["stance"]): number {
  return stance === "crouch" ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT;
}

export function getUnitBodyHeight(stance: SplatUnit["stance"]): number {
  return stance === "crouch" ? CROUCH_HEIGHT : STAND_HEIGHT;
}

// ---------------------------------------------------------------------------
// Pure Physics & Elevation Functions
// ---------------------------------------------------------------------------

export function sampleRampHeight(ramp: ArenaRamp, x: number, z: number): number | null {
  const halfW = ramp.w / 2;
  const halfD = ramp.d / 2;
  if (x < ramp.x - halfW || x > ramp.x + halfW || z < ramp.z - halfD || z > ramp.z + halfD) {
    return null;
  }

  let t = 0;
  if (ramp.dir === "+x") {
    t = (x - (ramp.x - halfW)) / ramp.w;
  } else if (ramp.dir === "-x") {
    t = (ramp.x + halfW - x) / ramp.w;
  } else if (ramp.dir === "+z") {
    t = (z - (ramp.z - halfD)) / ramp.d;
  } else {
    t = (ramp.z + halfD - z) / ramp.d;
  }

  const clamped = Math.max(0, Math.min(1, t));
  return ramp.yLow + clamped * (ramp.yHigh - ramp.yLow);
}

/**
 * Evaluates the highest walkable surface at (x, z) reachable from `currentY`
 * (floor = 0, elevated balconies, walkable crates, and smooth ramp slopes).
 */
export function getGroundHeight(x: number, z: number, currentY = 0): number {
  let bestY = 0;
  const maxStepReach = currentY + 0.55;

  for (const ramp of ARENA_RAMPS) {
    const ry = sampleRampHeight(ramp, x, z);
    if (ry !== null && ry <= maxStepReach && ry > bestY) {
      bestY = ry;
    }
  }

  const footPad = 0.12;
  for (const col of ARENA_COLLIDERS) {
    if (!col.walkableTop) continue;
    if (
      x >= col.minX - footPad &&
      x <= col.maxX + footPad &&
      z >= col.minZ - footPad &&
      z <= col.maxZ + footPad
    ) {
      if (col.maxY <= maxStepReach && col.maxY > bestY) {
        bestY = col.maxY;
      }
    }
  }

  return bestY;
}

/**
 * Circle-vs-AABB sliding horizontal collision.
 * Ignores colliders below `y + STEP_UP_HEIGHT` (step-up) or above `y + height` (overhead clearance).
 */
export function resolveHorizontalCollision(
  x: number,
  y: number,
  z: number,
  radius = PLAYER_RADIUS,
  height = STAND_HEIGHT
): { x: number; z: number; collided: boolean } {
  let cx = x;
  let cz = z;
  let collided = false;

  const minBoundX = -ARENA_HALF_X + radius;
  const maxBoundX = ARENA_HALF_X - radius;
  const minBoundZ = -ARENA_HALF_Z + radius;
  const maxBoundZ = ARENA_HALF_Z - radius;

  for (let pass = 0; pass < 2; pass++) {
    for (const col of ARENA_COLLIDERS) {
      if (col.maxY <= y + STEP_UP_HEIGHT) continue;
      if (col.minY >= y + height) continue;

      const closestX = Math.max(col.minX, Math.min(cx, col.maxX));
      const closestZ = Math.max(col.minZ, Math.min(cz, col.maxZ));
      const dx = cx - closestX;
      const dz = cz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq >= radius * radius) continue;

      collided = true;

      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        cx += (dx / dist) * push;
        cz += (dz / dist) * push;
      } else {
        // Center is inside the AABB: push out along shallowest penetration axis
        const penLeft = Math.abs(cx - col.minX);
        const penRight = Math.abs(col.maxX - cx);
        const penNear = Math.abs(cz - col.minZ);
        const penFar = Math.abs(col.maxZ - cz);
        const minPen = Math.min(penLeft, penRight, penNear, penFar);
        if (minPen === penLeft) cx = col.minX - radius;
        else if (minPen === penRight) cx = col.maxX + radius;
        else if (minPen === penNear) cz = col.minZ - radius;
        else cz = col.maxZ + radius;
      }
    }
  }

  if (cx < minBoundX) {
    cx = minBoundX;
    collided = true;
  } else if (cx > maxBoundX) {
    cx = maxBoundX;
    collided = true;
  }
  if (cz < minBoundZ) {
    cz = minBoundZ;
    collided = true;
  } else if (cz > maxBoundZ) {
    cz = maxBoundZ;
    collided = true;
  }

  return { x: cx, z: cz, collided };
}

/**
 * Steps a unit's kinematic physics (WASD, sprint, crouch, jump, air control,
 * ramp climbing/descent snapping, sliding wall collision, bounds clamping).
 */
export function stepUnitPhysics(
  unit: SplatUnit,
  input: SplatMoveInput,
  dt: number,
  nowMs: number
): SplatUnit {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  if (!unit.alive || safeDt <= 0) return unit;

  unit.yaw = input.yaw;
  unit.pitch = Math.max(-1.38, Math.min(1.38, input.pitch));

  const groundBefore = getGroundHeight(unit.x, unit.z, unit.y);
  const wasGrounded = unit.y <= groundBefore + 0.06 && unit.vy <= 0.1;

  // Desired horizontal movement direction in world XZ from Three.js YXZ yaw
  const fwdX = -Math.sin(input.yaw);
  const fwdZ = -Math.cos(input.yaw);
  const rightX = Math.cos(input.yaw);
  const rightZ = -Math.sin(input.yaw);

  let wishX = fwdX * input.forward + rightX * input.right;
  let wishZ = fwdZ * input.forward + rightZ * input.right;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  const wantsCrouch = Boolean(input.crouch) && wasGrounded;
  const wantsSprint = Boolean(input.sprint) && !wantsCrouch && wishLen > 0.1;
  const speedBoost =
    unit.speedBoostUntil && nowMs < unit.speedBoostUntil ? SPEED_BOOST_MULT : 1.0;

  let maxSpeed = BASE_MOVE_SPEED * speedBoost;
  if (wantsCrouch) {
    maxSpeed *= CROUCH_MULT;
  } else if (wantsSprint) {
    maxSpeed *= SPRINT_MULT;
  }

  const targetVx = wishX * maxSpeed;
  const targetVz = wishZ * maxSpeed;

  const accel = wasGrounded ? 22.0 : 8.5;
  const blend = 1 - Math.exp(-accel * safeDt);
  unit.vx += (targetVx - unit.vx) * blend;
  unit.vz += (targetVz - unit.vz) * blend;

  if (Math.abs(unit.vx) < 0.01 && wishLen === 0) unit.vx = 0;
  if (Math.abs(unit.vz) < 0.01 && wishLen === 0) unit.vz = 0;

  // Jump initiation
  let airborne = !wasGrounded;
  if (wasGrounded && input.jump) {
    unit.vy = JUMP_VELOCITY;
    airborne = true;
  }

  const bodyHeight = wantsCrouch && !airborne ? CROUCH_HEIGHT : STAND_HEIGHT;

  // Horizontal integration + sliding collision
  const rawX = unit.x + unit.vx * safeDt;
  const rawZ = unit.z + unit.vz * safeDt;
  const resolved = resolveHorizontalCollision(rawX, unit.y, rawZ, PLAYER_RADIUS, bodyHeight);

  if (Math.abs(resolved.x - rawX) > 1e-4) unit.vx = 0;
  if (Math.abs(resolved.z - rawZ) > 1e-4) unit.vz = 0;

  unit.x = resolved.x;
  unit.z = resolved.z;

  // Vertical integration + smooth ramp climbing/snapping
  const groundAfter = getGroundHeight(unit.x, unit.z, unit.y);

  if (airborne) {
    unit.vy -= GRAVITY * safeDt;
    let nextY = unit.y + unit.vy * safeDt;

    // Ceiling clearance check (e.g. arch lintels)
    if (unit.vy > 0) {
      for (const col of ARENA_COLLIDERS) {
        if (
          unit.x + PLAYER_RADIUS > col.minX &&
          unit.x - PLAYER_RADIUS < col.maxX &&
          unit.z + PLAYER_RADIUS > col.minZ &&
          unit.z - PLAYER_RADIUS < col.maxZ
        ) {
          if (unit.y + bodyHeight <= col.minY + 0.05 && nextY + bodyHeight > col.minY) {
            nextY = col.minY - bodyHeight;
            unit.vy = 0;
          }
        }
      }
    }

    if (nextY <= groundAfter) {
      unit.y = groundAfter;
      unit.vy = 0;
      airborne = false;
    } else {
      unit.y = nextY;
    }
  } else {
    // Grounded: step up smoothly onto ramps/balconies, or snap smoothly downhill on ramps
    if (groundAfter >= unit.y) {
      unit.y = groundAfter;
      unit.vy = 0;
    } else if (unit.y - groundAfter <= 0.45) {
      unit.y = groundAfter;
      unit.vy = 0;
    } else {
      // Walked off a balcony ledge -> fall naturally
      airborne = true;
      unit.vy -= GRAVITY * safeDt;
      unit.y = Math.max(groundAfter, unit.y + unit.vy * safeDt);
    }
  }

  unit.stance = airborne ? "air" : input.crouch ? "crouch" : "stand";
  return unit;
}

// ---------------------------------------------------------------------------
// Exact Arena Raycasting (Floor, Walls, Cover, Inflatables, Platforms & Ramps)
// ---------------------------------------------------------------------------

function intersectRayAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  col: SolidCollider
): ArenaRaycastHit | null {
  let tMin = -Infinity;
  let tMax = Infinity;
  let hitAxis: 0 | 1 | 2 = 0;
  let hitSign = 1;

  // X slab
  if (Math.abs(dx) < 1e-8) {
    if (ox < col.minX || ox > col.maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (col.minX - ox) * inv;
    let t2 = (col.maxX - ox) * inv;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      hitAxis = 0;
      hitSign = sign;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Y slab
  if (Math.abs(dy) < 1e-8) {
    if (oy < col.minY || oy > col.maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (col.minY - oy) * inv;
    let t2 = (col.maxY - oy) * inv;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      hitAxis = 1;
      hitSign = sign;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Z slab
  if (Math.abs(dz) < 1e-8) {
    if (oz < col.minZ || oz > col.maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (col.minZ - oz) * inv;
    let t2 = (col.maxZ - oz) * inv;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      hitAxis = 2;
      hitSign = sign;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  if (tMin < 0 || tMin > maxDist) return null;

  return {
    hit: true,
    dist: tMin,
    x: ox + dx * tMin,
    y: oy + dy * tMin,
    z: oz + dz * tMin,
    nx: hitAxis === 0 ? hitSign : 0,
    ny: hitAxis === 1 ? hitSign : 0,
    nz: hitAxis === 2 ? hitSign : 0,
    surface: col.surface,
  };
}

function intersectRayRamp(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  ramp: ArenaRamp
): ArenaRaycastHit | null {
  const halfW = ramp.w / 2;
  const halfD = ramp.d / 2;
  const rise = ramp.yHigh - ramp.yLow;

  // Plane equation: y = yLow + sx*(x - x0) + sz*(z - z0)
  let sx = 0;
  let sz = 0;
  let p0x = ramp.x;
  let p0z = ramp.z;

  if (ramp.dir === "+x") {
    sx = rise / ramp.w;
    p0x = ramp.x - halfW;
  } else if (ramp.dir === "-x") {
    sx = -rise / ramp.w;
    p0x = ramp.x + halfW;
  } else if (ramp.dir === "+z") {
    sz = rise / ramp.d;
    p0z = ramp.z - halfD;
  } else {
    sz = -rise / ramp.d;
    p0z = ramp.z + halfD;
  }

  // Normal n = normalize(-sx, 1, -sz)
  const nLen = Math.hypot(sx, 1, sz);
  const nx = -sx / nLen;
  const ny = 1 / nLen;
  const nz = -sz / nLen;

  const denom = dx * nx + dy * ny + dz * nz;
  if (denom >= -1e-6) return null; // Only hit from above / front of ramp slope

  const numer = (p0x - ox) * nx + (ramp.yLow - oy) * ny + (p0z - oz) * nz;
  const t = numer / denom;
  if (t < 0 || t > maxDist) return null;

  const hx = ox + dx * t;
  const hy = oy + dy * t;
  const hz = oz + dz * t;

  if (
    hx < ramp.x - halfW - 1e-4 ||
    hx > ramp.x + halfW + 1e-4 ||
    hz < ramp.z - halfD - 1e-4 ||
    hz > ramp.z + halfD + 1e-4
  ) {
    return null;
  }

  return {
    hit: true,
    dist: t,
    x: hx,
    y: hy,
    z: hz,
    nx,
    ny,
    nz,
    surface: "platform",
  };
}

/**
 * Raycasts against the Medina floor, solid walls/cover/inflatables/balconies, and ramps.
 * Always returns the exact outward unit normal `(nx, ny, nz)` so 3D paint splat decals
 * project cleanly flush onto every surface.
 */
export function raycastArena(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number
): ArenaRaycastHit | null {
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-8 || maxDist <= 0) return null;
  const ndx = dx / len;
  const ndy = dy / len;
  const ndz = dz / len;

  let closest: ArenaRaycastHit | null = null;
  let bestDist = maxDist;

  // 1. Floor plane y = 0
  if (ndy < -1e-6 && oy >= 0) {
    const tFloor = -oy / ndy;
    if (tFloor >= 0 && tFloor <= bestDist) {
      const fx = ox + ndx * tFloor;
      const fz = oz + ndz * tFloor;
      if (
        fx >= -(ARENA_HALF_X + 2) &&
        fx <= ARENA_HALF_X + 2 &&
        fz >= -(ARENA_HALF_Z + 2) &&
        fz <= ARENA_HALF_Z + 2
      ) {
        bestDist = tFloor;
        closest = {
          hit: true,
          dist: tFloor,
          x: fx,
          y: 0,
          z: fz,
          nx: 0,
          ny: 1,
          nz: 0,
          surface: "floor",
        };
      }
    }
  }

  // 2. Solid colliders (walls, balconies, crates, cover, arch pillars/lintels, inflatables)
  for (const col of ARENA_COLLIDERS) {
    const h = intersectRayAABB(ox, oy, oz, ndx, ndy, ndz, bestDist, col);
    if (h && h.dist < bestDist) {
      bestDist = h.dist;
      closest = h;
    }
  }

  // 3. Walkable ramp sloped surfaces
  for (const ramp of ARENA_RAMPS) {
    const h = intersectRayRamp(ox, oy, oz, ndx, ndy, ndz, bestDist, ramp);
    if (h && h.dist < bestDist) {
      bestDist = h.dist;
      closest = h;
    }
  }

  return closest;
}

// ---------------------------------------------------------------------------
// Accurate Unit Capsule / Cylinder + Headshot Hitbox Raycast
// ---------------------------------------------------------------------------

/**
 * Raycasts against alive units using an accurate cylinder hitbox
 * (radius 0.42m, height 1.74m standing / 1.15m crouching, top 0.34m headshot zone).
 */
export function raycastUnits(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  units: Iterable<SplatUnit>,
  ignoreId: string,
  ignoreTeam?: SplatTeam
): UnitRaycastHit | null {
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-8 || maxDist <= 0) return null;
  const ndx = dx / len;
  const ndy = dy / len;
  const ndz = dz / len;

  let best: UnitRaycastHit | null = null;
  let bestDist = maxDist;

  for (const u of units) {
    if (!u.alive) continue;
    if (u.id === ignoreId) continue;
    if (ignoreTeam && u.team === ignoreTeam) continue;

    const unitHeight = getUnitBodyHeight(u.stance);
    const minY = u.y;
    const maxY = u.y + unitHeight;
    const r = PLAYER_RADIUS;

    const relX = ox - u.x;
    const relZ = oz - u.z;

    const a = ndx * ndx + ndz * ndz;
    const b = 2 * (relX * ndx + relZ * ndz);
    const c = relX * relX + relZ * relZ - r * r;

    let hitT: number | null = null;
    let nx = 0;
    let ny = 0;
    let nz = 0;

    // Side cylinder intersection
    if (a > 1e-8) {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const sqrtD = Math.sqrt(disc);
        const t0 = (-b - sqrtD) / (2 * a);
        const t1 = (-b + sqrtD) / (2 * a);
        const candidates = t0 >= 0 ? [t0, t1] : [t1];
        for (const t of candidates) {
          if (t < 0 || t > bestDist) continue;
          const hy = oy + ndy * t;
          if (hy >= minY && hy <= maxY) {
            hitT = t;
            const hx = ox + ndx * t;
            const hz = oz + ndz * t;
            const radialLen = Math.hypot(hx - u.x, hz - u.z) || 1;
            nx = (hx - u.x) / radialLen;
            ny = 0;
            nz = (hz - u.z) / radialLen;
            break;
          }
        }
      }
    }

    // Top cap (head crown when shooting from balcony above!)
    if (ndy < -1e-6) {
      const tTop = (maxY - oy) / ndy;
      if (tTop >= 0 && tTop <= bestDist && (hitT === null || tTop < hitT)) {
        const hx = ox + ndx * tTop;
        const hz = oz + ndz * tTop;
        if ((hx - u.x) * (hx - u.x) + (hz - u.z) * (hz - u.z) <= r * r) {
          hitT = tTop;
          nx = 0;
          ny = 1;
          nz = 0;
        }
      }
    }

    if (hitT !== null && hitT < bestDist) {
      const hx = ox + ndx * hitT;
      const hy = oy + ndy * hitT;
      const hz = oz + ndz * hitT;
      const isHeadshot = hy >= maxY - HEAD_ZONE_HEIGHT;

      bestDist = hitT;
      best = {
        unit: u,
        dist: hitT,
        x: hx,
        y: hy,
        z: hz,
        nx,
        ny,
        nz,
        isHeadshot,
      };
    }
  }

  return best;
}

/**
 * Fast unobstructed line-of-sight test between two 3D points.
 */
export function hasLineOfSight(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-4) return true;
  const hit = raycastArena(ax, ay, az, dx, dy, dz, Math.max(0.01, dist - 0.08));
  return hit === null;
}

/**
 * Picks the safest team spawn point, avoiding enemy proximity and direct enemy sightlines.
 */
export function pickBestSpawn(
  team: SplatTeam,
  units: Iterable<SplatUnit>
): SpawnPoint {
  const candidates = ARENA_SPAWNS.filter((s) => s.team === team);
  const unitList = Array.from(units);
  const enemies = unitList.filter((u) => u.alive && u.team !== team);
  const allies = unitList.filter((u) => u.alive && u.team === team);

  let bestSpawn = candidates[0];
  let bestScore = -Infinity;

  for (const sp of candidates) {
    let minEnemyDist = 60;
    let visibleToEnemy = false;

    for (const enemy of enemies) {
      const d = Math.hypot(enemy.x - sp.x, enemy.z - sp.z);
      if (d < minEnemyDist) minEnemyDist = d;
      if (
        !visibleToEnemy &&
        hasLineOfSight(
          enemy.x,
          enemy.y + getUnitEyeHeight(enemy.stance),
          enemy.z,
          sp.x,
          sp.y + 1.25,
          sp.z
        )
      ) {
        visibleToEnemy = true;
      }
    }

    let allyCrowdPenalty = 0;
    for (const ally of allies) {
      const d = Math.hypot(ally.x - sp.x, ally.z - sp.z);
      if (d < 2.2) allyCrowdPenalty += 12;
    }

    const score = minEnemyDist + (visibleToEnemy ? -22 : 16) - allyCrowdPenalty;
    if (score > bestScore) {
      bestScore = score;
      bestSpawn = sp;
    }
  }

  return bestSpawn;
}
