import { z } from "zod";
import type { Vector3 } from "three";

export const hunterId = 0;
export const hushTime = 12;
export const leapTime = 0.34;

const n = z.number().finite();
export const huntState = z.object({
  phase: z.enum([
    "quiet",
    "snuff",
    "drop",
    "stalk",
    "feint",
    "spring",
    "sweep",
    "rest",
  ]),
  stolen: z.boolean().default(false),
  beat: z.number().int().nonnegative().default(0),
  slot: z.union([z.literal(0), z.literal(1)]),
  left: n.nonnegative(),
  span: n.positive(),
  dark: n.min(0).max(1),
  side: z.union([z.literal(-1), z.literal(1)]),
});
export type Hunt = z.infer<typeof huntState>;
export const still = (): Hunt => ({
  phase: "quiet",
  stolen: false,
  beat: 0,
  slot: 0,
  left: 0,
  span: 1,
  dark: 0,
  side: 1,
});
export function begin(h: Hunt, phase: Hunt["phase"], seconds: number) {
  h.phase = phase;
  h.span = h.left = seconds;
}
export const progress = (h: Hunt) => Math.max(0, 1 - h.left / h.span);
export const air = (h: Hunt) =>
  h.phase === "spring" ? Math.max(0, 1 - h.left / leapTime) : 0;
export const radius = (rage: boolean) => (rage ? 2.66 : 2.26);

export const sweepRadius = 3.73;
export const chainsLeap = (h: Hunt, rage: boolean) =>
  h.phase === "spring" && h.beat > 1 && (rage || h.beat % 3 === 2);
export function steal(h: Hunt, event: ReturnType<typeof advanceHunt>) {
  if (event === "bite" || event === "clip") h.stolen = true;
  if (event === "miss") h.stolen = false;
}
export function opening(h: Hunt, duration: number, duo: boolean) {
  h.side = h.side === 1 ? -1 : 1;
  h.slot = duo && !h.slot ? 1 : 0;
  begin(h, "rest", duration);
}

// One authoritative target for the leap. It never follows a sidestep after the growl.
export function advanceHunt(
  h: Hunt,
  dt: number,
  foe: Vector3,
  from: Vector3,
  mark: Vector3,
  players: Vector3[],
  rolls: number[],
  rage: boolean,
) {
  if (players.length === 1) h.slot = 0;
  const prey = players[h.slot];
  h.left = Math.max(0, h.left - dt);
  h.dark = Math.max(
    0,
    Math.min(1, h.dark + dt * (h.phase === "rest" ? -2.5 : 1.27)),
  );
  switch (h.phase) {
    case "drop":
      if (!h.left) {
        begin(h, "stalk", 1.06);
        return "land";
      }
      break;
    case "stalk": {
      const dx = prey.x - foe.x,
        dz = prey.z - foe.z;
      const distance = Math.max(0.01, Math.hypot(dx, dz));
      const forward = Math.max(
        -3.5,
        Math.min(rage ? 5.3 : 4, (distance - 5.8) * 1.65),
      );
      const across = h.side * (rage ? 3.47 : 2.69);
      foe.x += ((dx * forward + dz * across) * dt) / distance;
      foe.z += ((dz * forward - dx * across) * dt) / distance;
      if (!h.left) {
        h.beat++;
        if (h.beat % 3 === 2) {
          begin(h, "feint", 0.54);
          mark.copy(prey);
          return "bluff";
        }
        begin(h, "spring", rage ? 0.75 : 0.91);
        from.copy(foe);
        mark.copy(prey);
        return "growl";
      }
      break;
    }
    case "feint": {
      if (!h.left) {
        begin(h, "spring", rage ? 0.61 : 0.72);
        from.copy(foe);
        mark.copy(prey);
        return "growl";
      }
      break;
    }
    case "sweep":
      if (!h.left) {
        const caught = players.some(
          (p, i) => rolls[i] <= 0 && p.distanceTo(mark) < sweepRadius,
        );
        opening(h, caught ? 0.52 : 1.21, players.length > 1);
        return caught ? "bite" : "miss";
      }
      break;
    case "spring": {
      const u = air(h);
      const d = from.distanceTo(mark);
      // Leave room for the muzzle. Do not push the camera through the monster.
      const reach = Math.max(0, 1 - 2.42 / Math.max(0.01, d));
      foe.lerpVectors(from, mark, reach * u * u * (3 - 2 * u));
      if (!h.left) {
        const caught = players.some(
          (p, i) => rolls[i] <= 0 && p.distanceTo(mark) < radius(rage),
        );
        if (chainsLeap(h, rage)) {
          begin(h, "sweep", 0.71);
          return caught ? "clip" : "follow";
        }
        opening(h, caught ? 0.53 : 1.19, players.length > 1);
        return caught ? "bite" : "miss";
      }
      break;
    }
    case "rest":
      if (!h.left) {
        begin(h, "stalk", rage ? 0.65 : 0.94);
        return "vanish";
      }
  }
}
