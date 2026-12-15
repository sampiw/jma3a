import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { glow, gradient } from "../../midnight/art";
import {
  height,
  planters,
  tables,
  railX,
  mirrorX,
  mirrorZ,
  wallZ,
} from "./movement";
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const PI = Math.PI;
export function street(
  scene: T.Scene,
  atlas: T.Texture,
  facades: T.Texture,
  sky: T.Texture,
) {
  for (const t of [atlas, facades, sky]) {
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
  }
  const dome = new T.Mesh(
    new T.SphereGeometry(190, 40, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { sky: { value: sky } },
      vertexShader:
        "varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 dir;uniform sampler2D sky;
 void main(){vec3 d=normalize(dir);float a=atan(d.x,-d.z);
 vec3 c=texture2D(sky,vec2(acos(cos(1.26+a*1.6))/3.14159,clamp(.18+asin(d.y)*1.32,.02,.99))).rgb;
 c=mix(vec3(.094,.04,.085),c,smoothstep(-.14,.025,d.y));
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  dome.renderOrder = -10;
  scene.add(dome);
  scene.fog = new T.FogExp2(0x936388, 0.017);
  const main = new T.DirectionalLight(0xffdab3, 2.05),
    rim = new T.DirectionalLight(0x80ccff, 2.25);
  main.position.set(-5, 7, 6);
  rim.position.set(5, 4, -8);
  const windowLight = new T.PointLight(0xffa55d, 12, 7, 1.5),
    tramLight = new T.PointLight(0xff7036, 12, 9, 1.65);
  windowLight.position.set(-5.94, 2.37, 5.72);
  scene.add(
    main,
    rim,
    new T.HemisphereLight(0xffecff, 0x9367ba, 1.47),
    windowLight,
    tramLight,
  );
  const lit = (color: number) => new T.MeshBasicMaterial({ color });
  const matte = (color: number) => new T.MeshLambertMaterial({ color });
  const ivory = matte(0xd4ae94),
    brass = new T.MeshStandardMaterial({
      color: 0xeeb66d,
      metalness: 0.4,
      roughness: 0.33,
    });
  const wood = matte(0x84462e),
    iron = matte(0x181427),
    ink = matte(0x112b41),
    green = matte(0x006259),
    wine = matte(0x8e1532),
    cushion = matte(0xa62b26);
  const lemon = lit(0xffdb55),
    hot = lit(0xffefaa),
    aqua = lit(0x33ecff),
    pink = lit(0xff507c);
  const spark = gradient(),
    cube = new T.BoxGeometry(),
    cylinder = new T.CylinderGeometry(1, 1, 1, 12),
    sphere = new T.SphereGeometry(1, 10, 7),
    bead = new T.IcosahedronGeometry(1, 0);
  const root = new T.Group(),
    tram = new T.Group();
  scene.add(tram);
  let parent = root;
  function shape(
    g: T.BufferGeometry,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
  ) {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    parent.add(o);
    return o;
  }
  function box(
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    return shape(cube, m, x, y, z, w, h, d);
  }
  function cyl(
    m: T.Material,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
  ) {
    return shape(cylinder, m, x, y, z, r, h, r);
  }
  function line(m: T.Material, p: T.Vector3, q: T.Vector3, r: number) {
    const c = p.clone().lerp(q, 0.5),
      o = cyl(m, c.x, c.y, c.z, r, p.distanceTo(q));
    o.quaternion.setFromUnitVectors(v(0, 1, 0), q.clone().sub(p).normalize());
    return o;
  }
  const tiles = Array.from({ length: 13 }, (_, i) => {
    const n = i < 9 ? 3 : 2,
      k = i < 9 ? i : i - 9,
      t = (i < 9 ? atlas : facades).clone();
    t.repeat.set(1 / n - 0.009, 1 / n - 0.009);
    t.offset.set(
      (k % n) / n + 0.0045,
      1 - (Math.floor(k / n) + 1) / n + 0.0045,
    );
    t.needsUpdate = true;
    return new T.MeshBasicMaterial({
      map: t,
      color: i === 4 || i === 2 ? 0xb5bcf4 : 0xffffff,
    });
  });
  const shadow = new T.MeshBasicMaterial({
    map: spark,
    color: 0x110b21,
    depthWrite: false,
    transparent: true,
    opacity: 0.96,
  });
  function ao(x: number, y: number, z: number, w: number, d: number) {
    shape(
      new T.PlaneGeometry(1, 1),
      shadow,
      x,
      y + 0.012,
      z,
      w,
      d,
      1,
    ).rotation.x = -PI / 2;
  }
  function face(
    i: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    a = 0,
  ) {
    shape(new T.PlaneGeometry(w, h), tiles[i], x, y, z, 1).rotation.y = a;
  }
  function lamp(x: number, y: number, z: number) {
    cyl(brass, x, y, z, 0.14, 0.436);
    cyl(hot, x, y, z, 0.143, 0.337);
    shape(new T.ConeGeometry(0.204, 0.203, 8), brass, x, y + 0.306, z, 1);
    for (let i = 0; i < 6; i++)
      cyl(
        wood,
        x + 0.143 * Math.sin((i * PI) / 3),
        y,
        z + 0.143 * Math.cos((i * PI) / 3),
        0.011,
        0.37,
      );
    shape(sphere, brass, x, y - 0.244, z, 0.059);
    glow(scene, spark, x, y, z, 2.38, 0xff8a20, 0.6);
  }
  const floral = [
    matte(0x961037),
    matte(0xf22679),
    matte(0xd41268),
    matte(0x175e44),
    matte(0x157c43),
  ];
  function vine(x: number, y: number, z: number) {
    for (let i = 0; i < 62; i++) {
      const a = i * 2.4,
        drop = i % 4 === 0 ? 0.019 * i : 0;
      shape(
        bead,
        floral[i % 5],
        x + Math.cos(a) * 0.158,
        y + Math.sin(i * 0.65) * 0.21 - drop,
        z + Math.sin(a) * 0.85,
        0.15,
        0.145,
        0.21,
      ).rotation.y = a;
    }
  }
  // Each shop is set behind a different projecting stone surround.
  for (const s of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const z = 5 * i - 15,
        x = s * 6.6,
        a = (-s * PI) / 2;
      const tile = (s < 0 ? [8, 10, 7, 7, 1, 10, 12] : [12, 8, 9, 9, 9, 8, 7])[
        i
      ];
      const low = s < 0 && i < 3 ? 2.73 : 0;
      box(ink, x + s * 0.51, 5.9, z, 1, 11.8, 5);
      face(tile, x, low + 2, z, 4.92, 4, a);
      for (let f = 0; f < (low ? 1 : 2); f++) {
        const y = 4 + low + f * 3.91;
        face((i + f) % 3 === 2 ? 11 : 2, x, y + 1.95, z, 4.99, 3.91, a);
        box(ivory, x - 0.25 * s, y, z, 0.79, 0.19, 5.01);
        box(iron, x - 0.646 * s, y + 0.1, z, 0.046, 0.04, 5);
        for (const b of [-1, 1]) {
          const pz = z + 1.18 * b;
          box(ivory, x - 0.37 * s, y + 0.26, pz, 0.83, 0.16, 1.75);
          box(iron, x - s * 0.774, y + 1.02, pz, 0.053, 0.047, 1.76);
          for (let j = -5; j <= 5; j++)
            box(
              iron,
              x - s * 0.765,
              y + 0.648,
              pz + j * 0.15,
              0.026,
              0.715,
              0.029,
            );
          if ((i + f + b) % 2 === 0 && b > 0) vine(x - s * 0.84, y + 0.99, pz);
        }
      }
      const zj = z - 2.47;
      box(tiles[4], x - s * 0.16, 2 + low, zj, 0.53, 4.1, 0.48);
      box(tiles[3], x - s * 0.18, 0.72 + low, zj, 0.55, 1.44, 0.49);
      for (const h of [0.14, 1.44, 3.57, 3.77])
        box(brass, x - s * 0.2, h + low, zj, 0.59, 0.058, 0.56);
      if (i > 0 && i < 6) lamp(x - s * 0.72, 2.77 + low, zj);
      if (s === 1 || i === 5) {
        const width = s === 1 ? 2.54 : 1.35;
        const m = s === 1 ? wine : green;
        box(m, x - s * width * 0.5, 3.64, z, width, 0.113, 4.96).rotation.z =
          s * 0.163;
        box(m, x - s * width, 3.29, z, 0.094, 0.35, 4.96);
        box(brass, x - s * (width + 0.035), 3.14, z, 0.065, 0.035, 4.94);
        for (let j = -6; j <= 6; j++)
          shape(
            sphere,
            m,
            x - s * width,
            3.17,
            z + j * 0.377,
            0.054,
            0.155,
            0.204,
          );
      }
    }
  // Brass barber mirror and striped rotating shop pole.
  box(wood, mirrorX - 0.147, 1.46, mirrorZ, 0.27, 2.93, 3.62);
  for (const d of [-1, 1]) {
    cyl(brass, mirrorX, 1.474, mirrorZ + d * 1.7, 0.075, 2.79);
    box(brass, mirrorX, 1.45 + d * 1.328, mirrorZ, 0.135, 0.096, 3.52);
    for (let j = 0; j < 10; j++)
      shape(
        sphere,
        hot,
        mirrorX + 0.086,
        0.31 + 0.255 * j,
        mirrorZ + d * 1.69,
        0.039,
      );
  }
  lamp(-5.58, 3.09, 5.98);
  const pole = new T.Group();
  scene.add(pole);
  parent = pole;
  cyl(ivory, 0, 0, 0, 0.117, 1.06);
  for (let i = 0; i < 2; i++) {
    const curve = new T.CatmullRomCurve3(
      Array.from({ length: 100 }, (_, j) =>
        v(
          0.11 * Math.sin(j * 0.184 + PI * i),
          j * 0.009 - 0.45,
          0.11 * Math.cos(j * 0.184 + PI * i),
        ),
      ),
    );
    shape(
      new T.TubeGeometry(curve, 64, 0.042, 6, false),
      i ? wine : ink,
      0,
      0,
      0,
      1,
    );
  }
  for (const s of [-1, 1]) cyl(brass, 0, 0.54 * s, 0, 0.144, 0.096);
  pole.position.set(-5.65, 2, 3.95);
  parent = root;
  // Zellige stairs, limestone tread and a bridge terrace.
  const cx = (railX - 6.55) / 2;
  for (let j = 0; j < 21; j++) {
    const y = (j + 1) * 0.13,
      z = 2 - (j + 0.5) / 3;
    box(tiles[3], cx, y * 0.5, z, 3, y, 0.334);
    box(ivory, cx, y - 0.008, z, 3.05, 0.028, 0.35);
    box(wood, cx, y - 0.037, z + 0.169, 3, 0.013, 0.016);
    if (j % 3 === 0) cyl(iron, railX, y + 0.46, z, 0.028, 0.95);
  }
  line(brass, v(railX, 0.95, 2), v(railX, 3.68, -5), 0.045);
  line(brass, v(railX, 3.68, -5), v(railX, 3.68, -16.5), 0.045);
  for (let j = 0; j < 22; j++)
    cyl(iron, railX, 3.2, -5 - j * 0.52, 0.024, 0.95);
  for (let j = 0; j < 6; j++) {
    box(tiles[4], cx, 1.356, -6 - j * 2, 3, 2.71, 2.001);
    box(tiles[5], cx, 2.71, -6 - j * 2, 3, 0.034, 2.001);
    box(tiles[3], railX, 0.78, -6 - j * 2, 0.042, 1.56, 2.002);
  }
  for (let i = 0; i < 6; i++)
    box(tiles[3], railX + 0.433 + i * 0.866, 0.445, wallZ, 0.867, 0.89, 0.44);
  box(ivory, -0.95, 0.897, wallZ, 5.22, 0.085, 0.521);
  box(brass, -0.95, 0.819, wallZ + 0.229, 5.2, 0.032, 0.025);
  ao(-0.95, 0, wallZ, 9, 1.8);
  // Tables, woven cane chairs, tray and glasses.
  for (const [x, z] of tables) {
    ao(x, 0, z, 3.08, 4.4);
    cyl(iron, x, 0.425, z, 0.068, 0.85);
    cyl(iron, x, 0.063, z, 0.34, 0.11);
    cyl(brass, x, 0.854, z, 0.509, 0.063);
    cyl(tiles[3], x, 0.89, z, 0.488, 0.014);
    for (const s of [-1, 1]) {
      const cz = z + s * 0.814;
      cyl(cushion, x, 0.465, cz, 0.267, 0.078);
      for (const k of [-1, 1])
        for (const t of [-1, 1])
          line(
            wood,
            v(x + k * 0.216, 0.015, cz + t * 0.188),
            v(x + k * 0.15, 0.484, cz + t * 0.141),
            0.023,
          );
      for (let j = -5; j <= 5; j++) {
        const a = j * 0.224;
        cyl(
          wood,
          x + Math.sin(a) * 0.262,
          0.725,
          cz + s * 0.264 * Math.cos(a),
          0.014,
          0.49,
        );
      }
      for (let j = 0; j < 4; j++)
        shape(
          new T.TorusGeometry(0.27, 0.017, 5, 15, 2.44),
          j === 3 ? brass : wood,
          x,
          0.78 + j * 0.065,
          cz,
          1,
        ).rotation.set((s * PI) / 2, 0, 0.35);
      cyl(ivory, x + s * 0.24, 0.92, z, 0.093, 0.023);
      cyl(brass, x + s * 0.24, 0.986, z, 0.044, 0.116);
    }
    cyl(hot, x, 1.04, z, 0.068, 0.283);
    cyl(brass, x, 1.18, z, 0.089, 0.05);
    glow(scene, spark, x, 1.05, z, 1.17, 0xff951e, 0.54);
  }
  for (const [x, z] of planters) {
    const y = height(x, z);
    ao(x, y, z, 2.5, 2.3);
    shape(
      new T.LatheGeometry(
        [
          [0.212, 0],
          [0.35, 0.316],
          [0.34, 0.5],
          [0.261, 0.672],
          [0.28, 0.73],
          [0.227, 0.74],
        ].map((p) => new T.Vector2(...p)),
        16,
      ),
      green,
      x,
      y,
      z,
      1,
    );
    cyl(brass, x, y + 0.68, z, 0.286, 0.04);
    for (let j = 0; j < 19; j++) {
      const a = j * 2.4;
      shape(
        sphere,
        floral[3 + (j % 2)],
        x + 0.22 * Math.sin(a),
        y + 1 + 0.14 * Math.sin(j),
        z + 0.22 * Math.cos(a),
        0.09,
        0.46,
        0.047,
      ).rotation.set(0.56 + 0.24 * Math.sin(j), a, 0.12, "YXZ");
    }
  }
  const oranges = [matte(0xff7705), matte(0xf8be05), matte(0xafd630)];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) {
      const x = -5.2 - j * 0.44,
        y = 0.52 + j * 0.415,
        z = 8.89 + i * 0.71;
      box(wood, x, y * 0.5, z, 0.51, y, 0.71);
      cyl(wood, x, y, z, 0.319, 0.18);
      for (let k = 0; k < 3; k++)
        cyl(brass, x, y - 0.061 + k * 0.071, z, 0.323, 0.014);
      for (let k = 0; k < 23; k++) {
        const a = k * 2.4,
          r = Math.sqrt(k / 23) * 0.269;
        shape(
          sphere,
          oranges[(i + j) % 3],
          x + Math.sin(a) * r,
          y + 0.273 - 0.63 * r,
          z + Math.cos(a) * r,
          0.068,
        );
      }
    }
  // Strings recede towards the tower.
  for (const z of [-12, -5, 2, 9, 15]) {
    let prev = v(-6, 6.85, z);
    for (let j = 1; j <= 30; j++) {
      const point = v(-6 + j * 0.4, 6.85 - Math.sin((j * PI) / 30) * 1.72, z);
      line(iron, prev, point, 0.014);
      shape(
        sphere,
        j % 5 ? hot : j % 2 ? pink : aqua,
        point.x,
        point.y - 0.08,
        z,
        0.063,
      );
      if (j % 3 === 0)
        glow(scene, spark, point.x, point.y - 0.08, z, 1.31, 0xffb234, 0.5);
      prev = point;
    }
  }
  // Clock tower, waterfront palms and the moving tram.
  for (const s of [-1, 1]) {
    box(tiles[3], 0, 0.323, s * 15.77, 17, 0.65, 0.5);
    box(ivory, 0, 0.681, s * 15.77, 17, 0.072, 0.56);
    for (let i = 0; i < 2; i++)
      box(iron, 0, 0.024, s * (17.4 + i * 1.7), 60, 0.04, 0.102);
  }
  for (const x of [-8, 8]) {
    cyl(wood, x, 4, -19, 0.23, 8);
    for (let j = 0; j < 24; j++) {
      const a = j * 2.4;
      const leaf = shape(
        sphere,
        floral[3 + (j % 2)],
        x + 1.24 * Math.sin(a),
        7.99 + Math.sin(j) * 0.58,
        -19 + 1.24 * Math.cos(a),
        0.29,
        0.085,
        1.56,
      );
      leaf.rotation.set(0.38 + 0.5 * Math.sin(j), a, 0.32, "YXZ");
    }
  }
  for (let i = 0; i < 4; i++)
    box(tiles[4], 2, 1.72 + 3.44 * i, -30, 4, 3.46, 4);
  box(tiles[6], 2, 12.2, -30, 4.21, 4.21, 4.21);
  for (const y of [5.8, 9.94, 14.36]) box(brass, 2, y, -30, 4.43, 0.19, 4.43);
  shape(new T.ConeGeometry(3, 0.95, 4), green, 2, 14.91, -30, 1).rotation.y =
    PI / 4;
  cyl(brass, 2, 15.91, -30, 0.046, 1.45);
  for (let j = 0; j < 4; j++)
    shape(sphere, lemon, 2, 15.44 + j * 0.3, -30, 0.172 - j * 0.027);
  parent = tram;
  box(wine, 0, 1.61, 0, 19, 2.91, 2.66);
  for (let j = -2; j < 3; j++) face(0, j * 3.8, 1.62, 1.339, 3.806, 2.97);
  box(ink, 9.511, 2, 0, 0.05, 1.52, 2.52);
  box(hot, 9.55, 1.03, 0, 0.07, 0.075, 2.2);
  for (const x of [-8, -4, 4, 8])
    cyl(iron, x, 0.32, 1.17, 0.317, 0.22).rotation.x = PI / 2;
  // Batch the fixed geometry by material, preserving texture coordinates.
  for (const group of [root, tram]) {
    const batches = new Map<T.Material, T.BufferGeometry[]>();
    for (const o of group.children as T.Mesh<T.BufferGeometry, T.Material>[]) {
      o.updateMatrix();
      const gs = batches.get(o.material) ?? [];
      const g = o.geometry.index
        ? o.geometry.toNonIndexed()
        : o.geometry.clone();
      gs.push(g.applyMatrix4(o.matrix));
      batches.set(o.material, gs);
    }
    group.clear();
    for (const [m, gs] of batches) {
      group.add(new T.Mesh(mergeGeometries(gs), m));
      gs.forEach((g) => g.dispose());
    }
  }
  scene.add(root);
  return (t: number) => {
    pole.rotation.y = t * 1.8;
    tram.position.set(((t * 5.1 + 19) % 68) - 34, 0, -18.35);
    tramLight.position.set(tram.position.x + 9, 2, -13);
    windowLight.intensity =
      10 + Math.pow(Math.max(0, Math.cos(t * 0.92)), 8) * 13;
  };
}
