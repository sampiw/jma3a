import { describe, it, expect } from "vitest";
import {
  blank,
  buy,
  charms,
  plan,
  rooms,
  origin,
  size,
  passage,
  memories,
  guidingLight,
  shades,
} from "../app/dar-night/house";
import { words } from "../app/dar-night/lines";
import { existsSync } from "node:fs";

describe("The haunted house", () => {
  it("keeps the guardian, mask and final pact in order across runs", () => {
    expect(rooms.map((r) => r.boss).filter((i) => i >= 0)).toEqual([0, 1, 2]);
    expect(plan(71)).toEqual(plan(71));
    expect(plan(71)).not.toEqual(plan(72));
    for (let seed = 0; seed < 40; seed++)
      for (const [i, r] of plan(seed).entries()) {
        expect(new Set(r.guards).size).toBe(rooms[i].guards);
        expect(r.guards.every((j) => !!shades[j])).toBe(true);
        expect(r.z).toBeGreaterThan(0);
        expect(r.z).toBeLessThan(7);
      }
  });
  it("a closed door stops a dash, an open door admits the player at its centre", () => {
    for (let i = 0; i < 5; i++) {
      const p = { x: 0, z: origin(i) - 11 };
      passage(p, origin(i) - 10, i, false);
      expect(p.z).toBeCloseTo(origin(i) - 10.64);
      p.z = origin(i) - 11;
      p.x = 4;
      passage(p, origin(i) - 10, i, true);
      expect(p.z).toBeCloseTo(origin(i) - 10.64);
      p.x = 0;
      for (let s = 0; s < 40; s++) {
        const old = p.z;
        p.z -= 0.63;
        if (s > 3) p.x += 0.7;
        passage(p, old, i, true);
        expect(Math.abs(p.x)).toBeLessThanOrEqual(1.62);
      }
      expect(p.z - origin(i + 1)).toBeCloseTo(10);
    }
  });
  it("keeps the wandering souls reachable at walking speed", () => {
    for (const [i, k] of memories.entries()) {
      if (!k) continue;
      expect(words[k]).toBeTruthy();
      let last = guidingLight(i, 0),
        peak = 0;
      for (let t = 1; t < 3600; t++) {
        const p = guidingLight(i, t / 60);
        peak = Math.max(peak, Math.hypot(p.x - last.x, p.z - last.z) * 60);
        if (Math.abs(p.x) >= size(i) || Math.abs(p.z) > 10.6)
          throw Error("outside chamber");
        last = p;
      }
      expect(peak).toBeLessThan(3.62);
    }
  });
  it("never spends twice for a permanent charm", () => {
    const m = blank();
    expect(buy(m, 0)).toBe(false);
    m.souls = 100;
    for (let i = 0; i < 3; i++) {
      expect(buy(m, i)).toBe(true);
      expect(buy(m, i)).toBe(false);
    }
    expect(m.owned).toBe(7);
    expect(m.souls).toBe(100 - charms.reduce((n, c) => n + c.cost, 0));
    expect(buy(m, -1)).toBe(false);
  });
  it("includes the new one-shot effects", () => {
    for (const k of ["hinge", "murmurs", "mirror"])
      expect(existsSync("public/dar-night/r-" + k + ".mp3")).toBe(true);
  });
});
