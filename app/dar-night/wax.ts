import { z } from "zod";
import { Vector3 as V } from "three";
import { origin, size } from "./house";

export const candleId = 1;
export const price = 4;
export const extraFire = 165;
export const windowSeconds = 9;
const n = z.number().finite();
export const waxState = z.object({
  phase: z.enum(["rise", "cast", "split", "weak", "drift"]),
  left: n.nonnegative(),
  span: n.positive(),
  side: z.union([z.literal(-1), z.literal(1)]),
  flames: z.array(z.object({ x: n, z: n, alive: z.boolean() })).max(3),
});
export type Wax = z.infer<typeof waxState>;
export function freshWax(): Wax {
  return { phase: "rise", left: 2.75, span: 2.75, side: 1, flames: [] };
}
export function setPhase(w: Wax, key: Wax["phase"], span: number) {
  w.phase = key;
  w.left = w.span = span;
}
export function splitWax(w: Wax) {
  setPhase(w, "split", windowSeconds);
  w.flames = Array.from({ length: 3 }, () => ({ x: 0, z: 0, alive: true }));
}
export function circle(w: Wax, center: V, room: number) {
  const t = windowSeconds - w.left;
  const a = Math.min(1, t / 0.76),
    b = Math.min(1, w.left / 0.94);
  // Apply the same easing to both terms so the orbit stays a convex
  // combination of the guardian's location and a point inside the room.
  const spread = a * (2 - a) * b;
  const radius = 3.68 * spread;
  // Keep the orbit within the arena even when the guardian was pushed to a wall.
  const middleX = Math.max(4 - size(room), Math.min(size(room) - 4, center.x));
  const middleZ =
    origin(room) + Math.max(-6, Math.min(6, center.z - origin(room)));
  for (const [i, f] of w.flames.entries()) {
    if (!f.alive) continue;
    const angle = (i * Math.PI * 2) / 3 + t * 0.48 * w.side;
    f.x = center.x + (middleX - center.x) * spread + radius * Math.sin(angle);
    f.z = center.z + (middleZ - center.z) * spread + radius * Math.cos(angle);
  }
}
export function nearest(w: Wax, p: V, reach = Infinity) {
  let result = -1;
  for (const [i, f] of w.flames.entries()) {
    const d = Math.hypot(f.x - p.x, f.z - p.z);
    if (f.alive && d <= reach) {
      result = i;
      reach = d;
    }
  }
  return result;
}
export function unlight(w: Wax, p: V, reach: number) {
  if (w.phase !== "split" || w.left > windowSeconds - 0.5) return -1;
  const i = nearest(w, p, reach);
  if (i >= 0) w.flames[i].alive = false;
  return i;
}

// Both controllers spend from the same health pool. No self-inflicted defeat.
export function burnHealth(
  h: { hp: number; bloodfire: boolean },
  charged: boolean,
) {
  if (!charged || !h.bloodfire || h.hp <= price) return 0;
  h.hp -= price;
  return extraFire;
}
