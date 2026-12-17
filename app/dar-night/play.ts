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
import { sorcery } from "./sorcery";
import { words, lengths, type Line } from "./lines";
import {
  bosses,
  damageFor,
  newRun,
  draw,
  schools,
  schoolKeys,
  resolveHit,
  contract,
} from "./ritual";
import { relics, ease } from "./relics";
export type Mode =
  | "loading"
  | "title"
  | "explore"
  | "fight"
  | "choose"
  | "offer"
  | "ending"
  | "release"
  | "upgrade"
  | "win"
  | "loss"
  | "error";
export const empty = {
  mode: "loading" as Mode,
  ...newRun(),
  remembered: false,
  unlocked: false,
  speaker: "",
  pactWait: 0,
  choice: "",
  trial: false,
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
export function effects(scene: T.Scene, glow: T.Texture) {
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
  return { anim, burst, beam, impact, ripple, clear, update };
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
  const jewels = relics(scene, glow, true),
    oldEye = new V(),
    oldAim = new V();
  let farewell = 0,
    returnTime = 0;
  const env = court(scene, atlas, wardrobe, glow),
    hero = actor(scene, wardrobe, glow),
    enemy = actor(scene, wardrobe, glow, true);
  const shadow = actor(scene, wardrobe, glow);
  shadow.phantom();
  shadow.root.visible = false;
  const fx = effects(scene, glow),
    audio = sound();
  const magic = sorcery(scene, hero.root, enemy.root, glow, fx.anim);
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
    hp = bosses[0].life,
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
        charged: boolean;
        finish: boolean;
      }
    | undefined;
  let echoCast = 0,
    cinematic = 0,
    slowTime = 0,
    fireTick = 0,
    burstTime = 0,
    echoFade = 0,
    shout = false,
    lastVoice = -15;
  let trial = 0,
    reply: Line | undefined;
  let pending: {
    delay: number;
    kind: "volt" | "copy" | "storm";
    damage: number;
    big: boolean;
  }[] = [];
  function say(k: Line, force = false) {
    if (!force && (subTime > 0 || elapsed - lastVoice < 3.45)) {
      reply = k;
      return;
    }
    reply = undefined;
    lastVoice = elapsed;
    audio.cue(`r-${k}`);
    hud.speaker = [
      "bargain",
      "accept",
      "refuse",
      "defeat",
      "debt",
      "sealed",
    ].includes(k)
      ? "الغولة"
      : bosses[hud.wave].name;
    hud.subtitle = words[k];
    subTime = lengths[k];
    if (hud.mode === "offer" || hud.mode === "upgrade")
      hud.pactWait = lengths[k] - 0.18;
  }
  function remember(key: string, write = false) {
    try {
      if (write) localStorage.setItem("night." + key, "1");
      return localStorage.getItem("night." + key) === "1";
    } catch {
      return write;
    }
  }
  function reportNow() {
    report({ ...hud });
  }
  function note(text: string, seconds = 2) {
    hud.hint = text;
    hintTime = seconds;
  }
  function subtitle(txt: string, n: number, sec: number) {
    hud.speaker = "";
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
    trial = 0;
    const muted = hud.muted;
    hud = {
      ...empty,
      ...newRun(),
      remembered: remember("promise"),
      unlocked: remember("seal"),
      muted,
      mode: title ? "title" : "choose",
    };
    hp = bosses[0].life;
    pending = [];
    cinematic = slowTime = echoCast = burstTime = echoFade = 0;
    lastVoice = -15;
    shadow.reset();
    shadow.root.visible = false;
    foe.set(0, 0, -6.1);
    you.set(-0.92, 0, 7.6);
    hero.root.rotation.y = pi;
    enemy.root.rotation.set(0, 0, 0);
    farewell = returnTime = 0;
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
      audio.cue("r-pact", 0.6);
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
  function clearCombat() {
    clearInput();
    pending = [];
    flight = undefined;
    queued = false;
    windup = 0;
    rolling = casting = warningLeft = hitWindow = stun = 0;
    trial = 0;
    hud.trial = false;
    hud.charge =
      hud.cast =
      hud.roll =
      hud.hurt =
      hud.bound =
      hud.echo =
      hud.fire =
      hud.ascend =
        0;
    hud.hint = "";
    hud.locked = false;
    hud.hot = hud.exposed = hud.counter = false;
    danger.visible = sanctuary.visible = false;
    cinematic = slowTime = burstTime = echoCast = echoFade = 0;
    velocity.setScalar(0);
    throwback.setScalar(0);
    recoil.setScalar(0);
  }
  function end(win: boolean) {
    audio.fight(false);
    clearCombat();
    if (win) {
      audio.cue("after", 1, 0.83);
      audio.cue("r-crumble", 0.88);
      fx.burst(foe, 4);
      magic.bloom(foe, "#fff8b0", 1.4);
      oldEye.copy(camera.position);
      camera.getWorldDirection(oldAim).multiplyScalar(4).add(oldEye);
      farewell = 0;
      hitStop = 0.078;
      slowTime = 0.32;
      enemy.root.visible = true;
      audio.tone(110, 440, 3, 0.21);
      if (hud.wave < 2) {
        hud.mode = "release";
        hud.options = draw(hud.gifts);
        say(hud.wave === 0 ? "fallen" : "crack", true);
      } else {
        hud.mode = "ending";
        hud.unlocked = remember("seal", true);
        say("sealed", true);
        audio.cue("r-knock", 0.72, 1, lengths.sealed - 0.23);
      }
    } else {
      hud.mode = "loss";
      audio.tone(149, 21, 2.4, 0.34);
      say("defeat", true);
    }
    reportNow();
  }
  function wake() {
    clearCombat();
    audio.fight(true);
    hud.mode = "fight";
    hud.locked = true;
    hp = bosses[hud.wave].life;
    hud.boss = 100;
    hud.stamina = 100;
    hud.skill = hud.spell = 0;
    hud.combo = chain = chainTime = 0;
    shout = second = curse = false;
    attackIndex = 0;
    enemy.costume(hud.wave);
    enemy.root.visible = true;
    reveal = 1.1;
    pitch = 0.02;
    if (!hud.wave) {
      foe.set(you.x > 0 ? -1.65 : 1.65, 0, -4.8);
    } else {
      you.set(-0.9, 0, 4.9);
      foe.set(1.15, 0, -3.2);
      yaw = 0;
      hero.root.rotation.y = pi;
      hero.reset();
      hud.hp = Math.min(hud.maxHp, hud.hp + 32);
      hud.mana = Math.min(100, hud.mana + 22);
    }
    enemyWait = 2.55;
    panic = 0.94;
    fx.burst(foe, 3, true);
    say(
      hud.wave === 0
        ? "guard"
        : hud.wave === 1
          ? "mask"
          : hud.remembered
            ? "debt"
            : "witch",
      true,
    );
    note(
      hud.wave === 0
        ? "تفادى فالوقت باش تردّ الضربة"
        : hud.wave === 1
          ? "ردّ بالك من الدّائرة الخضرا"
          : "الضربة اللّولة كتخلّي وراها ضربة ثانية",
      4,
    );
    reportNow();
  }
  function hit(damage: number, magicHit = false) {
    if (hud.mode !== "fight") return;
    if (trial > 0) return;
    const open = hitWindow > 0 || stun > 0;
    const total = bosses[hud.wave].life;
    hp -= damageFor(hud, damage, open, magicHit);
    if (hud.wave === 2 && !hud.asked) hp = Math.max(hp, total * 0.54);
    hud.boss = Math.max(0, (100 * hp) / total);
    enemyHurt = open ? 0.88 : 0.24;
    if (!magicHit) audio.tone(open ? 192 : 560, open ? 46 : 333, 0.31, 0.16);
    if (hp <= 0) {
      end(true);
      return;
    }
    if (hud.wave === 2 && !hud.asked && hp <= total * 0.54) {
      clearCombat();
      hud.mode = "offer";
      audio.fight(false);
      audio.cue("r-pact");
      say("bargain", true);
      reportNow();
      return;
    }
    if (hp <= total * 0.5 && !second) {
      second = true;
      attackIndex = 2;
      warningLeft = 0;
      curse = false;
      if (!hud.wave) say("fury");
      else if (hud.wave === 2) say("last");
      panic = 1;
      fx.burst(foe, 5, true);
      hud.stamina = 100;
      trial = hud.wave === 2 ? 2 : 1;
      hud.trial = true;
      throwback.setScalar(0);
      stun = hitWindow = 0;
      enemyWait = 0.26 + cinematic;
      pending = [];
      attackIndex = hud.wave === 1 ? 2 : 0;
      note(
        hud.wave === 1
          ? "دخل للدّائرة الخضرا!"
          : "ردّ بالك! تفادى باش تكسّر الحاجز",
        1.55,
      );
    }
  }
  function spark(damage: number) {
    magic.bolt(foe);
    audio.cue("r-volt", 0.72, 0.91 + Math.random() * 0.17);
    kick = 0.55;
    hit(damage, true);
  }
  function burn() {
    hud.fire = 5;
    fireTick = 0.64;
    magic.bloom(foe, schools.ash.color);
    audio.cue("r-ash", 0.82);
  }
  function summon(span: number) {
    hud.echo = Math.min(10, hud.echo + span);
    audio.cue("r-ghost", 0.87);
    magic.bloom(you, schools.ghost.color);
  }
  function spell() {
    if (
      hud.mode !== "fight" ||
      trial ||
      hud.spell > 0 ||
      rolling ||
      cinematic > 0
    )
      return;
    hud.spell = 7;
    casting = castSpan = 0.66;
    style = 5;
    power = 1;
    heavy = true;
    windup = 0;
    queued = false;
    magic.arc(you.clone().setY(1), schools[hud.school].color, 2, 0.39);
    if (hud.school === "volt") {
      const triple = hud.bound > 0;
      if (triple) note("شبكة الرعد × ٣");
      for (let i = 0; i < (triple ? 3 : 1); i++)
        pending.push({
          delay: 0.21 + i * 0.25,
          kind: "volt",
          damage: triple ? 157 : 245,
          big: true,
        });
    } else if (hud.school === "ash") {
      burn();
      note("شحن الضربة وفجّر الجمر");
    } else {
      summon(6);
      note("خيالك معاك! ضرب دابا");
    }
  }
  function ascend() {
    if (
      hud.mode !== "fight" ||
      trial ||
      hud.mana < 100 ||
      hud.ascend > 0 ||
      rolling
    )
      return;
    hud.mana = 0;
    hud.ascend = 6;
    cinematic = 1.18;
    slowTime = 0.27;
    clearInput();
    windup = casting = 0;
    queued = false;
    hud.stamina = 100;
    warningLeft = 0;
    curse = false;
    enemyWait = 2.4;
    stun = hitWindow = 2.16;
    audio.cue("r-crown");
    magic.bloom(you, schools[hud.school].color, 1.37);
    for (let i = 0; i < 3; i++)
      pending.push({
        delay: 0.5 + i * 0.26,
        kind: "storm",
        damage: 123,
        big: true,
      });
    note("ليلة بلا قمر! خيالك والرعد معاك", 3);
    if (hud.wave === 2) say("eclipse");
  }
  function powerUp(amount: number) {
    if (!hud.ascend) hud.mana = Math.min(100, hud.mana + amount);
  }
  function extra(dt: number) {
    cinematic = Math.max(0, cinematic - dt);
    echoFade = Math.max(0, echoFade - dt);
    echoCast = Math.max(0, echoCast - dt);
    for (const key of ["fire", "bound", "spell", "echo", "ascend"] as const)
      if (!trial || key === "spell") hud[key] = Math.max(0, hud[key] - dt);
    if (hud.fire > 0 && !trial && (fireTick -= dt) <= 0) {
      fireTick += 0.64;
      hit(44, true);
      if (hud.mode !== "fight") return;
    }
    for (let i = pending.length - 1; i >= 0; i--) {
      const p = pending[i];
      if (!p || trial) return;
      if ((p.delay -= dt) > 0) continue;
      pending.splice(i, 1);
      if (p.kind === "copy") {
        const to = foe.clone().setY(1.61);
        fx.beam(shadow.palms[0].getWorldPosition(new V()), to, p.big, 0.055);
        magic.arc(to, schools.ghost.color, 1.15, -0.65);
        audio.cue("swish", 0.92, 0.74);
        const combo = resolveHit(hud, p.big, false, false, true);
        if (combo.lightning)
          pending.push({ delay: 0.13, kind: "volt", damage: 102, big: true });
        hit(p.damage, true);
      } else {
        if (p.kind === "storm") fx.burst(foe, 2.7);
        spark(p.damage);
      }
      if (hud.mode !== "fight") return;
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
    chain = chainTime > 0 ? (chain % 5) + 1 : 1;
    chainTime = 1.32;
    style = heavy ? 5 : chain;
    hud.combo = charged ? 0 : chain;
    if (heavy) chain = 0;
    aim.copy(
      hud.locked ? foe.clone().sub(you).setY(0).normalize() : dir(yaw + pi),
    );
    casting = castSpan = heavy ? 0.54 : style === 5 ? 0.46 : 0.365;
    windup = castSpan * 0.265;
    hud.cast = heavy ? 0.66 : style === 5 ? 0.445 : 0.365;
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
    const palm = hero.palms[style % 2 === 0 ? 1 : 0];
    const from = palm.getWorldPosition(new V()).addScaledVector(aim, 0.13);
    const to = lands ? foe.clone() : you.clone().addScaledVector(aim, 11);
    to.y += lands ? 1.74 : 1.16;
    const big = heavy || style === 5;
    if (style >= 3)
      magic.arc(
        from,
        schools[hud.school].color,
        big ? 1.26 : 0.84,
        style === 4 ? 0.77 : -0.59,
        0.39,
      );
    const travel = 0.06 + Math.min(distance, 13) * 0.008;
    fx.beam(from, to, big, travel);
    if (big) fx.beam(hero.palms[1].getWorldPosition(new V()), to, true, travel);
    flight = {
      to,
      aim: aim.clone(),
      left: travel,
      lands,
      damage: heavy ? 187 : style === 5 ? 196 : 64 + style * 6,
      charged: heavy,
      finish: !heavy && style === 5,
      big,
    };
    recoil.addScaledVector(aim, heavy ? -2.1 : style === 5 ? -1.12 : -0.38);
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
    if (!open) audio.cue("r-shell", 1, 0.84 + Math.random() * 0.25);
    else if (p.big) {
      audio.cue("slam", 0.79, 0.83);
      audio.cue("r-cut", 0.84, 0.82);
    } else
      audio.cue(
        chain % 2 === 0 ? "r-pulse" : "r-cut",
        0.86,
        0.92 + Math.random() * 0.22,
      );
    if (p.big && open) audio.cue("after", 0.55, 1.14, 0.034);
    if (trial) {
      note(curse ? "دخل للدّائرة الخضرا!" : "الحاجز مسدود… تفادى!", 0.65);
      return;
    }
    powerUp(p.big ? 8 : 4);
    const combo = resolveHit(hud, p.big, p.charged, p.finish, false);
    if (combo.echo) {
      if (combo.doubleEcho)
        pending.push({
          delay: 0.44,
          kind: "copy",
          damage: p.damage * 0.71,
          big: true,
        });
      echoFade = 0.84;
      echoCast = 0.48;
      pending.push({
        delay: 0.22,
        kind: "copy",
        damage: p.damage * (hud.bound > 0 ? 1 : 0.71),
        big: p.big,
      });
    }
    if (combo.lightning)
      pending.push({ delay: 0.12, kind: "volt", damage: 102, big: true });
    if (combo.ignite) burn();
    if (combo.heal) hud.hp = Math.min(hud.maxHp, hud.hp + combo.heal);
    if (combo.explode) {
      if (hud.gifts.includes("coal")) hud.spell = 0;
      hud.fire = 0;
      magic.bloom(foe, schools.ash.color, 1.5);
      fx.burst(foe, 3.1);
      audio.cue("r-ash", 1, 0.72);
      kick = 1;
      hitWindow = Math.max(hitWindow, 1);
      note("تفجيرة الجمر! القناع محلول");
    }
    hit(p.damage + (combo.explode ? 300 : 0));
  }
  function action(k: string) {
    if (
      hud.pactWait > 0 &&
      ((hud.mode === "upgrade" && k.startsWith("pick-")) ||
        (hud.mode === "offer" && (k === "accept" || k === "refuse")))
    ) {
      hud.choice = k;
      reportNow();
      return;
    }
    if (
      k.startsWith("pick-") &&
      (hud.mode === "choose" || hud.mode === "upgrade")
    ) {
      const i = Number(k.slice(5));
      if (!Number.isInteger(i) || i < 0 || i > 2) return;
      audio.start();
      audio.cancelSpeech();
      if (hud.mode === "choose") {
        hud.school = schoolKeys[i];
        hud.mode = "explore";
        hud.mana = hud.unlocked ? 50 : 25;
        subtitle("نورة… واخّا سمعتي صوتي، عنداك تحلّي الباب.", 1, 3.7);
        reportNow();
      } else {
        hud.gifts = [...hud.gifts, hud.options[i]];
        returnTime = 0.8;
        oldEye.copy(camera.position);
        camera.getWorldDirection(oldAim).multiplyScalar(2.2).add(oldEye);
        enemy.root.rotation.x = 0;
        hud.wave++;
        wake();
      }
      return;
    }
    if (
      hud.mode === "offer" &&
      (k === "accept" || k === "refuse") &&
      hud.pactWait <= 0
    ) {
      const accept = k === "accept";
      audio.start();
      hud.hp = contract(hud, hud.hp, accept);
      hud.mode = "fight";
      hud.locked = true;
      hud.stamina = 100;
      hud.spell = hud.skill = 0;
      audio.fight(true);
      enemyWait = 2.4;
      hitWindow = 1.5;
      if (accept) {
        remember("promise", true);
        magic.bloom(you, "#ff396f");
        audio.cue("r-ghost");
      }
      say(accept ? "accept" : "refuse", true);
      reportNow();
      return;
    }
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
    if (!playing() || hud.paused || cinematic > 0) return;
    if (trial && (k === "ult" || k === "skill" || k === "spell")) {
      note(curse ? "دخل فالدّائرة الخضرا!" : "تفادى باش تكسّر الحاجز!", 0.78);
      return;
    }
    if (k === "spell") {
      spell();
      return;
    }
    if (k === "ult") {
      ascend();
      return;
    }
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
        trial = 0;
        hud.trial = false;
        stun = 2.25;
        hitWindow = 2.7;
        warningLeft = 0;
        enemyWait = 2.8;
        hud.skill = 0;
        slowTime = 0.34;
        powerUp(hud.gifts.includes("bolt") ? 37 : 22);
        if (hud.gifts.includes("bolt"))
          pending.push({ delay: 0.21, kind: "volt", damage: 184, big: true });
        if (hud.wave === 0 && !shout && subTime <= 0) {
          say("dodge", true);
          shout = true;
        }
        note("تفاديتيها فالوقت! ضرب دابا");
        audio.cue("counter", 0.92);
      }
    }
    if (
      k === "skill" &&
      hud.mode === "fight" &&
      (foe.distanceTo(you) >= 6.2 || curse)
    ) {
      note(curse ? "دخل فالدّائرة الخضرا!" : "قرّب ليها باش تشدّها بالخيوط");
      return;
    }
    if (k === "skill" && !hud.skill && !rolling && hud.stamina >= 18) {
      hud.stamina -= 18;
      hud.skill = 8;
      power = 1;
      casting = castSpan = 0.52;
      style = 5;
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
        hud.bound = 3.45;
        powerUp(12);
        if (hud.gifts.includes("twin")) summon(4);
        if (hud.wave === 1 && !shout && subTime <= 0) {
          say("bind", true);
          shout = true;
        }
        hit(103);
        if (!playing()) return;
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
    if (hud.mode === "fight") {
      extra(dt);
      if (!playing()) return;
    }
    for (const key of ["skill", "cast", "roll", "hurt"] as const)
      hud[key] = Math.max(0, hud[key] - dt);
    if ((subTime -= dt) < 0) {
      hud.subtitle = "";
      if (reply && hud.mode === "fight" && elapsed - lastVoice >= 3.45)
        say(reply);
    }
    if ((hintTime -= dt) < 0) hud.hint = "";
    rolling = Math.max(0, rolling - dt);
    casting = Math.max(0, casting - dt);
    chainTime -= dt;
    if (chainTime <= 0) hud.combo = 0;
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
    const speed =
      cinematic > 0 ? 0 : (held ? 2.4 : running ? 6.1 : 3.62) * strength;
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
          hud.hp = Math.max(
            0,
            hud.hp - (bosses[hud.wave].damage + (rage ? 5 : 0)),
          );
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
          if (hud.hp <= 0) {
            end(false);
            return;
          }
        }
        hitWindow = curse ? 1.78 : rage ? 1.05 : 1.43;
        if (trial) {
          trial--;
          hud.trial = trial > 0;
          if (!trial) {
            hitWindow = 2.1;
            hud.skill = 0;
          }
        }
        if (hud.wave === 2 && attackIndex % 3 === 1) {
          hitWindow = 0.34;
          magic.arc(target.clone().setY(0.5), "#ff4931", range, 0.1);
          note("ردّ بالك! كاينة ضربة ثانية", 1.4);
        }
        enemyWait = hitWindow + 0.28;
        curse = false;
        if (hud.mode === "fight" && hitWindow > 0.4)
          note(
            hud.wave === 0 ? "الحارس عيا! ضرب دابا" : "القناع ضوا! ضرب دابا",
            hitWindow,
          );
      }
    } else if (enemyWait <= 0) {
      attackIndex++;
      const crush = attackIndex % 3 === 0;
      source.copy(foe);
      target.copy(you);
      range = crush ? 4.15 : rage ? 2.55 : 2.12;
      warningLeft = teleTime = crush
        ? 1.07
        : bosses[hud.wave].tempo * (rage ? 0.83 : 1);
      curse = crush && (hud.wave === 2 || (hud.wave === 1 && rage));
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
    } else if (!trial && stun <= 0 && d > 2.55)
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
    const follow = hud.locked ? 3.84 + burstTime * 1.96 : tall ? 3.28 : 3.04;
    const aim = title
      ? tall
        ? 0.046
        : -0.034
      : pitch + (hud.locked ? 0.145 + burstTime * 0.12 : 0);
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
    const revealing = hud.mode === "release" || hud.mode === "upgrade";
    jewels(revealing ? farewell : -1, foe, point, camera.position, tall);
    if (revealing || returnTime > 0) {
      const mix = revealing
        ? ease(farewell / 0.88)
        : ease(1 - returnTime / 0.8);
      camera.position.lerp(oldEye, 1 - mix);
      point.lerp(oldAim, 1 - mix);
      returnTime = Math.max(0, returnTime - dt);
    }
    if (hud.mode === "ending" || hud.mode === "win") {
      const fade = ease(farewell / 4.8);
      camera.position.set(0, 1.58, -5).lerp(oldEye, 1 - fade);
      point.set(0, 2.5, -11).lerp(oldAim, 1 - fade);
    }
    camera.lookAt(point);
    const fov =
      (tall ? 66 : 55) +
      burstTime * 9 +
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
      dt = Math.max(0, real - hitStop) * (slowTime > 0 ? 0.33 : 1);
    slowTime = Math.max(0, slowTime - real);
    burstTime = T.MathUtils.damp(
      burstTime,
      cinematic > 0 ? 1 : hud.ascend > 0 ? 0.45 : 0,
      6,
      real,
    );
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
    if ((hud.mode === "offer" || hud.mode === "upgrade") && hud.pactWait > 0) {
      hud.pactWait = Math.max(0, hud.pactWait - real);
      if (!hud.pactWait) {
        const decision = hud.choice;
        hud.choice = "";
        if (decision) action(decision);
        else reportNow();
      }
    }
    if (hud.mode === "ending") {
      farewell += real;
      if (farewell >= lengths.sealed + 0.75) {
        hud.mode = "win";
        reportNow();
      }
    }
    if (hud.mode === "release" || hud.mode === "upgrade") {
      farewell += real;
      if (hud.mode === "release" && farewell >= 3.6) {
        hud.mode = "upgrade";
        hud.pactWait = Math.max(0, subTime - farewell - 0.18);
        audio.cue("r-pact", 0.42);
        reportNow();
      }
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
      cinematic > 0 ? 1 - cinematic / 1.18 : 0,
    );
    const clone = fight && (hud.echo > 0 || echoFade > 0 || hud.ascend > 0);
    shadow.root.visible = clone;
    if (clone) {
      const side = dir(hero.root.rotation.y + pi / 2);
      shadow.root.position.copy(you).addScaledVector(side, 1.4);
      if (
        Math.abs(shadow.root.position.x) > 8.64 ||
        Math.abs(shadow.root.position.z) > 10.78
      )
        shadow.root.position.addScaledVector(side, -2.8);
      inside(shadow.root.position);
      shadow.root.rotation.y = face(foe.clone().sub(shadow.root.position));
      shadow.animate(
        time - 0.22,
        dt,
        rolling / 0.41,
        echoCast > 0 ? 1 - echoCast / 0.48 : 0,
        0,
        0,
        turn,
        5,
      );
    }
    hud.hot = cinematic > 0;
    magic.update(hud, fight, time, dt, burstTime);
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
        1,
        0,
        false,
        0,
        hud.wave,
      );
    if (hud.mode === "release" || hud.mode === "ending") {
      enemy.root.rotation.x = -0.86 * ease(farewell / 1.25);
      foe.y = -2.7 * ease((farewell - 0.4) / 1.22);
      enemy.root.visible = farewell < 1.62;
    }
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
    env(
      time,
      you,
      foe,
      enemy.root.visible,
      power + burstTime * 0.93,
      panic,
      hud.wave,
      schools[hud.school].color,
    );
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
      KeyR: "spell",
      KeyT: "ult",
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
    else if (!hud.paused && hud.mode !== "title") audio.start();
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
