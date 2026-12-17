import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { readFileSync } from "node:fs";
import {
  burnHealth,
  candleId,
  circle,
  extraFire,
  freshWax,
  nearest,
  price,
  splitWax,
  unlight,
  waxState,
  windowSeconds,
} from "../app/dar-night/wax";
import { plan, origin, rooms, size } from "../app/dar-night/house";

describe("خيال الشمعة", () => {
  it("appears by the candle corridor without duplicating a guard", () => {
    expect(plan(5)[0].guards[0]).toBe(candleId);
    for (let seed = 0; seed < 512; seed++) {
      const start = plan(seed).slice(0, 2);
      expect(start.flatMap((r) => r.guards)).toContain(candleId);
      start.forEach((r, i) =>
        expect(new Set(r.guards).size).toEqual(rooms[i].guards),
      );
    }
  });
  it("includes the articulated guardian and the voice and effect tracks", () => {
    const b = readFileSync("public/dar-night/pyre.glb");
    const nodes = JSON.parse(
      b.toString("utf8", 20, 20 + b.readUInt32LE(12)),
    ).nodes.map((n: { name: string }) => n.name);
    for (const part of [
      "Effigy",
      "Melt",
      "Ribs",
      "BrazierL",
      "BrazierR",
      "TaperL",
      "TaperR",
    ])
      expect(nodes).toContain(part);
    for (const sound of [
      "pyre",
      "scatter",
      "bloodfire",
      "kindle",
      "splitwax",
      "douse",
      "bloodburst",
    ])
      expect(
        readFileSync("public/dar-night/r-" + sound + ".mp3").length,
      ).toBeGreaterThan(1000);
  });
  it("keeps the three spirits within reach of the floor even at the corners", () => {
    for (const i of rooms.keys())
      for (const side of [-1, 1] as const) {
        const w = freshWax();
        w.side = side;
        splitWax(w);
        const start = new Vector3(side * size(i), 0, origin(i) + side * 10.6);
        for (let j = 0; j <= 90; j++) {
          w.left = windowSeconds - j / 10;
          circle(w, start, i);
          for (const f of w.flames) {
            expect(Math.abs(f.x)).toBeLessThanOrEqual(size(i) + 1e-6);
            expect(Math.abs(f.z - origin(i))).toBeLessThanOrEqual(10.60001);
            if (j === 20)
              expect(Math.hypot(f.x - start.x, f.z - start.z)).toBeGreaterThan(
                0.5,
              );
          }
        }
      }
  });
  it("allows one douse per living spirit after the opening, replicated to both players", () => {
    const w = freshWax(),
      p = new Vector3();
    splitWax(w);
    expect(unlight(w, p, 8)).toBe(-1);
    w.left -= 1;
    circle(w, p, 0);
    expect(unlight(w, p, 1.6)).toBe(-1);
    const target = w.flames[2];
    p.set(target.x, 0, target.z);
    expect(unlight(w, p, 1.6)).toBe(2);
    expect(unlight(w, p, 1.6)).toBe(-1);
    expect(waxState.parse(JSON.parse(JSON.stringify(w)))).toEqual(w);
    expect(
      waxState.safeParse({ ...w, flames: [...w.flames, target] }).success,
    ).toBe(false);
    expect(unlight(w, p, 8)).toBeGreaterThanOrEqual(0);
    expect(unlight(w, p, 8)).toBeGreaterThanOrEqual(0);
    expect(nearest(w, p)).toBe(-1);
  });
  it("never spends health on a tap, a locked power, or a lethal cast from either player", () => {
    const pool = { hp: 9, bloodfire: false };
    expect(burnHealth(pool, true)).toBe(0);
    pool.bloodfire = true;
    expect(burnHealth(pool, false)).toBe(0);
    expect(pool.hp).toBe(9);
    expect(burnHealth(pool, true)).toBe(extraFire);
    expect(burnHealth(pool, true)).toBe(extraFire);
    expect(burnHealth(pool, true)).toBe(0);
    expect(pool.hp).toBe(1);
    pool.hp = price;
    expect(burnHealth(pool, true)).toBe(0);
    expect(pool.hp).toBe(price);
  });
});
