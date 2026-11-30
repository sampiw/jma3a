import {
  buildMapColliders,
  buildWallAlongX,
  buildWallAlongZ,
} from "./mapHelpers";
import {
  ArenaArch,
  ArenaBouncePad,
  ArenaBox,
  ArenaInflatable,
  ArenaLantern,
  ArenaProp,
  ArenaRamp,
  ArenaWaypoint,
  ArenaZone,
  BeaconConfig,
  PickupNode,
  SpawnPoint,
  SplatMapDefinition,
  SplatTeam,
} from "./types";

// ===========================================================================
// MAP 3 (NEW DEFAULT): CASABLANCA BOULEVARD & DERB ALLEYS (176m x 132m)
// "كازا ستريت: الدرب والشانطي"
// Wide Palm-Lined Boulevard + 10 Multi-Story Enterable Art-Deco Buildings +
// Tight Winding 5–6m Derb Alleys + 2nd-Floor Balconies (4.2m) +
// 3rd-Floor Rooftops (8.2m) + 4th-Tier Sniper Perches (11.4m)!
// ===========================================================================

const CASA_HALF_X = 88; // 176m wide!
const CASA_HALF_Z = 66; // 132m deep!
const CASA_WALL_H = 12.0;

const F1_CEIL = 3.8;
const F2_Y = 4.2;
const F2_CEIL = 7.8;
const F3_Y = 8.2;
const PERCH_BOT = 11.0;
const PERCH_Y = 11.4;

const CASA_BEACON: BeaconConfig = {
  x: 0,
  y: 0,
  z: 0,
  radius: 6.2,
  captureRatePerSec: 25,
  scorePerTick: 2,
  tickIntervalMs: 2500,
};

function buildCasablancaBoxes(): ArenaBox[] {
  const boxes: ArenaBox[] = [
    // ---- 1. Perimeter Casablanca City Skyline Walls (176m x 132m, h = 12m) ----
    { id: "cs_wall_n", x: 0, y: 0, z: -(CASA_HALF_Z + 1), w: CASA_HALF_X * 2 + 4, h: CASA_WALL_H, d: 2, surface: "wall", style: "casa_artdeco" },
    { id: "cs_wall_s", x: 0, y: 0, z: CASA_HALF_Z + 1, w: CASA_HALF_X * 2 + 4, h: CASA_WALL_H, d: 2, surface: "wall", style: "casa_artdeco" },
    { id: "cs_wall_w", x: -(CASA_HALF_X + 1), y: 0, z: 0, w: 2, h: CASA_WALL_H, d: CASA_HALF_Z * 2, surface: "wall", style: "casa_artdeco", teamTint: "cyan" },
    { id: "cs_wall_e", x: CASA_HALF_X + 1, y: 0, z: 0, w: 2, h: CASA_WALL_H, d: CASA_HALF_Z * 2, surface: "wall", style: "casa_artdeco", teamTint: "coral" },

    // ---- 2. Place des Nations Clock Tower Pavilion (Centerpiece at 0, 0, 0) ----
    // 4 Art-Deco pillars at (±4.6, ±4.6) leaving central Boulevard z ∈ [-4.0, +4.0] 100% open!
    { id: "cs_clock_p_nw", x: -4.6, y: 0, z: -4.6, w: 0.95, h: F1_CEIL, d: 0.95, surface: "wall", style: "casa_artdeco", buildingId: "clock_plaza" },
    { id: "cs_clock_p_ne", x: 4.6, y: 0, z: -4.6, w: 0.95, h: F1_CEIL, d: 0.95, surface: "wall", style: "casa_artdeco", buildingId: "clock_plaza" },
    { id: "cs_clock_p_sw", x: -4.6, y: 0, z: 4.6, w: 0.95, h: F1_CEIL, d: 0.95, surface: "wall", style: "casa_artdeco", buildingId: "clock_plaza" },
    { id: "cs_clock_p_se", x: 4.6, y: 0, z: 4.6, w: 0.95, h: F1_CEIL, d: 0.95, surface: "wall", style: "casa_artdeco", buildingId: "clock_plaza" },
    // Walkable Clock Terrace (y = 3.8..4.2, Clock Spire sits at center 0, 4.2, 0!)
    { id: "cs_clock_roof", x: 0, y: F1_CEIL, z: 0, w: 10.4, h: 0.4, d: 10.4, surface: "roof", style: "casa_rooftop", walkableTop: true, buildingId: "clock_plaza" },
    // Boulevard Zellige Planter Cover around Place des Nations
    { id: "cs_plaza_cov_nw", x: -10.4, y: 0, z: -5.8, w: 3.8, h: 1.08, d: 0.9, surface: "cover", style: "casa_sidewalk", walkableTop: true },
    { id: "cs_plaza_cov_ne", x: 10.4, y: 0, z: -5.8, w: 3.8, h: 1.08, d: 0.9, surface: "cover", style: "casa_sidewalk", walkableTop: true },
    { id: "cs_plaza_cov_sw", x: -10.4, y: 0, z: 5.8, w: 3.8, h: 1.08, d: 0.9, surface: "cover", style: "casa_sidewalk", walkableTop: true },
    { id: "cs_plaza_cov_se", x: 10.4, y: 0, z: 5.8, w: 3.8, h: 1.08, d: 0.9, surface: "cover", style: "casa_sidewalk", walkableTop: true },

    // ---- 3. Spawn Gate Anti-Camp Walls (x = ±69, z = 0) ----
    { id: "cs_spawn_wall_w", x: -69.0, y: 0, z: 0, w: 1.4, h: 3.0, d: 7.6, surface: "wall", style: "casa_artdeco", teamTint: "cyan" },
    { id: "cs_spawn_wall_e", x: 69.0, y: 0, z: 0, w: 1.4, h: 3.0, d: 7.6, surface: "wall", style: "casa_artdeco", teamTint: "coral" },

    // ---- Street Boulevard Planters & Concrete Jersey Barriers ----
    { id: "cs_blvd_cov_nw1", x: -29.0, y: 0, z: -4.2, w: 2.8, h: 1.08, d: 0.9, surface: "cover", style: "casa_sidewalk", walkableTop: true },
    { id: "cs_blvd_cov_ne1", x: 29.0, y: 0, z: -4.2, w: 2.8, h: 1.08, d: 0.9, surface: "cover", style: "casa_sidewalk", walkableTop: true },
    { id: "cs_blvd_cov_sw1", x: -29.0, y: 0, z: 4.2, w: 2.8, h: 1.08, d: 0.9, surface: "cover", style: "casa_sidewalk", walkableTop: true },
    { id: "cs_blvd_cov_se1", x: 29.0, y: 0, z: 4.2, w: 2.8, h: 1.08, d: 0.9, surface: "cover", style: "casa_sidewalk", walkableTop: true },
    { id: "cs_blvd_cov_nw2", x: -50.0, y: 0, z: -4.4, w: 2.8, h: 1.08, d: 0.9, surface: "cover", style: "casa_sidewalk", walkableTop: true, teamTint: "cyan" },
    { id: "cs_blvd_cov_ne2", x: 50.0, y: 0, z: -4.4, w: 2.8, h: 1.08, d: 0.9, surface: "cover", style: "casa_sidewalk", walkableTop: true, teamTint: "coral" },
    { id: "cs_blvd_cov_sw2", x: -50.0, y: 0, z: 4.4, w: 2.8, h: 1.08, d: 0.9, surface: "cover", style: "casa_sidewalk", walkableTop: true, teamTint: "cyan" },
    { id: "cs_blvd_cov_se2", x: 50.0, y: 0, z: 4.4, w: 2.8, h: 1.08, d: 0.9, surface: "cover", style: "casa_sidewalk", walkableTop: true, teamTint: "coral" },
  ];

  // =========================================================================
  // BUILDING N1: CAFÉ CASABLANCA & APARTMENTS (x ∈ [-15, 15], z ∈ [-34, -15])
  // Ground Café + 2nd-Floor Boulevard Balcony (4.2m) + 3rd-Floor Rooftop (8.2m)!
  // =========================================================================
  boxes.push(
    // Ground Floor (y = 0..3.8)
    ...buildWallAlongX({
      idPrefix: "cs_cafe_f1_s",
      startX: -15.35,
      endX: 15.35,
      z: -15.0,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_artdeco",
      buildingId: "cafe_casa",
      openings: [
        { center: -8.5, width: 4.2, sillHeight: 1.08, topHeight: 2.65 },
        { center: 0, width: 3.8, sillHeight: 0, topHeight: 3.0 },
        { center: 8.5, width: 4.2, sillHeight: 1.08, topHeight: 2.65 },
      ],
    }),
    ...buildWallAlongX({
      idPrefix: "cs_cafe_f1_n",
      startX: -15.35,
      endX: 15.35,
      z: -34.0,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_alley_wall",
      buildingId: "cafe_casa",
      openings: [
        { center: -8.5, width: 3.0, sillHeight: 0, topHeight: 3.0 },
        { center: 0, width: 3.4, sillHeight: 1.08, topHeight: 2.65 },
        { center: 8.5, width: 3.0, sillHeight: 0, topHeight: 3.0 },
      ],
    }),
    ...buildWallAlongZ({
      idPrefix: "cs_cafe_f1_w",
      x: -15.0,
      startZ: -33.65,
      endZ: -15.35,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_alley_wall",
      buildingId: "cafe_casa",
      openings: [{ center: -24.5, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
    }),
    ...buildWallAlongZ({
      idPrefix: "cs_cafe_f1_e",
      x: 15.0,
      startZ: -33.65,
      endZ: -15.35,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_alley_wall",
      buildingId: "cafe_casa",
      openings: [{ center: -24.5, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
    }),
    // Interior Espresso Counter & Room Dividers
    { id: "cs_cafe_counter", x: 0, y: 0, z: -24.5, w: 7.4, h: 1.08, d: 1.0, surface: "cover", style: "shop_counter", walkableTop: true, buildingId: "cafe_casa", isInterior: true },
    { id: "cs_cafe_booth_w", x: -10.5, y: 0, z: -29.2, w: 2.8, h: 1.05, d: 1.2, surface: "cover", style: "casa_cafe_tile", walkableTop: true, buildingId: "cafe_casa", isInterior: true },
    { id: "cs_cafe_booth_e", x: 10.5, y: 0, z: -29.2, w: 2.8, h: 1.05, d: 1.2, surface: "cover", style: "casa_cafe_tile", walkableTop: true, buildingId: "cafe_casa", isInterior: true },

    // 2nd Floor Slab (extends 1.2m out over Boulevard as an Art-Deco Balcony!)
    { id: "cs_cafe_f2_slab", x: 0, y: F1_CEIL, z: -24.0, w: 30.7, h: 0.4, d: 20.7, surface: "platform", style: "casa_artdeco", walkableTop: true, buildingId: "cafe_casa" },
    // 2nd Floor Apartment Exterior Walls (set back at z = -17.6 so z ∈ [-17.6, -13.65] is open-air Boulevard Balcony!)
    ...buildWallAlongX({
      idPrefix: "cs_cafe_f2_s",
      startX: -15.35,
      endX: 15.35,
      z: -17.6,
      thickness: 0.65,
      baseY: F2_Y,
      height: F2_CEIL - F2_Y,
      style: "casa_artdeco",
      buildingId: "cafe_casa",
      openings: [
        { center: -9.5, width: 3.6, sillHeight: 0, topHeight: 2.9 },
        { center: 0, width: 3.8, sillHeight: 0, topHeight: 2.9 },
        { center: 9.5, width: 3.6, sillHeight: 0, topHeight: 2.9 },
      ],
    }),
    ...buildWallAlongX({
      idPrefix: "cs_cafe_f2_n",
      startX: -15.35,
      endX: 15.35,
      z: -34.0,
      thickness: 0.65,
      baseY: F2_Y,
      height: F2_CEIL - F2_Y,
      style: "casa_alley_wall",
      buildingId: "cafe_casa",
      openings: [
        { center: -8.0, width: 3.4, sillHeight: 0, topHeight: 2.9 },
        { center: 0, width: 3.2, sillHeight: 1.08, topHeight: 2.6 },
        { center: 8.0, width: 3.4, sillHeight: 0, topHeight: 2.9 },
      ],
    }),
    ...buildWallAlongZ({
      idPrefix: "cs_cafe_f2_w",
      x: -15.0,
      startZ: -33.65,
      endZ: -17.9,
      thickness: 0.65,
      baseY: F2_Y,
      height: F2_CEIL - F2_Y,
      style: "casa_artdeco",
      buildingId: "cafe_casa",
      openings: [{ center: -29.0, width: 3.4, sillHeight: 0, topHeight: 2.9 }],
    }),
    ...buildWallAlongZ({
      idPrefix: "cs_cafe_f2_e",
      x: 15.0,
      startZ: -33.65,
      endZ: -17.9,
      thickness: 0.65,
      baseY: F2_Y,
      height: F2_CEIL - F2_Y,
      style: "casa_artdeco",
      buildingId: "cafe_casa",
      openings: [{ center: -29.0, width: 3.4, sillHeight: 0, topHeight: 2.9 }],
    }),
    // 2nd-Floor Boulevard Balcony Wrought-Iron Rail Parapets (open gaps at ±10 for front Bounce Pad landing!)
    { id: "cs_cafe_balc_rail_c", x: 0, y: F2_Y, z: -13.9, w: 12.0, h: 1.02, d: 0.45, surface: "cover", style: "casa_balcony_rail", buildingId: "cafe_casa" },
    { id: "cs_cafe_balc_rail_w", x: -13.8, y: F2_Y, z: -13.9, w: 3.0, h: 1.02, d: 0.45, surface: "cover", style: "casa_balcony_rail", buildingId: "cafe_casa" },
    { id: "cs_cafe_balc_rail_e", x: 13.8, y: F2_Y, z: -13.9, w: 3.0, h: 1.02, d: 0.45, surface: "cover", style: "casa_balcony_rail", buildingId: "cafe_casa" },

    // 3rd Floor Walkable Rooftop ("السطح", y = 7.8..8.2, spans z ∈ [-34.35, -17.25])
    { id: "cs_cafe_f3_roof", x: 0, y: F2_CEIL, z: -25.8, w: 30.7, h: 0.4, d: 17.1, surface: "roof", style: "casa_rooftop", walkableTop: true, buildingId: "cafe_casa" },
    // 3rd Floor South Sniper Parapets overlooking Boulevard & Clock Plaza
    { id: "cs_cafe_f3_par_1", x: -11.5, y: F3_Y, z: -17.5, w: 6.2, h: 1.08, d: 0.5, surface: "cover", style: "sniper_parapet", buildingId: "cafe_casa" },
    { id: "cs_cafe_f3_par_2", x: -3.4, y: F3_Y, z: -17.5, w: 4.8, h: 1.08, d: 0.5, surface: "cover", style: "sniper_parapet", buildingId: "cafe_casa" },
    { id: "cs_cafe_f3_par_3", x: 3.4, y: F3_Y, z: -17.5, w: 4.8, h: 1.08, d: 0.5, surface: "cover", style: "sniper_parapet", buildingId: "cafe_casa" },
    { id: "cs_cafe_f3_par_4", x: 11.5, y: F3_Y, z: -17.5, w: 6.2, h: 1.08, d: 0.5, surface: "cover", style: "sniper_parapet", buildingId: "cafe_casa" }
  );

  // =========================================================================
  // BUILDING N2: DERB BAKERY & SECRET FLOUR CLOSET (x ∈ [-13, 13], z ∈ [-58, -40])
  // Separated from Café Casablanca by 6m-wide East-West Derb Alley ("زنقة الفران")!
  // =========================================================================
  boxes.push(
    ...buildWallAlongX({
      idPrefix: "cs_bak_s",
      startX: -13.35,
      endX: 13.35,
      z: -40.0,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_alley_wall",
      buildingId: "derb_bakery",
      openings: [
        { center: -7.5, width: 3.2, sillHeight: 1.08, topHeight: 2.65 },
        { center: 0, width: 3.4, sillHeight: 0, topHeight: 3.0 },
        { center: 7.5, width: 3.2, sillHeight: 1.08, topHeight: 2.65 },
      ],
    }),
    ...buildWallAlongX({
      idPrefix: "cs_bak_n",
      startX: -13.35,
      endX: 13.35,
      z: -58.0,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_alley_wall",
      buildingId: "derb_bakery",
      openings: [
        { center: -8.5, width: 2.8, sillHeight: 0, topHeight: 3.0 },
        { center: 0, width: 2.6, sillHeight: 0, topHeight: 2.85 },
        { center: 8.5, width: 2.8, sillHeight: 0, topHeight: 3.0 },
      ],
    }),
    ...buildWallAlongZ({
      idPrefix: "cs_bak_w",
      x: -13.0,
      startZ: -57.65,
      endZ: -40.35,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_alley_wall",
      buildingId: "derb_bakery",
      openings: [{ center: -49.0, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
    }),
    ...buildWallAlongZ({
      idPrefix: "cs_bak_e",
      x: 13.0,
      startZ: -57.65,
      endZ: -40.35,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_alley_wall",
      buildingId: "derb_bakery",
      openings: [{ center: -49.0, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
    }),
    // Bakery Interior Oven & Flour Crates
    { id: "cs_bak_oven", x: 0, y: 0, z: -49.0, w: 3.4, h: 1.12, d: 3.0, surface: "cover", style: "sandstone", walkableTop: true, buildingId: "derb_bakery", isInterior: true },
    // Secret Flour-Sack Hiding Closet (z ∈ [-62.2, -58.0], 2 crouch-only hatches!)
    { id: "cs_flour_n", x: 0, y: 0, z: -62.2, w: 9.0, h: 3.2, d: 0.6, surface: "wall", style: "casa_alley_wall", buildingId: "flour_closet" },
    ...buildWallAlongZ({
      idPrefix: "cs_flour_w",
      x: -4.2,
      startZ: -61.9,
      endZ: -58.35,
      thickness: 0.6,
      baseY: 0,
      height: 3.2,
      style: "casa_alley_wall",
      buildingId: "flour_closet",
      openings: [{ center: -60.1, width: 1.9, sillHeight: 0, topHeight: 1.5 }],
    }),
    ...buildWallAlongZ({
      idPrefix: "cs_flour_e",
      x: 4.2,
      startZ: -61.9,
      endZ: -58.35,
      thickness: 0.6,
      baseY: 0,
      height: 3.2,
      style: "casa_alley_wall",
      buildingId: "flour_closet",
      openings: [{ center: -60.1, width: 1.9, sillHeight: 0, topHeight: 1.5 }],
    }),
    { id: "cs_flour_roof", x: 0, y: 3.2, z: -60.1, w: 9.0, h: 0.35, d: 4.8, surface: "roof", style: "casa_rooftop", walkableTop: true, buildingId: "flour_closet" },
    // Bakery Walkable 2nd-Floor Roof (y = 3.8..4.2)
    { id: "cs_bak_roof", x: 0, y: F1_CEIL, z: -49.0, w: 26.7, h: 0.4, d: 18.7, surface: "roof", style: "casa_rooftop", walkableTop: true, buildingId: "derb_bakery" },
    // 2 Derb Alley Skybridges connecting Bakery Roof <-> Café Casablanca 2nd Floor (open sky above for 2nd->3rd bounce pads!)
    { id: "cs_bak_bridge_w", x: -8.0, y: F1_CEIL, z: -37.0, w: 4.4, h: 0.4, d: 6.8, surface: "platform", style: "casa_rooftop", walkableTop: true, buildingId: "derb_bakery" },
    { id: "cs_bak_bridge_e", x: 8.0, y: F1_CEIL, z: -37.0, w: 4.4, h: 0.4, d: 6.8, surface: "platform", style: "casa_rooftop", walkableTop: true, buildingId: "derb_bakery" }
  );

  // =========================================================================
  // BUILDINGS N3 & N4: CYBER CAFÉ 2DH & 4-TIER ART-DECO SNIPER TOWERS
  // x = ±31 (x ∈ [-41, -21] & [21, 41], z ∈ [-35, -15]) — 6m Alley from Café!
  // Ground Cyber Café + Secret Backroom Hatch + 2nd Floor (4.2m) +
  // 3rd Floor Roof (8.2m) + 4th-Tier Art-Deco Sniper Perch (11.4m)!
  // =========================================================================
  for (const side of [-1, 1] as const) {
    const tag = side < 0 ? "nw" : "ne";
    const team: SplatTeam = side < 0 ? "cyan" : "coral";
    const cx = side * 31.0;
    const xMin = cx - 10.0;
    const xMax = cx + 10.0;
    const inX = side < 0 ? xMax : xMin; // ±21
    const outX = side < 0 ? xMin : xMax; // ±41
    const bId = `cyber_${tag}`;

    boxes.push(
      // Ground Floor (y = 0..3.8)
      ...buildWallAlongX({
        idPrefix: `cs_cyb_${tag}_f1_s`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: -15.0,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_shop_shutter",
        buildingId: bId,
        teamTint: team,
        openings: [
          { center: cx - 5.8, width: 3.4, sillHeight: 1.08, topHeight: 2.65 },
          { center: cx, width: 3.6, sillHeight: 0, topHeight: 3.0 },
          { center: cx + 5.8, width: 3.4, sillHeight: 1.08, topHeight: 2.65 },
        ],
      }),
      ...buildWallAlongX({
        idPrefix: `cs_cyb_${tag}_f1_n`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: -35.0,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_alley_wall",
        buildingId: bId,
        openings: [{ center: cx, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `cs_cyb_${tag}_f1_in`,
        x: inX,
        startZ: -34.65,
        endZ: -15.35,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_alley_wall",
        buildingId: bId,
        openings: [{ center: -25.0, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `cs_cyb_${tag}_f1_out`,
        x: outX,
        startZ: -34.65,
        endZ: -15.35,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_alley_wall",
        buildingId: bId,
        openings: [{ center: -25.0, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
      }),
      // Interior Cyber Café Secret Admin Backroom Divider (z = -30.5) with crouch-only hatch!
      ...buildWallAlongX({
        idPrefix: `cs_cyb_${tag}_div`,
        startX: xMin + 0.35,
        endX: xMax - 0.35,
        z: -30.5,
        thickness: 0.55,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_wood_shutter",
        buildingId: bId,
        isInterior: true,
        openings: [
          { center: cx - side * 5.5, width: 2.6, sillHeight: 0, topHeight: 3.0 },
          { center: cx, width: 2.2, sillHeight: 0, topHeight: 1.5 }, // Secret crouch hatch!
        ],
      }),
      { id: `cs_cyb_${tag}_desk`, x: cx, y: 0, z: -22.2, w: 5.8, h: 1.05, d: 1.1, surface: "cover", style: "shop_counter", walkableTop: true, buildingId: bId, isInterior: true },

      // 2nd Floor Slab (y = 3.8..4.2, with cantilevered South Balcony!)
      { id: `cs_cyb_${tag}_f2_slab`, x: cx, y: F1_CEIL, z: -24.5, w: 20.7, h: 0.4, d: 21.7, surface: "platform", style: "casa_artdeco", walkableTop: true, buildingId: bId, teamTint: team },
      // Exterior Ramp Top Bridge Landing (connects ramp at x = ±44.8 cleanly, leaving 2.2m clear corridor outside ground door!)
      { id: `cs_cyb_${tag}_ramp_bridge`, x: side * 43.6, y: F1_CEIL, z: -28.8, w: 5.8, h: 0.4, d: 3.6, surface: "platform", style: "casa_sidewalk", walkableTop: true, buildingId: bId },
      { id: `cs_cyb_${tag}_ramp_stop`, x: side * 43.6, y: F2_Y, z: -30.4, w: 5.8, h: 1.08, d: 0.45, surface: "cover", style: "casa_balcony_rail", buildingId: bId, teamTint: team },

      // 2nd Floor Apartment Walls (set back at z = -17.6 for South Boulevard Balcony!)
      ...buildWallAlongX({
        idPrefix: `cs_cyb_${tag}_f2_s`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: -17.6,
        thickness: 0.65,
        baseY: F2_Y,
        height: F2_CEIL - F2_Y,
        style: "casa_artdeco",
        buildingId: bId,
        teamTint: team,
        openings: [
          { center: cx - 5.5, width: 3.2, sillHeight: 1.08, topHeight: 2.6 },
          { center: cx, width: 3.4, sillHeight: 0, topHeight: 2.9 },
          { center: cx + 5.5, width: 3.2, sillHeight: 1.08, topHeight: 2.6 },
        ],
      }),
      ...buildWallAlongX({
        idPrefix: `cs_cyb_${tag}_f2_n`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: -35.0,
        thickness: 0.65,
        baseY: F2_Y,
        height: F2_CEIL - F2_Y,
        style: "casa_artdeco",
        buildingId: bId,
        openings: [{ center: cx, width: 3.4, sillHeight: 1.08, topHeight: 2.6 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `cs_cyb_${tag}_f2_in`,
        x: inX,
        startZ: -34.65,
        endZ: -17.9,
        thickness: 0.65,
        baseY: F2_Y,
        height: F2_CEIL - F2_Y,
        style: "casa_artdeco",
        buildingId: bId,
        openings: [{ center: -29.0, width: 3.4, sillHeight: 0, topHeight: 2.9 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `cs_cyb_${tag}_f2_out`,
        x: outX,
        startZ: -34.65,
        endZ: -17.9,
        thickness: 0.65,
        baseY: F2_Y,
        height: F2_CEIL - F2_Y,
        style: "casa_artdeco",
        buildingId: bId,
        openings: [{ center: -28.8, width: 3.4, sillHeight: 0, topHeight: 2.9 }],
      }),
      // 2nd Floor Balcony Railings
      { id: `cs_cyb_${tag}_balc_r1`, x: cx - 5.5, y: F2_Y, z: -13.9, w: 6.2, h: 1.02, d: 0.45, surface: "cover", style: "casa_balcony_rail", buildingId: bId, teamTint: team },
      { id: `cs_cyb_${tag}_balc_r2`, x: cx + 5.5, y: F2_Y, z: -13.9, w: 6.2, h: 1.02, d: 0.45, surface: "cover", style: "casa_balcony_rail", buildingId: bId, teamTint: team },

      // 2nd-Floor Alley Skybridge (z = -29.0 -> open sky above for 2nd->3rd Bounce Pad!)
      { id: `cs_bridge2_${tag}`, x: side * 18.0, y: F1_CEIL, z: -29.0, w: 6.8, h: 0.4, d: 3.8, surface: "platform", style: "casa_rooftop", walkableTop: true, buildingId: `bridge_${tag}` },

      // 3rd Floor Rooftop / السطح (y = 7.8..8.2, spans z ∈ [-35.35, -17.25])
      { id: `cs_cyb_${tag}_f3_roof`, x: cx, y: F2_CEIL, z: -26.3, w: 20.7, h: 0.4, d: 18.1, surface: "roof", style: "casa_rooftop", walkableTop: true, buildingId: bId, teamTint: team },
      { id: `cs_cyb_${tag}_f3_par_s1`, x: cx - 6.0, y: F3_Y, z: -17.5, w: 7.2, h: 1.08, d: 0.5, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team },
      { id: `cs_cyb_${tag}_f3_par_s2`, x: cx + 6.0, y: F3_Y, z: -17.5, w: 7.2, h: 1.08, d: 0.5, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team },

      // 3rd-Floor High-Altitude Skybridge (z = -21.0, connects Cyber Roof <-> Café Casablanca 3rd-Floor Roof!)
      { id: `cs_bridge3_${tag}`, x: side * 18.0, y: F2_CEIL, z: -21.0, w: 6.8, h: 0.4, d: 3.6, surface: "platform", style: "casa_rooftop", walkableTop: true, buildingId: `bridge3_${tag}` },
      { id: `cs_bridge3_${tag}_rail`, x: side * 18.0, y: F3_Y, z: -19.4, w: 5.8, h: 0.96, d: 0.4, surface: "cover", style: "casa_balcony_rail", buildingId: `bridge3_${tag}` },

      // 4th-Tier Art-Deco High-Rise Sniper Perch (y = 11.0..11.4, right at the Boulevard front edge z ∈ [-23.4, -17.8] for commanding downward sniper sightlines! Bounce pad sits behind at z = -26.2 with open sky!)
      { id: `cs_perch_${tag}_p1`, x: cx - 2.8, y: F3_Y, z: -23.0, w: 0.65, h: PERCH_BOT - F3_Y, d: 0.65, surface: "wall", style: "casa_artdeco", buildingId: bId },
      { id: `cs_perch_${tag}_p2`, x: cx + 2.8, y: F3_Y, z: -23.0, w: 0.65, h: PERCH_BOT - F3_Y, d: 0.65, surface: "wall", style: "casa_artdeco", buildingId: bId },
      { id: `cs_perch_${tag}_p3`, x: cx - 2.8, y: F3_Y, z: -18.2, w: 0.65, h: PERCH_BOT - F3_Y, d: 0.65, surface: "wall", style: "casa_artdeco", buildingId: bId },
      { id: `cs_perch_${tag}_p4`, x: cx + 2.8, y: F3_Y, z: -18.2, w: 0.65, h: PERCH_BOT - F3_Y, d: 0.65, surface: "wall", style: "casa_artdeco", buildingId: bId },
      { id: `cs_perch_${tag}_deck`, x: cx, y: PERCH_BOT, z: -20.6, w: 6.6, h: 0.4, d: 5.6, surface: "roof", style: "casa_rooftop", walkableTop: true, buildingId: bId, teamTint: team },
      // Sniper Perch Battlements (open north entry for bounce landing + crisp south sniper peek slot overlooking Boulevard!)
      { id: `cs_perch_${tag}_par_s1`, x: cx - 2.2, y: PERCH_Y, z: -18.0, w: 2.0, h: 1.04, d: 0.45, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team },
      { id: `cs_perch_${tag}_par_s2`, x: cx + 2.2, y: PERCH_Y, z: -18.0, w: 2.0, h: 1.04, d: 0.45, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team },
      { id: `cs_perch_${tag}_par_n1`, x: cx - 2.2, y: PERCH_Y, z: -23.2, w: 2.0, h: 1.04, d: 0.45, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team },
      { id: `cs_perch_${tag}_par_n2`, x: cx + 2.2, y: PERCH_Y, z: -23.2, w: 2.0, h: 1.04, d: 0.45, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team }
    );
  }

  // =========================================================================
  // BUILDINGS N5 & N6: RED PETIT-TAXI GARAGES (x = ±57, x ∈ [±48, ±66], z ∈ [-39, -17])
  // Enterable Mechanic Bays + Rolled Metal Shutters + Walkable Roof (4.2m)!
  // =========================================================================
  for (const side of [-1, 1] as const) {
    const tag = side < 0 ? "nw" : "ne";
    const team: SplatTeam = side < 0 ? "cyan" : "coral";
    const cx = side * 57.0;
    const xMin = cx - 9.0;
    const xMax = cx + 9.0;
    const bId = `garage_${tag}`;

    boxes.push(
      ...buildWallAlongX({
        idPrefix: `cs_gar_${tag}_s`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: -17.0,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_shop_shutter",
        buildingId: bId,
        teamTint: team,
        openings: [{ center: cx, width: 4.8, sillHeight: 0, topHeight: 3.1 }],
      }),
      ...buildWallAlongX({
        idPrefix: `cs_gar_${tag}_n`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: -39.0,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_alley_wall",
        buildingId: bId,
        openings: [{ center: cx, width: 3.6, sillHeight: 0, topHeight: 3.0 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `cs_gar_${tag}_w`,
        x: xMin,
        startZ: -38.65,
        endZ: -17.35,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_alley_wall",
        buildingId: bId,
        openings: [{ center: -28.0, width: 3.6, sillHeight: 0, topHeight: 3.0 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `cs_gar_${tag}_e`,
        x: xMax,
        startZ: -38.65,
        endZ: -17.35,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_alley_wall",
        buildingId: bId,
        openings: [{ center: -28.0, width: 3.6, sillHeight: 0, topHeight: 3.0 }],
      }),
      // Garage interior hydraulic lift & tool crate hiding alcoves
      { id: `cs_gar_${tag}_cov1`, x: cx - side * 3.6, y: 0, z: -24.0, w: 2.2, h: 1.15, d: 2.2, surface: "cover", style: "metal_crate", walkableTop: true, buildingId: bId, isInterior: true },
      { id: `cs_gar_${tag}_cov2`, x: cx + side * 3.6, y: 0, z: -32.0, w: 2.2, h: 1.15, d: 2.2, surface: "cover", style: "metal_crate", walkableTop: true, buildingId: bId, isInterior: true },
      // Walkable Garage Roof (y = 3.8..4.2)
      { id: `cs_gar_${tag}_roof`, x: cx, y: F1_CEIL, z: -28.0, w: 18.7, h: 0.4, d: 22.7, surface: "roof", style: "casa_rooftop", walkableTop: true, buildingId: bId, teamTint: team },
      { id: `cs_gar_${tag}_par_s1`, x: cx - 5.5, y: F2_Y, z: -17.0, w: 5.8, h: 1.05, d: 0.5, surface: "cover", style: "casa_balcony_rail", buildingId: bId, teamTint: team },
      { id: `cs_gar_${tag}_par_s2`, x: cx + 5.5, y: F2_Y, z: -17.0, w: 5.8, h: 1.05, d: 0.5, surface: "cover", style: "casa_balcony_rail", buildingId: bId, teamTint: team }
    );
  }

  // =========================================================================
  // BUILDING S1: MAHLABA SAADA DAIRY BAR & APARTMENTS (x ∈ [-15, 15], z ∈ [15, 34])
  // Ground Juice Bar + Secret Crouch Closet behind Counter + 2nd Floor (4.2m) + 3rd Floor Roof (8.2m)!
  // =========================================================================
  boxes.push(
    ...buildWallAlongX({
      idPrefix: "cs_mah_f1_n",
      startX: -15.35,
      endX: 15.35,
      z: 15.0,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_artdeco",
      buildingId: "mahlaba",
      openings: [
        { center: -8.5, width: 4.2, sillHeight: 1.08, topHeight: 2.65 },
        { center: 0, width: 3.8, sillHeight: 0, topHeight: 3.0 },
        { center: 8.5, width: 4.2, sillHeight: 1.08, topHeight: 2.65 },
      ],
    }),
    ...buildWallAlongX({
      idPrefix: "cs_mah_f1_s",
      startX: -15.35,
      endX: 15.35,
      z: 34.0,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_alley_wall",
      buildingId: "mahlaba",
      openings: [
        { center: -8.5, width: 3.0, sillHeight: 0, topHeight: 3.0 },
        { center: 0, width: 3.2, sillHeight: 1.08, topHeight: 2.65 },
        { center: 8.5, width: 3.0, sillHeight: 0, topHeight: 3.0 },
      ],
    }),
    ...buildWallAlongZ({
      idPrefix: "cs_mah_f1_w",
      x: -15.0,
      startZ: 15.35,
      endZ: 33.65,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_alley_wall",
      buildingId: "mahlaba",
      openings: [{ center: 24.5, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
    }),
    ...buildWallAlongZ({
      idPrefix: "cs_mah_f1_e",
      x: 15.0,
      startZ: 15.35,
      endZ: 33.65,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_alley_wall",
      buildingId: "mahlaba",
      openings: [{ center: 24.5, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
    }),
    // Mahlaba Juice Counter & Secret Juice-Storage Closet Divider (z = 27.8, center crouch hatch!)
    { id: "cs_mah_counter", x: 0, y: 0, z: 23.4, w: 7.4, h: 1.08, d: 1.0, surface: "cover", style: "shop_counter", walkableTop: true, buildingId: "mahlaba", isInterior: true },
    ...buildWallAlongX({
      idPrefix: "cs_mah_div",
      startX: -14.65,
      endX: 14.65,
      z: 27.8,
      thickness: 0.55,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_cafe_tile",
      buildingId: "mahlaba",
      isInterior: true,
      openings: [
        { center: -9.0, width: 2.8, sillHeight: 0, topHeight: 3.0 },
        { center: 0, width: 2.2, sillHeight: 0, topHeight: 1.5 }, // Secret crouch hatch!
        { center: 9.0, width: 2.8, sillHeight: 0, topHeight: 3.0 },
      ],
    }),

    // 2nd Floor Slab (cantilevered North Balcony overlooking Boulevard!)
    { id: "cs_mah_f2_slab", x: 0, y: F1_CEIL, z: 24.0, w: 30.7, h: 0.4, d: 20.7, surface: "platform", style: "casa_artdeco", walkableTop: true, buildingId: "mahlaba" },
    ...buildWallAlongX({
      idPrefix: "cs_mah_f2_n",
      startX: -15.35,
      endX: 15.35,
      z: 17.6,
      thickness: 0.65,
      baseY: F2_Y,
      height: F2_CEIL - F2_Y,
      style: "casa_artdeco",
      buildingId: "mahlaba",
      openings: [
        { center: -9.5, width: 3.6, sillHeight: 0, topHeight: 2.9 },
        { center: 0, width: 3.8, sillHeight: 0, topHeight: 2.9 },
        { center: 9.5, width: 3.6, sillHeight: 0, topHeight: 2.9 },
      ],
    }),
    ...buildWallAlongX({
      idPrefix: "cs_mah_f2_s",
      startX: -15.35,
      endX: 15.35,
      z: 34.0,
      thickness: 0.65,
      baseY: F2_Y,
      height: F2_CEIL - F2_Y,
      style: "casa_alley_wall",
      buildingId: "mahlaba",
      openings: [
        { center: -8.0, width: 3.4, sillHeight: 0, topHeight: 2.9 },
        { center: 0, width: 3.2, sillHeight: 1.08, topHeight: 2.6 },
        { center: 8.0, width: 3.4, sillHeight: 0, topHeight: 2.9 },
      ],
    }),
    ...buildWallAlongZ({
      idPrefix: "cs_mah_f2_w",
      x: -15.0,
      startZ: 17.9,
      endZ: 33.65,
      thickness: 0.65,
      baseY: F2_Y,
      height: F2_CEIL - F2_Y,
      style: "casa_artdeco",
      buildingId: "mahlaba",
      openings: [{ center: 29.0, width: 3.4, sillHeight: 0, topHeight: 2.9 }],
    }),
    ...buildWallAlongZ({
      idPrefix: "cs_mah_f2_e",
      x: 15.0,
      startZ: 17.9,
      endZ: 33.65,
      thickness: 0.65,
      baseY: F2_Y,
      height: F2_CEIL - F2_Y,
      style: "casa_artdeco",
      buildingId: "mahlaba",
      openings: [{ center: 29.0, width: 3.4, sillHeight: 0, topHeight: 2.9 }],
    }),
    // 2nd Floor North Balcony Railings
    { id: "cs_mah_balc_rail_c", x: 0, y: F2_Y, z: 13.9, w: 12.0, h: 1.02, d: 0.45, surface: "cover", style: "casa_balcony_rail", buildingId: "mahlaba" },
    { id: "cs_mah_balc_rail_w", x: -13.8, y: F2_Y, z: 13.9, w: 3.0, h: 1.02, d: 0.45, surface: "cover", style: "casa_balcony_rail", buildingId: "mahlaba" },
    { id: "cs_mah_balc_rail_e", x: 13.8, y: F2_Y, z: 13.9, w: 3.0, h: 1.02, d: 0.45, surface: "cover", style: "casa_balcony_rail", buildingId: "mahlaba" },

    // 3rd Floor Walkable Rooftop ("السطح", y = 7.8..8.2)
    { id: "cs_mah_f3_roof", x: 0, y: F2_CEIL, z: 25.8, w: 30.7, h: 0.4, d: 17.1, surface: "roof", style: "casa_rooftop", walkableTop: true, buildingId: "mahlaba" },
    { id: "cs_mah_f3_par_1", x: -11.5, y: F3_Y, z: 17.5, w: 6.2, h: 1.08, d: 0.5, surface: "cover", style: "sniper_parapet", buildingId: "mahlaba" },
    { id: "cs_mah_f3_par_2", x: -3.4, y: F3_Y, z: 17.5, w: 4.8, h: 1.08, d: 0.5, surface: "cover", style: "sniper_parapet", buildingId: "mahlaba" },
    { id: "cs_mah_f3_par_3", x: 3.4, y: F3_Y, z: 17.5, w: 4.8, h: 1.08, d: 0.5, surface: "cover", style: "sniper_parapet", buildingId: "mahlaba" },
    { id: "cs_mah_f3_par_4", x: 11.5, y: F3_Y, z: 17.5, w: 6.2, h: 1.08, d: 0.5, surface: "cover", style: "sniper_parapet", buildingId: "mahlaba" }
  );

  // =========================================================================
  // BUILDING S2: DERB SHOPS & ALLEY LABYRINTH (x ∈ [-13, 13], z ∈ [40, 58])
  // Separated from Mahlaba by 6m-wide East-West Derb Alley ("درب السعادة")!
  // =========================================================================
  boxes.push(
    ...buildWallAlongX({
      idPrefix: "cs_dshop_n",
      startX: -13.35,
      endX: 13.35,
      z: 40.0,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_alley_wall",
      buildingId: "derb_shops",
      openings: [
        { center: -7.5, width: 3.2, sillHeight: 1.08, topHeight: 2.65 },
        { center: 0, width: 3.4, sillHeight: 0, topHeight: 3.0 },
        { center: 7.5, width: 3.2, sillHeight: 1.08, topHeight: 2.65 },
      ],
    }),
    ...buildWallAlongX({
      idPrefix: "cs_dshop_s",
      startX: -13.35,
      endX: 13.35,
      z: 58.0,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_alley_wall",
      buildingId: "derb_shops",
      openings: [
        { center: -8.5, width: 2.8, sillHeight: 0, topHeight: 3.0 },
        { center: 8.5, width: 2.8, sillHeight: 0, topHeight: 3.0 },
      ],
    }),
    ...buildWallAlongZ({
      idPrefix: "cs_dshop_w",
      x: -13.0,
      startZ: 40.35,
      endZ: 57.65,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_alley_wall",
      buildingId: "derb_shops",
      openings: [{ center: 49.0, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
    }),
    ...buildWallAlongZ({
      idPrefix: "cs_dshop_e",
      x: 13.0,
      startZ: 40.35,
      endZ: 57.65,
      thickness: 0.7,
      baseY: 0,
      height: F1_CEIL,
      style: "casa_alley_wall",
      buildingId: "derb_shops",
      openings: [{ center: 49.0, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
    }),
    { id: "cs_dshop_cov", x: 0, y: 0, z: 49.0, w: 3.6, h: 1.08, d: 2.4, surface: "cover", style: "crate", walkableTop: true, buildingId: "derb_shops", isInterior: true },
    { id: "cs_dshop_roof", x: 0, y: F1_CEIL, z: 49.0, w: 26.7, h: 0.4, d: 18.7, surface: "roof", style: "casa_rooftop", walkableTop: true, buildingId: "derb_shops" },
    // 2 South Derb Skybridges connecting Derb Shops Roof <-> Mahlaba 2nd Floor!
    { id: "cs_dshop_bridge_w", x: -8.0, y: F1_CEIL, z: 37.0, w: 4.4, h: 0.4, d: 6.8, surface: "platform", style: "casa_rooftop", walkableTop: true, buildingId: "derb_shops" },
    { id: "cs_dshop_bridge_e", x: 8.0, y: F1_CEIL, z: 37.0, w: 4.4, h: 0.4, d: 6.8, surface: "platform", style: "casa_rooftop", walkableTop: true, buildingId: "derb_shops" }
  );

  // =========================================================================
  // BUILDINGS S3 & S4: SNIPER BARBER & DERB APARTMENTS (x = ±31, z ∈ [15, 35])
  // Ground Barber Shop + 2nd Floor Balcony (4.2m) + 3rd Floor Sniper Roof (8.2m)!
  // =========================================================================
  for (const side of [-1, 1] as const) {
    const tag = side < 0 ? "sw" : "se";
    const team: SplatTeam = side < 0 ? "cyan" : "coral";
    const cx = side * 31.0;
    const xMin = cx - 10.0;
    const xMax = cx + 10.0;
    const inX = side < 0 ? xMax : xMin;
    const outX = side < 0 ? xMin : xMax;
    const bId = `barber_${tag}`;

    boxes.push(
      ...buildWallAlongX({
        idPrefix: `cs_barb_${tag}_f1_n`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: 15.0,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_artdeco",
        buildingId: bId,
        teamTint: team,
        openings: [
          { center: cx - 5.8, width: 3.4, sillHeight: 1.08, topHeight: 2.65 },
          { center: cx, width: 3.6, sillHeight: 0, topHeight: 3.0 },
          { center: cx + 5.8, width: 3.4, sillHeight: 1.08, topHeight: 2.65 },
        ],
      }),
      ...buildWallAlongX({
        idPrefix: `cs_barb_${tag}_f1_s`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: 35.0,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_alley_wall",
        buildingId: bId,
        openings: [{ center: cx, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `cs_barb_${tag}_f1_in`,
        x: inX,
        startZ: 15.35,
        endZ: 34.65,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_alley_wall",
        buildingId: bId,
        openings: [{ center: 25.0, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `cs_barb_${tag}_f1_out`,
        x: outX,
        startZ: 15.35,
        endZ: 34.65,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_alley_wall",
        buildingId: bId,
        openings: [{ center: 25.0, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
      }),
      // Barber interior counter & waiting bench cover
      { id: `cs_barb_${tag}_cov`, x: cx, y: 0, z: 25.0, w: 4.4, h: 1.08, d: 1.2, surface: "cover", style: "shop_counter", walkableTop: true, buildingId: bId, isInterior: true },

      // 2nd Floor Slab + Exterior Ramp Top Bridge Landing
      { id: `cs_barb_${tag}_f2_slab`, x: cx, y: F1_CEIL, z: 24.5, w: 20.7, h: 0.4, d: 21.7, surface: "platform", style: "casa_artdeco", walkableTop: true, buildingId: bId, teamTint: team },
      { id: `cs_barb_${tag}_ramp_bridge`, x: side * 43.6, y: F1_CEIL, z: 28.8, w: 5.8, h: 0.4, d: 3.6, surface: "platform", style: "casa_sidewalk", walkableTop: true, buildingId: bId },
      { id: `cs_barb_${tag}_ramp_stop`, x: side * 43.6, y: F2_Y, z: 30.4, w: 5.8, h: 1.08, d: 0.45, surface: "cover", style: "casa_balcony_rail", buildingId: bId, teamTint: team },

      ...buildWallAlongX({
        idPrefix: `cs_barb_${tag}_f2_n`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: 17.6,
        thickness: 0.65,
        baseY: F2_Y,
        height: F2_CEIL - F2_Y,
        style: "casa_artdeco",
        buildingId: bId,
        teamTint: team,
        openings: [
          { center: cx - 5.5, width: 3.2, sillHeight: 1.08, topHeight: 2.6 },
          { center: cx, width: 3.4, sillHeight: 0, topHeight: 2.9 },
          { center: cx + 5.5, width: 3.2, sillHeight: 1.08, topHeight: 2.6 },
        ],
      }),
      ...buildWallAlongX({
        idPrefix: `cs_barb_${tag}_f2_s`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: 35.0,
        thickness: 0.65,
        baseY: F2_Y,
        height: F2_CEIL - F2_Y,
        style: "casa_artdeco",
        buildingId: bId,
        openings: [{ center: cx, width: 3.4, sillHeight: 1.08, topHeight: 2.6 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `cs_barb_${tag}_f2_in`,
        x: inX,
        startZ: 17.9,
        endZ: 34.65,
        thickness: 0.65,
        baseY: F2_Y,
        height: F2_CEIL - F2_Y,
        style: "casa_artdeco",
        buildingId: bId,
        openings: [{ center: 29.0, width: 3.4, sillHeight: 0, topHeight: 2.9 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `cs_barb_${tag}_f2_out`,
        x: outX,
        startZ: 17.9,
        endZ: 34.65,
        thickness: 0.65,
        baseY: F2_Y,
        height: F2_CEIL - F2_Y,
        style: "casa_artdeco",
        buildingId: bId,
        openings: [{ center: 28.8, width: 3.4, sillHeight: 0, topHeight: 2.9 }],
      }),
      { id: `cs_barb_${tag}_balc_r1`, x: cx - 5.5, y: F2_Y, z: 13.9, w: 6.2, h: 1.02, d: 0.45, surface: "cover", style: "casa_balcony_rail", buildingId: bId, teamTint: team },
      { id: `cs_barb_${tag}_balc_r2`, x: cx + 5.5, y: F2_Y, z: 13.9, w: 6.2, h: 1.02, d: 0.45, surface: "cover", style: "casa_balcony_rail", buildingId: bId, teamTint: team },

      // 2nd-Floor Alley Skybridge (z = 29.0 -> open sky above for 2nd->3rd Bounce Pad!)
      { id: `cs_bridge2_${tag}`, x: side * 18.0, y: F1_CEIL, z: 29.0, w: 6.8, h: 0.4, d: 3.8, surface: "platform", style: "casa_rooftop", walkableTop: true, buildingId: `bridge_${tag}` },

      // 3rd Floor Sniper Rooftop (y = 7.8..8.2)
      { id: `cs_barb_${tag}_f3_roof`, x: cx, y: F2_CEIL, z: 26.3, w: 20.7, h: 0.4, d: 18.1, surface: "roof", style: "casa_rooftop", walkableTop: true, buildingId: bId, teamTint: team },
      { id: `cs_barb_${tag}_f3_par_n1`, x: cx - 6.0, y: F3_Y, z: 17.5, w: 7.2, h: 1.08, d: 0.5, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team },
      { id: `cs_barb_${tag}_f3_par_n2`, x: cx + 6.0, y: F3_Y, z: 17.5, w: 7.2, h: 1.08, d: 0.5, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team },
      // 3rd-Floor Skybridge (z = 21.0) to Mahlaba 3rd-Floor Roof!
      { id: `cs_bridge3_${tag}`, x: side * 18.0, y: F2_CEIL, z: 21.0, w: 6.8, h: 0.4, d: 3.6, surface: "platform", style: "casa_rooftop", walkableTop: true, buildingId: `bridge3_${tag}` },
      { id: `cs_bridge3_${tag}_rail`, x: side * 18.0, y: F3_Y, z: 19.4, w: 5.8, h: 0.96, d: 0.4, surface: "cover", style: "casa_balcony_rail", buildingId: `bridge3_${tag}` }
    );
  }

  // =========================================================================
  // BUILDINGS S5 & S6: CORNER HANOUT & CARPET DERB (x = ±57, x ∈ [±48, ±66], z ∈ [17, 39])
  // Stealth Flank Highway from Spawn + Walkable Roof (4.2m)!
  // =========================================================================
  for (const side of [-1, 1] as const) {
    const tag = side < 0 ? "sw" : "se";
    const team: SplatTeam = side < 0 ? "cyan" : "coral";
    const cx = side * 57.0;
    const xMin = cx - 9.0;
    const xMax = cx + 9.0;
    const bId = `hanout_derb_${tag}`;

    boxes.push(
      ...buildWallAlongX({
        idPrefix: `cs_hnd_${tag}_n`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: 17.0,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_shop_shutter",
        buildingId: bId,
        teamTint: team,
        openings: [{ center: cx, width: 4.4, sillHeight: 0, topHeight: 3.0 }],
      }),
      ...buildWallAlongX({
        idPrefix: `cs_hnd_${tag}_s`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: 39.0,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_alley_wall",
        buildingId: bId,
        openings: [{ center: cx, width: 3.6, sillHeight: 0, topHeight: 3.0 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `cs_hnd_${tag}_w`,
        x: xMin,
        startZ: 17.35,
        endZ: 38.65,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_alley_wall",
        buildingId: bId,
        openings: [{ center: 28.0, width: 3.6, sillHeight: 0, topHeight: 3.0 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `cs_hnd_${tag}_e`,
        x: xMax,
        startZ: 17.35,
        endZ: 38.65,
        thickness: 0.7,
        baseY: 0,
        height: F1_CEIL,
        style: "casa_alley_wall",
        buildingId: bId,
        openings: [{ center: 28.0, width: 3.6, sillHeight: 0, topHeight: 3.0 }],
      }),
      { id: `cs_hnd_${tag}_cov1`, x: cx - side * 3.6, y: 0, z: 24.0, w: 2.4, h: 1.12, d: 1.8, surface: "cover", style: "crate", walkableTop: true, buildingId: bId, isInterior: true },
      { id: `cs_hnd_${tag}_cov2`, x: cx + side * 3.6, y: 0, z: 32.0, w: 2.4, h: 1.12, d: 1.8, surface: "cover", style: "crate", walkableTop: true, buildingId: bId, isInterior: true },
      { id: `cs_hnd_${tag}_roof`, x: cx, y: F1_CEIL, z: 28.0, w: 18.7, h: 0.4, d: 22.7, surface: "roof", style: "casa_rooftop", walkableTop: true, buildingId: bId, teamTint: team },
      { id: `cs_hnd_${tag}_par_n1`, x: cx - 5.5, y: F2_Y, z: 17.0, w: 5.8, h: 1.05, d: 0.5, surface: "cover", style: "casa_balcony_rail", buildingId: bId, teamTint: team },
      { id: `cs_hnd_${tag}_par_n2`, x: cx + 5.5, y: F2_Y, z: 17.0, w: 5.8, h: 1.05, d: 0.5, surface: "cover", style: "casa_balcony_rail", buildingId: bId, teamTint: team }
    );
  }

  return boxes;
}

// 4 Wide Exterior Ramps (climbing cleanly from street y=0 to 2nd Floor y=4.2m with 2.2m clear alley corridors!)
const CASA_RAMPS: ArenaRamp[] = [
  { id: "cs_ramp_cyb_nw", x: -44.8, z: -22.6, w: 3.2, d: 8.8, yLow: 0, yHigh: F2_Y, dir: "-z", style: "sandstone" },
  { id: "cs_ramp_cyb_ne", x: 44.8, z: -22.6, w: 3.2, d: 8.8, yLow: 0, yHigh: F2_Y, dir: "-z", style: "sandstone" },
  { id: "cs_ramp_barb_sw", x: -44.8, z: 22.6, w: 3.2, d: 8.8, yLow: 0, yHigh: F2_Y, dir: "+z", style: "carpet_stairs" },
  { id: "cs_ramp_barb_se", x: 44.8, z: 22.6, w: 3.2, d: 8.8, yLow: 0, yHigh: F2_Y, dir: "+z", style: "carpet_stairs" },
];

const CASA_ARCHES: ArenaArch[] = [
  // Grand Boulevard Mauresque Gate Arches
  { id: "cs_arch_west", x: -64.0, y: 0, z: 0, span: 11.4, height: 7.4, thickness: 1.6, pillarWidth: 1.5, openingHeight: 5.4, orientation: "ew", accent: "cyan" },
  { id: "cs_arch_east", x: 64.0, y: 0, z: 0, span: 11.4, height: 7.4, thickness: 1.6, pillarWidth: 1.5, openingHeight: 5.4, orientation: "ew", accent: "coral" },
  // Derb Alley Entrance Arches framing the tight North-South alleys!
  { id: "cs_arch_alley_nw", x: -18.0, y: 0, z: -15.0, span: 5.8, height: 4.8, thickness: 1.1, pillarWidth: 0.75, openingHeight: 3.7, orientation: "ns", accent: "gold" },
  { id: "cs_arch_alley_ne", x: 18.0, y: 0, z: -15.0, span: 5.8, height: 4.8, thickness: 1.1, pillarWidth: 0.75, openingHeight: 3.7, orientation: "ns", accent: "gold" },
  { id: "cs_arch_alley_sw", x: -18.0, y: 0, z: 15.0, span: 5.8, height: 4.8, thickness: 1.1, pillarWidth: 0.75, openingHeight: 3.7, orientation: "ns", accent: "gold" },
  { id: "cs_arch_alley_se", x: 18.0, y: 0, z: 15.0, span: 5.8, height: 4.8, thickness: 1.1, pillarWidth: 0.75, openingHeight: 3.7, orientation: "ns", accent: "gold" },
];

const CASA_INFLATABLES: ArenaInflatable[] = [
  { id: "cs_inf_mid_nw", x: -19.5, y: 0, z: -4.2, w: 1.8, h: 1.12, d: 3.0, shape: "bunker", teamTint: "cyan" },
  { id: "cs_inf_mid_ne", x: 19.5, y: 0, z: -4.2, w: 1.8, h: 1.12, d: 3.0, shape: "bunker", teamTint: "coral" },
  { id: "cs_inf_mid_sw", x: -19.5, y: 0, z: 4.2, w: 1.8, h: 1.12, d: 3.0, shape: "bunker", teamTint: "cyan" },
  { id: "cs_inf_mid_se", x: 19.5, y: 0, z: 4.2, w: 1.8, h: 1.12, d: 3.0, shape: "bunker", teamTint: "coral" },
  { id: "cs_inf_out_nw", x: -58.5, y: 0, z: -5.2, w: 2.2, h: 1.12, d: 2.2, shape: "cylinder", teamTint: "cyan" },
  { id: "cs_inf_out_ne", x: 58.5, y: 0, z: -5.2, w: 2.2, h: 1.12, d: 2.2, shape: "cylinder", teamTint: "coral" },
  { id: "cs_inf_out_sw", x: -58.5, y: 0, z: 5.2, w: 2.2, h: 1.12, d: 2.2, shape: "cylinder", teamTint: "cyan" },
  { id: "cs_inf_out_se", x: 58.5, y: 0, z: 5.2, w: 2.2, h: 1.12, d: 2.2, shape: "cylinder", teamTint: "coral" },
];

const CASA_BOUNCE_PADS: ArenaBouncePad[] = [
  // 2 Clock Plaza Flying Carpets -> Launch onto Place des Nations Clock Terrace (y = 4.2m)!
  { id: "cs_pad_clock_n", x: 0, y: 0, z: -7.3, radius: 1.45, launchVy: 16.8, launchVz: 4.6, cooldownMs: 450, style: "flying_carpet", labelAr: "زربية برج الساعة 🕰️", labelEn: "Clock Carpet", colorHex: "#fbbf24" },
  { id: "cs_pad_clock_s", x: 0, y: 0, z: 7.3, radius: 1.45, launchVy: 16.8, launchVz: -4.6, cooldownMs: 450, style: "flying_carpet", labelAr: "زربية برج الساعة 🕰️", labelEn: "Clock Carpet", colorHex: "#fbbf24" },

  // 4 Boulevard Sidewalk Launchers -> Straight onto Café Casablanca & Mahlaba 2nd-Floor Balconies (y = 4.2m)!
  { id: "cs_pad_cafe_w", x: -9.5, y: 0, z: -11.6, radius: 1.4, launchVy: 16.8, launchVz: -4.8, cooldownMs: 450, style: "flying_carpet", labelAr: "بلكون مقهى كازا ☕", labelEn: "Café Balcony", colorHex: "#00f2fe", teamTint: "cyan" },
  { id: "cs_pad_cafe_e", x: 9.5, y: 0, z: -11.6, radius: 1.4, launchVy: 16.8, launchVz: -4.8, cooldownMs: 450, style: "flying_carpet", labelAr: "بلكون مقهى كازا ☕", labelEn: "Café Balcony", colorHex: "#ff4b6e", teamTint: "coral" },
  { id: "cs_pad_mah_w", x: -9.5, y: 0, z: 11.6, radius: 1.4, launchVy: 16.8, launchVz: 4.8, cooldownMs: 450, style: "flying_carpet", labelAr: "بلكون المحلبة 🥛", labelEn: "Mahlaba Balcony", colorHex: "#00f2fe", teamTint: "cyan" },
  { id: "cs_pad_mah_e", x: 9.5, y: 0, z: 11.6, radius: 1.4, launchVy: 16.8, launchVz: 4.8, cooldownMs: 450, style: "flying_carpet", labelAr: "بلكون المحلبة 🥛", labelEn: "Mahlaba Balcony", colorHex: "#ff4b6e", teamTint: "coral" },

  // 4 Outer Block Sidewalk Launchers -> Taxi Garage & Corner Hanout Roofs (y = 4.2m)!
  { id: "cs_pad_gar_nw", x: -57.0, y: 0, z: -14.6, radius: 1.4, launchVy: 16.8, launchVz: -4.8, cooldownMs: 450, style: "neon_spring", labelAr: "سطح كراج الطاكسي 🚕", labelEn: "Garage Roof", colorHex: "#38bdf8", teamTint: "cyan" },
  { id: "cs_pad_gar_ne", x: 57.0, y: 0, z: -14.6, radius: 1.4, launchVy: 16.8, launchVz: -4.8, cooldownMs: 450, style: "neon_spring", labelAr: "سطح كراج الطاكسي 🚕", labelEn: "Garage Roof", colorHex: "#fb7185", teamTint: "coral" },
  { id: "cs_pad_hnd_sw", x: -57.0, y: 0, z: 14.6, radius: 1.4, launchVy: 16.8, launchVz: 4.8, cooldownMs: 450, style: "flying_carpet", labelAr: "سطح درب الزرابي 🧵", labelEn: "Derb Roof", colorHex: "#38bdf8", teamTint: "cyan" },
  { id: "cs_pad_hnd_se", x: 57.0, y: 0, z: 14.6, radius: 1.4, launchVy: 16.8, launchVz: 4.8, cooldownMs: 450, style: "flying_carpet", labelAr: "سطح درب الزرابي 🧵", labelEn: "Derb Roof", colorHex: "#fb7185", teamTint: "coral" },

  // 4 Skybridge 2nd-Floor -> 3rd-Floor Rooftop Launchers (y = 4.2 -> 8.2m, 100% open sky overhead!)
  { id: "cs_pad_roof3_nw", x: -18.0, y: F2_Y, z: -29.0, radius: 1.3, launchVy: 16.8, launchVx: -5.2, cooldownMs: 500, style: "steam_geyser", labelAr: "السطح الطابق 3 📡", labelEn: "3rd Floor Roof", colorHex: "#00f2fe", teamTint: "cyan" },
  { id: "cs_pad_roof3_ne", x: 18.0, y: F2_Y, z: -29.0, radius: 1.3, launchVy: 16.8, launchVx: 5.2, cooldownMs: 500, style: "steam_geyser", labelAr: "السطح الطابق 3 📡", labelEn: "3rd Floor Roof", colorHex: "#ff4b6e", teamTint: "coral" },
  { id: "cs_pad_roof3_sw", x: -18.0, y: F2_Y, z: 29.0, radius: 1.3, launchVy: 16.8, launchVx: -5.2, cooldownMs: 500, style: "steam_geyser", labelAr: "السطح الطابق 3 📡", labelEn: "3rd Floor Roof", colorHex: "#00f2fe", teamTint: "cyan" },
  { id: "cs_pad_roof3_se", x: 18.0, y: F2_Y, z: 29.0, radius: 1.3, launchVy: 16.8, launchVx: 5.2, cooldownMs: 500, style: "steam_geyser", labelAr: "السطح الطابق 3 📡", labelEn: "3rd Floor Roof", colorHex: "#ff4b6e", teamTint: "coral" },

  // 2 High-Rise Sniper Perch Launchers (3rd-Floor Roof y = 8.2 -> 4th-Tier Boulevard Sniper Perch y = 11.4m!)
  { id: "cs_pad_perch_nw", x: -31.0, y: F3_Y, z: -26.2, radius: 1.3, launchVy: 15.2, launchVz: 5.4, cooldownMs: 500, style: "neon_spring", labelAr: "برج القناصة العالي 🦅", labelEn: "High Sniper Perch", colorHex: "#00f2fe", teamTint: "cyan" },
  { id: "cs_pad_perch_ne", x: 31.0, y: F3_Y, z: -26.2, radius: 1.3, launchVy: 15.2, launchVz: 5.4, cooldownMs: 500, style: "neon_spring", labelAr: "برج القناصة العالي 🦅", labelEn: "High Sniper Perch", colorHex: "#ff4b6e", teamTint: "coral" },
];

const CASA_PROPS: ArenaProp[] = [
  // Iconic Casablanca Place des Nations Art-Deco Clock Tower Spire!
  {
    id: "cs_prop_clock_tower",
    kind: "clock_tower_top",
    x: 0,
    y: F2_Y,
    z: 0,
    scale: 1.25,
    colorHex: "#fbbf24",
    hasCollider: true,
    colliderW: 2.6,
    colliderH: 6.2,
    colliderD: 2.6,
  },

  // 6 Classic Casablanca RED Petit-Taxis (jumpable & crouchable boulevard cover!)
  { id: "cs_taxi_w1", kind: "petit_taxi", x: -16.0, y: 0, z: 7.4, rotY: 0.12, colorHex: "#dc2626", textAr: "طاكسي كازا 🚕", textEn: "CASA TAXI", hasCollider: true, colliderW: 3.8, colliderH: 1.45, colliderD: 1.85, walkableTop: true },
  { id: "cs_taxi_e1", kind: "petit_taxi", x: 16.0, y: 0, z: 7.4, rotY: Math.PI - 0.12, colorHex: "#dc2626", textAr: "طاكسي كازا 🚕", textEn: "CASA TAXI", hasCollider: true, colliderW: 3.8, colliderH: 1.45, colliderD: 1.85, walkableTop: true },
  { id: "cs_taxi_w2", kind: "petit_taxi", x: -34.5, y: 0, z: -7.4, rotY: -0.1, colorHex: "#dc2626", textAr: "طاكسي كازا 🚕", textEn: "CASA TAXI", hasCollider: true, colliderW: 3.8, colliderH: 1.45, colliderD: 1.85, walkableTop: true },
  { id: "cs_taxi_e2", kind: "petit_taxi", x: 34.5, y: 0, z: -7.4, rotY: Math.PI + 0.1, colorHex: "#dc2626", textAr: "طاكسي كازا 🚕", textEn: "CASA TAXI", hasCollider: true, colliderW: 3.8, colliderH: 1.45, colliderD: 1.85, walkableTop: true },
  { id: "cs_taxi_w3", kind: "petit_taxi", x: -53.5, y: 0, z: 7.4, rotY: 0.08, colorHex: "#dc2626", textAr: "طاكسي كازا 🚕", textEn: "CASA TAXI", hasCollider: true, colliderW: 3.8, colliderH: 1.45, colliderD: 1.85, walkableTop: true },
  { id: "cs_taxi_e3", kind: "petit_taxi", x: 53.5, y: 0, z: 7.4, rotY: Math.PI - 0.08, colorHex: "#dc2626", textAr: "طاكسي كازا 🚕", textEn: "CASA TAXI", hasCollider: true, colliderW: 3.8, colliderH: 1.45, colliderD: 1.85, walkableTop: true },

  // 4 Casablanca Delivery Vans (heavy street cover + climbable roofs!)
  { id: "cs_van_w1", kind: "delivery_van", x: -24.8, y: 0, z: 7.8, rotY: 0.05, colorHex: "#f8fafc", teamTint: "cyan", hasCollider: true, colliderW: 4.5, colliderH: 2.1, colliderD: 2.1, walkableTop: true },
  { id: "cs_van_e1", kind: "delivery_van", x: 24.8, y: 0, z: 7.8, rotY: Math.PI - 0.05, colorHex: "#f8fafc", teamTint: "coral", hasCollider: true, colliderW: 4.5, colliderH: 2.1, colliderD: 2.1, walkableTop: true },
  { id: "cs_van_w2", kind: "delivery_van", x: -45.5, y: 0, z: -7.6, rotY: -0.06, colorHex: "#e0f2fe", teamTint: "cyan", hasCollider: true, colliderW: 4.5, colliderH: 2.1, colliderD: 2.1, walkableTop: true },
  { id: "cs_van_e2", kind: "delivery_van", x: 45.5, y: 0, z: -7.6, rotY: Math.PI + 0.06, colorHex: "#ffe4e6", teamTint: "coral", hasCollider: true, colliderW: 4.5, colliderH: 2.1, colliderD: 2.1, walkableTop: true },

  // 16 Boulevard Palm Trees lining the sidewalks!
  ...([-74, -56, -38, -22, 22, 38, 56, 74] as const).flatMap((px, idx) => [
    { id: `cs_palm_n_${idx}`, kind: "palm_tree" as const, x: px, y: 0, z: -11.4, scale: 1.05, hasCollider: true, colliderW: 0.7, colliderH: 5.5, colliderD: 0.7 },
    { id: `cs_palm_s_${idx}`, kind: "palm_tree" as const, x: px, y: 0, z: 11.4, scale: 1.05, hasCollider: true, colliderW: 0.7, colliderH: 5.5, colliderD: 0.7 },
  ]),

  // Boulevard Traffic Lights & Vintage Streetlamps
  { id: "cs_tlight_nw", kind: "traffic_light", x: -14.2, y: 0, z: -10.8, rotY: 0 },
  { id: "cs_tlight_ne", kind: "traffic_light", x: 14.2, y: 0, z: -10.8, rotY: 0 },
  { id: "cs_tlight_sw", kind: "traffic_light", x: -14.2, y: 0, z: 10.8, rotY: Math.PI },
  { id: "cs_tlight_se", kind: "traffic_light", x: 14.2, y: 0, z: 10.8, rotY: Math.PI },
  { id: "cs_lamp_nw1", kind: "street_lamp", x: -30.0, y: 0, z: -11.2 },
  { id: "cs_lamp_ne1", kind: "street_lamp", x: 30.0, y: 0, z: -11.2 },
  { id: "cs_lamp_sw1", kind: "street_lamp", x: -30.0, y: 0, z: 11.2 },
  { id: "cs_lamp_se1", kind: "street_lamp", x: 30.0, y: 0, z: 11.2 },
  { id: "cs_lamp_nw2", kind: "street_lamp", x: -62.0, y: 0, z: -11.2 },
  { id: "cs_lamp_ne2", kind: "street_lamp", x: 62.0, y: 0, z: -11.2 },
  { id: "cs_lamp_sw2", kind: "street_lamp", x: -62.0, y: 0, z: 11.2 },
  { id: "cs_lamp_se2", kind: "street_lamp", x: 62.0, y: 0, z: 11.2 },

  // Derb Alley Dumpsters (sneaky crouch hiding cover inside tight alleys!)
  { id: "cs_dump_nw", kind: "dumpster", x: -16.4, y: 0, z: -31.5, rotY: 0, colorHex: "#15803d", hasCollider: true, colliderW: 1.5, colliderH: 1.2, colliderD: 2.2, walkableTop: true },
  { id: "cs_dump_ne", kind: "dumpster", x: 16.4, y: 0, z: -31.5, rotY: Math.PI, colorHex: "#15803d", hasCollider: true, colliderW: 1.5, colliderH: 1.2, colliderD: 2.2, walkableTop: true },
  { id: "cs_dump_sw", kind: "dumpster", x: -16.4, y: 0, z: 31.5, rotY: 0, colorHex: "#1e40af", hasCollider: true, colliderW: 1.5, colliderH: 1.2, colliderD: 2.2, walkableTop: true },
  { id: "cs_dump_se", kind: "dumpster", x: 16.4, y: 0, z: 31.5, rotY: Math.PI, colorHex: "#1e40af", hasCollider: true, colliderW: 1.5, colliderH: 1.2, colliderD: 2.2, walkableTop: true },
  { id: "cs_dump_back_n", kind: "dumpster", x: 0, y: 0, z: -38.8, rotY: Math.PI / 2, colorHex: "#15803d", hasCollider: true, colliderW: 2.2, colliderH: 1.2, colliderD: 1.4, walkableTop: true },
  { id: "cs_dump_back_s", kind: "dumpster", x: 0, y: 0, z: 38.8, rotY: Math.PI / 2, colorHex: "#1e40af", hasCollider: true, colliderW: 2.2, colliderH: 1.2, colliderD: 1.4, walkableTop: true },

  // Striped Café & Shopfront Awnings
  { id: "cs_awn_cafe", kind: "cafe_awning", x: 0, y: 3.3, z: -13.9, rotY: 0, colorHex: "#dc2626", scale: 1.4 },
  { id: "cs_awn_mah", kind: "cafe_awning", x: 0, y: 3.3, z: 13.9, rotY: Math.PI, colorHex: "#f59e0b", scale: 1.4 },
  { id: "cs_awn_barb_w", kind: "cafe_awning", x: -31.0, y: 3.3, z: 13.9, rotY: Math.PI, colorHex: "#0ea5e9", scale: 1.1 },
  { id: "cs_awn_barb_e", kind: "cafe_awning", x: 31.0, y: 3.3, z: 13.9, rotY: Math.PI, colorHex: "#f43f5e", scale: 1.1 },

  // Spinning Barber Poles & Cyber Café Gaming Booths & Tea Tables!
  { id: "cs_barber_w", kind: "barber_pole", x: -28.4, y: 1.2, z: 14.4 },
  { id: "cs_barber_e", kind: "barber_pole", x: 28.4, y: 1.2, z: 14.4 },
  { id: "cs_cyber_b_w1", kind: "cyber_booth", x: -37.5, y: 0, z: -20.5, rotY: Math.PI / 2, colorHex: "#00f2fe" },
  { id: "cs_cyber_b_w2", kind: "cyber_booth", x: -24.5, y: 0, z: -20.5, rotY: -Math.PI / 2, colorHex: "#00f2fe" },
  { id: "cs_cyber_b_e1", kind: "cyber_booth", x: 37.5, y: 0, z: -20.5, rotY: -Math.PI / 2, colorHex: "#ff4b6e" },
  { id: "cs_cyber_b_e2", kind: "cyber_booth", x: 24.5, y: 0, z: -20.5, rotY: Math.PI / 2, colorHex: "#ff4b6e" },
  { id: "cs_tea_cafe_w", kind: "tea_table", x: -8.5, y: 0, z: -19.5, hasCollider: true, colliderW: 1.3, colliderH: 0.9, colliderD: 1.3, walkableTop: true },
  { id: "cs_tea_cafe_e", kind: "tea_table", x: 8.5, y: 0, z: -19.5, hasCollider: true, colliderW: 1.3, colliderH: 0.9, colliderD: 1.3, walkableTop: true },
  { id: "cs_tea_mah_w", kind: "tea_table", x: -8.5, y: 0, z: 19.5, hasCollider: true, colliderW: 1.3, colliderH: 0.9, colliderD: 1.3, walkableTop: true },
  { id: "cs_tea_mah_e", kind: "tea_table", x: 8.5, y: 0, z: 19.5, hasCollider: true, colliderW: 1.3, colliderH: 0.9, colliderD: 1.3, walkableTop: true },

  // Colorful Casablanca Street Art Murals in the Derb Alleys!
  { id: "cs_mural_nw", kind: "street_mural", x: -20.5, y: 2.0, z: -20.0, rotY: -Math.PI / 2, scale: 1.3 },
  { id: "cs_mural_ne", kind: "street_mural", x: 20.5, y: 2.0, z: -20.0, rotY: Math.PI / 2, scale: 1.3 },
  { id: "cs_mural_sw", kind: "street_mural", x: -20.5, y: 2.0, z: 20.0, rotY: -Math.PI / 2, scale: 1.3 },
  { id: "cs_mural_se", kind: "street_mural", x: 20.5, y: 2.0, z: 20.0, rotY: Math.PI / 2, scale: 1.3 },
  { id: "cs_mural_alley_n", kind: "street_mural", x: 0, y: 2.1, z: -34.45, rotY: Math.PI, scale: 1.5 },
  { id: "cs_mural_alley_s", kind: "street_mural", x: 0, y: 2.1, z: 34.45, rotY: 0, scale: 1.5 },

  // Rooftop Casablanca Details: Satellite Dishes, Water Tanks, AC Units, Cardboard Sniper Decoys!
  { id: "cs_dish_cafe_w", kind: "satellite_dish", x: -11.0, y: F3_Y, z: -31.5, rotY: 0.6 },
  { id: "cs_dish_cafe_e", kind: "satellite_dish", x: 11.0, y: F3_Y, z: -31.5, rotY: -0.6 },
  { id: "cs_dish_mah_w", kind: "satellite_dish", x: -11.0, y: F3_Y, z: 31.5, rotY: 2.5 },
  { id: "cs_dish_mah_e", kind: "satellite_dish", x: 11.0, y: F3_Y, z: 31.5, rotY: -2.5 },
  { id: "cs_dish_perch_w", kind: "satellite_dish", x: -33.2, y: PERCH_Y, z: -22.2, rotY: 0.7 },
  { id: "cs_dish_perch_e", kind: "satellite_dish", x: 33.2, y: PERCH_Y, z: -22.2, rotY: -0.7 },
  { id: "cs_tank_cafe", kind: "water_tank", x: 0, y: F3_Y, z: -31.5, hasCollider: true, colliderW: 2.1, colliderH: 2.0, colliderD: 2.1 },
  { id: "cs_tank_mah", kind: "water_tank", x: 0, y: F3_Y, z: 31.5, hasCollider: true, colliderW: 2.1, colliderH: 2.0, colliderD: 2.1 },
  { id: "cs_ac_cyb_w", kind: "ac_unit", x: -37.5, y: F3_Y, z: -32.0, hasCollider: true, colliderW: 1.5, colliderH: 1.1, colliderD: 1.1 },
  { id: "cs_ac_cyb_e", kind: "ac_unit", x: 37.5, y: F3_Y, z: -32.0, hasCollider: true, colliderW: 1.5, colliderH: 1.1, colliderD: 1.1 },
  { id: "cs_decoy_perch_w", kind: "cardboard_decoy", x: -29.2, y: PERCH_Y, z: -18.8, rotY: 0, teamTint: "cyan", textAr: "سنايبر مزور! 😂", textEn: "Fake Sniper!" },
  { id: "cs_decoy_perch_e", kind: "cardboard_decoy", x: 29.2, y: PERCH_Y, z: -18.8, rotY: 0, teamTint: "coral", textAr: "سنايبر مزور! 😂", textEn: "Fake Sniper!" },
  { id: "cs_decoy_cafe", kind: "cardboard_decoy", x: 0, y: F3_Y, z: -18.8, rotY: 0, textAr: "ممنوع الكامبينغ! 👀", textEn: "No Camping!" },

  // Hanging Moroccan Laundry Lines strung tight across the Derb Alleys!
  { id: "cs_laundry_1", kind: "laundry_line", x: -15.0, y: 6.4, z: -18.0, endX: -21.0, endY: 6.5, endZ: -18.0 },
  { id: "cs_laundry_2", kind: "laundry_line", x: 15.0, y: 6.4, z: -18.0, endX: 21.0, endY: 6.5, endZ: -18.0 },
  { id: "cs_laundry_3", kind: "laundry_line", x: -15.0, y: 6.4, z: 18.0, endX: -21.0, endY: 6.5, endZ: 18.0 },
  { id: "cs_laundry_4", kind: "laundry_line", x: 15.0, y: 6.4, z: 18.0, endX: 21.0, endY: 6.5, endZ: 18.0 },
  { id: "cs_laundry_5", kind: "laundry_line", x: -10.0, y: 5.8, z: -34.0, endX: -10.0, endY: 5.4, endZ: -40.0 },
  { id: "cs_laundry_6", kind: "laundry_line", x: 10.0, y: 5.8, z: -34.0, endX: 10.0, endY: 5.4, endZ: -40.0 },

  // Hilarious Casablanca Darija Neon Signs!
  { id: "cs_sign_cafe", kind: "neon_sign", x: 0, y: 4.9, z: -14.5, rotY: 0, textAr: "مقهى كازا ☕", textEn: "CAFÉ CASABLANCA", colorHex: "#fbbf24" },
  { id: "cs_sign_mah", kind: "neon_sign", x: 0, y: 4.9, z: 14.5, rotY: Math.PI, textAr: "محلبة السعادة 🥛", textEn: "MAHLABA SAADA", colorHex: "#38bdf8" },
  { id: "cs_sign_cyb_w", kind: "neon_sign", x: -31.0, y: 4.9, z: -14.5, rotY: 0, textAr: "سيبير الدرب 2DH 🖥️", textEn: "CYBER DERB 2DH", colorHex: "#00f2fe", teamTint: "cyan" },
  { id: "cs_sign_cyb_e", kind: "neon_sign", x: 31.0, y: 4.9, z: -14.5, rotY: 0, textAr: "سيبير الدرب 2DH 🖥️", textEn: "CYBER DERB 2DH", colorHex: "#ff4b6e", teamTint: "coral" },
  { id: "cs_sign_barb_w", kind: "neon_sign", x: -31.0, y: 4.9, z: 14.5, rotY: Math.PI, textAr: "حلاق القناصة 💈", textEn: "SNIPER BARBER", colorHex: "#00f2fe", teamTint: "cyan" },
  { id: "cs_sign_barb_e", kind: "neon_sign", x: 31.0, y: 4.9, z: 14.5, rotY: Math.PI, textAr: "حلاق القناصة 💈", textEn: "SNIPER BARBER", colorHex: "#ff4b6e", teamTint: "coral" },
  { id: "cs_sign_gar_w", kind: "neon_sign", x: -57.0, y: 4.9, z: -16.5, rotY: 0, textAr: "كراج الطاكسي 🚕", textEn: "TAXI GARAGE", colorHex: "#ef4444" },
  { id: "cs_sign_gar_e", kind: "neon_sign", x: 57.0, y: 4.9, z: -16.5, rotY: 0, textAr: "كراج الطاكسي 🚕", textEn: "TAXI GARAGE", colorHex: "#ef4444" },
  { id: "cs_sign_perch_w", kind: "neon_sign", x: -31.0, y: 12.6, z: -17.6, rotY: 0, textAr: "السطح - ممنوع الكامبينغ 🎯", textEn: "ROOFTOP SNIPER", colorHex: "#00f2fe", teamTint: "cyan" },
  { id: "cs_sign_perch_e", kind: "neon_sign", x: 31.0, y: 12.6, z: -17.6, rotY: 0, textAr: "السطح - ممنوع الكامبينغ 🎯", textEn: "ROOFTOP SNIPER", colorHex: "#ff4b6e", teamTint: "coral" },
];

const CASA_LANTERNS: ArenaLantern[] = [
  // Clock Plaza golden glow
  { id: "cs_lan_c_nw", x: -11.5, y: 0, z: -7.5, height: 4.2, colorHex: "#ffb347", intensity: 1.5 },
  { id: "cs_lan_c_ne", x: 11.5, y: 0, z: -7.5, height: 4.2, colorHex: "#ffb347", intensity: 1.5 },
  { id: "cs_lan_c_sw", x: -11.5, y: 0, z: 7.5, height: 4.2, colorHex: "#ffb347", intensity: 1.5 },
  { id: "cs_lan_c_se", x: 11.5, y: 0, z: 7.5, height: 4.2, colorHex: "#ffb347", intensity: 1.5 },
  // Interior warm lamps (Café, Mahlaba, Cyber, Barber, Bakery, Garages)
  { id: "cs_lan_cafe", x: 0, y: 0, z: -21.0, height: 3.2, colorHex: "#fde68a", intensity: 1.4 },
  { id: "cs_lan_mah", x: 0, y: 0, z: 21.0, height: 3.2, colorHex: "#fde68a", intensity: 1.4 },
  { id: "cs_lan_cyb_w", x: -31.0, y: 0, z: -25.0, height: 3.2, colorHex: "#67e8f9", intensity: 1.4 },
  { id: "cs_lan_cyb_e", x: 31.0, y: 0, z: -25.0, height: 3.2, colorHex: "#fda4af", intensity: 1.4 },
  { id: "cs_lan_barb_w", x: -31.0, y: 0, z: 25.0, height: 3.2, colorHex: "#fde68a", intensity: 1.3 },
  { id: "cs_lan_barb_e", x: 31.0, y: 0, z: 25.0, height: 3.2, colorHex: "#fde68a", intensity: 1.3 },
  { id: "cs_lan_bak", x: 0, y: 0, z: -45.0, height: 3.2, colorHex: "#fbbf24", intensity: 1.3 },
  { id: "cs_lan_dshop", x: 0, y: 0, z: 45.0, height: 3.2, colorHex: "#fbbf24", intensity: 1.3 },
  // Rooftop & High Sniper Perches
  { id: "cs_lan_perch_w", x: -31.0, y: PERCH_Y, z: -20.6, height: 2.5, colorHex: "#00f2fe", intensity: 1.5 },
  { id: "cs_lan_perch_e", x: 31.0, y: PERCH_Y, z: -20.6, height: 2.5, colorHex: "#ff4b6e", intensity: 1.5 },
  // Spawn Gates
  { id: "cs_lan_sp_w1", x: -72.0, y: 0, z: -16.0, height: 4.5, colorHex: "#00f2fe", intensity: 1.4 },
  { id: "cs_lan_sp_w2", x: -72.0, y: 0, z: 16.0, height: 4.5, colorHex: "#00f2fe", intensity: 1.4 },
  { id: "cs_lan_sp_e1", x: 72.0, y: 0, z: -16.0, height: 4.5, colorHex: "#ff4b6e", intensity: 1.4 },
  { id: "cs_lan_sp_e2", x: 72.0, y: 0, z: 16.0, height: 4.5, colorHex: "#ff4b6e", intensity: 1.4 },
];

// 12 Well-Spaced Team Spawns (positioned right by Boulevard & Alley entrances for instant action!)
const CASA_SPAWNS: SpawnPoint[] = [
  // Cyan Team (West Casablanca Gate, facing East: yaw = -PI/2)
  { id: "cs_sp_cyan_1", team: "cyan", x: -74.0, y: 0, z: -26.0, yaw: -Math.PI / 2 },
  { id: "cs_sp_cyan_2", team: "cyan", x: -73.0, y: 0, z: -8.5, yaw: -Math.PI / 2 },
  { id: "cs_sp_cyan_3", team: "cyan", x: -74.5, y: 0, z: -3.2, yaw: -Math.PI / 2 },
  { id: "cs_sp_cyan_4", team: "cyan", x: -74.5, y: 0, z: 3.2, yaw: -Math.PI / 2 },
  { id: "cs_sp_cyan_5", team: "cyan", x: -73.0, y: 0, z: 8.5, yaw: -Math.PI / 2 },
  { id: "cs_sp_cyan_6", team: "cyan", x: -74.0, y: 0, z: 26.0, yaw: -Math.PI / 2 },
  // Coral Team (East Casablanca Gate, facing West: yaw = +PI/2)
  { id: "cs_sp_coral_1", team: "coral", x: 74.0, y: 0, z: -26.0, yaw: Math.PI / 2 },
  { id: "cs_sp_coral_2", team: "coral", x: 73.0, y: 0, z: -8.5, yaw: Math.PI / 2 },
  { id: "cs_sp_coral_3", team: "coral", x: 74.5, y: 0, z: -3.2, yaw: Math.PI / 2 },
  { id: "cs_sp_coral_4", team: "coral", x: 74.5, y: 0, z: 3.2, yaw: Math.PI / 2 },
  { id: "cs_sp_coral_5", team: "coral", x: 73.0, y: 0, z: 8.5, yaw: Math.PI / 2 },
  { id: "cs_sp_coral_6", team: "coral", x: 74.0, y: 0, z: 26.0, yaw: Math.PI / 2 },
];

const CASA_PICKUPS: PickupNode[] = [
  // Boulevard Express Speed Boosts (close to spawns for fast rotation!)
  { id: "cs_pk_spd_w", kind: "SPEED_BOOST", x: -56.0, y: 0, z: 0, respawnMs: 11000, available: true, respawnAt: 0 },
  { id: "cs_pk_spd_e", kind: "SPEED_BOOST", x: 56.0, y: 0, z: 0, respawnMs: 11000, available: true, respawnAt: 0 },
  { id: "cs_pk_spd_alley_n", kind: "SPEED_BOOST", x: 0, y: 0, z: -37.0, respawnMs: 12000, available: true, respawnAt: 0 },
  { id: "cs_pk_spd_alley_s", kind: "SPEED_BOOST", x: 0, y: 0, z: 37.0, respawnMs: 12000, available: true, respawnAt: 0 },
  // Health Pickups inside Café, Mahlaba, and 3rd-Floor Rooftops
  { id: "cs_pk_hp_cafe", kind: "HEALTH", x: 0, y: 0, z: -29.0, respawnMs: 14000, available: true, respawnAt: 0 },
  { id: "cs_pk_hp_mah", kind: "HEALTH", x: 0, y: 0, z: 31.0, respawnMs: 14000, available: true, respawnAt: 0 },
  { id: "cs_pk_hp_roof_n", kind: "HEALTH", x: 0, y: F3_Y, z: -25.0, respawnMs: 15000, available: true, respawnAt: 0 },
  { id: "cs_pk_hp_roof_s", kind: "HEALTH", x: 0, y: F3_Y, z: 25.0, respawnMs: 15000, available: true, respawnAt: 0 },
  // Sniper Paint Refills on the 3rd-Floor Cyber Roofs & 2nd-Floor Barber Balconies!
  { id: "cs_pk_refill_nw", kind: "PAINT_REFILL", x: -31.0, y: F3_Y, z: -21.5, respawnMs: 12000, available: true, respawnAt: 0 },
  { id: "cs_pk_refill_ne", kind: "PAINT_REFILL", x: 31.0, y: F3_Y, z: -21.5, respawnMs: 12000, available: true, respawnAt: 0 },
  { id: "cs_pk_refill_sw", kind: "PAINT_REFILL", x: -31.0, y: F2_Y, z: 25.0, respawnMs: 12000, available: true, respawnAt: 0 },
  { id: "cs_pk_refill_se", kind: "PAINT_REFILL", x: 31.0, y: F2_Y, z: 25.0, respawnMs: 12000, available: true, respawnAt: 0 },
];

const CASA_ZONES: ArenaZone[] = [
  { id: "cs_zone_city", nameAr: "أزقة الدار البيضاء", nameEn: "Casablanca Derb Alleys", icon: "🏘️", kind: "alley", minX: -88, maxX: 88, minY: -1, maxY: 24, minZ: -66, maxZ: 66, priority: 1 },
  { id: "cs_zone_boulevard", nameAr: "الشانطي الكبير (شارع كازا)", nameEn: "Grand Casablanca Boulevard", icon: "🛣️", kind: "alley", minX: -66, maxX: 66, minY: -1, maxY: 12, minZ: -13.5, maxZ: 13.5, priority: 2 },
  { id: "cs_zone_spawn_cyan", nameAr: "باب كازا السماوي", nameEn: "Cyan Casablanca Gate", icon: "🏰", kind: "spawn", minX: -88, maxX: -66, minY: -1, maxY: 14, minZ: -60, maxZ: 60, priority: 3, team: "cyan" },
  { id: "cs_zone_spawn_coral", nameAr: "باب كازا المرجاني", nameEn: "Coral Casablanca Gate", icon: "🏰", kind: "spawn", minX: 66, maxX: 88, minY: -1, maxY: 14, minZ: -60, maxZ: 60, priority: 3, team: "coral" },
  { id: "cs_zone_clock_plaza", nameAr: "ساحة الأمم وبرج الساعة", nameEn: "Place des Nations Clock Plaza", icon: "🕰️", kind: "plaza", minX: -13.5, maxX: 13.5, minY: -1, maxY: 3.7, minZ: -11.5, maxZ: 11.5, priority: 4 },
  { id: "cs_zone_clock_terrace", nameAr: "شرفة برج الساعة", nameEn: "Clock Tower Terrace", icon: "⚡", kind: "rooftop", minX: -6, maxX: 6, minY: 3.7, maxY: 16, minZ: -6, maxZ: 6, priority: 7 },

  // Café Casablanca (3 stories)
  { id: "cs_zone_cafe_f1", nameAr: "مقهى كازا", nameEn: "Café Casablanca", icon: "☕", kind: "building", minX: -15.5, maxX: 15.5, minY: -1, maxY: 3.7, minZ: -34.5, maxZ: -14.5, priority: 4 },
  { id: "cs_zone_cafe_f2", nameAr: "بلكون مقهى كازا", nameEn: "Café 2nd-Floor Balcony", icon: "🌇", kind: "building", minX: -15.5, maxX: 15.5, minY: 3.7, maxY: 7.7, minZ: -34.5, maxZ: -13.5, priority: 5 },
  { id: "cs_zone_cafe_f3", nameAr: "سطح مقهى كازا", nameEn: "Café 3rd-Floor Rooftop", icon: "📡", kind: "rooftop", minX: -15.5, maxX: 15.5, minY: 7.7, maxY: 16, minZ: -34.5, maxZ: -17.0, priority: 6 },

  // Derb Bakery & Secret Flour Closet
  { id: "cs_zone_alley_n", nameAr: "زنقة الفران الضيقة", nameEn: "Bakery Derb Alley", icon: "🏘️", kind: "alley", minX: -16, maxX: 16, minY: -1, maxY: 3.7, minZ: -40.2, maxZ: -33.8, priority: 4 },
  { id: "cs_zone_bakery", nameAr: "فران الدرب العتيق", nameEn: "Derb Old Bakery", icon: "🥖", kind: "building", minX: -13.5, maxX: 13.5, minY: -1, maxY: 3.7, minZ: -58.5, maxZ: -39.5, priority: 4 },
  { id: "cs_zone_flour_closet", nameAr: "مخبأ الدقيق السري", nameEn: "Secret Flour Closet", icon: "🙈", kind: "hiding_spot", minX: -4.6, maxX: 4.6, minY: -1, maxY: 3.4, minZ: -62.6, maxZ: -57.8, priority: 8 },

  // Cyber Café 2DH & 4-Tier Sniper Towers (NW & NE)
  { id: "cs_zone_cyb_nw_f1", nameAr: "سيبير الدرب 2DH", nameEn: "Cyan Cyber Café 2DH", icon: "🖥️", kind: "building", minX: -41.5, maxX: -20.5, minY: -1, maxY: 3.7, minZ: -35.5, maxZ: -14.5, priority: 4, team: "cyan" },
  { id: "cs_zone_cyb_nw_closet", nameAr: "مخبأ السيبير السري", nameEn: "Cyber Backroom Closet", icon: "🙈", kind: "hiding_spot", minX: -41.0, maxX: -21.0, minY: -1, maxY: 3.7, minZ: -35.2, maxZ: -30.2, priority: 7, team: "cyan" },
  { id: "cs_zone_cyb_nw_f2", nameAr: "شقة سيبير الدرب", nameEn: "Cyber 2nd-Floor Balcony", icon: "🌇", kind: "building", minX: -41.5, maxX: -20.5, minY: 3.7, maxY: 7.7, minZ: -35.5, maxZ: -13.5, priority: 5, team: "cyan" },
  { id: "cs_zone_cyb_nw_f3", nameAr: "سطح سيبير القناصة", nameEn: "Cyber 3rd-Floor Roof", icon: "🎯", kind: "rooftop", minX: -41.5, maxX: -20.5, minY: 7.7, maxY: 10.9, minZ: -35.5, maxZ: -17.0, priority: 6, team: "cyan" },
  { id: "cs_zone_perch_nw", nameAr: "برج القناصة العالي السماوي", nameEn: "Cyan High-Rise Sniper Perch", icon: "🦅", kind: "sniper_nest", minX: -35.0, maxX: -27.0, minY: 10.9, maxY: 20, minZ: -24.0, maxZ: -17.2, priority: 9, team: "cyan" },

  { id: "cs_zone_cyb_ne_f1", nameAr: "سيبير الدرب 2DH", nameEn: "Coral Cyber Café 2DH", icon: "🖥️", kind: "building", minX: 20.5, maxX: 41.5, minY: -1, maxY: 3.7, minZ: -35.5, maxZ: -14.5, priority: 4, team: "coral" },
  { id: "cs_zone_cyb_ne_closet", nameAr: "مخبأ السيبير السري", nameEn: "Cyber Backroom Closet", icon: "🙈", kind: "hiding_spot", minX: 21.0, maxX: 41.0, minY: -1, maxY: 3.7, minZ: -35.2, maxZ: -30.2, priority: 7, team: "coral" },
  { id: "cs_zone_cyb_ne_f2", nameAr: "شقة سيبير الدرب", nameEn: "Cyber 2nd-Floor Balcony", icon: "🌇", kind: "building", minX: 20.5, maxX: 41.5, minY: 3.7, maxY: 7.7, minZ: -35.5, maxZ: -13.5, priority: 5, team: "coral" },
  { id: "cs_zone_cyb_ne_f3", nameAr: "سطح سيبير القناصة", nameEn: "Cyber 3rd-Floor Roof", icon: "🎯", kind: "rooftop", minX: 20.5, maxX: 41.5, minY: 7.7, maxY: 10.9, minZ: -35.5, maxZ: -17.0, priority: 6, team: "coral" },
  { id: "cs_zone_perch_ne", nameAr: "برج القناصة العالي المرجاني", nameEn: "Coral High-Rise Sniper Perch", icon: "🦅", kind: "sniper_nest", minX: 27.0, maxX: 35.0, minY: 10.9, maxY: 20, minZ: -24.0, maxZ: -17.2, priority: 9, team: "coral" },

  // Red Taxi Garages
  { id: "cs_zone_gar_nw", nameAr: "كراج الطاكسي الأحمر", nameEn: "West Red Taxi Garage", icon: "🚕", kind: "building", minX: -66.5, maxX: -47.5, minY: -1, maxY: 3.7, minZ: -39.5, maxZ: -16.5, priority: 4, team: "cyan" },
  { id: "cs_zone_gar_ne", nameAr: "كراج الطاكسي الأحمر", nameEn: "East Red Taxi Garage", icon: "🚕", kind: "building", minX: 47.5, maxX: 66.5, minY: -1, maxY: 3.7, minZ: -39.5, maxZ: -16.5, priority: 4, team: "coral" },

  // Mahlaba Saada & Secret Juice Closet (3 stories)
  { id: "cs_zone_mah_f1", nameAr: "محلبة السعادة", nameEn: "Mahlaba Saada Dairy Bar", icon: "🥛", kind: "building", minX: -15.5, maxX: 15.5, minY: -1, maxY: 3.7, minZ: 14.5, maxZ: 34.5, priority: 4 },
  { id: "cs_zone_mah_closet", nameAr: "مخبأ المحلبة السري", nameEn: "Secret Juice Closet", icon: "🙈", kind: "hiding_spot", minX: -15.0, maxX: 15.0, minY: -1, maxY: 3.7, minZ: 27.6, maxZ: 34.3, priority: 7 },
  { id: "cs_zone_mah_f2", nameAr: "بلكون محلبة السعادة", nameEn: "Mahlaba 2nd-Floor Balcony", icon: "🌇", kind: "building", minX: -15.5, maxX: 15.5, minY: 3.7, maxY: 7.7, minZ: 13.5, maxZ: 34.5, priority: 5 },
  { id: "cs_zone_mah_f3", nameAr: "سطح محلبة السعادة", nameEn: "Mahlaba 3rd-Floor Rooftop", icon: "📡", kind: "rooftop", minX: -15.5, maxX: 15.5, minY: 7.7, maxY: 16, minZ: 17.0, maxZ: 34.5, priority: 6 },

  // South Derb Alley & Derb Shops
  { id: "cs_zone_alley_s", nameAr: "درب السعادة الضيق", nameEn: "Saada Derb Alley", icon: "🏘️", kind: "alley", minX: -16, maxX: 16, minY: -1, maxY: 3.7, minZ: 33.8, maxZ: 40.2, priority: 4 },
  { id: "cs_zone_dshops", nameAr: "زنقة الحوانيت", nameEn: "Derb Corner Shops", icon: "🛍️", kind: "building", minX: -13.5, maxX: 13.5, minY: -1, maxY: 3.7, minZ: 39.5, maxZ: 58.5, priority: 4 },

  // Sniper Barber & Apartments (SW & SE)
  { id: "cs_zone_barb_sw", nameAr: "حلاق القناصة", nameEn: "West Sniper Barber", icon: "💈", kind: "building", minX: -41.5, maxX: -20.5, minY: -1, maxY: 3.7, minZ: 14.5, maxZ: 35.5, priority: 4, team: "cyan" },
  { id: "cs_zone_barb_sw_f3", nameAr: "سطح حلاق القناصة", nameEn: "Barber 3rd-Floor Roof", icon: "🎯", kind: "sniper_nest", minX: -41.5, maxX: -20.5, minY: 7.7, maxY: 16, minZ: 17.0, maxZ: 35.5, priority: 6, team: "cyan" },
  { id: "cs_zone_barb_se", nameAr: "حلاق القناصة", nameEn: "East Sniper Barber", icon: "💈", kind: "building", minX: 20.5, maxX: 41.5, minY: -1, maxY: 3.7, minZ: 14.5, maxZ: 35.5, priority: 4, team: "coral" },
  { id: "cs_zone_barb_se_f3", nameAr: "سطح حلاق القناصة", nameEn: "Barber 3rd-Floor Roof", icon: "🎯", kind: "sniper_nest", minX: 20.5, maxX: 41.5, minY: 7.7, maxY: 16, minZ: 17.0, maxZ: 35.5, priority: 6, team: "coral" },

  // Outer Hanout & Carpet Derbs
  { id: "cs_zone_hnd_sw", nameAr: "حانوت ودرب الزرابي", nameEn: "West Carpet Derb", icon: "🧵", kind: "building", minX: -66.5, maxX: -47.5, minY: -1, maxY: 3.7, minZ: 16.5, maxZ: 39.5, priority: 4, team: "cyan" },
  { id: "cs_zone_hnd_se", nameAr: "حانوت ودرب الزرابي", nameEn: "East Carpet Derb", icon: "🧵", kind: "building", minX: 47.5, maxX: 66.5, minY: -1, maxY: 3.7, minZ: 16.5, maxZ: 39.5, priority: 4, team: "coral" },
];

const CASA_WAYPOINTS: ArenaWaypoint[] = [
  // ---- Central Casablanca Boulevard & Place des Nations ----
  { id: "wp_beacon", x: 0, y: 0, z: 0, tag: "beacon", neighbors: ["wp_blvd_w1", "wp_blvd_e1", "wp_pad_clock_n", "wp_pad_clock_s", "wp_cafe_s_out", "wp_mah_n_out"] },
  { id: "wp_blvd_w1", x: -18.0, y: 0, z: 0, tag: "lane", neighbors: ["wp_beacon", "wp_blvd_w2", "wp_alley_nw_s", "wp_alley_sw_n"] },
  { id: "wp_blvd_e1", x: 18.0, y: 0, z: 0, tag: "lane", neighbors: ["wp_beacon", "wp_blvd_e2", "wp_alley_ne_s", "wp_alley_se_n"] },
  { id: "wp_blvd_w2", x: -38.0, y: 0, z: 0, tag: "lane", neighbors: ["wp_blvd_w1", "wp_blvd_w3", "wp_cyb_nw_s_out", "wp_barb_sw_n_out"] },
  { id: "wp_blvd_e2", x: 38.0, y: 0, z: 0, tag: "lane", neighbors: ["wp_blvd_e1", "wp_blvd_e3", "wp_cyb_ne_s_out", "wp_barb_se_n_out"] },
  { id: "wp_blvd_w3", x: -56.0, y: 0, z: 0, tag: "lane", neighbors: ["wp_blvd_w2", "wp_gate_w", "wp_gar_nw_s_out", "wp_hnd_sw_n_out"] },
  { id: "wp_blvd_e3", x: 56.0, y: 0, z: 0, tag: "lane", neighbors: ["wp_blvd_e2", "wp_gate_e", "wp_gar_ne_s_out", "wp_hnd_se_n_out"] },
  { id: "wp_gate_w", x: -64.0, y: 0, z: 0, tag: "spawn", neighbors: ["wp_blvd_w3", "wp_sp_w_n", "wp_sp_w_s"] },
  { id: "wp_gate_e", x: 64.0, y: 0, z: 0, tag: "spawn", neighbors: ["wp_blvd_e3", "wp_sp_e_n", "wp_sp_e_s"] },
  { id: "wp_sp_w_n", x: -71.0, y: 0, z: -15.0, tag: "spawn", neighbors: ["wp_gate_w", "wp_gar_nw_out"] },
  { id: "wp_sp_w_s", x: -71.0, y: 0, z: 15.0, tag: "spawn", neighbors: ["wp_gate_w", "wp_hnd_sw_out"] },
  { id: "wp_sp_e_n", x: 71.0, y: 0, z: -15.0, tag: "spawn", neighbors: ["wp_gate_e", "wp_gar_ne_out"] },
  { id: "wp_sp_e_s", x: 71.0, y: 0, z: 15.0, tag: "spawn", neighbors: ["wp_gate_e", "wp_hnd_se_out"] },

  // ---- Clock Tower Bounce Pads & Terrace ----
  { id: "wp_pad_clock_n", x: 0, y: 0, z: -7.3, tag: "bounce_pad", neighbors: ["wp_beacon", "wp_cafe_s_out", "wp_clock_top_n"] },
  { id: "wp_pad_clock_s", x: 0, y: 0, z: 7.3, tag: "bounce_pad", neighbors: ["wp_beacon", "wp_mah_n_out", "wp_clock_top_s"] },
  { id: "wp_clock_top_n", x: 0, y: F2_Y, z: -3.6, tag: "rooftop", neighbors: ["wp_clock_top_s", "wp_cafe_s_out"] },
  { id: "wp_clock_top_s", x: 0, y: F2_Y, z: 3.6, tag: "rooftop", neighbors: ["wp_clock_top_n", "wp_mah_n_out"] },

  // ---- Café Casablanca Ground, 2nd Floor, 3rd Floor & Bakery Derb Alley ----
  { id: "wp_cafe_s_out", x: 0, y: 0, z: -12.5, tag: "lane", neighbors: ["wp_beacon", "wp_pad_clock_n", "wp_cafe_in"] },
  { id: "wp_cafe_in", x: 0, y: 0, z: -20.5, tag: "room", neighbors: ["wp_cafe_s_out", "wp_cafe_in_w", "wp_cafe_in_e"] },
  { id: "wp_cafe_in_w", x: -8.5, y: 0, z: -24.5, tag: "room", neighbors: ["wp_cafe_in", "wp_alley_nw_mid", "wp_alley_bak_w"] },
  { id: "wp_cafe_in_e", x: 8.5, y: 0, z: -24.5, tag: "room", neighbors: ["wp_cafe_in", "wp_alley_ne_mid", "wp_alley_bak_e"] },
  { id: "wp_alley_bak_w", x: -8.5, y: 0, z: -37.0, tag: "lane", neighbors: ["wp_cafe_in_w", "wp_alley_nw_mid", "wp_bak_in"] },
  { id: "wp_alley_bak_e", x: 8.5, y: 0, z: -37.0, tag: "lane", neighbors: ["wp_cafe_in_e", "wp_alley_ne_mid", "wp_bak_in"] },
  { id: "wp_bak_in", x: 0, y: 0, z: -44.5, tag: "room", neighbors: ["wp_alley_bak_w", "wp_alley_bak_e", "wp_flour_closet"] },
  { id: "wp_flour_closet", x: 0, y: 0, z: -60.0, tag: "hiding", neighbors: ["wp_bak_in"] },

  { id: "wp_cafe_f2_c", x: 0, y: F2_Y, z: -15.6, tag: "balcony", neighbors: ["wp_bridge2_nw", "wp_bridge2_ne"] },
  { id: "wp_cafe_f3_c", x: 0, y: F3_Y, z: -22.5, tag: "sniper", neighbors: ["wp_bridge3_nw", "wp_bridge3_ne"] },

  // ---- North Derb Alleys, Cyber Café 2DH, Ramps, Skybridges & 11.4m Sniper Perches ----
  { id: "wp_alley_nw_s", x: -18.0, y: 0, z: -14.0, tag: "lane", neighbors: ["wp_blvd_w1", "wp_alley_nw_mid"] },
  { id: "wp_alley_nw_mid", x: -18.0, y: 0, z: -25.0, tag: "cover", neighbors: ["wp_alley_nw_s", "wp_cafe_in_w", "wp_cyb_nw_in", "wp_alley_bak_w"] },
  { id: "wp_cyb_nw_s_out", x: -31.0, y: 0, z: -12.5, tag: "lane", neighbors: ["wp_blvd_w2", "wp_cyb_nw_in", "wp_ramp_cyb_nw_bot"] },
  { id: "wp_cyb_nw_in", x: -31.0, y: 0, z: -26.0, tag: "room", neighbors: ["wp_cyb_nw_s_out", "wp_alley_nw_mid", "wp_cyb_nw_out"] },
  { id: "wp_cyb_nw_out", x: -42.4, y: 0, z: -25.0, tag: "lane", neighbors: ["wp_cyb_nw_in", "wp_gar_nw_in"] },
  { id: "wp_ramp_cyb_nw_bot", x: -44.8, y: 0, z: -17.2, tag: "ramp_bottom", neighbors: ["wp_cyb_nw_s_out", "wp_gar_nw_s_out", "wp_ramp_cyb_nw_top"] },
  { id: "wp_ramp_cyb_nw_top", x: -44.2, y: F2_Y, z: -28.8, tag: "ramp_top", neighbors: ["wp_ramp_cyb_nw_bot", "wp_cyb_nw_f2"] },
  { id: "wp_cyb_nw_f2", x: -31.0, y: F2_Y, z: -28.0, tag: "balcony", neighbors: ["wp_ramp_cyb_nw_top", "wp_bridge2_nw"] },
  { id: "wp_bridge2_nw", x: -18.0, y: F2_Y, z: -29.0, tag: "bounce_pad", neighbors: ["wp_cyb_nw_f2", "wp_cafe_f2_c", "wp_cyb_nw_f3"] },
  { id: "wp_cyb_nw_f3", x: -26.0, y: F3_Y, z: -26.0, tag: "rooftop", neighbors: ["wp_bridge3_nw", "wp_pad_perch_nw"] },
  { id: "wp_bridge3_nw", x: -18.0, y: F3_Y, z: -21.0, tag: "rooftop", neighbors: ["wp_cyb_nw_f3", "wp_cafe_f3_c"] },
  { id: "wp_pad_perch_nw", x: -31.0, y: F3_Y, z: -26.2, tag: "bounce_pad", neighbors: ["wp_cyb_nw_f3", "wp_perch_nw"] },
  { id: "wp_perch_nw", x: -31.0, y: PERCH_Y, z: -20.6, tag: "sniper", neighbors: ["wp_cyb_nw_f3"] },

  { id: "wp_alley_ne_s", x: 18.0, y: 0, z: -14.0, tag: "lane", neighbors: ["wp_blvd_e1", "wp_alley_ne_mid"] },
  { id: "wp_alley_ne_mid", x: 18.0, y: 0, z: -25.0, tag: "cover", neighbors: ["wp_alley_ne_s", "wp_cafe_in_e", "wp_cyb_ne_in", "wp_alley_bak_e"] },
  { id: "wp_cyb_ne_s_out", x: 31.0, y: 0, z: -12.5, tag: "lane", neighbors: ["wp_blvd_e2", "wp_cyb_ne_in", "wp_ramp_cyb_ne_bot"] },
  { id: "wp_cyb_ne_in", x: 31.0, y: 0, z: -26.0, tag: "room", neighbors: ["wp_cyb_ne_s_out", "wp_alley_ne_mid", "wp_cyb_ne_out"] },
  { id: "wp_cyb_ne_out", x: 42.4, y: 0, z: -25.0, tag: "lane", neighbors: ["wp_cyb_ne_in", "wp_gar_ne_in"] },
  { id: "wp_ramp_cyb_ne_bot", x: 44.8, y: 0, z: -17.2, tag: "ramp_bottom", neighbors: ["wp_cyb_ne_s_out", "wp_gar_ne_s_out", "wp_ramp_cyb_ne_top"] },
  { id: "wp_ramp_cyb_ne_top", x: 44.2, y: F2_Y, z: -28.8, tag: "ramp_top", neighbors: ["wp_ramp_cyb_ne_bot", "wp_cyb_ne_f2"] },
  { id: "wp_cyb_ne_f2", x: 31.0, y: F2_Y, z: -28.0, tag: "balcony", neighbors: ["wp_ramp_cyb_ne_top", "wp_bridge2_ne"] },
  { id: "wp_bridge2_ne", x: 18.0, y: F2_Y, z: -29.0, tag: "bounce_pad", neighbors: ["wp_cyb_ne_f2", "wp_cafe_f2_c", "wp_cyb_ne_f3"] },
  { id: "wp_cyb_ne_f3", x: 26.0, y: F3_Y, z: -26.0, tag: "rooftop", neighbors: ["wp_bridge3_ne", "wp_pad_perch_ne"] },
  { id: "wp_bridge3_ne", x: 18.0, y: F3_Y, z: -21.0, tag: "rooftop", neighbors: ["wp_cyb_ne_f3", "wp_cafe_f3_c"] },
  { id: "wp_pad_perch_ne", x: 31.0, y: F3_Y, z: -26.2, tag: "bounce_pad", neighbors: ["wp_cyb_ne_f3", "wp_perch_ne"] },
  { id: "wp_perch_ne", x: 31.0, y: PERCH_Y, z: -20.6, tag: "sniper", neighbors: ["wp_cyb_ne_f3"] },

  // ---- Red Taxi Garages ----
  { id: "wp_gar_nw_s_out", x: -57.0, y: 0, z: -13.0, tag: "lane", neighbors: ["wp_blvd_w3", "wp_gar_nw_in", "wp_ramp_cyb_nw_bot"] },
  { id: "wp_gar_nw_in", x: -57.0, y: 0, z: -28.0, tag: "room", neighbors: ["wp_gar_nw_s_out", "wp_gar_nw_out", "wp_cyb_nw_out"] },
  { id: "wp_gar_nw_out", x: -69.5, y: 0, z: -28.0, tag: "lane", neighbors: ["wp_sp_w_n", "wp_gar_nw_in"] },
  { id: "wp_gar_ne_s_out", x: 57.0, y: 0, z: -13.0, tag: "lane", neighbors: ["wp_blvd_e3", "wp_gar_ne_in", "wp_ramp_cyb_ne_bot"] },
  { id: "wp_gar_ne_in", x: 57.0, y: 0, z: -28.0, tag: "room", neighbors: ["wp_gar_ne_s_out", "wp_gar_ne_out", "wp_cyb_ne_out"] },
  { id: "wp_gar_ne_out", x: 69.5, y: 0, z: -28.0, tag: "lane", neighbors: ["wp_sp_e_n", "wp_gar_ne_in"] },

  // ---- Mahlaba Saada Ground, Secret Juice Closet, 2nd/3rd Floors & South Derb ----
  { id: "wp_mah_n_out", x: 0, y: 0, z: 12.5, tag: "lane", neighbors: ["wp_beacon", "wp_pad_clock_s", "wp_mah_in"] },
  { id: "wp_mah_in", x: 0, y: 0, z: 20.5, tag: "room", neighbors: ["wp_mah_n_out", "wp_mah_in_w", "wp_mah_in_e"] },
  { id: "wp_mah_in_w", x: -9.0, y: 0, z: 24.5, tag: "room", neighbors: ["wp_mah_in", "wp_alley_sw_mid", "wp_mah_closet_w"] },
  { id: "wp_mah_in_e", x: 9.0, y: 0, z: 24.5, tag: "room", neighbors: ["wp_mah_in", "wp_alley_se_mid", "wp_mah_closet_e"] },
  { id: "wp_mah_closet_w", x: -9.0, y: 0, z: 31.0, tag: "hiding", neighbors: ["wp_mah_in_w", "wp_mah_closet_c", "wp_alley_dshop_w"] },
  { id: "wp_mah_closet_c", x: 0, y: 0, z: 31.0, tag: "hiding", neighbors: ["wp_mah_closet_w", "wp_mah_closet_e"] },
  { id: "wp_mah_closet_e", x: 9.0, y: 0, z: 31.0, tag: "hiding", neighbors: ["wp_mah_in_e", "wp_mah_closet_c", "wp_alley_dshop_e"] },
  { id: "wp_alley_dshop_w", x: -8.5, y: 0, z: 37.0, tag: "lane", neighbors: ["wp_mah_closet_w", "wp_alley_sw_mid", "wp_dshop_in"] },
  { id: "wp_alley_dshop_e", x: 8.5, y: 0, z: 37.0, tag: "lane", neighbors: ["wp_mah_closet_e", "wp_alley_se_mid", "wp_dshop_in"] },
  { id: "wp_dshop_in", x: 0, y: 0, z: 44.5, tag: "room", neighbors: ["wp_alley_dshop_w", "wp_alley_dshop_e"] },

  { id: "wp_mah_f2_c", x: 0, y: F2_Y, z: 15.6, tag: "balcony", neighbors: ["wp_bridge2_sw", "wp_bridge2_se"] },
  { id: "wp_mah_f3_c", x: 0, y: F3_Y, z: 22.5, tag: "sniper", neighbors: ["wp_bridge3_sw", "wp_bridge3_se"] },

  // ---- South Derb Alleys, Sniper Barber, Ramps & Skybridges ----
  { id: "wp_alley_sw_n", x: -18.0, y: 0, z: 14.0, tag: "lane", neighbors: ["wp_blvd_w1", "wp_alley_sw_mid"] },
  { id: "wp_alley_sw_mid", x: -18.0, y: 0, z: 25.0, tag: "cover", neighbors: ["wp_alley_sw_n", "wp_mah_in_w", "wp_barb_sw_in", "wp_alley_dshop_w"] },
  { id: "wp_barb_sw_n_out", x: -31.0, y: 0, z: 12.5, tag: "lane", neighbors: ["wp_blvd_w2", "wp_barb_sw_in", "wp_ramp_barb_sw_bot"] },
  { id: "wp_barb_sw_in", x: -31.0, y: 0, z: 21.5, tag: "room", neighbors: ["wp_barb_sw_n_out", "wp_alley_sw_mid", "wp_barb_sw_out"] },
  { id: "wp_barb_sw_out", x: -42.4, y: 0, z: 25.0, tag: "lane", neighbors: ["wp_barb_sw_in", "wp_hnd_sw_in"] },
  { id: "wp_ramp_barb_sw_bot", x: -44.8, y: 0, z: 17.2, tag: "ramp_bottom", neighbors: ["wp_barb_sw_n_out", "wp_hnd_sw_n_out", "wp_ramp_barb_sw_top"] },
  { id: "wp_ramp_barb_sw_top", x: -44.2, y: F2_Y, z: 28.8, tag: "ramp_top", neighbors: ["wp_ramp_barb_sw_bot", "wp_barb_sw_f2"] },
  { id: "wp_barb_sw_f2", x: -31.0, y: F2_Y, z: 28.0, tag: "balcony", neighbors: ["wp_ramp_barb_sw_top", "wp_bridge2_sw"] },
  { id: "wp_bridge2_sw", x: -18.0, y: F2_Y, z: 29.0, tag: "bounce_pad", neighbors: ["wp_barb_sw_f2", "wp_mah_f2_c", "wp_barb_sw_f3"] },
  { id: "wp_barb_sw_f3", x: -26.0, y: F3_Y, z: 26.0, tag: "sniper", neighbors: ["wp_bridge3_sw"] },
  { id: "wp_bridge3_sw", x: -18.0, y: F3_Y, z: 21.0, tag: "rooftop", neighbors: ["wp_barb_sw_f3", "wp_mah_f3_c"] },

  { id: "wp_alley_se_n", x: 18.0, y: 0, z: 14.0, tag: "lane", neighbors: ["wp_blvd_e1", "wp_alley_se_mid"] },
  { id: "wp_alley_se_mid", x: 18.0, y: 0, z: 25.0, tag: "cover", neighbors: ["wp_alley_se_n", "wp_mah_in_e", "wp_barb_se_in", "wp_alley_dshop_e"] },
  { id: "wp_barb_se_n_out", x: 31.0, y: 0, z: 12.5, tag: "lane", neighbors: ["wp_blvd_e2", "wp_barb_se_in", "wp_ramp_barb_se_bot"] },
  { id: "wp_barb_se_in", x: 31.0, y: 0, z: 21.5, tag: "room", neighbors: ["wp_barb_se_n_out", "wp_alley_se_mid", "wp_barb_se_out"] },
  { id: "wp_barb_se_out", x: 42.4, y: 0, z: 25.0, tag: "lane", neighbors: ["wp_barb_se_in", "wp_hnd_se_in"] },
  { id: "wp_ramp_barb_se_bot", x: 44.8, y: 0, z: 17.2, tag: "ramp_bottom", neighbors: ["wp_barb_se_n_out", "wp_hnd_se_n_out", "wp_ramp_barb_se_top"] },
  { id: "wp_ramp_barb_se_top", x: 44.2, y: F2_Y, z: 28.8, tag: "ramp_top", neighbors: ["wp_ramp_barb_se_bot", "wp_barb_se_f2"] },
  { id: "wp_barb_se_f2", x: 31.0, y: F2_Y, z: 28.0, tag: "balcony", neighbors: ["wp_ramp_barb_se_top", "wp_bridge2_se"] },
  { id: "wp_bridge2_se", x: 18.0, y: F2_Y, z: 29.0, tag: "bounce_pad", neighbors: ["wp_barb_se_f2", "wp_mah_f2_c", "wp_barb_se_f3"] },
  { id: "wp_barb_se_f3", x: 26.0, y: F3_Y, z: 26.0, tag: "sniper", neighbors: ["wp_bridge3_se"] },
  { id: "wp_bridge3_se", x: 18.0, y: F3_Y, z: 21.0, tag: "rooftop", neighbors: ["wp_barb_se_f3", "wp_mah_f3_c"] },

  // ---- Outer Corner Hanout & Carpet Derbs ----
  { id: "wp_hnd_sw_n_out", x: -57.0, y: 0, z: 13.0, tag: "lane", neighbors: ["wp_blvd_w3", "wp_hnd_sw_in", "wp_ramp_barb_sw_bot"] },
  { id: "wp_hnd_sw_in", x: -57.0, y: 0, z: 28.0, tag: "room", neighbors: ["wp_hnd_sw_n_out", "wp_hnd_sw_out", "wp_barb_sw_out"] },
  { id: "wp_hnd_sw_out", x: -69.5, y: 0, z: 28.0, tag: "lane", neighbors: ["wp_sp_w_s", "wp_hnd_sw_in"] },
  { id: "wp_hnd_se_n_out", x: 57.0, y: 0, z: 13.0, tag: "lane", neighbors: ["wp_blvd_e3", "wp_hnd_se_in", "wp_ramp_barb_se_bot"] },
  { id: "wp_hnd_se_in", x: 57.0, y: 0, z: 28.0, tag: "room", neighbors: ["wp_hnd_se_n_out", "wp_hnd_se_out", "wp_barb_se_out"] },
  { id: "wp_hnd_se_out", x: 69.5, y: 0, z: 28.0, tag: "lane", neighbors: ["wp_sp_e_s", "wp_hnd_se_in"] },
];

const CASA_BOXES = buildCasablancaBoxes();

export const CASABLANCA_STREETS_MAP: SplatMapDefinition = {
  id: "casablanca_streets",
  nameAr: "كازا ستريت: الدرب والشانطي",
  nameEn: "Casablanca Boulevard & Alleys",
  taglineAr: "مدينة كازا العملاقة! شانطي النخل والطاكسي الحمر، 10 عمارات مفتوحة، زناقي الدرب الضيقة وسطوح 3 طوابق للقناصة!",
  taglineEn: "Massive Casablanca city! Palm boulevard, Red Petit-Taxis, 10 enterable Art-Deco buildings, tight Derb alleys & 3-story rooftops!",
  badgeAr: "الأضخم 🔥 كازا",
  badgeEn: "MEGA 🔥 CASA",
  sizeLabel: "176m × 132m",
  featuresAr: [
    "خريطة عملاقة 176×132م (6× أكبر!)",
    "10 عمارات ومقاهي مفتوحة بـ 3 طوابق",
    "زناقي الدرب الضيقة + مخابئ سرية",
    "طاكسيات كازا الحمر + برج القناصة العالي",
  ],
  featuresEn: [
    "Massive 176×132m city (>6× bigger!)",
    "10 enterable 3-story Art-Deco buildings",
    "Tight Derb alleys & secret crouch closets",
    "Red Petit-Taxis, Palms & 11.4m Sniper Perches",
  ],
  halfX: CASA_HALF_X,
  halfZ: CASA_HALF_Z,
  perimeterWallHeight: CASA_WALL_H,
  defaultRoofHeight: F2_Y,
  beacon: CASA_BEACON,
  boxes: CASA_BOXES,
  ramps: CASA_RAMPS,
  arches: CASA_ARCHES,
  inflatables: CASA_INFLATABLES,
  lanterns: CASA_LANTERNS,
  bouncePads: CASA_BOUNCE_PADS,
  props: CASA_PROPS,
  zones: CASA_ZONES,
  spawns: CASA_SPAWNS,
  pickups: CASA_PICKUPS,
  waypoints: CASA_WAYPOINTS,
  colliders: buildMapColliders({
    boxes: CASA_BOXES,
    inflatables: CASA_INFLATABLES,
    arches: CASA_ARCHES,
    props: CASA_PROPS,
  }),
  theme: {
    skyTopHex: "#131842",
    skyHorizonHex: "#ff8c5a",
    fogColorHex: "#2c1e4a",
    fogNear: 72,
    fogFar: 250,
    floorPrimaryHex: "#3b3e47",
    floorAccentHex: "#c99a6b",
    sunColorHex: "#ffc078",
    ambientColorHex: "#9b84bf",
  },
};
