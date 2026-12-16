import * as T from "three";
import {
  group,
  solid,
  lit,
  tailor,
  mesh,
  ball,
  line,
  batch,
  tile,
  pi,
  flare,
} from "../art";
import { actor } from "../actors";
import { palette } from "./game";
// The dancers are articulated at the waist, neck, shoulders and elbows.
// Static brocade, jewellery and mask surfaces are merged per joint.
export function dancer(
  scene: T.Scene,
  atlas: T.Texture,
  cloth: T.Texture,
  glow: T.Texture,
  id: number,
) {
  const root = group(scene),
    skirt = group(root),
    spine = group(root, 0, 0.94),
    head = group(spine, 0, 0.62);
  const dress = tile(
    id % 2 ? atlas : cloth,
    id % 2 ? 4 : 1,
    [0x5dd1c1, 0xff8875, 0x85a3fc, 0xf5b7db, 0xeae1bc, 0xffc899][id],
  );
  const trim = solid(0xffc563, 0.38, 0.27),
    hair = solid(0x1e0e1a),
    ivory = solid(0xffd5ac, 0.21),
    eyes = lit(0x23131d);
  tailor(
    skirt,
    dress,
    [
      [0.03, 0.39, 0.355],
      [0.26, 0.31, 0.28],
      [0.65, 0.235, 0.211],
      [0.88, 0.211, 0.168],
      [1.08, 0.15, 0.13],
    ],
    0.126,
    28,
  );
  tailor(
    spine,
    dress,
    [
      [-0.08, 0.213, 0.166],
      [0.1, 0.15, 0.13],
      [0.3, 0.19, 0.165],
      [0.452, 0.234, 0.144],
      [0.495, 0.088, 0.101],
    ],
    0.035,
    20,
  );
  for (const s of [-1, 1]) {
    line(skirt, trim, 0.013, [
      [s * 0.043, 0.075, 0.356],
      [s * 0.025, 0.6, 0.219],
      [s * 0.016, 0.96, 0.18],
    ]);
    line(spine, trim, 0.01, [
      [s * 0.019, 0, 0.16],
      [s * 0.03, 0.31, 0.16],
      [s * 0.092, 0.494, 0.098],
    ]);
  }
  for (const y of [0.06, 0.095])
    mesh(
      spine,
      new T.TorusGeometry(0.17, 0.018, 6, 20),
      trim,
      0,
      y,
    ).rotation.x = pi / 2;
  ball(head, hair, 0, 0.026, -0.022, 0.16, 0.192, 0.168);
  ball(head, ivory, 0, 0.001, 0.046, 0.129, 0.163, 0.137);
  ball(head, dress, 0, 0.14, 0, 0.177, 0.101, 0.169);
  if (id % 2) ball(head, hair, 0, 0.183, -0.082, 0.098);
  else
    tailor(
      head,
      dress,
      [
        [-0.61, 0.22, 0.142, -0.09],
        [-0.15, 0.161, 0.17],
        [0.12, 0.147, 0.139],
      ],
      0.074,
      22,
      0.91,
      Math.PI * 2 - 0.91,
    );
  for (const s of [-1, 1]) {
    ball(head, trim, s * 0.138, -0.068, 0.062, 0.023, 0.054, 0.022);
    ball(head, eyes, s * 0.05, 0.023, 0.173, 0.033, 0.009, 0.009);
    line(head, trim, 0.009, [
      [s * 0.107, 0.073, 0.128],
      [s * 0.078, 0.066, 0.17],
      [0, 0.033, 0.189],
    ]);
  }
  ball(head, trim, 0, 0.108, 0.173, 0.022, 0.039, 0.022);
  ball(head, ivory, 0, -0.014, 0.177, 0.015, 0.03, 0.019);
  ball(head, hair, 0, -0.063, 0.171, 0.031, 0.007, 0.009);
  spine.remove(head);
  batch(skirt);
  batch(spine);
  batch(head);
  spine.add(head);
  const arms = [-1, 1].map((side) => {
    const shoulder = group(spine, side * 0.208, 0.408),
      fore = group(shoulder, 0, -0.295);
    ball(shoulder, dress, 0, -0.113, 0, 0.104, 0.208, 0.115);
    tailor(
      fore,
      dress,
      [
        [-0.24, 0.117, 0.132],
        [-0.053, 0.079, 0.079],
        [0, 0.084, 0.085],
      ],
      0.035,
      12,
    );
    ball(fore, ivory, 0, -0.275, 0.008, 0.051, 0.108, 0.036);
    mesh(
      fore,
      new T.TorusGeometry(0.112, 0.01, 5, 16),
      trim,
      0,
      -0.236,
    ).rotation.x = pi / 2;
    batch(fore);
    return { side, shoulder, fore };
  });
  const shade = mesh(
    root,
    new T.CircleGeometry(0.52, 22),
    new T.MeshBasicMaterial({
      color: 0x100617,
      transparent: true,
      opacity: 0.49,
    }),
    0,
    0.023,
  );
  shade.rotation.x = -pi / 2;
  const aura = flare(head, glow, 0xff2311, 0, 0.025, 0.23, 0.53);
  function pose(
    t: number,
    fear: number,
    moving: boolean,
    attack: number,
    hurt: number,
  ) {
    const beat = t * 5.95 + id * 0.63,
      sway = Math.sin(beat),
      dance = 1 - fear;
    eyes.color.setHex(fear > 0.41 ? 0xff4311 : 0x251625);
    dress.emissive.setHex(0xff390d);
    dress.emissiveIntensity = hurt * 0.84;
    aura.material.opacity = fear * 0.85;
    head.rotation.y =
      0.16 * Math.sin(beat - 0.37) + fear * 0.46 * Math.cos(id * 12 + t);
    head.rotation.z = 0.17 * sway + fear * 0.64 * Math.sin(id + 1.52 * t);
    spine.rotation.y = 0.19 * sway;
    spine.rotation.z = 0.132 * Math.cos(beat) * dance;
    spine.rotation.x =
      fear * (0.28 + 0.14 * Math.sin(beat) - attack * 0.68) - hurt * 0.4;
    spine.position.x = 0.089 * dance * sway;
    spine.position.y =
      0.936 +
      0.028 * Math.cos(beat * 2) +
      fear * (0.055 * Math.sin(t * 4) + attack * 0.16);
    skirt.rotation.y = 0.21 * Math.sin(beat - 0.4);
    skirt.rotation.x = (moving ? -0.12 : 0) + 0.045 * sway;
    for (const { side, shoulder, fore } of arms) {
      shoulder.rotation.z =
        side *
        (0.46 +
          dance * (0.55 + 0.61 * Math.cos(beat * 0.5 + side)) +
          fear * (-0.17 + 0.21 * side * Math.sin(beat) + attack * 0.77));
      shoulder.rotation.x =
        -0.59 +
        dance * 0.61 * Math.sin(beat + side) -
        fear * (0.53 + 0.35 * side * Math.cos(beat) + 0.76 * attack);
      fore.rotation.x =
        -1.19 +
        dance * 0.59 * Math.cos(beat * 2) +
        fear * (0.55 + 0.23 * Math.cos(beat + side));
      fore.rotation.z = side * (0.45 + 0.42 * Math.sin(beat + side));
    }
  }
  return { root, pose };
}
export function dressUp(
  person: ReturnType<typeof actor>,
  atlas: T.Texture,
  glow: T.Texture,
  mask: T.Texture,
  bride = false,
) {
  const { head, spine, cloth, capeMat, gold, light } = person.rig;
  const crown = group(head),
    veil = group(head),
    stones = lit(0xff425a),
    ruby = tile(atlas, 4);
  for (let j = -5; j <= 5; j++) {
    const a = j * 0.24,
      x = 0.176 * Math.sin(a),
      z = 0.176 * Math.cos(a),
      h = 0.09 + 0.076 * Math.cos(a);
    ball(crown, gold, x, 0.201, z, 0.029, h * 0.48, 0.023);
    ball(crown, stones, x, 0.204, z + 0.023, 0.011, h * 0.25, 0.012);
  }
  const porcelain = new T.MeshBasicMaterial({
    map: mask,
    side: T.DoubleSide,
    color: 0xffead1,
  });
  tailor(
    crown,
    porcelain,
    [
      [-0.124, 0.061, 0.056, 0.104],
      [-0.1, 0.102, 0.099, 0.074],
      [-0.036, 0.149, 0.144, 0.046],
      [0.027, 0.166, 0.166, 0.038],
      [0.089, 0.162, 0.155, 0.041],
      [0.143, 0.141, 0.135, 0.058],
      [0.16, 0.124, 0.118, 0.061],
    ],
    0,
    32,
    -1.32,
    1.32,
  );
  const shoulder = group(spine);
  for (const side of [-1, 1]) {
    line(crown, gold, 0.005, [
      [side * 0.169, 0.1, 0.049],
      [side * 0.181, -0.065, 0.051],
      [side * 0.166, -0.238, 0.084],
    ]);
    for (let i = 0; i < 4; i++)
      ball(crown, gold, side * 0.175, 0.034 - i * 0.086, 0.087, 0.012);
    for (let j = 0; j < 3; j++)
      ball(
        shoulder,
        gold,
        side * (0.19 + j * 0.024),
        0.5 - j * 0.035,
        0,
        0.102,
        0.055,
        0.135,
      );
  }
  const sash = tile(atlas, 4, 0xffd473);
  tailor(
    shoulder,
    sash,
    [
      [0.373, 0.235, 0.206],
      [0.492, 0.294, 0.192],
      [0.63, 0.147, 0.149],
    ],
    0.069,
    32,
  );
  batch(shoulder);
  tailor(
    veil,
    ruby,
    [
      [-1.38, 0.54, 0.36, -0.33],
      [-0.8, 0.352, 0.26, -0.17],
      [-0.23, 0.196, 0.179, -0.088],
      [0.135, 0.169, 0.175],
    ],
    0.116,
    36,
    0.91,
    pi * 2 - 0.91,
  );
  batch(veil);
  batch(crown);
  const charm = group(spine, 0, 0.315, -0.219);
  const magic = lit(0xffc895);
  for (const a of [0, pi / 4])
    mesh(charm, new T.TorusGeometry(0.149, 0.01, 6, 4), magic).rotation.z = a;
  mesh(charm, new T.OctahedronGeometry(0.059), magic);
  const glint = flare(charm, glow, 0x89fffc, 0, 0, 0, 0.57);
  let last = -1;
  function fit(role: number, item: number, t: number) {
    if (role !== last) {
      crown.visible = veil.visible = bride || role === 2;
      shoulder.visible = role === 1;
      cloth.color.setHex([0x80c8c8, 0xffc069, 0xf14074][role]);
      capeMat.emissive.setHex([0x73c7e7, 0xf88a1d, 0xdb1654][role]);
      light.color.set(palette[role]);
      last = role;
    }
    veil.rotation.x = 0.14 + 0.06 * Math.cos(t * 3);
    veil.rotation.z = 0.06 * Math.sin(t * 3.45);
    charm.visible = item >= 0;
    if (item >= 0) {
      magic.color.setHex([0x6cc8ff, 0x6effaa, 0xffac55][item]);
      glint.material.color.copy(magic.color);
      charm.rotation.z = t;
    }
  }
  return fit;
}
