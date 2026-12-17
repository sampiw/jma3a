import * as T from "three";
import { V, mesh, flare, lit, solid, pi, clamp, group } from "./art";
import { flightTime, type Hook } from "./shackle";

const ramp = (x: number) => T.MathUtils.smoothstep(x, 0, 1);
const up = new V(0, 1, 0);

// One dynamic draw for both tethers, including the alternating planes of the links.
function irons(parent: T.Group, glow: T.Texture) {
  const links = new T.InstancedMesh(
    new T.TorusGeometry(0.079, 0.023, 5, 10),
    solid(0xb88b60, 0.36, 0.31),
    192,
  );
  links.instanceMatrix.setUsage(T.DynamicDrawUsage);
  links.frustumCulled = false;
  parent.add(links);
  const hook = group(parent);
  mesh(
    hook,
    new T.TorusGeometry(0.216, 0.052, 7, 18),
    solid(0xea9f46, 0.38, 0.32),
  );
  mesh(hook, new T.TorusGeometry(0.175, 0.013, 5, 18), lit(0xff9e32));
  const glowTip = flare(hook, glow, 0xff5509, 0, 0, 0, 0.95, 0.8);
  const point = new T.Object3D(),
    prev = new V(),
    cur = new V(),
    dir = new V();
  const arc = (a: T.Vector3, b: T.Vector3, sag: number) => {
    const steps = Math.min(
      links.instanceMatrix.count - links.count,
      Math.max(2, Math.ceil((a.distanceTo(b) + Math.abs(sag) * 0.66) / 0.166)),
    );
    prev.copy(a);
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      cur.lerpVectors(a, b, u);
      cur.y = Math.max(0.083, cur.y - sag * 4 * u * (1 - u));
      dir.subVectors(cur, prev);
      if (dir.lengthSq() > 0.002) {
        point.position.lerpVectors(prev, cur, 0.5);
        point.scale.set(1, Math.max(1.16, dir.length() * 8.65), 1);
        point.quaternion.setFromUnitVectors(up, dir.normalize());
        point.rotateY(i % 2 ? 1.96 : 0.39);
        point.updateMatrix();
        links.setMatrixAt(links.count++, point.matrix);
      }
      prev.copy(cur);
    }
  };
  const hand = new V(),
    end = new V(),
    landing = new V();
  return (
    fist: T.Object3D,
    other: T.Object3D,
    angle: number,
    h: Hook,
    mark: T.Vector3,
    victim: T.Vector3,
    t: number,
    fall: number,
  ) => {
    links.count = 0;
    const x = Math.sin(angle),
      z = Math.cos(angle);
    other.getWorldPosition(hand);
    end.set(hand.x - x * 1.52 - z * 0.24, 0.08, hand.z - z * 1.52 + x * 0.24);
    arc(hand, end, 0.91);
    fist.getWorldPosition(hand);
    const ext =
      h.phase === "throw"
        ? ramp(1 - h.left / flightTime)
        : h.phase === "pull"
          ? 1
          : h.phase === "miss"
            ? 1 - ramp((h.span - h.left) / 0.56)
            : h.phase === "smash"
              ? 1 - ramp((h.span - h.left) / 0.36)
              : 0;
    const lift = 4 * ext * (1 - ext);
    end.set(hand.x + z * 0.23 - x * 0.69, 0.22, hand.z - x * 0.23 - z * 0.69);
    landing.copy(h.phase === "pull" || h.phase === "smash" ? victim : mark).y =
      h.phase === "miss" ? 0.22 : 1.03;
    end.lerp(landing, ext);
    end.y += lift * 0.78;
    arc(hand, end, (1 - ext) * 0.69 + 0.05 - lift * 0.91);
    hook.position.copy(end);
    hook.rotation.set(
      ext * (h.phase === "pull" ? 1.43 : 0.17),
      angle + 0.5 + lift * 4,
      t * 0.7,
    );
    hook.scale.setScalar(1 + ext * 0.59);
    glowTip.material.opacity = (0.28 + ext * 0.91) * (1 - fall);
    links.instanceMatrix.needsUpdate = true;
  };
}

// Build a small repeating height/roughness tile once, avoiding another request.
function patina() {
  const surface = document.createElement("canvas");
  surface.width = surface.height = 256;
  const c = surface.getContext("2d")!;
  const pixels = c.createImageData(256, 256);
  let seed = 75;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const i = 4 * (y * 256 + x);
      const wear =
        Math.sin((x * pi) / 32 + 2 * Math.cos((y * pi) / 16)) +
        Math.cos((y * pi) / 8 + (x * pi) / 16) +
        Math.sin((y * pi) / 32 + (x * pi) / 32);
      const v = 163 + 22 * wear + random() * 76 - (random() < 0.09 ? 88 : 0);
      pixels.data.set([v, v, v, 255], i);
    }
  c.putImageData(pixels, 0, 0);
  for (let i = 0; i < 930; i++) {
    const x = random() * 256,
      y = random() * 256;
    c.strokeStyle = i % 2 ? "#08030091" : "#ffffffa4";
    c.lineWidth = 0.28 + random() * 0.91;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + random() * 17, y - random() * 6);
    c.stroke();
  }
  const map = new T.CanvasTexture(surface);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

export function jailer(scene: T.Scene, body: T.Group, glow: T.Texture) {
  const all = group(scene);
  all.visible = false;
  all.add(body);
  const bone = (name: string) => body.getObjectByName(name)!;
  const waist = bone("Belt"),
    chest = bone("Anvil"),
    head = bone("Visor");
  const limbs = ["Left", "Right"].map((n) => ({
    arm: bone("Shoulder" + n),
    elbow: bone("Cuff" + n),
    hand: bone("Fist" + n),
    thigh: bone("Thigh" + n),
    shin: bone("Shin" + n),
    foot: bone("Foot" + n),
  }));
  const map = patina();
  const metal = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.39,
    roughness: 0.66,
    map,
    bumpMap: map,
    bumpScale: 0.0021,
    roughnessMap: map,
  });
  body.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.material.dispose();
      o.material = metal;
    }
  });
  const ember = lit(0xffcf65);
  for (const s of [-1, 1]) {
    const eye = mesh(
      head,
      new T.SphereGeometry(0.055, 9, 6),
      ember,
      s * 0.1,
      0.098,
      0.419,
    );
    eye.scale.set(1.5, 0.45, 0.58);
    eye.rotation.z = 0.28 * s;
  }
  const fire = flare(head, glow, 0xff5408, 0, 0.104, 0.5, 0.82);
  const coal = flare(chest, glow, 0xff690c, 0, 0.64, 0.689, 1.12);
  const chain = irons(all, glow);
  let struck = false;
  let stride = 0,
    speed = 0,
    death = -1;
  function reset() {
    struck = false;
    death = -1;
    all.visible = false;
    speed = stride = 0;
  }
  function fall() {
    if (all.visible) death = 0;
  }
  function update(
    dt: number,
    t: number,
    active: boolean,
    enemy: T.Group,
    h: Hook,
    mark: T.Vector3,
    victim: T.Vector3,
    hurt: number,
    vulnerable: boolean,
    impact: (
      center: T.Vector3,
      axis: T.Vector3,
      heavy: boolean,
      armored: boolean,
    ) => void,
  ) {
    if (!active && death < 0) {
      all.visible = false;
      return;
    }
    if (death >= 0) {
      death += dt;
      if (death > 1.7) {
        reset();
        return;
      }
    } else {
      const delta = body.position.distanceTo(enemy.position);
      speed +=
        ((all.visible ? clamp(delta / Math.max(dt, 0.001) / 1.7, 0, 1) : 0) -
          speed) *
        (1 - Math.exp(-dt * 10));
      if (all.visible) stride += Math.min(delta, 0.14) * 4.05;
      body.position.copy(enemy.position);
      body.rotation.y = enemy.rotation.y;
    }
    all.visible = true;
    const down = ramp(death / 0.53),
      collapse = ramp((death - 0.36) / 0.48);
    if (death >= 0) body.position.y = -1.54 * ramp((death - 0.94) / 0.76);
    const elapsed = h.span - h.left;
    const wind =
      h.phase === "throw"
        ? ramp(elapsed / 0.62) * ramp((h.left - 0.32) / 0.26)
        : 0;
    const fly =
      h.phase === "throw"
        ? ramp((0.55 - h.left) / 0.25)
        : h.phase === "pull"
          ? 1 - ramp(elapsed / 0.62)
          : h.phase === "miss"
            ? 1 - ramp(elapsed / 0.28)
            : 0;
    const haul = h.phase === "pull" ? Math.sin((pi * elapsed) / h.span) : 0;
    const lift =
      h.phase === "smash" ? ramp(elapsed / 0.48) * ramp(h.left / 0.2) : 0;
    const slam =
      h.phase === "recover"
        ? 1 - ramp(elapsed / 1.28)
        : h.phase === "smash"
          ? ramp(1 - h.left / 0.18)
          : 0;
    const stagger =
      h.phase === "miss"
        ? ramp(elapsed / 0.28) * ramp(h.left / 0.7)
        : vulnerable && h.phase === "idle"
          ? 0.65
          : 0;
    const step = Math.sin(stride) * speed,
      breath = Math.sin(t * 2.8);
    const twist = 0.79 * wind - 0.64 * fly + 0.39 * haul - 0.18 * step;
    const crouch = 0.17 * wind + 0.15 * fly + 0.31 * slam + 0.12 * stagger;
    waist.position.y = 1.17 - crouch - 0.54 * down - 0.049 * Math.abs(step);
    waist.rotation.set(0, 0.23 * twist, -0.066 * step - 0.18 * collapse);
    chest.rotation.set(
      0.19 +
        0.035 * breath +
        0.13 * speed +
        0.42 * fly -
        0.37 * haul -
        0.34 * lift +
        0.65 * slam +
        0.63 * stagger -
        0.44 * hurt +
        0.97 * collapse,
      twist,
      0.17 * wind - 0.18 * fly - 0.24 * stagger,
    );
    head.rotation.set(
      -0.13 + 0.27 * stagger + 0.48 * down - 0.16 * lift,
      -0.91 * twist,
      0.08 * breath,
    );

    for (let i = 0; i < 2; i++) {
      const { arm, elbow, thigh, shin, foot } = limbs[i],
        s = i ? 1 : -1;
      const bend = 0.26 + crouch * 1.65 + 0.15 * Math.abs(step);
      const knee = Math.max(0, Math.cos(stride) * s) * speed * 0.52;
      thigh.rotation.set(
        -bend - 0.39 * s * step - 0.48 * knee - 0.19 * down,
        0,
        0.19 * s,
      );
      shin.rotation.x = 2 * bend + knee + 1.09 * down;
      foot.rotation.x =
        -(thigh.rotation.x + shin.rotation.x) + 0.34 * knee + 0.89 * down;
      arm.rotation.set(
        0.06 +
          0.4 * s * step +
          0.05 * breath -
          2.41 * lift -
          0.96 * slam -
          0.89 * collapse +
          (i
            ? 1.07 * wind - 1.92 * fly + 0.42 * haul
            : -0.87 * wind + 0.55 * fly - 0.94 * haul),
        -0.29 * s - 0.14 * wind,
        0.23 * s +
          0.14 * step +
          s * (0.46 * wind + 0.32 * lift) -
          0.44 * fly * i,
      );
      elbow.rotation.x =
        -0.42 -
        0.09 * breath -
        0.27 * lift +
        0.35 * slam +
        (i ? -0.91 * wind + 0.32 * fly - 0.95 * haul : 0);
    }
    if (h.phase === "recover" && !struck) {
      for (const { hand } of limbs) {
        const contact = hand.getWorldPosition(new V()).setY(0.092);
        impact(
          contact,
          contact.clone().sub(body.position).setY(0.8).normalize(),
          true,
          true,
        );
      }
    }
    struck = h.phase === "recover";
    const heat = (1 - down) * (0.38 + 0.07 * breath + wind + lift + fly);
    fire.material.opacity = 1.8 * heat;
    coal.material.opacity = heat;
    metal.emissive.setRGB(
      0.004 + 0.011 * heat + 0.64 * hurt,
      0.003 + 0.005 * heat + 0.133 * hurt,
      0.008 + 0.038 * hurt,
    );
    chain(
      limbs[1].hand,
      limbs[0].hand,
      body.rotation.y,
      h,
      mark,
      victim,
      t,
      down,
    );
  }
  return { reset, fall, update };
}
