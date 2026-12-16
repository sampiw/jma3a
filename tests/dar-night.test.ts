import { describe, it, expect } from "vitest";
import { Vector3 } from "three";
import { Stride, envelope } from "../app/dar-night/motion";

describe("Dar Lghoula foot placement", () => {
  it.each([30, 60, 120])(
    "plants each supporting foot through the stride at %i Hz",
    (hz) => {
      const gait = new Stride(),
        p = new Vector3(0, 0, 7);
      gait.advance(p, 0, 0, 0);
      const events: number[] = [];
      for (let i = 0; i < hz * 3; i++) {
        const last = gait.feet.map((f) => (f.planted ? f.point.clone() : null));
        p.z += 5.6 / hz;
        gait.advance(p, 0, 1 / hz, 0);
        gait.feet.forEach((f, j) => {
          if (f.land) events.push(f.side);
          if (f.planted && last[j])
            expect(last[j]!.distanceTo(f.point)).toBeLessThan(1e-6);
          expect(f.y).toBeGreaterThanOrEqual(0.082);
          expect(Math.abs(f.z)).toBeLessThan(0.51);
        });
      }
      expect(events.length).toBeGreaterThan(8);
      for (let i = 1; i < events.length; i++)
        expect(events[i]).not.toBe(events[i - 1]);
    },
  );
  it("settles after reversing and does not play steps while dodging", () => {
    const p = new Vector3(),
      gait = new Stride();
    for (let i = 0; i < 180; i++) {
      p.x += i < 60 ? 0.044 : i < 120 ? -0.044 : 0;
      const dodge = i > 75 && i < 88 ? 0.7 : 0;
      gait.advance(p, Math.PI, 1 / 60, dodge);
      if (dodge) expect(gait.feet.some((f) => f.land)).toBe(false);
    }
    expect(gait.speed).toBeLessThan(0.01);
    for (const f of gait.feet) expect(f.y).toBeCloseTo(0.083);
  });
  it("raises and relaxes the casting arm around the release", () => {
    const cast = (phase: number) => envelope(phase, 0.115, 0.318, 0.405, 0.91);
    expect([cast(0), cast(0.36), cast(1)]).toEqual([0, 1, 0]);
    expect(cast(0.27)).toBeGreaterThan(0.8);
  });
});
