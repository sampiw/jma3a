import {
  CAR_RADIUS,
  CITY_BOX_COLLIDERS,
  CITY_CIRCLE_COLLIDERS,
  CITY_HALF_BOUND,
  CITY_STUNT_RAMPS,
  CITY_TURBO_PADS,
} from "./cityMap";
import { TAXI_VEHICLES, TaxiVehicleId } from "./types";

export interface TaxiDriveInput {
  throttle: number; // -1..1
  steer: number; // -1 (left) .. +1 (right)
  driftHeld: boolean;
  hopRequested: boolean;
  nitroHeld: boolean;
  brakeReverseHeld: boolean;
}

export interface TaxiKinematicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  speed: number;
  nitro: number; // 0..100
  grounded: boolean;
  drifting: boolean;
  driftCharge: number;
  airtimeSec: number;
  pitch: number;
  roll: number;
  turboPadUntil: number;
  spinUntil: number;
  wallHitImpact: number;
  hitTurboPad: boolean;
  landedBigJumpDh: number;
}

export function normalizeAngle(a: number): number {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

export function createInitialTaxiKinematics(
  x: number,
  z: number,
  yaw: number
): TaxiKinematicsState {
  return {
    x,
    y: 0,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    speed: 0,
    nitro: 75,
    grounded: true,
    drifting: false,
    driftCharge: 0,
    airtimeSec: 0,
    pitch: 0,
    roll: 0,
    turboPadUntil: 0,
    spinUntil: 0,
    wallHitImpact: 0,
    hitTurboPad: false,
    landedBigJumpDh: 0,
  };
}

export function stepTaxiKinematics(
  kin: TaxiKinematicsState,
  input: TaxiDriveInput,
  vehicleId: TaxiVehicleId,
  dtRaw: number,
  now: number,
  nitroRechargeMult = 1.0
): void {
  const dt = Math.min(0.05, Math.max(0.001, dtRaw));
  const spec = TAXI_VEHICLES[vehicleId] || TAXI_VEHICLES.PETIT_CASA;

  kin.wallHitImpact = 0;
  kin.hitTurboPad = false;
  kin.landedBigJumpDh = 0;

  // Spinout recovery (e.g. after Police Cruiser bump)
  if (now < kin.spinUntil) {
    kin.yaw = normalizeAngle(kin.yaw + 9.5 * dt);
    kin.vx *= Math.max(0, 1 - 3.2 * dt);
    kin.vz *= Math.max(0, 1 - 3.2 * dt);
    kin.x += kin.vx * dt;
    kin.z += kin.vz * dt;
    kin.speed = Math.hypot(kin.vx, kin.vz);
    resolveCityWorldCollisions(kin);
    return;
  }

  // Forward unit vector in Three.js (+sin(yaw), +cos(yaw))
  // Wait: left steer (-1) should turn car LEFT on screen -> positive yaw delta (+steer * -1 = +)
  const throttle = input.brakeReverseHeld ? -0.85 : input.throttle;

  const nitroActive = input.nitroHeld && kin.nitro > 2 && throttle > 0.05;
  if (nitroActive) {
    kin.nitro = Math.max(0, kin.nitro - 28 * dt);
  } else {
    kin.nitro = Math.min(100, kin.nitro + 5.2 * nitroRechargeMult * dt);
  }

  const turboPadActive = now < kin.turboPadUntil;
  const boostMult = (nitroActive ? 1.32 : 1.0) * (turboPadActive ? 1.22 : 1.0);
  const maxFwdSpeed = spec.topSpeed * boostMult;
  const maxRevSpeed = 14.5;

  // Hop & Drift initiation
  if (input.hopRequested && kin.grounded) {
    kin.vy = 5.6;
    kin.grounded = false;
  }

  const speedHoriz = Math.hypot(kin.vx, kin.vz);
  const canDrift = input.driftHeld && speedHoriz > 9.5 && throttle > 0;
  kin.drifting = canDrift && kin.grounded;

  // Snappy Crazy-Taxi steering (great turn-in even at medium/low speeds for sharp city corners!)
  const fwdCheck = kin.vx * Math.sin(kin.yaw) + kin.vz * Math.cos(kin.yaw);
  const reverseSign = fwdCheck < -1.5 ? -1 : 1;
  const speedFactor = Math.min(1, 0.35 + speedHoriz / 14);
  const driftTurnBoost = kin.drifting ? 1.32 : 1.0;

  if (Math.abs(input.steer) > 0.01 && (speedHoriz > 0.4 || Math.abs(throttle) > 0.05)) {
    kin.yaw = normalizeAngle(
      kin.yaw - input.steer * reverseSign * spec.turnRate * driftTurnBoost * speedFactor * dt
    );
  }

  const fx = Math.sin(kin.yaw);
  const fz = Math.cos(kin.yaw);
  const rx = Math.cos(kin.yaw);
  const rz = -Math.sin(kin.yaw);

  let fwdVel = kin.vx * fx + kin.vz * fz;
  let latVel = kin.vx * rx + kin.vz * rz;

  // Longitudinal acceleration / braking
  if (throttle > 0.02) {
    const accelForce = spec.accel * (nitroActive ? 1.48 : 1.0) * (fwdVel < 8 ? 1.25 : 1.0);
    fwdVel += throttle * accelForce * dt;
    if (fwdVel > maxFwdSpeed) {
      fwdVel += (maxFwdSpeed - fwdVel) * Math.min(1, 6 * dt);
    }
  } else if (throttle < -0.02) {
    if (fwdVel > 1.8) {
      // Crisp arcade brakes!
      fwdVel = Math.max(0, fwdVel - 42 * dt);
    } else {
      fwdVel = Math.max(-maxRevSpeed, fwdVel + throttle * 22 * dt);
    }
  } else {
    // Smooth coasting drag
    fwdVel *= Math.max(0, 1 - 1.65 * dt);
  }

  // Lateral grip vs Drift slide
  const lateralDamp = kin.drifting ? 3.2 * spec.driftGrip : 11.5 * spec.driftGrip;
  latVel *= Math.max(0, 1 - lateralDamp * dt);

  if (kin.drifting && Math.abs(input.steer) > 0.18) {
    kin.driftCharge = Math.min(3.0, kin.driftCharge + dt);
    kin.nitro = Math.min(100, kin.nitro + 12 * nitroRechargeMult * dt);
  } else if (kin.driftCharge > 0.45 && !input.driftHeld) {
    // Mini Drift-Release Boost!
    fwdVel = Math.min(maxFwdSpeed * 1.16, fwdVel + 5.5);
    kin.driftCharge = 0;
  } else if (!kin.drifting) {
    kin.driftCharge = Math.max(0, kin.driftCharge - dt * 2);
  }

  kin.vx = fx * fwdVel + rx * latVel;
  kin.vz = fz * fwdVel + rz * latVel;

  // Integrate horizontal motion
  kin.x += kin.vx * dt;
  kin.z += kin.vz * dt;

  // Check Turbo Pads
  if (kin.y < 1.2) {
    for (const pad of CITY_TURBO_PADS) {
      const dx = kin.x - pad.x;
      const dz = kin.z - pad.z;
      if (Math.abs(dx) < pad.width * 0.65 + 1.5 && Math.abs(dz) < pad.length * 0.65 + 1.5) {
        if (now > kin.turboPadUntil - 400) {
          kin.hitTurboPad = true;
        }
        kin.turboPadUntil = now + 1500;
        kin.nitro = Math.min(100, kin.nitro + 22);
        const boostDirX = Math.sin(kin.yaw);
        const boostDirZ = Math.cos(kin.yaw);
        const curSpd = Math.hypot(kin.vx, kin.vz);
        const targetSpd = Math.max(curSpd, spec.topSpeed * 1.24);
        kin.vx = boostDirX * targetSpd;
        kin.vz = boostDirZ * targetSpd;
        break;
      }
    }
  }

  // Check Stunt Ramps & Vertical Gravity
  let rampFloorY = 0;
  let onRamp = false;
  let rampSlope = 0;

  for (const ramp of CITY_STUNT_RAMPS) {
    const rfx = Math.sin(ramp.yaw);
    const rfz = Math.cos(ramp.yaw);
    const rrx = Math.cos(ramp.yaw);
    const rrz = -Math.sin(ramp.yaw);

    const relX = kin.x - ramp.x;
    const relZ = kin.z - ramp.z;
    const along = relX * rfx + relZ * rfz; // -length/2 .. +length/2
    const across = relX * rrx + relZ * rrz;

    if (
      Math.abs(across) <= ramp.width * 0.5 + 0.5 &&
      along >= -ramp.length * 0.5 &&
      along <= ramp.length * 0.5
    ) {
      const t = (along + ramp.length * 0.5) / ramp.length; // 0 at bottom -> 1 at lip
      const h = t * ramp.height;
      if (kin.y <= h + 0.85) {
        rampFloorY = Math.max(rampFloorY, h);
        onRamp = true;
        rampSlope = Math.atan2(ramp.height, ramp.length);
        const goingUpSpeed = kin.vx * rfx + kin.vz * rfz;
        if (t > 0.78 && goingUpSpeed > 11) {
          kin.vy = Math.max(kin.vy, goingUpSpeed * 0.42 + 3.6);
          kin.grounded = false;
        }
      }
    }
  }

  if (!kin.grounded || kin.y > rampFloorY + 0.02) {
    kin.vy -= 24.5 * dt;
    kin.y += kin.vy * dt;
    if (!onRamp) {
      kin.airtimeSec += dt;
    }
    if (kin.y <= rampFloorY) {
      kin.y = rampFloorY;
      if (kin.airtimeSec >= 0.48) {
        kin.landedBigJumpDh = Math.min(120, Math.round((kin.airtimeSec * 45) / 5) * 5);
      }
      kin.airtimeSec = 0;
      kin.vy = 0;
      kin.grounded = true;
    }
  } else {
    kin.y = rampFloorY;
    kin.vy = 0;
    kin.grounded = true;
    kin.airtimeSec = 0;
  }

  // Smooth visual suspension pitch & body roll!
  const targetPitch = onRamp
    ? -rampSlope
    : !kin.grounded
    ? Math.max(-0.32, Math.min(0.32, -kin.vy * 0.024))
    : throttle > 0.2
    ? -0.035
    : throttle < -0.2
    ? 0.045
    : 0;
  const targetRoll = input.steer * (kin.drifting ? 0.14 : 0.075) * Math.min(1, speedHoriz / 18);
  kin.pitch += (targetPitch - kin.pitch) * Math.min(1, 10 * dt);
  kin.roll += (targetRoll - kin.roll) * Math.min(1, 10 * dt);

  // Resolve City Blocks, Central Ronda Fountain & Perimeter Seawalls
  resolveCityWorldCollisions(kin);
  kin.speed = Math.hypot(kin.vx, kin.vz);
}

/**
 * Frictionless Rounded-Box & Circle Signed-Distance Collision Solver:
 * Cars glide smoothly along city block curbs with sparks instead of ever snagging a corner!
 */
export function resolveCityWorldCollisions(kin: TaxiKinematicsState): void {
  // 1. Rounded-Rectangle City Blocks
  for (const col of CITY_BOX_COLLIDERS) {
    const dx = kin.x - col.cx;
    const dz = kin.z - col.cz;
    const minDist = col.radius + CAR_RADIUS;

    // Fast AABB reject
    if (Math.abs(dx) > col.hx + minDist || Math.abs(dz) > col.hz + minDist) {
      continue;
    }

    const clampedX = Math.max(-col.hx, Math.min(col.hx, dx));
    const clampedZ = Math.max(-col.hz, Math.min(col.hz, dz));
    let ox = dx - clampedX;
    let oz = dz - clampedZ;
    let dist = Math.hypot(ox, oz);

    if (dist < minDist) {
      let nx = 0;
      let nz = 0;
      if (dist > 0.0001) {
        nx = ox / dist;
        nz = oz / dist;
      } else {
        // Deep inside core fallback: push toward nearest face
        const penX = col.hx - Math.abs(dx);
        const penZ = col.hz - Math.abs(dz);
        if (penX < penZ) {
          nx = dx >= 0 ? 1 : -1;
          nz = 0;
          dist = -penX;
        } else {
          nx = 0;
          nz = dz >= 0 ? 1 : -1;
          dist = -penZ;
        }
      }

      const push = minDist - dist;
      kin.x += nx * push;
      kin.z += nz * push;

      const vn = kin.vx * nx + kin.vz * nz;
      if (vn < 0) {
        kin.wallHitImpact = Math.max(kin.wallHitImpact, -vn);
        // Remove inward normal velocity + tiny bounce, keeping 90% tangential slide speed!
        kin.vx -= (1.18 * vn) * nx;
        kin.vz -= (1.18 * vn) * nz;
        kin.vx *= 0.91;
        kin.vz *= 0.91;
      }
    }
  }

  // 2. Circular Monuments (Ronda Fountain — unless jumping HIGH over it on a ramp!)
  if (kin.y < 1.85) {
    for (const cc of CITY_CIRCLE_COLLIDERS) {
      const dx = kin.x - cc.cx;
      const dz = kin.z - cc.cz;
      const minD = cc.radius + CAR_RADIUS;
      const d = Math.hypot(dx, dz);
      if (d < minD) {
        const nx = d > 0.001 ? dx / d : 0;
        const nz = d > 0.001 ? dz / d : 1;
        kin.x = cc.cx + nx * minD;
        kin.z = cc.cz + nz * minD;
        const vn = kin.vx * nx + kin.vz * nz;
        if (vn < 0) {
          kin.wallHitImpact = Math.max(kin.wallHitImpact, -vn);
          kin.vx -= 1.22 * vn * nx;
          kin.vz -= 1.22 * vn * nz;
          kin.vx *= 0.9;
          kin.vz *= 0.9;
        }
      }
    }
  }

  // 3. Outer Corniche & Kasbah Seawalls [-CITY_HALF_BOUND .. +CITY_HALF_BOUND]
  const maxPos = CITY_HALF_BOUND - CAR_RADIUS;
  if (Math.abs(kin.x) > maxPos) {
    const sign = Math.sign(kin.x);
    kin.x = sign * maxPos;
    if (kin.vx * sign > 0) {
      kin.wallHitImpact = Math.max(kin.wallHitImpact, Math.abs(kin.vx));
      kin.vx = -kin.vx * 0.28;
      kin.vz *= 0.92;
    }
  }
  if (Math.abs(kin.z) > maxPos) {
    const sign = Math.sign(kin.z);
    kin.z = sign * maxPos;
    if (kin.vz * sign > 0) {
      kin.wallHitImpact = Math.max(kin.wallHitImpact, Math.abs(kin.vz));
      kin.vz = -kin.vz * 0.28;
      kin.vx *= 0.92;
    }
  }
}

export interface TaxiCollisionResult {
  collided: boolean;
  impactSpeed: number;
  midX: number;
  midZ: number;
}

/** Elastic 2-Taxi Ram Solver + Impact Telemetry for Fare Hijacking! */
export function resolveTaxiVsTaxiCollision(
  a: { x: number; z: number; vx: number; vz: number; mass: number },
  b: { x: number; z: number; vx: number; vz: number; mass: number }
): TaxiCollisionResult {
  const minDist = CAR_RADIUS * 2.05;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz);

  if (dist >= minDist) {
    return { collided: false, impactSpeed: 0, midX: 0, midZ: 0 };
  }

  const nx = dist > 0.001 ? dx / dist : 1;
  const nz = dist > 0.001 ? dz / dist : 0;
  const overlap = minDist - dist;

  const totalMass = a.mass + b.mass;
  const shareA = b.mass / totalMass;
  const shareB = a.mass / totalMass;

  a.x -= nx * overlap * shareA;
  a.z -= nz * overlap * shareA;
  b.x += nx * overlap * shareB;
  b.z += nz * overlap * shareB;

  const rvx = b.vx - a.vx;
  const rvz = b.vz - a.vz;
  const sepVel = rvx * nx + rvz * nz;
  const closingSpeed = Math.max(0, -sepVel);

  if (sepVel < 0) {
    const restitution = 0.72;
    const j = (-(1 + restitution) * sepVel) / (1 / a.mass + 1 / b.mass);
    const ix = j * nx;
    const iz = j * nz;
    a.vx -= ix / a.mass;
    a.vz -= iz / a.mass;
    b.vx += ix / b.mass;
    b.vz += iz / b.mass;
  }

  return {
    collided: true,
    impactSpeed: closingSpeed,
    midX: (a.x + b.x) * 0.5,
    midZ: (a.z + b.z) * 0.5,
  };
}
