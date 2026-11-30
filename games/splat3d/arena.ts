import {
  CASABLANCA_STREETS_MAP,
  GRAND_SOUK_DISTRICT_MAP,
  MEDINA_COURTYARD_MAP,
  SPLAT_MAPS,
  buildMapColliders,
  getSplatMap,
  getZoneAt,
  getZoneAtPosition,
  isValidSplatMapId,
} from "./maps";
import {
  ArenaArch,
  ArenaBox,
  ArenaInflatable,
  ArenaLantern,
  ArenaRamp,
  ArenaRaycastHit,
  ArenaWaypoint,
  BeaconConfig,
  DEFAULT_MAP_ID,
  DEFAULT_SPLAT_MAP_ID,
  PickupNode,
  SPLAT_MAP_ORDER,
  SolidCollider,
  SpawnPoint,
  SplatMapDefinition,
  SplatMapId,
  SplatMoveInput,
  SplatTeam,
  SplatUnit,
  UnitRaycastHit,
} from "./types";

export {
  CASABLANCA_STREETS_MAP,
  DEFAULT_MAP_ID,
  DEFAULT_SPLAT_MAP_ID,
  GRAND_SOUK_DISTRICT_MAP,
  MEDINA_COURTYARD_MAP,
  SPLAT_MAPS,
  SPLAT_MAP_ORDER,
  buildMapColliders,
  getSplatMap,
  getZoneAt,
  getZoneAtPosition,
  isValidSplatMapId,
};
export type { SolidCollider };

// ---------------------------------------------------------------------------
// Physics Tuning Constants
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Legacy Classic Medina Courtyard Exports (100% Backwards Compatible)
// ---------------------------------------------------------------------------

export const ARENA_HALF_X = MEDINA_COURTYARD_MAP.halfX; // 34 (68m wide)
export const ARENA_HALF_Z = MEDINA_COURTYARD_MAP.halfZ; // 28 (56m deep)
export const BALCONY_HEIGHT = MEDINA_COURTYARD_MAP.defaultRoofHeight; // 2.6
export const PERIMETER_WALL_HEIGHT = MEDINA_COURTYARD_MAP.perimeterWallHeight; // 6.5

export const BEACON_CONFIG: BeaconConfig = MEDINA_COURTYARD_MAP.beacon;
export const ARENA_BOXES: ArenaBox[] = MEDINA_COURTYARD_MAP.boxes;
export const ARENA_RAMPS: ArenaRamp[] = MEDINA_COURTYARD_MAP.ramps;
export const ARENA_ARCHES: ArenaArch[] = MEDINA_COURTYARD_MAP.arches;
export const ARENA_INFLATABLES: ArenaInflatable[] = MEDINA_COURTYARD_MAP.inflatables;
export const ARENA_LANTERNS: ArenaLantern[] = MEDINA_COURTYARD_MAP.lanterns;
export const ARENA_SPAWNS: SpawnPoint[] = MEDINA_COURTYARD_MAP.spawns;
export const ARENA_WAYPOINTS: ArenaWaypoint[] = MEDINA_COURTYARD_MAP.waypoints;
export const ARENA_COLLIDERS: SolidCollider[] = MEDINA_COURTYARD_MAP.colliders;

/**
 * Resolves a map argument for arena physics/raycast helpers.
 * Defaults to `MEDINA_COURTYARD_MAP` when omitted so legacy callers stay 100% compatible.
 */
function resolveArenaMap(
  mapOrId?: SplatMapId | SplatMapDefinition
): SplatMapDefinition {
  if (!mapOrId) return MEDINA_COURTYARD_MAP;
  return getSplatMap(mapOrId);
}

export function createInitialPickups(
  mapOrId?: SplatMapId | SplatMapDefinition
): PickupNode[] {
  const map = resolveArenaMap(mapOrId);
  return map.pickups.map((p) => ({
    ...p,
    available: true,
    respawnAt: 0,
  }));
}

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
// Pure Physics & Elevation Functions (Multi-Map, Rooms, Ceilings, Roofs, Bounce Pads)
// ---------------------------------------------------------------------------

export function sampleRampHeight(ramp: ArenaRamp, x: number, z: number): number | null {
  const halfW = ramp.w / 2;
  const halfD = ramp.d / 2;
  if (
    x < ramp.x - halfW ||
    x > ramp.x + halfW ||
    z < ramp.z - halfD ||
    z > ramp.z + halfD
  ) {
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
 * (floor = 0, elevated balconies, walkable building roofs, crates, and smooth ramps).
 * Never snaps upward through a room ceiling onto a roof!
 */
export function getGroundHeight(
  x: number,
  z: number,
  currentY = 0,
  mapOrId?: SplatMapId | SplatMapDefinition
): number {
  const map = resolveArenaMap(mapOrId);
  let bestY = 0;
  const maxStepReach = currentY + 0.55;

  for (const ramp of map.ramps) {
    const ry = sampleRampHeight(ramp, x, z);
    if (ry !== null && ry <= maxStepReach && ry > bestY) {
      bestY = ry;
    }
  }

  const footPad = 0.12;
  for (const col of map.colliders) {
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
 * Checks whether there is enough overhead ceiling clearance at (x, y, z) to stand upright.
 * Keeps players safely crouched while inside low secret hiding hatches/tunnels.
 */
export function hasStandClearance(
  x: number,
  y: number,
  z: number,
  mapOrId?: SplatMapId | SplatMapDefinition,
  radius = PLAYER_RADIUS
): boolean {
  const map = resolveArenaMap(mapOrId);
  const standTop = y + STAND_HEIGHT + 0.03;
  const crouchTop = y + CROUCH_HEIGHT - 0.05;
  const checkRadius = Math.max(0.1, radius - 0.04);

  for (const col of map.colliders) {
    if (col.minY >= standTop || col.maxY <= crouchTop) continue;
    const closestX = Math.max(col.minX, Math.min(x, col.maxX));
    const closestZ = Math.max(col.minZ, Math.min(z, col.maxZ));
    const dx = x - closestX;
    const dz = z - closestZ;
    if (dx * dx + dz * dz < checkRadius * checkRadius) {
      return false;
    }
  }
  return true;
}

/**
 * Circle-vs-AABB sliding horizontal collision (3 passes for crisp indoor corners & doorways).
 * Ignores colliders below `y + STEP_UP_HEIGHT` (step-up) or above `y + height` (overhead ceilings/lintels).
 */
export function resolveHorizontalCollision(
  x: number,
  y: number,
  z: number,
  radius = PLAYER_RADIUS,
  height = STAND_HEIGHT,
  mapOrId?: SplatMapId | SplatMapDefinition
): { x: number; z: number; collided: boolean } {
  const map = resolveArenaMap(mapOrId);
  let cx = x;
  let cz = z;
  let collided = false;

  const minBoundX = -map.halfX + radius;
  const maxBoundX = map.halfX - radius;
  const minBoundZ = -map.halfZ + radius;
  const maxBoundZ = map.halfZ - radius;

  for (let pass = 0; pass < 3; pass++) {
    for (const col of map.colliders) {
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

    // Solid ramp wedge sides & tall back face (blocks walking sideways into tall ramp brick sides,
    // while allowing smooth ascent from the low end or while standing on the slope)
    for (const ramp of map.ramps) {
      if (ramp.yHigh <= y + STEP_UP_HEIGHT) continue;
      if (ramp.yLow >= y + height) continue;

      const minX = ramp.x - ramp.w / 2;
      const maxX = ramp.x + ramp.w / 2;
      const minZ = ramp.z - ramp.d / 2;
      const maxZ = ramp.z + ramp.d / 2;

      const closestX = Math.max(minX, Math.min(cx, maxX));
      const closestZ = Math.max(minZ, Math.min(cz, maxZ));
      const dx = cx - closestX;
      const dz = cz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq >= radius * radius) continue;

      const ry = sampleRampHeight(ramp, closestX, closestZ);
      if (ry === null || ry <= y + STEP_UP_HEIGHT + 0.25) continue;

      collided = true;

      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        cx += (dx / dist) * push;
        cz += (dz / dist) * push;
      } else {
        const penLeft = Math.abs(cx - minX);
        const penRight = Math.abs(maxX - cx);
        const penNear = Math.abs(cz - minZ);
        const penFar = Math.abs(maxZ - cz);
        const minPen = Math.min(penLeft, penRight, penNear, penFar);
        if (minPen === penLeft) cx = minX - radius;
        else if (minPen === penRight) cx = maxX + radius;
        else if (minPen === penNear) cz = minZ - radius;
        else cz = maxZ + radius;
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
 * Steps a unit's kinematic physics (WASD, sprint, crouch + crouch-hatch clearance,
 * jump, ceiling head-bump, ramp climbing/snapping, flying-carpet bounce pads,
 * sliding indoor/outdoor wall collision, and arena bounds clamping).
 */
export function stepUnitPhysics(
  unit: SplatUnit,
  input: SplatMoveInput,
  dt: number,
  nowMs: number,
  mapOrId?: SplatMapId | SplatMapDefinition
): SplatUnit {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  if (!unit.alive || safeDt <= 0) return unit;

  const map = resolveArenaMap(mapOrId);

  unit.yaw = input.yaw;
  unit.pitch = Math.max(-1.38, Math.min(1.38, input.pitch));

  const groundBefore = getGroundHeight(unit.x, unit.z, unit.y, map);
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

  const forcedCrouch =
    unit.stance === "crouch" && !hasStandClearance(unit.x, unit.y, unit.z, map);
  const wantsCrouch = (Boolean(input.crouch) || forcedCrouch) && wasGrounded;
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

  const inBounceArc =
    !wasGrounded &&
    unit.lastBounceAt !== undefined &&
    nowMs - unit.lastBounceAt < 750;
  const accel = wasGrounded
    ? 22.0
    : inBounceArc
    ? wishLen > 0.1
      ? 5.5
      : 0.75
    : 8.5;
  const blend = 1 - Math.exp(-accel * safeDt);
  unit.vx += (targetVx - unit.vx) * blend;
  unit.vz += (targetVz - unit.vz) * blend;

  if (Math.abs(unit.vx) < 0.01 && wishLen === 0) unit.vx = 0;
  if (Math.abs(unit.vz) < 0.01 && wishLen === 0) unit.vz = 0;

  // Jump initiation (blocked only when forced-crouched under a tight hatch)
  let airborne = !wasGrounded;
  if (wasGrounded && input.jump && !forcedCrouch) {
    unit.vy = JUMP_VELOCITY;
    airborne = true;
  }

  const bodyHeight = wantsCrouch && !airborne ? CROUCH_HEIGHT : STAND_HEIGHT;

  // Horizontal integration + 3-pass sliding collision
  const rawX = unit.x + unit.vx * safeDt;
  const rawZ = unit.z + unit.vz * safeDt;
  const resolved = resolveHorizontalCollision(
    rawX,
    unit.y,
    rawZ,
    PLAYER_RADIUS,
    bodyHeight,
    map
  );

  if (Math.abs(resolved.x - rawX) > 1e-4) unit.vx = 0;
  if (Math.abs(resolved.z - rawZ) > 1e-4) unit.vz = 0;

  unit.x = resolved.x;
  unit.z = resolved.z;

  // Vertical integration + smooth ramp climbing/snapping + strict ceiling head-bump
  const groundAfter = getGroundHeight(unit.x, unit.z, unit.y, map);

  if (airborne) {
    unit.vy -= GRAVITY * safeDt;
    let nextY = unit.y + unit.vy * safeDt;

    // Ceiling clearance check (room ceilings, arch lintels, skybridge undersides)
    if (unit.vy > 0) {
      for (const col of map.colliders) {
        if (
          unit.x + PLAYER_RADIUS > col.minX &&
          unit.x - PLAYER_RADIUS < col.maxX &&
          unit.z + PLAYER_RADIUS > col.minZ &&
          unit.z - PLAYER_RADIUS < col.maxZ
        ) {
          if (
            unit.y < col.minY &&
            unit.y + bodyHeight <= col.minY + 0.14 &&
            nextY + bodyHeight > col.minY
          ) {
            nextY = Math.max(groundAfter, col.minY - bodyHeight);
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
    if (groundAfter >= unit.y) {
      unit.y = groundAfter;
      unit.vy = 0;
    } else if (unit.y - groundAfter <= 0.45) {
      unit.y = groundAfter;
      unit.vy = 0;
    } else {
      // Walked off a roof/balcony ledge -> fall naturally
      airborne = true;
      unit.vy -= GRAVITY * safeDt;
      unit.y = Math.max(groundAfter, unit.y + unit.vy * safeDt);
    }
  }

  // Bounce Pads (Flying Carpets, Steam Geysers & Neon Springs!)
  if (map.bouncePads.length > 0) {
    const lastBounce = unit.lastBounceAt ?? 0;
    for (const pad of map.bouncePads) {
      const cd = pad.cooldownMs ?? 450;
      if (nowMs - lastBounce < cd) continue;
      if (Math.abs(unit.y - pad.y) > 0.78) continue;
      const distSq =
        (unit.x - pad.x) * (unit.x - pad.x) + (unit.z - pad.z) * (unit.z - pad.z);
      const triggerR = pad.radius + 0.25;
      if (distSq <= triggerR * triggerR) {
        unit.vy = pad.launchVy;
        if (typeof pad.launchVx === "number") {
          unit.vx = pad.launchVx;
        }
        if (typeof pad.launchVz === "number") {
          unit.vz = pad.launchVz;
        }
        unit.y = Math.max(unit.y, pad.y + 0.12);
        unit.lastBounceAt = nowMs;
        airborne = true;
        break;
      }
    }
  }

  unit.stance = airborne ? "air" : wantsCrouch ? "crouch" : "stand";
  return unit;
}

// ---------------------------------------------------------------------------
// Exact Arena Raycasting (Floor, Rooms, Ceilings, Roofs, Props & Ramps)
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
  const minX = ramp.x - halfW;
  const maxX = ramp.x + halfW;
  const minZ = ramp.z - halfD;
  const maxZ = ramp.z + halfD;
  const rise = ramp.yHigh - ramp.yLow;

  let sx = 0;
  let sz = 0;
  let p0x = ramp.x;
  let p0z = ramp.z;

  if (ramp.dir === "+x") {
    sx = rise / ramp.w;
    p0x = minX;
  } else if (ramp.dir === "-x") {
    sx = -rise / ramp.w;
    p0x = maxX;
  } else if (ramp.dir === "+z") {
    sz = rise / ramp.d;
    p0z = minZ;
  } else {
    sz = -rise / ramp.d;
    p0z = maxZ;
  }

  const nLen = Math.hypot(sx, 1, sz);
  const slopeNx = -sx / nLen;
  const slopeNy = 1 / nLen;
  const slopeNz = -sz / nLen;
  const slopeD = slopeNx * p0x + slopeNy * ramp.yLow + slopeNz * p0z;

  // Exact convex wedge intersection across 6 half-spaces (pn · P <= d):
  // x >= minX, x <= maxX, z >= minZ, z <= maxZ, y >= yLow, and top sloped plane.
  let tEnter = -Infinity;
  let tExit = Infinity;
  let hitNx = 0;
  let hitNy = 1;
  let hitNz = 0;

  const clipPlane = (
    pnx: number,
    pny: number,
    pnz: number,
    d: number
  ): boolean => {
    const distOrigin = pnx * ox + pny * oy + pnz * oz - d;
    const denom = pnx * dx + pny * dy + pnz * dz;
    if (Math.abs(denom) < 1e-8) {
      return distOrigin <= 1e-6;
    }
    const t = -distOrigin / denom;
    if (denom < 0) {
      if (t > tEnter) {
        tEnter = t;
        hitNx = pnx;
        hitNy = pny;
        hitNz = pnz;
      }
    } else if (t < tExit) {
      tExit = t;
    }
    return tEnter <= tExit;
  };

  if (!clipPlane(-1, 0, 0, -minX)) return null;
  if (!clipPlane(1, 0, 0, maxX)) return null;
  if (!clipPlane(0, 0, -1, -minZ)) return null;
  if (!clipPlane(0, 0, 1, maxZ)) return null;
  if (!clipPlane(0, -1, 0, -ramp.yLow)) return null;
  if (!clipPlane(slopeNx, slopeNy, slopeNz, slopeD)) return null;

  if (tEnter < 0 || tEnter > maxDist) return null;

  return {
    hit: true,
    dist: tEnter,
    x: ox + dx * tEnter,
    y: oy + dy * tEnter,
    z: oz + dz * tEnter,
    nx: hitNx,
    ny: hitNy,
    nz: hitNz,
    surface: "platform",
  };
}

/**
 * Raycasts against the active map's floor, solid walls, room ceilings, walkable roofs,
 * cover, inflatables, colliding props, balconies, and ramps.
 */
export function raycastArena(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  mapOrId?: SplatMapId | SplatMapDefinition
): ArenaRaycastHit | null {
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-8 || maxDist <= 0) return null;
  const ndx = dx / len;
  const ndy = dy / len;
  const ndz = dz / len;

  const map = resolveArenaMap(mapOrId);
  let closest: ArenaRaycastHit | null = null;
  let bestDist = maxDist;

  // 1. Floor plane y = 0
  if (ndy < -1e-6 && oy >= 0) {
    const tFloor = -oy / ndy;
    if (tFloor >= 0 && tFloor <= bestDist) {
      const fx = ox + ndx * tFloor;
      const fz = oz + ndz * tFloor;
      if (
        fx >= -(map.halfX + 2) &&
        fx <= map.halfX + 2 &&
        fz >= -(map.halfZ + 2) &&
        fz <= map.halfZ + 2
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

  // 2. Solid colliders
  for (const col of map.colliders) {
    const h = intersectRayAABB(ox, oy, oz, ndx, ndy, ndz, bestDist, col);
    if (h && h.dist < bestDist) {
      bestDist = h.dist;
      closest = h;
    }
  }

  // 3. Walkable ramp sloped surfaces
  for (const ramp of map.ramps) {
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
 * Fast unobstructed line-of-sight test between two 3D points on the active map.
 */
export function hasLineOfSight(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  mapOrId?: SplatMapId | SplatMapDefinition
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-4) return true;
  const hit = raycastArena(
    ax,
    ay,
    az,
    dx,
    dy,
    dz,
    Math.max(0.01, dist - 0.08),
    mapOrId
  );
  return hit === null;
}

/**
 * Picks the safest team spawn point on the active map, avoiding enemy proximity
 * and direct enemy sightlines.
 */
export function pickBestSpawn(
  team: SplatTeam,
  units: Iterable<SplatUnit>,
  mapOrId?: SplatMapId | SplatMapDefinition
): SpawnPoint {
  const map = resolveArenaMap(mapOrId);
  const candidates = map.spawns.filter((s) => s.team === team);
  const unitList = Array.from(units);
  const enemies = unitList.filter((u) => u.alive && u.team !== team);
  const allies = unitList.filter((u) => u.alive && u.team === team);

  let bestSpawn = candidates[0];
  let bestScore = -Infinity;

  for (const sp of candidates) {
    let minEnemyDist = map.halfX * 2;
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
          sp.z,
          map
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
