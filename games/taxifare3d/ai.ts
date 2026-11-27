import {
  CASH_VAN_LOOP_ROUTE,
  computeNextRoadWaypoint,
  getCitySpawnSlots,
} from "./cityMap";
import {
  createInitialTaxiKinematics,
  normalizeAngle,
  stepTaxiKinematics,
  TaxiDriveInput,
  TaxiKinematicsState,
} from "./physics";
import {
  CashCoinDrop,
  CashVanState,
  DRIVER_ACCENT_PALETTE,
  PoliceCruiserState,
  TAXI_TAUNT_ORDER,
  TAXI_VEHICLE_ORDER,
  TaxiCityMode,
  TaxiDriverState,
  TaxiFareBeacon,
  TaxiVehicleId,
} from "./types";

const BOT_PROFILES: Array<{
  id: string;
  nickname: string;
  vehicle: TaxiVehicleId;
  aggression: number;
}> = [
  { id: "bot_hmida", nickname: "حميدة الطاكسي 🚕", vehicle: "PETIT_CASA", aggression: 0.45 },
  { id: "bot_haj240", nickname: "الحاج 240 الكبير 🚖", vehicle: "GRAND_240", aggression: 0.72 },
  { id: "bot_bahja", nickname: "ولد البهجة 🧡", vehicle: "PETIT_KECH", aggression: 0.38 },
  { id: "bot_anfa", nickname: "مادام أنفا VIP 🚙", vehicle: "RANGE_ANFA", aggression: 0.35 },
  { id: "bot_khattaf", nickname: "خطّاف السريع 🚐", vehicle: "KHOTTAFA_VAN", aggression: 0.8 },
];

export function createTaxiBots(
  startSlotOffset: number,
  count: number,
  now = Date.now()
): TaxiDriverState[] {
  const slots = getCitySpawnSlots();
  const bots: TaxiDriverState[] = [];

  for (let i = 0; i < count; i++) {
    const prof = BOT_PROFILES[i % BOT_PROFILES.length];
    const slotIdx = (startSlotOffset + i) % slots.length;
    const sp = slots[slotIdx];
    const veh = prof.vehicle || TAXI_VEHICLE_ORDER[slotIdx % TAXI_VEHICLE_ORDER.length];
    const accent = DRIVER_ACCENT_PALETTE[slotIdx % DRIVER_ACCENT_PALETTE.length];

    bots.push({
      id: `${prof.id}_${i + 1}`,
      nickname: prof.nickname,
      isBot: true,
      vehicle: veh,
      accentHex: accent,
      x: sp.x,
      y: 0,
      z: sp.z,
      vx: 0,
      vz: 0,
      yaw: sp.yaw,
      speed: 0,
      nitro: 75,
      cashDh: 0,
      faresDelivered: 0,
      faresHijacked: 0,
      faresLost: 0,
      stuntTipsDh: 0,
      propsSmashed: 0,
      cashVanHits: 0,
      wantedStars: 0,
      carriedFare: null,
      shieldUntil: now + 5000,
      spinUntil: 0,
      turboUntil: 0,
      lastTauntId: null,
      lastTauntAt: 0,
    });
  }

  return bots;
}

export interface TaxiBotMemory {
  kin: TaxiKinematicsState;
  stuckSeconds: number;
  reverseUntil: number;
}

export function stepTaxiBots(
  drivers: Record<string, TaxiDriverState>,
  botMemMap: Map<string, TaxiBotMemory>,
  beacons: TaxiFareBeacon[],
  coins: CashCoinDrop[],
  cashVan: CashVanState,
  mode: TaxiCityMode,
  dt: number,
  now: number,
  canMove: boolean
): void {
  const allDrivers = Object.values(drivers);

  for (const d of allDrivers) {
    if (!d.isBot) continue;

    let mem = botMemMap.get(d.id);
    if (!mem) {
      mem = {
        kin: createInitialTaxiKinematics(d.x, d.z, d.yaw),
        stuckSeconds: 0,
        reverseUntil: 0,
      };
      botMemMap.set(d.id, mem);
    }

    mem.kin.spinUntil = d.spinUntil;

    if (!canMove) {
      d.x = mem.kin.x;
      d.z = mem.kin.z;
      d.yaw = mem.kin.yaw;
      continue;
    }

    // Choose AI goal:
    // 1. If carrying passenger -> head straight to drop-off!
    // 2. Else if nearby coin (<24m) -> scoop coin!
    // 3. Else if nearby rival carrying VIP fare (<38m) -> attempt hijack!
    // 4. Else -> hunt best score/distance beacon!
    let goalX = 0;
    let goalZ = 0;
    let wantBoost = false;

    if (d.carriedFare) {
      goalX = d.carriedFare.destX;
      goalZ = d.carriedFare.destZ;
      wantBoost = mem.kin.nitro > 45;
    } else {
      let bestScore = -Infinity;

      // Check nearby coins
      for (const c of coins) {
        const dist = Math.hypot(c.x - mem.kin.x, c.z - mem.kin.z);
        if (dist < 26) {
          const sc = 420 - dist * 8;
          if (sc > bestScore) {
            bestScore = sc;
            goalX = c.x;
            goalZ = c.z;
          }
        }
      }

      // Check vulnerable fare-carrying rivals nearby
      for (const other of allDrivers) {
        if (other.id === d.id || !other.carriedFare || now < other.shieldUntil) continue;
        const dist = Math.hypot(other.x - mem.kin.x, other.z - mem.kin.z);
        const hijackAppeal =
          (mode === "FREE_ROAM_DERBY" ? 560 : 380) + (other.carriedFare.isVip ? 180 : 0) - dist * 9;
        if (dist < 44 && hijackAppeal > bestScore) {
          bestScore = hijackAppeal;
          goalX = other.x;
          goalZ = other.z;
          wantBoost = dist < 24 && mem.kin.nitro > 30;
        }
      }

      // Check waiting passenger beacons
      for (const b of beacons) {
        const dist = Math.hypot(b.pickupX - mem.kin.x, b.pickupZ - mem.kin.z);
        const appeal = (b.isVip ? 520 : 300) - dist * 2.3;
        if (appeal > bestScore) {
          bestScore = appeal;
          goalX = b.pickupX;
          goalZ = b.pickupZ;
        }
      }

      // In GOLD_RUSH, bots also love ramming the Cash Van if nearby!
      if (mode === "GOLD_RUSH") {
        const vanDist = Math.hypot(cashVan.x - mem.kin.x, cashVan.z - mem.kin.z);
        if (vanDist < 36 && 480 - vanDist * 6 > bestScore) {
          goalX = cashVan.x;
          goalZ = cashVan.z;
          wantBoost = true;
        }
      }
    }

    const wp = computeNextRoadWaypoint(mem.kin.x, mem.kin.z, goalX, goalZ);
    const dx = wp.x - mem.kin.x;
    const dz = wp.z - mem.kin.z;
    const desiredYaw = Math.atan2(dx, dz);
    const yawErr = normalizeAngle(desiredYaw - mem.kin.yaw);

    // Anti-stuck check
    if (mem.kin.speed < 2.2 && now > mem.reverseUntil) {
      mem.stuckSeconds += dt;
      if (mem.stuckSeconds > 1.15) {
        mem.reverseUntil = now + 680;
        mem.stuckSeconds = 0;
      }
    } else if (mem.kin.speed >= 3.0) {
      mem.stuckSeconds = 0;
    }

    const reversing = now < mem.reverseUntil;
    const steerCmd = reversing
      ? yawErr >= 0
        ? 0.9
        : -0.9
      : Math.max(-1, Math.min(1, -yawErr * 1.85));

    const sharpCorner = Math.abs(yawErr) > 0.72 && mem.kin.speed > 15;
    const input: TaxiDriveInput = {
      throttle: reversing ? 0 : sharpCorner ? 0.65 : 0.94,
      steer: steerCmd,
      driftHeld: Math.abs(yawErr) > 0.58 && mem.kin.speed > 14,
      hopRequested: false,
      nitroHeld: !reversing && wantBoost && Math.abs(yawErr) < 0.26,
      brakeReverseHeld: reversing,
    };

    stepTaxiKinematics(
      mem.kin,
      input,
      d.vehicle,
      dt,
      now,
      mode === "GOLD_RUSH" ? 1.8 : 1.0
    );

    d.x = mem.kin.x;
    d.y = mem.kin.y;
    d.z = mem.kin.z;
    d.vx = mem.kin.vx;
    d.vz = mem.kin.vz;
    d.yaw = mem.kin.yaw;
    d.speed = mem.kin.speed;
    d.nitro = mem.kin.nitro;

    if (d.carriedFare && mem.kin.drifting && Math.random() < dt * 2.2) {
      d.carriedFare.tipDh += 5;
      d.stuntTipsDh += 5;
    }

    // Occasional hilarious bot taxi taunt!
    if (now - d.lastTauntAt > 11000 && Math.random() < dt * 0.14) {
      d.lastTauntId = TAXI_TAUNT_ORDER[Math.floor(Math.random() * TAXI_TAUNT_ORDER.length)];
      d.lastTauntAt = now;
    }
  }
}

/** Steps the Armored Bank Cash Van ("فورگون البانكة") along the central 4-avenue loop */
export function stepCashVan(van: CashVanState, dt: number, now: number): void {
  const target = CASH_VAN_LOOP_ROUTE[van.routeIndex % CASH_VAN_LOOP_ROUTE.length];
  const dx = target.x - van.x;
  const dz = target.z - van.z;
  const dist = Math.hypot(dx, dz);

  if (dist < 6.5) {
    van.routeIndex = (van.routeIndex + 1) % CASH_VAN_LOOP_ROUTE.length;
  }

  const panicked = now - van.lastHitAt < 2800;
  const targetSpd = panicked ? 23.5 : 15.0;
  van.speed += (targetSpd - van.speed) * Math.min(1, dt * 4);

  const desiredYaw = Math.atan2(dx, dz);
  const diff = normalizeAngle(desiredYaw - van.yaw);
  van.yaw = normalizeAngle(van.yaw + Math.max(-2.8 * dt, Math.min(2.8 * dt, diff)));

  van.x += Math.sin(van.yaw) * van.speed * dt;
  van.z += Math.cos(van.yaw) * van.speed * dt;
}

/** Steps the AI Gendarmerie Interceptor ("البرّاج 🚓🚨") */
export function stepPoliceCruiser(
  police: PoliceCruiserState,
  drivers: Record<string, TaxiDriverState>,
  mode: TaxiCityMode,
  dt: number,
  now: number
): { bustedDriverId: string | null } {
  const list = Object.values(drivers);

  // Pick wanted target (wantedStars >= 2, or richest leader in FREE_ROAM_DERBY!)
  let target: TaxiDriverState | null = null;
  let bestThreat = -1;
  for (const d of list) {
    if (now < d.shieldUntil || now < d.spinUntil) continue;
    const threat =
      d.wantedStars >= 2
        ? d.wantedStars * 200 + d.cashDh * 0.25
        : mode === "FREE_ROAM_DERBY" && d.cashDh >= 250
        ? d.cashDh
        : -1;
    if (threat > bestThreat) {
      bestThreat = threat;
      target = d;
    }
  }

  police.chasingId = target ? target.id : null;

  let goalX = 60;
  let goalZ = 60;
  if (target) {
    police.activeUntil = Math.max(police.activeUntil, now + 4000);
    const wp = computeNextRoadWaypoint(police.x, police.z, target.x, target.z);
    goalX = wp.x;
    goalZ = wp.z;
  } else {
    // Calm patrol around outer avenues
    const patrolAngle = (now * 0.00022) % (Math.PI * 2);
    goalX = Math.cos(patrolAngle) >= 0 ? 60 : -60;
    goalZ = Math.sin(patrolAngle) >= 0 ? 60 : -60;
  }

  const dx = goalX - police.x;
  const dz = goalZ - police.z;
  const desiredYaw = Math.atan2(dx, dz);
  const diff = normalizeAngle(desiredYaw - police.yaw);
  police.yaw = normalizeAngle(police.yaw + Math.max(-3.2 * dt, Math.min(3.2 * dt, diff)));

  const targetSpeed = target ? 24.5 : 13.5;
  police.speed += (targetSpeed - police.speed) * Math.min(1, dt * 4.5);

  police.x += Math.sin(police.yaw) * police.speed * dt;
  police.z += Math.cos(police.yaw) * police.speed * dt;

  // Check if Police Interceptor tagged the wanted driver!
  if (target) {
    const catchDist = Math.hypot(target.x - police.x, target.z - police.z);
    if (catchDist < 3.4) {
      return { bustedDriverId: target.id };
    }
  }

  return { bustedDriverId: null };
}
