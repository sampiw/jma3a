import * as T from "three";
import { actor } from "./actors";
import { court } from "./court";
import {
  V,
  pi,
  clamp,
  cleanup,
  haloMap,
  mesh,
  lit,
  ball,
  flare,
  group,
} from "./art";
const FULL = 2600;
export type Mode =
  | "loading"
  | "title"
  | "explore"
  | "fight"
  | "win"
  | "loss"
  | "error";
export const empty = {
  mode: "loading" as Mode,
  hp: 100,
  stamina: 100,
  boss: 100,
  roll: 0,
  cast: 0,
  skill: 0,
  charge: 0,
  hurt: 0,
  counter: false,
  exposed: false,
  subtitle: "",
  hint: "",
  muted: false,
  paused: false,
  locked: false,
  meters: 0,
};
export type Hud = typeof empty;
const angle = (a: number, b: number) =>
  Math.atan2(Math.sin(b - a), Math.cos(b - a));
const face = (v: T.Vector3) => Math.atan2(v.x, v.z);
const dir = (a: number) => new V(Math.sin(a), 0, Math.cos(a));
const inside = (p: T.Vector3) =>
  p.set(clamp(p.x, -8.56, 8.56), 0, clamp(p.z, -10.64, 10.6));
import { sound } from "./mix";
const path = "/dar-night/";
function effects(scene: T.Scene, glow: T.Texture) {
  const pool: {
    g: T.Group;
    age: number;
    max: number;
    run: (u: number) => void;
  }[] = [];
  const blue = 0x48fff0,
    red = 0xff4216;
  function anim(
    pos: T.Vector3,
    max: number,
    setup: (g: T.Group) => (u: number) => void,
  ) {
    const g = group(scene);
    g.position.copy(pos);
    pool.push({ g, age: 0, max, run: setup(g) });
  }
  function burst(p: T.Vector3, r: number, evil = false) {
    anim(p, 0.61, (g) => {
      const c = evil ? red : blue;
      const halo = flare(g, glow, c, 0, 0.81, 0, r * 2, 1);
      const ring = mesh(
        g,
        new T.RingGeometry(0.94, 1, 48),
        new T.MeshBasicMaterial({
          color: c,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          side: T.DoubleSide,
        }),
        0,
        0.067,
        0,
      );
      ring.rotation.x = -pi / 2;
      const b = new T.BufferGeometry(),
        a = new Float32Array(96 * 3);
      b.setAttribute("position", new T.BufferAttribute(a, 3));
      const m = new T.PointsMaterial({
        map: glow,
        size: 0.213,
        color: c,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      });
      const cloud = new T.Points(b, m);
      g.add(cloud);
      cloud.frustumCulled = false;
      return (u) => {
        halo.material.opacity = 1 - u;
        ring.scale.setScalar(r * (1 - (1 - u) ** 4));
        ring.material.opacity = (1 - u) * 0.87;
        for (let i = 0; i < 96; i++) {
          const d = r * Math.sqrt(u) * (0.64 + Math.cos(i * 13) * 0.36);
          a[i * 3] = Math.sin(i * 2.4) * d;
          a[i * 3 + 2] = Math.cos(i * 2.4) * d;
          a[i * 3 + 1] = 0.24 + u * (3.3 + 2.3 * Math.cos(i * 4)) - 3.4 * u * u;
        }
        b.attributes.position.needsUpdate = true;
        m.opacity = 1 - u;
      };
    });
  }
  // Fragments leave the actual point of contact along a cone, then drop under gravity.
  function impact(
    center: T.Vector3,
    axis: T.Vector3,
    heavy: boolean,
    armored: boolean,
  ) {
    const n = heavy ? 42 : 20,
      life = heavy ? 0.52 : 0.34;
    anim(center, life, (g) => {
      const glowColor = armored ? 0xff9743 : heavy ? 0x8fffee : 0x39e7ff;
      const core = flare(g, glow, glowColor, 0, 0, 0, heavy ? 3.2 : 1.8, 1.28);
      const flash = flare(g, glow, 0xfff5cd, 0, 0, 0, 1, 1.6);
      const mat = new T.MeshBasicMaterial({
        color: glowColor,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      });
      const shards = new T.InstancedMesh(new T.OctahedronGeometry(1), mat, n);
      shards.frustumCulled = false;
      g.add(shards);
      const temp = new T.Object3D(),
        up = new V(0, 1, 0),
        tangent = new V();
      const rays = Array.from({ length: n }, (_, j) => {
        const a = 2.4 * j,
          b = 0.53 + Math.random() * 0.87;
        return new V(
          Math.sin(a) * b,
          Math.cos(a) * b + 0.39,
          Math.random() * 1.6 - 0.8,
        )
          .addScaledVector(axis, -0.52)
          .multiplyScalar((heavy ? 5.1 : 3.4) * (0.54 + Math.random() * 0.77));
      });
      return (u) => {
        core.material.opacity = 0.85 * Math.max(0, 1 - 2.5 * u);
        flash.material.opacity = 0.8 * Math.max(0, 1 - u * 5);
        const t = life * u;
        rays.forEach((ray, j) => {
          temp.position.copy(ray).multiplyScalar((1 - Math.exp(-3 * t)) / 3);
          temp.position.y -= 5.7 * t * t;
          temp.quaternion.setFromUnitVectors(
            up,
            tangent
              .copy(ray)
              .setY(ray.y - 11.4 * t)
              .normalize(),
          );
          const w = (1 - u) * (j % 3 === 0 ? 0.027 : 0.014);
          temp.scale.set(w, w * (4 + 5 * (1 - u)), w);
          temp.updateMatrix();
          shards.setMatrixAt(j, temp.matrix);
        });
        shards.instanceMatrix.needsUpdate = true;
        mat.opacity = Math.sqrt(1 - u);
      };
    });
  }
  function ripple(pos: T.Vector3, r: number) {
    anim(pos, 0.39, (g) => {
      const mat = new T.MeshBasicMaterial({
        color: 0xa7dfed,
        depthWrite: false,
        transparent: true,
        blending: T.AdditiveBlending,
      });
      const o = mesh(g, new T.RingGeometry(0.95, 1, 22), mat);
      o.rotation.x = -pi / 2;
      g.position.y = 0.046;
      return (u) => {
        o.scale.setScalar(r * Math.sqrt(0.01 + u));
        mat.opacity = (1 - u) * 0.35;
      };
    });
  }
  function beam(a: T.Vector3, b: T.Vector3, charged: boolean, travel = 0.12) {
    anim(a, travel + 0.19, (g) => {
      const diff = b.clone().sub(a);
      const bolts = [-1, 0, 1].map((k) => {
        const curve = new T.CatmullRomCurve3(
          Array.from({ length: 17 }, (_, j) => {
            const f = j / 16,
              d = Math.sin(f * pi) * k * 0.22;
            return diff
              .clone()
              .multiplyScalar(f)
              .add(
                new V(
                  Math.sin(f * 9) * d,
                  Math.cos(f * 9) * d + 0.21 * Math.sin(f * pi),
                  d,
                ),
              );
          }),
        );
        const mat = new T.MeshBasicMaterial({
          color: k === 0 ? 0xf2ffe9 : blue,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
        });
        const tube = mesh(
          g,
          new T.TubeGeometry(
            curve,
            32,
            (charged ? 0.043 : 0.024) * (k === 0 ? 1 : 0.5),
            6,
          ),
          mat,
        );
        return { tube, mat };
      });
      const orb = flare(g, glow, blue, 0, 0, 0, charged ? 2.3 : 1.2);
      return (u) => {
        const f = Math.min(1, (u * (travel + 0.19)) / travel);
        orb.position.copy(diff).multiplyScalar(f);
        orb.material.opacity = 0.78 * (1 - u);
        for (const { tube, mat } of bolts) {
          const start = Math.max(
            0,
            Math.floor((u * (travel + 0.19) - travel + 0.025) * 155),
          );
          tube.geometry.setDrawRange(
            start * 36,
            Math.max(0, Math.floor(f * 32) - start) * 36,
          );
          mat.opacity = 1 - u;
        }
      };
    });
  }
  function clear() {
    for (const { g } of pool) {
      scene.remove(g);
      cleanup(g);
    }
    pool.length = 0;
  }
  function update(dt: number) {
    for (let j = pool.length - 1; j >= 0; j--) {
      const o = pool[j];
      o.age += dt;
      if (o.age > o.max) {
        scene.remove(o.g);
        cleanup(o.g);
        pool.splice(j, 1);
      } else o.run(o.age / o.max);
    }
  }
  return { burst, beam, impact, ripple, clear, update };
}
export async function prepare(
  canvas: HTMLCanvasElement,
  report: (h: Hud) => void,
  signal: AbortSignal,
) {
  const loader = new T.TextureLoader();
  const [atlas, wardrobe] = await Promise.all(
    ["riad", "wardrobe"].map((n) => loader.loadAsync(path + n + ".webp")),
  );
  if (signal.aborted) {
    atlas.dispose();
    wardrobe.dispose();
    return;
  }
  atlas.colorSpace = wardrobe.colorSpace = T.SRGBColorSpace;
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 1, 0.065, 138),
    glow = haloMap();
  const env = court(scene, atlas, wardrobe, glow),
    hero = actor(scene, wardrobe, glow),
    enemy = actor(scene, wardrobe, glow, true);
  const fx = effects(scene, glow),
    audio = sound();
  let monsterLevel = 35;
  try {
    const saved = localStorage.getItem("night.spirit");
    if (saved !== null && Number.isFinite(+saved))
      monsterLevel = clamp(+saved, 0, 100);
  } catch {}
  function volume(n: number) {
    monsterLevel = clamp(n, 0, 100);
    audio.growl(monsterLevel);
    try {
      localStorage.setItem("night.spirit", String(monsterLevel));
    } catch {}
  }
  audio.growl(monsterLevel);
  const you = hero.root.position,
    foe = enemy.root.position,
    velocity = new V(),
    dash = new V(),
    target = new V();
  const danger = group(scene);
  const warnMat = new T.MeshBasicMaterial({
    color: 0xff432b,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  for (const [r, thick] of [
    [1, 0.026],
    [0.92, 0.011],
  ]) {
    const o = mesh(danger, new T.RingGeometry(r - thick, r, 72), warnMat);
    o.rotation.x = -pi / 2;
  }
  const inner = mesh(danger, new T.RingGeometry(0.976, 1, 72), warnMat);
  inner.rotation.x = -pi / 2;
  const warning = mesh(
    danger,
    new T.CircleGeometry(1, 56),
    new T.MeshBasicMaterial({
      color: 0xe6120b,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    }),
  );
  warning.rotation.x = -pi / 2;
  const sanctuary = group(scene);
  const safeMat = new T.MeshBasicMaterial({
    color: 0x5cffe5,
    transparent: true,
    opacity: 0.95,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  mesh(sanctuary, new T.RingGeometry(3.26, 3.4, 72), safeMat).rotation.x =
    -pi / 2;
  const field = mesh(
    sanctuary,
    new T.RingGeometry(3.4, 32, 72),
    new T.MeshBasicMaterial({
      color: 0xb11818,
      opacity: 0.34,
      transparent: true,
      depthWrite: false,
    }),
  );
  field.rotation.x = -pi / 2;
  const tide = mesh(sanctuary, new T.RingGeometry(0.985, 1, 72), warnMat);
  tide.rotation.x = -pi / 2;
  let curse = false,
    second = false;
  for (let i = 0; i < 12; i++) {
    const a = (i * pi) / 6;
    ball(
      danger,
      warnMat,
      0.965 * Math.cos(a),
      0.012,
      0.965 * Math.sin(a),
      0.021,
      0.04,
      0.021,
    );
  }
  const beacon = group(scene, 0, 2.35, -12.37);
  const exposed = group(enemy.root, 0, 1.24, 0.24);
  const eye = lit(0xffcf82);
  for (const angle of [0, pi / 4])
    mesh(exposed, new T.TorusGeometry(0.134, 0.008, 6, 4), eye).rotation.z =
      angle;
  flare(exposed, glow, 0xff8a32, 0, 0, 0.022, 0.93, 1.46);
  const source = new V();
  const runeMat = lit(0xffc568);
  for (let j = 0; j < 2; j++)
    mesh(beacon, new T.TorusGeometry(0.37, 0.012, 6, 4), runeMat).rotation.z =
      (j * pi) / 4;
  flare(beacon, glow, 0xff942d, 0, 0, 0, 1.38);
  const keys = new Set<string>();
  const stick = { x: 0, y: 0 };
  let hud = { ...empty },
    time = 0,
    elapsed = 0,
    hp = FULL,
    last = 0,
    lastReport = 0,
    frame = 0,
    quality = 1,
    slow = 0;
  let yaw = 0,
    pitch = 0.06,
    rolling = 0,
    casting = 0,
    held = false,
    holdTime = 0,
    power = 0,
    panic = 0,
    hitStop = 0,
    kick = 0,
    slam = 0,
    footIndex = 0,
    castSpan = 0.4,
    turn = 0;
  let enemyWait = 2,
    warningLeft = 0,
    hitWindow = 0,
    attackIndex = 0,
    stun = 0,
    enemyHurt = 0,
    teleTime = 1,
    range = 2,
    whisper = false,
    subTime = 0,
    hintTime = 0,
    chain = 0,
    chainTime = 0,
    reveal = 0;
  let finger = -1,
    px = 0,
    py = 0,
    zoom = 0,
    called = false;
  const recoil = new V(),
    throwback = new V(),
    aim = new V();
  let queued = false,
    primed = false,
    windup = 0,
    heavy = false,
    style = 1,
    bufferTime = 0;
  let flight:
    | {
        to: T.Vector3;
        aim: T.Vector3;
        left: number;
        lands: boolean;
        damage: number;
        big: boolean;
      }
    | undefined;
  function reportNow() {
    report({ ...hud });
  }
  function note(text: string, seconds = 2) {
    hud.hint = text;
    hintTime = seconds;
  }
  function subtitle(txt: string, n: number, sec: number) {
    audio.say(n);
    hud.subtitle = txt;
    subTime = sec;
  }
  function clearInput() {
    keys.clear();
    stick.x = stick.y = 0;
    finger = -1;
    held = false;
    holdTime = 0;
    hud.charge = 0;
  }
  function reset(title = false) {
    const muted = hud.muted;
    hud = { ...empty, muted, mode: title ? "title" : "explore" };
    hp = FULL;
    foe.set(0, 0, -6.1);
    you.set(-0.92, 0, 7.6);
    hero.root.rotation.y = pi;
    enemy.root.rotation.y = 0;
    enemy.root.visible = false;
    danger.visible = false;
    yaw = 0;
    pitch = 0.075;
    velocity.set(0, 0, 0);
    recoil.setScalar(0);
    throwback.setScalar(0);
    hero.reset();
    enemy.reset();
    flight = undefined;
    windup = 0;
    queued = false;
    primed = false;
    heavy = false;
    style = 1;
    zoom = 0;
    elapsed =
      rolling =
      casting =
      power =
      panic =
      hitStop =
      kick =
      slam =
      footIndex =
      turn =
      warningLeft =
      hitWindow =
      attackIndex =
      stun =
      enemyHurt =
      chain =
      chainTime =
      hintTime =
      subTime =
        0;
    whisper = false;
    called = false;
    curse = false;
    second = false;
    reveal = 0;
    enemyWait = 2;
    clearInput();
    fx.clear();
    audio.reset();
    if (!title) {
      audio.start();
      subtitle("نورة… واخّا سمعتي صوتي، إيّاك تحلّي الباب.", 1, 4.73);
    }
    reportNow();
  }
  function pause() {
    if (!playing()) return;
    hud.paused = !hud.paused;
    clearInput();
    if (hud.paused) audio.pause();
    else audio.start();
    reportNow();
  }
  function playing() {
    return hud.mode === "explore" || hud.mode === "fight";
  }
  function end(win: boolean) {
    audio.fight(false);
    hud.mode = win ? "win" : "loss";
    hud.locked = false;
    clearInput();
    danger.visible = false;
    hud.subtitle = "";
    hud.hint = "";
    flight = undefined;
    windup = 0;
    queued = false;
    if (win) {
      audio.cue("after", 1, 0.83);
      fx.burst(foe, 4);
      enemy.root.visible = false;
      audio.tone(110, 440, 3, 0.21);
    } else {
      audio.tone(149, 21, 2.4, 0.34);
      audio.say(3);
    }
    reportNow();
  }
  function wake() {
    audio.fight(true);
    hud.mode = "fight";
    hud.locked = true;
    hud.subtitle = "";
    enemy.root.visible = true;
    reveal = 1.1;
    pitch = 0.02;
    foe.set(you.x > 0 ? -1.65 : 1.65, 0, -4.8);
    enemyWait = 2.2;
    panic = 0.95;
    warningLeft = 0;
    audio.say(3);
    fx.burst(foe, 3, true);
    note("بعد من الحمرة، وضرب ملي يضوي القناع", 3.6);
  }
  function hit(damage: number) {
    const open = hitWindow > 0 || stun > 0;
    hp -= open ? damage : Math.round(damage * 0.18);
    hud.boss = Math.max(0, (100 * hp) / FULL);
    enemyHurt = open ? 0.88 : 0.24;
    audio.tone(open ? 192 : 560, open ? 46 : 333, 0.31, 0.16);
    if (hp <= 0) end(true);
    else if (hp <= FULL * 0.5 && !second) {
      second = true;
      attackIndex = 2;
      warningLeft = stun = hitWindow = 0;
      enemyWait = 1.4;
      audio.say(3);
      panic = 1;
      fx.burst(foe, 5, true);
      hud.stamina = 100;
      note("ردّ بالك… تبدّلات الضربة", 1.4);
    }
  }
  function castSpell(charged: boolean) {
    if (!playing() || hud.paused || rolling > 0) return;
    if (charged && hud.stamina < 19) {
      note("عييتي… تسنّى شوية");
      return;
    }
    heavy = charged;
    if (heavy) hud.stamina -= 19;
    chain = chainTime > 0 ? (chain % 3) + 1 : 1;
    chainTime = 1.32;
    style = heavy ? 3 : chain;
    aim.copy(
      hud.locked ? foe.clone().sub(you).setY(0).normalize() : dir(yaw + pi),
    );
    casting = castSpan = heavy ? 0.54 : style === 3 ? 0.46 : 0.365;
    windup = castSpan * 0.265;
    hud.cast = heavy ? 0.66 : style === 3 ? 0.445 : 0.365;
    power = heavy ? 1 : 0.54;
  }
  function attack() {
    if (!held) return;
    held = false;
    const charged = holdTime >= 0.65;
    holdTime = hud.charge = 0;
    if (hud.cast > 0) {
      queued = true;
      primed = charged;
      bufferTime = 0.18;
      return;
    }
    castSpell(charged);
  }
  function fire() {
    const rel = foe.clone().sub(you),
      distance = rel.length();
    const lands =
      hud.mode === "fight" && distance <= 16 && rel.normalize().dot(aim) > 0.86;
    const palm = hero.palms[style === 2 ? 1 : 0];
    const from = palm.getWorldPosition(new V()).addScaledVector(aim, 0.13);
    const to = lands ? foe.clone() : you.clone().addScaledVector(aim, 11);
    to.y += lands ? 1.74 : 1.16;
    const big = heavy || style === 3;
    const travel = 0.06 + Math.min(distance, 13) * 0.008;
    fx.beam(from, to, big, travel);
    if (big) fx.beam(hero.palms[1].getWorldPosition(new V()), to, true, travel);
    flight = {
      to,
      aim: aim.clone(),
      left: travel,
      lands,
      damage: heavy ? 175 : style === 3 ? 119 : 68,
      big,
    };
    recoil.addScaledVector(aim, heavy ? -2.1 : style === 3 ? -1.12 : -0.38);
    audio.cue("swish", big ? 1 : 0.72, big ? 0.78 : 1.02 + 0.038 * style);
  }
  function land(p: NonNullable<typeof flight>) {
    if (
      !p.lands ||
      hud.mode !== "fight" ||
      Math.hypot(foe.x - p.to.x, foe.z - p.to.z) > 1.3
    ) {
      fx.impact(p.to, p.aim, false, false);
      return;
    }
    const open = hitWindow > 0 || stun > 0;
    const strength = open ? (p.big ? 1 : 0.49) : 0.21;
    throwback.addScaledVector(p.aim, 7 * strength);
    hitStop = open ? (p.big ? 0.064 : 0.032) : 0.013;
    slam = strength;
    kick = strength;
    fx.impact(p.to, p.aim, p.big, !open);
    if (open && p.big) fx.burst(foe, 1.59);
    audio.cue("slam", open ? (p.big ? 1 : 0.74) : 0.38, p.big ? 0.83 : 1.09);
    if (p.big || !open) audio.cue("after", open ? 0.81 : 0.4, 1.14, 0.034);
    hit(p.damage);
  }
  function action(k: string) {
    if (k === "begin") {
      reset();
      return;
    }
    if (k === "mute") {
      hud.muted = !hud.muted;
      audio.mute(hud.muted);
      reportNow();
      return;
    }
    if (k === "pause") {
      pause();
      return;
    }
    if (!playing() || hud.paused) return;
    if (k === "release") {
      attack();
      return;
    }
    if (k === "cancel") {
      held = false;
      hud.charge = holdTime = 0;
      return;
    }
    if (k === "attack" && hud.cast <= 0.165 && !rolling) {
      held = true;
      holdTime = 0;
    }
    if (k === "lock" && hud.mode === "fight") {
      hud.locked = !hud.locked;
      reportNow();
    }
    if (k === "dash" && !hud.roll && hud.stamina >= 24) {
      dash.copy(
        velocity.length() > 0.3 ? velocity.clone().normalize() : dir(yaw),
      );
      hud.stamina -= 24;
      hud.roll = 1.08;
      queued = false;
      windup = 0;
      casting = 0;
      rolling = 0.41;
      held = false;
      holdTime = hud.charge = 0;
      audio.cue("rush", 0.94, 0.96 + Math.random() * 0.09);
      fx.burst(you, 0.94);
      if (
        !curse &&
        warningLeft > 0 &&
        warningLeft < 0.235 &&
        you.distanceTo(target) < range
      ) {
        stun = 2.25;
        hitWindow = 2.7;
        warningLeft = 0;
        enemyWait = 2.8;
        hud.skill = 0;
        note("تفاديتيها فالوقت! ضرب دابا");
        audio.cue("counter", 0.92);
      }
    }
    if (k === "skill" && !hud.skill && !rolling && hud.stamina >= 18) {
      hud.stamina -= 18;
      hud.skill = 8;
      power = 1;
      casting = castSpan = 0.52;
      style = 3;
      windup = 0;
      queued = false;
      heavy = true;
      audio.cue("bind");
      audio.tone(73, 36, 0.72, 0.25);
      fx.burst(you, 6);
      if (hud.mode === "fight" && foe.distanceTo(you) < 6.2 && !curse) {
        warningLeft = 0;
        stun = 1.7;
        enemyWait = 2.12;
        hitWindow = 2.2;
        hit(103);
        fx.impact(foe.clone().setY(1.43), dir(yaw + pi), true, false);
        kick = 0.5;
        if (hitWindow > 0) note("شدّيتيها بالخيوط! ضرب دابا");
        for (let j = 0; j < 5; j++)
          fx.beam(
            you.clone().setY(0.5 + j * 0.19),
            foe.clone().setY(2.15 - j * 0.32),
            false,
          );
      } else if (curse) note("دخل فالدّائرة الخضرا!");
      else note("قرّب ليها باش تشدّها بالخيوط");
    }
  }
  function step(dt: number) {
    elapsed += dt;
    for (const key of ["skill", "cast", "roll", "hurt"] as const)
      hud[key] = Math.max(0, hud[key] - dt);
    if ((subTime -= dt) < 0) hud.subtitle = "";
    if ((hintTime -= dt) < 0) hud.hint = "";
    rolling = Math.max(0, rolling - dt);
    casting = Math.max(0, casting - dt);
    chainTime -= dt;
    if (queued) {
      bufferTime -= dt;
      if (bufferTime <= 0) queued = false;
      else if (!hud.cast) {
        queued = false;
        castSpell(primed);
      }
    }
    if (flight && (flight.left -= dt) <= 0) {
      const contact = flight;
      flight = undefined;
      land(contact);
      if (!playing()) return;
    }
    if (windup > 0 && (windup -= dt) <= 0) {
      windup = 0;
      fire();
    }
    if (held) {
      holdTime += dt;
      hud.charge = clamp(holdTime / 0.65, 0, 1);
      power = hud.charge;
    } else power = Math.max(0, power - dt * 2.3);
    const down = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
    const y = stick.y + down("KeyS", "ArrowDown") - down("KeyW", "ArrowUp");
    const x = stick.x + down("KeyD", "ArrowRight") - down("KeyA", "ArrowLeft");
    const strength = Math.min(1, Math.hypot(x, y));
    const running =
      keys.has("ShiftLeft") || Math.hypot(stick.x, stick.y) > 0.89;
    const speed = (held ? 2.4 : running ? 6.1 : 3.62) * strength;
    const wish = dir(yaw)
      .multiplyScalar(y)
      .addScaledVector(dir(yaw + pi / 2), x)
      .normalize();
    const accel = strength ? (velocity.dot(wish) < 0 ? 13 : 9.7) : 16;
    velocity.lerp(wish.multiplyScalar(speed), 1 - Math.exp(-dt * accel));
    if (rolling > 0) {
      const phase = 1 - rolling / 0.41;
      you.addScaledVector(
        dash,
        dt * (1.5 + 13.1 * Math.sin(Math.pow(phase, 0.74) * pi)),
      );
      velocity.lerp(dash.clone().multiplyScalar(1.8), dt * 5);
    } else you.addScaledVector(velocity, dt * (windup > 0 ? 0.66 : 1));
    you.addScaledVector(recoil, dt);
    recoil.multiplyScalar(Math.exp(-dt * 10));
    inside(you);
    if (Math.abs(you.x) >= 8.56 && velocity.x * you.x > 0) velocity.x = 0;
    if (Math.abs(you.z) >= 10.64 && velocity.z * you.z > 0) velocity.z = 0;
    const moving = velocity.length();
    if (moving > 0.1 || casting || held || hud.locked) {
      const a = hud.locked
        ? face(foe.clone().sub(you))
        : casting
          ? face(aim)
          : held
            ? yaw + pi
            : face(velocity);
      const diff = angle(hero.root.rotation.y, a);
      turn = clamp(diff * 1.3, -1, 1);
      hero.root.rotation.y += diff * (1 - Math.exp(-dt * (casting ? 23 : 13)));
    } else turn = 0;
    if (!rolling && !held) hud.stamina = Math.min(100, hud.stamina + dt * 14.5);
    if (hud.mode === "explore") {
      const d = Math.hypot(you.x, you.z + 11.34);
      hud.meters = Math.ceil(d);
      if (!whisper && d < 11 && subTime <= 0) {
        whisper = true;
        subtitle("آ نورة… حلّي ليا آ بنيتي، راه البرد قتلني.", 2, 4.15);
        panic = 0.36;
      }
      if (d < 4 && !called) {
        called = true;
        audio.tone(91, 29, 1.15, 0.23);
        audio.tone(79, 37, 1.18, 0.24, 0.44);
        panic = 0.81;
      }
      if (called && whisper && subTime <= 0) wake();
      return;
    }
    hitWindow -= dt;
    stun -= dt;
    enemyWait -= dt;
    reveal = Math.max(0, reveal - dt);
    foe.addScaledVector(throwback, dt);
    throwback.multiplyScalar(Math.exp(-dt * 8.5));
    inside(foe);
    const v = you.clone().sub(foe),
      d = v.length();
    v.normalize();
    enemy.root.rotation.y +=
      angle(enemy.root.rotation.y, face(v)) * (1 - Math.exp(-8 * dt));
    const rage = second;
    if (warningLeft > 0) {
      warningLeft = Math.max(0, warningLeft - dt);
      inner.scale.setScalar(1 - warningLeft / teleTime);
      warnMat.opacity = 0.78 + 0.19 * Math.sin(time * 23);
      if (curse) tide.scale.setScalar(3.4 + (13 * warningLeft) / teleTime);
      if (attackIndex % 3 !== 0 && warningLeft < 0.29) {
        const p = 1 - warningLeft / 0.29;
        foe.lerpVectors(source, target, p * p * (3 - 2 * p));
      }
      if (warningLeft === 0) {
        const crush = attackIndex % 3 === 0;
        if (!crush) foe.copy(target);
        fx.burst(target, range, true);
        audio.cue("slam", 0.78, 0.74);
        audio.tone(119, 33, 0.49, 0.2);
        if (
          curse
            ? you.distanceTo(target) > 3.4
            : you.distanceTo(target) < range && rolling <= 0
        ) {
          hud.hp = Math.max(0, hud.hp - (rage ? 44 : 34));
          hud.hurt = 0.52;
          recoil.copy(you).sub(source).setY(0);
          if (recoil.lengthSq() < 0.01) recoil.copy(dir(yaw));
          recoil.normalize().multiplyScalar(10);
          slam = 1;
          kick = 0.88;
          hitStop = 0.048;
          audio.cue("after", 0.7, 0.86);
          fx.impact(
            you.clone().setY(1.25),
            recoil.clone().normalize(),
            true,
            true,
          );
          panic = 0.91;
          if (hud.hp <= 0) end(false);
        }
        hitWindow = curse ? 1.78 : rage ? 1.05 : 1.43;
        enemyWait = hitWindow + 0.28;
        curse = false;
        if (hud.mode === "fight") note("القناع ضوا! ضرب دابا", hitWindow);
      }
    } else if (enemyWait <= 0) {
      attackIndex++;
      const crush = attackIndex % 3 === 0;
      source.copy(foe);
      target.copy(you);
      range = crush ? 4.15 : rage ? 2.55 : 2.12;
      warningLeft = teleTime = crush ? 1.07 : rage ? 0.68 : 0.94;
      curse = crush && rage;
      if (curse) {
        target.copy(foe);
        target.y = 0;
        range = 3.4;
        warningLeft = teleTime = Math.max(1.7, d / 4 + 0.44);
        sanctuary.position.copy(target).y = 0.064;
        note("دخل فالدّائرة الخضرا! قرّب ليها", teleTime);
      }
      danger.position.copy(target).y = 0.056;
      danger.scale.setScalar(range);
      audio.tone(84, 226, teleTime, 0.083, 0, "triangle");
      if (crush) audio.say(3);
    } else if (stun <= 0 && d > 2.55)
      foe.addScaledVector(v, dt * (rage ? 3.42 : 2.23));
    const near = foe.distanceTo(you);
    if (near < 1.65 && rolling <= 0) {
      const away = near > 0.02 ? you.clone().sub(foe).normalize() : dir(yaw);
      foe.addScaledVector(away, -(1.65 - near));
      inside(foe);
      you.addScaledVector(away, Math.max(0, 1.65 - foe.distanceTo(you)));
      inside(you);
    }
    if (hud.locked)
      yaw += angle(yaw, face(you.clone().sub(foe))) * (1 - Math.exp(-dt * 9));
  }

  function cameraStep(dt: number) {
    const title = hud.mode === "title";
    const tall = camera.aspect < 1;
    const a = title ? 0.088 * Math.sin(time * 0.23) - 0.018 : yaw;
    const back = dir(a),
      side = dir(a + pi / 2);
    const follow = hud.locked ? 3.84 : tall ? 3.28 : 3.04;
    const aim = title
      ? tall
        ? 0.046
        : -0.034
      : pitch + (hud.locked ? 0.145 : 0);
    const offset = title ? (tall ? -0.3 : -0.97) : tall ? 0.34 : 0.595;
    const anchor = you.clone().addScaledVector(side, offset);
    anchor.y = title ? 1.16 : hud.locked ? 1.46 : 1.18;
    const length = title ? 2.76 : follow;
    let limit = length;
    for (const [pos, vel, max] of [
      [anchor.x, back.x, 10],
      [anchor.z, back.z, 11.84],
    ]) {
      if (Math.abs(vel) > 0.001)
        limit = Math.min(limit, (max - Math.sign(vel) * pos) / Math.abs(vel));
    }
    zoom = zoom ? Math.min(limit, T.MathUtils.damp(zoom, limit, 9, dt)) : limit;
    camera.position.copy(anchor).addScaledVector(back, zoom);
    camera.position.y += (title ? 0.06 : 0.22) + zoom * Math.tan(aim);
    const point = camera.position.clone().addScaledVector(back, -5);
    point.y -= 5 * Math.tan(aim);
    camera.position.addScaledVector(back, kick * 0.134);
    const recoil = hud.hurt * 0.089 + slam * 0.046;
    camera.position.x += Math.cos(time * 172) * recoil;
    camera.position.y += Math.sin(time * 143) * recoil;
    camera.lookAt(point);
    const fov =
      (tall ? 66 : 55) +
      clamp(velocity.length() - 3, 0, 3) * 1.5 -
      3 * hud.charge -
      2.64 * kick;
    camera.fov = T.MathUtils.damp(camera.fov, fov, 7, dt);
    camera.updateProjectionMatrix();
  }
  let width = 0,
    height = 0;
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    renderer.setPixelRatio(
      Math.min(
        1.75,
        window.devicePixelRatio,
        Math.sqrt(1470000 / (width * height)),
      ) * quality,
    );
    renderer.setSize(width, height, false);
  }
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const raw = last ? (now - last) * 0.001 : 1 / 60,
      real = clamp(raw, 0, 0.09),
      dt = Math.max(0, real - hitStop);
    hitStop = Math.max(0, hitStop - real);
    kick *= Math.exp(-real * 10);
    slam *= Math.exp(-real * 15);
    last = now;
    if (hud.paused || document.hidden) return;
    if (width !== canvas.clientWidth || height !== canvas.clientHeight)
      resize();
    slow = raw > 0.042 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 30 && quality > 0.66) {
      quality *= 0.84;
      slow = 0;
      resize();
    }
    time += dt;
    panic = Math.max(0, panic - dt * 0.87);
    enemyHurt = Math.max(0, enemyHurt - dt * 4.6);
    if (playing()) {
      const iterations = Math.max(1, Math.ceil(dt * 60));
      for (let j = 0; j < iterations && playing(); j++) step(dt / iterations);
    }
    const fight = hud.mode === "fight";
    hero.animate(
      time,
      dt,
      rolling / 0.41,
      casting > 0 ? 1 - casting / castSpan : 0,
      hud.hurt * 1.9,
      hud.charge,
      turn,
      style,
      angle(hero.root.rotation.y, face(dash)),
      heavy,
    );
    if (playing() && !rolling && dt > 0)
      for (const f of hero.feet)
        if (f.land) {
          const speed = Math.min(1, velocity.length() / 6.1);
          audio.cue("tread", 0.48 + speed * 0.52, 0.9 + 0.16 * Math.random());
          if (footIndex++ % 3 !== 0)
            audio.cue("grit", 0.61, 0.79 + Math.random() * 0.4, 0.023);
          fx.ripple(f.point, 0.19 + speed * 0.19);
        }
    exposed.visible = hitWindow > 0;
    exposed.rotation.z = time * 2.7;
    foe.y = fight ? reveal * reveal * 1.56 : 0;
    if (enemy.root.visible)
      enemy.animate(
        time,
        dt,
        0,
        warningLeft > 0 ? 1 - warningLeft / teleTime : 0,
        enemyHurt,
        0,
        0,
      );
    danger.visible = fight && warningLeft > 0 && !curse;
    sanctuary.visible = fight && warningLeft > 0 && curse;
    hud.counter =
      danger.visible &&
      !curse &&
      warningLeft > 0 &&
      warningLeft < 0.235 &&
      you.distanceTo(target) < range &&
      hud.stamina >= 24 &&
      hud.roll === 0;
    hud.exposed = fight && hitWindow > 0;
    beacon.visible = hud.mode === "title" || hud.mode === "explore";
    beacon.rotation.z = time * 0.2;
    env(time, you, foe, enemy.root.visible, power, panic);
    fx.update(dt);
    cameraStep(dt);
    renderer.render(scene, camera);
    if (now - lastReport > 65 && playing()) {
      reportNow();
      lastReport = now;
    }
  }
  function key(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === "Escape" && e.type === "keydown" && !e.repeat) {
      pause();
      return;
    }
    if (hud.paused || !playing()) return;
    const actions: Record<string, string> = {
      KeyF: "attack",
      Space: "dash",
      KeyE: "skill",
      KeyQ: "lock",
    };
    if (!actions[e.code] && !/^(Key[WASD]|Arrow\w+|ShiftLeft)$/.test(e.code))
      return;
    e.preventDefault();
    if (e.type === "keyup") {
      keys.delete(e.code);
      if (e.code === "KeyF") action("release");
    } else if (!e.repeat) {
      keys.add(e.code);
      if (actions[e.code]) action(actions[e.code]);
    }
  }
  function pointer(e: PointerEvent) {
    if (hud.paused || !playing()) return;
    if (e.type === "pointerdown" && finger === -1) {
      finger = e.pointerId;
      canvas.setPointerCapture(finger);
      px = e.clientX;
      py = e.clientY;
      if (e.pointerType === "mouse" && e.button === 0) action("attack");
    }
    if (finger !== e.pointerId) return;
    if (e.type === "pointermove") {
      if (!hud.locked) yaw -= (e.clientX - px) * 0.006;
      pitch = clamp(pitch + (e.clientY - py) * 0.004, -0.25, 0.56);
      px = e.clientX;
      py = e.clientY;
    } else if (e.type === "pointerup" || e.type === "pointercancel") {
      if (e.pointerType === "mouse")
        action(e.type === "pointercancel" ? "cancel" : "release");
      finger = -1;
    }
  }
  function hide() {
    if (document.hidden && playing() && !hud.paused) pause();
    else if (document.hidden) audio.pause();
  }
  reset(true);
  resize();
  for (const k of [
    "pointerdown",
    "pointermove",
    "pointerup",
    "pointercancel",
  ] as const)
    canvas.addEventListener(k, pointer, { signal });
  window.addEventListener("keydown", key, { signal });
  window.addEventListener("keyup", key, { signal });
  document.addEventListener("visibilitychange", hide, { signal });
  signal.addEventListener(
    "abort",
    () => {
      cancelAnimationFrame(frame);
      audio.stop();
      fx.clear();
      cleanup(scene);
      glow.dispose();
      atlas.dispose();
      wardrobe.dispose();
      renderer.dispose();
    },
    { once: true },
  );
  tick(performance.now());
  return {
    action,
    stick,
    volume,
    get level() {
      return monsterLevel;
    },
  };
}
