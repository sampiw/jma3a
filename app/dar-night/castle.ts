import { causeway, lattice, standards } from "./gatehouse";
import { wick, burn } from "./lamps";
import * as T from "three";
import {
  box,
  group,
  mesh,
  line,
  cyl,
  solid,
  tile,
  lit,
  pi,
  flare,
  batch,
  ball,
} from "./art";

// The rear doors of the first room are the far end of the causeway.
export function castle(scene: T.Scene, atlas: T.Texture, glow: T.Texture) {
  const keep = group(scene),
    cliff = group(scene),
    city = group(cliff),
    road = group(cliff);
  const rock = tile(atlas, 5, 0x998994),
    wall = tile(atlas, 3, 0xaea4ae),
    cedar = tile(atlas, 2, 0x956460),
    tilework = tile(atlas, 4, 0xabb2b5),
    arches = tile(atlas, 0, 0xb2ad9a),
    gold = solid(0xcc8b42, 0.45, 0.39),
    deep = solid(0x111223),
    jade = tile(atlas, 4, 0x1e695f),
    wine = solid(0x78092a),
    fire = lit(0xffbf61),
    mist = lit(0x6cded4),
    ember = lit(0xeb7023);
  const flames: T.Sprite[] = [];
  const glass = lattice(true),
    screen = lattice();
  screen.vertexColors = true;
  const wind = standards(cliff, glow);
  const dim = { value: 0 };
  for (const m of [fire, ember, screen, glass, mist]) wick(m, dim);
  const halo = new T.MeshBasicMaterial({
    map: glow,
    color: 0xff7b21,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    opacity: 0.43,
  });
  function windowBay(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rot = 0,
    parent = city,
  ) {
    const bay = group(parent, x, y, z);
    bay.rotation.y = rot;
    const panel = new T.PlaneGeometry(w, h);
    const value = 0.56 + 0.41 * Math.sin(x * 13 + y * 7 + z * 9);
    const colors = new T.Float32BufferAttribute(new Float32Array(12), 3);
    for (let i = 0; i < 4; i++)
      colors.setXYZ(i, value, value * 0.85, value * 0.78);
    panel.setAttribute("color", colors);

    mesh(bay, panel, screen);
    box(bay, cedar, 0, -h / 2, 0, w * 1.24, 0.17, 0.38);
    box(bay, gold, 0, -h / 2 + 0.12, 0, w * 1.12, 0.054, 0.29);
    if (value > 0.42)
      mesh(bay, new T.PlaneGeometry(w * 2.25, h * 1.5), halo, 0, 0, 0.05);
  }
  function tower(
    x: number,
    z: number,
    w: number,
    h: number,
    parent = city,
    base = -10,
  ) {
    box(parent, wall, x, (h + base) / 2, z, w, h - base, w);
    for (const y of [h - 4.7, h - 1.15, h - 0.6, h])
      box(parent, cedar, x, y, z, w + 0.32, 0.25, w + 0.32);
    for (const s of [-1, 1]) {
      box(
        parent,
        tilework,
        x + s * w * 0.434,
        (h + Math.max(0, base)) / 2,
        z + w * 0.503,
        w * 0.11,
        h - Math.max(0, base),
        0.14,
      );
      box(
        parent,
        cedar,
        x + s * w * 0.495,
        (h + Math.max(0, base)) / 2,
        z + w * 0.51,
        0.18,
        h - Math.max(0, base),
        0.21,
      );
    }
    for (let i = -1; i <= 1; i++) {
      const a = x + i * w * 0.247;
      box(parent, arches, a, h - 2.9, z + w * 0.5 + 0.02, w * 0.24, 3.25, 0.12);
      for (const side of [-1, 1]) {
        box(
          parent,
          deep,
          a + side * w * 0.04,
          h - 2.95,
          z + w * 0.5 + 0.105,
          w * 0.065,
          1.74,
          0.07,
        );
        box(
          parent,
          i === 0 ? fire : ember,
          a + side * w * 0.04,
          h - 2.82,
          z + w * 0.5 + 0.145,
          w * 0.032,
          1.31,
          0.026,
        );
      }
      for (let j = 0; j < 4; j++)
        box(
          parent,
          deep,
          a,
          h - 3.5 + j * 0.39,
          z + w * 0.5 + 0.17,
          w * 0.19,
          0.057,
          0.04,
        );
    }
    for (let k = 0; k < 6; k++) {
      const dx = (k / 5 - 0.5) * w;
      for (const sign of [-1, 1])
        box(
          parent,
          wall,
          x + dx,
          h + 0.42,
          z + sign * w * 0.5,
          w * 0.077,
          0.83,
          0.4,
        );
    }
    box(parent, cedar, x, h + 0.54, z, w * 0.78, 1, w * 0.78);
    cyl(parent, jade, x, h + 2.07, z, 0.12, w * 0.71, 2.9, 4).rotation.y =
      pi / 4;
    cyl(parent, gold, x, h + 4, z, 0.022, 0.058, 1.75, 6);
    for (let k = 0; k < 3; k++)
      ball(parent, gold, x, h + 3.52 + k * 0.36, z, 0.23 - k * 0.062);
  }
  tower(0, -17, 6.7, 22, keep, 7.56);
  for (let j = -1; j <= 1; j++)
    windowBay(j * 1.74, 13.17, -13.54, 1.44, 6.4, 0, keep);
  // The ribs of the crown catch the moon above the keep.
  for (let j = 0; j < 8; j++) {
    const arm = group(keep, 0, 23, -17);
    arm.rotation.y = (j * pi) / 4;
    line(arm, gold, 0.062, [
      [0, 0, 3.52],
      [0, 1.1, 2.4],
      [0, 3, 0.78],
      [0, 4.55, 0],
    ]);
  }
  cyl(keep, jade, 0, 25, -17, 0.12, 2.23, 4, 8);
  cyl(keep, gold, 0, 27.63, -17, 0.025, 0.09, 2, 8);
  ball(keep, fire, 0, 27.44, -17, 0.23);
  batch(keep);
  for (const s of [-1, 1]) {
    tower(s * 8, 16.2, 5.6, s === 1 ? 13.55 : 14.5);
    tower(s * 14, 3, 4.3, s === 1 ? 19 : 17);
    tower(s * 19, 13, 5, 10.8);
    tower(s * 25, 6, 6.5, 16);
    box(city, wall, s * 24.2, -4, 8, 25.8, 25, 7.6);
    // Deep, projecting galleries on the two flanking towers.
    box(city, gold, s * 8, 9.38, 19.78, 2.05, 0.11, 0.12);
    for (let level = 0; level < 2; level++) {
      const y = 2.53 + level * 4.12;
      for (let k = -1; k <= 1; k++) {
        windowBay(s * 8 + k * 1.5, y, 19.09, 1.27, 3.16);
        windowBay(s * 5.18, y, 16.2 + k * 1.42, 1.16, 3.16, (-s * pi) / 2);
      }
      box(city, cedar, s * 8, y + 1.87, 16.2, 6.26, 0.29, 6.26);
      box(city, gold, s * 8, y + 1.72, 16.2, 6.13, 0.068, 6.13);
    }
    for (let k = 0; k < 10; k++)
      windowBay(s * (11.65 + 2 * k), 6.3, 12.1, 1.15, 2.75);
    for (const dx of [-1, 1]) {
      box(city, tilework, s * 8 + dx * 2.52, 4.46, 19.12, 0.46, 8.92, 0.22);
      box(city, cedar, s * 8 + dx * 2.52, 4.46, 19.24, 0.1, 8.92, 0.12);
    }
    box(city, wall, s * 4, 0, 13.5, 3.66, 16, 0.64);
    box(city, tilework, s * 3.76, 4.05, 13.9, 2.95, 8, 0.23);
    box(city, wine, s * 4.52, 5.4, 14.08, 1.15, 6.5, 0.06);
    for (const e of [-1, 1])
      box(city, gold, s * 4.52 + e * 0.52, 5.4, 14.13, 0.038, 6.4, 0.055);
    for (const y of [2.8, 6.6]) {
      box(city, gold, s * 4.52, y, 14.13, 0.66, 0.66, 0.065).rotation.z =
        pi / 4;
      box(city, wine, s * 4.52, y, 14.18, 0.44, 0.44, 0.065).rotation.z =
        pi / 4;
    }
    for (let i = 0; i < 29; i++)
      box(
        city,
        wall,
        s * (i + 0.4),
        8.92,
        i < 11 ? 13.5 : 11.38,
        0.54,
        1.15,
        0.67,
      );
    for (let i = 0; i < 9; i++)
      box(city, arches, s * (12 + i * 1.99), 5, 11.86, 1.94, 5, 0.35);
    for (let i = 0; i < 6; i++) {
      const x = s * (13 + (i % 3) * 8),
        z = 20 + i * 6;
      cyl(city, rock, x, -12, z, 1, 10, 18 + i * 1.9, 5).rotation.z = s * 0.18;
    }
  }
  box(city, cedar, 0, 6.8, 13.68, 10.8, 3.6, 0.61);
  box(city, tilework, 0, 7.35, 14.03, 10.8, 1.33, 0.21);
  box(city, jade, 0, 8.53, 13.6, 11.5, 0.58, 2.9);
  box(city, gold, 0, 8.21, 13.6, 11.6, 0.09, 2.98);
  for (let i = -9; i <= 9; i++)
    box(city, cedar, i * 0.55, 7.99, 14.42, 0.24, 0.39, 1);
  const arch = (
    g: T.Group,
    m: T.Material,
    x: number,
    z: number,
    r: number,
    h: number,
    thickness: number,
  ) => {
    for (const s of [-1, 1])
      line(
        g,
        m,
        thickness,
        [
          [0, 0],
          [0, 0.8],
          [0, 1],
          [0.07, 1.28],
          [0.02, 1.52],
          [-0.17, 1.86],
          [-0.56, 2.14],
          [-1, 2.35],
        ].map(([a, b]) => [x + s * (1 + a) * r, (b * h) / 2.35, z]),
      );
  };
  arch(city, cedar, 0, 14.06, 2.59, 6.34, 0.4);
  arch(city, gold, 0, 14.42, 2.52, 6.34, 0.087);
  arch(city, fire, 0, 14.41, 2.27, 6, 0.03);
  arch(city, gold, 0, 14.3, 2.92, 6.64, 0.1);
  for (const s of [-1, 1]) {
    cyl(city, rock, s * 2.56, 1.46, 14.54, 0.29, 0.39, 2.92, 10);
    for (const y of [0.18, 2.73, 3])
      cyl(city, gold, s * 2.56, y, 14.53, 0.45, 0.45, 0.18, 10);
  }
  // Pierced eight-point seal, hung in front of the gate's carved lintel.
  const crest = group(city, 0, 7.28, 14.99);
  for (let i = 0; i < 8; i++) {
    const ray = group(crest);
    ray.rotation.z = (i * pi) / 4;
    line(ray, gold, 0.056, [
      [0, 1.19, 0],
      [0.26, 0.62, 0],
      [0, 0.25, 0],
      [-0.26, 0.62, 0],
      [0, 1.19, 0],
    ]);
    mesh(ray, new T.OctahedronGeometry(0.12), fire, 0, 0.73, 0).scale.y = 2;
  }
  mesh(crest, new T.TorusGeometry(0.42, 0.045, 6, 32), fire);
  mesh(crest, new T.OctahedronGeometry(0.19), mist).scale.y = 1.64;
  mesh(crest, new T.PlaneGeometry(4, 4), halo, 0, 0, 0.3);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const x = s * (3.29 + 0.43 * j),
        y = 5.25 - 0.75 * j;
      cyl(city, gold, x, (y + 8.18) / 2, 14.85, 0.018, 0.018, 8.18 - y, 4);
      cyl(city, gold, x, y + 0.21, 14.85, 0.03, 0.22, 0.28, 8);
      cyl(city, glass, x, y - 0.18, 14.85, 0.18, 0.14, 0.53, 8);
      cyl(city, gold, x, y - 0.57, 14.85, 0.21, 0.01, 0.27, 8);
      mesh(city, new T.PlaneGeometry(2.6, 2.6), halo, x, y - 0.15, 15.06);
    }
  }
  batch(city);
  causeway(road, atlas);

  for (let i = 0; i < 9; i++) {
    const z = 15 + i * 4;
    for (const s of [-1, 1]) {
      box(road, rock, s * 1.9, -0.42, z, 3.8, 0.8, 4);
      box(road, tilework, s * 2.88, 0.008, z, 0.54, 0.014, 4);
      box(road, gold, s * 2.56, 0.02, z, 0.056, 0.015, 4);
      box(road, cedar, s * 3.68, 0.32, z, 0.36, 0.75, 4);
      box(road, rock, s * 3.68, 0.74, z, 0.52, 0.13, 4);
      if (i % 2 === 0) {
        const x = s * 3.56;
        box(road, tilework, x, 0.6, z, 0.83, 1.6, 0.83);
        box(road, gold, x, 1.43, z, 1, 0.12, 1);
        cyl(road, deep, x, 1.62, z, 0.29, 0.4, 0.38, 8);
        cyl(road, glass, x, 2.12, z, 0.24, 0.26, 0.71, 8);
        for (let j = 0; j < 6; j++)
          cyl(
            road,
            deep,
            x + 0.25 * Math.cos((j * pi) / 3),
            2.12,
            z + 0.25 * Math.sin((j * pi) / 3),
            0.023,
            0.023,
            0.72,
            4,
          );
        cyl(road, gold, x, 2.71, z, 0.02, 0.38, 0.55, 8);
        flames.push(flare(cliff, glow, 0xff841b, x, 2.14, z, 4.7));
        for (const y of [1.79, 1.88, 2.37, 2.46])
          cyl(road, gold, x, y, z, 0.283, 0.283, 0.036, 12);
        cyl(road, gold, x, 3.02, z, 0.014, 0.065, 0.24, 6);
        mesh(road, new T.OctahedronGeometry(0.083), gold, x, 3.13, z);
      }
    }
    for (const a of [0, pi / 4]) {
      for (const sign of [-1, 1]) {
        box(
          road,
          mist,
          sign * 0.28 * Math.cos(a),
          0.011,
          z - sign * 0.28 * Math.sin(a),
          0.022,
          0.014,
          0.56,
        ).rotation.y = a;
        box(
          road,
          mist,
          sign * 0.28 * Math.sin(a),
          0.011,
          z + sign * 0.28 * Math.cos(a),
          0.56,
          0.014,
          0.022,
        ).rotation.y = a;
      }
    }
  }
  // Wind has driven loose slate and pomegranate petals to the parapets.
  let seed = 427;
  const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  for (let j = 0; j < 228; j++) {
    const r = 0.022 + random() * 0.077,
      petal = j % 3 === 0;
    const x = (j % 2 ? 1 : -1) * (3.46 - random() ** 3 * (petal ? 3.3 : 1.18));
    const fragment = mesh(
      road,
      new T.OctahedronGeometry(1),
      petal ? wine : rock,
      x,
      0.022,
      14 + random() * 34,
    );
    fragment.rotation.y = random() * pi;
    fragment.scale.set(r, petal ? 0.009 : r * 0.51, r * (petal ? 1.58 : 0.84));
  }
  batch(road);
  const portals = [0xcf7aff, 0xffb746].map((color, i) => {
    const x = (i ? 1 : -1) * 3.55,
      z = -7.6;
    const frame = group(scene),
      body = group(frame),
      light = lit(color);
    arch(body, gold, x, z, 1.17, 3.6, 0.093);
    arch(body, light, x, z, 1.05, 3.42, 0.041);
    mesh(
      body,
      new T.TorusGeometry(1.14, 0.042, 6, 36),
      light,
      x,
      0.06,
      z,
    ).rotation.x = pi / 2;
    batch(body);
    flare(frame, glow, color, x, 1.38, z, 5.6, 0.95);
    const eye = group(frame, x, 1.45, z);
    for (const a of [0, pi / 4]) {
      mesh(eye, new T.TorusGeometry(0.56, 0.026, 5, 4), light).rotation.z = a;
    }
    ball(eye, light, 0, 0, 0, 0.109, 0.29, 0.11);
    return { frame, eye };
  });
  return (
    t: number,
    pos: T.Vector3,
    fork: boolean,
    crossing: boolean,
    dark: number,
  ) => {
    keep.visible = pos.z > -18;
    dim.value = dark;
    halo.opacity = 0.43 * burn(0, -13, dark);
    cliff.visible = crossing || pos.z > 6;
    if (cliff.visible) {
      wind(t);
      flames.forEach(
        (f, i) => (f.material.opacity = 0.84 + 0.15 * Math.cos(t * 7 + i)),
      );
    }
    for (const { frame, eye } of portals) {
      frame.visible = fork;
      eye.rotation.z = t * 0.48;
      eye.position.y = 1.5 + 0.13 * Math.cos(t * 2);
    }
  };
}
