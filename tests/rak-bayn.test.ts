import { it, expect } from "vitest";
import { move, ground, spawn, obstacle } from "@/app/rak-bayn/play";
it("allows walking up and down the terrace stairs without a jump", () => {
  const p = { ...spawn(0), x: -5 };
  for (let i = 0; i < 220; i++) move(p, 0, -0.05);
  expect(p.y).toBeCloseTo(4);
  expect(p.z).toBeCloseTo(-4);
  for (let i = 0; i < 220; i++) {
    move(p, 0, 0.05);
    p.y = ground(p.x, p.z);
  }
  expect(p.y).toBe(0);
  expect(p.z).toBeCloseTo(7);
});
it("stops at the side of the terrace and slides along it", () => {
  const p = spawn(1);
  for (let i = 0; i < 100; i++) move(p, -0.05, 0.01);
  expect(p.x).toBeGreaterThanOrEqual(-4);
  expect(p.z).toBeCloseTo(0);
});
it("keeps the spawn lane open and gives the terrace solid cover", () => {
  for (let z = -1; z <= 7; z += 0.1) expect(obstacle(0, 1, z)).toBe(false);
  expect(obstacle(1.8, 1.5, 0)).toBe(true);
  expect(obstacle(3, 0.72, 4)).toBe(true);
  expect(obstacle(3, 1.5, 4)).toBe(false);
});
