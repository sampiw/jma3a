import * as T from "three";
import {
  group,
  mesh,
  box,
  ball,
  cyl,
  line,
  flare,
  solid,
  tile,
  lit,
  pi,
  batch,
} from "./art";
import { burn, wick } from "./lamps";
import { actor } from "./actors";
import { rooms, origin, size } from "./house";

export function mansion(
  scene: T.Scene,
  atlas: T.Texture,
  robe: T.Texture,
  glow: T.Texture,
  stage: T.Group,
  floor: T.ShaderMaterial,
) {
  const cedar = tile(atlas, 2),
    ivory = tile(atlas, 3, 0xbbb9bd),
    zellij = tile(atlas, 4),
    door = tile(atlas, 1),
    brass = solid(0xbd8036, 0.53, 0.28),
    bronze = solid(0x714322),
    black = solid(0x0c0b17),
    wax = solid(0xffe2ae),
    flame = lit(0xffce78),
    cloth = tile(robe, 2),
    scarlet = solid(0x7f0b28);
  const dim = { value: 0 };
  wick(flame, dim);
  const glass = new T.MeshStandardMaterial({
    color: 0x19203e,
    metalness: 0.62,
    roughness: 0.21,
    emissive: 0x130c24,
  });

  const leaves = [-1, 1].map((s) => {
    const m = door.clone();
    m.map = door.map!.clone();
    m.map.repeat.x /= 2;
    if (s > 0) m.map.offset.x += m.map.repeat.x;
    return m;
  });
  const frames: T.Group[] = [],
    panels: T.Group[][] = [],
    decor: T.Group[] = [],
    links: T.Group[] = [];
  function candle(g: T.Group, x: number, y: number, z: number, h: number) {
    cyl(g, wax, x, y + h / 2, z, 0.047, 0.054, h, 6);
    mesh(
      g,
      new T.OctahedronGeometry(0.043),
      flame,
      x,
      y + h + 0.059,
      z,
    ).scale.y = 2.1;
  }
  function lamp(g: T.Group, x: number, y: number, z: number) {
    cyl(g, brass, x, y + 0.5, z, 0.012, 0.016, 0.84, 4);
    cyl(g, brass, x, y + 0.17, z, 0.022, 0.187, 0.19, 8);
    cyl(g, flame, x, y - 0.09, z, 0.128, 0.097, 0.351, 8);
    cyl(g, brass, x, y - 0.321, z, 0.128, 0.024, 0.15, 8);
    for (let k = 0; k < 6; k++)
      cyl(
        g,
        bronze,
        x + 0.12 * Math.sin((k * pi) / 3),
        y - 0.09,
        z + 0.12 * Math.cos((k * pi) / 3),
        0.016,
        0.012,
        0.36,
        4,
      );
  }
  const colors = [
    solid(0x6a2321),
    solid(0x254b49),
    solid(0x653f26),
    solid(0x1e1d31),
  ];
  for (const [i, r] of rooms.entries()) {
    const z = origin(i),
      frame = group(scene, 0, 0, z);
    frame.add(i === 0 ? stage : stage.clone());
    frames.push(frame);
    mesh(frame, new T.PlaneGeometry(22.4, 26), floor).rotation.x = -pi / 2;
    const fixed = group(frame),
      extra = group(frame);
    decor.push(extra);
    const gates = [];
    for (const end of [-1, 1])
      for (const s of [-1, 1]) {
        const leaf = group(frame, 0, 0, end * 12.94);
        leaf.rotation.y = end > 0 ? pi : 0;
        mesh(
          leaf,
          new T.PlaneGeometry(2.21, 4.96),
          leaves[Number(s > 0)],
          0,
          2.47,
          0,
        );
        mesh(
          leaf,
          new T.TorusGeometry(0.122, 0.021, 5, 16),
          brass,
          -s * 0.73,
          1.99,
          0.056,
        );
        box(leaf, brass, -s * 1.07, 2.42, 0.01, 0.052, 4.88, 0.065);
        batch(leaf);
        gates.push(leaf);
      }
    panels.push(gates);
    const tint = lit(r.color);
    if (i !== 2 && i !== 0) {
      // The closed chambers have coffered ceilings. Leave the riad open to the moon.
      box(fixed, cedar, 0, 8.2, 0, 22, 0.43, 26);
      for (let q = -3; q <= 3; q++) {
        box(fixed, bronze, 0, 7.83, q * 3.9, 21.8, 0.44, 0.22);
        box(fixed, brass, 0, 7.59, q * 3.9, 21.8, 0.047, 0.25);
      }
      for (let j = 0; j < 3; j++) {
        const y = 5.82 + j * 0.67,
          radius = 1.18 + j * 0.7;
        mesh(
          fixed,
          new T.TorusGeometry(radius, 0.055, 5, 16),
          brass,
          0,
          y,
          0,
        ).rotation.x = pi / 2;
        for (let k = 0; k < 8; k++) {
          const a = (k * pi) / 4 + j * 0.393;
          lamp(fixed, radius * Math.sin(a), y - 0.55, radius * Math.cos(a));
        }
      }
    }
    for (const s of [-1, 1]) {
      if (i === 0 || i === 1 || i === 5) {
        for (let j = -2; j <= 2; j++) {
          const x = (size(i) + 0.96) * s,
            p = j * 4.46;
          cyl(fixed, zellij, x, 0.67, p, 0.65, 0.84, 1.34, 8);
          cyl(fixed, ivory, x, 4.52, p, 0.41, 0.53, 6.72, 8);
          for (const h of [1.4, 1.61, 5.6, 6.6, 7.1])
            cyl(fixed, brass, x, h, p, 0.68, 0.68, 0.11, 8);
          if (i === 5) {
            box(fixed, scarlet, x - s * 0.54, 4.1, p, 0.06, 6.3, 1.96);
            for (let k = -1; k <= 1; k++)
              mesh(
                fixed,
                new T.TorusGeometry(0.51, 0.038, 4, 4),
                brass,
                x - s * 0.59,
                4 + k * 0.7,
                p,
              ).rotation.y = pi / 2;
          } else {
            lamp(fixed, x - s * 0.72, 3.4, p);
            flare(extra, glow, r.color, x - s * 0.74, 3.3, p, 3.8, 0.69);
          }
        }
      }
      if (i === 1) {
        const x = s * 6.8;
        for (let j = -2; j <= 2; j++) {
          box(fixed, cedar, x, 0.36, j * 4, 0.9, 0.71, 4);
          for (let n = 0; n < 21; n++)
            candle(
              fixed,
              x + 0.28 * Math.cos(n * 9),
              0.73,
              j * 4 - 1.78 + n * 0.18,
              0.19 + 0.44 * Math.sin(n * 3.7) ** 2,
            );
          flare(extra, glow, 0xff6c14, x, 1.22, j * 4, 4.73, 1);
        }
        for (const j of [-8, 0, 8]) {
          for (let k = 0; k <= 8; k++)
            lamp(fixed, s * (0.42 + k * 0.68), 4.06 + 0.031 * k * k, j);
        }
      }
      if (i === 3) {
        for (let k = -2; k <= 2; k++) {
          const x = s * 9.36,
            p = k * 4.03;
          box(fixed, cedar, x, 3.1, p, 1.34, 6.24, 3.96);
          for (let l = 0; l < 7; l++) {
            box(
              fixed,
              bronze,
              x - s * 0.76,
              0.57 + l * 0.76,
              p,
              0.56,
              0.1,
              3.96,
            );
            for (let j = 0; j < 17; j++) {
              const h = 0.34 + 0.32 * Math.abs(Math.sin(j * 3.73 + k + l));
              const z = p + (j - 8) * 0.216;
              box(
                fixed,
                colors[(l + j + k + 4) % 4],
                x - s * 0.76,
                0.63 + l * 0.76 + h / 2,
                z,
                0.44,
                h,
                0.19,
              );
              if (j % 2)
                box(
                  fixed,
                  brass,
                  x - s * 0.99,
                  0.75 + l * 0.76,
                  z,
                  0.02,
                  0.04,
                  0.18,
                );
            }
          }
          lamp(fixed, x - s * 1.36, 3.3, p + 1.96);
          flare(
            extra,
            glow,
            0xff9133,
            x - s * 1.39,
            3.27,
            p + 1.96,
            3.36,
            0.82,
          );
        }
      }

      if (i === 4) {
        for (let k = -2; k <= 2; k++) {
          const mirror = group(fixed, s * 9.27, 2.61, k * 4.35);
          mirror.rotation.y = (-s * pi) / 2;
          mesh(mirror, new T.CircleGeometry(1.58, 32), glass).scale.y = 1.54;
          for (const width of [1.59, 1.71])
            mesh(
              mirror,
              new T.TorusGeometry(width, 0.045, 5, 32),
              brass,
            ).scale.y = 1.53;
          for (let j = 0; j < 6; j++)
            line(mirror, tint, 0.009, [
              [0, 0.4, 0.025],
              [0.53 * Math.cos(j), 0.69 * Math.sin(j), 0.025],
              [1.27 * Math.cos(j + 0.21), 1.58 * Math.sin(j + 0.21), 0.025],
            ]);
          flare(extra, glow, 0x7156fb, s * 9.13, 2.72, k * 4.35, 5.2, 0.52);
        }
      }
      if (i === 0 || i === 5) {
        for (const p of [-8, -4, 0, 4, 8]) {
          const x = s * 2.95;
          box(fixed, brass, x, 0.025, p, 0.037, 0.018, 4);
          for (let j = 0; j < 6; j++)
            mesh(
              fixed,
              new T.TorusGeometry(0.188, 0.016, 4, 4),
              brass,
              x + s * 0.32,
              0.033,
              p - 1.6 + j * 0.66,
            ).rotation.x = pi / 2;
        }
      }
    }
    if (i === 5) {
      for (const s of [-1, 1]) {
        for (let j = 0; j < 5; j++) {
          const x = s * (3.22 + j * 1.44);
          box(fixed, cloth, x, 4.71, -12.33, 1.27, 6.9, 0.072);
          for (let k = 0; k < 3; k++)
            mesh(
              fixed,
              new T.TorusGeometry(0.5, 0.035, 5, 4),
              brass,
              x,
              2.58 + 0.73 * k,
              -12.24,
            );
        }
      }
      mesh(fixed, new T.CircleGeometry(2.1, 64), black, 0, 5.86, -12.16);
      mesh(
        fixed,
        new T.TorusGeometry(2.11, 0.047, 5, 64),
        tint,
        0,
        5.86,
        -12.13,
      );
      flare(extra, glow, 0xff1133, 0, 5.86, -12, 12, 0.73);
    }
    batch(fixed);
    if (i === rooms.length - 1) continue;
    const bridge = group(scene, 0, 0, z - 20),
      walls = group(bridge);
    links.push(bridge);
    mesh(bridge, new T.PlaneGeometry(4.41, 14.02), floor).rotation.x = -pi / 2;
    box(walls, cedar, 0, 4.96, 0, 4.6, 0.3, 14);
    for (const s of [-1, 1]) {
      for (let j = -2; j <= 2; j++) {
        const p = j * 2.8,
          x = s * 2.23;
        box(walls, ivory, x, 2.45, p, 0.1, 5, 2.82);
        box(walls, zellij, x - s * 0.071, 0.66, p, 0.1, 1.32, 2.82);
        box(walls, brass, x - s * 0.14, 1.36, p, 0.12, 0.065, 2.82);
        box(walls, cedar, x - s * 0.11, 2.45, p - 1.39, 0.27, 4.98, 0.18);
        if (j % 2 === 0) {
          lamp(walls, x - s * 0.31, 2.79, p);
          flare(bridge, glow, 0xff7d26, x - s * 0.39, 2.66, p, 3.7, 0.92);
        }
        box(walls, bronze, s * 1.1, 4.67, p, 2.2, 0.26, 0.22);
      }
    }
    batch(walls);
  }
  const chest = group(scene),
    boxBase = group(chest);
  box(boxBase, cedar, 0, 0.33, 0, 0.93, 0.62, 0.72);
  for (const u of [-1, 1]) {
    box(boxBase, brass, 0.32 * u, 0.35, 0, 0.068, 0.67, 0.754);
    box(boxBase, brass, 0, 0.35 + u * 0.26, 0, 0.95, 0.045, 0.736);
  }
  box(boxBase, flame, 0, 0.59, 0, 0.95, 0.035, 0.76);
  batch(boxBase);
  const gem = mesh(
    chest,
    new T.OctahedronGeometry(0.163),
    lit(0x7effdc),
    0,
    1.17,
    0,
  );
  flare(chest, glow, 0x1affbf, 0, 1.22, 0, 2.48, 1.25);
  const shop = group(scene),
    stand = group(shop);
  const yamna = actor(scene, robe, glow);
  shop.add(yamna.root);
  yamna.rig.cloth.color.setHex(0x994331);
  yamna.rig.capeMat.emissive.setHex(0x813823);
  yamna.rig.light.color.setHex(0xffbc45);
  yamna.root.scale.setScalar(1.19);
  const headdress = group(yamna.rig.head),
    amber = lit(0xffd798);
  // A coin fringe, lapis earrings and a midnight veil catch the oil lamps.
  const indigo = solid(0x291441, 0.14, 0.54);
  ball(headdress, indigo, 0, 0.127, -0.041, 0.188, 0.135, 0.204);
  for (let j = -5; j <= 5; j++) {
    const a = j * 0.244;
    const x = 0.171 * Math.sin(a),
      z = 0.173 * Math.cos(a);
    ball(headdress, brass, x, 0.153, z, 0.026, 0.031, 0.014);
    line(headdress, brass, 0.003, [
      [x, 0.14, z],
      [x, 0.102, z + 0.005],
    ]);
    ball(
      headdress,
      amber,
      x,
      0.094 + 0.012 * Math.abs(j),
      z + 0.012,
      0.01,
      0.018,
      0.007,
    );
  }
  for (const s of [-1, 1]) {
    ball(headdress, indigo, s * 0.164, -0.099, -0.085, 0.091, 0.258, 0.156);
    mesh(
      headdress,
      new T.TorusGeometry(0.044, 0.007, 5, 12),
      brass,
      s * 0.148,
      -0.059,
      0.127,
    );
    mesh(
      headdress,
      new T.OctahedronGeometry(0.021),
      flame,
      s * 0.148,
      -0.116,
      0.127,
    ).scale.y = 1.6;
  }
  batch(headdress);
  box(stand, cedar, 0, 0.44, 0.85, 3.86, 0.88, 0.87);
  box(stand, cloth, 0, 0.51, 1.3, 3.82, 0.81, 0.07);
  for (const y of [0.11, 0.91])
    box(stand, brass, 0, y, 1.31, 3.85, 0.057, 0.08);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 7; k++)
      candle(
        stand,
        s * (0.72 + 0.165 * k),
        0.89,
        0.85 + 0.16 * Math.sin(k * 6.7),
        0.22 + Math.sin(k * 2.4) ** 2 * 0.34,
      );
    lamp(stand, s * 1.5, 2.54, 0.73);
    cyl(stand, bronze, s * 1.7, 1.68, 0.61, 0.034, 0.039, 3.36);
    flare(shop, glow, 0xff9714, s * 1.46, 1.42, 1, 2.71, 0.98);
  }
  for (const r of [1.18, 1.28])
    mesh(stand, new T.TorusGeometry(r, 0.027, 5, 40), brass, 0, 1.83, -0.49);
  for (let k = -3; k <= 3; k++) {
    const jar = group(stand, k * 0.168, 0.89, 1.12 - 0.16 * Math.cos(k));
    const h = 0.091 + 0.045 * Math.sin(k * 2.7);
    cyl(jar, brass, 0, h, 0, 0.057, 0.059, h * 2, 8);
    ball(jar, k % 2 ? amber : glass, 0, h * 2.2, 0, 0.054, 0.041, 0.054);
  }
  batch(stand);
  const omen = actor(scene, robe, glow);
  omen.phantom();
  const glimmers: { item: T.Sprite; x: number; z: number; base: number }[] = [];
  for (const part of [...decor, ...links]) {
    part.traverse((o) => {
      if (o instanceof T.Sprite)
        glimmers.push({
          item: o,
          x: o.position.x,
          z: o.position.z,
          base: o.material.opacity,
        });
    });
  }
  const lantern = new T.PointLight(0xff9238, 12, 8);
  scene.add(lantern);
  const opening = rooms.map(() => 0);
  let gate = 0;
  return (
    t: number,
    dt: number,
    room: number,
    open: boolean,
    pos: T.Vector3,
    lootX: number,
    lootZ: number,
    hasLoot: boolean,
    sanctuary: boolean,
    haunt: number,
    visit: boolean,
    dark = 0,
    crossing = false,
  ) => {
    gate = T.MathUtils.damp(
      gate,
      (crossing && pos.z < 20) || (gate > 0.1 && pos.z > 5.8 && pos.z < 20)
        ? 1
        : 0,
      5,
      dt,
    );
    if (dark !== dim.value) {
      dim.value = dark;
      for (const { item, x, z, base } of glimmers)
        item.material.opacity = base * burn(x, z, dark);
    }
    for (let i = 0; i < rooms.length; i++) {
      const d = pos.z - origin(i);
      frames[i].visible =
        (i === 0 && d > 0) || (i === room + 1 && open) || Math.abs(d) < 32;
      decor[i].visible = Math.abs(d) < 20;
      if (links[i]) links[i].visible = Math.abs(d + 20) < 31;
      opening[i] = T.MathUtils.damp(
        opening[i],
        i < room || (i === room && open) ? 1 : 0,
        3.6,
        dt,
      );
      panels[i].forEach((g, k) => {
        const gap =
          k > 1 && i === 0
            ? gate
            : k > 1
              ? i > 0 && i <= room
                ? 1
                : opening[i - 1] || 0
              : opening[i];
        g.position.x = (k % 2 ? 1 : -1) * (1.1 + gap * 2.2);
        g.visible = gap < 0.99;
      });
    }
    const z = origin(room);
    shop.visible = sanctuary || visit;
    shop.position.set(visit ? 4.74 : 0, 0, z - (visit ? 11.48 : 4));
    if (shop.visible) {
      yamna.animate(t, dt, 0, 0, 0, 0.2, 0);
      yamna.rig.head.rotation.y = -0.11 + 0.16 * Math.sin(t * 0.79);
      yamna.rig.head.rotation.x += 0.043 * Math.sin(t * 2.37);
    }
    omen.root.visible = haunt > 0;
    if (haunt > 0) {
      omen.root.position.set(
        room === 4 ? -pos.x : Math.sin(haunt * 1.33) * 3,
        0,
        z - 8.75,
      );
      omen.root.rotation.y = haunt > 2 ? pi : 0;
      omen.animate(t, dt, 0, 0, 0, 0.5, 0);
    }
    lantern.position.set(
      sanctuary ? shop.position.x : 0,
      2.45,
      sanctuary ? shop.position.z + 2 : pos.z - 2,
    );
    lantern.color.setHex(sanctuary ? 0xff9638 : rooms[room].color);
    lantern.intensity = sanctuary
      ? 19
      : room === 2
        ? 0
        : (haunt > 0 ? Math.sin(t * 16) ** 2 : 0.91) * (6 + Math.sin(t * 5));
    lantern.intensity *= 1 - dark;
    chest.visible = hasLoot && !sanctuary;
    chest.position.set(lootX, 0, z + lootZ);
    gem.position.y = 1.1 + 0.13 * Math.sin(t * 2.8);
    gem.rotation.y = t * 1.95;
  };
}
