import { describe, it, expect } from "vitest";
import { createRun, step } from "../app/dar-lghoula/engine";
import { idle, type Input, type World } from "../app/dar-lghoula/types";
const tick = (w: World, a: Input = idle(), b: Input = idle(), bot = false) =>
  step(w, [a, b], 1 / 60, bot);
describe("Dar Lghoula", () => {
  it("queues a three-hit finisher and resolves its impact after travel", () => {
    const w = createRun(1, ["noura", "driss"]);
    const a = idle();
    for (let i = 1; i <= 3; i++) {
      a.attack++;
      tick(w, a);
      expect(w.heroes[0].chain).toBe(i);
      expect(w.fx.some((f) => f.kind === (i === 3 ? "surge" : "bolt"))).toBe(
        true,
      );
      for (let t = 0; t < 18; t++) tick(w, a);
    }
    expect(w.fx.some((f) => f.kind === "impact" && f.r > 2)).toBe(true);
  });
  it("charges while held and releases a single heavy blast", () => {
    const w = createRun(2, ["noura", "driss"]),
      a = idle();
    a.held = true;
    for (let t = 0; t < 50; t++) tick(w, a);
    expect(w.heroes[0].charge).toBe(1);
    a.held = false;
    a.attack = 1;
    a.charged = true;
    tick(w, a);
    expect(w.fx.filter((f) => f.kind === "surge")).toHaveLength(1);
    for (let t = 0; t < 10; t++) tick(w, a);
    expect(w.fx.some((f) => f.kind === "impact" && f.r > 3)).toBe(true);
  });
  it("casts each hero's distinct second spell once per cooldown", () => {
    for (const leader of ["noura", "driss", "hiba"] as const) {
      const w = createRun(34, [leader, "driss"]),
        a = idle();
      w.heroes[0].hp = 50;
      for (let i = 0; i < 46; i++) {
        a.special++;
        tick(w, a);
      }
      const kind = { noura: "vortex", driss: "meteor", hiba: "ward" }[leader];
      expect(w.fx.filter((f) => f.kind === kind)).toHaveLength(1);
      expect(w.heroes[0].specialCd).toBeGreaterThan(10);
      if (leader === "hiba") expect(w.heroes[0].hp).toBeGreaterThan(50);
      if (leader === "driss")
        expect(w.fx.some((f) => f.kind === "impact")).toBe(true);
    }
  });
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
