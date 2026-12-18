import { z } from "zod";
import { Vector3 as V } from "three";

export const thiefId = 3;
const n = z.number().finite(),
  unit = n.min(0).max(1),
  slot = z.union([z.literal(0), z.literal(1)]);
export const maskState = z.object({
  phase: z.enum(["appear", "copy", "strike", "broken"]),
  left: n.nonnegative(),
  echo: n.default(-1),
  slot,
  shards: n.int().min(0).max(3),
  roll: unit,
  cast: unit,
  heavy: z.boolean(),
});
export type Mask = z.infer<typeof maskState>;
export const freeMask = (): Mask => ({
  phase: "appear",
  left: 2.55,
  echo: -1,
  slot: 0,
  shards: 0,
  roll: 0,
  cast: 0,
  heavy: false,
});

// A short delay makes the impostor visibly echo a dodge or spell after its owner.
type Sample = {
  at: number;
  x: number;
  z: number;
  yaw: number;
  roll: number;
  cast: number;
  heavy: boolean;
};
export class Echo {
  private trail: Sample[] = [];
  private t = 0;
  private shift = new V();
  reset() {
    this.trail.length = 0;
    this.t = 0;
  }
  record(
    dt: number,
    player: V,
    yaw: number,
    roll: number,
    cast: number,
    heavy: boolean,
  ) {
    this.t += dt;
    this.trail.push({
      at: this.t,
      x: player.x,
      z: player.z,
      yaw,
      roll,
      cast,
      heavy,
    });
    while (this.trail.length > 1 && this.trail[1].at <= this.t - 0.42)
      this.trail.shift();
  }
  place(foe: V) {
    const prev = this.trail[0];
    this.shift.set(foe.x - prev.x, 0, foe.z - prev.z);
  }
  imitate(mask: Mask, foe: V, dt: number) {
    const prev = this.trail[0];
    mask.cast = prev.cast;
    mask.roll = prev.roll;
    mask.heavy = prev.heavy;
    this.shift.multiplyScalar(Math.exp(-dt * 0.16));
    foe.set(prev.x + this.shift.x, 0, prev.z + this.shift.z);
    return prev.yaw;
  }
}

// -1 waits for a copied cast. Zero means the one counterspell was spent.
export function counterspell(mask: Mask, dt: number) {
  if (mask.phase !== "copy" || mask.echo === 0) return;
  if (mask.echo < 0) {
    if (!mask.cast && mask.left > 2.15) return;
    mask.echo = 0.78;
    return "aim";
  }
  mask.echo = Math.max(0, mask.echo - dt);
  if (!mask.echo) return "hit";
}
export function challenge(mask: Mask, charged: boolean) {
  if (mask.phase !== "copy") return "direct";
  if (charged) return "shatter";
  mask.shards = Math.min(3, mask.shards + 1);
  return "reflect";
}

export const broodState = z
  .array(
    z.object({
      x: n,
      z: n,
      tx: n,
      tz: n,
      slot,
      mode: z.enum(["stalk", "coil", "leap", "gone"]),
      left: n.nonnegative(),
    }),
  )
  .max(3);
export type Bug = z.infer<typeof broodState>[number];
export const brood = (
  x: number,
  z: number,
  count: number,
  duo: boolean,
): Bug[] =>
  Array.from({ length: count }, (_, i) => ({
    x: x + (i === 1 ? -1 : 1) * (i === 2 ? 3.4 : 1.95),
    z: z + (i === 2 ? -1.2 : 1.3),
    tx: x,
    tz: z,
    slot: duo && i === 1 ? 1 : 0,
    mode: "stalk",
    left: 1.4 + i * 1.68,
  }));
export function killBug(pack: Bug[], p: V, reach: number) {
  let closest: Bug | undefined;
  for (const b of pack) {
    const d = Math.hypot(b.x - p.x, b.z - p.z);
    if (b.mode !== "gone" && d < reach) {
      closest = b;
      reach = d;
    }
  }
  if (closest) closest.mode = "gone";
  return closest;
}
export function skitter(
  b: Bug,
  dt: number,
  victim: V,
  dodging: boolean,
  canJump: boolean,
  side: number,
) {
  if (b.mode === "gone") return;
  b.left = Math.max(0, b.left - dt);
  const dx = victim.x - b.x,
    dz = victim.z - b.z,
    d = Math.hypot(dx, dz);
  if (b.mode === "stalk") {
    const pace = dt * Math.min(1, 3.8 / Math.max(d, 0.1));
    b.x += (dx + side * 1.58) * pace;
    b.z += (dz - 1.4) * pace;
    if (!b.left && canJump && d < 4.7) {
      b.mode = "coil";
      b.left = 0.88;
      b.tx = victim.x;
      b.tz = victim.z;
      return "hiss";
    }
  } else if (b.mode === "coil") {
    if (!b.left) {
      b.mode = "leap";
      b.left = 0.38;
    }
  } else {
    const a = dt / (b.left + dt);
    b.x += (b.tx - b.x) * a;
    b.z += (b.tz - b.z) * a;
    if (!b.left) {
      b.mode = "gone";
      return !dodging && Math.hypot(victim.x - b.tx, victim.z - b.tz) < 1.13
        ? "bite"
        : "miss";
    }
  }
}
