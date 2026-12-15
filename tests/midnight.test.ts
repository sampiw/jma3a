import { describe, expect, it } from "vitest";
import { Ink, Match, size, type Control } from "@/app/midnight/match";

const controls = (): Control => ({
  dx: 0,
  dz: 0,
  yaw: 0,
  jump: false,
  mega: false,
  held: false,
  aim: null,
});
describe("Midnight rooftop", () => {
  it("counts repainted cells only for their newest owner", () => {
    const ink = new Ink();
    ink.disk(0, 0, 2, 0);
    const n = ink.area[0];
    ink.disk(0, 0, 2, 0);
    expect(ink.area).toEqual([n, 0]);
    ink.disk(0, 0, 2, 1);
    expect(ink.area).toEqual([0, n]);
    expect(ink.team(0, 0)).toBe(1);
  });
  it("lets a double jump splash on landing and a full charge flip a nearby rival", () => {
    const game = new Match(),
      c = controls();
    game.active = true;
    c.jump = true;
    for (let i = 0; i < 20; i++) game.tick(1 / 90, c);
    expect(game.actors[0].y).toBeGreaterThan(1);
    c.jump = true;
    const events: string[] = [];
    game.event = (e) => events.push(e);
    for (let i = 0; i < 10; i++) game.tick(1 / 90, c);
    expect(events).toContain("slam");
    Object.assign(game.actors[2], { x: 3, z: 12, immune: 0, y: 0 });
    c.mega = true;
    game.charge = 100;
    game.tick(1 / 90, c);
    expect(game.actors[2].vy).toBeGreaterThan(0);
    expect(events).toContain("hit");
    expect(game.charge).toBeLessThan(100);
  });
  it("ends in bounds after sixty seconds and freezes the correct score", () => {
    const game = new Match(),
      input = controls();
    input.held = true;
    game.active = true;
    for (let i = 0; i < 5402; i++) {
      input.dx = Math.cos(i * 0.024);
      input.dz = Math.sin(i * 0.024);
      game.tick(1 / 90, input);
    }
    expect(game.over).toBe(true);
    for (const a of game.actors)
      expect(Math.max(Math.abs(a.x), Math.abs(a.z))).toBeLessThan(18);
    const count = [0, 0];
    for (let i = 0; i < size * size; i++) {
      if (game.ink.pixels[i * 4]) count[0]++;
      if (game.ink.pixels[i * 4 + 1]) count[1]++;
    }
    expect(game.ink.area).toEqual(count);
    game.tick(10, input);
    expect(game.ink.area).toEqual(count);
  });
});
