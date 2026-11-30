import {
  ArenaArch,
  ArenaBox,
  ArenaBoxStyle,
  ArenaInflatable,
  ArenaProp,
  ArenaSurfaceKind,
  SolidCollider,
  SplatTeam,
} from "./types";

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

export interface WallOpening {
  center: number;
  width: number;
  sillHeight: number;
  topHeight: number;
}

export function buildWallAlongX(opts: {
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

export function buildWallAlongZ(opts: {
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
