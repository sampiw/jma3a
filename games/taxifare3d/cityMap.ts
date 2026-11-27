import {
  CashVanState,
  PASSENGER_PERSONAS,
  PoliceCruiserState,
  TaxiCityMode,
  TaxiFareBeacon,
} from "./types";

export const CITY_HALF_BOUND = 138; // Playable road envelope [-138..+138] (276m x 276m driveable, 340m visual island!)
export const ROAD_COORDS = [-120, -60, 0, 60, 120] as const;
export const ROAD_HALF_WIDTH = 9.2; // 18.4m wide 4-lane Moroccan avenues!
export const CAR_RADIUS = 1.42;

export type CityDistrictId = "DOWNTOWN" | "CORNICHE" | "MEDINA" | "ANFA";

export interface RoundedBoxCollider {
  id: string;
  cx: number;
  cz: number;
  hx: number; // inner half-width before corner radius
  hz: number; // inner half-depth before corner radius
  radius: number; // corner rounding radius (total half-extent = hx + radius)
  district: CityDistrictId;
}

export interface CircleCollider {
  id: string;
  cx: number;
  cz: number;
  radius: number;
}

export interface CityBuildingPlacement {
  id: string;
  glbPath: string;
  x: number;
  z: number;
  yaw: number;
  targetSpan: number;
  maxHeight: number;
  district: CityDistrictId;
}

export interface CityStuntRamp {
  id: string;
  x: number;
  z: number;
  yaw: number; // launch forward direction (+sin(yaw), +cos(yaw))
  width: number;
  length: number;
  height: number;
}

export interface CityTurboPad {
  id: string;
  x: number;
  z: number;
  yaw: number;
  width: number;
  length: number;
}

export interface CityDestructibleSpec {
  id: string;
  kind: "CAFE_TABLE" | "STALL_RED" | "STALL_GREEN" | "CART" | "CONE" | "BARREL";
  x: number;
  z: number;
  yaw: number;
}

export interface CityLandmark {
  id: string;
  nameAr: string;
  district: CityDistrictId;
  x: number;
  z: number;
}

export interface CityBlockVisual {
  id: string;
  cx: number;
  cz: number;
  sidewalkHx: number;
  sidewalkHz: number;
  district: CityDistrictId;
  hasNorthSouthAlley: boolean;
}

function getDistrictForBlock(bx: number, bz: number): CityDistrictId {
  if (bz > 45) return "CORNICHE"; // South row overlooking Atlantic beach & ocean!
  if (bx > 0 && bz < 45) return "DOWNTOWN"; // North-East Maarif & Twin-Center skyscrapers!
  if (bx < 0 && bz < 0) return "MEDINA"; // North-West Old Medina & Kasbah!
  return "ANFA"; // West/Central Anfa Garden Villas!
}

const BLOCK_CENTERS = [-90, -30, 30, 90] as const;

export const CITY_BLOCKS: CityBlockVisual[] = [];
export const CITY_BOX_COLLIDERS: RoundedBoxCollider[] = [];
export const CITY_BUILDINGS: CityBuildingPlacement[] = [];
export const CITY_DESTRUCTIBLES: CityDestructibleSpec[] = [];

// Deterministic pseudo-random helper for rich city dressing
function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

(function buildProceduralMoroccanMetropolis() {
  let bldCounter = 0;
  let propCounter = 0;

  const downtownSkyscrapers = [
    "/models/simsar/commercial/skyscraper-a.glb",
    "/models/simsar/commercial/skyscraper-b.glb",
    "/models/simsar/commercial/skyscraper-c.glb",
    "/models/simsar/commercial/skyscraper-d.glb",
  ];
  const midBuildings = [
    "/models/ksida/city/building-a.glb",
    "/models/ksida/city/building-c.glb",
    "/models/ksida/city/building-f.glb",
    "/models/ksida/city/building-j.glb",
  ];
  const anfaVillas = [
    "/models/simsar/suburban/villa-d.glb",
    "/models/simsar/suburban/villa-g.glb",
    "/models/simsar/suburban/villa-k.glb",
    "/models/simsar/suburban/villa-n.glb",
    "/models/simsar/suburban/villa-r.glb",
    "/models/simsar/suburban/villa-t.glb",
  ];

  for (let r = 0; r < BLOCK_CENTERS.length; r++) {
    for (let c = 0; c < BLOCK_CENTERS.length; c++) {
      const cx = BLOCK_CENTERS[c];
      const cz = BLOCK_CENTERS[r];
      const district = getDistrictForBlock(cx, cz);

      // Two Medina blocks feature a thrilling 9.6m-wide drive-through Souk Shortcut Alley!
      const hasAlley = (cx === -90 && cz === -30) || (cx === 30 && cz === -90);

      CITY_BLOCKS.push({
        id: `block_${r}_${c}`,
        cx,
        cz,
        sidewalkHx: 20.4,
        sidewalkHz: 20.4,
        district,
        hasNorthSouthAlley: hasAlley,
      });

      if (hasAlley) {
        // Left & Right split sub-blocks leaving x in [cx - 4.8 .. cx + 4.8] open for high-speed alley shortcuts!
        for (const side of [-1, 1] as const) {
          const subCx = cx + side * 12.4;
          CITY_BOX_COLLIDERS.push({
            id: `col_${r}_${c}_${side > 0 ? "E" : "W"}`,
            cx: subCx,
            cz,
            hx: 4.8,
            hz: 13.4,
            radius: 2.2,
            district,
          });

          // Buildings on each half of the shortcut block
          for (const zOff of [-8.2, 8.2]) {
            bldCounter++;
            const glb =
              district === "DOWNTOWN"
                ? midBuildings[bldCounter % midBuildings.length]
                : midBuildings[(bldCounter + 1) % midBuildings.length];
            CITY_BUILDINGS.push({
              id: `bld_${bldCounter}`,
              glbPath: glb,
              x: subCx,
              z: cz + zOff,
              yaw: side > 0 ? Math.PI / 2 : -Math.PI / 2,
              targetSpan: 11.2,
              maxHeight: 20.0,
              district,
            });
          }
        }

        // Bab Mansour Drive-Through Archways at both entrances of the shortcut alley!
        for (const zEnd of [-17.5, 17.5]) {
          bldCounter++;
          CITY_BUILDINGS.push({
            id: `arch_${bldCounter}`,
            glbPath: "/models/ksida/fantasy/arch-top.glb",
            x: cx,
            z: cz + zEnd,
            yaw: 0,
            targetSpan: 11.8,
            maxHeight: 13.5,
            district,
          });
        }

        // Souk stalls & barrels lining the shortcut alley edges!
        for (const zOff of [-10, 0, 10]) {
          propCounter++;
          CITY_DESTRUCTIBLES.push({
            id: `prop_${propCounter}`,
            kind: zOff === 0 ? "BARREL" : propCounter % 2 === 0 ? "STALL_RED" : "STALL_GREEN",
            x: cx + (zOff % 2 === 0 ? 3.4 : -3.4),
            z: cz + zOff,
            yaw: 0,
          });
        }
      } else {
        // Standard 32.8m x 32.8m solid building core inside 40.8m x 40.8m sidewalk island (4m wide sidewalk all around!)
        CITY_BOX_COLLIDERS.push({
          id: `col_${r}_${c}`,
          cx,
          cz,
          hx: 13.4,
          hz: 13.4,
          radius: 3.0,
          district,
        });

        // 4 quadrant architectural buildings per city block facing outward toward the 4 avenues!
        const quadOffsets: Array<[number, number, number]> = [
          [-7.6, -7.6, Math.PI],
          [7.6, -7.6, Math.PI / 2],
          [-7.6, 7.6, -Math.PI / 2],
          [7.6, 7.6, 0],
        ];

        quadOffsets.forEach(([qx, qz, qYaw], qIdx) => {
          bldCounter++;
          const hRand = seededRand(bldCounter * 17 + r * 7 + c);
          let glbPath = midBuildings[bldCounter % midBuildings.length];
          let targetSpan = 12.6;
          let maxHeight = 20.0;

          if (district === "DOWNTOWN") {
            if (qIdx % 2 === 0 || (cx === 90 && cz === -90)) {
              glbPath = downtownSkyscrapers[bldCounter % downtownSkyscrapers.length];
              targetSpan = 13.2;
              maxHeight = 28 + hRand * 10;
            } else {
              glbPath = midBuildings[bldCounter % midBuildings.length];
              targetSpan = 12.8;
              maxHeight = 22.0;
            }
          } else if (district === "CORNICHE") {
            if (qIdx >= 2) {
              // Oceanfront resorts & palm villas!
              glbPath =
                qIdx === 2
                  ? "/models/simsar/commercial/skyscraper-b.glb"
                  : anfaVillas[bldCounter % anfaVillas.length];
              targetSpan = 12.4;
              maxHeight = qIdx === 2 ? 24 : 15;
            } else {
              glbPath = anfaVillas[(bldCounter + 2) % anfaVillas.length];
              targetSpan = 12.2;
              maxHeight = 15;
            }
          } else if (district === "MEDINA") {
            if (qIdx === 0 && cx === -90 && cz === -90) {
              glbPath = "/models/ksida/kasbah-tower.glb";
              targetSpan = 12.4;
              maxHeight = 22;
            } else {
              glbPath = midBuildings[(bldCounter + qIdx) % midBuildings.length];
              targetSpan = 12.4;
              maxHeight = 18;
            }
          } else {
            // ANFA luxury villas & plazas
            glbPath = anfaVillas[(bldCounter + qIdx) % anfaVillas.length];
            targetSpan = 12.4;
            maxHeight = 15.5;
          }

          CITY_BUILDINGS.push({
            id: `bld_${bldCounter}`,
            glbPath,
            x: cx + qx,
            z: cz + qz,
            yaw: qYaw,
            targetSpan,
            maxHeight,
            district,
          });
        });
      }

      // Sidewalk Destructible Props (Cafés, Stalls, Carts, Cones) on outer sidewalk edges!
      const sidewalkSpots: Array<[number, number, number]> = [
        [0, 18.6, 0],
        [0, -18.6, Math.PI],
        [18.6, 0, Math.PI / 2],
        [-18.6, 0, -Math.PI / 2],
      ];
      sidewalkSpots.forEach(([sx, sz, sYaw], sIdx) => {
        if (hasAlley && sx === 0) return; // Keep shortcut arch entrances clear!
        if ((r + c + sIdx) % 2 !== 0) return;
        propCounter++;
        const kinds: CityDestructibleSpec["kind"][] =
          district === "MEDINA"
            ? ["STALL_RED", "STALL_GREEN", "CART", "BARREL"]
            : district === "CORNICHE"
            ? ["CAFE_TABLE", "CAFE_TABLE", "CONE", "STALL_GREEN"]
            : ["CAFE_TABLE", "CONE", "CART", "BARREL"];
        CITY_DESTRUCTIBLES.push({
          id: `prop_${propCounter}`,
          kind: kinds[propCounter % kinds.length],
          x: cx + sx,
          z: cz + sz,
          yaw: sYaw,
        });
      });
    }
  }
})();

export const CITY_CIRCLE_COLLIDERS: CircleCollider[] = [
  // Central Ronda Oasis Fountain at (0, 0)
  { id: "central_ronda_fountain", cx: 0, cz: 0, radius: 4.3 },
];

export const CITY_STUNT_RAMPS: CityStuntRamp[] = [
  // 4 Grand Ronda Fountain Launch Ramps (jump right over the center fountain!)
  { id: "ramp_ronda_n", x: 0, z: 15.5, yaw: Math.PI, width: 5.4, length: 7.5, height: 2.0 },
  { id: "ramp_ronda_s", x: 0, z: -15.5, yaw: 0, width: 5.4, length: 7.5, height: 2.0 },
  { id: "ramp_ronda_w", x: 15.5, z: 0, yaw: -Math.PI / 2, width: 5.4, length: 7.5, height: 2.0 },
  { id: "ramp_ronda_e", x: -15.5, z: 0, yaw: Math.PI / 2, width: 5.4, length: 7.5, height: 2.0 },
  // 2 Corniche Beachfront Pier Jumps!
  { id: "ramp_corniche_e", x: 42, z: 120, yaw: -Math.PI / 2, width: 5.8, length: 8.2, height: 2.1 },
  { id: "ramp_corniche_w", x: -42, z: 120, yaw: Math.PI / 2, width: 5.8, length: 8.2, height: 2.1 },
  // 2 Downtown & Medina Highway Jumps!
  { id: "ramp_downtown", x: 60, z: -42, yaw: 0, width: 5.4, length: 7.6, height: 1.9 },
  { id: "ramp_medina", x: -60, z: -42, yaw: Math.PI, width: 5.4, length: 7.6, height: 1.9 },
];

export const CITY_TURBO_PADS: CityTurboPad[] = [
  { id: "turbo_corniche_1", x: 0, z: 120, yaw: Math.PI / 2, width: 5.2, length: 8.0 },
  { id: "turbo_corniche_2", x: -90, z: 120, yaw: Math.PI / 2, width: 5.2, length: 8.0 },
  { id: "turbo_corniche_3", x: 90, z: 120, yaw: -Math.PI / 2, width: 5.2, length: 8.0 },
  { id: "turbo_north_1", x: 0, z: -120, yaw: -Math.PI / 2, width: 5.2, length: 8.0 },
  { id: "turbo_east_1", x: 120, z: 0, yaw: 0, width: 5.2, length: 8.0 },
  { id: "turbo_west_1", x: -120, z: 0, yaw: Math.PI, width: 5.2, length: 8.0 },
  { id: "turbo_alley_w", x: -90, z: -30, yaw: 0, width: 4.4, length: 7.0 },
  { id: "turbo_alley_n", x: 30, z: -90, yaw: Math.PI, width: 4.4, length: 7.0 },
];

// 24 Named Moroccan Pickup & Drop-Off Curb Landmarks (all positioned cleanly on road-adjacent curbs!)
export const CITY_LANDMARKS: CityLandmark[] = [
  { id: "lm_twin_center", nameAr: "توين سنتر المعاريف 🏙️", district: "DOWNTOWN", x: 60, z: -88 },
  { id: "lm_boraq_station", nameAr: "محطة قطار البراق 🚄", district: "DOWNTOWN", x: 120, z: -88 },
  { id: "lm_casa_port", nameAr: "بلازا الأعمال 💼", district: "DOWNTOWN", x: 88, z: -60 },
  { id: "lm_grand_mall", nameAr: "موروكو مول التجاري 🛍️", district: "DOWNTOWN", x: 120, z: -28 },
  { id: "lm_hassan_blvd", nameAr: "شارع الحسن الثاني 🌴", district: "DOWNTOWN", x: 32, z: -60 },
  { id: "lm_sky_hotel", nameAr: "أوطيل رويال 5 نجوم 👑", district: "DOWNTOWN", x: 88, z: -120 },

  { id: "lm_ain_diab", nameAr: "كورنيش عين الذئاب 🌊", district: "CORNICHE", x: 0, z: 115 },
  { id: "lm_marina_yacht", nameAr: "مارينا اليخوت VIP 🛥️", district: "CORNICHE", x: 88, z: 120 },
  { id: "lm_surf_club", nameAr: "شاطئ تاغزوت سورف 🏄", district: "CORNICHE", x: -88, z: 120 },
  { id: "lm_beach_cafe", nameAr: "قهوة البحر المشمسة ☕", district: "CORNICHE", x: 32, z: 120 },
  { id: "lm_phare_el_hank", nameAr: "منارة العنق البحرية 🗼", district: "CORNICHE", x: -120, z: 92 },
  { id: "lm_palm_boardwalk", nameAr: "ممشي النخيل الشاطئي 🌴", district: "CORNICHE", x: 120, z: 92 },

  { id: "lm_bab_mansour", nameAr: "باب منصور التاريخي 🏰", district: "MEDINA", x: -90, z: -60 },
  { id: "lm_jamaa_elfna", nameAr: "ساحة جامع الفنا 🐍", district: "MEDINA", x: -60, z: -90 },
  { id: "lm_souk_derb", nameAr: "سويقة الدرب الكبير 🛒", district: "MEDINA", x: -120, z: -88 },
  { id: "lm_kasbah_oudaya", nameAr: "قصبة الوداية العتيقة 🕌", district: "MEDINA", x: -88, z: -120 },
  { id: "lm_essaouira_mill", nameAr: "طاحونة الصويرة الهوائية 🌬️", district: "MEDINA", x: -120, z: -30 },
  { id: "lm_hammam_baldi", nameAr: "حمام البهجة البلدي 🪣", district: "MEDINA", x: -32, z: -120 },

  { id: "lm_anfa_palace", nameAr: "قصر أنفا الملكي ✨", district: "ANFA", x: -60, z: 32 },
  { id: "lm_palmeraie_vip", nameAr: "فيلات النخيل VIP 🏡", district: "ANFA", x: -120, z: 32 },
  { id: "lm_ronda_plaza", nameAr: "ساحة الروندا الكبرى ⛲", district: "ANFA", x: -24, z: 0 },
  { id: "lm_royal_garden", nameAr: "حدائق الرياض الأخضر 🌿", district: "ANFA", x: 60, z: 32 },
  { id: "lm_stadium_gate", nameAr: "باب المركب الرياضي ⚽", district: "ANFA", x: -32, z: 60 },
  { id: "lm_airport_express", nameAr: "مخرج طريق المطار ✈️", district: "ANFA", x: 120, z: 32 },
];

// 25-Node Intersection Graph for Smart AI Taxi Bots, Cash Van & Police Cruiser!
export interface RoadGraphNode {
  id: number;
  x: number;
  z: number;
  neighbors: number[];
}

export const CITY_ROAD_GRAPH: RoadGraphNode[] = [];
(function buildRoadGraph() {
  for (let rz = 0; rz < ROAD_COORDS.length; rz++) {
    for (let cx = 0; cx < ROAD_COORDS.length; cx++) {
      const id = rz * 5 + cx;
      const neighbors: number[] = [];
      if (cx > 0) neighbors.push(rz * 5 + (cx - 1));
      if (cx < 4) neighbors.push(rz * 5 + (cx + 1));
      if (rz > 0) neighbors.push((rz - 1) * 5 + cx);
      if (rz < 4) neighbors.push((rz + 1) * 5 + cx);
      CITY_ROAD_GRAPH.push({
        id,
        x: ROAD_COORDS[cx],
        z: ROAD_COORDS[rz],
        neighbors,
      });
    }
  }
})();

export const CASH_VAN_LOOP_ROUTE: Array<{ x: number; z: number }> = [
  { x: -60, z: -60 },
  { x: 60, z: -60 },
  { x: 60, z: 60 },
  { x: -60, z: 60 },
];

export function createInitialCashVan(): CashVanState {
  return {
    x: -60,
    z: 0,
    yaw: Math.PI, // heading -Z toward (-60, -60)
    speed: 15.5,
    routeIndex: 0,
    lastHitAt: 0,
  };
}

export function createInitialPoliceCruiser(): PoliceCruiserState {
  return {
    x: 60,
    z: 0,
    yaw: 0,
    speed: 14.0,
    chasingId: null,
    activeUntil: 0,
  };
}

export function getCitySpawnSlots(): Array<{ x: number; y: number; z: number; yaw: number }> {
  return [
    { x: 0, y: 0, z: 34, yaw: Math.PI }, // Facing North into Ronda
    { x: 0, y: 0, z: -34, yaw: 0 }, // Facing South into Ronda
    { x: 34, y: 0, z: 0, yaw: -Math.PI / 2 }, // Facing West into Ronda
    { x: -34, y: 0, z: 0, yaw: Math.PI / 2 }, // Facing East into Ronda
    { x: 60, y: 0, z: 26, yaw: Math.PI },
    { x: -60, y: 0, z: 26, yaw: Math.PI },
    { x: 60, y: 0, z: -26, yaw: 0 },
    { x: -60, y: 0, z: -26, yaw: 0 },
  ];
}

let beaconSeq = 1;

export function spawnSingleFareBeacon(
  existingBeacons: TaxiFareBeacon[],
  mode: TaxiCityMode,
  now = Date.now()
): TaxiFareBeacon {
  const occupiedLandmarks = new Set<string>();
  for (const b of existingBeacons) {
    occupiedLandmarks.add(b.pickupLandmarkId);
  }

  const candidates = CITY_LANDMARKS.filter((lm) => !occupiedLandmarks.has(lm.id));
  const pool = candidates.length > 0 ? candidates : CITY_LANDMARKS;
  const pickup = pool[Math.floor(Math.random() * pool.length)];

  // Pick a destination at least 95m away across the city for an exciting Crazy-Taxi sprint!
  const farDests = CITY_LANDMARKS.filter(
    (lm) => lm.id !== pickup.id && Math.hypot(lm.x - pickup.x, lm.z - pickup.z) >= 95
  );
  const destPool = farDests.length > 0 ? farDests : CITY_LANDMARKS.filter((lm) => lm.id !== pickup.id);
  const dest = destPool[Math.floor(Math.random() * destPool.length)];

  const forceVip = mode === "GOLD_RUSH" || Math.random() < 0.42;
  const matchingPersonas = PASSENGER_PERSONAS.map((p, idx) => ({ p, idx })).filter(
    (item) => item.p.isVip === forceVip
  );
  const chosen =
    matchingPersonas[Math.floor(Math.random() * matchingPersonas.length)] || {
      p: PASSENGER_PERSONAS[0],
      idx: 0,
    };

  const distMeters = Math.hypot(dest.x - pickup.x, dest.z - pickup.z);
  const distBonus = Math.round(distMeters * 0.55);
  const baseFareDh = Math.round((chosen.p.baseFareDh + distBonus) / 5) * 5;

  beaconSeq += 1;
  return {
    id: `fare_${now}_${beaconSeq}`,
    personaIndex: chosen.idx,
    isVip: chosen.p.isVip,
    pickupLandmarkId: pickup.id,
    pickupNameAr: pickup.nameAr,
    pickupX: pickup.x,
    pickupZ: pickup.z,
    destLandmarkId: dest.id,
    destNameAr: dest.nameAr,
    destX: dest.x,
    destZ: dest.z,
    baseFareDh,
    spawnedAt: now,
  };
}

export function createInitialFareBeacons(mode: TaxiCityMode, count = 6): TaxiFareBeacon[] {
  const list: TaxiFareBeacon[] = [];
  const now = Date.now();
  for (let i = 0; i < count; i++) {
    list.push(spawnSingleFareBeacon(list, mode, now + i));
  }
  return list;
}

/** Finds nearest intersection node to arbitrary world (x, z) */
export function findNearestGraphNode(x: number, z: number): RoadGraphNode {
  let best = CITY_ROAD_GRAPH[0];
  let bestDistSq = Infinity;
  for (const node of CITY_ROAD_GRAPH) {
    const d2 = (node.x - x) * (node.x - x) + (node.z - z) * (node.z - z);
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      best = node;
    }
  }
  return best;
}

/** Computes next road intersection waypoint toward (goalX, goalZ) via BFS on the 25-node avenue grid */
export function computeNextRoadWaypoint(
  fromX: number,
  fromZ: number,
  goalX: number,
  goalZ: number
): { x: number; z: number } {
  const directDist = Math.hypot(goalX - fromX, goalZ - fromZ);
  // If already on the same avenue/boulevard corridor and close, drive straight to curb!
  const sameAvenueX = Math.abs(fromX - goalX) < 10.5;
  const sameAvenueZ = Math.abs(fromZ - goalZ) < 10.5;
  if (directDist < 36 || sameAvenueX || sameAvenueZ) {
    return { x: goalX, z: goalZ };
  }

  const startNode = findNearestGraphNode(fromX, fromZ);
  const endNode = findNearestGraphNode(goalX, goalZ);
  if (startNode.id === endNode.id) {
    return { x: goalX, z: goalZ };
  }

  const visited = new Array<boolean>(CITY_ROAD_GRAPH.length).fill(false);
  const parent = new Array<number>(CITY_ROAD_GRAPH.length).fill(-1);
  const queue: number[] = [startNode.id];
  visited[startNode.id] = true;

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur === endNode.id) break;
    for (const nxt of CITY_ROAD_GRAPH[cur].neighbors) {
      if (!visited[nxt]) {
        visited[nxt] = true;
        parent[nxt] = cur;
        queue.push(nxt);
      }
    }
  }

  // Walk back from endNode to the immediate child of startNode
  let step = endNode.id;
  while (parent[step] !== -1 && parent[step] !== startNode.id) {
    step = parent[step];
  }

  // If car hasn't reached startNode's avenue alignment yet, pass through startNode first
  const distToStart = Math.hypot(startNode.x - fromX, startNode.z - fromZ);
  const nextNode = CITY_ROAD_GRAPH[step];
  if (distToStart > 12) {
    const dot =
      (nextNode.x - startNode.x) * (startNode.x - fromX) +
      (nextNode.z - startNode.z) * (startNode.z - fromZ);
    if (dot > 0) {
      return { x: startNode.x, z: startNode.z };
    }
  }

  // Offset slightly away from exact (0,0) Ronda fountain center!
  if (nextNode.x === 0 && nextNode.z === 0) {
    return { x: fromX >= 0 ? 9.5 : -9.5, z: fromZ >= 0 ? 9.5 : -9.5 };
  }
  return { x: nextNode.x, z: nextNode.z };
}
