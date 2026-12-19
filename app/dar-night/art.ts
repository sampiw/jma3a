import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
export const V = T.Vector3,
  pi = Math.PI,
  tau = 2 * pi,
  clamp = T.MathUtils.clamp;
export type Mat = T.Material;
export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const obj = new T.Group();
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
export function mesh<G extends T.BufferGeometry>(
  parent: T.Object3D,
  geo: G,
  mat: Mat,
  x = 0,
  y = 0,
  z = 0,
) {
  const obj = new T.Mesh(geo, mat);
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
export const solid = (color: number, metalness = 0, roughness = 0.67) =>
  new T.MeshStandardMaterial({ color, metalness, roughness });
export const lit = (color: number) => new T.MeshBasicMaterial({ color });
export function ball(
  p: T.Object3D,
  m: Mat,
  x: number,
  y: number,
  z: number,
  a: number,
  b = a,
  c = a,
) {
  const o = mesh(p, new T.SphereGeometry(1, 14, 11), m, x, y, z);
  o.scale.set(a, b, c);
  return o;
}
export function box(
  p: T.Object3D,
  m: Mat,
  x: number,
  y: number,
  z: number,
  a: number,
  b: number,
  c: number,
) {
  return mesh(p, new T.BoxGeometry(a, b, c), m, x, y, z);
}
export function cyl(
  p: T.Object3D,
  m: Mat,
  x: number,
  y: number,
  z: number,
  top: number,
  base: number,
  h: number,
  n = 12,
) {
  return mesh(p, new T.CylinderGeometry(top, base, h, n), m, x, y, z);
}
export function line(p: T.Object3D, m: Mat, r: number, points: number[][]) {
  const path = new T.CatmullRomCurve3(
    points.map(([x, y, z]) => new V(x, y, z)),
  );
  return mesh(p, new T.TubeGeometry(path, points.length * 3, r, 6, false), m);
}
// Fit cloth and armor to elliptical cross sections, with separate front and back radii.
export function tailor(
  parent: T.Object3D,
  m: Mat,
  rows: number[][],
  folds = 0,
  n = 28,
  start = -pi,
  end = pi,
) {
  const g = new T.BufferGeometry(),
    pos: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  rows.forEach(([y, w, d, offset = 0, dx = 0], i) => {
    for (let j = 0; j <= n; j++) {
      const u = j / n,
        a = start + (end - start) * u;
      const q =
        1 +
        folds *
          (Math.sin(8 * a + i * 0.25) + 0.48 * Math.sin(13 * a - i * 0.33));
      pos.push(dx + Math.sin(a) * w * q, y, offset + Math.cos(a) * d * q);
      uv.push(u, (y - rows[0][0]) / (rows[rows.length - 1][0] - rows[0][0]));
      if (i && j) {
        const k = i * (n + 1) + j;
        indices.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1);
      }
    }
  });
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return mesh(parent, g, m);
}
export function tile(
  tex: T.Texture,
  index: number,
  shade = 0xffffff,
  roughness = 0.81,
) {
  const tex2 = tex.clone();
  tex2.repeat.set(0.328, 0.492);
  tex2.offset.set((index % 3) / 3 + 0.002, index < 3 ? 0.504 : 0.004);
  tex2.anisotropy = 4;
  tex2.needsUpdate = true;
  return new T.MeshStandardMaterial({
    map: tex2,
    color: shade,
    roughness,
    side: T.DoubleSide,
  });
}
export function haloMap() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!,
    gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [stop, alpha] of [
    [0, 1],
    [0.06, 0.82],
    [0.18, 0.45],
    [0.42, 0.16],
    [0.75, 0.04],
    [1, 0],
  ])
    gr.addColorStop(stop, "rgba(255,255,255," + alpha + ")");
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
export function flare(
  p: T.Object3D,
  map: T.Texture,
  color: number,
  x: number,
  y: number,
  z: number,
  size: number,
  strength = 1,
) {
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      color,
      map,
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: strength,
    }),
  );
  sprite.position.set(x, y, z);
  sprite.scale.setScalar(size);
  p.add(sprite);
  return sprite;
}
// Merge only static surfaces so the mobile GPU submits one draw per material.
export function batch(parent: T.Group) {
  parent.updateWorldMatrix(true, true);
  const inv = parent.matrixWorld.clone().invert(),
    byMat = new Map<Mat, T.BufferGeometry[]>();
  parent.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material)!.push(g);
    o.geometry.dispose();
  });
  parent.clear();
  for (const [m, arr] of byMat) {
    const g = mergeGeometries(arr);
    if (g) mesh(parent, g, m);
    for (const b of arr) b.dispose();
  }
}
export function cleanup(scene: T.Object3D) {
  const maps = new Set<T.Texture>();
  scene.traverse((o) => {
    if (
      o instanceof T.Mesh ||
      o instanceof T.Sprite ||
      o instanceof T.Points ||
      o instanceof T.Line
    ) {
      if (o instanceof T.InstancedMesh) o.dispose();
        if (o instanceof T.SkinnedMesh) o.skeleton.dispose();
      if (!(o instanceof T.Sprite)) o.geometry?.dispose();
      for (const m of [o.material].flat()) {
        if (scene instanceof T.Scene)
          for (const v of Object.values(m))
            if (v instanceof T.Texture) maps.add(v);
        m.dispose();
      }
    }
  });
  maps.forEach((m) => m.dispose());
}
