import * as T from "three";
import motion from "../../rak-bayn/motion.json";
import { Runner, stepHeight, clamp, wallZ } from "./movement";
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const down = v(0, -1),
  axis = v(),
  front = v(0, 0, -1);
function aim(b: T.Bone, p: T.Vector3, q: T.Vector3, length: number) {
  b.position.copy(p);
  axis.subVectors(q, p);
  b.scale.y = clamp(axis.length() / length, 0.85, 1.15);
  b.quaternion.setFromUnitVectors(down, axis.normalize());
}
function hinge(
  a: T.Vector3,
  b: T.Vector3,
  l1: number,
  l2: number,
  pole: T.Vector3,
) {
  const d = axis.subVectors(b, a),
    r = Math.max(0.001, d.length());
  d.normalize();
  const along = (r * r + l1 * l1 - l2 * l2) / (2 * r);
  pole.addScaledVector(d, -pole.dot(d)).normalize();
  return pole
    .multiplyScalar(Math.sqrt(Math.max(0.0001, l1 * l1 - along * along)))
    .addScaledVector(d, along)
    .add(a);
}
function sample(frames: number[][], phase: number, k: number) {
  const f = (phase % 1) * frames.length,
    i = Math.floor(f);
  return T.MathUtils.lerp(
    frames[i][k],
    frames[(i + 1) % frames.length][k],
    f - i,
  );
}
export function rig(model: T.Group) {
  const all = [
    "pelvis",
    "spine",
    "head",
    ...["L", "R"].flatMap((s) =>
      ["shoulder", "elbow", "wrist", "hip", "knee", "foot"].map((n) => s + n),
    ),
  ].map((n) => model.getObjectByName(n) as T.Bone);
  model.traverse((o) => {
    if (o instanceof T.SkinnedMesh) {
      o.frustumCulled = false;
      o.castShadow = true;
      o.material.side = T.FrontSide;
      if (o.material.map) o.material.map.anisotropy = 4;
    }
  });
  const joints = Array.from({ length: 17 }, () => v());
  let gait = 0;
  return (r: Runner, dt: number) => {
    model.position.set(r.x, r.y, r.z);
    model.rotation.y = -r.face;
    const time = r.elapsed,
      action = r.progress;
    const arc = Math.sin(action * Math.PI),
      vault = r.action === "vault" ? arc : 0,
      slide = r.action === "slide" ? Math.min(1, arc * 2.2) : 0;
    gait = T.MathUtils.damp(gait, r.speed, 17, dt);
    const walk = clamp(gait / 0.98, 0, 1) * (1 - slide) * (1 - vault),
      run = clamp((gait - 1.75) / 2.4, 0, 1);
    for (let i = 0; i < 17; i++)
      for (let j = 0; j < 3; j++) {
        const k = i * 3 + j;
        joints[i].setComponent(
          j,
          T.MathUtils.lerp(
            sample(motion.Idle, time * 0.51, k),
            T.MathUtils.lerp(
              sample(motion.Walk, r.phase, k),
              sample(motion.Run, r.phase, k),
              run,
            ),
            walk,
          ),
        );
      }
    const [hip, neck] = joints;
    hip.y = Math.min(0.992, hip.y) - slide * 0.602 - vault * 0.19;
    hip.x += 0.135 * vault;
    const [base, body, head] = all;
    const twist = Math.atan2(joints[3].z - joints[10].z, 0.43);
    base.position.copy(hip);
    base.rotation.set(0, -twist * 0.5, 0);
    body.position.copy(hip).y += 0.02;
    body.rotation.set(
      0.06 +
        run * 0.21 +
        0.54 * vault -
        0.34 * slide +
        0.02 * Math.sin(time * 3),
      twist * 0.61,
      -r.lean + 0.33 * vault,
      "YXZ",
    );
    neck
      .copy(body.position)
      .add(v(0, 0.54, 0).applyQuaternion(body.quaternion));
    head.position.copy(neck);
    head.rotation.set(
      0.01 +
        run * 0.06 +
        0.14 * vault -
        0.08 * slide +
        0.024 * Math.cos(time * 1.8),
      0.1 * Math.sin(time * 1.7) * (1 - run) + (r.look ? -0.19 : 0),
      -r.lean * 0.5 + 0.04 * vault,
    );
    for (const side of [-1, 1]) {
      const i = side < 0 ? 3 : 10,
        b = side < 0 ? 3 : 9;
      const shoulder = v(0.224 * side, 0.42, 0)
        .applyQuaternion(body.quaternion)
        .add(body.position);
      const elbow = joints[i + 1],
        wrist = joints[i + 2];
      elbow.x = side * Math.max(0.274, Math.abs(elbow.x));
      wrist.x = side * Math.max(0.246, Math.abs(wrist.x));
      wrist.lerp(v(side * 0.276, 0.864, -0.085 + side * 0.042), 1 - walk);
      wrist.lerp(
        v(0.35 * side, side > 0 ? 0.25 : 0.68, side > 0 ? 0.2 : -0.32),
        slide,
      );
      if (r.action === "vault") {
        const reach =
          T.MathUtils.smoothstep(action, 0.04, 0.36) *
          (1 - T.MathUtils.smoothstep(action, 0.6, 0.95));
        const palm = v(-0.31, 1.035 - r.y, (wallZ - r.z) * -r.direction);
        wrist.lerp(side < 0 ? palm : v(0.59, 1.18, -0.38), reach);
      }
      const len = axis.subVectors(wrist, shoulder).length();
      if (len > 0.585) wrist.copy(shoulder).addScaledVector(axis, 0.585 / len);
      const armPole = v(side * 0.34, 0, 1);
      elbow.copy(hinge(shoulder, wrist, 0.3, 0.26, armPole));
      aim(all[b], shoulder, elbow, 0.3);
      aim(all[b + 1], elbow, wrist, 0.26);
      all[b + 2].position.copy(wrist);
      all[b + 2].quaternion.copy(all[b + 1].quaternion);
      if (side < 0 && vault > 0.65) all[b + 2].rotation.set(0.45, 0, 0);
      const leg = v(0.095 * side, -0.04, 0)
        .applyQuaternion(base.quaternion)
        .add(hip);
      const foot = joints[i + 5],
        toe = joints[i + 6];
      const tilt = clamp((toe.y - foot.y + 0.119) * 5, -1.31, 0.42) * walk;
      foot.lerp(v(side * 0.147, 0.112, side * 0.075), 1 - walk);
      foot.y -= 0.022 * walk;
      foot.lerp(v(0.29 * side, 0.11, side > 0 ? -0.71 : -0.12), slide);
      foot.lerp(v(0.38 + (side + 1) * 0.092, 0.32, side * 0.22 - 0.095), vault);
      const ground = stepHeight(
        r.x + Math.cos(r.face) * foot.x - Math.sin(r.face) * foot.z,
        r.z + Math.sin(r.face) * foot.x + Math.cos(r.face) * foot.z,
      );
      if (r.x < -3.55 && r.z < 2.5 && r.z > -5.6)
        foot.y += clamp(ground - r.y, -0.14, 0.16);
      const knee = hinge(
        leg,
        foot,
        0.405,
        0.418,
        front.clone().set(side * 0.1 + vault * 0.88, -0.05, -1),
      );
      aim(all[b + 3], leg, knee, 0.405);
      aim(all[b + 4], knee, foot, 0.418);
      all[b + 5].position.copy(foot);
      all[b + 5].rotation.set(
        tilt + slide * 0.3 - vault * 0.47,
        -side * 0.084,
        0,
      );
    }
  };
}
