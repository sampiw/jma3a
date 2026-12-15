import { clamp } from "../midnight/match";
export const duration = 180000;
export type Pose = {
  x: number;
  y: number;
  z: number;
  a: number;
  s: number;
  tea: boolean;
  jump: boolean;
};
export type Drop = {
  id: string;
  x: number;
  y: number;
  z: number;
  c: 0 | 1;
  hit: boolean;
};
export type Player = Pose & { at: number; drop?: Drop & { at: number } };
export type State = {
  now: number;
  start: number;
  round: number;
  slot: number;
  other?: Player;
  score: number[];
  bonus: number[];
  safe: number[];
  ready: boolean;
  away: boolean;
  code: string;
};
export const spawn = (slot: number): Pose => ({
  x: 0,
  y: 0,
  z: slot ? -1 : 7,
  a: slot ? Math.PI : 0,
  s: 0,
  tea: false,
  jump: false,
});
export const ground = (x: number, z: number) =>
  x <= -4 ? clamp((5 - z) * 0.5, 0, 4) : 0;
export type Block = {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  b: number;
};
export const blocks: Block[] = [];
export function block(
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  b = 0,
) {
  blocks.push({ x, z, w, d, h, b });
}
block(9, 0, 2, 34, 20);
block(-11, 0, 2, 34, 20);
block(-8, 6, 4, 22, 15);

// The continuous height field covers the stairs and landing.
for (const s of [-1, 1]) block(0, s * 16, 22, 0.5, 1.15);
export const tables = [
  [3, 9],
  [6, 7.5],
  [3, 4],
  [6, 2],
  [3, -1.5],
  [6, -4],
  [3, -7.5],
  [6, -10],
  [3, -13],
  [-7, -7],
  [-8, -12],
];
export const pots = [
  [1.6, 11],
  [1.6, 1.4],
  [1.6, -10],
  [-2.9, 9],
  [-3, -6],
  [-3, -13],
  [-8, -4],
  [-5, -14],
];
for (const [x, z] of tables) block(x, z, 1.32, 1.85, 0.88, ground(x, z));
for (const [x, z] of pots) block(x, z, 0.9, 0.9, 1.33, ground(x, z));
for (let z = -14; z <= 14; z += 7) block(1.8, z, 0.28, 0.28, 3.55);
export function obstacle(
  x: number,
  y: number,
  z: number,
  r = 0,
  height = 0.01,
) {
  if (
    x < -10 + r ||
    z < -15.75 + r ||
    z > 15.75 - r ||
    x > 8 - r ||
    y + 0.18 < ground(x, z)
  )
    return true;
  return blocks.some(
    (o) =>
      y < o.b + o.h - 0.02 &&
      y + height > o.b &&
      Math.abs(x - o.x) < o.w * 0.5 + r &&
      Math.abs(z - o.z) < o.d * 0.5 + r,
  );
}
export function move(p: Pose, dx: number, dz: number) {
  const y = p.y;
  const pass = (x: number, z: number) =>
    !obstacle(x, y, z, 0.28, 1.62) && ground(x, z) < y + 0.17;
  if (pass(p.x + dx, p.z)) p.x += dx;
  if (pass(p.x, p.z + dz)) p.z += dz;
  p.y = Math.max(p.y, ground(p.x, p.z));
}
