import * as T from "three";
import { origin, size } from "./house";
import { clamp, V, pi } from "./art";
import type { actor } from "./actors";
export type Reel = "" | "arrival" | "survived" | "victory" | "taken";
type Cue = { reel: Reel; shot: number; room: number };
const ramp = (x: number, a: number, b: number) =>
  T.MathUtils.smoothstep(x, a, b);
export const duration = (r: Reel) =>
  r === "arrival"
    ? 12
    : r === "survived"
      ? 5.85
      : r === "victory"
        ? 3.68
        : 4.24;

// Work in the plane between the hunter and the player. Keep shots inside
// the courtyard even if a killing blow happens with the player's back to a wall.
export function frameHunt(
  c: Cue,
  eye: T.Vector3,
  look: T.Vector3,
  player: T.Vector3,
  foe: T.Vector3,
  tall: boolean,
) {
  const t = c.shot,
    entering = c.reel === "arrival",
    won = c.reel !== "taken";
  const d = foe.clone().sub(player).setY(0);
  if (d.lengthSq() < 0.001) d.set(0, 0, -1);
  const forward = d.normalize(),
    side = new V(-forward.z, 0, forward.x);
  const base = origin(c.room),
    half = size(c.room);
  if (side.x * player.x + side.z * (player.z - base) > 0) side.negate();
  const at = (p: T.Vector3, dist: number, across: number, height: number) =>
    p
      .clone()
      .addScaledVector(forward, dist)
      .addScaledVector(side, across)
      .setY(height);
  const lens = tall ? 1.28 : 1;
  let pos: T.Vector3, aim: T.Vector3;
  if (entering) {
    const descend = ramp(t, 8.36, 9.23),
      close = ramp(t, 4.58, 7.45),
      pull = ramp(t, 7.5, 8.95);
    const crane = at(
      player,
      -2.36 * lens,
      0.85 + 1.52 * ramp(t, 0, 5),
      1.4 - 1.04 * ramp(t, 0, 4),
    );
    const beast = at(
      foe,
      (-4.32 - 1.95 * pull) * lens,
      0.61 + 1.74 * pull,
      3.97 - 3.31 * ramp(t, 7.55, 9.25),
    );
    pos = crane.lerp(beast, close);
    aim = at(foe, -1, 0, 1.4 + 3.21 * (1 - descend)).lerp(
      at(player, 1, 0, 1.26),
      0.43 * (1 - close),
    );
  } else {
    const drift = ramp(t, 0.1, 2.6),
      turn = ramp(t, 1.1, 2.56);
    pos = at(foe, -3.12 * lens, (2.42 + drift) * lens, 1.13 - 0.65 * drift);
    aim = at(foe, -0.97, 0, 1.3 - 0.64 * drift);
    if (!won) {
      pos = at(player, 0.25 * lens, 3.41 * lens, 0.55 + 0.24 * drift);
      aim = at(player, 0.73, 0, 1.24 - 0.42 * drift);
    } else {
      pos.lerp(
        at(player, 1.95 * lens, (1.63 - 0.41 * drift) * lens, 1.39),
        turn,
      );
      aim.lerp(at(player, 0, 0, 1.25), turn);
    }
  }
  pos.x = clamp(pos.x, -half + 0.24, half - 0.24);
  pos.z = clamp(pos.z, base - 10.24, base + 10.24);
  const blend =
    ramp(t, 0, entering ? 1.45 : 0.42) *
    (1 -
      ramp(t, duration(c.reel) - (entering ? 1.84 : 0.78), duration(c.reel)));
  eye.lerp(pos, blend);
  look.lerp(aim, blend);
}

type Actor = ReturnType<typeof actor>;
export function aftermath(a: Actor, c: Cue, companion = false) {
  const t = c.shot;
  if (!c.reel || c.reel === "arrival") return;
  const lost = c.reel === "taken";
  const w =
    ramp(t, 0.35, 1.94) *
    (lost ? 1 : 1 - ramp(t, duration(c.reel) - 1.15, duration(c.reel)));
  const weary = lost ? 1 : c.reel === "survived" ? 0.59 : 0.19;
  const { hips, spine, head, arms } = a.rig;
  spine.rotation.x += w * weary * (0.55 + 0.08 * Math.sin(7 * t));
  head.rotation.x += w * weary * 0.34;
  hips.position.y -= w * weary * 0.1;
  for (const { upper, arm, side } of arms) {
    if (!lost && side === 1) {
      upper.rotation.x -= w * (companion ? 0.22 : 0.52);
      arm.rotation.x -= w * (0.81 + 0.03 * Math.sin(t * 24));
    }
  }
}

// One pool for the spiralling shadow at the entrance and the returning light.
export function nightAsh(scene: T.Scene) {
  const shape = new T.OctahedronGeometry(1);
  const mat = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const motes = new T.InstancedMesh(shape, mat, 96);
  motes.frustumCulled = false;
  scene.add(motes);
  const o = new T.Object3D(),
    end = new V(),
    mid = new V();
  return (c: Cue, h: Actor, foe: T.Vector3) => {
    const t = c.shot,
      intro = c.reel === "arrival",
      lost = c.reel === "taken";
    motes.visible = !!c.reel;
    if (!motes.visible) return;
    h.palms[1].getWorldPosition(end);
    const down = ramp(t, 8.36, 9.23);
    mat.color.setHex(intro ? 0x24c8cd : lost ? 0xbf160b : 0xffae46);
    mat.opacity = intro
      ? ramp(t, 2.8, 6) * (1 - ramp(t, 9.5, 11))
      : 1 - ramp(t, duration(c.reel) - 1, duration(c.reel));
    for (let i = 0; i < motes.count; i++) {
      const a = i * 2.141 + t * (intro ? 1.6 : 3),
        u = (i * 0.618 + t * 0.33) % 1;
      const path = intro ? 0 : ramp(t - i * 0.009, 0.45, 2.61);
      const r = intro
        ? (1.07 + u * 1.83) * (1 - 0.7 * down)
        : 0.06 + 1.24 * (1 - path);
      mid.copy(foe).setY(intro ? 1.21 + (1 - down) * 3.22 : 1.31);
      if (!intro) mid.lerp(end, lost ? 1 - path : path);
      o.position.copy(mid);
      o.position.x += r * Math.sin(a);
      o.position.y += intro
        ? (u - 0.5) * 4
        : Math.sin(pi * path) * 1.52 + Math.cos(a) * r * 0.74;
      o.position.z += r * Math.cos(a);
      o.rotation.set(0, a, a * 0.37);
      o.scale
        .set(0.012, 0.057, 0.014)
        .multiplyScalar(Math.sin(u * pi) * (1 + 0.5 * (i % 3)));
      o.updateMatrix();
      motes.setMatrixAt(i, o.matrix);
    }
    motes.instanceMatrix.needsUpdate = true;
  };
}

// Reuse the same two strips for every stride. Positions are sampled in
// world space so the wake follows turns without swinging around the ankle.
export function spellStep(scene: T.Scene) {
  const count = 12;
  const paths = [-1, 1].map(() => {
    const geo = new T.BufferGeometry();
    const verts = new T.BufferAttribute(new Float32Array(count * 6), 3);
    geo.setAttribute("position", verts);
    const idx: number[] = [],
      colors: number[] = [];
    for (let j = 0; j < count; j++) {
      const k = j * 2,
        light = (1 - j / count) ** 1.65;
      colors.push(
        light,
        0.61 * light,
        0.15 * light,
        light,
        0.26 * light,
        0.046 * light,
      );
      if (j) idx.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
    geo.setIndex(idx);
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    const strip = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
      }),
    );
    strip.frustumCulled = false;
    scene.add(strip);
    return {
      strip,
      verts,
      points: Array.from({ length: count }, () => new V()),
    };
  });
  let glow = 0,
    delta = 0;
  const prev = new V(),
    pos = new V(),
    step = new V();
  return (a: Actor, dt: number, enabled: boolean) => {
    const dist = prev.distanceTo(a.root.position);
    prev.copy(a.root.position);
    const active = enabled && dist < 1 && dt > 0;
    glow = active
      ? T.MathUtils.damp(glow, ramp(dist / dt, 3.65, 5.9), 14, dt)
      : 0;
    delta += dt;
    const shift = delta >= 1 / 55;
    if (shift) delta %= 1 / 55;
    for (const [i, { verts, strip, points }] of paths.entries()) {
      const f = a.feet[i];
      pos.copy(f.point).setY(f.y + 0.03);
      if (!active || glow < 0.04) {
        for (const v of points) v.copy(pos);
        strip.visible = false;
        continue;
      }
      if (shift)
        for (let j = count - 1; j > 0; j--) points[j].copy(points[j - 1]);
      points[0].copy(pos);
      strip.visible = true;
      strip.material.opacity = glow * 0.87;
      for (const [j, p] of points.entries()) {
        const w = 0.027 * (1 - j / count) * glow;
        step.copy(p);
        step.y += j * j * 0.00097;
        verts.setXYZ(2 * j, step.x, step.y + w, step.z);
        verts.setXYZ(2 * j + 1, step.x + w * f.side, step.y - w, step.z);
      }
      verts.needsUpdate = true;
    }
  };
}
