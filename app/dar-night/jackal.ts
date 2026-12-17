import * as T from "three";
import { V, pi, flare, mesh, lit, clamp, group } from "./art";
import { air, progress, type Hunt } from "./hunt";

const curve = (u: number) => T.MathUtils.smoothstep(u, 0, 1);
const down = new V(0, -1, 0);

export function jackal(scene: T.Scene, body: T.Group, glow: T.Texture) {
  const all = group(scene);
  all.add(body);
  all.visible = false;
  const joint = (name: string) => body.getObjectByName(name)!;
  const spine = joint("Withers"),
    head = joint("Crown"),
    jaw = joint("Bite");
  const fur = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.18,
    roughness: 0.58,
  });
  body.traverse((m) => {
    if (m instanceof T.Mesh) {
      m.material.dispose();
      m.material = fur;
    }
  });
  const legs = ["FrontL", "FrontR", "RearL", "RearR"].map((id, i) => ({
    hip: joint("Haunch" + id),
    knee: joint("Hock" + id),
    paw: joint("Paw" + id),
    side: i % 2 ? 1 : -1,
    front: i < 2,
    anchor: new V(),
    plant: false,
  }));
  const tail = Array.from({ length: 5 }, (_, i) => joint("Plume" + i));
  const embers = lit(0xffc137),
    slit = lit(0xfffbd0);
  const eyes = [-1, 1].map((s) => {
    for (const [size, mat, z] of [
      [0.101, embers, 0.497],
      [0.064, slit, 0.524],
    ] as const) {
      const eye = mesh(
        head,
        new T.OctahedronGeometry(size, 1),
        mat,
        0.204 * s,
        0.105,
        z,
      );
      eye.scale.set(1.26, 0.39, 0.38);
      eye.rotation.set(0, s * 0.5, s * 0.29);
    }
    return flare(head, glow, 0xff4c09, s * 0.195, 0.11, 0.565, 0.94, 1.18);
  });
  // Six curls of stolen light share a dynamic strip mesh, including the
  // charcoal interior and the luminous edge facing the player.
  const veil = new T.BufferGeometry();
  const count = 28;
  const vertex = new T.BufferAttribute(new Float32Array(count * 6 * 9), 3);
  const tint: number[] = [],
    indices: number[] = [];
  for (let v = 0; v < 6; v++)
    for (let i = 0; i < count; i++) {
      const k = (v * count + i) * 3;
      tint.push(0.001, 0.002, 0.01, 0.004, 0.006, 0.025, 0.02, 0.64, 0.61);
      if (i)
        for (let j = k; j <= k + 1; j++)
          indices.push(j - 3, j - 2, j, j - 2, j + 1, j);
    }
  veil.setAttribute("position", vertex);
  veil.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  veil.setIndex(indices);
  const shroud = mesh(
    all,
    veil,
    new T.MeshBasicMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    }),
  );
  shroud.frustumCulled = false;
  const lamp = flare(spine, glow, 0x12ffee, 0, -0.623, 1.36, 1.59, 1.12);
  const core = flare(spine, glow, 0xeaffee, 0, -0.623, 1.364, 0.43, 1.44);
  const charge = flare(jaw, glow, 0xff3e0a, 0, -0.008, 0.623, 1);
  const sparks = new T.InstancedMesh(
    new T.OctahedronGeometry(0.032),
    new T.MeshBasicMaterial({
      color: 0x7efffe,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
    54,
  );
  sparks.frustumCulled = false;
  all.add(sparks);
  const obj = new T.Object3D(),
    previous = new V(),
    local = new V(),
    pos = new V(),
    kneePoint = new V(),
    foot = new V(),
    direction = new V(),
    pivot = new V();
  const inv = new T.Quaternion(),
    rot = new T.Quaternion();
  let speed = 0,
    cycle = 0,
    death = -1;
  function reset() {
    death = -1;
    all.visible = false;
    speed = cycle = 0;
    for (const l of legs) l.plant = false;
  }
  function fall() {
    if (all.visible) death = 0;
  }
  function update(
    dt: number,
    t: number,
    h: Hunt,
    enemy: T.Group,
    hurt: number,
    dissolved = false,
  ) {
    const dead = death >= 0;
    if (dissolved && !dead) {
      all.visible = false;
      return;
    }
    if (dead) {
      death += dt;
      if (death >= 1.26) {
        reset();
        return;
      }
    } else if (h.phase === "quiet" || (h.phase === "snuff" && h.left > 6.37)) {
      if (all.visible) reset();
      return;
    }
    const descent = h.phase === "drop" ? progress(h) : 0;
    const floating = h.phase === "snuff";
    const descentTime = floating ? curve((3.64 - h.left) / 0.87) : 0;
    const sweep = h.phase === "sweep" ? curve((progress(h) - 0.36) / 0.64) : 0;
    const bluff = h.phase === "feint" ? Math.sin(progress(h) * pi) : 0;
    const leap = air(h),
      flight = Math.sin(leap * pi);
    const settle =
      h.phase === "rest"
        ? 1 - curve(progress(h) * 3.3)
        : h.phase === "stalk"
          ? 1 - curve(progress(h) * 5)
          : 0;
    const coil =
      h.phase === "spring"
        ? curve(progress(h) * 1.82) * (1 - curve(leap * 4))
        : bluff * 0.98;
    const lost =
      h.phase === "rest" ? curve(progress(h) * 4) * curve(h.left / 0.28) : 0;
    const sink = curve(death / 1.12);
    if (!dead) {
      const delta = all.visible ? previous.distanceTo(enemy.position) : 0;
      previous.copy(enemy.position);
      const stalk =
        h.phase === "stalk"
          ? Math.min(1, delta / Math.max(0.001, dt * 2.47))
          : 0;
      speed = T.MathUtils.damp(speed, stalk, 12, dt);
      cycle += Math.min(delta, 0.22) * 3.42;
      body.position.copy(enemy.position);
      body.rotation.y =
        enemy.rotation.y - h.side * speed * 0.89 + sweep * pi * 2 * h.side;
    }
    all.visible = true;
    const height = floating
      ? 3.16 * (1 - descentTime)
      : h.phase === "drop"
        ? 3.16 * (1 - descent * descent)
        : flight * 1.47;
    body.position.y = height - 1.27 * sink;
    const rise = Math.sin(t * 3.9);
    shroud.visible = floating || h.stolen || dead;
    if (shroud.visible) {
      shroud.position.copy(body.position);
      shroud.material.opacity = dead
        ? 1 - sink
        : floating
          ? curve((6.37 - h.left) / 0.75) * (1 - descentTime)
          : 0.87;
      for (let v = 0; v < 6; v++)
        for (let i = 0; i < count; i++) {
          const u = i / (count - 1),
            ang = t * 2.7 + (v * pi) / 3 + u * 3.86;
          const r =
            1.27 + u * 0.83 + 0.18 * Math.sin(ang * 3 + u * 5) + sink * 2;
          // Let the ribbons dip around the muzzle, keeping both eyes readable.
          const front = curve((Math.sin(ang + body.rotation.y) - 0.35) / 0.55);
          const y =
            0.32 +
            u * (2.03 - 1.16 * front) +
            0.19 * Math.sin(ang * 3 + t + u) +
            sink * 4;
          const w =
            Math.sin(u * pi) *
            (0.092 + 0.041 * Math.cos(v + t * 6)) *
            (1 - 0.46 * front);
          const k = (v * count + i) * 3;
          for (let j = 0; j < 3; j++) {
            const x = r + j * w * 0.4;
            vertex.setXYZ(
              k + j,
              x * Math.cos(ang),
              y + w * (j === 0 ? -1 : j === 1 ? 0.72 : 1),
              x * Math.sin(ang),
            );
          }
        }
      vertex.needsUpdate = true;
    }
    spine.position.y =
      1.308 +
      0.026 * rise +
      0.041 * Math.cos(2 * cycle) * speed -
      0.35 * coil -
      0.31 * Math.sin(pi * sweep) -
      0.25 * Math.sin(pi * descentTime) -
      0.3 * settle -
      0.29 * lost -
      0.54 * sink;
    spine.rotation.set(
      0.062 * rise +
        0.096 * coil +
        0.14 * settle -
        0.25 * flight +
        0.28 * lost +
        0.19 * sink,
      0.058 * speed * Math.sin(cycle),
      0.064 * Math.cos(cycle) * speed + 1.1 * sink,
    );
    head.rotation.set(
      0.079 +
        0.15 * coil -
        0.22 * flight +
        0.34 * lost +
        0.244 * settle -
        0.27 * hurt,
      0.127 * Math.cos(t * 1.87) + h.side * speed * 0.74,
      -0.126 * rise - 0.37 * coil + 0.16 * lost,
    );
    jaw.rotation.x =
      0.09 + 0.035 * rise + 0.36 * coil + 0.49 * flight + 0.18 * settle;
    for (const [i, link] of tail.entries()) {
      link.rotation.set(
        (i === 0 ? 0.28 : -0.16) +
          0.199 * Math.cos(t * 4 - i * 0.79) +
          0.174 * coil,
        0.32 * Math.sin(t * 3.4 - i * 0.62),
        0,
      );
    }
    // Plant each paw in world space during stance, solving the elbow and stifle
    // on opposite sides of the leg. Lift the feet in diagonal pairs while trotting.
    body.updateMatrixWorld(true);
    for (const leg of legs) {
      const { front, side, hip, knee, paw } = leg;
      const swing = cycle + (front ? 0 : pi) + (side > 0 ? pi : 0);
      const lift = Math.max(0, Math.sin(swing));
      const reach = front ? 1 : -1;
      local.set(
        side * ((front ? 0.49 : 0.394) + 0.145 * coil),
        0.143 + 0.27 * lift * speed + 0.28 * flight,
        (front ? 0.783 : -0.863) -
          Math.cos(swing) * 0.346 * speed +
          reach * (0.22 * coil + 0.64 * flight),
      );
      foot.copy(local).applyMatrix4(body.matrixWorld);
      const planted = lift === 0 && speed > 0.21 && h.phase === "stalk";
      if (planted && leg.plant && leg.anchor.distanceTo(foot) < 0.68)
        foot.copy(leg.anchor);
      else leg.anchor.copy(foot);
      leg.plant = planted;
      hip.getWorldPosition(pos);
      direction.subVectors(foot, pos);
      const d = clamp(direction.length(), 0.22, 1.324);
      direction.normalize();
      const along = (d * d + 0.63 ** 2 - 0.695 ** 2) / (2 * d);
      pivot.set(0.13 * side, 0, -reach).applyQuaternion(body.quaternion);
      pivot.addScaledVector(direction, -pivot.dot(direction)).normalize();
      kneePoint
        .copy(pos)
        .addScaledVector(direction, along)
        .addScaledVector(pivot, Math.sqrt(Math.max(0, 0.63 ** 2 - along ** 2)));
      hip.quaternion
        .setFromUnitVectors(down, local.subVectors(kneePoint, pos).normalize())
        .premultiply(spine.getWorldQuaternion(inv).invert());
      rot.setFromUnitVectors(
        down,
        local.subVectors(foot, kneePoint).normalize(),
      );
      knee.quaternion
        .copy(rot)
        .premultiply(hip.getWorldQuaternion(inv).invert());
      paw.quaternion.copy(body.quaternion).premultiply(rot.invert());
      paw.rotateX(flight * (front ? -0.43 : 0.69));
    }

    const light = (floating ? curve((6.37 - h.left) / 0.76) : 1) * (1 - sink);
    for (const eye of eyes)
      eye.material.opacity = (1.01 + 0.21 * rise + coil) * light;
    body.scale.setScalar(
      floating ? 0.01 + 0.99 * curve((6.37 - h.left) / 0.86) : 1,
    );
    fur.emissive.setRGB(
      0.009 + 0.42 * hurt + 0.054 * coil,
      0.006 + 0.096 * hurt,
      0.026 + 0.052 * lost,
    );
    charge.material.opacity = (coil + flight) * 0.96;
    lamp.material.opacity =
      (floating || h.stolen ? 0 : 0.79 + lost + 0.12 * rise) * (1 - sink);
    core.material.opacity = lamp.material.opacity;
    lamp.getWorldPosition(pos);
    sparks.count = dead || floating || lost > 0.01 ? 54 : 24;
    for (let i = 0; i < sparks.count; i++) {
      const u = (t * 0.72 + i * 0.612) % 1,
        a = i * 2.4 + u * 1.75 + t;
      const r = dead
        ? sink * (1 + (i % 5))
        : floating
          ? u * u * 6
          : (0.7 + lost * 2.2) * u;
      obj.position
        .copy(pos)
        .add(
          local.set(
            Math.cos(a) * r,
            dead ? sink * (3 + (i % 4)) : floating ? -u * 2.35 : u * 1.35,
            Math.sin(a) * r,
          ),
        );
      obj.rotation.set(a, u * pi, Math.sin(a));
      obj.scale.set(0.61, 1.94, 0.63).multiplyScalar(Math.sin(pi * u) * light);
      obj.updateMatrix();
      sparks.setMatrixAt(i, obj.matrix);
    }
    sparks.instanceMatrix.needsUpdate = true;
  }
  return { update, reset, fall };
}
