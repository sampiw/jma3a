import { describe, expect, it } from "vitest";
import { controls, Runner, wallZ } from "../app/paintball/casa/movement";

describe("Casa captain route", () => {
  for (const fps of [30, 60]) {
    it("sprints, stops at the wall and vaults at " + fps + " fps", () => {
      const r = new Runner(),
        input = controls();
      input.forward = 1;
      for (let i = 0; i < 4 * fps; i++) r.step(input, 1 / fps);
      expect(r.z).toBeGreaterThan(wallZ);
      expect(r.canVault).toBe(true);
      input.act = true;
      input.forward = 0;
      for (let i = 0; i < Math.round(fps * 0.4); i++) r.step(input, 1 / fps);
      expect(r.y).toBeGreaterThan(0.78);
      for (let i = 0; i < fps; i++) r.step(input, 1 / fps);
      expect(r.z).toBeLessThan(wallZ - 1);
      expect(r.y).toBe(0);
      expect(r.action).toBe("");
    });
    it("can climb the whole stair and turn back at " + fps + " fps", () => {
      const r = new Runner(),
        input = controls();
      r.x = -4.45;
      r.z = 2.77;
      input.forward = 1;
      for (let i = 0; i < 2 * fps; i++) r.step(input, 1 / fps);
      expect(r.y).toBeCloseTo(2.73);
      input.forward = -1;
      for (let i = 0; i < 2.2 * fps; i++) r.step(input, 1 / fps);
      expect(r.y).toBeCloseTo(0);
    });
  }
  it("requires momentum and spends it when sliding", () => {
    const r = new Runner(),
      input = controls();
    input.act = true;
    r.step(input, 0.02);
    expect(r.action).toBe("");
    input.forward = 1;
    for (let i = 0; i < 30; i++) r.step(input, 0.02);
    input.act = true;
    input.forward = 0;
    r.step(input, 0.02);
    expect(r.action).toBe("slide");
    for (let i = 0; i < 40; i++) r.step(input, 0.02);
    expect(r.speed).toBeLessThan(0.5);
  });
});
