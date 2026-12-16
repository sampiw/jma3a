import { describe, it, expect } from "vitest";
import { createRun, step } from "../app/dar-lghoula/engine";
import { idle, type Input, type World } from "../app/dar-lghoula/types";
const tick = (w: World, a: Input = idle(), b: Input = idle(), bot = false) =>
  step(w, [a, b], 1 / 60, bot);
describe("Dar Lghoula", () => {
  it("leaves a three-second shadow and only a teammate can trigger it", () => {
    const w = createRun(11, ["noura", "driss"]);
    const a = { ...idle(), dash: 1, x: -1 };
    tick(w, a);
    expect(w.shades).toHaveLength(1);
    const s = w.shades[0];
    Object.assign(w.heroes[0], { x: s.x, y: s.y });
    tick(w, a);
    expect(w.combos).toBe(0);
    Object.assign(w.heroes[1], { x: s.x, y: s.y });
    tick(w, a);
    expect(w.combos).toBe(1);
    expect(w.shades).toHaveLength(0);
    expect(w.fx.some((f) => f.kind === "burst")).toBe(true);
  });
  it("applies one cast per input edge, even if the button is held", () => {
    const w = createRun(5, ["hiba", "driss"]);
    for (let i = 0; i < 420; i++) tick(w, { ...idle(), skill: 1, dash: 1 });
    expect(w.heroes[0].skillCd).toBe(0);
    expect(w.shades).toHaveLength(0);
  });
  it("waits for a shared vote and resolves disagreement at timeout", () => {
    const w = createRun(33, ["noura", "hiba"]);
    w.phase = "draft";
    w.draftLeft = 2;
    w.choices = [1, 2, 0];
    for (let i = 0; i < 60; i++)
      tick(w, { ...idle(), pick: 0 }, { ...idle(), pick: 1 });
    expect(w.phase).toBe("draft");
    for (let i = 0; i < 70; i++)
      tick(w, { ...idle(), pick: 0 }, { ...idle(), pick: 1 });
    expect(w.phase).toBe("play");
    expect([1, 2]).toContain(w.relic);
  });
  it("ends in defeat when both heroes fall", () => {
    const w = createRun(7, ["driss", "noura"]);
    for (let i = 0; i < 60 * 240 && w.phase !== "loss"; i++) tick(w);
    expect(w.phase).toBe("loss");
  });
  it("can finish a full three-wave run alongside the companion", () => {
    let wins = 0;
    for (let n = 1; n <= 6; n++) {
      const w = createRun(n, ["noura", "driss"]);
      const a = idle();
      for (
        let i = 0;
        i < 60 * 160 && w.phase !== "loss" && w.phase !== "win";
        i++
      ) {
        a.x = Math.cos(w.t * 1.46);
        a.y = Math.sin(w.t * 1.46);
        if (i % 155 === 0) a.dash++;
        if (i % 370 === 0) a.skill++;
        a.pick = w.phase === "draft" ? 0 : -1;
        tick(w, a, idle(), true);
      }
      if (w.phase === "win") {
        wins++;
        expect(w.kills).toBe(25);
        expect(w.combos).toBeGreaterThan(0);
      }
    }
    expect(wins).toBeGreaterThan(0);
  });
});
