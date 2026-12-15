import * as T from "three";
import { type Puff, type Team, clamp } from "./match";

export const palette = [0x07eaf7, 0xff305e, 0xffbf32];
export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const tau = Math.PI * 2;
export function ink(c: number, rough = 0.29, metal = 0.21) {
  return new T.MeshStandardMaterial({
    color: c,
    roughness: rough,
    metalness: metal,
  });
}
export function light(c: number) {
  return new T.MeshBasicMaterial({ color: c });
}
export const ball = new T.SphereGeometry(1, 24, 16),
  cuboid = new T.BoxGeometry();
export const torus = new T.TorusGeometry(1, 0.074, 8, 40);
export function mesh(
  g: T.BufferGeometry,
  m: T.Material,
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  w = 1,
  h = w,
  d = w,
) {
  const o = new T.Mesh(g, m);
  o.position.set(x, y, z);
  o.scale.set(w, h, d);
  parent.add(o);
  return o;
}
export function gradient() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!,
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, a] of [
    [0, 1],
    [0.11, 0.73],
    [0.31, 0.32],
    [0.56, 0.097],
    [0.84, 0.018],
    [1, 0],
  ])
    g.addColorStop(r, "rgba(255,255,255," + a + ")");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
export function glow(
  parent: T.Object3D,
  map: T.Texture,
  x: number,
  y: number,
  z: number,
  diam: number,
  color: number,
  strength = 0.58,
) {
  const mat = new T.SpriteMaterial({
    map,
    color,
    blending: T.AdditiveBlending,
    opacity: strength,
    transparent: true,
    depthWrite: false,
  });
  const o = new T.Sprite(mat);
  o.position.set(x, y, z);
  o.scale.setScalar(diam);
  parent.add(o);
  return o;
}
export function line(
  parent: T.Object3D,
  m: T.Material,
  a: T.Vector3,
  b: T.Vector3,
  r: number,
) {
  const center = a.clone().lerp(b, 0.5);
  const o = mesh(
    new T.CylinderGeometry(r, r, a.distanceTo(b), 7),
    m,
    parent,
    center.x,
    center.y,
    center.z,
  );
  o.quaternion.setFromUnitVectors(v(0, 1, 0), b.clone().sub(a).normalize());
  return o;
}
export function mascot(scene: T.Scene, map: T.Texture, team: Team, id: number) {
  const group = new T.Group(),
    body = new T.Group(),
    head = new T.Group();
  scene.add(group);
  group.add(body);
  body.add(head);
  head.position.set(0, 0.43, 0);
  const color = palette[team],
    suit = ink(color, 0.18, 0.16),
    white = ink(0xe3edff, 0.22, 0.28);
  const dark = ink(0x13132c, 0.17, 0.36),
    visor = ink(0x090821, 0.14, 0.4);
  const neon = light(color),
    gold = ink(0xff9f1a, 0.21, 0.53),
    eye = light(0xfff9d6);
  const outer = id % 2 ? suit : white;
  const shell = mesh(ball, outer, head, 0, 0.05, 0, 0.716, 0.617, 0.638);
  const glass = mesh(ball, visor, head, 0, 0.015, 0.277, 0.691, 0.524, 0.49);
  glass.rotation.x = -0.08;
  const face = new T.Group();
  head.add(face);
  const ears = new T.ConeGeometry(0.23, 0.56, 12);
  const feet: T.Mesh[] = [],
    arms: T.Mesh[] = [],
    eyes: T.Mesh[] = [];
  for (const side of [-1, 1]) {
    const ear = mesh(ears, outer, head, side * 0.43, 0.602, 0.027);
    ear.rotation.z = -side * 0.32;
    mesh(
      ears,
      suit,
      head,
      side * 0.43,
      0.603,
      0.087,
      0.75,
      0.81,
      0.84,
    ).rotation.z = ear.rotation.z;
    const socket = mesh(
      new T.CylinderGeometry(0.258, 0.258, 0.187, 26),
      dark,
      head,
      side * 0.652,
      -0.005,
      -0.003,
    );
    socket.rotation.z = Math.PI * 0.5;
    mesh(torus, neon, head, side * 0.753, -0.005, -0.003, 0.189).rotation.y =
      Math.PI * 0.5;
    mesh(ball, gold, head, side * 0.758, -0.005, -0.003, 0.03, 0.085, 0.085);
    const iris = mesh(
      ball,
      neon,
      face,
      side * 0.227,
      0.065,
      0.738,
      0.06,
      0.155,
      0.037,
    );
    eyes.push(iris);
    mesh(ball, eye, face, side * 0.211, 0.144, 0.763, 0.024);
    mesh(
      ball,
      light(0xff69af),
      face,
      side * 0.344,
      -0.088,
      0.688,
      0.092,
      0.027,
      0.014,
    ).rotation.y = side * 0.45;
    const paw = mesh(
      ball,
      suit,
      body,
      side * 0.536,
      -0.236,
      0,
      0.147,
      0.24,
      0.186,
    );
    arms.push(paw);
    mesh(ball, dark, paw, 0, -0.2, 0.76, 0.98, 0.85, 0.8);
    mesh(torus, neon, paw, 0, -0.167, 0.38, 1.01, 0.91, 1.01);
    const foot = mesh(
      ball,
      dark,
      body,
      side * 0.259,
      -0.747,
      0.081,
      0.235,
      0.192,
      0.32,
    );
    feet.push(foot);
    mesh(ball, white, foot, 0, -0.46, 0, 1, 0.494, 0.998);
    mesh(ball, suit, foot, 0, 0.11, 0.51, 0.89, 0.79, 0.68);
    mesh(ball, gold, body, side * 0.305, -0.315, -0.201, 0.075, 0.216, 0.073);
  }
  mesh(
    new T.TorusGeometry(0.096, 0.018, 6, 15, Math.PI),
    eye,
    face,
    0,
    -0.05,
    0.765,
  ).rotation.z = Math.PI;
  mesh(ball, dark, body, 0, -0.299, 0, 0.486, 0.49, 0.397);
  mesh(ball, suit, body, 0, -0.277, 0.025, 0.496, 0.394, 0.399);
  mesh(torus, gold, body, 0, -0.083, 0, 0.502, 0.473, 0.466).rotation.x =
    Math.PI * 0.5;
  mesh(ball, dark, body, 0, -0.289, -0.364, 0.318, 0.35, 0.166);
  mesh(torus, neon, body, 0, -0.27, -0.494, 0.214);
  mesh(ball, suit, body, 0, -0.27, -0.493, 0.163, 0.163, 0.079);
  mesh(ball, eye, body, 0, -0.267, -0.573, 0.051);
  glow(body, map, 0, -0.25, -0.57, 0.89, color, 0.52);
  mesh(ball, dark, head, 0, 0.096, -0.596, 0.214, 0.145, 0.052);
  for (const s of [-1, 0, 1])
    mesh(
      cuboid,
      neon,
      head,
      s * 0.077,
      0.096,
      -0.647,
      0.037,
      0.107,
      0.02,
    ).rotation.z = 0.22;
  // A flexible split scarf leaves a silhouette even from the chase camera.
  const scarf = Array.from({ length: 2 }, (_, side) => {
    const seg: T.Mesh[] = [];
    let p: T.Object3D = body;
    for (let j = 0; j < 5; j++) {
      const joint = new T.Group();
      p.add(joint);
      joint.position.set(
        j ? 0 : side ? 0.31 : -0.31,
        j ? 0 : -0.083,
        j ? -0.171 : -0.24,
      );
      const strip = mesh(
        cuboid,
        j === 3 ? eye : neon,
        joint,
        0,
        0,
        -0.09,
        0.145,
        0.027,
        0.198,
      );
      seg.push(strip);
      p = joint;
    }
    return seg;
  });
  const dropShadow = mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map,
      color: 0x100723,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    }),
    scene,
    0,
    0.016,
    0,
    4.2,
  );
  dropShadow.rotation.x = -Math.PI / 2;
  return (a: Puff, t: number, intro: boolean) => {
    const speed = Math.hypot(a.vx, a.vz),
      cycle = t * 15 + id * 2;
    const running = clamp(speed / 7, 0, 1),
      breath = Math.sin(t * 3 + id);
    const air = a.y > 0.06;
    const stretch = air
      ? Math.min(0.21, Math.abs(a.vy) * 0.019)
      : Math.sin(cycle * 2) * running * 0.036 + breath * 0.016;
    group.position.set(
      a.x,
      1.0 + a.y + 0.04 * breath + running * 0.097 * Math.abs(Math.sin(cycle)),
      a.z,
    );
    group.rotation.y =
      intro && id === 0 ? 0.26 * Math.sin(t * 1.7) : Math.PI - a.yaw;
    body.rotation.z = a.roll + 0.042 * Math.sin(cycle) * running;
    body.rotation.x = running * 0.219 + Math.max(0, a.arm) * 0.4;
    body.scale.set(1 - stretch * 0.5, 1 + stretch, 1 - stretch * 0.5);
    head.rotation.set(
      0.05 * breath,
      Math.sin(t * 2 + id) * 0.11,
      0.066 * Math.sin(t * 2 + id),
    );
    shell.rotation.y = breath * 0.073;
    const blink = (t + id * 0.17) % 3.67 < 0.115;
    eyes.forEach((e, i) => {
      e.scale.y = blink ? 0.012 : a.stun ? 0.064 : 0.147;
      e.rotation.z = a.stun ? t * 14 : 0;
      const s = i ? 1 : -1;
      feet[i].position.z =
        0.091 + (air ? 0.33 : s * Math.sin(cycle) * 0.22 * running);
      feet[i].position.y =
        -0.75 +
        (air ? 0.12 : Math.max(0, s * Math.cos(cycle) * 0.17) * running);
      arms[i].rotation.x =
        i && a.arm > 0 ? -(a.arm * 7) : s * Math.sin(cycle) * 0.72 * running;
      arms[i].position.y =
        -0.25 + breath * 0.034 + (air ? 0.46 : i && a.arm > 0 ? 0.33 : 0);
      arms[i].position.x = s * (0.536 + (air ? 0.28 : 0));
      for (const [j, seg] of scarf[i].entries()) {
        seg.parent!.rotation.set(
          0.112 * Math.sin(8 * t - j * 0.57 + i) - 0.051 + 0.053 * running,
          s * 0.091 + 0.09 * Math.cos(t * 5 - j * 0.35),
          0,
        );
      }
    });
    dropShadow.position.set(a.x, 0.021, a.z);
    (dropShadow.material as T.MeshBasicMaterial).opacity =
      0.95 / (1 + a.y * 0.55);
  };
}
