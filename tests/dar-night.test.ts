import { describe, it, expect } from "vitest";
import { Vector3 } from "three";
import { Stride, envelope } from "../app/dar-night/motion";

describe("Dar Lghoula foot placement", () => {
  it.each([30, 60, 120])(
    "keeps ground contact at a walk and allows flight in a sprint at %i Hz",
    (hz) => {
      const gait = new Stride(),
        p = new Vector3();
      gait.advance(p, 0, 0, 0);
      for (const speed of [1.55, 6.1]) {
        let flight = 0,
          heel = false,
          toe = false;
        for (let i = 0; i < 2 * hz; i++) {
          p.z += speed / hz;
          gait.advance(p, 0, 1 / hz, 0);
          if (i < hz / 2) continue;
          if (gait.feet.every((f) => !f.planted)) flight++;
          for (const f of gait.feet) {
            if (!f.planted) continue;
            heel ||= f.tilt < -0.05;
            toe ||= f.tilt > 0.1;
            expect(Math.abs(f.z)).toBeLessThan(0.41);
          }
        }
        expect(flight > 0).toBe(speed > 2);
        expect(heel && toe).toBe(true);
      }
      for (let i = 0; i < hz; i++) {
        gait.advance(p, 0, 1 / hz, 0);
        expect(gait.feet.some((f) => f.land)).toBe(false);
      }
      for (const f of gait.feet) {
        expect(f.point.z).toBeCloseTo(p.z);
        expect(f.y).toBeCloseTo(0.083);
        expect(f.tilt).toBeCloseTo(0);
      }
    },
  );
  it("resets both feet immediately when moving to a new spawn", () => {
    const gait = new Stride(),
      p = new Vector3();
    for (let i = 0; i < 60; i++) {
      p.x += 0.09;
      gait.advance(p, 0, 1 / 60, 0);
      for (const f of gait.feet)
        expect(f.x * f.side + 0.096).toBeGreaterThan(0);
    }
    gait.advance(p.set(0, 0, 8), Math.PI, 1 / 60, 0);
    for (const f of gait.feet) {
      expect(f.point.z).toBeCloseTo(8);
      expect(f.y).toBeCloseTo(0.083);
      expect(f.land).toBe(false);
    }
  });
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

import {
  contract,
  draw,
  damageFor,
  gifts,
  newRun,
  resolveHit,
  schoolKeys,
} from "../app/dar-night/ritual";
import { words, lengths } from "../app/dar-night/lines";
import { existsSync } from "node:fs";
describe("Courtyard rituals", () => {
  it("offers three distinct schools and never repeats the first gift", () => {
    for (const roll of [0, 0.99]) {
      const choices = draw([], () => roll);
      expect(choices.map((k) => gifts[k].school)).toEqual(schoolKeys);
      for (const owned of choices) {
        const second = draw([owned], () => roll);
        expect(second).not.toContain(owned);
        expect(second.map((k) => gifts[k].school)).toEqual(schoolKeys);
      }
    }
  });
  it("chains the mirror into a lightning strike without recursive shadows", () => {
    const r = newRun();
    r.gifts = ["mirror", "web"];
    r.bound = 1;
    expect(resolveHit(r, true, true, false, false)).toMatchObject({
      echo: true,
      lightning: true,
    });
    expect(resolveHit(r, true, false, false, true)).toMatchObject({
      echo: false,
      lightning: true,
    });
    r.bound = 0;
    expect(resolveHit(r, true, false, false, true).lightning).toBe(false);
  });
  it("ignites on the fifth hit and only detonates on a real charged hit", () => {
    const r = newRun();
    r.gifts = ["coal"];
    expect(resolveHit(r, true, false, true, false).ignite).toBe(true);
    expect(resolveHit(r, true, true, false, false).explode).toBe(false);
    r.fire = 3;
    expect(resolveHit(r, true, false, true, false).explode).toBe(false);
    expect(resolveHit(r, true, true, false, true).explode).toBe(false);
    expect(resolveHit(r, true, true, false, false).explode).toBe(true);
  });
  it("does not copy healing or charge the contract to the next run", () => {
    const r = newRun();
    r.gifts = ["heart"];
    expect(resolveHit(r, true, false, true, false).heal).toBe(7);
    expect(resolveHit(r, true, false, true, true).heal).toBe(0);
    expect(contract(r, 31, true)).toBe(16);
    expect(r.maxHp).toBe(50);
    expect(r.mana).toBe(100);
    expect(damageFor(r, 100, true)).toBe(200);
    expect(newRun()).toMatchObject({
      gifts: [],
      contract: false,
      mana: 25,
      maxHp: 100,
    });
  });
  it("refusing heals without overhealing or granting the damage bonus", () => {
    const r = newRun();
    expect(contract(r, 84, false)).toBe(100);
    expect(r.mana).toBe(25);
    expect(damageFor(r, 100, true)).toBe(100);
    expect(damageFor(r, 100, false)).toBe(20);
  });
  it("has a recording and a subtitle timing for every voiced reaction", () => {
    for (const k of Object.keys(words) as (keyof typeof words)[]) {
      expect(existsSync("public/dar-night/r-" + k + ".mp3")).toBe(true);
      expect(lengths[k]).toBeGreaterThan(1);
    }
  });
});

it("stacks a summoned shadow with a mirror without duplicating taps", () => {
  const r = newRun();
  r.echo = 5;
  r.gifts = ["mirror"];
  expect(resolveHit(r, true, true, false, false).doubleEcho).toBe(true);
  expect(resolveHit(r, false, false, false, false).doubleEcho).toBe(false);
  expect(resolveHit(r, true, true, false, true).doubleEcho).toBe(false);
});
