import * as T from "three";
import {
  V,
  group,
  mesh,
  flare,
  pi,
  tau,
  clamp,
  batch,
  line,
  solid,
} from "./art";
import { schools, type Ritual } from "./ritual";

type Animate = (
  where: T.Vector3,
  duration: number,
  make: (obj: T.Group) => (t: number) => void,
) => void;
const add = (color: number | string) =>
  new T.MeshBasicMaterial({
    color,
    side: T.DoubleSide,
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
  });
// Brass inlay with interlocking squares, eight leaf rosettes and orbiting beads.
function seal() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const g = canvas.getContext("2d")!;
  g.translate(256, 256);
  g.strokeStyle = g.fillStyle = "white";
  g.shadowColor = "#fff";
  g.shadowBlur = 5;
  function circle(y: number, r: number, w: number) {
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, y, r, 0, tau);
    g.stroke();
  }
  circle(0, 246, 2);
  circle(0, 238, 4);
  circle(0, 199, 1.6);
  circle(0, 132, 2);
  for (let i = 0; i < 8; i++) {
    if (i < 2) {
      g.lineWidth = 3.5;
      g.strokeRect(-140, -140, 280, 280);
      g.lineWidth = 1;
      g.strokeRect(-133, -133, 266, 266);
    }
    g.beginPath();
    g.moveTo(0, 90);
    g.bezierCurveTo(2, 112, 68, 148, 0, 213);
    g.bezierCurveTo(-68, 148, -2, 112, 0, 90);
    g.lineWidth = 2.8;
    g.stroke();
    circle(215, 9, 3);
    for (let j = 0; j < 8; j++) {
      g.rotate(tau / 64);
      circle(228, j % 2 ? 2 : 1, 1.8);
    }
  }
  return new T.CanvasTexture(canvas);
}
export function sorcery(
  scene: T.Scene,
  hero: T.Group,
  foe: T.Group,
  glow: T.Texture,
  animate: Animate,
) {
  const map = seal();
  function glyph(
    root: T.Group,
    color: string,
    r: number,
    y: number,
    flat = true,
  ) {
    const mat = add(color);
    mat.map = map;
    const o = mesh(root, new T.PlaneGeometry(r * 2, r * 2), mat, 0, y);
    if (flat) o.rotation.x = -pi / 2;
    return o as T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  }
  const brand = glyph(foe, "#ffae5f", 0.95, 1.41, false);
  brand.position.z = -0.37;
  const disk = glyph(hero, "#fff8c4", 1, 0.075);
  const halo = glyph(hero, "#ffffff", 0.56, 1.64, false);
  halo.position.z = -0.27;
  const wings = group(hero, 0, 1.38, -0.22);
  const trim = solid(0xffe59c, 0.65, 0.31),
    edge = add("#ffe396");
  for (const side of [-1, 1])
    for (let n = 0; n < 7; n++) {
      const base = group(
        wings,
        side * (0.28 + 0.051 * n),
        0.32 - 0.093 * n,
        -0.13 - 0.05 * n,
      );
      const h = 0.65 - 0.046 * n;
      base.rotation.z = -side * (0.47 + n * 0.265);
      base.rotation.x = -0.39;
      const o = mesh(base, new T.OctahedronGeometry(1), trim, 0, h * 0.58);
      o.scale.set(0.035, h * 0.57, 0.035);
      line(base, edge, 0.006, [
        [0, 0, 0],
        [side * 0.07, h * 0.45, 0],
        [0, h * 1.16, 0],
        [-side * 0.07, h * 0.45, 0],
        [0, 0, 0],
      ]);
      mesh(base, new T.OctahedronGeometry(0.028), edge, 0, h * 1.24);
    }
  batch(wings);
  const bind = group(foe);
  const thread = add("#64ffef");
  for (let j = 0; j < 2; j++) {
    const path = Array.from({ length: 45 }, (_, k) => {
      const a = (k / 44) * tau * 2 + j * 2.09;
      return [
        0.46 * Math.cos(a),
        0.22 + (k / 44) * 1.37 + 0.18 * Math.sin(a * 1.5),
        0.46 * Math.sin(a),
      ];
    });
    line(bind, thread, 0.006, path);
  }
  batch(bind);
  const embers = group(foe);
  const ash = add("#65ffac");
  const flames = new T.InstancedMesh(new T.OctahedronGeometry(1), ash, 80);
  flames.frustumCulled = false;
  embers.add(flames);
  const temp = new T.Object3D();
  flare(embers, glow, 0x16ff62, 0, 0.52, 0, 2.6, 0.75);
  const aura = flare(hero, glow, 0x69e1fc, 0, 1, 0, 2, 0.37);
  const flash = new T.PointLight(0xcaddff, 0, 8);
  scene.add(flash);
  function arc(
    at: T.Vector3,
    color: string,
    r: number,
    tilt: number,
    life = 0.48,
  ) {
    animate(at, life, (g) => {
      const mat = add(color);
      const curve = new T.RingGeometry(0.93, 1, 64, 1, 0, pi * 1.51);
      const pos = curve.attributes.position;
      for (let i = 0; i < 65; i++) {
        const w = 1 - 0.099 * Math.sin((i * pi) / 64);
        pos.setXYZ(
          i,
          pos.getX(i + 65) * w,
          pos.getY(i + 65) * w,
          0.32 * (i / 64 - 0.5),
        );
        pos.setZ(i + 65, pos.getZ(i));
      }
      const o = mesh(g, curve, mat);
      g.rotation.x = pi / 2 + tilt;
      return (u) => {
        o.rotation.z = 5 * u;
        o.scale.setScalar(r * (0.12 + Math.sqrt(u)));
        mat.opacity = Math.pow(1 - u, 1.3);
      };
    });
  }
  function bolt(at: T.Vector3, power = 1) {
    const point = at.clone().setY(1.3);
    flash.position.copy(point).y += 1;
    flash.intensity = 38 * power;
    animate(point, 0.48, (g) => {
      const cold = add("#528aff"),
        hot = add("#edffff");
      const branches = group(g);
      for (let j = 0; j < 5; j++) {
        const trunk = j === 0;
        const x = trunk ? 0 : Math.sin(j * 2.4) * 3,
          z = trunk ? 0 : Math.cos(j * 2.4) * 3;
        const points = Array.from({ length: 21 }, (_, i) => {
          const t = i / 20,
            w = i ? Math.sqrt(t) : 0;
          return new V(
            x * t + w * (Math.random() - 0.5) * 1.25,
            (trunk ? 10 : 4.5) * t,
            z * t + w * (Math.random() - 0.5),
          );
        });
        const curve = new T.CatmullRomCurve3(points);
        mesh(
          branches,
          new T.TubeGeometry(curve, 44, trunk ? 0.034 : 0.014, 4),
          hot,
        );
        mesh(
          branches,
          new T.TubeGeometry(curve, 44, trunk ? 0.13 : 0.05, 4),
          cold,
        );
      }
      batch(branches);
      const s = flare(g, glow, 0x79abff, 0, 0.7, 0, 4.8);
      return (u) => {
        const alpha =
          clamp(1 - u * 1.3, 0, 1) * (0.73 + 0.27 * Math.cos(u * 32));
        cold.opacity = alpha * 0.27;
        hot.opacity = alpha * 1.35;
        s.material.opacity = alpha;
        branches.rotation.y = u * 0.42;
      };
    });
    arc(point, "#87ccff", 1.9, 0.18);
  }
  function bloom(at: T.Vector3, color: string, scale = 1) {
    animate(at, 0.96, (g) => {
      const mat = add(color);
      const streaks = group(g);
      for (let i = 0; i < 10; i++) {
        const a = (i * tau) / 10;
        line(
          streaks,
          mat,
          0.008,
          Array.from({ length: 22 }, (_, j) => {
            const f = j / 21,
              w = (0.6 + Math.sin(f * pi) * 0.89) * scale;
            return [
              w * Math.cos(a + f * 3.5),
              f * 2.7 * scale,
              w * Math.sin(a + f * 3.5),
            ];
          }),
        );
      }
      batch(streaks);
      const s = flare(
        g,
        glow,
        new T.Color(color).getHex(),
        0,
        0.52,
        0,
        4.6 * scale,
      );
      return (u) => {
        streaks.rotation.y = -6 * u;
        streaks.scale.setScalar(0.25 + Math.sin(u * 1.9));
        streaks.position.y = u * u * 2;
        mat.opacity = 0.54 * (1 - u) ** 1.5;
        s.material.opacity = 0.69 * (1 - u) ** 2;
      };
    });
  }
  function update(
    r: Ritual,
    active: boolean,
    t: number,
    dt: number,
    ritual: number,
  ) {
    flash.intensity *= Math.exp(-11 * dt);
    const color = r.contract ? "#ff3863" : schools[r.school].color;
    const asc = active && r.ascend > 0;
    aura.visible = halo.visible =
      active && (r.gifts.length > 0 || asc || r.contract);
    disk.visible = active && (asc || r.mana >= 100);
    wings.visible = active && (asc || r.contract);
    brand.visible = active && r.wave > 0;
    bind.visible = active && r.bound > 0;
    embers.visible = active && r.fire > 0;
    if (!active) return;
    aura.material.color.set(color);
    aura.material.opacity = (asc ? 0.53 : 0.27) + 0.08 * Math.cos(t * 5);
    disk.material.color.set(color);
    disk.material.opacity = asc ? 0.49 : 0.32;
    disk.scale.setScalar(asc ? 1.36 + ritual : 0.79);
    disk.rotation.z = t;
    halo.rotation.z = -t * 0.53;
    halo.material.color.set(color);
    halo.material.opacity = asc ? 0.48 : 0.32;
    halo.scale.setScalar((asc ? 1.1 : 0.61) + 0.05 * Math.sin(t * 3));
    wings.rotation.x = Math.sin(t * 3) * 0.18;
    wings.scale.setScalar(asc ? 0.92 + ritual * 0.21 : 0.64);
    trim.emissive.set(color);
    trim.emissiveIntensity = 0.37;
    edge.color.set(color);
    edge.opacity = 0.82;
    brand.rotation.z = t * 0.35;
    brand.material.color.set(r.wave === 2 ? "#ff3261" : "#ffb754");
    brand.material.opacity = 0.6;
    bind.rotation.y = t * 3;
    thread.opacity = 0.6;
    if (embers.visible) {
      for (let i = 0; i < flames.count; i++) {
        const u = (t * (0.7 + (i % 5) * 0.1) + i * 0.618) % 1,
          a = i * 2.4 + u * 1.8;
        temp.position.set(0.42 * Math.sin(a), u * 1.69, 0.42 * Math.cos(a));
        temp.scale.set(
          0.056 * (1 - u),
          0.06 + 0.24 * Math.sin(pi * u),
          0.067 * (1 - u),
        );
        temp.rotation.set(0.27 * Math.sin(a), 0, 0.27 * Math.cos(a));
        temp.updateMatrix();
        flames.setMatrixAt(i, temp.matrix);
      }
      flames.instanceMatrix.needsUpdate = true;
    }
  }
  return { update, bolt, bloom, arc };
}
