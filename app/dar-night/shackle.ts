import { z } from "zod";
import type { Vector3 } from "three";

export const jailerId = 2;
export const flightTime = 0.34;
export const hookState = z.object({
  phase: z.enum(["idle", "throw", "pull", "smash", "miss", "recover"]),
  slot: z.union([z.literal(0), z.literal(1)]),
  left: z.number().finite().nonnegative(),
  span: z.number().finite().positive(),
});
export type Hook = z.infer<typeof hookState>;
export const freeHook = (): Hook => ({
  phase: "idle",
  slot: 0,
  left: 0,
  span: 1,
});
export function phase(h: Hook, key: Hook["phase"], span: number) {
  h.phase = key;
  h.left = h.span = span;
}
export const warningRadius = (h: Hook) =>
  h.phase === "throw" ? 1.63 : h.phase === "smash" ? 3.65 : 0;

// Only the host resolves collisions. The marked spot stays fixed through release.
export function advanceHook(
  h: Hook,
  dt: number,
  foe: Vector3,
  target: Vector3,
  players: Vector3[],
  rolls: number[],
  enraged: boolean,
) {
  const victim = players[h.slot];
  const prev = h.left;
  h.left = Math.max(0, prev - dt);
  switch (h.phase) {
    case "throw":
      if (!h.left) {
        if (
          rolls[h.slot] > 0 ||
          target.distanceTo(victim) >= warningRadius(h)
        ) {
          phase(h, "miss", 2.25);
          return "miss";
        }
        target.copy(victim);
        phase(h, "pull", 0.72);
        return "caught";
      }
      if (prev > flightTime && h.left <= flightTime) return "release";
      break;
    case "pull": {
      if (rolls[h.slot] > 0) {
        target.copy(victim);
        phase(h, "miss", 2.25);
        return "escape";
      }
      const d = target.distanceTo(foe);
      const a = 1 - h.left / h.span;
      const fraction = Math.max(0, 1 - 2.05 / Math.max(d, 0.01));
      victim.lerpVectors(target, foe, fraction * a * a * (3 - 2 * a));
      if (!h.left) {
        target.copy(foe);
        phase(h, "smash", enraged ? 0.82 : 1.04);
        return "raise";
      }
      break;
    }
    case "smash":
      if (!h.left) {
        const hit = players.some(
          (p, i) => rolls[i] <= 0 && p.distanceTo(target) < warningRadius(h),
        );
        phase(h, "recover", 1.55);
        return hit ? "hit" : "evaded";
      }
      break;
    case "miss":
    case "recover":
      if (!h.left) {
        h.phase = "idle";
        h.slot = players.length === 2 && h.slot === 0 ? 1 : 0;
      }
  }
}
