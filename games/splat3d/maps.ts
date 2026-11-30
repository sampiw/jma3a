import { CASABLANCA_STREETS_MAP } from "./casablancaMap";
import {
  ArenaArch,
  ArenaBouncePad,
  ArenaBox,
  ArenaBoxStyle,
  ArenaInflatable,
  ArenaLantern,
  ArenaProp,
  ArenaRamp,
  ArenaSurfaceKind,
  ArenaWaypoint,
  ArenaZone,
  BeaconConfig,
  DEFAULT_SPLAT_MAP_ID,
  PickupNode,
  SolidCollider,
  SpawnPoint,
  SplatMapDefinition,
  SplatMapId,
  SplatTeam,
} from "./types";

export { CASABLANCA_STREETS_MAP };

// ---------------------------------------------------------------------------
// Shared Collider Builder (Boxes + Inflatables + Arches + Colliding Props)
// ---------------------------------------------------------------------------

export function buildMapColliders(params: {
  boxes: ArenaBox[];
  inflatables: ArenaInflatable[];
  arches: ArenaArch[];
  props?: ArenaProp[];
}): SolidCollider[] {
  const out: SolidCollider[] = [];

  for (const b of params.boxes) {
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

  for (const inf of params.inflatables) {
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

  for (const arch of params.arches) {
    const halfSpan = arch.span / 2;
    const pOffset = halfSpan - arch.pillarWidth / 2;
    const lintelH = Math.max(0.4, arch.height - arch.openingHeight);

    if (arch.orientation === "ew") {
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

  for (const prop of params.props ?? []) {
    if (!prop.hasCollider) continue;
    const w = prop.colliderW ?? 1.4;
    const h = prop.colliderH ?? 1.2;
    const d = prop.colliderD ?? 1.4;
    const surface: ArenaSurfaceKind =
      prop.kind === "inflatable_camel" || prop.kind === "inflatable_chicken"
        ? "inflatable"
        : "cover";
    out.push({
      id: `prop_col_${prop.id}`,
      minX: prop.x - w / 2,
      maxX: prop.x + w / 2,
      minY: prop.y,
      maxY: prop.y + h,
      minZ: prop.z - d / 2,
      maxZ: prop.z + d / 2,
      surface,
      walkableTop: Boolean(prop.walkableTop),
    });
  }

  return out;
}

// ---------------------------------------------------------------------------
// Architectural Wall Builders (Mathematically Exact Doorways & Windows)
// ---------------------------------------------------------------------------

interface WallOpening {
  center: number;
  width: number;
  sillHeight: number;
  topHeight: number;
}

function buildWallAlongX(opts: {
  idPrefix: string;
  startX: number;
  endX: number;
  z: number;
  thickness: number;
  baseY: number;
  height: number;
  style: ArenaBoxStyle;
  surface?: ArenaSurfaceKind;
  buildingId?: string;
  isInterior?: boolean;
  teamTint?: SplatTeam;
  accentHex?: string;
  openings?: WallOpening[];
}): ArenaBox[] {
  const boxes: ArenaBox[] = [];
  const surface = opts.surface ?? (opts.isInterior ? "interior_wall" : "wall");
  const openings = [...(opts.openings ?? [])].sort((a, b) => a.center - b.center);
  let cursor = opts.startX;
  let segIdx = 0;

  for (const op of openings) {
    const opMin = Math.max(opts.startX, op.center - op.width / 2);
    const opMax = Math.min(opts.endX, op.center + op.width / 2);

    if (opMin - cursor > 0.08) {
      const segW = opMin - cursor;
      boxes.push({
        id: `${opts.idPrefix}_seg_${segIdx++}`,
        x: cursor + segW / 2,
        y: opts.baseY,
        z: opts.z,
        w: segW,
        h: opts.height,
        d: opts.thickness,
        surface,
        style: opts.style,
        buildingId: opts.buildingId,
        isInterior: opts.isInterior,
        teamTint: opts.teamTint,
        accentHex: opts.accentHex,
      });
    }

    const opW = opMax - opMin;
    if (opW > 0.08) {
      const opCenter = (opMin + opMax) / 2;
      if (op.sillHeight > 0.05) {
        boxes.push({
          id: `${opts.idPrefix}_sill_${segIdx}`,
          x: opCenter,
          y: opts.baseY,
          z: opts.z,
          w: opW,
          h: op.sillHeight,
          d: opts.thickness,
          surface: "cover",
          style: "window_sill",
          buildingId: opts.buildingId,
          isInterior: opts.isInterior,
          teamTint: opts.teamTint,
        });
      }
      if (op.topHeight < opts.height - 0.05) {
        const lintelH = opts.height - op.topHeight;
        boxes.push({
          id: `${opts.idPrefix}_lintel_${segIdx}`,
          x: opCenter,
          y: opts.baseY + op.topHeight,
          z: opts.z,
          w: opW,
          h: lintelH,
          d: opts.thickness,
          surface,
          style: opts.style,
          buildingId: opts.buildingId,
          isInterior: opts.isInterior,
          teamTint: opts.teamTint,
          accentHex: opts.accentHex,
        });
      }
      segIdx++;
    }

    cursor = Math.max(cursor, opMax);
  }

  if (opts.endX - cursor > 0.08) {
    const segW = opts.endX - cursor;
    boxes.push({
      id: `${opts.idPrefix}_seg_${segIdx++}`,
      x: cursor + segW / 2,
      y: opts.baseY,
      z: opts.z,
      w: segW,
      h: opts.height,
      d: opts.thickness,
      surface,
      style: opts.style,
      buildingId: opts.buildingId,
      isInterior: opts.isInterior,
      teamTint: opts.teamTint,
      accentHex: opts.accentHex,
    });
  }

  return boxes;
}

function buildWallAlongZ(opts: {
  idPrefix: string;
  x: number;
  startZ: number;
  endZ: number;
  thickness: number;
  baseY: number;
  height: number;
  style: ArenaBoxStyle;
  surface?: ArenaSurfaceKind;
  buildingId?: string;
  isInterior?: boolean;
  teamTint?: SplatTeam;
  accentHex?: string;
  openings?: WallOpening[];
}): ArenaBox[] {
  const boxes: ArenaBox[] = [];
  const surface = opts.surface ?? (opts.isInterior ? "interior_wall" : "wall");
  const openings = [...(opts.openings ?? [])].sort((a, b) => a.center - b.center);
  let cursor = opts.startZ;
  let segIdx = 0;

  for (const op of openings) {
    const opMin = Math.max(opts.startZ, op.center - op.width / 2);
    const opMax = Math.min(opts.endZ, op.center + op.width / 2);

    if (opMin - cursor > 0.08) {
      const segD = opMin - cursor;
      boxes.push({
        id: `${opts.idPrefix}_seg_${segIdx++}`,
        x: opts.x,
        y: opts.baseY,
        z: cursor + segD / 2,
        w: opts.thickness,
        h: opts.height,
        d: segD,
        surface,
        style: opts.style,
        buildingId: opts.buildingId,
        isInterior: opts.isInterior,
        teamTint: opts.teamTint,
        accentHex: opts.accentHex,
      });
    }

    const opD = opMax - opMin;
    if (opD > 0.08) {
      const opCenter = (opMin + opMax) / 2;
      if (op.sillHeight > 0.05) {
        boxes.push({
          id: `${opts.idPrefix}_sill_${segIdx}`,
          x: opts.x,
          y: opts.baseY,
          z: opCenter,
          w: opts.thickness,
          h: op.sillHeight,
          d: opD,
          surface: "cover",
          style: "window_sill",
          buildingId: opts.buildingId,
          isInterior: opts.isInterior,
          teamTint: opts.teamTint,
        });
      }
      if (op.topHeight < opts.height - 0.05) {
        const lintelH = opts.height - op.topHeight;
        boxes.push({
          id: `${opts.idPrefix}_lintel_${segIdx}`,
          x: opts.x,
          y: opts.baseY + op.topHeight,
          z: opCenter,
          w: opts.thickness,
          h: lintelH,
          d: opD,
          surface,
          style: opts.style,
          buildingId: opts.buildingId,
          isInterior: opts.isInterior,
          teamTint: opts.teamTint,
          accentHex: opts.accentHex,
        });
      }
      segIdx++;
    }

    cursor = Math.max(cursor, opMax);
  }

  if (opts.endZ - cursor > 0.08) {
    const segD = opts.endZ - cursor;
    boxes.push({
      id: `${opts.idPrefix}_seg_${segIdx++}`,
      x: opts.x,
      y: opts.baseY,
      z: cursor + segD / 2,
      w: opts.thickness,
      h: opts.height,
      d: segD,
      surface,
      style: opts.style,
      buildingId: opts.buildingId,
      isInterior: opts.isInterior,
      teamTint: opts.teamTint,
      accentHex: opts.accentHex,
    });
  }

  return boxes;
}

// ===========================================================================
// MAP 1: CLASSIC MEDINA COURTYARD (68m x 56m) — Preserved 100% Exact!
// ===========================================================================

const MEDINA_HALF_X = 34;
const MEDINA_HALF_Z = 28;
const MEDINA_BALCONY_H = 2.6;
const MEDINA_WALL_H = 6.5;

const MEDINA_BEACON: BeaconConfig = {
  x: 0,
  y: 0,
  z: 0,
  radius: 4.8,
  captureRatePerSec: 28,
  scorePerTick: 2,
  tickIntervalMs: 2500,
};

const MEDINA_BOXES: ArenaBox[] = [
  // Perimeter Kasbah Walls (height 6.5m)
  {
    id: "wall_north",
    x: 0,
    y: 0,
    z: -(MEDINA_HALF_Z + 1),
    w: MEDINA_HALF_X * 2 + 4,
    h: MEDINA_WALL_H,
    d: 2,
    surface: "wall",
    style: "kasbah",
  },
  {
    id: "wall_south",
    x: 0,
    y: 0,
    z: MEDINA_HALF_Z + 1,
    w: MEDINA_HALF_X * 2 + 4,
    h: MEDINA_WALL_H,
    d: 2,
    surface: "wall",
    style: "kasbah",
  },
  {
    id: "wall_west",
    x: -(MEDINA_HALF_X + 1),
    y: 0,
    z: 0,
    w: 2,
    h: MEDINA_WALL_H,
    d: MEDINA_HALF_Z * 2,
    surface: "wall",
    style: "kasbah",
    teamTint: "cyan",
  },
  {
    id: "wall_east",
    x: MEDINA_HALF_X + 1,
    y: 0,
    z: 0,
    w: 2,
    h: MEDINA_WALL_H,
    d: MEDINA_HALF_Z * 2,
    surface: "wall",
    style: "kasbah",
    teamTint: "coral",
  },

  // 2 Symmetrical Elevated Kasbah Balcony Platforms (y = 2.6m)
  {
    id: "balcony_north",
    x: 0,
    y: 0,
    z: -18,
    w: 16,
    h: MEDINA_BALCONY_H,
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
    h: MEDINA_BALCONY_H,
    d: 6.4,
    surface: "platform",
    style: "balcony",
    walkableTop: true,
  },

  // Waist-high balcony parapet battlements
  {
    id: "parapet_nw",
    x: -5.2,
    y: MEDINA_BALCONY_H,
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
    y: MEDINA_BALCONY_H,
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
    y: MEDINA_BALCONY_H,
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
    y: MEDINA_BALCONY_H,
    z: 15.1,
    w: 4.6,
    h: 1.05,
    d: 0.6,
    surface: "cover",
    style: "sandstone",
  },

  // Central Beacon Courtyard — 4 low sandstone cover walls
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

  // Team Spawn Anti-Camp Sandstone Walls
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

  // Waist-high Medina wooden crates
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

const MEDINA_RAMPS: ArenaRamp[] = [
  { id: "ramp_nw", x: -11.75, z: -18, w: 7.5, d: 4.4, yLow: 0, yHigh: MEDINA_BALCONY_H, dir: "+x", style: "sandstone" },
  { id: "ramp_ne", x: 11.75, z: -18, w: 7.5, d: 4.4, yLow: 0, yHigh: MEDINA_BALCONY_H, dir: "-x", style: "sandstone" },
  { id: "ramp_sw", x: -11.75, z: 18, w: 7.5, d: 4.4, yLow: 0, yHigh: MEDINA_BALCONY_H, dir: "+x", style: "sandstone" },
  { id: "ramp_se", x: 11.75, z: 18, w: 7.5, d: 4.4, yLow: 0, yHigh: MEDINA_BALCONY_H, dir: "-x", style: "sandstone" },
];

const MEDINA_ARCHES: ArenaArch[] = [
  { id: "arch_west", x: -16.5, y: 0, z: 0, span: 7.6, height: 5.4, thickness: 1.4, pillarWidth: 1.3, openingHeight: 4.0, orientation: "ew", accent: "cyan" },
  { id: "arch_east", x: 16.5, y: 0, z: 0, span: 7.6, height: 5.4, thickness: 1.4, pillarWidth: 1.3, openingHeight: 4.0, orientation: "ew", accent: "coral" },
  { id: "arch_north", x: 0, y: 0, z: -10.5, span: 7.0, height: 5.0, thickness: 1.3, pillarWidth: 1.2, openingHeight: 3.7, orientation: "ns", accent: "gold" },
  { id: "arch_south", x: 0, y: 0, z: 10.5, span: 7.0, height: 5.0, thickness: 1.3, pillarWidth: 1.2, openingHeight: 3.7, orientation: "ns", accent: "gold" },
];

const MEDINA_INFLATABLES: ArenaInflatable[] = [
  { id: "inf_mid_w", x: -11.0, y: 0, z: 0, w: 1.6, h: 1.12, d: 3.4, shape: "bunker", teamTint: "cyan" },
  { id: "inf_mid_e", x: 11.0, y: 0, z: 0, w: 1.6, h: 1.12, d: 3.4, shape: "bunker", teamTint: "coral" },
  { id: "inf_nw", x: -14.0, y: 0, z: -9.5, w: 2.2, h: 1.12, d: 2.2, shape: "cylinder", teamTint: "cyan" },
  { id: "inf_sw", x: -14.0, y: 0, z: 9.5, w: 2.2, h: 1.12, d: 2.2, shape: "cylinder", teamTint: "cyan" },
  { id: "inf_ne", x: 14.0, y: 0, z: -9.5, w: 2.2, h: 1.12, d: 2.2, shape: "cylinder", teamTint: "coral" },
  { id: "inf_se", x: 14.0, y: 0, z: 9.5, w: 2.2, h: 1.12, d: 2.2, shape: "cylinder", teamTint: "coral" },
  { id: "inf_outer_nw", x: -22.5, y: 0, z: -13.0, w: 2.8, h: 1.12, d: 1.6, shape: "wedge", teamTint: "cyan" },
  { id: "inf_outer_sw", x: -22.5, y: 0, z: 13.0, w: 2.8, h: 1.12, d: 1.6, shape: "wedge", teamTint: "cyan" },
  { id: "inf_outer_ne", x: 22.5, y: 0, z: -13.0, w: 2.8, h: 1.12, d: 1.6, shape: "wedge", teamTint: "coral" },
  { id: "inf_outer_se", x: 22.5, y: 0, z: 13.0, w: 2.8, h: 1.12, d: 1.6, shape: "wedge", teamTint: "coral" },
];

const MEDINA_LANTERNS: ArenaLantern[] = [
  { id: "lan_c_nw", x: -8.6, y: 0, z: -6.2, height: 3.4, colorHex: "#ffb347", intensity: 1.4 },
  { id: "lan_c_ne", x: 8.6, y: 0, z: -6.2, height: 3.4, colorHex: "#ffb347", intensity: 1.4 },
  { id: "lan_c_sw", x: -8.6, y: 0, z: 6.2, height: 3.4, colorHex: "#ffb347", intensity: 1.4 },
  { id: "lan_c_se", x: 8.6, y: 0, z: 6.2, height: 3.4, colorHex: "#ffb347", intensity: 1.4 },
  { id: "lan_b_nw", x: -7.4, y: MEDINA_BALCONY_H, z: -20.6, height: 2.8, colorHex: "#00f2fe", intensity: 1.2 },
  { id: "lan_b_ne", x: 7.4, y: MEDINA_BALCONY_H, z: -20.6, height: 2.8, colorHex: "#ff4b6e", intensity: 1.2 },
  { id: "lan_b_sw", x: -7.4, y: MEDINA_BALCONY_H, z: 20.6, height: 2.8, colorHex: "#00f2fe", intensity: 1.2 },
  { id: "lan_b_se", x: 7.4, y: MEDINA_BALCONY_H, z: 20.6, height: 2.8, colorHex: "#ff4b6e", intensity: 1.2 },
  { id: "lan_w_n", x: -29.0, y: 0, z: -12.0, height: 3.8, colorHex: "#00f2fe", intensity: 1.3 },
  { id: "lan_w_s", x: -29.0, y: 0, z: 12.0, height: 3.8, colorHex: "#00f2fe", intensity: 1.3 },
  { id: "lan_e_n", x: 29.0, y: 0, z: -12.0, height: 3.8, colorHex: "#ff4b6e", intensity: 1.3 },
  { id: "lan_e_s", x: 29.0, y: 0, z: 12.0, height: 3.8, colorHex: "#ff4b6e", intensity: 1.3 },
];

const MEDINA_SPAWNS: SpawnPoint[] = [
  { id: "sp_cyan_1", team: "cyan", x: -29.5, y: 0, z: -10.0, yaw: -Math.PI / 2 },
  { id: "sp_cyan_2", team: "cyan", x: -28.0, y: 0, z: -3.2, yaw: -Math.PI / 2 },
  { id: "sp_cyan_3", team: "cyan", x: -28.0, y: 0, z: 3.2, yaw: -Math.PI / 2 },
  { id: "sp_cyan_4", team: "cyan", x: -29.5, y: 0, z: 10.0, yaw: -Math.PI / 2 },
  { id: "sp_coral_1", team: "coral", x: 29.5, y: 0, z: -10.0, yaw: Math.PI / 2 },
  { id: "sp_coral_2", team: "coral", x: 28.0, y: 0, z: -3.2, yaw: Math.PI / 2 },
  { id: "sp_coral_3", team: "coral", x: 28.0, y: 0, z: 3.2, yaw: Math.PI / 2 },
  { id: "sp_coral_4", team: "coral", x: 29.5, y: 0, z: 10.0, yaw: Math.PI / 2 },
];

const MEDINA_PICKUPS: PickupNode[] = [
  { id: "pickup_health_n", kind: "HEALTH", x: 0, y: MEDINA_BALCONY_H, z: -18, respawnMs: 14000, available: true, respawnAt: 0 },
  { id: "pickup_health_s", kind: "HEALTH", x: 0, y: MEDINA_BALCONY_H, z: 18, respawnMs: 14000, available: true, respawnAt: 0 },
  { id: "pickup_speed_w", kind: "SPEED_BOOST", x: -18.5, y: 0, z: 0, respawnMs: 12000, available: true, respawnAt: 0 },
  { id: "pickup_speed_e", kind: "SPEED_BOOST", x: 18.5, y: 0, z: 0, respawnMs: 12000, available: true, respawnAt: 0 },
];

const MEDINA_WAYPOINTS: ArenaWaypoint[] = [
  { id: "wp_beacon", x: 0, y: 0, z: 0, tag: "beacon", neighbors: ["wp_mid_w", "wp_mid_e", "wp_arch_n", "wp_arch_s", "wp_flank_nw", "wp_flank_ne", "wp_flank_sw", "wp_flank_se"] },
  { id: "wp_mid_w", x: -7.5, y: 0, z: 0, tag: "lane", neighbors: ["wp_beacon", "wp_arch_w_in", "wp_flank_nw", "wp_flank_sw"] },
  { id: "wp_mid_e", x: 7.5, y: 0, z: 0, tag: "lane", neighbors: ["wp_beacon", "wp_arch_e_in", "wp_flank_ne", "wp_flank_se"] },
  { id: "wp_arch_w_in", x: -16.5, y: 0, z: 0, tag: "lane", neighbors: ["wp_mid_w", "wp_spawn_w_n", "wp_spawn_w_s", "wp_flank_nw", "wp_flank_sw"] },
  { id: "wp_arch_e_in", x: 16.5, y: 0, z: 0, tag: "lane", neighbors: ["wp_mid_e", "wp_spawn_e_n", "wp_spawn_e_s", "wp_flank_ne", "wp_flank_se"] },
  { id: "wp_arch_n", x: 0, y: 0, z: -10.5, tag: "lane", neighbors: ["wp_beacon", "wp_flank_nw", "wp_flank_ne"] },
  { id: "wp_arch_s", x: 0, y: 0, z: 10.5, tag: "lane", neighbors: ["wp_beacon", "wp_flank_sw", "wp_flank_se"] },
  { id: "wp_flank_nw", x: -10.5, y: 0, z: -9.5, tag: "cover", neighbors: ["wp_beacon", "wp_mid_w", "wp_arch_n", "wp_arch_w_in", "wp_ramp_nw_bot"] },
  { id: "wp_flank_ne", x: 10.5, y: 0, z: -9.5, tag: "cover", neighbors: ["wp_beacon", "wp_mid_e", "wp_arch_n", "wp_arch_e_in", "wp_ramp_ne_bot"] },
  { id: "wp_flank_sw", x: -10.5, y: 0, z: 9.5, tag: "cover", neighbors: ["wp_beacon", "wp_mid_w", "wp_arch_s", "wp_arch_w_in", "wp_ramp_sw_bot"] },
  { id: "wp_flank_se", x: 10.5, y: 0, z: 9.5, tag: "cover", neighbors: ["wp_beacon", "wp_mid_e", "wp_arch_s", "wp_arch_e_in", "wp_ramp_se_bot"] },
  { id: "wp_ramp_nw_bot", x: -17.0, y: 0, z: -18.0, tag: "ramp_bottom", neighbors: ["wp_flank_nw", "wp_spawn_w_n", "wp_ramp_nw_top"] },
  { id: "wp_ramp_nw_top", x: -7.0, y: MEDINA_BALCONY_H, z: -18.0, tag: "ramp_top", neighbors: ["wp_ramp_nw_bot", "wp_balc_n"] },
  { id: "wp_balc_n", x: 0, y: MEDINA_BALCONY_H, z: -18.0, tag: "balcony", neighbors: ["wp_ramp_nw_top", "wp_ramp_ne_top"] },
  { id: "wp_ramp_ne_top", x: 7.0, y: MEDINA_BALCONY_H, z: -18.0, tag: "ramp_top", neighbors: ["wp_balc_n", "wp_ramp_ne_bot"] },
  { id: "wp_ramp_ne_bot", x: 17.0, y: 0, z: -18.0, tag: "ramp_bottom", neighbors: ["wp_flank_ne", "wp_spawn_e_n", "wp_ramp_ne_top"] },
  { id: "wp_ramp_sw_bot", x: -17.0, y: 0, z: 18.0, tag: "ramp_bottom", neighbors: ["wp_flank_sw", "wp_spawn_w_s", "wp_ramp_sw_top"] },
  { id: "wp_ramp_sw_top", x: -7.0, y: MEDINA_BALCONY_H, z: 18.0, tag: "ramp_top", neighbors: ["wp_ramp_sw_bot", "wp_balc_s"] },
  { id: "wp_balc_s", x: 0, y: MEDINA_BALCONY_H, z: 18.0, tag: "balcony", neighbors: ["wp_ramp_sw_top", "wp_ramp_se_top"] },
  { id: "wp_ramp_se_top", x: 7.0, y: MEDINA_BALCONY_H, z: 18.0, tag: "ramp_top", neighbors: ["wp_balc_s", "wp_ramp_se_bot"] },
  { id: "wp_ramp_se_bot", x: 17.0, y: 0, z: 18.0, tag: "ramp_bottom", neighbors: ["wp_flank_se", "wp_spawn_e_s", "wp_ramp_se_top"] },
  { id: "wp_spawn_w_n", x: -25.0, y: 0, z: -8.5, tag: "spawn", neighbors: ["wp_arch_w_in", "wp_ramp_nw_bot", "wp_spawn_w_s"] },
  { id: "wp_spawn_w_s", x: -25.0, y: 0, z: 8.5, tag: "spawn", neighbors: ["wp_arch_w_in", "wp_ramp_sw_bot", "wp_spawn_w_n"] },
  { id: "wp_spawn_e_n", x: 25.0, y: 0, z: -8.5, tag: "spawn", neighbors: ["wp_arch_e_in", "wp_ramp_ne_bot", "wp_spawn_e_s"] },
  { id: "wp_spawn_e_s", x: 25.0, y: 0, z: 8.5, tag: "spawn", neighbors: ["wp_arch_e_in", "wp_ramp_se_bot", "wp_spawn_e_n"] },
];

const MEDINA_ZONES: ArenaZone[] = [
  { id: "medina_courtyard_all", nameAr: "ساحة المدينة العتيقة", nameEn: "Medina Courtyard", icon: "🕌", kind: "plaza", minX: -34, maxX: 34, minY: -1, maxY: 16, minZ: -28, maxZ: 28, priority: 1 },
  { id: "medina_beacon", nameAr: "ساحة المنارة الوسطى", nameEn: "Central Beacon Plaza", icon: "⚡", kind: "plaza", minX: -9, maxX: 9, minY: -1, maxY: 4, minZ: -8, maxZ: 8, priority: 3 },
  { id: "medina_balc_n", nameAr: "شرفة القصبة الشمالية", nameEn: "North Kasbah Balcony", icon: "🎯", kind: "rooftop", minX: -9, maxX: 9, minY: 2.0, maxY: 10, minZ: -22, maxZ: -14, priority: 4 },
  { id: "medina_balc_s", nameAr: "شرفة القصبة الجنوبية", nameEn: "South Kasbah Balcony", icon: "🎯", kind: "rooftop", minX: -9, maxX: 9, minY: 2.0, maxY: 10, minZ: 14, maxZ: 22, priority: 4 },
  { id: "medina_spawn_cyan", nameAr: "قاعدة الفريق السماوي", nameEn: "Cyan Base", icon: "🏰", kind: "spawn", minX: -34, maxX: -23, minY: -1, maxY: 8, minZ: -24, maxZ: 24, priority: 2, team: "cyan" },
  { id: "medina_spawn_coral", nameAr: "قاعدة الفريق المرجاني", nameEn: "Coral Base", icon: "🏰", kind: "spawn", minX: 23, maxX: 34, minY: -1, maxY: 8, minZ: -24, maxZ: 24, priority: 2, team: "coral" },
];

export const MEDINA_COURTYARD_MAP: SplatMapDefinition = {
  id: "medina_courtyard",
  nameAr: "ساحة المدينة الكلاسيكية",
  nameEn: "Classic Medina Courtyard",
  taglineAr: "معركة سريعة ومتوازنة وسط أقواس المدينة وشرفات القصبة!",
  taglineEn: "Fast, tight tactical courtyard with Kasbah balconies & sunset arches.",
  badgeAr: "كلاسيك ⚡",
  badgeEn: "Classic",
  sizeLabel: "68m × 56m",
  featuresAr: ["ساحة سريعة ومباشرة", "شرفتان للقنص", "4 أقواس مغربية"],
  featuresEn: ["Fast-paced arena", "2 elevated balconies", "4 Moroccan arches"],
  halfX: MEDINA_HALF_X,
  halfZ: MEDINA_HALF_Z,
  perimeterWallHeight: MEDINA_WALL_H,
  defaultRoofHeight: MEDINA_BALCONY_H,
  beacon: MEDINA_BEACON,
  boxes: MEDINA_BOXES,
  ramps: MEDINA_RAMPS,
  arches: MEDINA_ARCHES,
  inflatables: MEDINA_INFLATABLES,
  lanterns: MEDINA_LANTERNS,
  bouncePads: [],
  props: [],
  zones: MEDINA_ZONES,
  spawns: MEDINA_SPAWNS,
  pickups: MEDINA_PICKUPS,
  waypoints: MEDINA_WAYPOINTS,
  colliders: buildMapColliders({
    boxes: MEDINA_BOXES,
    inflatables: MEDINA_INFLATABLES,
    arches: MEDINA_ARCHES,
  }),
  theme: {
    skyTopHex: "#1b1442",
    skyHorizonHex: "#ff7e5f",
    fogColorHex: "#311b47",
    fogNear: 36,
    fogFar: 105,
    floorPrimaryHex: "#d8a472",
    floorAccentHex: "#c28654",
    sunColorHex: "#ffb366",
    ambientColorHex: "#8d6aa8",
  },
};

// ===========================================================================
// MAP 2: GRAND SOUK DISTRICT (108m x 84m) — BIG, HILARIOUS MULTI-BUILDING MAP!
// "الحي الكبير: طاجين القناصة" — Enterable Rooms, Rooftops, Sniper Towers,
// Secret Hiding Closets, Flying Carpet Bounce Pads & Moroccan Comedy Props!
// ===========================================================================

const GRAND_HALF_X = 54; // 108m wide!
const GRAND_HALF_Z = 42; // 84m deep!
const GRAND_WALL_H = 8.0;
const GRAND_CEIL_BOT = 3.8;
const GRAND_ROOF_TOP = 4.2;
const GRAND_CROW_BOT = 7.0;
const GRAND_CROW_TOP = 7.4;

const GRAND_BEACON: BeaconConfig = {
  x: 0,
  y: 0,
  z: 0,
  radius: 5.6,
  captureRatePerSec: 26,
  scorePerTick: 2,
  tickIntervalMs: 2500,
};

function buildGrandSoukBoxes(): ArenaBox[] {
  const boxes: ArenaBox[] = [
    // ---- 1. Perimeter Kasbah District Walls (108m x 84m, h = 8.0m) ----
    { id: "gd_wall_north", x: 0, y: 0, z: -(GRAND_HALF_Z + 1), w: GRAND_HALF_X * 2 + 4, h: GRAND_WALL_H, d: 2, surface: "wall", style: "kasbah" },
    { id: "gd_wall_south", x: 0, y: 0, z: GRAND_HALF_Z + 1, w: GRAND_HALF_X * 2 + 4, h: GRAND_WALL_H, d: 2, surface: "wall", style: "kasbah" },
    { id: "gd_wall_west", x: -(GRAND_HALF_X + 1), y: 0, z: 0, w: 2, h: GRAND_WALL_H, d: GRAND_HALF_Z * 2, surface: "wall", style: "kasbah", teamTint: "cyan" },
    { id: "gd_wall_east", x: GRAND_HALF_X + 1, y: 0, z: 0, w: 2, h: GRAND_WALL_H, d: GRAND_HALF_Z * 2, surface: "wall", style: "kasbah", teamTint: "coral" },

    // ---- 2. Central Giant Tagine Pavilion (x: -4.9..4.9, z: -4.9..4.9) ----
    // 4 pillars leaving center z=[-3.8..+3.8] 100% unobstructed for fast fights!
    { id: "gd_tagine_pil_nw", x: -4.3, y: 0, z: -4.3, w: 0.9, h: GRAND_CEIL_BOT, d: 0.9, surface: "wall", style: "pillar", buildingId: "tagine_pavilion" },
    { id: "gd_tagine_pil_ne", x: 4.3, y: 0, z: -4.3, w: 0.9, h: GRAND_CEIL_BOT, d: 0.9, surface: "wall", style: "pillar", buildingId: "tagine_pavilion" },
    { id: "gd_tagine_pil_sw", x: -4.3, y: 0, z: 4.3, w: 0.9, h: GRAND_CEIL_BOT, d: 0.9, surface: "wall", style: "pillar", buildingId: "tagine_pavilion" },
    { id: "gd_tagine_pil_se", x: 4.3, y: 0, z: 4.3, w: 0.9, h: GRAND_CEIL_BOT, d: 0.9, surface: "wall", style: "pillar", buildingId: "tagine_pavilion" },
    // Walkable Pavilion Roof Deck (y = 3.8..4.2, giant steaming Tagine sits in center!)
    { id: "gd_tagine_roof", x: 0, y: GRAND_CEIL_BOT, z: 0, w: 9.8, h: 0.4, d: 9.8, surface: "roof", style: "zellige_tile", walkableTop: true, buildingId: "tagine_pavilion" },

    // 4 low spice-fountain cover walls framing Tagine Plaza
    { id: "gd_plaza_cov_nw", x: -8.8, y: 0, z: -5.4, w: 3.6, h: 1.08, d: 0.9, surface: "cover", style: "fountain", walkableTop: true },
    { id: "gd_plaza_cov_ne", x: 8.8, y: 0, z: -5.4, w: 3.6, h: 1.08, d: 0.9, surface: "cover", style: "fountain", walkableTop: true },
    { id: "gd_plaza_cov_sw", x: -8.8, y: 0, z: 5.4, w: 3.6, h: 1.08, d: 0.9, surface: "cover", style: "fountain", walkableTop: true },
    { id: "gd_plaza_cov_se", x: 8.8, y: 0, z: 5.4, w: 3.6, h: 1.08, d: 0.9, surface: "cover", style: "fountain", walkableTop: true },

    // ---- 3. Team Spawn Anti-Camp Walls (x = ±43.5, generous 3-lane exits) ----
    { id: "gd_spawn_wall_w", x: -43.5, y: 0, z: 0, w: 1.2, h: 2.8, d: 7.2, surface: "wall", style: "sandstone", teamTint: "cyan" },
    { id: "gd_spawn_wall_e", x: 43.5, y: 0, z: 0, w: 1.2, h: 2.8, d: 7.2, surface: "wall", style: "sandstone", teamTint: "coral" },

    // ---- Mid-lane tactical crates (waist-high crouch cover, jumpable!) ----
    { id: "gd_crate_mid_nw", x: -23.0, y: 0, z: -6.8, w: 2.2, h: 1.12, d: 2.2, surface: "cover", style: "crate", walkableTop: true },
    { id: "gd_crate_mid_ne", x: 23.0, y: 0, z: -6.8, w: 2.2, h: 1.12, d: 2.2, surface: "cover", style: "crate", walkableTop: true },
    { id: "gd_crate_mid_sw", x: -23.0, y: 0, z: 6.8, w: 2.2, h: 1.12, d: 2.2, surface: "cover", style: "crate", walkableTop: true },
    { id: "gd_crate_mid_se", x: 23.0, y: 0, z: 6.8, w: 2.2, h: 1.12, d: 2.2, surface: "cover", style: "crate", walkableTop: true },
    { id: "gd_crate_outer_nw", x: -34.0, y: 0, z: -12.0, w: 2.4, h: 1.12, d: 2.0, surface: "cover", style: "metal_crate", walkableTop: true, teamTint: "cyan" },
    { id: "gd_crate_outer_ne", x: 34.0, y: 0, z: -12.0, w: 2.4, h: 1.12, d: 2.0, surface: "cover", style: "metal_crate", walkableTop: true, teamTint: "coral" },
    { id: "gd_crate_outer_sw", x: -34.0, y: 0, z: 12.0, w: 2.4, h: 1.12, d: 2.0, surface: "cover", style: "metal_crate", walkableTop: true, teamTint: "cyan" },
    { id: "gd_crate_outer_se", x: 34.0, y: 0, z: 12.0, w: 2.4, h: 1.12, d: 2.0, surface: "cover", style: "metal_crate", walkableTop: true, teamTint: "coral" },
  ];

  // =========================================================================
  // BUILDING A: SECRET STEAM HAMMAM (North Center: x ∈ [-13, 13], z ∈ [-34, -20])
  // 3 interconnected tiled steam rooms + Secret Bucket Hiding Closet + Sniper Roof!
  // =========================================================================
  boxes.push(
    // South wall (main door + 2 sniper windows overlooking Tagine Plaza)
    ...buildWallAlongX({
      idPrefix: "gd_hammam_s",
      startX: -13.35,
      endX: 13.35,
      z: -20.0,
      thickness: 0.7,
      baseY: 0,
      height: GRAND_CEIL_BOT,
      style: "hammam_marble",
      buildingId: "hammam",
      openings: [
        { center: -7.5, width: 3.2, sillHeight: 1.08, topHeight: 2.65 },
        { center: 0, width: 3.4, sillHeight: 0, topHeight: 3.0 },
        { center: 7.5, width: 3.2, sillHeight: 1.08, topHeight: 2.65 },
      ],
    }),
    // North wall (2 rear doors + center doorway to Secret Bucket Closet)
    ...buildWallAlongX({
      idPrefix: "gd_hammam_n",
      startX: -13.35,
      endX: 13.35,
      z: -34.0,
      thickness: 0.7,
      baseY: 0,
      height: GRAND_CEIL_BOT,
      style: "hammam_marble",
      buildingId: "hammam",
      openings: [
        { center: -8.5, width: 2.8, sillHeight: 0, topHeight: 3.0 },
        { center: 0, width: 2.4, sillHeight: 0, topHeight: 2.85 },
        { center: 8.5, width: 2.8, sillHeight: 0, topHeight: 3.0 },
      ],
    }),
    // West & East walls (wide side doorways facing Watchtowers)
    ...buildWallAlongZ({
      idPrefix: "gd_hammam_w",
      x: -13.0,
      startZ: -33.65,
      endZ: -20.35,
      thickness: 0.7,
      baseY: 0,
      height: GRAND_CEIL_BOT,
      style: "hammam_marble",
      buildingId: "hammam",
      openings: [{ center: -27.0, width: 3.0, sillHeight: 0, topHeight: 3.0 }],
    }),
    ...buildWallAlongZ({
      idPrefix: "gd_hammam_e",
      x: 13.0,
      startZ: -33.65,
      endZ: -20.35,
      thickness: 0.7,
      baseY: 0,
      height: GRAND_CEIL_BOT,
      style: "hammam_marble",
      buildingId: "hammam",
      openings: [{ center: -27.0, width: 3.0, sillHeight: 0, topHeight: 3.0 }],
    }),
    // Interior Zellige Room Dividers (3 distinct rooms inside the Hammam!)
    ...buildWallAlongZ({
      idPrefix: "gd_hammam_div_w",
      x: -4.6,
      startZ: -33.65,
      endZ: -20.35,
      thickness: 0.55,
      baseY: 0,
      height: GRAND_CEIL_BOT,
      style: "zellige_tile",
      buildingId: "hammam",
      isInterior: true,
      openings: [{ center: -27.0, width: 3.0, sillHeight: 0, topHeight: 3.0 }],
    }),
    ...buildWallAlongZ({
      idPrefix: "gd_hammam_div_e",
      x: 4.6,
      startZ: -33.65,
      endZ: -20.35,
      thickness: 0.55,
      baseY: 0,
      height: GRAND_CEIL_BOT,
      style: "zellige_tile",
      buildingId: "hammam",
      isInterior: true,
      openings: [{ center: -27.0, width: 3.0, sillHeight: 0, topHeight: 3.0 }],
    }),
    // Hammam Interior Steam Basin & Marble Benches
    { id: "gd_hammam_basin_box", x: 0, y: 0, z: -27.0, w: 3.0, h: 0.88, d: 3.0, surface: "cover", style: "hammam_marble", walkableTop: true, buildingId: "hammam", isInterior: true },
    { id: "gd_hammam_bench_nw", x: -8.8, y: 0, z: -29.8, w: 2.6, h: 0.9, d: 1.0, surface: "cover", style: "hammam_marble", walkableTop: true, buildingId: "hammam", isInterior: true },
    { id: "gd_hammam_bench_sw", x: -8.8, y: 0, z: -24.2, w: 2.6, h: 0.9, d: 1.0, surface: "cover", style: "hammam_marble", walkableTop: true, buildingId: "hammam", isInterior: true },
    { id: "gd_hammam_bench_ne", x: 8.8, y: 0, z: -29.8, w: 2.6, h: 0.9, d: 1.0, surface: "cover", style: "hammam_marble", walkableTop: true, buildingId: "hammam", isInterior: true },
    { id: "gd_hammam_bench_se", x: 8.8, y: 0, z: -24.2, w: 2.6, h: 0.9, d: 1.0, surface: "cover", style: "hammam_marble", walkableTop: true, buildingId: "hammam", isInterior: true },
    // Hammam Walkable Rooftop Slab (y = 3.8..4.2)
    { id: "gd_hammam_roof", x: 0, y: GRAND_CEIL_BOT, z: -27.0, w: 26.7, h: 0.4, d: 14.7, surface: "roof", style: "hammam_marble", walkableTop: true, buildingId: "hammam" },
    // Hammam South Sniper Parapets (waist-high with 3 sniper peek gaps!)
    { id: "gd_hammam_par_1", x: -10.5, y: GRAND_ROOF_TOP, z: -20.0, w: 5.0, h: 1.08, d: 0.55, surface: "cover", style: "sniper_parapet", buildingId: "hammam" },
    { id: "gd_hammam_par_2", x: -3.2, y: GRAND_ROOF_TOP, z: -20.0, w: 4.2, h: 1.08, d: 0.55, surface: "cover", style: "sniper_parapet", buildingId: "hammam" },
    { id: "gd_hammam_par_3", x: 3.2, y: GRAND_ROOF_TOP, z: -20.0, w: 4.2, h: 1.08, d: 0.55, surface: "cover", style: "sniper_parapet", buildingId: "hammam" },
    { id: "gd_hammam_par_4", x: 10.5, y: GRAND_ROOF_TOP, z: -20.0, w: 5.0, h: 1.08, d: 0.55, surface: "cover", style: "sniper_parapet", buildingId: "hammam" },

    // Secret Bucket Hiding Closet attached to North of Hammam (x ∈ [-4.2, 4.2], z ∈ [-38.2, -34.0])
    // Features 2 sneaky crouch-only side hatches (topHeight = 1.50m) for ambush plays!
    { id: "gd_closet_n", x: 0, y: 0, z: -38.2, w: 8.8, h: 3.2, d: 0.6, surface: "wall", style: "zellige_tile", buildingId: "hammam_closet" },
    ...buildWallAlongZ({
      idPrefix: "gd_closet_w",
      x: -4.1,
      startZ: -37.9,
      endZ: -34.35,
      thickness: 0.6,
      baseY: 0,
      height: 3.2,
      style: "zellige_tile",
      buildingId: "hammam_closet",
      openings: [{ center: -36.1, width: 1.8, sillHeight: 0, topHeight: 1.5 }],
    }),
    ...buildWallAlongZ({
      idPrefix: "gd_closet_e",
      x: 4.1,
      startZ: -37.9,
      endZ: -34.35,
      thickness: 0.6,
      baseY: 0,
      height: 3.2,
      style: "zellige_tile",
      buildingId: "hammam_closet",
      openings: [{ center: -36.1, width: 1.8, sillHeight: 0, topHeight: 1.5 }],
    }),
    { id: "gd_closet_roof", x: 0, y: 3.2, z: -36.1, w: 8.8, h: 0.35, d: 4.8, surface: "roof", style: "wood_roof", walkableTop: true, buildingId: "hammam_closet" }
  );

  // =========================================================================
  // BUILDINGS B1 & B2: SYMMETRICAL TWO-STORY SNIPER WATCHTOWERS
  // NW Cyan Tower (x ∈ [-34, -24], z ∈ [-32, -22]) & NE Coral Tower (x ∈ [24, 34])
  // Ground Bunker + 2nd Floor Sniper Deck (y=4.2) + Crow's Nest (y=7.4) + Skybridge!
  // =========================================================================
  for (const side of [-1, 1] as const) {
    const tag = side < 0 ? "nw" : "ne";
    const team: SplatTeam = side < 0 ? "cyan" : "coral";
    const cx = side * 29.0;
    const xMin = cx - 5.0;
    const xMax = cx + 5.0;
    const inwardX = side < 0 ? xMax : xMin;
    const outwardX = side < 0 ? xMin : xMax;
    const bId = `tower_${tag}`;

    boxes.push(
      // Ground floor walls (y = 0..3.8)
      ...buildWallAlongX({
        idPrefix: `gd_twr_${tag}_s`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: -22.0,
        thickness: 0.7,
        baseY: 0,
        height: GRAND_CEIL_BOT,
        style: "stucco_terracotta",
        buildingId: bId,
        teamTint: team,
        openings: [{ center: cx, width: 3.0, sillHeight: 0, topHeight: 3.0 }],
      }),
      ...buildWallAlongX({
        idPrefix: `gd_twr_${tag}_n`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: -32.0,
        thickness: 0.7,
        baseY: 0,
        height: GRAND_CEIL_BOT,
        style: "stucco_terracotta",
        buildingId: bId,
        teamTint: team,
        openings: [{ center: cx, width: 3.2, sillHeight: 1.08, topHeight: 2.65 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `gd_twr_${tag}_in`,
        x: inwardX,
        startZ: -31.65,
        endZ: -22.35,
        thickness: 0.7,
        baseY: 0,
        height: GRAND_CEIL_BOT,
        style: "stucco_terracotta",
        buildingId: bId,
        teamTint: team,
        openings: [{ center: -27.0, width: 3.0, sillHeight: 0, topHeight: 3.0 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `gd_twr_${tag}_out`,
        x: outwardX,
        startZ: -31.65,
        endZ: -22.35,
        thickness: 0.7,
        baseY: 0,
        height: GRAND_CEIL_BOT,
        style: "stucco_terracotta",
        buildingId: bId,
        teamTint: team,
        openings: [{ center: -27.0, width: 2.8, sillHeight: 0, topHeight: 3.0 }],
      }),
      // Ground floor interior hiding crate
      { id: `gd_twr_${tag}_crate`, x: cx - side * 2.2, y: 0, z: -29.6, w: 1.8, h: 1.15, d: 1.8, surface: "cover", style: "crate", walkableTop: true, buildingId: bId, isInterior: true },

      // 2nd Floor Walkable Deck (y = 3.8..4.2)
      { id: `gd_twr_${tag}_deck2`, x: cx, y: GRAND_CEIL_BOT, z: -27.0, w: 10.7, h: 0.4, d: 10.7, surface: "roof", style: "balcony", walkableTop: true, buildingId: bId, teamTint: team },
      // Ramp Top Bridge Landing (connects exterior ramp at x = ±37.8 seamlessly to 2nd floor, leaving a 1.85m corridor outside ground doorway!)
      { id: `gd_twr_${tag}_ramp_bridge`, x: side * 36.7, y: GRAND_CEIL_BOT, z: -30.5, w: 5.6, h: 0.4, d: 3.4, surface: "platform", style: "sandstone", walkableTop: true, buildingId: bId },
      // Backstop parapet at north edge of ramp bridge so sprinting players glide right onto the tower deck!
      { id: `gd_twr_${tag}_ramp_backstop`, x: side * 36.7, y: GRAND_ROOF_TOP, z: -32.0, w: 5.6, h: 1.08, d: 0.45, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team },

      // 2nd Floor Sniper Parapets (South face overlooking Plaza with central sniper slot)
      { id: `gd_twr_${tag}_par_s1`, x: cx - 3.2, y: GRAND_ROOF_TOP, z: -22.0, w: 3.4, h: 1.08, d: 0.55, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team },
      { id: `gd_twr_${tag}_par_s2`, x: cx + 3.2, y: GRAND_ROOF_TOP, z: -22.0, w: 3.4, h: 1.08, d: 0.55, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team },
      // 2nd Floor North rear parapet
      { id: `gd_twr_${tag}_par_n`, x: cx, y: GRAND_ROOF_TOP, z: -32.0, w: 10.0, h: 1.08, d: 0.55, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team },

      // Top Sniper Crow's Nest (y = 7.0..7.4, positioned at z ∈ [-31.8, -27.2], open sky above bounce pad at z = -24.6!)
      { id: `gd_twr_${tag}_crow_p1`, x: cx - 2.3, y: GRAND_ROOF_TOP, z: -31.4, w: 0.65, h: GRAND_CROW_BOT - GRAND_ROOF_TOP, d: 0.65, surface: "wall", style: "pillar", buildingId: bId },
      { id: `gd_twr_${tag}_crow_p2`, x: cx + 2.3, y: GRAND_ROOF_TOP, z: -31.4, w: 0.65, h: GRAND_CROW_BOT - GRAND_ROOF_TOP, d: 0.65, surface: "wall", style: "pillar", buildingId: bId },
      { id: `gd_twr_${tag}_crow_p3`, x: cx - 2.3, y: GRAND_ROOF_TOP, z: -27.6, w: 0.65, h: GRAND_CROW_BOT - GRAND_ROOF_TOP, d: 0.65, surface: "wall", style: "pillar", buildingId: bId },
      { id: `gd_twr_${tag}_crow_p4`, x: cx + 2.3, y: GRAND_ROOF_TOP, z: -27.6, w: 0.65, h: GRAND_CROW_BOT - GRAND_ROOF_TOP, d: 0.65, surface: "wall", style: "pillar", buildingId: bId },
      { id: `gd_twr_${tag}_crow_deck`, x: cx, y: GRAND_CROW_BOT, z: -29.5, w: 5.6, h: 0.4, d: 4.6, surface: "roof", style: "wood_roof", walkableTop: true, buildingId: bId, teamTint: team },
      // Crow's Nest Sniper Battlements (waist-high with clear shot onto Tagine Plaza & Hammam!)
      { id: `gd_twr_${tag}_crow_par_s1`, x: cx - 1.9, y: GRAND_CROW_TOP, z: -27.4, w: 1.6, h: 1.02, d: 0.45, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team },
      { id: `gd_twr_${tag}_crow_par_s2`, x: cx + 1.9, y: GRAND_CROW_TOP, z: -27.4, w: 1.6, h: 1.02, d: 0.45, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team },
      { id: `gd_twr_${tag}_crow_par_n`, x: cx, y: GRAND_CROW_TOP, z: -31.6, w: 5.4, h: 1.02, d: 0.45, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team },

      // Elevated Rooftop Skybridge connecting Watchtower 2nd Floor <-> Hammam Rooftop! (y = 3.8..4.2)
      { id: `gd_skybridge_${tag}`, x: side * 18.5, y: GRAND_CEIL_BOT, z: -27.0, w: 11.4, h: 0.4, d: 3.4, surface: "platform", style: "wood_roof", walkableTop: true, buildingId: `skybridge_${tag}` },
      { id: `gd_skybridge_${tag}_rail_s`, x: side * 18.5, y: GRAND_ROOF_TOP, z: -25.55, w: 8.6, h: 0.95, d: 0.4, surface: "cover", style: "sniper_parapet", buildingId: `skybridge_${tag}` }
    );
  }

  // =========================================================================
  // BUILDING C: BA ALI'S HANOUT & MINT-TEA CAFE (South Center: x ∈ [-14, 14], z ∈ [20, 34])
  // Front Cafe Lounge + Shop Counter + Secret Mint-Tea Closet (with crouch hatch!) + Sniper Terrace Roof!
  // =========================================================================
  boxes.push(
    // North Storefront Wall (facing Tagine Plaza: main door + 2 huge cafe windows)
    ...buildWallAlongX({
      idPrefix: "gd_hanout_n",
      startX: -14.35,
      endX: 14.35,
      z: 20.0,
      thickness: 0.7,
      baseY: 0,
      height: GRAND_CEIL_BOT,
      style: "stucco_cream",
      buildingId: "hanout",
      openings: [
        { center: -8.0, width: 3.6, sillHeight: 1.08, topHeight: 2.65 },
        { center: 0, width: 3.6, sillHeight: 0, topHeight: 3.0 },
        { center: 8.0, width: 3.6, sillHeight: 1.08, topHeight: 2.65 },
      ],
    }),
    // South Rear Wall (2 rear flank doors + center window)
    ...buildWallAlongX({
      idPrefix: "gd_hanout_s",
      startX: -14.35,
      endX: 14.35,
      z: 34.0,
      thickness: 0.7,
      baseY: 0,
      height: GRAND_CEIL_BOT,
      style: "stucco_cream",
      buildingId: "hanout",
      openings: [
        { center: -9.0, width: 2.8, sillHeight: 0, topHeight: 3.0 },
        { center: 0, width: 2.8, sillHeight: 1.08, topHeight: 2.65 },
        { center: 9.0, width: 2.8, sillHeight: 0, topHeight: 3.0 },
      ],
    }),
    // West & East Side Walls (wide side doorways at z = 24.5, clear of ramps at z = 29.5!)
    ...buildWallAlongZ({
      idPrefix: "gd_hanout_w",
      x: -14.0,
      startZ: 20.35,
      endZ: 33.65,
      thickness: 0.7,
      baseY: 0,
      height: GRAND_CEIL_BOT,
      style: "stucco_cream",
      buildingId: "hanout",
      openings: [{ center: 24.5, width: 3.0, sillHeight: 0, topHeight: 3.0 }],
    }),
    ...buildWallAlongZ({
      idPrefix: "gd_hanout_e",
      x: 14.0,
      startZ: 20.35,
      endZ: 33.65,
      thickness: 0.7,
      baseY: 0,
      height: GRAND_CEIL_BOT,
      style: "stucco_cream",
      buildingId: "hanout",
      openings: [{ center: 24.5, width: 3.0, sillHeight: 0, topHeight: 3.0 }],
    }),
    // Interior Dividing Wall creating Secret Mint-Tea Closet (z = 28.2)
    // Includes 2 regular doorways + 1 hilarious SECRET CROUCH HATCH behind Ba Ali's counter!
    ...buildWallAlongX({
      idPrefix: "gd_hanout_div",
      startX: -13.65,
      endX: 13.65,
      z: 28.2,
      thickness: 0.55,
      baseY: 0,
      height: GRAND_CEIL_BOT,
      style: "stucco_terracotta",
      buildingId: "hanout",
      isInterior: true,
      openings: [
        { center: -9.0, width: 2.6, sillHeight: 0, topHeight: 3.0 },
        { center: 0, width: 2.2, sillHeight: 0, topHeight: 1.5 }, // Secret crouch-crawl hatch!
        { center: 9.0, width: 2.6, sillHeight: 0, topHeight: 3.0 },
      ],
    }),
    // Ba Ali's Shop Counter (waist-high ambush cover!)
    { id: "gd_hanout_counter", x: 0, y: 0, z: 24.8, w: 6.8, h: 1.08, d: 1.0, surface: "cover", style: "shop_counter", walkableTop: true, buildingId: "hanout", isInterior: true },
    // Back closet crates for sneaky peeking
    { id: "gd_hanout_closet_cov_w", x: -4.2, y: 0, z: 31.2, w: 2.0, h: 1.12, d: 1.6, surface: "cover", style: "crate", walkableTop: true, buildingId: "hanout", isInterior: true },
    { id: "gd_hanout_closet_cov_e", x: 4.2, y: 0, z: 31.2, w: 2.0, h: 1.12, d: 1.6, surface: "cover", style: "crate", walkableTop: true, buildingId: "hanout", isInterior: true },

    // Walkable Mint-Tea Sniper Terrace Roof (y = 3.8..4.2)
    { id: "gd_hanout_roof", x: 0, y: GRAND_CEIL_BOT, z: 27.0, w: 28.7, h: 0.4, d: 14.7, surface: "roof", style: "stucco_cream", walkableTop: true, buildingId: "hanout" },
    // Rooftop North Sniper Parapets overlooking Tagine Plaza
    { id: "gd_hanout_par_1", x: -11.0, y: GRAND_ROOF_TOP, z: 20.0, w: 5.2, h: 1.08, d: 0.55, surface: "cover", style: "sniper_parapet", buildingId: "hanout" },
    { id: "gd_hanout_par_2", x: -3.4, y: GRAND_ROOF_TOP, z: 20.0, w: 4.4, h: 1.08, d: 0.55, surface: "cover", style: "sniper_parapet", buildingId: "hanout" },
    { id: "gd_hanout_par_3", x: 3.4, y: GRAND_ROOF_TOP, z: 20.0, w: 4.4, h: 1.08, d: 0.55, surface: "cover", style: "sniper_parapet", buildingId: "hanout" },
    { id: "gd_hanout_par_4", x: 11.0, y: GRAND_ROOF_TOP, z: 20.0, w: 5.2, h: 1.08, d: 0.55, surface: "cover", style: "sniper_parapet", buildingId: "hanout" }
  );

  // =========================================================================
  // BUILDINGS D1 & D2: SYMMETRICAL CARPET BAZAAR & SECRET ALLEY SHOPS
  // SW (x ∈ [-36, -26], z ∈ [21, 31]) & SE (x ∈ [26, 36], z ∈ [21, 31])
  // Enterable stealth flank tunnels + Walkable Rug-Shop Roofs!
  // =========================================================================
  for (const side of [-1, 1] as const) {
    const tag = side < 0 ? "sw" : "se";
    const team: SplatTeam = side < 0 ? "cyan" : "coral";
    const cx = side * 31.0;
    const xMin = cx - 5.0;
    const xMax = cx + 5.0;
    const bId = `carpet_${tag}`;

    boxes.push(
      ...buildWallAlongX({
        idPrefix: `gd_carp_${tag}_n`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: 21.0,
        thickness: 0.7,
        baseY: 0,
        height: GRAND_CEIL_BOT,
        style: "carpet_awning",
        buildingId: bId,
        teamTint: team,
        openings: [{ center: cx, width: 3.0, sillHeight: 0, topHeight: 3.0 }],
      }),
      ...buildWallAlongX({
        idPrefix: `gd_carp_${tag}_s`,
        startX: xMin - 0.35,
        endX: xMax + 0.35,
        z: 31.0,
        thickness: 0.7,
        baseY: 0,
        height: GRAND_CEIL_BOT,
        style: "carpet_awning",
        buildingId: bId,
        teamTint: team,
        openings: [{ center: cx, width: 3.0, sillHeight: 1.08, topHeight: 2.65 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `gd_carp_${tag}_w`,
        x: xMin,
        startZ: 21.35,
        endZ: 30.65,
        thickness: 0.7,
        baseY: 0,
        height: GRAND_CEIL_BOT,
        style: "carpet_awning",
        buildingId: bId,
        teamTint: team,
        openings: [{ center: 26.0, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
      }),
      ...buildWallAlongZ({
        idPrefix: `gd_carp_${tag}_e`,
        x: xMax,
        startZ: 21.35,
        endZ: 30.65,
        thickness: 0.7,
        baseY: 0,
        height: GRAND_CEIL_BOT,
        style: "carpet_awning",
        buildingId: bId,
        teamTint: team,
        openings: [{ center: 26.0, width: 3.2, sillHeight: 0, topHeight: 3.0 }],
      }),
      // Interior hiding counter inside Carpet Bazaar
      { id: `gd_carp_${tag}_cov`, x: cx, y: 0, z: 28.4, w: 3.2, h: 1.08, d: 1.1, surface: "cover", style: "crate", walkableTop: true, buildingId: bId, isInterior: true },
      // Walkable Carpet Shop Roof (y = 3.8..4.2)
      { id: `gd_carp_${tag}_roof`, x: cx, y: GRAND_CEIL_BOT, z: 26.0, w: 10.7, h: 0.4, d: 10.7, surface: "roof", style: "wood_roof", walkableTop: true, buildingId: bId, teamTint: team },
      // North roof sniper parapet overlooking Petit-Taxi lane
      { id: `gd_carp_${tag}_par_n1`, x: cx - 3.2, y: GRAND_ROOF_TOP, z: 21.0, w: 3.4, h: 1.05, d: 0.55, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team },
      { id: `gd_carp_${tag}_par_n2`, x: cx + 3.2, y: GRAND_ROOF_TOP, z: 21.0, w: 3.4, h: 1.05, d: 0.55, surface: "cover", style: "sniper_parapet", buildingId: bId, teamTint: team }
    );
  }

  return boxes;
}

const GRAND_RAMPS: ArenaRamp[] = [
  // Smooth ramps up to Watchtower 2nd floors (connecting seamlessly to ramp_bridge at z = -30.5, y = 4.2)
  { id: "gd_ramp_twr_nw", x: -37.8, z: -24.5, w: 3.2, d: 8.8, yLow: 0, yHigh: GRAND_ROOF_TOP, dir: "-z", style: "sandstone" },
  { id: "gd_ramp_twr_ne", x: 37.8, z: -24.5, w: 3.2, d: 8.8, yLow: 0, yHigh: GRAND_ROOF_TOP, dir: "-z", style: "sandstone" },
  // Smooth ramps up to Ba Ali's Hanout Rooftop Terrace (arriving cleanly at x = ±14.3, z = 29.5, y = 4.2)
  { id: "gd_ramp_hanout_w", x: -18.5, z: 29.5, w: 8.4, d: 3.4, yLow: 0, yHigh: GRAND_ROOF_TOP, dir: "+x", style: "carpet_stairs" },
  { id: "gd_ramp_hanout_e", x: 18.5, z: 29.5, w: 8.4, d: 3.4, yLow: 0, yHigh: GRAND_ROOF_TOP, dir: "-x", style: "carpet_stairs" },
];

const GRAND_ARCHES: ArenaArch[] = [
  { id: "gd_arch_west", x: -38.5, y: 0, z: 0, span: 9.0, height: 6.0, thickness: 1.5, pillarWidth: 1.4, openingHeight: 4.4, orientation: "ew", accent: "cyan" },
  { id: "gd_arch_east", x: 38.5, y: 0, z: 0, span: 9.0, height: 6.0, thickness: 1.5, pillarWidth: 1.4, openingHeight: 4.4, orientation: "ew", accent: "coral" },
  { id: "gd_arch_north", x: 0, y: 0, z: -14.0, span: 8.4, height: 5.6, thickness: 1.3, pillarWidth: 1.2, openingHeight: 4.2, orientation: "ns", accent: "gold" },
  { id: "gd_arch_south", x: 0, y: 0, z: 14.0, span: 8.4, height: 5.6, thickness: 1.3, pillarWidth: 1.2, openingHeight: 4.2, orientation: "ns", accent: "gold" },
];

const GRAND_INFLATABLES: ArenaInflatable[] = [
  { id: "gd_inf_mid_nw", x: -15.5, y: 0, z: -5.2, w: 1.8, h: 1.12, d: 3.2, shape: "bunker", teamTint: "cyan" },
  { id: "gd_inf_mid_ne", x: 15.5, y: 0, z: -5.2, w: 1.8, h: 1.12, d: 3.2, shape: "bunker", teamTint: "coral" },
  { id: "gd_inf_mid_sw", x: -15.5, y: 0, z: 5.2, w: 1.8, h: 1.12, d: 3.2, shape: "bunker", teamTint: "cyan" },
  { id: "gd_inf_mid_se", x: 15.5, y: 0, z: 5.2, w: 1.8, h: 1.12, d: 3.2, shape: "bunker", teamTint: "coral" },
  { id: "gd_inf_blvd_nw", x: -32.0, y: 0, z: -5.6, w: 2.2, h: 1.12, d: 2.2, shape: "cylinder", teamTint: "cyan" },
  { id: "gd_inf_blvd_ne", x: 32.0, y: 0, z: -5.6, w: 2.2, h: 1.12, d: 2.2, shape: "cylinder", teamTint: "coral" },
  { id: "gd_inf_blvd_sw", x: -32.0, y: 0, z: 5.6, w: 2.2, h: 1.12, d: 2.2, shape: "cylinder", teamTint: "cyan" },
  { id: "gd_inf_blvd_se", x: 32.0, y: 0, z: 5.6, w: 2.2, h: 1.12, d: 2.2, shape: "cylinder", teamTint: "coral" },
];

const GRAND_BOUNCE_PADS: ArenaBouncePad[] = [
  // 2 Flying Carpet Bounce Pads launching right onto the Giant Tagine Pavilion Roof (y = 4.2)!
  {
    id: "gd_pad_tagine_n",
    x: 0,
    y: 0,
    z: -6.8,
    radius: 1.45,
    launchVy: 16.6,
    launchVz: 4.6,
    cooldownMs: 450,
    style: "flying_carpet",
    labelAr: "زربية الطاجين 🧞",
    labelEn: "Tagine Carpet",
    colorHex: "#fbbf24",
  },
  {
    id: "gd_pad_tagine_s",
    x: 0,
    y: 0,
    z: 6.8,
    radius: 1.45,
    launchVy: 16.6,
    launchVz: -4.6,
    cooldownMs: 450,
    style: "flying_carpet",
    labelAr: "زربية الطاجين 🧞",
    labelEn: "Tagine Carpet",
    colorHex: "#fbbf24",
  },
  // 2 Steam Geyser Bounce Pads launching onto Hammam Satellite Rooftop from West/East flanks!
  {
    id: "gd_pad_hammam_w",
    x: -15.4,
    y: 0,
    z: -22.2,
    radius: 1.45,
    launchVy: 16.8,
    launchVx: 5.2,
    launchVz: -2.0,
    cooldownMs: 450,
    style: "steam_geyser",
    labelAr: "بخار الحمام التيربو 💨",
    labelEn: "Steam Geyser",
    colorHex: "#00f2fe",
    teamTint: "cyan",
  },
  {
    id: "gd_pad_hammam_e",
    x: 15.4,
    y: 0,
    z: -22.2,
    radius: 1.45,
    launchVy: 16.8,
    launchVx: -5.2,
    launchVz: -2.0,
    cooldownMs: 450,
    style: "steam_geyser",
    labelAr: "بخار الحمام التيربو 💨",
    labelEn: "Steam Geyser",
    colorHex: "#ff4b6e",
    teamTint: "coral",
  },
  // 2 Neon Spring Pads ON TOP of Watchtower 2nd Floors -> Launch straight into 7.4m Crow's Nest!
  {
    id: "gd_pad_crow_nw",
    x: -29.0,
    y: GRAND_ROOF_TOP,
    z: -24.6,
    radius: 1.25,
    launchVy: 15.2,
    launchVz: -5.6,
    cooldownMs: 500,
    style: "neon_spring",
    labelAr: "مصعد عش القناص 🦅",
    labelEn: "Crow's Nest Boost",
    colorHex: "#00f2fe",
    teamTint: "cyan",
  },
  {
    id: "gd_pad_crow_ne",
    x: 29.0,
    y: GRAND_ROOF_TOP,
    z: -24.6,
    radius: 1.25,
    launchVy: 15.2,
    launchVz: -5.6,
    cooldownMs: 500,
    style: "neon_spring",
    labelAr: "مصعد عش القناص 🦅",
    labelEn: "Crow's Nest Boost",
    colorHex: "#ff4b6e",
    teamTint: "coral",
  },
  // 2 Flying Carpet Pads launching onto Carpet Bazaar Roofs!
  {
    id: "gd_pad_carpet_sw",
    x: -31.0,
    y: 0,
    z: 18.4,
    radius: 1.4,
    launchVy: 16.8,
    launchVz: 5.4,
    cooldownMs: 450,
    style: "flying_carpet",
    labelAr: "زربية طائرة -50% 🧵",
    labelEn: "Flying Carpet",
    colorHex: "#38bdf8",
    teamTint: "cyan",
  },
  {
    id: "gd_pad_carpet_se",
    x: 31.0,
    y: 0,
    z: 18.4,
    radius: 1.4,
    launchVy: 16.8,
    launchVz: 5.4,
    cooldownMs: 450,
    style: "flying_carpet",
    labelAr: "زربية طائرة -50% 🧵",
    labelEn: "Flying Carpet",
    colorHex: "#fb7185",
    teamTint: "coral",
  },
];

const GRAND_PROPS: ArenaProp[] = [
  // Centerpiece Monumental Steaming Neon Tagine on top of the Tagine Pavilion!
  {
    id: "prop_giant_tagine",
    kind: "giant_tagine",
    x: 0,
    y: GRAND_ROOF_TOP,
    z: 0,
    scale: 1.35,
    colorHex: "#f59e0b",
    hasCollider: true,
    colliderW: 2.6,
    colliderH: 2.4,
    colliderD: 2.6,
  },
  // 2 Retro Moroccan Petit-Taxis (jumpable & crouchable vehicle cover!)
  {
    id: "prop_taxi_cyan",
    kind: "petit_taxi",
    x: -22.5,
    y: 0,
    z: 13.0,
    rotY: 0.25,
    colorHex: "#0ea5e9",
    teamTint: "cyan",
    textAr: "طاكسي الصباغة 🚕",
    textEn: "Splat Taxi",
    hasCollider: true,
    colliderW: 3.8,
    colliderH: 1.45,
    colliderD: 1.85,
    walkableTop: true,
  },
  {
    id: "prop_taxi_coral",
    kind: "petit_taxi",
    x: 22.5,
    y: 0,
    z: 13.0,
    rotY: Math.PI - 0.25,
    colorHex: "#f43f5e",
    teamTint: "coral",
    textAr: "طاكسي الصباغة 🚕",
    textEn: "Splat Taxi",
    hasCollider: true,
    colliderW: 3.8,
    colliderH: 1.45,
    colliderD: 1.85,
    walkableTop: true,
  },
  // Hilarious Cardboard Sniper Decoys to troll enemy snipers!
  { id: "prop_decoy_nw", kind: "cardboard_decoy", x: -26.5, y: GRAND_ROOF_TOP, z: -22.8, rotY: 0, teamTint: "cyan", textAr: "سنايبر مزور! 😂", textEn: "Fake Sniper!" },
  { id: "prop_decoy_ne", kind: "cardboard_decoy", x: 26.5, y: GRAND_ROOF_TOP, z: -22.8, rotY: 0, teamTint: "coral", textAr: "سنايبر مزور! 😂", textEn: "Fake Sniper!" },
  { id: "prop_decoy_hammam", kind: "cardboard_decoy", x: 0, y: GRAND_ROOF_TOP, z: -21.2, rotY: 0, textAr: "ماشي أنا! 🙈", textEn: "Not Me!" },
  { id: "prop_decoy_hanout", kind: "cardboard_decoy", x: 0, y: GRAND_ROOF_TOP, z: 21.2, rotY: Math.PI, textAr: "با علي كيشوفك 👀", textEn: "Ba Ali Watches" },

  // Giant Inflatable Comedy Camels & Chickens (with 1:1 inflatable cover colliders!)
  { id: "prop_camel_w", kind: "inflatable_camel", x: -21.0, y: 0, z: -13.0, rotY: Math.PI / 2, teamTint: "cyan", hasCollider: true, colliderW: 2.3, colliderH: 1.25, colliderD: 1.8 },
  { id: "prop_camel_e", kind: "inflatable_camel", x: 21.0, y: 0, z: -13.0, rotY: -Math.PI / 2, teamTint: "coral", hasCollider: true, colliderW: 2.3, colliderH: 1.25, colliderD: 1.8 },
  { id: "prop_chicken_w", kind: "inflatable_chicken", x: -41.5, y: 0, z: 12.0, rotY: 0.4, teamTint: "cyan", hasCollider: true, colliderW: 1.9, colliderH: 1.25, colliderD: 1.9 },
  { id: "prop_chicken_e", kind: "inflatable_chicken", x: 41.5, y: 0, z: 12.0, rotY: -0.4, teamTint: "coral", hasCollider: true, colliderW: 1.9, colliderH: 1.25, colliderD: 1.9 },

  // Hammam Interior Steam Vents & Basin Decoration
  { id: "prop_hammam_basin_fx", kind: "hammam_basin", x: 0, y: 0, z: -27.0, scale: 1.0 },
  { id: "prop_steam_c", kind: "steam_vent", x: 0, y: 0.9, z: -27.0, colorHex: "#67e8f9" },
  { id: "prop_steam_w", kind: "steam_vent", x: -8.8, y: 0.1, z: -27.0, colorHex: "#a5f3fc" },
  { id: "prop_steam_e", kind: "steam_vent", x: 8.8, y: 0.1, z: -27.0, colorHex: "#a5f3fc" },

  // Ba Ali's Hanout Mint-Tea Tables & Grocery Shelves
  { id: "prop_tea_w", kind: "tea_table", x: -7.6, y: 0, z: 23.6, hasCollider: true, colliderW: 1.35, colliderH: 0.92, colliderD: 1.35, walkableTop: true },
  { id: "prop_tea_e", kind: "tea_table", x: 7.6, y: 0, z: 23.6, hasCollider: true, colliderW: 1.35, colliderH: 0.92, colliderD: 1.35, walkableTop: true },
  { id: "prop_tea_roof_w", kind: "tea_table", x: -6.5, y: GRAND_ROOF_TOP, z: 27.0, hasCollider: true, colliderW: 1.35, colliderH: 0.92, colliderD: 1.35, walkableTop: true },
  { id: "prop_tea_roof_e", kind: "tea_table", x: 6.5, y: GRAND_ROOF_TOP, z: 27.0, hasCollider: true, colliderW: 1.35, colliderH: 0.92, colliderD: 1.35, walkableTop: true },
  { id: "prop_shelf_w", kind: "hanout_shelf", x: -13.1, y: 0, z: 31.0, rotY: Math.PI / 2 },
  { id: "prop_shelf_e", kind: "hanout_shelf", x: 13.1, y: 0, z: 31.0, rotY: -Math.PI / 2 },

  // Carpet Bazaar Rolled & Hanging Rugs
  { id: "prop_rugs_sw", kind: "rolled_carpets", x: -34.2, y: 0, z: 22.8, colorHex: "#00f2fe" },
  { id: "prop_rugs_se", kind: "rolled_carpets", x: 34.2, y: 0, z: 22.8, colorHex: "#ff4b6e" },
  { id: "prop_stall_nw", kind: "market_stall", x: -24.5, y: 0, z: -17.5, rotY: 0, colorHex: "#00f2fe", teamTint: "cyan" },
  { id: "prop_stall_ne", kind: "market_stall", x: 24.5, y: 0, z: -17.5, rotY: 0, colorHex: "#ff4b6e", teamTint: "coral" },

  // Moroccan Rooftop Staples: Satellite Dishes ("البارابول"), Water Tanks & AC Units!
  { id: "prop_dish_hammam_w", kind: "satellite_dish", x: -10.5, y: GRAND_ROOF_TOP, z: -31.8, rotY: 0.5 },
  { id: "prop_dish_hammam_e", kind: "satellite_dish", x: 10.5, y: GRAND_ROOF_TOP, z: -31.8, rotY: -0.5 },
  { id: "prop_dish_twr_nw", kind: "satellite_dish", x: -31.2, y: GRAND_CROW_TOP, z: -30.8, rotY: 0.8 },
  { id: "prop_dish_twr_ne", kind: "satellite_dish", x: 31.2, y: GRAND_CROW_TOP, z: -30.8, rotY: -0.8 },
  { id: "prop_tank_hammam", kind: "water_tank", x: 0, y: GRAND_ROOF_TOP, z: -31.8, hasCollider: true, colliderW: 2.0, colliderH: 1.9, colliderD: 2.0 },
  { id: "prop_ac_hanout_w", kind: "ac_unit", x: -11.5, y: GRAND_ROOF_TOP, z: 32.0, hasCollider: true, colliderW: 1.5, colliderH: 1.1, colliderD: 1.1 },
  { id: "prop_ac_hanout_e", kind: "ac_unit", x: 11.5, y: GRAND_ROOF_TOP, z: 32.0, hasCollider: true, colliderW: 1.5, colliderH: 1.1, colliderD: 1.1 },

  // Colorful Moroccan Rooftop Laundry Lines strung across the district!
  { id: "prop_laundry_1", kind: "laundry_line", x: -13.0, y: 6.2, z: -22.0, endX: -24.0, endY: 6.4, endZ: -22.0 },
  { id: "prop_laundry_2", kind: "laundry_line", x: 13.0, y: 6.2, z: -22.0, endX: 24.0, endY: 6.4, endZ: -22.0 },
  { id: "prop_laundry_3", kind: "laundry_line", x: -14.0, y: 6.0, z: 22.0, endX: -26.0, endY: 6.1, endZ: 22.0 },
  { id: "prop_laundry_4", kind: "laundry_line", x: 14.0, y: 6.0, z: 22.0, endX: 26.0, endY: 6.1, endZ: 22.0 },

  // Hilarious Glowing Moroccan Neon Signs!
  { id: "prop_sign_hammam", kind: "neon_sign", x: 0, y: 4.9, z: -19.5, rotY: 0, textAr: "حمام الصباغة 💨", textEn: "PAINT HAMMAM", colorHex: "#00f2fe" },
  { id: "prop_sign_hanout", kind: "neon_sign", x: 0, y: 4.9, z: 19.5, rotY: Math.PI, textAr: "حانوت با علي 🫖", textEn: "BA ALI HANOUT", colorHex: "#fbbf24" },
  { id: "prop_sign_closet", kind: "neon_sign", x: 0, y: 2.6, z: -37.6, rotY: 0, textAr: "ممنوع الكامبينغ... إلا هنا! 🙈", textEn: "NO CAMPING... EXCEPT HERE!", colorHex: "#a855f7" },
  { id: "prop_sign_twr_nw", kind: "neon_sign", x: -29.0, y: 8.6, z: -27.1, rotY: 0, textAr: "سنايبر هنا! 🎯", textEn: "SNIPER HERE!", colorHex: "#00f2fe", teamTint: "cyan" },
  { id: "prop_sign_twr_ne", kind: "neon_sign", x: 29.0, y: 8.6, z: -27.1, rotY: 0, textAr: "سنايبر هنا! 🎯", textEn: "SNIPER HERE!", colorHex: "#ff4b6e", teamTint: "coral" },
  { id: "prop_sign_carp_w", kind: "neon_sign", x: -31.0, y: 4.9, z: 20.5, rotY: Math.PI, textAr: "زرابي طائرة -50% 🧵", textEn: "FLYING CARPETS -50%", colorHex: "#38bdf8" },
  { id: "prop_sign_carp_e", kind: "neon_sign", x: 31.0, y: 4.9, z: 20.5, rotY: Math.PI, textAr: "زرابي طائرة -50% 🧵", textEn: "FLYING CARPETS -50%", colorHex: "#fb7185" },
];

const GRAND_LANTERNS: ArenaLantern[] = [
  // Tagine Plaza glow
  { id: "gd_lan_c_nw", x: -10.2, y: 0, z: -7.5, height: 3.8, colorHex: "#ffb347", intensity: 1.5 },
  { id: "gd_lan_c_ne", x: 10.2, y: 0, z: -7.5, height: 3.8, colorHex: "#ffb347", intensity: 1.5 },
  { id: "gd_lan_c_sw", x: -10.2, y: 0, z: 7.5, height: 3.8, colorHex: "#ffb347", intensity: 1.5 },
  { id: "gd_lan_c_se", x: 10.2, y: 0, z: 7.5, height: 3.8, colorHex: "#ffb347", intensity: 1.5 },
  // Warm interior lamps so rooms are cozy, bright & readable (never dark!)
  { id: "gd_lan_ham_c", x: 0, y: 0, z: -23.5, height: 3.2, colorHex: "#67e8f9", intensity: 1.4 },
  { id: "gd_lan_ham_w", x: -8.8, y: 0, z: -27.0, height: 3.2, colorHex: "#fde68a", intensity: 1.3 },
  { id: "gd_lan_ham_e", x: 8.8, y: 0, z: -27.0, height: 3.2, colorHex: "#fde68a", intensity: 1.3 },
  { id: "gd_lan_han_c", x: 0, y: 0, z: 22.8, height: 3.2, colorHex: "#fbbf24", intensity: 1.4 },
  { id: "gd_lan_han_w", x: -9.5, y: 0, z: 31.0, height: 3.2, colorHex: "#fde68a", intensity: 1.3 },
  { id: "gd_lan_han_e", x: 9.5, y: 0, z: 31.0, height: 3.2, colorHex: "#fde68a", intensity: 1.3 },
  // Rooftop & Watchtower lanterns
  { id: "gd_lan_roof_nw", x: -12.0, y: GRAND_ROOF_TOP, z: -27.0, height: 2.8, colorHex: "#00f2fe", intensity: 1.3 },
  { id: "gd_lan_roof_ne", x: 12.0, y: GRAND_ROOF_TOP, z: -27.0, height: 2.8, colorHex: "#ff4b6e", intensity: 1.3 },
  { id: "gd_lan_twr_nw", x: -29.0, y: GRAND_CROW_TOP, z: -29.5, height: 2.4, colorHex: "#00f2fe", intensity: 1.4 },
  { id: "gd_lan_twr_ne", x: 29.0, y: GRAND_CROW_TOP, z: -29.5, height: 2.4, colorHex: "#ff4b6e", intensity: 1.4 },
  // Spawn avenues
  { id: "gd_lan_sp_w1", x: -45.0, y: 0, z: -14.0, height: 4.0, colorHex: "#00f2fe", intensity: 1.4 },
  { id: "gd_lan_sp_w2", x: -45.0, y: 0, z: 14.0, height: 4.0, colorHex: "#00f2fe", intensity: 1.4 },
  { id: "gd_lan_sp_e1", x: 45.0, y: 0, z: -14.0, height: 4.0, colorHex: "#ff4b6e", intensity: 1.4 },
  { id: "gd_lan_sp_e2", x: 45.0, y: 0, z: 14.0, height: 4.0, colorHex: "#ff4b6e", intensity: 1.4 },
];

const GRAND_SPAWNS: SpawnPoint[] = [
  // Cyan Team (West Kasbah Gate, facing East: yaw = -PI/2)
  { id: "gd_sp_cyan_1", team: "cyan", x: -49.5, y: 0, z: -16.0, yaw: -Math.PI / 2 },
  { id: "gd_sp_cyan_2", team: "cyan", x: -48.0, y: 0, z: -6.5, yaw: -Math.PI / 2 },
  { id: "gd_sp_cyan_3", team: "cyan", x: -48.5, y: 0, z: 0.0, yaw: -Math.PI / 2 },
  { id: "gd_sp_cyan_4", team: "cyan", x: -48.0, y: 0, z: 6.5, yaw: -Math.PI / 2 },
  { id: "gd_sp_cyan_5", team: "cyan", x: -49.5, y: 0, z: 16.0, yaw: -Math.PI / 2 },
  // Coral Team (East Kasbah Gate, facing West: yaw = +PI/2)
  { id: "gd_sp_coral_1", team: "coral", x: 49.5, y: 0, z: -16.0, yaw: Math.PI / 2 },
  { id: "gd_sp_coral_2", team: "coral", x: 48.0, y: 0, z: -6.5, yaw: Math.PI / 2 },
  { id: "gd_sp_coral_3", team: "coral", x: 48.5, y: 0, z: 0.0, yaw: Math.PI / 2 },
  { id: "gd_sp_coral_4", team: "coral", x: 48.0, y: 0, z: 6.5, yaw: Math.PI / 2 },
  { id: "gd_sp_coral_5", team: "coral", x: 49.5, y: 0, z: 16.0, yaw: Math.PI / 2 },
];

const GRAND_PICKUPS: PickupNode[] = [
  // Health inside Hammam & Ba Ali's Hanout + Rooftops!
  { id: "gd_pk_hp_hammam", kind: "HEALTH", x: -8.8, y: 0, z: -27.0, respawnMs: 14000, available: true, respawnAt: 0 },
  { id: "gd_pk_hp_hammam_e", kind: "HEALTH", x: 8.8, y: 0, z: -27.0, respawnMs: 14000, available: true, respawnAt: 0 },
  { id: "gd_pk_hp_hanout", kind: "HEALTH", x: 0, y: 0, z: 31.2, respawnMs: 14000, available: true, respawnAt: 0 },
  { id: "gd_pk_hp_roof_n", kind: "HEALTH", x: 0, y: GRAND_ROOF_TOP, z: -27.0, respawnMs: 15000, available: true, respawnAt: 0 },
  // Speed Boosts along Center Boulevard & Carpet Alley
  { id: "gd_pk_spd_w", kind: "SPEED_BOOST", x: -28.0, y: 0, z: 0, respawnMs: 12000, available: true, respawnAt: 0 },
  { id: "gd_pk_spd_e", kind: "SPEED_BOOST", x: 28.0, y: 0, z: 0, respawnMs: 12000, available: true, respawnAt: 0 },
  // Paint Refills on Sniper Watchtower 2nd Floors!
  { id: "gd_pk_refill_nw", kind: "PAINT_REFILL", x: -29.0, y: GRAND_ROOF_TOP, z: -27.0, respawnMs: 12000, available: true, respawnAt: 0 },
  { id: "gd_pk_refill_ne", kind: "PAINT_REFILL", x: 29.0, y: GRAND_ROOF_TOP, z: -27.0, respawnMs: 12000, available: true, respawnAt: 0 },
];

const GRAND_ZONES: ArenaZone[] = [
  { id: "gd_zone_avenue", nameAr: "شارع الحي الكبير", nameEn: "Grand Souk Avenue", icon: "🌆", kind: "alley", minX: -54, maxX: 54, minY: -1, maxY: 20, minZ: -42, maxZ: 42, priority: 1 },
  { id: "gd_zone_spawn_cyan", nameAr: "باب الفريق السماوي", nameEn: "Cyan Kasbah Gate", icon: "🏰", kind: "spawn", minX: -54, maxX: -39, minY: -1, maxY: 12, minZ: -38, maxZ: 38, priority: 2, team: "cyan" },
  { id: "gd_zone_spawn_coral", nameAr: "باب الفريق المرجاني", nameEn: "Coral Kasbah Gate", icon: "🏰", kind: "spawn", minX: 39, maxX: 54, minY: -1, maxY: 12, minZ: -38, maxZ: 38, priority: 2, team: "coral" },
  { id: "gd_zone_tagine_plaza", nameAr: "ساحة الطاجين العملاق", nameEn: "Giant Tagine Plaza", icon: "🍲", kind: "plaza", minX: -13.5, maxX: 13.5, minY: -1, maxY: 3.7, minZ: -11.5, maxZ: 11.5, priority: 3 },
  { id: "gd_zone_tagine_roof", nameAr: "فوق الطاجين السخون", nameEn: "Giant Tagine Roof", icon: "🔥", kind: "rooftop", minX: -6, maxX: 6, minY: 3.7, maxY: 14, minZ: -6, maxZ: 6, priority: 6 },
  // Hammam + Secret Closet + Roof
  { id: "gd_zone_hammam_room", nameAr: "الحمام السري بالبخار", nameEn: "Secret Steam Hammam", icon: "💨", kind: "building", minX: -13.5, maxX: 13.5, minY: -1, maxY: 3.7, minZ: -34.4, maxZ: -19.6, priority: 4 },
  { id: "gd_zone_hammam_closet", nameAr: "مخبأ السطل السري", nameEn: "Secret Bucket Closet", icon: "🙈", kind: "hiding_spot", minX: -4.6, maxX: 4.6, minY: -1, maxY: 3.3, minZ: -38.6, maxZ: -33.7, priority: 7 },
  { id: "gd_zone_hammam_roof", nameAr: "سطح الحمام والبارابول", nameEn: "Hammam Satellite Roof", icon: "📡", kind: "rooftop", minX: -13.8, maxX: 13.8, minY: 3.7, maxY: 14, minZ: -34.8, maxZ: -19.4, priority: 5 },
  // Ba Ali's Hanout + Secret Mint-Tea Closet + Roof
  { id: "gd_zone_hanout_room", nameAr: "حانوت ومقهى با علي", nameEn: "Ba Ali's Hanout & Cafe", icon: "🫖", kind: "building", minX: -14.5, maxX: 14.5, minY: -1, maxY: 3.7, minZ: 19.6, maxZ: 34.5, priority: 4 },
  { id: "gd_zone_hanout_closet", nameAr: "مخزن أتاي السري", nameEn: "Secret Mint-Tea Closet", icon: "🙈", kind: "hiding_spot", minX: -14.0, maxX: 14.0, minY: -1, maxY: 3.7, minZ: 28.0, maxZ: 34.3, priority: 7 },
  { id: "gd_zone_hanout_roof", nameAr: "تراس أتاي القناصة", nameEn: "Mint-Tea Sniper Terrace", icon: "🎯", kind: "rooftop", minX: -14.8, maxX: 14.8, minY: 3.7, maxY: 14, minZ: 19.4, maxZ: 34.8, priority: 5 },
  // Watchtowers (Ground, 2nd Floor Sniper Nest, 7.4m Crow's Nest) & Skybridges
  { id: "gd_zone_twr_nw_bot", nameAr: "مخزن برج القناصة السماوي", nameEn: "Cyan Tower Bunker", icon: "🛡️", kind: "building", minX: -34.5, maxX: -23.5, minY: -1, maxY: 3.7, minZ: -32.5, maxZ: -21.5, priority: 4, team: "cyan" },
  { id: "gd_zone_twr_nw_mid", nameAr: "برج القناصة السماوي", nameEn: "Cyan Sniper Tower", icon: "🎯", kind: "sniper_nest", minX: -34.8, maxX: -23.5, minY: 3.7, maxY: 6.9, minZ: -32.8, maxZ: -21.4, priority: 6, team: "cyan" },
  { id: "gd_zone_twr_nw_crow", nameAr: "عش القناص الأسطوري", nameEn: "Cyan Crow's Nest", icon: "🦅", kind: "sniper_nest", minX: -33.0, maxX: -25.0, minY: 6.9, maxY: 16, minZ: -32.5, maxZ: -26.5, priority: 8, team: "cyan" },
  { id: "gd_zone_twr_ne_bot", nameAr: "مخزن برج القناصة المرجاني", nameEn: "Coral Tower Bunker", icon: "🛡️", kind: "building", minX: 23.5, maxX: 34.5, minY: -1, maxY: 3.7, minZ: -32.5, maxZ: -21.5, priority: 4, team: "coral" },
  { id: "gd_zone_twr_ne_mid", nameAr: "برج القناصة المرجاني", nameEn: "Coral Sniper Tower", icon: "🎯", kind: "sniper_nest", minX: 23.5, maxX: 34.8, minY: 3.7, maxY: 6.9, minZ: -32.8, maxZ: -21.4, priority: 6, team: "coral" },
  { id: "gd_zone_twr_ne_crow", nameAr: "عش القناص الأسطوري", nameEn: "Coral Crow's Nest", icon: "🦅", kind: "sniper_nest", minX: 25.0, maxX: 33.0, minY: 6.9, maxY: 16, minZ: -32.5, maxZ: -26.5, priority: 8, team: "coral" },
  { id: "gd_zone_bridge_w", nameAr: "جسر السطوح السماوي", nameEn: "West Rooftop Skybridge", icon: "🌉", kind: "rooftop", minX: -24.2, maxX: -12.8, minY: 3.7, maxY: 12, minZ: -29.2, maxZ: -24.8, priority: 5 },
  { id: "gd_zone_bridge_e", nameAr: "جسر السطوح المرجاني", nameEn: "East Rooftop Skybridge", icon: "🌉", kind: "rooftop", minX: 12.8, maxX: 24.2, minY: 3.7, maxY: 12, minZ: -29.2, maxZ: -24.8, priority: 5 },
  // Carpet Bazaars & Petit-Taxi Stands
  { id: "gd_zone_carpet_sw", nameAr: "سوق الزرابي الغربي", nameEn: "West Carpet Bazaar", icon: "🧵", kind: "building", minX: -36.5, maxX: -25.5, minY: -1, maxY: 3.7, minZ: 20.5, maxZ: 31.5, priority: 4, team: "cyan" },
  { id: "gd_zone_carpet_sw_roof", nameAr: "سطح سوق الزرابي", nameEn: "West Carpet Roof", icon: "🧞", kind: "rooftop", minX: -36.5, maxX: -25.5, minY: 3.7, maxY: 12, minZ: 20.5, maxZ: 31.5, priority: 5, team: "cyan" },
  { id: "gd_zone_carpet_se", nameAr: "سوق الزرابي الشرقي", nameEn: "East Carpet Bazaar", icon: "🧵", kind: "building", minX: 25.5, maxX: 36.5, minY: -1, maxY: 3.7, minZ: 20.5, maxZ: 31.5, priority: 4, team: "coral" },
  { id: "gd_zone_carpet_se_roof", nameAr: "سطح سوق الزرابي", nameEn: "East Carpet Roof", icon: "🧞", kind: "rooftop", minX: 25.5, maxX: 36.5, minY: 3.7, maxY: 12, minZ: 20.5, maxZ: 31.5, priority: 5, team: "coral" },
  { id: "gd_zone_taxi_w", nameAr: "موقف الطاكسي السماوي", nameEn: "Cyan Petit-Taxi Stand", icon: "🚕", kind: "alley", minX: -26.5, maxX: -18.5, minY: -1, maxY: 6, minZ: 9.5, maxZ: 17.0, priority: 4 },
  { id: "gd_zone_taxi_e", nameAr: "موقف الطاكسي المرجاني", nameEn: "Coral Petit-Taxi Stand", icon: "🚕", kind: "alley", minX: 18.5, maxX: 26.5, minY: -1, maxY: 6, minZ: 9.5, maxZ: 17.0, priority: 4 },
];

const GRAND_WAYPOINTS: ArenaWaypoint[] = [
  // ---- Center Tagine Plaza & Boulevard ----
  { id: "wp_beacon", x: 0, y: 0, z: 0, tag: "beacon", neighbors: ["wp_mid_w", "wp_mid_e", "wp_plaza_n", "wp_plaza_s", "wp_pad_tag_n", "wp_pad_tag_s"] },
  { id: "wp_mid_w", x: -12.0, y: 0, z: 0, tag: "lane", neighbors: ["wp_beacon", "wp_blvd_w", "wp_lane_nw", "wp_lane_sw"] },
  { id: "wp_mid_e", x: 12.0, y: 0, z: 0, tag: "lane", neighbors: ["wp_beacon", "wp_blvd_e", "wp_lane_ne", "wp_lane_se"] },
  { id: "wp_blvd_w", x: -27.0, y: 0, z: 0, tag: "lane", neighbors: ["wp_mid_w", "wp_arch_w", "wp_lane_nw", "wp_lane_sw"] },
  { id: "wp_blvd_e", x: 27.0, y: 0, z: 0, tag: "lane", neighbors: ["wp_mid_e", "wp_arch_e", "wp_lane_ne", "wp_lane_se"] },
  { id: "wp_arch_w", x: -38.5, y: 0, z: 0, tag: "spawn", neighbors: ["wp_blvd_w", "wp_sp_w_n", "wp_sp_w_s"] },
  { id: "wp_arch_e", x: 38.5, y: 0, z: 0, tag: "spawn", neighbors: ["wp_blvd_e", "wp_sp_e_n", "wp_sp_e_s"] },
  { id: "wp_sp_w_n", x: -42.0, y: 0, z: -12.0, tag: "spawn", neighbors: ["wp_arch_w", "wp_ramp_twr_nw_bot", "wp_twr_nw_out"] },
  { id: "wp_sp_w_s", x: -42.0, y: 0, z: 16.0, tag: "spawn", neighbors: ["wp_arch_w", "wp_carp_sw_out", "wp_lane_sw"] },
  { id: "wp_sp_e_n", x: 42.0, y: 0, z: -12.0, tag: "spawn", neighbors: ["wp_arch_e", "wp_ramp_twr_ne_bot", "wp_twr_ne_out"] },
  { id: "wp_sp_e_s", x: 42.0, y: 0, z: 16.0, tag: "spawn", neighbors: ["wp_arch_e", "wp_carp_se_out", "wp_lane_se"] },

  // ---- North & South Plaza Approaches + Bounce Pads ----
  { id: "wp_plaza_n", x: 0, y: 0, z: -14.0, tag: "lane", neighbors: ["wp_beacon", "wp_hammam_s_door", "wp_lane_nw", "wp_lane_ne"] },
  { id: "wp_plaza_s", x: 0, y: 0, z: 14.0, tag: "lane", neighbors: ["wp_beacon", "wp_hanout_n_door", "wp_lane_sw", "wp_lane_se"] },
  { id: "wp_pad_tag_n", x: 0, y: 0, z: -6.8, tag: "bounce_pad", neighbors: ["wp_beacon", "wp_plaza_n", "wp_tagine_roof_n"] },
  { id: "wp_pad_tag_s", x: 0, y: 0, z: 6.8, tag: "bounce_pad", neighbors: ["wp_beacon", "wp_plaza_s", "wp_tagine_roof_s"] },
  { id: "wp_tagine_roof_n", x: 0, y: GRAND_ROOF_TOP, z: -3.4, tag: "rooftop", neighbors: ["wp_tagine_roof_s", "wp_plaza_n"] },
  { id: "wp_tagine_roof_s", x: 0, y: GRAND_ROOF_TOP, z: 3.4, tag: "rooftop", neighbors: ["wp_tagine_roof_n", "wp_plaza_s"] },

  // ---- Mid Flank Alleys ----
  { id: "wp_lane_nw", x: -18.0, y: 0, z: -14.5, tag: "cover", neighbors: ["wp_mid_w", "wp_blvd_w", "wp_plaza_n", "wp_hammam_w_out", "wp_twr_nw_s_out"] },
  { id: "wp_lane_ne", x: 18.0, y: 0, z: -14.5, tag: "cover", neighbors: ["wp_mid_e", "wp_blvd_e", "wp_plaza_n", "wp_hammam_e_out", "wp_twr_ne_s_out"] },
  { id: "wp_lane_sw", x: -18.0, y: 0, z: 14.5, tag: "cover", neighbors: ["wp_mid_w", "wp_blvd_w", "wp_plaza_s", "wp_hanout_w_out", "wp_carp_sw_n_out", "wp_sp_w_s"] },
  { id: "wp_lane_se", x: 18.0, y: 0, z: 14.5, tag: "cover", neighbors: ["wp_mid_e", "wp_blvd_e", "wp_plaza_s", "wp_hanout_e_out", "wp_carp_se_n_out", "wp_sp_e_s"] },

  // ---- Secret Steam Hammam Interior Rooms + Closet ----
  { id: "wp_hammam_s_door", x: 0, y: 0, z: -20.0, tag: "room", neighbors: ["wp_plaza_n", "wp_hammam_c"] },
  { id: "wp_hammam_c", x: 0, y: 0, z: -23.5, tag: "room", neighbors: ["wp_hammam_s_door", "wp_hammam_w", "wp_hammam_e", "wp_hammam_closet"] },
  { id: "wp_hammam_w", x: -8.8, y: 0, z: -27.0, tag: "room", neighbors: ["wp_hammam_c", "wp_hammam_w_out"] },
  { id: "wp_hammam_e", x: 8.8, y: 0, z: -27.0, tag: "room", neighbors: ["wp_hammam_c", "wp_hammam_e_out"] },
  { id: "wp_hammam_closet", x: 0, y: 0, z: -36.0, tag: "hiding", neighbors: ["wp_hammam_c"] },
  { id: "wp_hammam_w_out", x: -18.5, y: 0, z: -27.0, tag: "lane", neighbors: ["wp_hammam_w", "wp_lane_nw", "wp_twr_nw_in"] },
  { id: "wp_hammam_e_out", x: 18.5, y: 0, z: -27.0, tag: "lane", neighbors: ["wp_hammam_e", "wp_lane_ne", "wp_twr_ne_in"] },

  // ---- Watchtowers Ground Rooms + Ramps + 2nd Floor Sniper Nests + Skybridges + Crow's Nests ----
  { id: "wp_twr_nw_s_out", x: -29.0, y: 0, z: -18.5, tag: "lane", neighbors: ["wp_lane_nw", "wp_twr_nw_in", "wp_ramp_twr_nw_bot"] },
  { id: "wp_twr_nw_out", x: -35.3, y: 0, z: -27.0, tag: "lane", neighbors: ["wp_sp_w_n", "wp_twr_nw_in"] },
  { id: "wp_twr_nw_in", x: -29.0, y: 0, z: -26.5, tag: "room", neighbors: ["wp_twr_nw_s_out", "wp_hammam_w_out", "wp_twr_nw_out"] },
  { id: "wp_ramp_twr_nw_bot", x: -37.8, y: 0, z: -19.2, tag: "ramp_bottom", neighbors: ["wp_sp_w_n", "wp_twr_nw_s_out", "wp_ramp_twr_nw_top"] },
  { id: "wp_ramp_twr_nw_top", x: -37.2, y: GRAND_ROOF_TOP, z: -30.5, tag: "ramp_top", neighbors: ["wp_ramp_twr_nw_bot", "wp_twr_nw_sniper"] },
  { id: "wp_twr_nw_sniper", x: -29.0, y: GRAND_ROOF_TOP, z: -26.5, tag: "sniper", neighbors: ["wp_ramp_twr_nw_top", "wp_bridge_w", "wp_pad_crow_nw"] },
  { id: "wp_pad_crow_nw", x: -29.0, y: GRAND_ROOF_TOP, z: -24.6, tag: "bounce_pad", neighbors: ["wp_twr_nw_sniper", "wp_crow_nw"] },
  { id: "wp_crow_nw", x: -29.0, y: GRAND_CROW_TOP, z: -29.5, tag: "sniper", neighbors: ["wp_twr_nw_sniper"] },
  { id: "wp_bridge_w", x: -18.5, y: GRAND_ROOF_TOP, z: -27.0, tag: "rooftop", neighbors: ["wp_twr_nw_sniper", "wp_hammam_roof_w"] },

  { id: "wp_twr_ne_s_out", x: 29.0, y: 0, z: -18.5, tag: "lane", neighbors: ["wp_lane_ne", "wp_twr_ne_in", "wp_ramp_twr_ne_bot"] },
  { id: "wp_twr_ne_out", x: 35.3, y: 0, z: -27.0, tag: "lane", neighbors: ["wp_sp_e_n", "wp_twr_ne_in"] },
  { id: "wp_twr_ne_in", x: 29.0, y: 0, z: -26.5, tag: "room", neighbors: ["wp_twr_ne_s_out", "wp_hammam_e_out", "wp_twr_ne_out"] },
  { id: "wp_ramp_twr_ne_bot", x: 37.8, y: 0, z: -19.2, tag: "ramp_bottom", neighbors: ["wp_sp_e_n", "wp_twr_ne_s_out", "wp_ramp_twr_ne_top"] },
  { id: "wp_ramp_twr_ne_top", x: 37.2, y: GRAND_ROOF_TOP, z: -30.5, tag: "ramp_top", neighbors: ["wp_ramp_twr_ne_bot", "wp_twr_ne_sniper"] },
  { id: "wp_twr_ne_sniper", x: 29.0, y: GRAND_ROOF_TOP, z: -26.5, tag: "sniper", neighbors: ["wp_ramp_twr_ne_top", "wp_bridge_e", "wp_pad_crow_ne"] },
  { id: "wp_pad_crow_ne", x: 29.0, y: GRAND_ROOF_TOP, z: -24.6, tag: "bounce_pad", neighbors: ["wp_twr_ne_sniper", "wp_crow_ne"] },
  { id: "wp_crow_ne", x: 29.0, y: GRAND_CROW_TOP, z: -29.5, tag: "sniper", neighbors: ["wp_twr_ne_sniper"] },
  { id: "wp_bridge_e", x: 18.5, y: GRAND_ROOF_TOP, z: -27.0, tag: "rooftop", neighbors: ["wp_twr_ne_sniper", "wp_hammam_roof_e"] },

  // ---- Hammam Satellite Rooftop ----
  { id: "wp_hammam_roof_w", x: -7.5, y: GRAND_ROOF_TOP, z: -25.0, tag: "sniper", neighbors: ["wp_bridge_w", "wp_hammam_roof_c"] },
  { id: "wp_hammam_roof_c", x: 0, y: GRAND_ROOF_TOP, z: -24.0, tag: "sniper", neighbors: ["wp_hammam_roof_w", "wp_hammam_roof_e"] },
  { id: "wp_hammam_roof_e", x: 7.5, y: GRAND_ROOF_TOP, z: -25.0, tag: "sniper", neighbors: ["wp_bridge_e", "wp_hammam_roof_c"] },

  // ---- Ba Ali's Hanout Interior + Secret Closet + Rooftop Terrace ----
  { id: "wp_hanout_n_door", x: 0, y: 0, z: 20.0, tag: "room", neighbors: ["wp_plaza_s", "wp_hanout_front"] },
  { id: "wp_hanout_front", x: 0, y: 0, z: 22.4, tag: "room", neighbors: ["wp_hanout_n_door", "wp_hanout_w", "wp_hanout_e"] },
  { id: "wp_hanout_w", x: -9.5, y: 0, z: 24.8, tag: "room", neighbors: ["wp_hanout_front", "wp_hanout_w_out", "wp_hanout_closet_w"] },
  { id: "wp_hanout_e", x: 9.5, y: 0, z: 24.8, tag: "room", neighbors: ["wp_hanout_front", "wp_hanout_e_out", "wp_hanout_closet_e"] },
  { id: "wp_hanout_closet_w", x: -9.0, y: 0, z: 31.2, tag: "hiding", neighbors: ["wp_hanout_w", "wp_hanout_closet_c"] },
  { id: "wp_hanout_closet_c", x: 0, y: 0, z: 31.2, tag: "hiding", neighbors: ["wp_hanout_closet_w", "wp_hanout_closet_e"] },
  { id: "wp_hanout_closet_e", x: 9.0, y: 0, z: 31.2, tag: "hiding", neighbors: ["wp_hanout_e", "wp_hanout_closet_c"] },
  { id: "wp_hanout_w_out", x: -18.5, y: 0, z: 24.5, tag: "lane", neighbors: ["wp_hanout_w", "wp_lane_sw", "wp_carp_sw_in", "wp_ramp_han_w_bot"] },
  { id: "wp_hanout_e_out", x: 18.5, y: 0, z: 24.5, tag: "lane", neighbors: ["wp_hanout_e", "wp_lane_se", "wp_carp_se_in", "wp_ramp_han_e_bot"] },
  { id: "wp_ramp_han_w_bot", x: -23.5, y: 0, z: 29.5, tag: "ramp_bottom", neighbors: ["wp_hanout_w_out", "wp_ramp_han_w_top"] },
  { id: "wp_ramp_han_w_top", x: -13.0, y: GRAND_ROOF_TOP, z: 29.5, tag: "ramp_top", neighbors: ["wp_ramp_han_w_bot", "wp_hanout_roof_c"] },
  { id: "wp_hanout_roof_c", x: 0, y: GRAND_ROOF_TOP, z: 24.0, tag: "sniper", neighbors: ["wp_ramp_han_w_top", "wp_ramp_han_e_top"] },
  { id: "wp_ramp_han_e_top", x: 13.0, y: GRAND_ROOF_TOP, z: 29.5, tag: "ramp_top", neighbors: ["wp_ramp_han_e_bot", "wp_hanout_roof_c"] },
  { id: "wp_ramp_han_e_bot", x: 23.5, y: 0, z: 29.5, tag: "ramp_bottom", neighbors: ["wp_hanout_e_out", "wp_ramp_han_e_top"] },

  // ---- Carpet Bazaar Stealth Flank Shops ----
  { id: "wp_carp_sw_out", x: -39.0, y: 0, z: 26.0, tag: "lane", neighbors: ["wp_sp_w_s", "wp_carp_sw_in"] },
  { id: "wp_carp_sw_in", x: -31.0, y: 0, z: 25.5, tag: "room", neighbors: ["wp_carp_sw_out", "wp_carp_sw_n_out", "wp_hanout_w_out"] },
  { id: "wp_carp_sw_n_out", x: -31.0, y: 0, z: 18.4, tag: "bounce_pad", neighbors: ["wp_carp_sw_in", "wp_lane_sw", "wp_carp_sw_roof"] },
  { id: "wp_carp_sw_roof", x: -31.0, y: GRAND_ROOF_TOP, z: 25.5, tag: "rooftop", neighbors: ["wp_carp_sw_n_out"] },

  { id: "wp_carp_se_out", x: 39.0, y: 0, z: 26.0, tag: "lane", neighbors: ["wp_sp_e_s", "wp_carp_se_in"] },
  { id: "wp_carp_se_in", x: 31.0, y: 0, z: 25.5, tag: "room", neighbors: ["wp_carp_se_out", "wp_carp_se_n_out", "wp_hanout_e_out"] },
  { id: "wp_carp_se_n_out", x: 31.0, y: 0, z: 18.4, tag: "bounce_pad", neighbors: ["wp_carp_se_in", "wp_lane_se", "wp_carp_se_roof"] },
  { id: "wp_carp_se_roof", x: 31.0, y: GRAND_ROOF_TOP, z: 25.5, tag: "rooftop", neighbors: ["wp_carp_se_n_out"] },
];

const GRAND_BOXES = buildGrandSoukBoxes();

export const GRAND_SOUK_DISTRICT_MAP: SplatMapDefinition = {
  id: "grand_souk_district",
  nameAr: "الحي الكبير: طاجين القناصة",
  nameEn: "Grand Souk District",
  taglineAr: "خريطة عملاقة بـ 6 مباني مفتوحة، سطوح للقنص، مخابئ سرية، زرابي طائرة وطاجين عملاق!",
  taglineEn: "Huge multi-building district with enterable rooms, sniper towers, secret closets & flying carpets!",
  badgeAr: "جديد 🔥 خريطة كبيرة",
  badgeEn: "NEW 🔥 BIG MAP",
  sizeLabel: "108m × 84m",
  featuresAr: [
    "6 مباني وغرف تقدر تدخل ليها",
    "أبراج قناصة وسطوح متصلة بجسور",
    "مخابئ سرية + زرابي طائرة نطاطة",
    "حمام البخار وحانوت با علي والطاجين العملاق",
  ],
  featuresEn: [
    "6 enterable buildings & rooms",
    "2-story Sniper Towers & Skybridges",
    "Secret hiding closets & Flying Carpet bounce pads",
    "Steam Hammam, Ba Ali's Hanout & Giant Tagine",
  ],
  halfX: GRAND_HALF_X,
  halfZ: GRAND_HALF_Z,
  perimeterWallHeight: GRAND_WALL_H,
  defaultRoofHeight: GRAND_ROOF_TOP,
  beacon: GRAND_BEACON,
  boxes: GRAND_BOXES,
  ramps: GRAND_RAMPS,
  arches: GRAND_ARCHES,
  inflatables: GRAND_INFLATABLES,
  lanterns: GRAND_LANTERNS,
  bouncePads: GRAND_BOUNCE_PADS,
  props: GRAND_PROPS,
  zones: GRAND_ZONES,
  spawns: GRAND_SPAWNS,
  pickups: GRAND_PICKUPS,
  waypoints: GRAND_WAYPOINTS,
  colliders: buildMapColliders({
    boxes: GRAND_BOXES,
    inflatables: GRAND_INFLATABLES,
    arches: GRAND_ARCHES,
    props: GRAND_PROPS,
  }),
  theme: {
    skyTopHex: "#151238",
    skyHorizonHex: "#ff7252",
    fogColorHex: "#2a1842",
    fogNear: 52,
    fogFar: 165,
    floorPrimaryHex: "#d6a16c",
    floorAccentHex: "#b87e4d",
    sunColorHex: "#ffb86c",
    ambientColorHex: "#9676b8",
  },
};

// ---------------------------------------------------------------------------
// Map Registry & Lookups
// ---------------------------------------------------------------------------

export const SPLAT_MAPS: Record<SplatMapId, SplatMapDefinition> = {
  casablanca_streets: CASABLANCA_STREETS_MAP,
  grand_souk_district: GRAND_SOUK_DISTRICT_MAP,
  medina_courtyard: MEDINA_COURTYARD_MAP,
};

export function isValidSplatMapId(value: unknown): value is SplatMapId {
  return (
    value === "casablanca_streets" ||
    value === "grand_souk_district" ||
    value === "medina_courtyard"
  );
}

export function getSplatMap(mapOrId?: SplatMapId | SplatMapDefinition): SplatMapDefinition {
  if (!mapOrId) return SPLAT_MAPS[DEFAULT_SPLAT_MAP_ID];
  if (typeof mapOrId !== "string") return mapOrId;
  return SPLAT_MAPS[mapOrId] ?? SPLAT_MAPS[DEFAULT_SPLAT_MAP_ID];
}

/**
 * Returns the highest-priority named ArenaZone containing (x, y, z) on the given map.
 */
export function getZoneAtPosition(
  x: number,
  y: number,
  z: number,
  mapOrId: SplatMapId | SplatMapDefinition = DEFAULT_SPLAT_MAP_ID
): ArenaZone | null {
  const map = getSplatMap(mapOrId);
  let best: ArenaZone | null = null;
  for (const zone of map.zones) {
    if (
      x >= zone.minX &&
      x <= zone.maxX &&
      y >= zone.minY &&
      y <= zone.maxY &&
      z >= zone.minZ &&
      z <= zone.maxZ
    ) {
      if (!best || zone.priority > best.priority) {
        best = zone;
      }
    }
  }
  return best;
}

export const getZoneAt = getZoneAtPosition;
