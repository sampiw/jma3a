import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mesh, v, tau } from "../midnight/art";
import { clamp } from "../midnight/match";
import motion from "./motion.json";
import { ground, type Pose } from "./play";

const up = v(0, 1, 0);
const gold = 0xffbc48,
  dark = 0x171328,
  white = 0xffedd7;
export const pigments = [0x16faff, 0xff1555];
const sphere = new T.SphereGeometry(1, 12, 9),
  box = new T.BoxGeometry();
function oval(
  group: T.Group,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h = w,
  d = w,
) {
  return mesh(
    sphere,
    new T.MeshBasicMaterial({ color: c }),
    group,
    x,
    y,
    z,
    w,
    h,
    d,
  );
}
function band(
  group: T.Group,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  return mesh(
    box,
    new T.MeshBasicMaterial({ color: c }),
    group,
    x,
    y,
    z,
    w,
    h,
    d,
  );
}
// Lathed fabric profiles include raised seams, rolled cuffs and ribbing.
function fabric(g: T.Group, c: number, profile: number[][], depth = 1) {
  const geo = new T.LatheGeometry(
    profile.map(([h, r]) => new T.Vector2(r, h)),
    16,
  );
  mesh(geo, new T.MeshBasicMaterial({ color: c }), g, 0, 0, 0, 1, 1, depth);
}
function bake(g: T.Group) {
  const bits = g.children.map((o) => {
    const m = o as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
    m.updateMatrix();
    const geo = m.geometry.clone().applyMatrix4(m.matrix);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3)
      m.material.color.toArray(colors, i);
    geo.setAttribute("color", new T.BufferAttribute(colors, 3));
    m.material.dispose();
    return geo;
  });
  const geo = mergeGeometries(bits);
  bits.forEach((b) => b.dispose());
  return geo;
}
function model(female: boolean) {
  const skin = female ? 0xca7957 : 0xab593c,
    coat = female ? 0xff960a : 0xc31133,
    trim = female ? 0xffca30 : 0x620f25,
    denim = female ? 0x254174 : 0x151829;
  const hair = 0x150e1c;
  const head = new T.Group(),
    body = new T.Group(),
    arm = new T.Group(),
    sleeve = new T.Group(),
    leg = new T.Group(),
    shin = new T.Group(),
    shoe = new T.Group();
  oval(head, skin, 0, 0.083, 0, 0.115, 0.151, 0.12);
  oval(head, skin, 0, 0.028, -0.037, 0.095, 0.095, 0.093);
  oval(head, skin, 0, 0.049, -0.131, 0.022, 0.031, 0.022);
  oval(head, 0x863c33, 0, 0.002, -0.126, 0.034, 0.008, 0.007);
  oval(head, hair, 0, 0.133, 0.032, 0.125, 0.131, 0.12);
  for (const s of [-1, 1]) {
    oval(head, skin, 0.111 * s, 0.053, 0.008, 0.026, 0.041, 0.021);
    oval(head, white, 0.046 * s, 0.078, -0.113, 0.024, 0.011, 0.01);
    oval(head, dark, 0.045 * s, 0.078, -0.122, 0.01, 0.011, 0.006);
    oval(head, hair, 0.046 * s, 0.104, -0.112, 0.033, 0.007, 0.009).rotation.z =
      s * -0.14;
    if (female)
      mesh(
        new T.TorusGeometry(0.038, 0.005, 5, 14),
        new T.MeshBasicMaterial({ color: gold }),
        head,
        s * 0.128,
        -0.007,
        0,
      ).rotation.y = 1;
  }
  if (female) {
    oval(head, hair, 0, 0.246, 0.08, 0.096, 0.102, 0.099);
    oval(head, gold, 0, 0.185, 0.063, 0.087, 0.018, 0.084);
  } else {
    oval(head, 0x291825, 0, 0.007, -0.002, 0.107, 0.088, 0.115);
    oval(head, skin, 0, 0.044, -0.055, 0.096, 0.076, 0.079);
  }
  for (let i = 0; i < (female ? 22 : 50); i++) {
    const r = 0.117 * Math.sqrt(i / 50),
      a = i * 2.4;
    oval(
      head,
      hair,
      Math.sin(a) * r,
      0.244 - r * 0.61 + 0.013 * Math.sin(9 * a),
      Math.cos(a) * r,
      0.039,
      0.044,
      0.041,
    );
  }
  fabric(body, skin, [
    [0.36, 0.078],
    [0.54, 0.071],
  ]);
  fabric(
    body,
    coat,
    [
      [-0.06, 0.147],
      [0.007, 0.185],
      [0.035, 0.184],
      [0.062, 0.207],
      [0.104, 0.19],
      [0.142, 0.202],
      [0.23, 0.194],
      [0.303, 0.227],
      [0.38, 0.222],
      [0.43, 0.17],
      [0.45, 0.09],
    ],
    0.74,
  );
  fabric(
    body,
    trim,
    [
      [0.01, 0.19],
      [0.066, 0.194],
      [0.07, 0.187],
    ],
    0.77,
  );
  for (const y of [0.022, 0.049])
    fabric(
      body,
      gold,
      [
        [y, 0.195],
        [y + 0.008, 0.195],
      ],
      0.77,
    );
  fabric(
    body,
    trim,
    [
      [0.406, 0.14],
      [0.437, 0.128],
      [0.45, 0.133],
      [0.482, 0.119],
      [0.481, 0.087],
    ],
    0.95,
  );
  fabric(
    body,
    gold,
    [
      [0.461, 0.127],
      [0.47, 0.126],
    ],
    0.95,
  );
  band(body, gold, 0, 0.229, -0.151, 0.009, 0.369, 0.023);
  // Embroidered eight-pointed star on the jacket back.
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8 + j * 0.3927,
        r = [0.084, 0.066, 0.048, 0.026][j];
      band(
        body,
        [gold, trim, white, coat][j],
        Math.sin(a) * r,
        0.282 + Math.cos(a) * r,
        0.17 + j * 0.002,
        r * 0.84,
        r * 0.84,
        0.005,
      ).rotation.z = -a + Math.PI * 0.25;
    }
  if (!female) {
    band(body, 0x271827, 0.006, 0.243, 0.184, 0.039, 0.5, 0.013).rotation.z =
      0.62;
    oval(body, dark, 0.116, 0.103, 0.165, 0.128, 0.078, 0.055).rotation.z =
      -0.18;
    band(body, gold, 0.12, 0.134, 0.216, 0.17, 0.007, 0.009).rotation.z = -0.18;
  }
  fabric(arm, coat, [
    [-0.32, 0.005],
    [-0.2, 0.073],
    [0, 0.097],
    [0.44, 0.095],
    [0.59, 0.102],
    [0.68, 0.087],
    [0.91, 0.089],
    [1.12, 0.075],
    [1.26, 0.001],
  ]);
  fabric(arm, trim, [
    [0.44, 0.098],
    [0.52, 0.097],
  ]);
  fabric(arm, gold, [
    [0.46, 0.099],
    [0.49, 0.098],
  ]);
  fabric(sleeve, coat, [
    [-0.14, 0.055],
    [0.15, 0.087],
    [0.3, 0.083],
    [0.37, 0.089],
    [0.72, 0.071],
    [0.8, 0.078],
    [0.89, 0.064],
  ]);
  fabric(sleeve, trim, [
    [0.86, 0.064],
    [1.03, 0.055],
  ]);
  fabric(sleeve, gold, [
    [0.94, 0.062],
    [0.97, 0.061],
  ]);
  oval(sleeve, skin, 0, 1.19, 0, 0.045, 0.232, 0.054);
  oval(sleeve, skin, 0.025, 1.16, 0.036, 0.028, 0.15, 0.03);
  fabric(leg, denim, [
    [-0.18, 0.002],
    [-0.08, 0.104],
    [0.25, 0.113],
    [0.61, 0.093],
    [0.77, 0.094],
    [0.94, 0.079],
    [1.04, 0.086],
    [1.18, 0.002],
  ]);
  fabric(shin, denim, [
    [-0.16, 0.002],
    [-0.04, 0.087],
    [0.21, 0.089],
    [0.67, 0.066],
    [0.73, 0.077],
    [0.78, 0.066],
    [0.86, 0.072],
    [0.92, 0.061],
  ]);
  fabric(shin, white, [
    [0.91, 0.058],
    [1.1, 0.052],
  ]);
  oval(shoe, white, 0, -0.037, -0.054, 0.075, 0.09, 0.142);
  oval(shoe, white, 0, -0.067, -0.118, 0.084, 0.056, 0.119);
  oval(shoe, 0xe7cdb5, 0, -0.098, -0.076, 0.087, 0.031, 0.172);
  band(shoe, trim, 0, -0.046, -0.059, 0.154, 0.024, 0.043).rotation.x = -0.44;
  return [body, head, arm, sleeve, leg, shin, shoe].map(bake);
}
const sample = (frames: number[][], phase: number, k: number) => {
  const n = (phase % 1) * frames.length,
    i = Math.floor(n);
  return T.MathUtils.lerp(
    frames[i][k],
    frames[(i + 1) % frames.length][k],
    n - i,
  );
};
export function cast(scene: T.Scene, map: T.Texture) {
  const models = [model(false), model(true)],
    mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  function actor(female: boolean) {
    const [torso, face, arm, sleeve, leg, shin, shoe] = models[+female];
    const root = new T.Group();
    scene.add(root);
    const part = (geo: T.BufferGeometry) => mesh(geo, mat, root, 0, 0, 0);
    const body = part(torso),
      head = part(face);
    const limbs = [0, 1].map(() => [arm, sleeve, leg, shin, shoe].map(part));
    const shadow = mesh(
      new T.PlaneGeometry(2, 1.48),
      new T.MeshBasicMaterial({
        map,
        color: 0x050119,
        opacity: 0.94,
        transparent: true,
        depthWrite: false,
      }),
      scene,
      0,
      0,
      0,
    );
    shadow.rotation.x = -Math.PI / 2;
    const glass = mesh(
      new T.CylinderGeometry(0.04, 0.03, 0.12, 12),
      new T.MeshStandardMaterial({ color: 0xce5b12, metalness: 0.35 }),
      root,
      0,
      0,
      0,
    );
    mesh(
      new T.TorusGeometry(0.04, 0.004, 4, 15),
      new T.MeshBasicMaterial({ color: gold }),
      glass,
      0,
      0.06,
      0,
    ).rotation.x = 1.57;
    const cuff = mesh(
      sphere,
      new T.MeshBasicMaterial(),
      root,
      0,
      0,
      0,
      0.083,
      0.078,
      0.08,
    );
    const stain = mesh(
      sphere,
      new T.MeshBasicMaterial(),
      body,
      0,
      0.253,
      0.182,
      0.132,
      0.121,
      0.017,
    );
    for (let i = 0; i < 8; i++)
      mesh(
        sphere,
        stain.material,
        stain,
        Math.cos(i * 4),
        Math.sin(i * 4),
        0,
        0.14 + (i % 3) * 0.1,
        0.4,
        0.76,
      );
    const joints = Array.from({ length: 17 }, () => v()),
      axis = v();
    function connect(piece: T.Mesh, a: T.Vector3, b: T.Vector3) {
      piece.position.copy(a);
      axis.subVectors(b, a);
      piece.scale.y = axis.length();
      piece.quaternion.setFromUnitVectors(up, axis.normalize());
    }
    let phase = 0,
      speed = 0,
      sip = 0,
      throwTime = -20,
      tagTime = -20;
    return {
      root,
      paint(t: number, c: number) {
        throwTime = t;
        (cuff.material as T.MeshBasicMaterial).color.setHex(pigments[c]);
      },
      tag(t: number, c: number) {
        tagTime = t;
        (stain.material as T.MeshBasicMaterial).color.setHex(pigments[c]);
      },
      update(p: Pose, t: number, dt: number) {
        root.position.set(p.x, p.y, p.z);
        root.rotation.y = -p.a;
        shadow.position.set(p.x, ground(p.x, p.z) + 0.015, p.z);
        shadow.visible = root.visible;
        if (!root.visible) return;
        speed = T.MathUtils.damp(speed, p.s, 14, dt);
        sip = T.MathUtils.damp(sip, +p.tea, 10, dt);
        const walk = clamp(speed / 0.98, 0, 1),
          run = clamp((speed - 1.75) / 2, 0, 1);
        phase += (dt * speed) / (1.53 + 1.73 * run);
        const blend = p.jump ? 1 : walk;
        for (let i = 0; i < 17; i++) {
          for (let j = 0; j < 3; j++) {
            const k = i * 3 + j;
            const value = T.MathUtils.lerp(
              sample(motion.Idle, t * 0.51, k),
              T.MathUtils.lerp(
                sample(motion.Walk, phase, k),
                sample(motion.Run, p.jump ? 0.06 : phase, k),
                p.jump ? 1 : run,
              ),
              blend,
            );
            joints[i].setComponent(j, value);
          }
        }
        // Narrow relaxed stance for café idles. Preserve the sampled walking strides.
        const rest = 1 - blend;
        for (const side of [-1, 1]) {
          const i = side < 0 ? 3 : 10;
          joints[i + 4].lerp(
            axis.set(side * 0.111, 0.536, -0.044 + side * 0.055),
            rest,
          );
          joints[i + 5].lerp(axis.set(side * 0.134, 0.13, side * 0.073), rest);
          joints[i + 6].lerp(
            axis.set(side * 0.157, 0.011, side * 0.073 - 0.151),
            rest,
          );
        }
        const [hips, neck, skull] = joints;
        const hit = Math.max(0, 1 - (t - tagTime) * 2),
          send = Math.max(0, 1 - (t - throwTime) * 2.6);
        body.position.copy(hips);
        body.quaternion.setFromUnitVectors(
          up,
          axis.subVectors(neck, hips).normalize(),
        );
        body.rotateY(Math.atan2(joints[3].z - joints[10].z, 0.4) * 0.48);
        body.rotateX(hit * 0.32);
        head.position.copy(skull);
        head.rotation.set(
          hit * 0.32 + sip * 0.12,
          Math.sin(t * 1.4 + p.z) * (0.15 - walk * 0.11),
          hit * -0.2,
        );
        joints[11].lerp(axis.set(0.287, 1.16, -0.17), sip);
        joints[12].lerp(
          axis.set(0.085, 1.414 + 0.041 * Math.sin(t * 3), -0.246),
          sip,
        );
        joints[11].lerp(axis.set(0.39, 1.398, -0.2), send);
        joints[12].lerp(axis.set(0.31, 1.531, -0.474), send);
        glass.visible = sip > 0.15;
        glass.position.copy(joints[12]);
        glass.position.y += 0.045;
        cuff.visible = t - throwTime < 8;
        cuff.position.copy(joints[12]).lerp(joints[11], 0.27);
        stain.visible = t - tagTime < 14;
        limbs.forEach(([upper, lower, thigh, calf, foot], s) => {
          const i = 3 + s * 7;
          connect(upper, joints[i], joints[i + 1]);
          connect(lower, joints[i + 1], joints[i + 2]);
          connect(thigh, joints[i + 3], joints[i + 4]);
          connect(calf, joints[i + 4], joints[i + 5]);
          foot.position.copy(joints[i + 5]);
          foot.rotation.x = clamp(
            (joints[i + 6].y - foot.position.y + 0.119) * 5,
            -1.25,
            0.48,
          );
        });
      },
    };
  }
  return actor;
}
