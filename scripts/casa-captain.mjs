// Run with node scripts/casa-captain.mjs. Geometry is measured in metres.
// The 15 independent joints receive absolute transforms from the pose solver.
import * as T from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import fs from "node:fs";
const v = (...p) => new T.Vector3(...p),
  tau = 2 * Math.PI;
const names = [
  "pelvis",
  "spine",
  "head",
  ...["L", "R"].flatMap((s) =>
    ["shoulder", "elbow", "wrist", "hip", "knee", "foot"].map((x) => s + x),
  ),
];
const joints = [
  [0, 0.97, 0],
  [0, 0.99, 0],
  [0, 1.53, 0],
  ...[-1, 1].flatMap((s) => [
    [s * 0.224, 1.41, 0],
    [s * 0.224, 1.11, 0],
    [s * 0.224, 0.85, 0],
    [s * 0.095, 0.93, 0],
    [s * 0.095, 0.525, 0],
    [s * 0.095, 0.107, 0],
  ]),
];
const root = new T.Group();
root.name = "Idris";
const bones = joints.map((p, i) => {
  const b = new T.Bone();
  b.name = names[i];
  b.position.set(...p);
  root.add(b);
  return b;
});
root.updateMatrixWorld();
const sk = new T.Skeleton(bones);
const blank = () => ({
  pos: [],
  col: [],
  uv: [],
  skin: [],
  weight: [],
  idx: [],
});
const sets = [blank(), blank()];
const skin = 0xb86540,
  hair = 0x1e1118,
  black = 0x161325,
  gold = 0xfabc58,
  red = 0x701226,
  cream = 0xf6e8cd;
let seed = 332;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
function vertex(x, y, z, b, c, uv) {
  const a = sets[+!!uv],
    idx = a.pos.length / 3;
  a.pos.push(x, y, z);
  const color = new T.Color(c);
  a.col.push(color.r, color.g, color.b);
  // glTF addresses texture coordinates from the top left.
  a.uv.push(uv ? uv[0] : 0, uv ? 1 - uv[1] : 0);
  let [first, second, w] = Array.isArray(b) ? b : [b, 0, 0];
  a.skin.push(first, second, 0, 0);
  a.weight.push(1 - w, w, 0, 0);
  return idx;
}
function piece(b, c, g, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
  const a = sets[0],
    offset = a.pos.length / 3,
    rot = new T.Euler(rx, ry, rz);
  const p = v();
  for (let i = 0; i < g.attributes.position.count; i++) {
    p.fromBufferAttribute(g.attributes.position, i)
      .multiply(v(w, h, d))
      .applyEuler(rot);
    vertex(x + p.x, y + p.y, z + p.z, b, c);
  }
  const n = g.index?.count || g.attributes.position.count;
  for (let i = 0; i < n; i++)
    a.idx.push(offset + (g.index ? g.index.getX(i) : i));
}
const blob = new T.SphereGeometry(1, 12, 9),
  curl = new T.IcosahedronGeometry(1, 1),
  square = new RoundedBoxGeometry(1, 1, 1, 2, 0.12);
function oval(b, c, ...args) {
  piece(b, c, blob, ...args);
}
function box(b, c, ...args) {
  piece(b, c, square, ...args);
}
// Each ring is [height, half width, half depth, z offset, x offset].
// Duplicate vertices only at the two cloth panel seams.
function loft(rows, bone, style, n = 28, warp) {
  for (let half = 0; half < 2; half++) {
    let last;
    for (let j = 0; j < rows.length; j++) {
      const [h, w, d = w, z0 = 0, x0 = 0] = rows[j],
        cur = [];
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          ang = (u - 0.5) * Math.PI + half * Math.PI;
        const p = v(x0 + Math.sin(ang) * w, h, z0 + Math.cos(ang) * d);
        if (warp) warp(p, ang, j);
        const [color, tile, uvx, uvy] =
          typeof style === "function" ? style(p, half, u, j) : [style];
        const uv =
          tile == null
            ? null
            : [
                0.5 * (tile % 2) + 0.005 + 0.49 * T.MathUtils.clamp(uvx, 0, 1),
                0.5 * (1 - Math.floor(tile / 2)) +
                  0.005 +
                  0.49 * T.MathUtils.clamp(uvy, 0, 1),
              ];
        const idx = vertex(
          p.x,
          p.y,
          p.z,
          typeof bone === "function" ? bone(h) : bone,
          color,
          uv,
        );
        cur.push(idx);
        if (j && i)
          sets[+!!uv].idx.push(
            last[i - 1],
            last[i],
            cur[i],
            last[i - 1],
            cur[i],
            cur[i - 1],
          );
      }
      last = cur;
    }
  }
}
function stripe(b, c, y, w, d, h, x = 0) {
  loft(
    [
      [y, w, d, 0, x],
      [y + h, w, d, 0, x],
    ],
    b,
    c,
    16,
  );
}
const W = 0xffffff,
  blend = (y, lo, hi) => T.MathUtils.smoothstep(y, lo, hi);
loft(
  [
    [0.84, 0.129, 0.072],
    [0.9, 0.183, 0.126],
    [0.99, 0.171, 0.124],
    [1.02, 0.152, 0.099],
  ],
  0,
  (p, h, u) => [W, 3, u, 0.02 + (p.y - 0.84) * 1.48],
);
loft(
  [
    [0.963, 0.173, 0.124],
    [1.011, 0.183, 0.135],
    [1.022, 0.204, 0.148],
    [1.047, 0.217, 0.15],
    [1.085, 0.2, 0.14],
    [1.13, 0.192, 0.137],
    [1.2, 0.198, 0.142],
    [1.285, 0.218, 0.155],
    [1.345, 0.232, 0.15],
    [1.39, 0.244, 0.145],
    [1.433, 0.242, 0.122],
    [1.47, 0.197, 0.09],
    [1.493, 0.115, 0.074],
    [1.49, 0.068, 0.06],
  ],
  (y) => [0, 1, blend(y, 0.956, 1.18)],
  (p, h, u) => [W, h, h ? u : 0.5 + p.x * 2.03, (p.y - 0.96) * 1.78],
  36,
  (p, a, j) => {
    if (j > 1 && j < 11) {
      p.z += 0.004 * Math.sin(a * 17 + j * 0.6) + 0.004 * Math.cos(a * 12 - j);
      p.y += 0.005 * Math.cos(a * 7 + j);
    }
  },
);
stripe(0, red, 0.953, 0.185, 0.14, 0.069);
for (const y of [0.965, 0.985, 1.013]) stripe(0, gold, y, 0.186, 0.141, 0.005);
loft(
  [
    [1.386, 0.07],
    [1.47, 0.079],
    [1.57, 0.065],
    [1.62, 0.078],
  ],
  1,
  skin,
);
loft(
  [
    [1.432, 0.164, 0.105],
    [1.472, 0.123, 0.094],
    [1.516, 0.106, 0.087],
    [1.52, 0.104, 0.088],
    [1.5, 0.075, 0.072],
  ],
  1,
  red,
);
for (const y of [1.493, 1.505])
  stripe(1, gold, y, 0.117 - (y - 1.493) * 0.41, 0.092, 0.005);
box(1, gold, 0, 1.231, -0.151, 0.008, 0.422, 0.012);
box(1, black, 0.078, 1.313, -0.148, 0.079, 0.038, 0.013, 0, -0.22);
box(1, gold, 0.078, 1.313, -0.155, 0.06, 0.007, 0.013, 0, -0.22);
box(0, black, 0.079, 0.952, 0.136, 0.208, 0.102, 0.073, 0.08, 0.16, -0.12);
box(0, 0x3e3032, 0.081, 0.967, 0.169, 0.185, 0.046, 0.019, 0.08, 0.16, -0.12);
box(0, gold, 0.077, 0.955, 0.181, 0.028, 0.018, 0.006, 0.08, 0.16, -0.12);
// Shaped cheekbones, brow, eye sockets, nose and mouth. Front projection is
// only on the face, the sideburns and skull extend into a separate hairline.
loft(
  [
    [1.506, 0.033, 0.047, -0.043],
    [1.522, 0.062, 0.075, -0.03],
    [1.553, 0.082, 0.089, -0.015],
    [1.59, 0.092, 0.105, -0.005],
    [1.617, 0.098, 0.113],
    [1.637, 0.1, 0.115],
    [1.659, 0.1, 0.113],
    [1.677, 0.101, 0.119],
    [1.692, 0.101, 0.121],
    [1.737, 0.101, 0.122],
    [1.772, 0.092, 0.112],
    [1.806, 0.068, 0.081],
    [1.817, 0.001, 0.002],
  ],
  2,
  (p, h, u) => [W, 2, h ? 0.5 - p.x * 4.05 : 0.92, 0.012 + (p.y - 1.51) * 4.02],
  48,
  (p, a) => {
    const x = Math.abs(p.x),
      y = p.y;
    const bump = (cx, cy, w, t) =>
      Math.exp(-(((x - cx) / w) ** 2 + ((y - cy) / t) ** 2));
    if (Math.cos(a) < 0)
      p.z +=
        0.011 * bump(0.043, 1.677, 0.026, 0.013) -
        0.034 * bump(0, 1.612, 0.021, 0.02) -
        0.016 * bump(0, 1.636, 0.014, 0.048) -
        0.011 * bump(0.045, 1.636, 0.033, 0.024) -
        0.008 * bump(0, 1.566, 0.038, 0.018);
  },
);
// A short taper from the nape to the curly crown.
loft([
  [1.528,.069,.066,.019],[1.568,.083,.074,.037],
  [1.615,.095,.091,.04],[1.66,.105,.102,.043],
  [1.704,.109,.112,.029],[1.748,.112,.119,.015],
  [1.79,.085,.099,.016],[1.815,.019,.026,.015]
],2,(p,h,u,j)=>[[0x824029,0x613325,0x44221d,0x2b1819,0x1b1014,0x130d13,0x100910,0x100910][j]],26)
oval(2, hair, 0, 1.753, 0.003, 0.111, 0.082, 0.135);
for (let j = 0; j < 220; j++) {
  const a = j * 2.4,
    r = Math.sqrt(j / 220),
    x = 0.104 * r * Math.sin(a),
    z = 0.122 * r * Math.cos(a);
  const y = 1.814 - r * r * 0.056 + 0.013 * rand(),
    w = 0.015 + rand() * 0.014;
  piece(
    2,
    [0x170e16, 0x241519, 0x24181b, 0x130f15][j % 4],
    curl,
    x,
    y,
    z,
    w,
    w * 1.22,
    w * 0.96,
    a,
    2 * a,
    0,
  );
  if (j % 2 === 0)
    piece(
      2,
      0x321e21,
      new T.TorusGeometry(0.013, 0.004, 4, 8),
      x,
      y + 0.017,
      z*1.12,
      1,
      1,
      1,
      a,
      2 * a,
      0,
    );
}
for (const s of [-1, 1]) {
  const k = s === -1 ? 3 : 9,
    x = s * 0.224;
  oval(2, skin, s * 0.099, 1.625, 0.002, 0.021, 0.037, 0.021);
  oval(2, 0x7b3429, s * 0.109, 1.624, -0.009, 0.009, 0.023, 0.009);
  oval(2, gold, s * 0.111, 1.599, -0.013, 0.005, 0.005, 0.005);
  oval(2, 0x2b1918, s * 0.096, 1.702, 0.016, 0.013, 0.068, 0.067);
  // Swept sleeve with elbow and shoulder weights.
  loft(
    [
      [0.85, 0.048],
      [0.91, 0.06],
      [0.93, 0.071],
      [0.957, 0.066],
      [1.01, 0.078],
      [1.055, 0.081],
      [1.092, 0.077],
      [1.12, 0.085],
      [1.155, 0.079],
      [1.2, 0.087],
      [1.257, 0.092],
      [1.324, 0.095],
      [1.39, 0.096],
      [1.439, 0.083],
      [1.466, 0.054],
      [1.473, 0.006],
    ].map(([y, r]) => [y, r, r * 1.04, 0, x]),
    (y) =>
      y > 1.345
        ? [k, 1, blend(y, 1.345, 1.5) * 0.68]
        : [k + 1, k, blend(y, 1.028, 1.2)],
    (p, h, u) => [W, 1, u, (p.y - 0.85) * 1.55],
    17,
    (p, a, j) => {
      p.y += 0.008 * Math.sin(a * 3 + j);
      p.z += 0.004 * Math.cos(a * 9 + j);
    },
  );
  stripe(k + 1, red, 0.841, 0.053, 0.054, 0.073, x);
  for (const y of [0.851, 0.866, 0.9, 1.293])
    stripe(
      y > 1.2 ? k : k + 1,
      gold,
      y,
      y > 1.2 ? 0.098 : 0.054,
      y > 1.2 ? 0.099 : 0.055,
      0.006,
      x,
    );
  oval(k + 2, skin, x, 0.809, 0, 0.036, 0.071, 0.049);
  for (let j = 0; j < 4; j++)
    oval(
      k + 2,
      skin,
      x - s * 0.007,
      0.752 + Math.abs(j - 1) * 0.008,
      (j - 1.5) * 0.021,
      0.013,
      0.048 - j * 0.002,
      0.012,
      0,
      0,
      -s * 0.23,
    );
  oval(
    k + 2,
    skin,
    x - s * 0.023,
    0.801,
    -0.045,
    0.017,
    0.045,
    0.016,
    0.52,
    0,
    -s * 0.2,
  );
  const hx = 0.095 * s;
  loft(
    [
      [0.109, 0.05],
      [0.16, 0.062],
      [0.187, 0.076],
      [0.205, 0.07],
      [0.235, 0.079],
      [0.272, 0.073],
      [0.385, 0.09],
      [0.461, 0.083],
      [0.485, 0.09],
      [0.52, 0.084],
      [0.56, 0.092],
      [0.596, 0.096],
      [0.676, 0.108],
      [0.754, 0.113],
      [0.841, 0.115],
      [0.909, 0.111],
      [0.967, 0.093],
      [0.973, 0.026],
    ].map(([y, r]) => [y, r * 0.93, r * 1.08, 0, hx]),
    (y) => [k + 4, k + 3, blend(y, 0.427, 0.621)],
    (p, h, u) => [W, 3, u, (p.y - 0.1) * 1.12],
    18,
    (p, a, j) => {
      p.y += 0.008 * Math.cos(a * 3 + j * 0.65);
      p.x += 0.003 * Math.cos(a * 9 + j);
    },
  );
  box(k + 3, 0x212134, s * 0.195, 0.715, 0.014, 0.032, 0.154, 0.154);
  box(k + 3, 0x333348, s * 0.206, 0.771, 0.015, 0.026, 0.048, 0.163);
  box(k + 3, gold, s * 0.221, 0.768, 0.014, 0.005, 0.01, 0.026);
  stripe(k + 4, black, 0.123, 0.063, 0.071, 0.054, hx);
  box(k + 5, 0xaf3727, hx, 0.022, -0.065, 0.147, 0.03, 0.312);
  box(k + 5, cream, hx, 0.043, -0.065, 0.155, 0.047, 0.322);
  box(k + 5, 0xebe0ce, hx, 0.077, -0.065, 0.146, 0.078, 0.3);
  box(k + 5, cream, hx, 0.115, 0.007, 0.137, 0.106, 0.144);
  box(k + 5, red, hx, 0.102, 0.081, 0.105, 0.058, 0.012);
  box(k + 5, red, hx, 0.086, -0.053, 0.15, 0.026, 0.088, -0.37);
  for (let l = 0; l < 4; l++)
    box(
      k + 5,
      0xfff5de,
      hx,
      0.142 - l * 0.009,
      -0.052 - l * 0.022,
      0.102,
      0.009,
      0.011,
      0.32,
    );
}
for (const [i, a] of sets.entries()) {
  const g = new T.BufferGeometry();
  for (const [name, data, n] of [
    ["position", a.pos, 3],
    ["color", a.col, 3],
    ["uv", a.uv, 2],
    ["skinWeight", a.weight, 4],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(data, n));
  g.setAttribute("skinIndex", new T.Uint16BufferAttribute(a.skin, 4));
  g.setIndex(a.idx);
  g.computeVertexNormals();
  const mesh = new T.SkinnedMesh(
    g,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: i ? 0.59 : 0.72,
      side: T.DoubleSide,
    }),
  );
  mesh.name = i ? "Tailoring" : "Details";
  mesh.bind(sk);
  root.add(mesh);
  console.log(mesh.name, a.idx.length / 3, "triangles");
}
globalThis.FileReader = class {
  async readAsArrayBuffer(b) {
    this.result = await b.arrayBuffer();
    this.onloadend();
  }
};
const raw = Buffer.from(
  await new GLTFExporter().parseAsync(root, { binary: true }),
);
const end = 20 + raw.readUInt32LE(12),
  json = JSON.parse(raw.subarray(20, end).toString());
json.images = [{ uri: "captain.webp" }];
json.extensionsUsed = ["EXT_texture_webp"];
json.extensionsRequired = ["EXT_texture_webp"];
json.textures = [{ extensions: { EXT_texture_webp: { source: 0 } } }];
json.materials[1].pbrMetallicRoughness.baseColorTexture = { index: 0 };
const str = JSON.stringify(json),
  chunk = Buffer.from(str.padEnd(Math.ceil(str.length / 4) * 4));
const out = Buffer.concat([raw.subarray(0, 20), chunk, raw.subarray(end)]);
out.writeUInt32LE(out.length, 8);
out.writeUInt32LE(chunk.length, 12);
fs.writeFileSync("public/splat-casa/idris.glb", out);
