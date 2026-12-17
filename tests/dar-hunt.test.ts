import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { existsSync, readFileSync } from "node:fs";
import {
  advanceHunt,
  steal,
  begin,
  hunterId,
  huntState,
  opening,
  still,
  air,
  radius,
} from "../app/dar-night/hunt";
import { burn } from "../app/dar-night/lamps";
import { plan } from "../app/dar-night/house";
function arena(duo = false, rage = false) {
  const h = still(),
    foe = new Vector3(0, 0, -46),
    source = new Vector3(),
    mark = new Vector3();
  const players = [new Vector3(0, 0, -40)],
    rolls = [0, 0];
  if (duo) players.push(new Vector3(3, 0, -40));
  const step = (dt: number) =>
    advanceHunt(h, dt, foe, source, mark, players, rolls, rage);
  begin(h, "stalk", 0.01);
  expect(step(0.02)).toBe("growl");
  return { h, players, rolls, foe, mark, source, step };
}
describe("The Light Thief", () => {
  it("includes a rig with four complete legs and a set of usable audio cues", () => {
    expect(plan(38)[0].guards[0]).toBe(hunterId);
    const b = readFileSync("public/dar-night/hunter.glb");
    const nodes = JSON.parse(
      b.toString("utf8", 20, 20 + b.readUInt32LE(12)),
    ).nodes.map((n: { name: string }) => n.name);
    for (const part of [
      "Withers",
      "Crown",
      "Bite",
      "Plume0",
      "Plume4",
      ...["FrontL", "RearL", "FrontR", "RearR"].flatMap((label) =>
        ["Haunch", "Hock", "Paw"].map((k) => k + label),
      ),
    ])
      expect(nodes).toContain(part);
    for (const cue of [
      "hunter",
      "scent",
      "claws",
      "snuff",
      "maul",
      "prowl",
      "rekindle",
      "alive",
      "nightwind",
      "lastbreath",
      "falseclaw",
      "unravel",
    ])
      expect(existsSync("public/dar-night/r-" + cue + ".mp3")).toBe(true);
  });
  it("extinguishes the far lanterns first and relights every chamber", () => {
    for (let room = 0; room < 6; room++) {
      const z = -40 * room;
      expect(burn(-6, z - 10, 0)).toBe(1);
      expect(burn(-6, z - 10, 0.5)).toBe(0);
      expect(burn(6, z + 10, 0.5)).toBe(1);
      expect(burn(6, z + 10, 1)).toBe(0);
    }
  });
  it("locks the marker at the growl and gives a sidestep the longer opening", () => {
    const { step, players, mark, foe, source, h } = arena();
    players[0].x = 4;
    step(0.48);
    expect(foe).toEqual(source);
    step(0.27);
    expect(air(h)).toBeGreaterThan(0);
    expect(mark.x).toBe(0);
    expect(step(0.21)).toBe("miss");
    expect(h.left).toBeGreaterThan(1);
    expect(h.left).toBeLessThan(1.4);
    expect(foe.distanceTo(mark)).toBeCloseTo(2.42);
    step(0.5);
    expect(h.dark).toBe(0);
  });
  it("punishes a stationary player once, and swaps targets even when a pounce misses", () => {
    const { step, players, mark, rolls, h } = arena(true);
    expect(step(1.5)).toBe("bite");
    expect(h.slot).toBe(1);
    expect(step(0.25)).toBeUndefined();
    expect(step(0.7)).toBe("vanish");
    for (let i = 0; i < 140 && h.phase === "stalk"; i++) step(1 / 60);
    expect(h.phase).toBe("feint");
    players[1].x = 3.8;
    expect(step(0.55)).toBe("growl");
    expect(mark).toEqual(players[1]);
    rolls[1] = 0.3;
    expect(step(0.73)).toBe("follow");
    expect(h.phase).toBe("sweep");
    expect(step(0.72)).toBe("miss");
    expect(h.slot).toBe(0);
  });
  it("records the actual target after a feint and finishes the chain before resting", () => {
    const { step, players, h, mark, foe } = arena();
    expect(step(0.92)).toBe("bite");
    expect(step(0.55)).toBe("vanish");
    expect(step(0.96)).toBe("bluff");
    players[0].x = -1;
    expect(step(0.55)).toBe("growl");
    expect(mark.x).toBe(-1);
    expect(step(0.73)).toBe("clip");
    expect(h.phase).toBe("sweep");
    expect(step(0.71)).toBe("bite");
    expect(h.phase).toBe("rest");
    expect(foe.distanceTo(mark)).toBeCloseTo(2.42);
  });
  it("only restores the light after a full dodge, never on a feint or first half of a chain", () => {
    const h = still();
    steal(h, "bite");
    expect(h.stolen).toBe(true);
    for (const k of ["bluff", "growl", "follow", "vanish", "clip"] as const) {
      steal(h, k);
      expect(h.stolen).toBe(true);
    }
    steal(h, "miss");
    expect(h.stolen).toBe(false);
  });
  it("can be interrupted before landing without retaining a pending hit", () => {
    const { h, step } = arena();
    step(0.71);
    opening(h, 2.27, false);
    expect(air(h)).toBe(0);
    expect(step(0.5)).toBeUndefined();
    expect(h.phase).toBe("rest");
    expect(h.dark).toBe(0);
  });
  it("keeps an enraged telegraph, checks both players and validates network state", () => {
    const a = arena(true, true);
    expect(a.h.span).toBeLessThan(0.8);
    expect(a.h.span).toBeGreaterThan(0.6);
    expect(radius(true)).toBeGreaterThan(radius(false));
    a.players[1].copy(a.mark);
    a.rolls[0] = 0.32;
    expect(a.step(1.2)).toBe("bite");
    expect(huntState.parse(JSON.parse(JSON.stringify(a.h)))).toEqual(a.h);
    for (const bad of [
      { slot: 2 },
      { dark: 1.1 },
      { span: 0 },
      { phase: "unknown" },
    ])
      expect(huntState.safeParse({ ...a.h, ...bad }).success).toBe(false);
  });
});
