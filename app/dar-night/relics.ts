import * as T from "three";
import { group, mesh, box, ball, solid, lit, V, pi, batch, tile } from "./art";

export const ease = (x: number) => {
  const a = Math.min(1, Math.max(0, x));
  return a * a * (3 - 2 * a);
};
// Both chapters run this animation from the encounter clock, including on rejoin.
export function relics(
  scene: T.Scene,
  glow: T.Texture,
  court = false,
  atlas?: T.Texture,
) {
  const root = group(scene),
    base = group(root),
    hinge = group(root, 0, 0.53, -0.35);
  const brass = solid(0xe8a441, 0.56, 0.26),
    jade = atlas ? tile(atlas, 4, 0xffc994) : solid(0x064c49, 0.35, 0.4),
    wood = solid(0x36141b, 0.21),
    lining = atlas ? tile(atlas, 3) : lit(0xffcc79);
  const gems = [0x47ffe3, 0xff5579, 0xc284ff];
  if (!court) {
    box(base, wood, 0, 0.28, 0, 1.46, 0.52, 0.76);
    box(base, jade, 0, 0.29, 0.38, 1.38, 0.36, 0.028);
    for (let y of [0.08, 0.49]) box(base, brass, 0, y, 0, 1.53, 0.061, 0.81);
    for (let side of [-1, 1]) {
      for (let x of [0.48, 0.7])
        box(base, brass, side * x, 0.28, 0, 0.042, 0.5, 0.82);
      for (let j = 1; j <= 3; j++)
        box(
          base,
          brass,
          side * j * 0.135,
          0.28,
          0.402,
          0.088,
          0.088,
          0.024,
        ).rotation.z = pi / 4;
    }
    box(base, lining, 0, 0.54, 0, 1.38, 0.02, 0.64);
    box(base, brass, 0, 0.28, 0.43, 0.205, 0.205, 0.05).rotation.z = pi / 4;
    ball(base, lit(0x58fddd), 0, 0.28, 0.48, 0.057, 0.075, 0.03);
    box(hinge, jade, 0, 0.099, 0.35, 1.48, 0.18, 0.79);
    for (const x of [-0.69, -0.48, 0, 0.48, 0.69])
      box(hinge, brass, x, 0.11, 0.35, 0.054, 0.21, 0.81);
    box(hinge, brass, 0, 0.17, 0.36, 1.5, 0.06, 0.79);
    box(hinge, wood, 0, 0.206, 0.36, 1.37, 0.03, 0.67);
    for (const frame of [base, hinge]) {
      for (let k = -12; k <= 12; k++) {
        const x = k * 0.056;
        ball(
          frame,
          brass,
          x,
          frame === base ? 0.45 : 0.115,
          frame === base ? 0.407 : 0.75,
          0.013,
        );
        if (frame === base) ball(frame, brass, x, 0.122, 0.406, 0.013);
      }
    }
    for (const side of [-1, 1]) {
      for (let k = 0; k < 12; k++) {
        const th = (pi * k) / 6;
        const leaf = ball(
          base,
          brass,
          0.59 * side + Math.sin(th) * 0.073,
          0.28 + Math.cos(th) * 0.093,
          0.412,
          0.014,
          0.05,
          0.013,
        );
        leaf.rotation.z = -th;
      }
      ball(base, lit(0x36cfb6), 0.59 * side, 0.28, 0.42, 0.031, 0.044, 0.02);
    }
    batch(base);
    batch(hinge);
  }
  const jewels = gems.map((color, i) => {
    const g = group(root);
    mesh(g, new T.TorusGeometry(0.158, 0.018, 6, 24), brass);
    for (let k = 0; k < 8; k++)
      box(
        g,
        brass,
        Math.sin((k * pi) / 4) * 0.158,
        Math.cos((k * pi) / 4) * 0.158,
        0,
        0.049,
        0.049,
        0.034,
      ).rotation.z = (k * pi) / 4;
    for (let k = 0; k < 8; k++) {
      const a = (k * pi) / 4;
      const petal = mesh(
        g,
        new T.TorusGeometry(0.049, 0.007, 5, 14),
        brass,
        0.153 * Math.sin(a),
        0.153 * Math.cos(a),
        0.015,
      );
      petal.scale.y = 1.42;
      petal.rotation.z = -a;
      ball(g, brass, 0.228 * Math.sin(a), 0.228 * Math.cos(a), 0.015, 0.012);
    }
    const stone = mesh(
      g,
      new T.OctahedronGeometry(0.104, 1),
      new T.MeshStandardMaterial({
        color,
        metalness: 0.31,
        roughness: 0.21,
        flatShading: true,
      }),
    );
    stone.scale.y = 1.32;
    stone.material instanceof T.MeshStandardMaterial &&
      stone.material.emissive.setHex(color).multiplyScalar(0.29);
    batch(g);
    const halo = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        color,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    halo.scale.setScalar(1.08);
    halo.position.z = -0.09;
    g.add(halo);
    return g;
  });
  const dust = new Float32Array(72 * 3),
    geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(dust, 3));
  const points = new T.Points(
    geo,
    new T.PointsMaterial({
      color: 0xffcf81,
      size: 0.074,
      map: glow,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  points.frustumCulled = false;
  root.add(points);
  const lamp = new T.PointLight(0xffae4d, 0, 4);
  lamp.position.set(0, 0.84, 0.19);
  root.add(lamp);
  const ripple = mesh(
    root,
    new T.RingGeometry(0.975, 1, 64),
    new T.MeshBasicMaterial({
      transparent: true,
      color: 0xffdc8c,
      depthWrite: false,
    }),
  );
  ripple.rotation.x = -pi / 2;
  ripple.position.y = 0.042;
  root.visible = false;
  return (
    age: number,
    origin: T.Vector3,
    focus: T.Vector3,
    eye: T.Vector3,
    tall: boolean,
  ) => {
    root.visible = age >= 0;
    lamp.intensity = 0;
    if (!root.visible) return;
    const z = court ? 40 * Math.round(origin.z / 40) : 0;
    root.position.set(
      court ? T.MathUtils.clamp(origin.x, -6, 6) : 0,
      0,
      court ? T.MathUtils.clamp(origin.z, z - 8, z + 7) : -2.7,
    );
    const opening = ease((age - 1.87) / 0.9),
      rise = ease((age - 2.31) / 0.99);
    hinge.rotation.x = -opening * 1.84;
    const fly = ease((age - 0.62) / 1.65);
    lamp.intensity =
      (opening * 4.2 + rise * 1.6) * (1 + 0.05 * Math.sin(age * 9));
    jewels.forEach((j, i) => {
      j.visible = rise > 0;
      j.scale.setScalar(rise);
      j.position.set(
        (i - 1) * 0.535 * rise,
        (court ? 0.08 : 0.55) +
          rise * ((i === 1 ? 0.77 : 0.59) + Math.sin(age * 3 + i) * 0.048),
        0.048,
      );
      j.rotation.y = Math.sin(age * 2.1 + i) * 0.53;
    });
    ripple.scale.setScalar(0.01 + ((age * 0.82) % 1) * 1.7);
    if (ripple.material instanceof T.MeshBasicMaterial)
      ripple.material.opacity = (1 - ((age * 0.82) % 1)) * 0.5 * opening;
    for (let i = 0; i < 72; i++) {
      const t = (i / 72 + age * 0.57) % 1,
        a = i * 2.4 + t * 3;
      const p = ease((age - 0.35 - i * 0.009) / 1.48);
      dust[3 * i] =
        (origin.x - root.position.x) * (1 - p) +
        Math.sin(a) * (0.13 + p * 0.78) * t;
      dust[3 * i + 1] =
        0.05 + (1 - p) * 0.86 + Math.sin(pi * p) * 0.5 + opening * 1.67 * t;
      dust[3 * i + 2] =
        (origin.z - root.position.z) * (1 - p) + Math.cos(a) * t * 0.49;
    }
    geo.attributes.position.needsUpdate = true;
    focus
      .set(origin.x, 1.08, origin.z)
      .lerp(
        new V(
          root.position.x,
          (court ? 0.15 : 0.54) + 0.34 * rise,
          root.position.z,
        ),
        fly,
      );
    eye
      .copy(focus)
      .add(
        new V(
          1.46 * (1 - fly) + 0.2,
          1.16 - 0.63 * fly,
          3.4 - (tall ? 0.41 : 1.51) * fly,
        ),
      );
    eye.x = T.MathUtils.clamp(eye.x, -8.6, 8.6);
    eye.z = Math.min(z + 11.7, eye.z);
  };
}
