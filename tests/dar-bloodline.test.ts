import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { actor } from "../app/dar-night/actors";
import { bloodline } from "../app/dar-night/bloodline";

// Load the actual game geometry without a browser image decoder.
async function rig() {
  const bytes = readFileSync("public/dar-night/oath.glb");
  const end = 20 + bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.toString("utf8", 20, end));
  json.materials = [{}];
  delete json.textures;
  delete json.images;
  bytes.fill(32, 20, end);
  bytes.write(JSON.stringify(json), 20);
  return (await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, "")).scene;
}

describe("Blood Oath character", () => {
  it("leans into a sprint and stays visible through forward and backward shoulder rolls", async () => {
    const player = actor(new T.Scene(), new T.Texture(), new T.Texture());
    const update = bloodline(await rig())(player, "hero");
    const root = player.root;
    const body = root.getObjectByName("Noura / hero")!;
    const cloud = root.getObjectByName("Shadow step") as T.Points;
    const light = root.getObjectByName("Idle wisp")!;
    const dt = 1 / 30;
    const tick = (roll = 0) => {
      player.animate(1, dt, roll, 0, 0, 0, 0);
      update(dt);
    };
    const bone = (name: string) =>
      root.getObjectByName(name)!.getWorldPosition(new T.Vector3());
    for (let i = 0; i < 30; i++) tick();
    expect(light.visible).toBe(true);
    expect(bone("RightHand").y).toBeGreaterThan(bone("LeftHand").y + .15);
    let minHip = Infinity, support = 0;
    for (let i = 0; i < 40; i++) {
      root.position.z += 6.1 * dt;
      tick();
      if (i < 9) continue;
      minHip = Math.min(minHip, bone("Hips").y);
      expect(bone("neck").z - bone("Hips").z).toBeGreaterThan(.14);
      if (player.motion.cycle < .45) {
        support++;
        expect(bone("RightFoot").z).toBeGreaterThan(bone("LeftFoot").z);
        expect(bone("LeftHand").z).toBeGreaterThan(bone("RightHand").z);
      }
    }
    expect(support).toBeGreaterThan(0);
    expect(minHip).toBeGreaterThan(.81);
    expect(light.visible).toBe(false);
    for (const direction of [1, -1]) {
      for (let i=1; i<12; i++) {
        root.position.z += direction*.3;
        const position = root.position.clone();
        tick(1-i/12);
        expect(root.position).toEqual(position);
        expect(body.visible).toBe(true);
        expect(cloud.visible).toBe(true);
        expect(bone("Head").y).toBeGreaterThan(.10);
        if (i===4) expect((bone("Head").z-bone("Hips").z)*direction).toBeGreaterThan(.1);
        if (i===6) expect(bone("Head").y).toBeLessThan(bone("Hips").y);
      }
      expect(cloud.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
      for (let i = 0; i < 10; i++) tick();
      expect(cloud.visible).toBe(false);
      expect(bone("Head").y).toBeGreaterThan(1.3);
      expect(root.userData.tuck).toBe(0);
    }
  });

  it("keeps magic on the animated hands through turns and shares no cloth or pose state", async () => {
    const scene = new T.Scene(), tex = new T.Texture();
    const fit = bloodline(await rig());
    const a = actor(scene, tex, tex), b = actor(scene, tex, tex);
    const move = fit(a, "hero"), copy = fit(b, "mirror");
    const cape = (root: T.Group) =>
      (root.getObjectByName("Nape cape")!.children[0] as T.Mesh).geometry.attributes.position;
    const dt = 1 / 30;
    b.animate(0, dt, 0, 0, 0, 0, 0);
    copy(dt);
    const initial = cape(b.root).array.slice();
    expect(a.rig.hips.visible).toBe(false);
    expect(a.feet[0].point).not.toBe(a.motion.feet[0].point);
    for (const angle of [0, Math.PI / 2, -Math.PI]) {
      a.root.position.set(2, 0, -39);
      a.root.rotation.y = angle;
      a.reset();
      for (const combo of [1, 2, 3, 4, 5]) {
        a.animate(1, dt, 0, .34, 0, 0, 0, combo);
        move(dt);
        const i = combo % 2 === 0 ? 1 : 0;
        const socket = a.palms[i];
        expect(socket.parent!.name).toBe(i ? "LeftHand" : "RightHand");
        const local = a.root.worldToLocal(socket.getWorldPosition(new T.Vector3()));
        expect(local.z).toBeGreaterThan(.32);
        expect(local.y).toBeGreaterThan(.9);
        expect(a.rig.arms[i].aura.parent).toBe(socket);
      }
    }
    for (let i = 0; i < 12; i++) {
      a.root.position.z -= .18;
      a.animate(2, dt, i / 12, 0, 0, 0, 0);
      move(dt);
    }
    expect(cape(a.root).array.every(Number.isFinite)).toBe(true);
    expect(cape(b.root).array).toEqual(initial);
    expect(cape(a.root).array).not.toEqual(initial);
    expect(a.feet.every(f => f.point.distanceTo(a.root.position) < 1)).toBe(true);
  });
});
