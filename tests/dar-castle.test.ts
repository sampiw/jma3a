import { it, expect } from "vitest";
import {
  plan,
  routes,
  takeArch,
  bridgeBounds,
  shades,
} from "../app/dar-night/house";
import { counterspell, maskState, freeMask } from "../app/dar-night/masquerade";

it("both arches lead to the advertised opponent and each guardian is fought once", () => {
  for (const seed of [1, 5, 9, 38, 71, 72, 1350, 909078, 9872001]) {
    const map = plan(seed);
    const [l, r] = routes(map);
    expect(map[l].guards[0]).not.toEqual(map[r].guards[0]);
    for (const left of [true, false]) {
      const route = plan(seed);
      takeArch(route, left);
      expect(route[1].guards).toEqual(map[left ? l : r].guards);
      expect(route[0].guards).toEqual(map[0].guards);
      expect(route.flatMap((room) => room.guards).sort()).toEqual(
        shades.map((_, i) => i),
      );
    }
  }
  const route = plan(38);
  expect(route[0].guards).toEqual([0]);
  expect(routes(route).map((i) => route[i].guards[0])).toEqual([3, 1]);
});
it("keeps a sprint on the bridge and funnels a dash through the doors", () => {
  for (const side of [-1, 1]) {
    const p = { x: side * 12, z: 72 };
    bridgeBounds(p);
    expect(p.x).toBe(side * 3.2);
    expect(p.z).toBeLessThan(46);
    p.z = 14;
    bridgeBounds(p);
    expect(p.x).toBe(side * 1.62);
    p.z = 6;
    bridgeBounds(p);
    expect(p.z).toBeLessThanOrEqual(10);
  }
});
it("the copy casts once even when the player stands still, with time to dodge", () => {
  for (const fps of [20, 30, 60, 120]) {
    const mask = freeMask();
    mask.phase = "copy";
    mask.left = 3.35;
    const events: string[] = [];
    let wait = 0;
    while (mask.left > 0) {
      mask.left -= 1 / fps;
      if (mask.echo > 0) wait += 1 / fps;
      const q = counterspell(mask, 1 / fps);
      if (q) events.push(q);
    }
    expect(events).toEqual(["aim", "hit"]);
    expect(wait).toBeGreaterThanOrEqual(0.78 - 1e-6);
    expect(wait).toBeLessThan(0.84);
  }
});
it("copying the player's cast starts the warning early and breaking the mask cancels it", () => {
  const mask = freeMask();
  mask.phase = "copy";
  mask.left = 3.35;
  mask.cast = 0.1;
  expect(counterspell(mask, 0.02)).toBe("aim");
  expect(maskState.parse(mask).echo).toBe(0.78);
  mask.phase = "broken";
  expect(counterspell(mask, 1)).toBeUndefined();
});
