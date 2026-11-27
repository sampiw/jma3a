import {
  ARENA_SPAWNS,
  ARENA_WAYPOINTS,
  BEACON_CONFIG,
  dirToYawPitch,
  getUnitEyeHeight,
  hasLineOfSight,
  pickBestSpawn,
  raycastArena,
  stepUnitPhysics,
  yawPitchToDir,
} from "./arena";
import {
  ArenaWaypoint,
  BeaconOwner,
  PAINT_BOMB_CONFIG,
  SplatMoveInput,
  SplatSettings,
  SplatTeam,
  SplatUnit,
  SplatWeaponId,
  WEAPONS,
} from "./types";

export interface BotShotIntent {
  shooterId: string;
  team: SplatTeam;
  weapon: SplatWeaponId;
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
  targetId: string | null;
  at: number;
}

export interface BotBombIntent {
  throwerId: string;
  team: SplatTeam;
  ox: number;
  oy: number;
  oz: number;
  vx: number;
  vy: number;
  vz: number;
  at: number;
}

export interface BotTickResult {
  shots: BotShotIntent[];
  bombs: BotBombIntent[];
}

interface BotBrain {
  goalWaypointId: string;
  path: string[];
  targetId: string | null;
  targetFirstSeenAt: number;
  reactionDelayMs: number;
  strafeDir: -1 | 1;
  strafeSwitchAt: number;
  avoidDir: -1 | 1;
  avoidUntil: number;
  lastCheckX: number;
  lastCheckZ: number;
  lastCheckMs: number;
  unstuckUntil: number;
  unstuckYaw: number;
  lastShotAt: number;
  nextGoalAt: number;
  role: "BEACON" | "FLANK" | "SNIPER";
}

const BOT_CALLSIGNS = [
  "أطلس",
  "مراكش",
  "شفشاون",
  "الرياح",
  "طنجة",
  "كازا",
  "الصحراء",
  "فاس",
];

const WAYPOINT_BY_ID = new Map<string, ArenaWaypoint>(
  ARENA_WAYPOINTS.map((wp) => [wp.id, wp])
);

const botBrains = new Map<string, BotBrain>();

export function resetBotBrains(): void {
  botBrains.clear();
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function moveTowardsAngle(current: number, target: number, maxDelta: number): number {
  const diff = wrapAngle(target - current);
  if (Math.abs(diff) <= maxDelta) return wrapAngle(target);
  return wrapAngle(current + Math.sign(diff) * maxDelta);
}

function findNearestWaypoint(x: number, y: number, z: number): ArenaWaypoint {
  let best = ARENA_WAYPOINTS[0];
  let bestScore = Infinity;
  for (const wp of ARENA_WAYPOINTS) {
    const dy = (wp.y - y) * 2.2;
    const dist = Math.hypot(wp.x - x, dy, wp.z - z);
    // Strongly prefer waypoints with unobstructed horizontal LOS so bots don't try walking through walls
    const blocked = !hasLineOfSight(x, y + 0.9, z, wp.x, wp.y + 0.9, wp.z);
    const score = dist + (blocked ? 18 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = wp;
    }
  }
  return best;
}

function computeWaypointPath(startId: string, goalId: string): string[] {
  if (startId === goalId) return [goalId];
  const visited = new Set<string>([startId]);
  const parent = new Map<string, string>();
  const queue: string[] = [startId];

  while (queue.length > 0) {
    const curId = queue.shift()!;
    if (curId === goalId) {
      const path: string[] = [];
      let node: string | undefined = goalId;
      while (node && node !== startId) {
        path.push(node);
        node = parent.get(node);
      }
      path.reverse();
      return path;
    }
    const wp = WAYPOINT_BY_ID.get(curId);
    if (!wp) continue;
    for (const nextId of wp.neighbors) {
      if (!visited.has(nextId)) {
        visited.add(nextId);
        parent.set(nextId, curId);
        queue.push(nextId);
      }
    }
  }

  return [goalId];
}

function getOrCreateBrain(unit: SplatUnit, nowMs: number): BotBrain {
  let brain = botBrains.get(unit.id);
  if (!brain) {
    const seed = hashSeed(unit.id);
    const roles: BotBrain["role"][] = ["BEACON", "FLANK", "SNIPER"];
    brain = {
      goalWaypointId: "wp_beacon",
      path: [],
      targetId: null,
      targetFirstSeenAt: 0,
      reactionDelayMs: 220 + (seed % 200),
      strafeDir: seed % 2 === 0 ? 1 : -1,
      strafeSwitchAt: nowMs + 900 + (seed % 700),
      avoidDir: seed % 2 === 0 ? 1 : -1,
      avoidUntil: 0,
      lastCheckX: unit.x,
      lastCheckZ: unit.z,
      lastCheckMs: nowMs,
      unstuckUntil: 0,
      unstuckYaw: unit.yaw,
      lastShotAt: 0,
      nextGoalAt: 0,
      role: roles[seed % roles.length],
    };
    botBrains.set(unit.id, brain);
  }
  return brain;
}

/**
 * Creates balanced paintball bots for Solo play (default count = 5:
 * 2 friendly bots on `humanTeam` + 3 enemy bots = balanced 3v3!).
 */
export function createSoloBots(
  humanTeam: SplatTeam,
  count = 5,
  nowMs = Date.now()
): SplatUnit[] {
  const safeCount = Math.max(0, Math.min(7, Math.floor(count)));
  const enemyTeam: SplatTeam = humanTeam === "cyan" ? "coral" : "cyan";
  const friendlyCount = safeCount <= 1 ? 0 : Math.floor((safeCount - 1) / 2);
  const enemyCount = safeCount - friendlyCount;

  const bots: SplatUnit[] = [];
  const weapons: SplatWeaponId[] = ["MARKER", "SPLATTER", "LONGSHOT"];

  const spawnTeamBot = (team: SplatTeam, teamIdx: number, globalIdx: number) => {
    const teamSpawns = ARENA_SPAWNS.filter((s) => s.team === team);
    // Offset by +1 on humanTeam so bot doesn't overlap human spawn #0
    const spIdx =
      (team === humanTeam ? teamIdx + 1 : teamIdx) % teamSpawns.length;
    const sp = teamSpawns[spIdx];
    const weapon = weapons[globalIdx % weapons.length];
    const callsign = BOT_CALLSIGNS[globalIdx % BOT_CALLSIGNS.length];

    bots.push({
      id: `bot_${team}_${teamIdx + 1}`,
      name: `${callsign} [BOT]`,
      team,
      isBot: true,
      x: sp.x,
      y: sp.y,
      z: sp.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: sp.yaw,
      pitch: 0,
      stance: "stand",
      hp: 100,
      maxHp: 100,
      weapon,
      ammo: WEAPONS[weapon].mag,
      reloadingUntil: 0,
      bombReadyAt: nowMs + 2500 + globalIdx * 650,
      spawnShieldUntil: nowMs + 1600,
      alive: true,
      respawnAt: 0,
      tags: 0,
      deaths: 0,
      assists: 0,
      streak: 0,
      bestStreak: 0,
      score: 0,
      paintScore: 0,
      hitTint: 0,
      lastFiredAt: 0,
      lastDamagedAt: 0,
      lastAttackerId: null,
    });
  };

  let gIdx = 0;
  for (let i = 0; i < friendlyCount; i++) {
    spawnTeamBot(humanTeam, i, gIdx++);
  }
  for (let i = 0; i < enemyCount; i++) {
    spawnTeamBot(enemyTeam, i, gIdx++);
  }

  return bots;
}

function chooseWeaponForRange(dist: number, current: SplatWeaponId): SplatWeaponId {
  if (dist < 11) return "SPLATTER";
  if (dist > 28) return "LONGSHOT";
  if (dist >= 13 && dist <= 25) return "MARKER";
  return current;
}

function chooseTacticalGoal(
  unit: SplatUnit,
  brain: BotBrain,
  beaconOwner: BeaconOwner,
  nearestEnemy: SplatUnit | null,
  mode: SplatSettings["mode"],
  nowMs: number
): string {
  // Low HP -> seek cover or balcony health pickup
  if (unit.hp < 40) {
    return unit.z < 0 ? "wp_balc_n" : "wp_balc_s";
  }

  // Contest / capture unowned or enemy beacon
  const beaconNeedsCapture = beaconOwner !== unit.team;
  if (
    (mode === "BEACON_BLITZ" && beaconNeedsCapture && brain.role !== "SNIPER") ||
    (brain.role === "BEACON" && beaconNeedsCapture)
  ) {
    return "wp_beacon";
  }

  // Sniper prefers elevated Kasbah balconies overlooking the courtyard
  if (brain.role === "SNIPER") {
    const cycle = Math.floor(nowMs / 12000) % 2;
    return cycle === 0 ? "wp_balc_n" : "wp_balc_s";
  }

  // Flanker rotates through side cover lanes or chases enemy area
  if (nearestEnemy) {
    const nearEnemyWp = findNearestWaypoint(nearestEnemy.x, nearestEnemy.y, nearestEnemy.z);
    if (brain.role === "FLANK" && nearEnemyWp.neighbors.length > 0) {
      const idx = (hashSeed(unit.id) + Math.floor(nowMs / 5000)) % nearEnemyWp.neighbors.length;
      return nearEnemyWp.neighbors[idx];
    }
    return nearEnemyWp.id;
  }

  // Fallback patrol around center courtyard
  const patrol = ["wp_beacon", "wp_flank_nw", "wp_flank_se", "wp_balc_n", "wp_balc_s"];
  return patrol[(hashSeed(unit.id) + Math.floor(nowMs / 7000)) % patrol.length];
}

/**
 * Computes 3-ray horizontal whisker obstacle avoidance at waist height (`y + 0.85`).
 * Uses short directional hysteresis so bots slide cleanly around walls without oscillating.
 */
function applyWhiskerAvoidance(
  unit: SplatUnit,
  brain: BotBrain,
  desiredYaw: number,
  nowMs: number
): { steerYaw: number; shouldJump: boolean } {
  const probeY = unit.y + 0.85;
  const probeRange = 2.6;
  const sideOffset = 0.72; // ~41 degrees

  const castWhisker = (yaw: number): number => {
    const dir = yawPitchToDir(yaw, 0);
    const hit = raycastArena(unit.x, probeY, unit.z, dir.dx, 0, dir.dz, probeRange);
    return hit ? hit.dist : probeRange;
  };

  const centerDist = castWhisker(desiredYaw);
  if (centerDist >= probeRange * 0.88 && nowMs >= brain.avoidUntil) {
    return { steerYaw: desiredYaw, shouldJump: false };
  }

  const leftDist = castWhisker(desiredYaw + sideOffset);
  const rightDist = castWhisker(desiredYaw - sideOffset);

  if (nowMs >= brain.avoidUntil) {
    if (Math.abs(leftDist - rightDist) > 0.25) {
      brain.avoidDir = leftDist > rightDist ? 1 : -1;
    }
    brain.avoidUntil = nowMs + 420;
  }

  // Check if it's waist-high cover (clear at chest+head height)
  const dirC = yawPitchToDir(desiredYaw, 0);
  const highHit = raycastArena(unit.x, unit.y + 1.45, unit.z, dirC.dx, 0, dirC.dz, probeRange);
  const isLowCover = highHit === null && centerDist < 1.3;

  const turnWeight = 1.0 - Math.min(centerDist, probeRange) / probeRange;
  const steerYaw = wrapAngle(desiredYaw + brain.avoidDir * (0.9 + turnWeight * 0.65));

  return { steerYaw, shouldJump: isLowCover };
}

/**
 * Ticks all alive bots: waypoint navigation, 3-ray whisker obstacle avoidance,
 * unstuck recovery, tactical crouch/strafe, fair reaction-delayed aim, and
 * emits real `BotShotIntent` and `BotBombIntent` events for the match loop to resolve.
 */
export function tickBots(
  unitsInput: Record<string, SplatUnit> | SplatUnit[],
  dt: number,
  nowMs: number,
  beaconOwner: BeaconOwner,
  matchSettings: SplatSettings
): BotTickResult {
  const shots: BotShotIntent[] = [];
  const bombs: BotBombIntent[] = [];
  const safeDt = Math.max(0, Math.min(0.05, dt));
  if (safeDt <= 0) return { shots, bombs };

  const allUnits: SplatUnit[] = Array.isArray(unitsInput)
    ? unitsInput
    : Object.values(unitsInput);

  for (const unit of allUnits) {
    if (!unit.isBot) continue;

    // Decay hit tint smoothly
    if (unit.hitTint > 0) {
      unit.hitTint = Math.max(0, unit.hitTint - safeDt * 1.4);
    }

    // Handle respawn if eliminated and timer elapsed
    if (!unit.alive) {
      if (unit.respawnAt > 0 && nowMs >= unit.respawnAt) {
        const sp = pickBestSpawn(unit.team, allUnits);
        unit.x = sp.x;
        unit.y = sp.y;
        unit.z = sp.z;
        unit.vx = 0;
        unit.vy = 0;
        unit.vz = 0;
        unit.yaw = sp.yaw;
        unit.pitch = 0;
        unit.stance = "stand";
        unit.hp = unit.maxHp;
        unit.ammo = WEAPONS[unit.weapon].mag;
        unit.reloadingUntil = 0;
        unit.alive = true;
        unit.respawnAt = 0;
        unit.spawnShieldUntil = nowMs + 1600;
        unit.hitTint = 0;
        const brain = getOrCreateBrain(unit, nowMs);
        brain.path = [];
        brain.lastCheckX = unit.x;
        brain.lastCheckZ = unit.z;
        brain.lastCheckMs = nowMs;
        brain.unstuckUntil = 0;
        brain.targetId = null;
      }
      continue;
    }

    // Complete reload if finished
    if (unit.reloadingUntil > 0 && nowMs >= unit.reloadingUntil) {
      unit.ammo = WEAPONS[unit.weapon].mag;
      unit.reloadingUntil = 0;
    }

    const brain = getOrCreateBrain(unit, nowMs);
    const eyeY = unit.y + getUnitEyeHeight(unit.stance);

    // 1. Scan for visible enemies (respecting true LOS — no wallhacks!)
    let bestTarget: SplatUnit | null = null;
    let bestTargetDist = Infinity;
    let nearestAnyEnemy: SplatUnit | null = null;
    let nearestAnyDist = Infinity;

    for (const other of allUnits) {
      if (!other.alive || other.id === unit.id || other.team === unit.team) continue;
      const dist = Math.hypot(other.x - unit.x, other.y - unit.y, other.z - unit.z);
      if (dist < nearestAnyDist) {
        nearestAnyDist = dist;
        nearestAnyEnemy = other;
      }
      if (dist > 52) continue;

      const targetAimY = other.y + (other.stance === "crouch" ? 0.72 : 1.15);
      if (hasLineOfSight(unit.x, eyeY, unit.z, other.x, targetAimY, other.z)) {
        // Prioritize closer enemies & unshielded targets
        const shieldedPenalty = other.spawnShieldUntil > nowMs ? 12 : 0;
        const scoreDist = dist + shieldedPenalty;
        if (scoreDist < bestTargetDist) {
          bestTargetDist = scoreDist;
          bestTarget = other;
        }
      }
    }

    // Track reaction delay (220-420ms after acquiring a new target)
    if (bestTarget) {
      if (brain.targetId !== bestTarget.id) {
        brain.targetId = bestTarget.id;
        brain.targetFirstSeenAt = nowMs;
        const jitter = (hashSeed(`${unit.id}:${bestTarget.id}:${Math.floor(nowMs / 1000)}`) % 201);
        brain.reactionDelayMs = 220 + jitter; // 220..420ms
      }
    } else {
      brain.targetId = null;
      brain.targetFirstSeenAt = 0;
    }

    // 2. Choose optimal weapon by engagement distance (when not mid-reload)
    if (bestTarget && unit.reloadingUntil === 0) {
      const trueDist = Math.hypot(bestTarget.x - unit.x, bestTarget.z - unit.z);
      const wantedWeapon = chooseWeaponForRange(trueDist, unit.weapon);
      if (wantedWeapon !== unit.weapon) {
        unit.weapon = wantedWeapon;
        unit.ammo = WEAPONS[wantedWeapon].mag;
      }
    }

    // 3. Waypoint navigation & goal re-evaluation
    if (nowMs >= brain.nextGoalAt || brain.path.length === 0) {
      const goalId = chooseTacticalGoal(
        unit,
        brain,
        beaconOwner,
        nearestAnyEnemy,
        matchSettings.mode,
        nowMs
      );
      const startWp = findNearestWaypoint(unit.x, unit.y, unit.z);
      brain.goalWaypointId = goalId;
      const computed = computeWaypointPath(startWp.id, goalId);
      // If first step in path is blocked by a wall from current position, walk to startWp first!
      const firstWp = computed.length > 0 ? WAYPOINT_BY_ID.get(computed[0]) : undefined;
      const distToStart = Math.hypot(startWp.x - unit.x, startWp.z - unit.z);
      if (
        distToStart > 1.8 &&
        (!firstWp || !hasLineOfSight(unit.x, unit.y + 0.9, unit.z, firstWp.x, firstWp.y + 0.9, firstWp.z))
      ) {
        brain.path = [startWp.id, ...computed];
      } else {
        brain.path = computed;
      }
      brain.nextGoalAt = nowMs + 1600;
    }

    // Advance reached waypoints
    while (brain.path.length > 0) {
      const nextWp = WAYPOINT_BY_ID.get(brain.path[0]);
      if (!nextWp) {
        brain.path.shift();
        continue;
      }
      const dHoriz = Math.hypot(nextWp.x - unit.x, nextWp.z - unit.z);
      const dVert = Math.abs(nextWp.y - unit.y);
      if (dHoriz < 1.8 && dVert < 1.2) {
        brain.path.shift();
      } else {
        break;
      }
    }

    // Compute desired movement yaw toward next waypoint (or beacon fallback)
    const navTarget =
      brain.path.length > 0
        ? WAYPOINT_BY_ID.get(brain.path[0]) ?? { x: BEACON_CONFIG.x, z: BEACON_CONFIG.z }
        : { x: BEACON_CONFIG.x, z: BEACON_CONFIG.z };

    const navDx = navTarget.x - unit.x;
    const navDz = navTarget.z - unit.z;
    const navDist = Math.hypot(navDx, navDz);
    const navYaw = navDist > 0.25 ? Math.atan2(-navDx, -navDz) : unit.yaw;

    // 4. Windowed stuck detection & recovery timer (catches oscillation too!)
    let jump = false;
    const wantsToMove = navDist > 1.2 || bestTarget !== null;
    if (nowMs - brain.lastCheckMs >= 600) {
      const movedWindow = Math.hypot(unit.x - brain.lastCheckX, unit.z - brain.lastCheckZ);
      brain.lastCheckX = unit.x;
      brain.lastCheckZ = unit.z;
      brain.lastCheckMs = nowMs;

      if (wantsToMove && movedWindow < 0.75) {
        brain.unstuckUntil = nowMs + 600;
        brain.unstuckYaw = wrapAngle(navYaw + brain.strafeDir * 1.65);
        brain.strafeDir = brain.strafeDir === 1 ? -1 : 1;
        brain.avoidDir = brain.strafeDir;
        brain.path = [];
        brain.nextGoalAt = nowMs + 600;
        jump = true;
      }
    }

    // 5. Whisker obstacle avoidance + Combat aiming / strafing / crouching
    const inUnstuck = nowMs < brain.unstuckUntil;
    let moveWorldYaw = inUnstuck ? brain.unstuckYaw : navYaw;
    if (!inUnstuck && navDist > 0.5) {
      const avoided = applyWhiskerAvoidance(unit, brain, moveWorldYaw, nowMs);
      moveWorldYaw = avoided.steerYaw;
      if (avoided.shouldJump) jump = true;
    }

    let desiredYaw = moveWorldYaw;
    let desiredPitch = 0;
    let crouch = false;
    let sprint = !bestTarget && !inUnstuck && navDist > 3.5;

    if (bestTarget) {
      const tx = bestTarget.x;
      const ty = bestTarget.y + (bestTarget.stance === "crouch" ? 0.72 : 1.18);
      const tz = bestTarget.z;
      const aim = dirToYawPitch(tx - unit.x, ty - eyeY, tz - unit.z);
      desiredYaw = aim.yaw;
      desiredPitch = aim.pitch;

      // Low HP -> crouch behind waist cover while fighting/retreating
      if (unit.hp < 40) {
        crouch = true;
        sprint = false;
      }

      // Alternate combat strafing every 0.8-1.5s
      if (nowMs >= brain.strafeSwitchAt) {
        brain.strafeDir = brain.strafeDir === 1 ? -1 : 1;
        brain.strafeSwitchAt = nowMs + 850 + (hashSeed(`${unit.id}:${nowMs}`) % 650);
      }
    } else if (unit.hp < 40) {
      // Duck behind low cover when hurt and retreating
      const covHit = raycastArena(unit.x, unit.y + 0.7, unit.z, -Math.sin(unit.yaw), 0, -Math.cos(unit.yaw), 2.5);
      if (covHit && covHit.surface === "cover") {
        crouch = true;
      }
    }

    // Smooth angular turn speed (fair, human-like aim tracking)
    const maxYawStep = (bestTarget ? 6.4 : 7.5) * safeDt;
    const maxPitchStep = 4.8 * safeDt;
    const nextYaw = moveTowardsAngle(unit.yaw, desiredYaw, maxYawStep);
    const pitchDiff = desiredPitch - unit.pitch;
    const nextPitch =
      Math.abs(pitchDiff) <= maxPitchStep
        ? desiredPitch
        : unit.pitch + Math.sign(pitchDiff) * maxPitchStep;

    // Convert desired world movement vector into unit-local forward/right input
    let forward = 0;
    let right = 0;

    if (bestTarget && !inUnstuck) {
      const targetDist = Math.hypot(bestTarget.x - unit.x, bestTarget.z - unit.z);
      const idealMin = unit.weapon === "SPLATTER" ? 4.5 : unit.weapon === "LONGSHOT" ? 18 : 10;
      const idealMax = unit.weapon === "SPLATTER" ? 10 : unit.weapon === "LONGSHOT" ? 32 : 20;

      if (unit.hp < 40) {
        // Backpedal / disengage
        forward = -0.75;
        right = brain.strafeDir * 0.7;
      } else {
        if (targetDist > idealMax) forward = 0.85;
        else if (targetDist < idealMin) forward = -0.65;
        else forward = 0.15;
        right = brain.strafeDir * 0.85;
      }
    } else if (navDist > 0.6 || inUnstuck) {
      const moveDirX = -Math.sin(moveWorldYaw);
      const moveDirZ = -Math.cos(moveWorldYaw);
      const fwdX = -Math.sin(nextYaw);
      const fwdZ = -Math.cos(nextYaw);
      const rgtX = Math.cos(nextYaw);
      const rgtZ = -Math.sin(nextYaw);
      forward = moveDirX * fwdX + moveDirZ * fwdZ;
      right = moveDirX * rgtX + moveDirZ * rgtZ;
    }

    const moveInput: SplatMoveInput = {
      forward,
      right,
      yaw: nextYaw,
      pitch: nextPitch,
      jump,
      sprint,
      crouch,
    };

    stepUnitPhysics(unit, moveInput, safeDt, nowMs);

    // 6. Combat Firing & Paint Bomb Intents (with fair reaction delay & spread!)
    if (bestTarget && nowMs - brain.targetFirstSeenAt >= brain.reactionDelayMs) {
      const weaponSpec = WEAPONS[unit.weapon];
      const aimYawErr = Math.abs(wrapAngle(desiredYaw - unit.yaw));
      const aimPitchErr = Math.abs(desiredPitch - unit.pitch);
      const targetDist = Math.hypot(bestTarget.x - unit.x, bestTarget.z - unit.z);

      // Paint Bomb throw opportunity (8m..24m away and off cooldown)
      if (
        nowMs >= unit.bombReadyAt &&
        targetDist >= 8 &&
        targetDist <= 24 &&
        aimYawErr < 0.35
      ) {
        const flightTime = Math.max(0.35, Math.min(1.3, targetDist / PAINT_BOMB_CONFIG.throwSpeed));
        const ox = unit.x;
        const oy = unit.y + getUnitEyeHeight(unit.stance) - 0.1;
        const oz = unit.z;
        const vx = (bestTarget.x - ox) / flightTime;
        const vz = (bestTarget.z - oz) / flightTime;
        const vy =
          (bestTarget.y + 0.6 - oy + 0.5 * PAINT_BOMB_CONFIG.gravity * flightTime * flightTime) /
          flightTime;

        unit.bombReadyAt = nowMs + PAINT_BOMB_CONFIG.cooldownMs;
        bombs.push({
          throwerId: unit.id,
          team: unit.team,
          ox,
          oy,
          oz,
          vx,
          vy,
          vz,
          at: nowMs,
        });
      }

      // Marker shot intent
      if (unit.reloadingUntil === 0) {
        if (unit.ammo <= 0) {
          unit.reloadingUntil = nowMs + weaponSpec.reloadMs;
        } else if (
          nowMs - brain.lastShotAt >= weaponSpec.fireIntervalMs &&
          aimYawErr < 0.28 &&
          aimPitchErr < 0.28 &&
          targetDist <= weaponSpec.range
        ) {
          brain.lastShotAt = nowMs;
          unit.lastFiredAt = nowMs;
          unit.ammo = Math.max(0, unit.ammo - 1);
          if (unit.ammo === 0) {
            unit.reloadingUntil = nowMs + weaponSpec.reloadMs;
          }

          // Natural bot aim spread (fair, never 100% laser accuracy)
          const spreadRad = weaponSpec.spread * 1.45;
          const sHash = hashSeed(`${unit.id}:${nowMs}:${unit.ammo}`);
          const jitterYaw = (((sHash % 1000) / 1000) * 2 - 1) * spreadRad;
          const jitterPitch = ((((sHash >> 10) % 1000) / 1000) * 2 - 1) * spreadRad;
          const shotDir = yawPitchToDir(unit.yaw + jitterYaw, unit.pitch + jitterPitch);

          shots.push({
            shooterId: unit.id,
            team: unit.team,
            weapon: unit.weapon,
            ox: unit.x,
            oy: unit.y + getUnitEyeHeight(unit.stance),
            oz: unit.z,
            dx: shotDir.dx,
            dy: shotDir.dy,
            dz: shotDir.dz,
            targetId: bestTarget.id,
            at: nowMs,
          });
        }
      }
    }
  }

  return { shots, bombs };
}
