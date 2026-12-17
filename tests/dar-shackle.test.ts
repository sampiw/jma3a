import { it, describe, expect } from "vitest";
import { Vector3 } from "three";
import {
  advanceHook,
  freeHook,
  hookState,
  phase,
  warningRadius,
  jailerId,
} from "../app/dar-night/shackle";
import { plan } from "../app/dar-night/house";
import { readFileSync, existsSync } from "node:fs";

function arena(pair = false) {
  const h = freeHook();
  const foe = new Vector3(0, 0, -45);
  const players = [new Vector3(0, 0, -35)];
  if (pair) players.push(new Vector3(3, 0, -34));
  const mark = players[0].clone(),
    rolls = [0, 0];
  phase(h, "throw", 1.4);
  const step = (dt: number) =>
    advanceHook(h, dt, foe, mark, players, rolls, false);
  return { h, foe, players, rolls, mark, step };
}
describe("Moul Sslasel", () => {
  it("ships a rig with the correct preview seed and all five cues", () => {
    expect(plan(9)[0].guards[0]).toBe(jailerId);
    const asset = readFileSync("public/dar-night/jailer.glb");
    const gltf = JSON.parse(
      asset.toString("utf8", 20, 20 + asset.readUInt32LE(12)),
    );
    const names = gltf.nodes.map((n: { name: string }) => n.name);
    for (const name of [
      "Anvil",
      "Belt",
      "Visor",
      ...["Left", "Right"].flatMap((side) =>
        ["Thigh", "Shin", "Foot", "Shoulder", "Cuff", "Fist"].map(
          (b) => b + side,
        ),
      ),
    ])
      expect(names).toContain(name);
    for (const cue of ["drag", "castiron", "jailer", "snap", "falliron"])
      expect(existsSync("public/dar-night/r-" + cue + ".mp3")).toBe(true);
  });
  it("forecasts a fixed circle, releases once, then leaves an opening after a sidestep", () => {
    const { players, h, mark, step } = arena();
    expect(warningRadius(h)).toBeGreaterThan(1);
    expect(step(1.1)).toBe("release");
    players[0].x += 2;
    expect(mark.x).toBe(0);
    expect(step(0.1)).toBeUndefined();
    expect(step(0.21)).toBe("miss");
    expect(warningRadius(h)).toBe(0);
    step(2);
    expect(h.phase).toBe("miss");
    step(0.3);
    expect(h.phase).toBe("idle");
  });
  it("pulls only the marked player and allows a dash during the pull", () => {
    const { players, h, mark, rolls, step } = arena(true);
    h.slot = 1;
    mark.copy(players[1]);
    const first = players[0].clone();
    expect(step(1.41)).toBe("caught");
    step(0.34);
    expect(players[0]).toEqual(first);
    expect(players[1].distanceTo(mark)).toBeGreaterThan(2);
    rolls[1] = 0.41;
    const at = players[1].clone();
    expect(step(0.14)).toBe("escape");
    expect(players[1]).toEqual(at);
    expect(h.phase).toBe("miss");
    step(2.4);
    expect(h.slot).toBe(0);
  });
  it("gives the victim a second warning and resolves the shared impact once", () => {
    const { foe, h, players, step, mark } = arena(true);
    expect(step(1.5)).toBe("caught");
    expect(step(0.74)).toBe("raise");
    expect(foe.distanceTo(players[0])).toBeCloseTo(2.05);
    expect(mark).toEqual(foe);
    players[1].copy(players[0]);
    expect(step(1.07)).toBe("hit");
    expect(step(0.3)).toBeUndefined();
    step(1.4);
    expect(h.slot).toBe(1);
  });
  it("respects invulnerability on both impacts", () => {
    const a = arena(),
      b = arena();
    a.rolls[0] = 0.2;
    expect(a.step(1.5)).toBe("miss");
    b.step(1.5);
    b.step(0.74);
    b.rolls[0] = 0.25;
    expect(b.step(1.1)).toBe("evaded");
  });
  it("round trips guest timing and restricts slots", () => {
    const { h, step } = arena();
    step(1.5);
    expect(hookState.parse(JSON.parse(JSON.stringify(h)))).toEqual(h);
    expect(hookState.safeParse({ ...h, slot: 2 }).success).toBe(false);
    expect(hookState.safeParse({ ...h, span: 0 }).success).toBe(false);
  });
});
