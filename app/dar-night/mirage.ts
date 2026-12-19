import * as T from "three";
import { actor } from "./actors";
import { V, group, mesh, solid, lit, flare, pi, clamp } from "./art";
import type { Mask, Bug } from "./masquerade";

const ease = (f: number) => T.MathUtils.smoothstep(f, 0, 1);
function imps(scene: T.Scene, mask: T.Object3D, glow: T.Texture) {
  const brood = group(scene);
  const shell = solid(0xffffff, 0.41, 0.36),
    bronze = solid(0x975732, 0.4, 0.33);
  // Ribbed carapace with a brass crest down the back.
  const carapace = new T.SphereGeometry(0.343, 24, 20);
  const positions = carapace.attributes.position;
  const colors = new T.BufferAttribute(
    new Float32Array(positions.count * 3),
    3,
  );
  const color = new T.Color();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    const band = Math.cos(z * 55 + Math.abs(x) * 6);
    const trim = Math.abs(x) < 0.032 || band > 0.87;
    const radius = 1 + band * 0.064 + (trim ? 0.039 : 0);
    positions.setXYZ(i, x * radius, y * radius, z);
    color.setHex(trim ? 0xe99e42 : band < -0.7 ? 0x10091b : 0x501a3a);
    colors.setXYZ(i, color.r, color.g, color.b);
  }
  carapace.setAttribute("color", colors);
  carapace.computeVertexNormals();
  shell.vertexColors = true;
  const tip = lit(0xff633d);
  const spider = Array.from({ length: 3 }, () => {
    const root = group(brood),
      skull = group(root);
    mesh(skull, carapace, shell, 0, 0, -0.079).scale.set(1.08, 0.88, 1.24);
    const face = mask.clone();
    flare(skull, glow, 0xff4011, 0, 0.04, -0.507, 0.4, 0.87);
    face.position.set(0, 0.027, 0.14);
    face.scale.setScalar(1.26);
    skull.add(face);
    for (const s of [-1, 1]) {
      const horn = mesh(
        skull,
        new T.ConeGeometry(0.089, 0.414, 6),
        bronze,
        0.262 * s,
        0.219,
        -0.019,
      );
      horn.rotation.z = -s * 0.67;
      flare(skull, glow, 0xff2717, s * 0.123, 0.055, 0.476, 0.42, 1.3);
      mesh(
        skull,
        new T.OctahedronGeometry(0.056),
        tip,
        0.115 * s,
        0.056,
        0.448,
      ).scale.y = 0.53;
    }
    const ring = mesh(
      brood,
      new T.RingGeometry(0.93, 1, 32),
      new T.MeshBasicMaterial({
        color: 0xff5127,
        transparent: true,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -pi / 2;
    const pool = mesh(
      brood,
      new T.PlaneGeometry(2.1, 1.8),
      new T.MeshBasicMaterial({
        map: glow,
        color: 0x030204,
        transparent: true,
        depthWrite: false,
      }),
    );
    pool.rotation.x = -pi / 2;
    return { root, skull, ring, pool };
  });
  const legs = new T.InstancedMesh(
    new T.CylinderGeometry(0.024, 0.051, 1, 5),
    bronze,
    36,
  );
  legs.frustumCulled = false;
  brood.add(legs);
  const start = new V(),
    joint = new V(),
    foot = new V(),
    v = new V(),
    up = new V(0, 1, 0),
    part = new T.Object3D();
  function segment(a: T.Vector3, b: T.Vector3) {
    v.subVectors(b, a);
    part.position.lerpVectors(a, b, 0.5);
    part.scale.y = v.length();
    part.quaternion.setFromUnitVectors(up, v.normalize());
    part.updateMatrix();
    legs.setMatrixAt(legs.count++, part.matrix);
  }
  return (
    t: number,
    pack: Bug[],
    you: T.Vector3,
    other: T.Vector3,
    passage: boolean,
  ) => {
    brood.visible = pack.some((b) => b.mode !== "gone");
    if (!brood.visible) return;
    legs.count = 0;
    spider.forEach(({ root, skull, ring, pool }, i) => {
      const b = pack[i];
      root.visible = pool.visible = !!b && b.mode !== "gone";
      ring.visible = b?.mode === "coil" || b?.mode === "leap";
      if (!root.visible) return;
      const prey = b.slot ? other : you,
        leap = b.mode === "leap" ? Math.sin((pi * b.left) / 0.38) : 0;
      const walk = b.mode === "stalk" ? 1 : 0.16,
        beat = t * 18 + i * 1.42;
      root.position.set(b.x, leap * 1.18, b.z);
      root.rotation.y =
        passage && prey.z - b.z < 4.6
          ? pi + 0.43 * Math.sin(t * 5)
          : Math.atan2(prey.x - b.x, prey.z - b.z);
      skull.position.y =
        0.39 + 0.054 * Math.sin(beat) * walk - (b.mode === "coil" ? 0.085 : 0);
      skull.rotation.set(-0.19 + leap * 0.36, 0, 0.145 * Math.cos(beat * 0.56));
      pool.position.set(b.x, 0.035, b.z);
      ring.position.set(b.tx, 0.079, b.tz);
      ring.material.opacity = 0.76 + 0.22 * Math.cos(t * 24);
      ring.scale.setScalar(1.13);
      root.updateWorldMatrix(true, false);
      for (let j = 0; j < 6; j++) {
        const sign = j % 2 ? 1 : -1,
          z = (Math.floor(j / 2) - 1) * 0.35;
        const swing = Math.sin(beat + j * pi + z * 6) * walk;
        start.set(sign * 0.17, 0.31, z * 0.47).applyMatrix4(root.matrixWorld);
        joint
          .set(sign * (0.452 + 0.06 * swing), 0.44 + leap * 0.18, z * 0.98)
          .applyMatrix4(root.matrixWorld);
        foot
          .set(
            sign * 0.593,
            0.019 + Math.max(0, swing) * 0.18,
            z * 1.34 + Math.cos(beat + j * pi + z * 6) * 0.087,
          )
          .applyMatrix4(root.matrixWorld);
        segment(start, joint);
        segment(joint, foot);
      }
    });
    legs.instanceMatrix.needsUpdate = true;
  };
}

export function mirage(
  scene: T.Scene,
  body: T.Group,
  wardrobe: T.Texture,
  glow: T.Texture,
) {
  const bone = (n: string) => body.getObjectByName(n)!;
  scene.add(body);
  body.visible = false;
  const bust = bone("Bodice"),
    face = bone("Oracle"),
    halo = bone("Eclipse"),
    skirt = bone("Train");
  const plates = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.14,
    roughness: 0.51,
  });
  body.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.material.dispose();
      o.material = plates;
    }
  });
  const brood = imps(scene, bone("Spoil"), glow);
  const masks = Array.from({ length: 6 }, (_, i) => {
    const idol = i ? bone("Spoil").clone() : bone("Spoil");
    bust.add(idol);
    return idol;
  });
  const arms = ["West", "East"].map((k) => ({
    arm: bone("Sleeve" + k),
    hand: bone("Palm" + k),
    scarf: bone("Silk" + k),
  }));
  for (const s of [-1, 1]) {
    flare(face, glow, 0xfe2d89, s * 0.098, 0.033, 0.267, 0.4, 1.26);
    mesh(
      face,
      new T.OctahedronGeometry(0.026),
      lit(0xffbbce),
      s * 0.094,
      0.034,
      0.248,
    ).scale.set(1.47, 0.42, 0.73);
  }
  const heart = flare(bust, glow, 0xff238d, 0, 0.045, 0.251, 1.16);
  const thief = actor(scene, wardrobe, glow);
  thief.root.visible = false;
  const pool = group(scene);
  pool.visible = false;
  const sheen = mesh(
    pool,
    new T.PlaneGeometry(3.45, 3.45),
    new T.MeshBasicMaterial({
      color: 0xb826ff,
      map: glow,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  sheen.rotation.x = -pi / 2;
  const orbit = mesh(
    pool,
    new T.TorusGeometry(0.794, 0.012, 4, 32),
    lit(0xd987ff),
  );
  orbit.rotation.x = pi / 2;
  const crystal = lit(0xff529c);
  const gems = Array.from({ length: 3 }, () =>
    mesh(pool, new T.OctahedronGeometry(0.106), crystal),
  );
  const shards = new T.InstancedMesh(
    new T.OctahedronGeometry(0.079),
    new T.MeshStandardMaterial({
      color: 0xebb5ff,
      metalness: 0.5,
      roughness: 0.23,
      emissive: 0x900857,
    }),
    42,
  );
  shards.frustumCulled = false;
  pool.add(shards);
  const piece = new T.Object3D();
  let death = -1;
  function reset() {
    death = -1;
    body.visible = pool.visible = thief.root.visible = false;
  }
  function fall() {
    if (pool.visible) death = 0;
  }

  function update(
    t: number,
    dt: number,
    active: boolean,
    enemy: T.Group,
    m: Mask,
    hurt: number,
  ) {
    const dead = death >= 0;
    if (!active && !dead) {
      reset();
      return;
    }
    if (dead) {
      death += dt;
      if (death > 1.25) {
        reset();
        return;
      }
    } else {
      pool.position.copy(enemy.position).y = 0.062;
      body.rotation.y = enemy.rotation.y;
    }
    pool.visible = true;
    const disguised = m.phase === "copy" && !dead;
    const warning = m.phase === "strike" ? 1 - Math.min(1, m.left) : 0;
    const breaking = m.phase === "broken" ? ease(m.left / 0.5) : 0;
    const dissolve = dead ? ease(death / 1.12) : 0;
    const born = m.phase === "appear" ? ease((2.55 - m.left) / 0.7) : 1;
    const beat = t * 2.8;
    if (disguised) {
      thief.root.position.copy(enemy.position);
      thief.root.rotation.y = enemy.rotation.y;
      if (!thief.root.visible) thief.reset();
      thief.rig.cloth.color.setHex(m.slot ? 0xffb564 : 0xffffff);
      thief.rig.capeMat.emissive.setHex(m.slot ? 0xff8240 : 0xbccce1);
      thief.animate(
        t,
        dt,
        m.roll,
        m.cast,
        hurt,
        0,
        0,
        m.heavy ? 5 : 1,
        0,
        m.heavy,
      );
    }
    thief.root.visible = disguised;
    body.visible = !disguised;
    body.position.copy(pool.position);
    body.position.y =
      0.067 +
      0.099 * Math.sin(beat) +
      0.42 * warning -
      0.32 * breaking +
      1.3 * (1 - born) -
      1.72 * dissolve;
    body.scale.setScalar((0.58 + 0.42 * born) * (1 - 0.73 * dissolve));
    bust.rotation.set(
      0.14 +
        0.097 * Math.sin(beat) +
        breaking * 0.46 -
        hurt * 0.3 -
        warning * 0.32,
      0.18 * Math.sin(t * 1.5) + dissolve * 6,
      Math.sin(t * 1.9) * 0.099,
    );
    face.rotation.set(
      -0.11 + 0.12 * Math.sin(t * 3.1),
      0.18 * Math.cos(t * 2),
      -0.22 + 0.39 * Math.sin(t * 2.1) + 0.34 * breaking,
    );
    halo.rotation.z = t * 0.36 + warning * 1.61;
    skirt.rotation.set(
      -0.23 + 0.16 * Math.cos(t * 2.58),
      0.34 * Math.sin(t * 2.7),
      0.1 * Math.sin(beat),
    );
    plates.emissive.setRGB(
      0.041 + hurt * 0.5,
      0.012 + 0.08 * hurt,
      0.057 + 0.1 * warning,
    );
    heart.material.opacity = 0.63 + warning + 0.17 * Math.sin(beat);
    arms.forEach(({ arm, hand, scarf }, i) => {
      const s = i ? 1 : -1;
      const tilt =
        s *
        (1.03 +
          0.22 * Math.sin(beat + i * 2) +
          warning * 0.92 -
          0.78 * breaking);
      arm.rotation.set(-0.42 + 0.22 * Math.cos(t * 2 + i), 0, tilt);
      hand.rotation.set(
        -0.64 + 0.38 * Math.sin(beat + i * 2) - 0.65 * warning,
        0,
        s * 0.32,
      );
      scarf.rotation.set(
        0.37 + 0.21 * Math.cos(t * 3 + i * 3),
        0,
        -tilt + s * 0.18 * Math.sin(t * 3),
      );
    });
    masks.forEach((mask, i) => {
      const a =
        (i - 2.5) * 0.692 +
        Math.sin(t * 0.7) * 0.11 +
        0.08 * Math.sin(beat + i);
      const r =
        (0.95 + 0.058 * Math.sin(beat * 1.53 + i)) * (1 - 0.33 * breaking) +
        dissolve * 2.8;
      mask.position.set(
        r * Math.sin(a),
        0.61 + r * Math.cos(a),
        -0.029 + 0.136 * Math.cos(t * 2 + i) + warning * 0.87,
      );
      mask.scale.setScalar(0.72 + 0.19 * warning);
      mask.rotation.set(
        0.19 * Math.sin(t * 3 + i),
        a * 0.39,
        -a * 0.26 + 3 * dissolve,
      );
    });
    const sparkle = 0.5 + 0.5 * Math.sin(t * 6);
    sheen.material.opacity = (0.65 + 0.28 * sparkle) * (1 - dissolve);
    orbit.visible = disguised;
    orbit.scale.setScalar(0.88 + 0.14 * sparkle);
    gems.forEach((g, i) => {
      g.visible = i < m.shards && !dead;
      g.position.set((i - 1) * 0.32, 2.27 + 0.075 * Math.cos(t * 6 + i), 0);
      g.rotation.y = t * 4;
      g.scale.y = 1.55;
    });
    shards.count = disguised ? 9 : 42;
    for (let i = 0; i < shards.count; i++) {
      const a = i * 2.4 + t * (1.55 + warning * 2),
        u = (i * 0.731 + t * 0.43) % 1;
      const radius = 0.63 + u * 0.54 + warning * 1.54 + dissolve * 2.4;
      piece.position.set(
        radius * Math.sin(a),
        u * (disguised ? 0.55 : 2.1) + Math.sin(dissolve * pi) * 1.45,
        radius * Math.cos(a),
      );
      piece.rotation.set(a, t * 4 + i, a * 0.56);
      piece.scale
        .set(0.62, 1.86, 0.31)
        .multiplyScalar(Math.sin(u * pi) * (1 - dissolve));
      piece.updateMatrix();
      shards.setMatrixAt(i, piece.matrix);
    }
    shards.instanceMatrix.needsUpdate = true;
  }
  return { update, brood, reset, fall, double: thief.root, thief };
}
