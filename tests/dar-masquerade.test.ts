import { describe, it, expect } from "vitest";
import { Vector3 } from "three";
import { readFileSync, existsSync } from "node:fs";
import {
  freeMask,
  maskState,
  challenge,
  thiefId,
  brood,
  broodState,
  Echo,
  skitter,
  killBug,
} from "../app/dar-night/masquerade";
import { plan } from "../app/dar-night/house";

describe("The face thief", () => {
  it("includes the articulated mask rig, its preview seed and eight audio assets", () => {
    expect(plan(1)[0].guards[0]).toBe(thiefId);
    const buf = readFileSync("public/dar-night/veil.glb");
    const gltf = JSON.parse(
      buf.toString("utf8", 20, 20 + buf.readUInt32LE(12)),
    );
    const names = gltf.nodes.map((o: { name: string }) => o.name);
    for (const bone of [
      "Oracle",
      "Bodice",
      "Train",
      "Eclipse",
      "Spoil",
      "SleeveWest",
      "SleeveEast",
      "PalmWest",
      "PalmEast",
      "SilkWest",
      "SilkEast",
    ])
      expect(names).toContain(bone);
    for (const key of [
      "veil",
      "fracture",
      "faces",
      "reflection",
      "crawl",
      "pounce",
      "razor",
      "chip",
    ])
      expect(existsSync("public/dar-night/r-" + key + ".mp3")).toBe(true);
  });
  it("imitates movement, a spell and a dodge after the intended delay", () => {
    const m = freeMask(),
      e = new Echo(),
      p = new Vector3(2, 0, 3);
    e.record(0.01, new Vector3(), 0.3, 0.8, 0.7, true);
    e.place(p);
    const source = new Vector3(1, 0, 0);
    e.record(0.28, source, 0.6, 0, 0, false);
    expect(e.imitate(m, p, 0.1)).toBeCloseTo(0.3);
    expect(m).toMatchObject({ roll: 0.8, cast: 0.7, heavy: true });
    source.x = 6;
    e.record(0.45, source, 1, 0, 0, false);
    expect(e.imitate(m, p, 0.1)).toBeCloseTo(0.6);
    expect(m.cast).toBe(0);
    expect(p.x).toBeCloseTo(1 + 2 * Math.exp(-0.032));
  });
  it("only absorbs quick attacks during disguise, caps shards and permits a charged break", () => {
    const m = freeMask();
    expect(challenge(m, false)).toBe("direct");
    m.phase = "copy";
    for (let i = 0; i < 6; i++) expect(challenge(m, false)).toBe("reflect");
    expect(m.shards).toBe(3);
    expect(challenge(m, true)).toBe("shatter");
    expect(maskState.safeParse(m).success).toBe(true);
    expect(maskState.safeParse({ ...m, shards: 4 }).success).toBe(false);
  });
  it("targets both players and limits the pack sent to a guest", () => {
    const pack = brood(0, 0, 3, true);
    expect(pack.map((b) => b.slot)).toEqual([0, 1, 0]);
    expect(broodState.parse(pack)).toEqual(pack);
    expect(broodState.safeParse([...pack, pack[0]]).success).toBe(false);
  });
  it("scouts wait for an opening and mark a fixed landing point", () => {
    for (const result of ["step", "roll", "wait"]) {
      const b = brood(0, 0, 1, false)[0],
        p = new Vector3();
      b.left = 0;
      skitter(b, 0.1, p, false, false, 1);
      expect(b.mode).toBe("stalk");
      expect(skitter(b, 0.01, p, false, true, 1)).toBe("hiss");
      if (result === "step") p.x = 2;
      skitter(b, 0.9, p, false, false, 1);
      expect(b.mode).toBe("leap");
      expect(skitter(b, 0.4, p, result === "roll", false, 1)).toBe(
        result === "wait" ? "bite" : "miss",
      );
      expect(skitter(b, 0.1, p, false, true, 1)).toBeUndefined();
    }
  });
  it("shatters the closest creature in reach only once", () => {
    const pack = brood(0, 0, 3, false),
      p = new Vector3(pack[1].x, 0, pack[1].z);
    expect(killBug(pack, p, 0.5)).toBe(pack[1]);
    expect(killBug(pack, p, 0.5)).toBeUndefined();
    expect(pack.filter((b) => b.mode === "gone")).toHaveLength(1);
  });
});
