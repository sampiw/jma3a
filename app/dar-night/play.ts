import * as T from "three";
import { counterspell } from "./masquerade";
import { castle } from "./castle";
import { seals } from "./seal";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mirage } from "./mirage";
import {
  thiefId,
  freeMask,
  challenge,
  brood,
  skitter,
  killBug,
  Echo,
  type Bug,
} from "./masquerade";
import { pyre } from "./pyre";
import {
  freshWax,
  splitWax,
  circle as orbitWax,
  nearest,
  unlight,
  candleId,
  burnHealth,
  setPhase as waxPhase,
} from "./wax";
import {
  aftermath,
  duration,
  frameHunt,
  nightAsh,
  spellStep,
  type Reel,
} from "./eclipse";
import { jackal } from "./jackal";
import {
  advanceHunt,
  steal,
  chainsLeap,
  sweepRadius,
  begin,
  hunterId,
  hushTime,
  opening,
  radius as huntRadius,
  still,
} from "./hunt";
import { jailer } from "./jailer";
import {
  advanceHook,
  freeHook,
  jailerId,
  phase as hookPhase,
  warningRadius,
} from "./shackle";
import { enter, type RoomLink } from "../dar-lghoula/link";
import { idle } from "../dar-lghoula/types";
import { snapshotHud, validParty, type Packet } from "./party";
import {
  rooms,
  shades,
  origin,
  size,
  plan,
  recall,
  save,
  buy,
  blank,
  memories,
  routes,
  takeArch,
  bridgeBounds,
  passage,
} from "./house";
import { mansion } from "./mansion";
import { actor } from "./actors";
import { bloodline } from "./bloodline";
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
  | "haven"
  | "wait"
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
  reel: "" as Reel,
  shot: 0,
  shaken: 0,
  companionHurt: 0,
  fork: false,
  west: 3,
  east: 1,
  bloodfire: false,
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
  rescue: false,
  inside: false,
  rescued: 0,
  trace: 0,
  bearing: 0,
  guest: false,
  code: "",
  offline: false,
  fail: false,
  invite: "",
  meters: 0,
  room: 0,
  guard: 0,
  shade: -1,
  open: false,
  cache: true,
  seed: 0,
  haunt: 0,
  breath: false,
  memory: blank(),
  souls: 0,
  visit: false,
  approach: 0,
};
export type Hud = typeof empty;
const angle = (a: number, b: number) =>
  Math.atan2(Math.sin(b - a), Math.cos(b - a));
const face = (v: T.Vector3) => Math.atan2(v.x, v.z);
const dir = (a: number) => new V(Math.sin(a), 0, Math.cos(a));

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
  function beam(a: T.Vector3, b: T.Vector3, charged: boolean, travel = 0.12, hand?: T.Object3D) {
    anim(a, travel + 0.19, (g) => {
      const diff = b.clone().sub(a);
      const axis = diff.clone().normalize(), reach = diff.length(), line = new V();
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
        // Simulation can release a spell before the rendered hand has
        // extended. Track the wrist until contact, keeping the hit fixed.
        if (hand && reach > .01) {
          hand.getWorldPosition(g.position);
          line.subVectors(b, g.position);
          g.scale.setScalar(line.length() / reach);
          g.quaternion.setFromUnitVectors(axis, line.normalize());
          if (f === 1) hand = undefined;
        }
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
  const [atlas, wardrobe, armored, oracle, obsidian, ivory, oath] = await Promise.all(
    [
      loader.loadAsync(path + "riad.webp"),
      loader.loadAsync(path + "wardrobe.webp"),
      new GLTFLoader().loadAsync(path + "jailer.glb"),
      new GLTFLoader().loadAsync(path + "veil.glb"),
      new GLTFLoader().loadAsync(path + "hunter.glb"),
      new GLTFLoader().loadAsync(path + "pyre.glb"),
      new GLTFLoader().loadAsync(path + "oath.glb").catch((error) => {
        console.warn("Noura model unavailable. Using the original actor.", error);
        return null;
      }),
    ],
  );
  if (signal.aborted) {
    atlas.dispose();
    wardrobe.dispose();
    cleanup(armored.scene);
    cleanup(oracle.scene);
    cleanup(obsidian.scene);
    cleanup(ivory.scene);
    if (oath) cleanup(oath.scene);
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
  let decorate!: ReturnType<typeof mansion>;
  const env = court(scene, atlas, wardrobe, glow, (stage, floor) => {
      decorate = mansion(scene, atlas, wardrobe, glow, stage, floor);
    }),
    hero = actor(scene, wardrobe, glow),
    enemy = actor(scene, wardrobe, glow, true);
  const keeper = jailer(scene, armored.scene, glow),
    hook = freeHook();
  const apparition = mirage(scene, oracle.scene, wardrobe, glow),
    mask = freeMask(),
    memory = new Echo();
  let pack: Bug[] = [];
  const wolf = jackal(scene, obsidian.scene, glow),
    hunt = still();
  const effigy = pyre(scene, ivory.scene, glow),
    wax = freshWax();
  let announced = false;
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
  let itinerary = plan(0),
    delay = 0,
    arrival = 0,
    doorTime = 0,
    visitTime = 0,
    lossTime = 0,
    gateSound = false;
  const base = () => origin(hud.room);
  const inside = (p: T.Vector3) =>
    p.set(
      clamp(p.x, -size(hud.room), size(hud.room)),
      0,
      base() + clamp(p.z - base(), -10.64, 10.6),
    );
  const minor = () => hud.shade >= 0;
  const life = () =>
    Math.round(
      (minor()
        ? shades[hud.shade].hp * (1.07 + hud.room * 0.258)
        : bosses[hud.wave].life * 1.22) * partyScale(),
    );
  function deposit(n: number) {
    hud.souls += n;
    hud.memory = { ...hud.memory, souls: hud.memory.souls + n };
    save(hud.memory);
  }
  function story(k: Line) {
    say(k, true);
    hud.speaker = "لالّة يامنة";
  }
  function say(k: Line, force = false) {
    if (!force && (subTime > 0 || elapsed - lastVoice < 3.45)) {
      reply = k;
      return;
    }
    logEvent("line-" + k);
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
    report({ ...hud, memory: { ...hud.memory } });
  }
  function note(text: string, seconds = 2) {
    hud.hint = text;
    hintTime = seconds;
  }
  function subtitle(txt: string, n: number, sec: number) {
    hud.speaker = "";
    audio.say(n);
    logEvent(n === 1 ? "warning" : "door");
    hud.subtitle = txt;
    subTime = sec;
  }
  const ash = nightAsh(scene),
    wakeGold = spellStep(scene);
  const reduced =
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  let dashBuffer = 0,
    otherBuffer = 0,
    hunterSeen = false,
    resist = 0,
    recovery = 0,
    allyRecovery = 0;
  function clearInput() {
    keys.clear();
    sent.held = false;
    sent.x = sent.y = 0;
    stick.x = stick.y = 0;
    finger = -1;
    held = false;
    holdTime = 0;
    hud.charge = 0;
  }
  let lobbyPlaying = false;
  function reset(title = false) {
    dashBuffer = otherBuffer = resist = recovery = allyRecovery = 0;
    trial = 0;
    const muted = hud.muted;
    hud = {
      ...empty,
      ...newRun(),
      code: roomLink?.code ?? "",
      invite: title
        ? new URLSearchParams(location.search).get("room")?.toUpperCase() || ""
        : "",
      memory: recall(),
      seed: Math.floor(Math.random() * 10000000),
      remembered: remember("promise"),
      unlocked: remember("seal"),
      muted,
      mode: title ? "title" : "choose",
    };
    allyRoll = allyCast = bind = cool = bolt = 0;
    seen = { ...remote };
    allyVelocity.setScalar(0);
    events.length = 0;
    if (
      process.env.NODE_ENV !== "production" &&
      new URLSearchParams(location.search).get("encounter") === "chains"
    ) {
      hud.seed = 9;
    }
    if (
      process.env.NODE_ENV !== "production" &&
      new URLSearchParams(location.search).get("encounter") === "faces"
    )
      hud.seed = 1;
    // The shared hunter link replays this route. Regular runs keep their random seed.
    if (
      ["hunter", "castle"].includes(
        new URLSearchParams(location.search).get("encounter") || "",
      )
    )
      hud.seed = 38;
    if (
      process.env.NODE_ENV !== "production" &&
      new URLSearchParams(location.search).get("encounter") === "candle"
    )
      hud.seed = 5;
    effigy.reset();
    wolf.reset();
    announced = false;
    Object.assign(hook, freeHook());
    Object.assign(hunt, still());
    Object.assign(wax, freshWax());
    Object.assign(mask, freeMask());
    memory.reset();
    pack = [];
    keeper.reset();
    apparition.reset();
    itinerary = plan(hud.seed);
    delay = arrival = doorTime = visitTime = lossTime = 0;
    gateSound = false;
    reply = undefined;
    hp = bosses[0].life;
    pending = [];
    cinematic = slowTime = echoCast = burstTime = echoFade = 0;
    lastVoice = -15;
    shadow.reset();
    shadow.root.visible = false;
    foe.set(0, 0, -6.1);
    you.set(-0.92, 0, 7.6);
    other.set(1, 0, 7.6);
    ally.root.rotation.y = pi;
    ally.reset();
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
    if (!playing() || hud.guest) return;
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
    hud.reel = "";
    hud.shot =
      hud.shaken =
      hud.companionHurt =
      dashBuffer =
      otherBuffer =
      resist =
      recovery =
      allyRecovery =
        0;
    Object.assign(hook, freeHook());
    Object.assign(hunt, still());
    Object.assign(wax, freshWax());
    Object.assign(mask, freeMask());
    memory.reset();
    pack = [];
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
  function haven() {
    clearCombat();
    audio.reset();
    audio.start();
    hud.mode = "haven";
    enemy.root.visible = false;
    hud.haunt = 0;
    hud.open = false;
    hud.visit = false;
    hud.cache = false;
    hud.room = 0;
    you.set(-1.36, 0, 1.9);
    hero.reset();
    hero.root.rotation.y = pi;
    yaw = pitch = 0;
    visitTime = 0;
    story(
      hud.memory.deaths > 1
        ? "again"
        : hud.memory.deaths === 1
          ? "first"
          : "vendor",
    );
    reportNow();
  }
  function nextPassage() {
    clearCombat();
    audio.fight(false);
    enemy.root.visible = false;
    hud.mode = "explore";
    hud.open = true;
    pack = brood(0, base() - 15, 2, !!roomLink);
    for (const [i, b] of pack.entries()) {
      b.x = i ? -1 : 1;
      b.z = base() - 15 - 4 * i;
    }
    hud.visit = hud.room === (hud.seed % 2 ? 1 : 3) || hud.room === 4;
    hud.choice = "";
    reply = undefined;
    hud.haunt = 0;
    doorTime = 0;
    hud.approach = 0;
    hud.meters = Math.ceil(you.z - base() + 30);
    yaw = 0;
    pitch = 0.06;
    zoom = 0;
    logEvent("hinge");
    audio.cue("r-hinge");
    audio.tone(73, 32, 2, 0.18);
    note("تحلّ الباب… دوز!", 2.3);
    reportNow();
  }
  function end(win: boolean, finished = false) {
    if (hud.reel) return;
    if (!finished && hud.shade === hunterId && hud.mode === "fight") {
      clearCombat();
      hud.reel = win
        ? hud.hp <= hud.maxHp * 0.15
          ? "survived"
          : "victory"
        : "taken";
      hud.subtitle = "";
      subTime = 0;
      reply = undefined;
      audio.cancelSpeech();
      audio.hush(true);
      hunt.dark = 1;
      begin(hunt, "rest", duration(hud.reel));
      enemy.root.rotation.y = face(you.clone().sub(foe));
      if (win) {
        hitStop = 0.085;
        kick = 0.71;
        magic.bloom(foe, "#ffdb8c", 2.1);
        howl("unravel");
      } else howl("lastbreath");
      reportNow();
      return;
    }
    audio.fight(false);
    clearCombat();
    if (win) {
      if (hud.shade === candleId) {
        effigy.fall();
        wispSound("melt");
      } else if (hud.shade === hunterId) {
        wolf.reset();
      } else if (hud.shade === jailerId) {
        keeper.fall();
        iron("falliron");
      } else if (hud.shade === thiefId) {
        apparition.fall();
        glass("shatter");
      } else {
        logEvent("death");
        audio.cue("r-crumble", 0.88);
      }
      deposit(minor() ? 6 : 5);
      if (!finished) {
        audio.cue("after", 1, 0.83);
        fx.burst(foe, 4);
        magic.bloom(foe, "#fff8b0", 1.4);
      }
      if (minor()) {
        const spot = foe.clone();
        if (!finished)
          for (let j = 0; j < 6; j++)
            fx.anim(spot, 1.16 + j * 0.08, (g) => {
              const s = flare(g, glow, 0xffbd53, 0, 0, 0, 0.83, 1);
              return (u) => {
                const q = ease(u),
                  a = 5 * u + (j * pi) / 3;
                s.position.set(
                  (you.x - spot.x) * q + Math.sin(a) * (1 - q),
                  (1 - q) * 1.5 + 0.88 * q + Math.sin(pi * u),
                  (you.z - spot.z) * q + Math.cos(a) * (1 - q),
                );
                s.material.opacity = 1.2 * (1 - u ** 5);
              };
            });
        hud.hp = Math.min(hud.maxHp, hud.hp + 24);
        if (hud.room > 0) {
          const memory = memories[hud.room];
          if (memory) story(memory);
        }
        powerUp(24);
        hud.mode = "explore";
        hud.guard++;
        hud.shade = -1;
        enemy.root.visible = false;
        enemy.root.scale.setScalar(1);
        delay = Math.max(3.35, subTime + 0.1);
        hud.approach = delay;
        reply = undefined;
        note("٦ ✦　+٢٤ فالصحّة", 2.15);
        if (hud.guard >= rooms[hud.room].guards && rooms[hud.room].boss < 0)
          delay = Math.max(2.3, subTime - 2.3);
        reportNow();
        return;
      }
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
      hud.memory = { ...hud.memory, deaths: hud.memory.deaths + 1 };
      save(hud.memory);
      lossTime = 0;
      hud.mode = "loss";
      audio.tone(149, 21, 2.4, 0.34);
      say("defeat", true);
    }
    reportNow();
  }
  function wake() {
    const arriving = hunt.phase === "snuff";
    clearCombat();
    if (!arriving && itinerary[hud.room].guards[hud.guard] === hunterId) {
      begin(hunt, "snuff", hushTime);
      hud.reel = "arrival";
      hud.shot = 0;
      hud.subtitle = "";
      reply = undefined;
      subTime = 0;
      delay = hud.approach = 0;
      foe.set(
        you.x > 0 ? -1.5 : 1.5,
        0,
        base() + (you.z - base() < -2 ? 4.85 : -4.85),
      );
      enemy.root.rotation.y = face(you.clone().sub(foe));
      audio.hush(true);
      howl("snuff");
      if (hunterSeen) hud.shot = 7.65;
      hunterSeen = true;
      reportNow();
      return;
    }
    if (!announced && itinerary[hud.room].guards[hud.guard] === jailerId) {
      announced = true;
      delay = hud.approach = 1.78;
      iron("drag");
      panic = 0.54;
      note("سمعتو داك الجرّ؟", 1.7);
      return;
    }
    announced = false;
    audio.fight(true);
    hud.mode = "fight";
    hud.locked = true;
    hud.shade = itinerary[hud.room].guards[hud.guard] ?? -1;
    hp = life();
    hud.fork = false;
    hud.rescue = false;
    hud.approach = 0;
    hud.haunt = 0;
    positionPartner();
    hud.boss = 100;
    hud.stamina = 100;
    hud.skill = hud.spell = 0;
    hud.combo = chain = chainTime = 0;
    shout = second = curse = false;
    attackIndex = 0;
    dressEnemy();
    enemy.root.visible = true;
    reveal = 1.1;
    pitch = 0.02;
    if (minor()) {
      if (!arriving)
        foe.set(
          you.x > 0 ? -2.1 : 2.1,
          0,
          base() + (you.z - base() < -2 ? 5 : -5),
        );
      enemyWait = 2.25;
      panic = 0.69;
      if (!arriving) fx.burst(foe, 2, true);
      if (hud.shade === candleId) {
        enemy.root.rotation.y = face(you.clone().sub(foe));
        wispSound("kindle");
        say("pyre", true);
        hud.speaker = shades[candleId].name;
      } else if (hud.shade === hunterId) {
        begin(hunt, "stalk", 1.06);
        hunt.dark = 1;
        panic = 0;
      } else if (hud.shade === jailerId) {
        enemyWait = 2.85;
        enemy.root.rotation.y = face(you.clone().sub(foe));
        say("jailer", true);
        hud.speaker = shades[jailerId].name;
      } else if (hud.shade === thiefId) {
        mask.slot = roomLink ? 1 : 0;
        enemy.root.rotation.y = face(you.clone().sub(foe));
        say("faces", true);
        hud.speaker = shades[thiefId].name;
      } else audio.cue("r-ghost", 0.68);
      if (
        hud.shade === thiefId ||
        (hud.guard === 0 && hud.shade !== hunterId && hud.shade !== candleId)
      ) {
        pack = brood(foe.x, foe.z, hud.shade === thiefId ? 3 : 2, !!roomLink);
        glass("crawl");
      }
      note(
        [
          "ملي ينقز، تفادى باش يرجع الضّو",
          "ردّ بالك من الدّائرة ديال العافية",
          "بعّد من الدّائرة قبل ما يشدّك!",
          "قلّب على الضّو البنفسجي تحت رجليها",
          "كيتخبّى من بعد الضربة… شدّو بالخيوط",
        ][hud.shade],
        2.55,
      );
      reportNow();
      return;
    }
    if (!hud.wave) {
      foe.set(you.x > 0 ? -1.65 : 1.65, 0, base() - 4.8);
    } else {
      foe.set(1.15, 0, base() + (you.z - base() < -2 ? 4.5 : -4.5));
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
    if (hud.reel || trial > 0 || wax.phase === "split") return;
    const open = !hunt.stolen && (hitWindow > 0 || stun > 0);
    const total = life();
    // The hunter's eclipse shields him from spell bursts during the chase.
    // Break it with a bind or a clean evade to cash in the combo.
    const shrouded = hud.shade === hunterId && hunt.stolen;
    hp -= damageFor(
      hud,
      shrouded ? damage * 0.52 : damage,
      open,
      magicHit && hud.shade !== hunterId,
    );
    if (hud.shade === candleId && !second) hp = Math.max(hp, total * 0.5);
    if (!minor() && hud.wave === 2 && !hud.asked)
      hp = Math.max(hp, total * 0.54);
    hud.boss = Math.max(0, (100 * hp) / total);
    enemyHurt = open ? 0.88 : 0.24;
    if (!magicHit) audio.tone(open ? 192 : 560, open ? 46 : 333, 0.31, 0.16);
    if (hp <= 0) {
      end(true);
      return;
    }
    if (!minor() && hud.wave === 2 && !hud.asked && hp <= total * 0.54) {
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
      if (minor()) {
        hitWindow = 0;
        stun = 0;
        panic = 1;
        enemyWait = 0.51;
        fx.burst(foe, 3, true);
        if (hud.shade === candleId) {
          splitWax(wax);
          orbitWax(wax, foe, hud.room);
          pending = [];
          flight = undefined;
          throwback.setScalar(0);
          hud.bound = 0;
          wispSound("splitwax");
          say("scatter", true);
          hud.speaker = "روح الشمعة";
        }
        if (hud.shade === hunterId) {
          hud.bound = 0;
          if (hunt.phase === "rest" || hunt.phase === "stalk")
            begin(hunt, "stalk", 0.42);
          say("scent", true);
          hud.speaker = shades[hunterId].name;
          pack = brood(foe.x, foe.z, 2, !!roomLink);
          glass("crawl");
        }
        if (hud.shade === jailerId) hook.phase = "idle";
        if (hud.shade === thiefId) {
          say("reflection", true);
          hud.speaker = shades[thiefId].name;
          if (mask.phase !== "broken") {
            mask.phase = "appear";
            warningLeft = 0;
            mask.echo = -1;
            mask.left = 1.05;
            mask.shards = 0;
          }
          pack = brood(foe.x, foe.z, roomLink ? 3 : 2, !!roomLink);
          glass("crawl");
        }
        return;
      }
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
    logEvent("zap");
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
    stun = hitWindow = hud.shade === hunterId ? 1.29 : 2.16;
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
    if (!minor() && hud.wave === 2) say("eclipse");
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
    if (wax.phase === "split") {
      douse(you, heavy ? 8 : 5.9, 0);
      return;
    }
    logEvent("fire");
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
    fx.beam(from, to, big, travel, palm);
    if (big) fx.beam(hero.palms[1].getWorldPosition(new V()), to, true, travel, hero.palms[1]);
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
    breakBug(you, p.charged ? 6 : 4.4);
    if (
      !p.lands ||
      hud.mode !== "fight" ||
      Math.hypot(foe.x - p.to.x, foe.z - p.to.z) > 1.3
    ) {
      fx.impact(p.to, p.aim, false, false);
      return;
    }
    const open = !hunt.stolen && (hitWindow > 0 || stun > 0);
    if (mirrorShot(p.charged)) return;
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
    hit(p.damage + (combo.explode ? 300 : 0) + bloodBonus(p.charged));
  }
  // A neutral dodge normally retreats. Against a pounce, choose the clearer
  // side if that retreat would leave the player pinned inside the marked circle.
  function evade(p: T.Vector3, velocity: T.Vector3, back: T.Vector3) {
    if (velocity.length() > 0.3) return velocity.clone().normalize();
    if (hunt.phase !== "spring") return back;
    const distance = (v: T.Vector3) =>
      inside(p.clone().addScaledVector(v, 3.72)).distanceTo(target);
    if (distance(back) > range + 0.18) return back;
    let best = back,
      space = distance(back);
    for (const offset of [pi / 2, -pi / 2, pi * 0.74, -pi * 0.74]) {
      const option = dir(face(back) + offset);
      const room = distance(option);
      if (room > space) {
        best = option;
        space = room;
      }
    }
    return best;
  }
  function action(k: string) {
    if (hud.reel && k !== "mute" && k !== "leave" && k !== "pause") {
      if (k === "skip" && !hud.guest && !hud.paused) {
        audio.cancelSpeech();
        finishReel();
      }
      return;
    }
    if (k === "leave") {
      stopParty();
      history.replaceState(null, "", location.pathname);
      reset(true);
      return;
    }
    if (hud.mode === "title" && k === "pair") {
      void connect(hud.invite);
      return;
    }
    if (
      !hud.guest &&
      hud.visit &&
      k === "trade" &&
      hud.mode === "explore" &&
      !hud.paused
    ) {
      clearCombat();
      hud.mode = "haven";
      visitTime = 0;
      story(hud.memory.deaths ? "again" : "vendor");
      reportNow();
      return;
    }
    if (!hud.guest && hud.visit && k === "continue" && hud.mode === "haven") {
      hud.mode = "explore";
      audio.cancelSpeech();
      hud.subtitle = "";
      subTime = 0;
      reportNow();
      return;
    }
    if (hud.guest && k !== "mute") {
      if (playing() && !hud.paused && !hud.offline) guestAction(k);
      return;
    }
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
        const link = new URLSearchParams(location.search).get("encounter");
        if (!link || link === "castle") {
          hud.rescue = true;
          hud.trace = hud.rescued = 0;
          gateSound = false;
          you.set(-0.72, 0, 39);
          other.set(0.9, 0, 39);
          hero.reset();
          ally.reset();
          pitch = -0.117;
          yaw = 0;
          zoom = 0;
        }
        hud.mode = "explore";
        hud.mana = (hud.unlocked ? 50 : 25) + (hud.memory.owned & 2 ? 25 : 0);
        arrival = 0;
        subtitle("نورة… واخّا تسمعتي صوتي، عنداك تحلّي الباب.", 1, 3.76);
        reportNow();
      } else {
        hud.gifts = [...hud.gifts, hud.options[i]];
        returnTime = 0.8;
        oldEye.copy(camera.position);
        camera.getWorldDirection(oldAim).multiplyScalar(2.2).add(oldEye);
        enemy.root.rotation.x = 0;
        hud.wave++;
        nextPassage();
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
    if (
      k === "haven" &&
      (hud.mode === "title" || hud.mode === "loss" || hud.mode === "win")
    ) {
      haven();
      return;
    }
    if (k.startsWith("buy-") && hud.mode === "haven") {
      if (buy(hud.memory, Number(k.slice(4)))) {
        save(hud.memory);
        visitTime = 0;
        audio.cue("r-pact");
        story("masktrade");
        reportNow();
      }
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
    if (hud.shaken) {
      if (k === "dash") dashBuffer = 0.29;
      return;
    }
    if (
      wax.phase === "split" &&
      (k === "skill" || k === "spell" || k === "ult")
    ) {
      if (k === "skill" && !hud.skill) {
        hud.skill = 0.65;
        douse(you, 6.2, 0);
      }
      return;
    }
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
      dash.copy(evade(you, velocity, dir(yaw)));
      hud.stamina -= 24;
      hud.roll = hud.shade === hunterId ? 1.23 : 1.08;
      queued = false;
      windup = 0;
      casting = 0;
      rolling = 0.41;
      held = false;
      holdTime = hud.charge = 0;
      audio.cue("rush", 0.94, 0.96 + Math.random() * 0.09);
      if (!oath) fx.burst(you, 0.94);
      if (
        !curse &&
        !hud.rescue &&
        warningLeft > 0 &&
        canCounter() &&
        (hook.phase !== "throw" || hook.slot === 0) &&
        you.distanceTo(target) < range
      ) {
        trial = 0;
        hud.trial = false;
        if (hud.shade === hunterId) {
          if (hunt.stolen) howl("rekindle");
          hunt.stolen = false;
        }
        stun = hud.shade === hunterId ? 0.79 : 2.25;
        hitWindow = hud.shade === hunterId ? 1.32 : 2.7;
        warningLeft = 0;
        enemyWait = 2.8;
        if (hud.shade !== hunterId) hud.skill = 0;
        slowTime = 0.34;
        powerUp(hud.gifts.includes("bolt") ? 37 : 22);
        if (hud.gifts.includes("bolt"))
          pending.push({ delay: 0.21, kind: "volt", damage: 184, big: true });
        if (!minor() && hud.wave === 0 && !shout && subTime <= 0) {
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
      breakBug(you, 6);
      if (hud.mode === "fight" && foe.distanceTo(you) < 6.2 && !curse) {
        warningLeft = 0;
        bindWindow();
        enemyWait = 2.12;
        powerUp(12);
        if (hud.gifts.includes("twin")) summon(4);
        if (!minor() && hud.wave === 1 && !shout && subTime <= 0) {
          say("bind", true);
          shout = true;
        }
        hit(103);
        if (!playing() || hud.reel) return;
        fx.impact(foe.clone().setY(1.43), dir(yaw + pi), true, false);
        kick = 0.5;
        if (hitWindow > 0)
          note(
            hud.shade === jailerId
              ? "شدّيتيه بالخيوط! ضرب دابا"
              : "شدّيتيها بالخيوط! ضرب دابا",
          );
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
  // Noura runs the encounter. Driss has his own camera, movement, attack
  // chain and cooldowns. Both protect one life pool and share the seal.
  const ally = actor(scene, wardrobe, glow),
    other = ally.root.position;
  ally.rig.cloth.color.setHex(0xffb564);
  ally.rig.capeMat.emissive.setHex(0xff8240);
  const fit = oath && bloodline(oath.scene, reduced);
  const dressHero = fit?.(hero, "hero"),
    dressAlly = fit?.(ally, "ally"),
    dressEcho = fit?.(shadow, "echo"),
    dressMirror = fit?.(apparition.thief, "mirror");
  const palace = castle(scene, atlas, glow),
    aura = seals(hero.root, ally.root, apparition.double);
  ally.root.visible = false;
  // Ground contact under each planted boot, one draw for both players.
  const bootGeometry = new T.PlaneGeometry(0.75, 1.05).rotateX(-pi / 2);
  const contact = new T.InstancedMesh(
    bootGeometry,
    new T.MeshBasicMaterial({
      map: glow,
      color: 0x030310,
      transparent: true,
      depthWrite: false,
      opacity: 0.86,
    }),
    4,
  );
  contact.frustumCulled = false;
  scene.add(contact);
  const imprint = new T.Object3D();
  function groundFeet() {
    let i = 0;
    for (const player of [hero, ally]) {
      if (!player.root.visible || (player === hero ? rolling : allyRoll) > 0)
        continue;
      imprint.rotation.y = player.root.rotation.y;
      for (const foot of player.feet) {
        const weight = 1 - T.MathUtils.smoothstep(foot.y, 0.08, 0.37);
        if (weight <= 0) continue;
        imprint.position.copy(foot.point).y = 0.047;
        imprint.scale.setScalar(weight);
        imprint.updateMatrix();
        contact.setMatrixAt(i++, imprint.matrix);
      }
    }
    contact.count = i;
    contact.instanceMatrix.needsUpdate = true;
  }
  const allyVelocity = new V(),
    allyDash = new V();
  let roomLink: RoomLink<Packet> | undefined,
    remote = idle(),
    sent = idle(),
    seen = idle();
  let allyRoll = 0,
    allyCast = 0,
    allyStyle = 0,
    allyHeavy = false,
    cool = 0,
    bind = 0,
    bolt = 0,
    allyHeld = 0;
  let roomTimer = 0,
    epoch = 0,
    serial = 0,
    received = 0,
    lastEvent = 0,
    onlineAt = 0;
  const events: Packet["events"] = [];
  let remoteFrame: Packet | undefined;
  const subject = () => (hud.guest ? other : you);
  const partyScale = () => (roomLink ? 1.58 : 1);
  const logEvent = (k: string) => {
    if (!roomLink || hud.guest) return;
    events.push([++serial, k]);
    if (events.length > 12) events.shift();
  };
  function positionPartner() {
    if (!roomLink) return;
    if (other.distanceTo(you) < 9 && Math.abs(other.z - base()) < 10.6) return;
    other.copy(you);
    other.x += you.x > 0 ? -1.8 : 1.8;
    inside(other);
    ally.root.rotation.y = pi;
    ally.reset();
    allyVelocity.setScalar(0);
  }
  function packet(): Packet {
    const pose = (o: T.Group): [number, number, number] => [
      o.position.x,
      o.position.z,
      o.rotation.y,
    ];
    return {
      hud: snapshotHud(hud),
      hero: pose(hero.root),
      ally: pose(ally.root),
      foe: pose(enemy.root),
      target: [target.x, target.z, 0],
      hook: hud.shade === jailerId ? { ...hook } : undefined,
      hunt: hunt.phase === "quiet" ? undefined : { ...hunt },
      wax:
        hud.shade === candleId
          ? { ...wax, flames: wax.flames.map((f) => ({ ...f })) }
          : undefined,
      mask: hud.shade === thiefId ? { ...mask } : undefined,
      brood: pack.length ? pack.map((b) => ({ ...b })) : undefined,
      warning: warningLeft,
      span: teleTime,
      curse,
      range,
      visible: enemy.root.visible,
      time,
      roll: rolling,
      cast: casting > 0 ? 1 - casting / castSpan : 0,
      heavy,
      style,
      allyRoll,
      allyCast,
      allyStyle,
      allyHeavy,
      cool,
      bind,
      bolt,
      fade: farewell,
      finish: cinematic,
      seq: ++serial,
      events: events.slice(),
    };
  }
  function iron(
    k: "drag" | "castiron" | "snap" | "falliron",
    broadcast = true,
  ) {
    if (broadcast) logEvent(k);
    audio.cue(`r-${k}`);
  }
  function glass(
    k: "veil" | "fracture" | "razor" | "crawl" | "pounce" | "chip" | "shatter",
    broadcast = true,
  ) {
    if (broadcast) logEvent(k);
    audio.cue(k === "shatter" ? "r-fracture" : `r-${k}`);
  }
  function howl(
    k:
      | "snuff"
      | "claws"
      | "prowl"
      | "maul"
      | "rekindle"
      | "dawn"
      | "unravel"
      | "falseclaw"
      | "nightwind"
      | "lastbreath",
    broadcast = true,
  ) {
    if (broadcast) logEvent(k);
    audio.cue(k === "dawn" ? "r-rekindle" : `r-${k}`);
  }
  function replay(k: string) {
    if (
      k === "kindle" ||
      k === "splitwax" ||
      k === "douse" ||
      k === "bloodburst" ||
      k === "melt"
    ) {
      wispSound(k, false);
      if (k === "melt") effigy.fall();
      if (k === "bloodburst") bloodVisual();
      return;
    }
    if (
      k === "unravel" ||
      k === "nightwind" ||
      k === "lastbreath" ||
      k === "falseclaw" ||
      k === "snuff" ||
      k === "claws" ||
      k === "prowl" ||
      k === "maul" ||
      k === "rekindle" ||
      k === "dawn"
    ) {
      if (k === "dawn") wolf.fall();
      if (k === "rekindle" || k === "dawn") magic.bloom(foe, "#ffd58a", 1.29);
      if (k === "maul") fx.burst(target, range, true);
      howl(k, false);
      return;
    }
    if (
      k === "veil" ||
      k === "fracture" ||
      k === "razor" ||
      k === "crawl" ||
      k === "pounce" ||
      k === "chip" ||
      k === "shatter"
    ) {
      if (k === "shatter") apparition.fall();
      if (k === "fracture" || k === "veil" || k === "shatter")
        magic.bloom(foe, "#d963ff", 1.1);
      glass(k, false);
      return;
    }
    if (k === "drag" || k === "castiron" || k === "snap" || k === "falliron") {
      if (k === "falliron") {
        keeper.fall();
        fx.burst(foe, 3, true);
      }
      iron(k, false);
      return;
    }
    if (k.startsWith("line-")) {
      const name = k.slice(5);
      if (Object.hasOwn(words, name)) audio.cue(`r-${name as Line}`);
      return;
    }
    if (k === "fire" || k === "ally") {
      const shooter = k === "fire" ? hero : ally;
      const to = foe.clone().setY(1.5);
      const hand = shooter.palms[(k === "fire" ? style : allyStyle) % 2 === 0 ? 1 : 0];
      fx.beam(hand.getWorldPosition(new V()), to, true, 0.13, hand);
      audio.cue("swish");
      fx.impact(
        to,
        foe.clone().sub(shooter.root.position).normalize(),
        false,
        false,
      );
    } else if (k === "death") {
      fx.burst(foe, 3, true);
      audio.cue("r-crumble");
    } else if (k === "zap") {
      magic.bolt(foe);
      audio.cue("r-volt");
    } else if (k === "hinge") audio.cue("r-hinge");
    else if (k === "rush") {
      audio.cue("rush");
      if (!oath) fx.burst(other, 1);
    } else if (k === "echoShot") {
      fx.beam(foe.clone().setY(1.4), target.clone().setY(0.3), true, 0.14);
      fx.burst(target, range, true);
      audio.cue("slam", 0.38, 1.6);
    } else if (k === "slam") {
      fx.burst(target, range, true);
      audio.cue("slam", 0.8);
    } else if (k === "warning") audio.say(1);
    else if (k === "door") audio.say(2);
  }
  function readFrame(p: Packet) {
    if (p.seq <= received) return;
    received = p.seq;
    const old = hud.mode;
    if (p.hud.reel !== hud.reel) {
      clearInput();
      allyHeld = 0;
      audio.cancelSpeech();
    }
    if (p.hud.companionHurt > hud.companionHurt) {
      sent.held = false;
      allyHeld = 0;
    }
    if (p.hud.fork && !hud.fork) yaw = 0;
    if (hud.rescue && !p.hud.rescue) {
      pitch = 0.035;
      gateSound = true;
      arrival = 2.2;
    }
    if (p.hud.seed !== hud.seed) {
      itinerary = plan(p.hud.seed);
      yaw = 0;
      pitch = 0.07;
      zoom = 0;
    }
    // Local profile stays on this device. The host owns the run's choices.
    const locked = old === p.hud.mode ? hud.locked : p.hud.locked;
    Object.assign(hud, p.hud, {
      locked,
      stamina: 100,
      charge: Math.min(1, allyHeld / 0.65),
      roll: p.cool,
      skill: p.bind,
      spell: p.bolt,
      cast: p.allyCast,
    });

    if (old !== hud.mode) {
      audio.fight(hud.mode === "fight");
      if (!playing()) clearInput();
      if (hud.mode === "release" || hud.mode === "ending") {
        oldEye.copy(camera.position);
        camera.getWorldDirection(oldAim).multiplyScalar(4).add(oldEye);
      }
      if (p.hud.shade === hunterId && hud.mode === "fight") pitch = 0.02;
      if (hud.mode === "explore") {
        yaw = 0;
        pitch = hud.rescue ? -0.117 : 0.06;
      }
    }
    Object.assign(hook, p.hook ?? freeHook());
    Object.assign(mask, p.mask ?? freeMask());
    Object.assign(hunt, p.hunt ?? still());
    if (wax.phase === "split") {
      for (const [i, f] of wax.flames.entries()) {
        if (f.alive && p.wax?.flames[i]?.alive === false)
          fx.burst(new V(f.x, 0, f.z), 1.65);
      }
    }
    Object.assign(wax, p.wax ?? freshWax());
    for (const [i, bug] of pack.entries()) {
      if (bug.mode !== "gone" && p.brood?.[i]?.mode === "gone")
        fx.impact(new V(bug.x, 0.34, bug.z), new V(0, 1, 0), false, true);
    }
    pack = p.brood ?? [];
    if (p.hook && (hook.phase === "throw" || hook.phase === "pull"))
      hud.hint = chainHint(1);
    warningLeft = p.warning;
    teleTime = p.span;
    curse = p.curse;
    range = p.range;
    target.set(p.target[0], 0, p.target[1]);
    danger.position.copy(target).y = 0.056;
    danger.scale.setScalar(range);
    sanctuary.position.copy(target).y = 0.064;
    inner.scale.setScalar(1 - warningLeft / teleTime);
    tide.scale.setScalar(3.4 + (13 * warningLeft) / teleTime);
    enemy.root.visible = p.visible;
    dressEnemy();
    farewell = p.fade;
    cinematic = p.finish;
    rolling = p.roll;
    casting = p.cast > 0 ? 1 - p.cast : 0;
    castSpan = 1;
    style = p.style;
    heavy = p.heavy;
    allyCast = p.allyCast;
    allyRoll = p.allyRoll;
    allyStyle = p.allyStyle;
    allyHeavy = p.allyHeavy;
    for (const [id, k] of p.events)
      if (id > lastEvent) {
        lastEvent = id;
        replay(k);
      }
    remoteFrame = p;
    reportNow();
  }
  function guestFrame(dt: number) {
    arrival += dt;
    const snap = remoteFrame;
    if (!snap) return;
    const place = (o: T.Group, q: Packet["hero"]) => {
      const a =
        Math.hypot(o.position.x - q[0], o.position.z - q[1]) > 3
          ? 1
          : 1 - Math.exp(-dt * 24);
      o.position.x += (q[0] - o.position.x) * a;
      o.position.z += (q[1] - o.position.z) * a;
      o.rotation.y += angle(o.rotation.y, q[2]) * a;
    };
    place(hero.root, snap.hero);
    place(ally.root, snap.ally);
    place(enemy.root, snap.foe);
    if (hud.reel) {
      clearInput();
      return;
    }
    if (hud.locked) followTarget(other, dt, 10);
    const key = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
    const x = stick.x + key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft"),
      y = stick.y + key("KeyS", "ArrowDown") - key("KeyW", "ArrowUp");
    const len = Math.hypot(x, y),
      norm = Math.max(1, len);
    sent.x = (x * Math.cos(yaw) + y * Math.sin(yaw)) / norm;
    sent.y = (y * Math.cos(yaw) - x * Math.sin(yaw)) / norm;
    sent.ax = -Math.sin(yaw);
    sent.ay = -Math.cos(yaw);
    sent.pick =
      keys.has("ShiftLeft") || Math.hypot(stick.x, stick.y) > 0.89 ? 1 : -1;
    allyHeld = sent.held ? allyHeld + dt : 0;
  }
  function guestAction(k: string) {
    if (k === "lock" && hud.mode === "fight") hud.locked = !hud.locked;
    if (k === "dash") sent.dash++;
    if (k === "skill") sent.skill++;
    if (k === "spell") sent.special++;
    if (k === "ult") sent.ult = (sent.ult ?? 0) + 1;
    if (k === "attack") sent.held = true;
    if (k === "release" && sent.held) {
      sent.held = false;
      sent.charged = allyHeld >= 0.65;
      sent.attack++;
    }
    if (k === "cancel") sent.held = false;
  }
  function partnerStep(dt: number) {
    if (!roomLink || hud.guest) return;
    const i = remote;
    allyRoll = Math.max(0, allyRoll - dt);
    allyCast = Math.max(0, allyCast - dt);
    cool = Math.max(0, cool - dt);
    bolt = Math.max(0, bolt - dt);
    bind = Math.max(0, bind - dt);
    otherBuffer = Math.max(0, otherBuffer - dt);
    const wish = new V(i.x, 0, i.y).clampLength(0, 1);
    allyVelocity.lerp(
      wish.multiplyScalar(i.held ? 2.4 : i.pick === 1 ? 6.1 : 3.62),
      1 - Math.exp(-dt * 12),
    );
    if (hud.companionHurt) {
      if (i.dash > seen.dash) otherBuffer = 0.29;
      seen = { ...i };
      return;
    }
    if ((i.dash > seen.dash || otherBuffer > 0) && !cool) {
      otherBuffer = 0;
      allyRoll = 0.41;
      cool = hud.shade === hunterId ? 1.23 : 1.08;
      allyDash
        .copy(evade(other, allyVelocity, other.clone().sub(foe).normalize()))
        .normalize();
      logEvent("rush");
      audio.cue("rush", 0.7);
      if (!oath) fx.burst(other, 0.95);
      if (
        !hud.rescue &&
        warningLeft > 0 &&
        canCounter() &&
        !curse &&
        (hook.phase !== "throw" || hook.slot === 1) &&
        other.distanceTo(target) < range
      ) {
        trial = 0;
        hud.trial = false;
        if (hud.shade === hunterId) {
          if (hunt.stolen) howl("rekindle");
          hunt.stolen = false;
        }
        stun = hud.shade === hunterId ? 0.79 : 2.25;
        hitWindow = hud.shade === hunterId ? 1.32 : 2.7;
        warningLeft = 0;
        enemyWait = 2.8;
        powerUp(22);
      }
    }
    const prev = other.z;
    if (allyRoll)
      other.addScaledVector(
        allyDash,
        dt * (1.5 + 13.1 * Math.sin((pi * allyRoll) / 0.41)),
      );
    else other.addScaledVector(allyVelocity, dt);
    boundPlayer(other, prev);
    treasure(other);
    const fight = hud.mode === "fight";
    const aim = fight ? focusWax(other).clone().sub(other) : allyVelocity;
    if (!allyRoll && aim.length() > 0.08)
      ally.root.rotation.y +=
        angle(ally.root.rotation.y, face(aim)) * (1 - Math.exp(-dt * 14));
    const prevInput = seen;
    seen = { ...i };
    if (!fight && hud.open && i.attack > prevInput.attack && !allyRoll)
      breakBug(other, 4.4);
    if (!fight || allyRoll || trial) return;
    const distance = other.distanceTo(foe);
    if (wax.phase === "split") {
      if (!allyCast && i.attack > prevInput.attack) {
        allyCast = i.charged ? 0.54 : 0.365;
        allyHeavy = i.charged;
        allyStyle = 5;
        douse(other, i.charged ? 8 : 5.9, 1);
      } else if (i.skill > prevInput.skill && !bind) {
        bind = 0.65;
        douse(other, 6.2, 1);
      }
      return;
    }
    if ((i.ult ?? 0) > (prevInput.ult ?? 0)) ascend();
    if (i.skill > prevInput.skill && !bind && distance < 6.2 && !curse) {
      bind = 8;
      bindWindow();
      enemyWait = 2.12;
      warningLeft = 0;
      powerUp(12);
      allyCast = 0.46;
      allyStyle = 5;
      allyHeavy = true;
      audio.cue("bind");
      fx.burst(other, 5);
      breakBug(other, 6);
      logEvent("ally");
      hit(103);
    } else if (i.special > prevInput.special && !bolt && distance < 16) {
      bolt = 7;
      allyCast = 0.48;
      allyStyle = 5;
      allyHeavy = true;
      spark(hud.bound ? 410 : 245);
    } else if (i.attack > prevInput.attack && !allyCast && distance < 16) {
      allyStyle = i.charged ? 5 : (allyStyle % 5) + 1;
      allyHeavy = i.charged;
      allyCast = i.charged ? 0.54 : 0.365;
      const to = foe.clone().setY(1.58);
      const hand = ally.palms[allyStyle % 2 === 0 ? 1 : 0];
      fx.beam(hand.getWorldPosition(new V()), to, i.charged, 0.12, hand);
      audio.cue("swish", 0.67);
      logEvent("ally");
      fx.impact(to, aim.normalize(), i.charged, false);
      breakBug(other, i.charged ? 6 : 4.4);
      if (mirrorShot(i.charged)) return;
      powerUp(i.charged ? 7 : 3);
      hit(
        i.charged
          ? 187 + bloodBonus(true)
          : allyStyle === 5
            ? 196
            : 64 + allyStyle * 6,
      );
    }
  }
  function stopParty() {
    epoch++;
    clearTimeout(roomTimer);
    roomLink?.close();
    roomLink = undefined;
    remote = idle();
    sent = idle();
    seen = idle();
    remoteFrame = undefined;
    lastEvent = received = 0;
    ally.root.visible = false;
    events.length = 0;
    hud.code = "";
    hud.guest = false;
    hud.offline = false;
  }
  async function connect(code: string) {
    stopParty();
    const id = epoch;
    hud.mode = "wait";
    hud.guest = !!code;
    hud.code = code;
    audio.start();
    reportNow();
    try {
      const link = await enter<Packet>(
        code,
        code ? "driss" : "noura",
        validParty,
        "house",
      );
      if (signal.aborted || epoch !== id) {
        link.close();
        return;
      }
      roomLink = link;
      hud.code = link.code;
      onlineAt = performance.now();
      reportNow();
      async function sync() {
        if (signal.aborted || epoch !== id) return;
        try {
          const r = await link.exchange(
            sent,
            !link.slot && hud.mode !== "wait" ? packet() : null,
            link.slot ? "driss" : "noura",
          );
          if (signal.aborted || epoch !== id) return;
          if (r.online) {
            onlineAt = performance.now();
            hud.offline = false;
            if (link.slot) {
              if (r.world && validParty(r.world)) readFrame(r.world);
            } else {
              remote = r.input;
              if (hud.mode === "wait") reset();
            }
          }
        } catch {}
        if (signal.aborted || epoch !== id) return;
        if (hud.mode !== "wait" && performance.now() - onlineAt > 3800) {
          hud.offline = true;
          clearInput();
        }
        if (hud.mode === "wait" || hud.offline || hud.paused) reportNow();
        roomTimer = window.setTimeout(
          () => void sync(),
          hud.mode === "wait" ? 380 : link.direct() ? 36 : 85,
        );
      }
      void sync();
    } catch {
      if (epoch === id && !signal.aborted) {
        stopParty();
        reset(true);
        hud.fail = true;
        reportNow();
      }
    }
  }

  function dressEnemy() {
    const shade = shades[hud.shade];
    enemy.rig.hips.visible =
      hud.shade !== jailerId &&
      hud.shade !== thiefId &&
      hud.shade !== hunterId &&
      hud.shade !== candleId;
    if (hud.shade === candleId) {
      enemy.root.scale.setScalar(1);
      exposed.position.set(0, 1.74, 0.49);
      return;
    }
    if (hud.shade === hunterId) {
      enemy.root.scale.setScalar(1);
      exposed.position.set(0, 1.36, 1.91);
      return;
    }
    if (hud.shade === thiefId) {
      enemy.root.scale.setScalar(1);
      exposed.position.set(0, 1.81, 0.37);
      return;
    }
    if (hud.shade === jailerId) {
      enemy.root.scale.setScalar(1);
      exposed.position.set(0, 2, 0.78);
      return;
    }
    exposed.position.set(0, 1.24, 0.24);
    enemy.costume(shade?.skin ?? hud.wave);
    if (shade) {
      enemy.root.scale.multiplyScalar(0.78);
      enemy.rig.cloth.color.setHex(shade.color);
      enemy.rig.capeMat.emissive.setHex(shade.color);
    }
  }
  function treasure(p: T.Vector3) {
    const r = itinerary[hud.room];
    if (
      !hud.cache ||
      Math.hypot(p.x - r.side * (size(hud.room) - 0.65), p.z - base() - r.z) >
        1.65
    )
      return;
    hud.cache = false;
    deposit(2);
    magic.bloom(p, "#ffdb70");
    audio.cue("r-pulse", 0.65, 1.2);
    if (r.loot === 0) hud.hp = Math.min(hud.maxHp, hud.hp + 35);
    if (r.loot === 1) powerUp(50);
    if (r.loot === 2) {
      hud.skill = hud.spell = 0;
      hud.stamina = 100;
      powerUp(20);
    }
    note(
      [
        "بركة جدّاتي　+٣٥ فالصحّة",
        "نصّ الخاتم تعمّر",
        "رجعات ليك القوّة والسّحر",
      ][r.loot] + "　✦ +٢",
      3,
    );
    if (subTime <= 0 && hud.mode === "explore" && hud.room === 3)
      story("secret");
  }
  function travel(dt: number) {
    const room = rooms[hud.room];
    arrival += dt;
    if (hud.haunt > 0) hud.haunt = Math.max(0, hud.haunt - dt);
    const d = you.z - base();
    if (hud.open && pack.length) {
      // Harmless scouts retreat down the passage. Dash through them for mana.
      if (d < -9 && pack[0].left > 0) {
        glass("crawl");
        pack[0].left = 0;
      }
      for (let i = 0; i < pack.length; i++) {
        const b = pack[i];
        if (b.mode === "gone") continue;
        const hunter = roomLink && other.z < you.z ? other : you;
        b.x = (i ? -1 : 1) * (1.03 + 0.59 * Math.sin(doorTime * 4.5 + i));
        if (hunter.z - b.z < 4.6) b.z -= dt * (2.1 + i * 0.26);
        if (b.z < base() - 28.5) b.mode = "gone";
        else if (
          (rolling && Math.hypot(b.x - you.x, b.z - you.z) < 1.39) ||
          (roomLink &&
            allyRoll &&
            Math.hypot(b.x - other.x, b.z - other.z) < 1.39)
        ) {
          b.mode = "gone";
          chip(b, true);
        }
      }
    }
    if (hud.rescue) {
      rescueStep(dt);
      return;
    }
    if (hud.fork) {
      yaw = 0;
      hud.meters = Math.ceil(Math.hypot(Math.abs(you.x) - 3.55, you.z + 7.6));
      if (
        forkView > 0.95 &&
        velocity.length() > 0.2 &&
        Math.hypot(Math.abs(you.x) - 3.55, you.z + 7.6) < 1.58
      ) {
        const west = you.x < 0;
        takeArch(itinerary, west);
        hud.fork = false;
        magic.bloom(you, west ? "#c595ff" : "#ffbc45", 1.55);
        nextPassage();
        note("ورا الباب… " + shades[itinerary[1].guards[0]].name, 2);
      }
      return;
    }
    if (delay > 0) {
      delay = Math.max(0, delay - dt);

      hud.approach = delay;
      if (delay === 0) {
        if (hud.guard === room.guards && room.boss < 0) {
          if (hud.room === 0) {
            hud.fork = true;
            const [left, right] = routes(itinerary);
            hud.west = itinerary[left].guards[0];
            hud.east = itinerary[right].guards[0];
            yaw = 0;
            pitch = 0.035;
            gateSound = false;
            audio.cue("r-pact");
            note("اختار منين غادي دوز", 3);
          } else nextPassage();
        } else wake();
      }
      return;
    }
    if (hud.open) {
      doorTime += dt;
      hud.meters = Math.max(0, Math.ceil(Math.hypot(you.x, d + 30)));
      if (d <= -29.6) {
        hud.room++;
        pack = [];
        hud.visit = false;
        hud.open = false;
        hud.rescued = 0;
        hud.guard = 0;
        hud.cache = true;
        arrival = 0;
        hud.hp = Math.min(hud.maxHp, hud.hp + 16);
        hud.shade = -1;
        delay = 0;
        whisper = called = false;
        positionPartner();
        const next = rooms[hud.room];
        if (next.line) story(next.line);
        if (hud.room === 1 || hud.room === 4) {
          hud.haunt = 4.15;
          panic = 0.65;
          audio.cue(hud.room === 1 ? "r-murmurs" : "r-mirror");
        }
        if (hud.room === 3) audio.cue("r-murmurs");
        if (hud.room === 5) audio.cue("r-knock");
        note(next.name, 2.55);
      }
      return;
    }
    hud.meters = Math.ceil(Math.hypot(you.x, d + 6));
    if (hud.room === 2) {
      const dist = Math.hypot(you.x, d + 11.34);
      if (!whisper && dist < 11 && subTime <= 0) {
        whisper = true;
        subtitle("آ نورة… حلّي ليا آ بنيتي، راه البرد قتلني.", 2, 4.15);
        panic = 0.36;
      }
      if (dist < 4 && !called) {
        called = true;
        audio.tone(91, 29, 1.15, 0.23);
        audio.tone(79, 37, 1.18, 0.24, 0.44);
        panic = 0.81;
      }
      if (called && whisper && subTime <= 0) wake();
    } else if (d <= -2 && arrival >= 3.6 && subTime <= 0) wake();
  }
  const guide = group(scene);
  const circle = lit(0x6dffcd);
  for (const r of [2.47, 2.58])
    mesh(
      guide,
      new T.RingGeometry(r - 0.032, r, 64),
      circle,
      0,
      0.068,
      0,
    ).rotation.x = -pi / 2;
  const star = mesh(guide, new T.OctahedronGeometry(0.132), circle, 0, 0.83, 0);
  const halo = flare(guide, glow, 0x17ffbd, 0, 0.97, 0, 2, 1.44);
  const sheen = mesh(
    guide,
    new T.PlaneGeometry(5.8, 5.8),
    new T.MeshBasicMaterial({
      map: glow,
      color: 0x2dffac,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
    0,
    0.06,
    0,
  );
  sheen.rotation.x = -pi / 2;
  const sparks = Array.from({ length: 13 }, () =>
    mesh(guide, new T.OctahedronGeometry(0.033), circle),
  );
  function guideVisual() {
    guide.visible = hud.rescue;
    if (!guide.visible) return;
    guide.scale.set(0.68, 1, 0.68);
    guide.position.set(
      0.44 * Math.sin(time * 1.3),
      0,
      Math.max(8, subject().z - 3.15),
    );
    star.rotation.y = time * 2.5;
    star.position.y = halo.position.y = 0.91 + 0.19 * Math.cos(time * 2.8);
    halo.material.opacity = hud.inside ? 1.37 : 0.66;
    sparks.forEach((s, i) => {
      const a = (2 * pi * i) / 13 + time * 0.6;
      s.position.set(
        Math.sin(a) * 2.52,
        0.18 + 0.34 * Math.sin(a * 3 + time * 2) ** 2,
        Math.cos(a) * 2.52,
      );
    });
    const rel = guide.position.clone().sub(subject());
    hud.bearing = face(rel) - yaw - pi;
  }
  // Light follows distance along the causeway. No timer or forced wait.
  function rescueStep(dt: number) {
    const old = hud.trace;
    hud.trace += dt;
    if (old < 3.95 && hud.trace >= 3.95) story("guide");
    const d = you.z;
    hud.rescued = clamp((39 - d) / 29, 0, 1);
    hud.inside = Math.abs(you.x) < 1.55;
    if (d < 19 && !gateSound) {
      gateSound = true;
      audio.cue("r-hinge");
      logEvent("hinge");
    }
    if (d > 10) return;
    hud.rescue = false;
    hud.rescued = 1;
    hud.inside = false;
    if (roomLink && other.z > 10.55) {
      other.copy(you);
      other.x += you.x > 0 ? -1.4 : 1.4;
      ally.reset();
    }
    powerUp(14);
    magic.bloom(you, "#7affc8", 1.2);
    audio.cue("r-pulse");
    note("تحرّرات الرّوح　✦ +١٤ فالخاتم", 2);
    arrival = 2.2;
    pitch = 0.035;
  }
  function boundPlayer(p: T.Vector3, previousZ: number) {
    if (hud.rescue) {
      bridgeBounds(p);
      p.y = 0;
      return;
    }
    passage(p, previousZ, hud.room, hud.open && doorTime >= 0.72);
    p.y = 0;
  }
  function harm(fixed?: number) {
    hud.hp = Math.max(
      0,
      hud.hp -
        ((fixed ??
          (minor() ? shades[hud.shade].damage : bosses[hud.wave].damage) +
            (second ? 5 : 0)) -
          (hud.memory.owned & 1 ? 2 : 0)),
    );
    if (hud.hp <= 0 && !hud.breath && hud.memory.owned & 4) {
      hud.hp = 35;
      hud.breath = true;
      audio.cue("r-pact");
      magic.bloom(you, "#ffbb65");
      note("نَفَس جدّاتي رجّعك للحياة!", 2.6);
    }
  }
  function breakBug(p: T.Vector3, reach: number) {
    if (!pack.length) return;
    const bug = killBug(pack, p, reach);
    if (!bug) return;
    fx.beam(p.clone().setY(1.07), new V(bug.x, 0.4, bug.z), false, 0.09);
    chip(bug, true);
  }
  function chip(b: Bug, earned: boolean) {
    glass("chip");
    const spot = new V(b.x, 0.34, b.z);
    fx.impact(spot, new V(0, 1, 0), false, true);
    if (earned) powerUp(5);
  }
  function wispSound(
    k: "kindle" | "splitwax" | "douse" | "bloodburst" | "melt",
    broadcast = true,
  ) {
    if (broadcast) logEvent(k);
    audio.cue(k === "melt" ? "r-splitwax" : `r-${k}`);
  }
  function bloodVisual() {
    const spot = foe.clone();
    magic.arc(spot.clone().setY(1.5), "#ff5026", 1.8, -0.56, 0.38);
    fx.anim(spot, 0.56, (g) => {
      const flame = flare(g, glow, 0xff4713, 0, 1.29, 0, 4);
      const ring = mesh(
        g,
        new T.TorusGeometry(1, 0.028, 5, 38),
        new T.MeshBasicMaterial({
          color: 0xffbb39,
          transparent: true,
          depthWrite: false,
        }),
      );
      ring.rotation.x = pi / 2;
      ring.position.y = 0.105;
      return (u) => {
        const f = clamp((u - 0.17) / 0.83, 0, 1);
        flame.material.opacity = Math.sin(pi * Math.sqrt(f)) * 1.45;
        ring.scale.setScalar(2.6 * Math.sqrt(f));
        ring.material.opacity = 1 - f;
      };
    });
  }
  function bloodBonus(charged: boolean) {
    const bonus = burnHealth(hud, charged);
    if (bonus) {
      bloodVisual();
      wispSound("bloodburst");
      kick = 0.47;
    }
    return bonus;
  }
  function focusWax(p: T.Vector3) {
    if (wax.phase !== "split") return foe;
    const f = wax.flames[nearest(wax, p)];
    return f ? new V(f.x, 0, f.z) : foe;
  }
  function followTarget(p: T.Vector3, dt: number, speed: number) {
    const delta = p.clone().sub(focusWax(p));
    const split = wax.phase === "split";
    if (split && delta.lengthSq() < 0.25) return;
    const turn = angle(yaw, face(delta)) * (1 - Math.exp(-dt * speed));
    yaw += split ? clamp(turn, -2.5 * dt, 2.5 * dt) : turn;
  }
  function douse(p: T.Vector3, reach: number, slot: 0 | 1) {
    const index = unlight(wax, p, reach);
    if (index < 0) {
      if (reach > 2 && wax.phase === "split") {
        const from = (slot ? ally : hero).palms[0].getWorldPosition(new V());
        const tip = focusWax(p)
          .clone()
          .sub(p)
          .clampLength(0, reach)
          .add(p)
          .setY(0.75);
        fx.beam(from, tip, false, 0.06);
        magic.bloom(tip, "#82b6d4", 0.32);
        audio.tone(470, 165, 0.17, 0.055);
      }
      return;
    }
    const flame = wax.flames[index],
      spot = new V(flame.x, 0.75, flame.z);
    const actor = slot ? ally : hero;
    fx.beam(actor.palms[0].getWorldPosition(new V()), spot, true, 0.085);
    fx.burst(spot, 1.49);
    magic.bloom(spot, "#77fff3", 0.74);
    wispSound("douse");
    powerUp(5);
    if (wax.flames.every((f) => !f.alive)) {
      const again = hud.bloodfire;
      hud.bloodfire = true;
      waxPhase(wax, "weak", 3.34);
      hitWindow = wax.left;
      hud.skill = bind = 0;
      magic.bloom(foe, "#ff812d", 1.52);
      if (again) {
        powerUp(25);
        note("طفيتيهم كاملين! زادتك القوّة", 2.4);
      } else {
        say("bloodfire", true);
        hud.speaker = "روح الشمعة";
        note("عافية العهد • كل ضربة مشحونة كتنقص ٤ من الصحّة", 4.25);
      }
    }
  }
  function stepWax(dt: number) {
    const prey = roomLink && wax.side < 0 ? other : you;
    const v = prey.clone().sub(foe);
    enemy.root.rotation.y +=
      angle(enemy.root.rotation.y, face(v)) * (1 - Math.exp(-9 * dt));
    wax.left = Math.max(0, wax.left - dt);
    if (wax.phase === "split") {
      orbitWax(wax, foe, hud.room);
      if (rolling) douse(you, 1.6, 0);
      if (roomLink && allyRoll) douse(other, 1.6, 1);
      const remaining = wax.flames.filter((f) => f.alive).length;
      if (!remaining) return;
      if (wax.left) {
        note(
          "قرّب وطفّي الشّعلات • باقي " +
            remaining +
            "　·　" +
            Math.ceil(wax.left) +
            " ث",
          0.24,
        );
        return;
      }
      hp = Math.min(life(), hp + remaining * life() * 0.06);
      hud.boss = (hp * 100) / life();
      wax.flames = [];
      waxPhase(wax, "drift", 1.54);
      note("رجعات ليها القوّة من الشّمع", 1.52);
      wispSound("kindle");
      return;
    }
    if (hud.bound > 0 || cinematic > 0 || stun > 0) {
      if (wax.phase !== "weak") waxPhase(wax, "weak", 2);
      wax.left = Math.max(wax.left, stun, hud.bound, 0.29);
      hitWindow = Math.max(hitWindow, wax.left);
      warningLeft = 0;
      return;
    }
    if (wax.phase === "weak") {
      if (!wax.left) waxPhase(wax, "drift", second ? 0.99 : 1.45);
      return;
    }
    if (wax.phase === "cast") {
      warningLeft = wax.left;
      inner.scale.setScalar(1 - warningLeft / teleTime);
      warnMat.opacity = 0.84 + 0.13 * Math.sin(time * 23);
      if (!wax.left) {
        logEvent("slam");
        fx.burst(target, range, true);
        for (const s of [-1, 1])
          fx.beam(
            foe.clone().add(new V(s, 2.33, 0)),
            target.clone().setY(0.17),
            true,
            0.095,
          );
        wispSound("bloodburst");
        if (
          (!rolling && you.distanceTo(target) < range) ||
          (roomLink && !allyRoll && other.distanceTo(target) < range)
        ) {
          harm();
          hud.hurt = 0.46;
          panic = 0.7;
          kick = 0.62;
          if (hud.hp <= 0) {
            end(false);
            return;
          }
        }
        waxPhase(wax, "weak", 1.5);
        hitWindow = wax.left;
        wax.side = wax.side === 1 ? -1 : 1;
        note("ضرب دابا!", 1.34);
      }
      return;
    }
    const tangent = new V(v.z, 0, -v.x).normalize();
    const length = v.length();
    foe.addScaledVector(v.normalize(), dt * clamp(length - 5, -1.85, 3.68));
    foe.addScaledVector(tangent, dt * wax.side * 1.27);
    inside(foe);
    if (!wax.left) {
      waxPhase(wax, "cast", second ? 1.07 : 1.38);
      teleTime = warningLeft = wax.span;
      range = second ? 3.34 : 2.92;
      target.copy(prey);
      danger.position.copy(target).y = 0.061;
      danger.scale.setScalar(range);
      inner.scale.setScalar(0);
      wispSound("kindle");
    }
  }
  function canCounter() {
    return hud.shade !== hunterId
      ? warningLeft < 0.235
      : warningLeft < 0.14 && !chainsLeap(hunt, second);
  }
  function bindWindow() {
    if (hud.shade !== hunterId) {
      stun = 1.7;
      hitWindow = 2.2;
      hud.bound = 3.45;
      return;
    }
    // Both captains can bind, but cannot alternate long stuns indefinitely.
    const glancing = resist > 0 || hunt.stolen;
    stun = glancing ? 0.24 : 1.1;
    hitWindow = glancing ? 0.37 : 1.4;
    hud.bound = stun;
    resist = 3.4;
  }
  function stagger(slot: number, light = false) {
    if (hud.shade !== hunterId || hud.reel) return;
    if (slot) {
      if (allyRecovery) return;
      allyRecovery = 0.66;
      hud.companionHurt = light ? 0.12 : 0.24;
      allyCast = 0;
      allyVelocity.setScalar(0);
    } else {
      if (recovery) return;
      recovery = 0.66;
      hud.shaken = light ? 0.12 : 0.24;
      hud.hurt = light ? 0.21 : 0.49;
      held = queued = false;
      holdTime = windup = casting = power = hud.charge = hud.cast = 0;
      // A projectile already released keeps travelling.
    }
  }
  function stepHunt(dt: number) {
    const prey = hunt.slot && roomLink ? other : you;
    const facePoint = hunt.phase === "spring" ? target : prey;
    const diff = facePoint.clone().sub(foe);
    if (diff.lengthSq() > 0.01)
      enemy.root.rotation.y +=
        angle(enemy.root.rotation.y, face(diff)) * (1 - Math.exp(-12 * dt));
    if (stun > 0 || hud.bound > 0 || cinematic > 0) {
      if (hunt.phase !== "rest") {
        opening(hunt, Math.max(0.28, hitWindow), !!roomLink);
        howl("rekindle");
        magic.bloom(foe, "#ffd58a", 1.29);
      }
      hunt.left = Math.max(hunt.left - dt, stun, hud.bound, 0.06);
      hunt.dark = Math.max(0, hunt.dark - dt * 2.5);
      warningLeft = 0;
      hitWindow = Math.max(hitWindow, hunt.left);
      return;
    }
    rollTimes[0] = rolling;
    rollTimes[1] = allyRoll;
    const event = advanceHunt(
      hunt,
      dt,
      foe,
      source,
      target,
      roomLink ? captains : solo,
      rollTimes,
      second,
    );
    inside(foe);
    steal(hunt, event);
    if (event === "land") {
      kick = 0.56;
      howl("maul");
      fx.burst(foe, 1.96, true);
      target.copy(foe);
      range = 1.96;
    } else if (event === "bluff") {
      howl("falseclaw");
      note("ردّ بالك… راه كيخدعك", 0.53);
    } else if (event === "growl") {
      teleTime = hunt.span;
      range = huntRadius(second);
      danger.position.copy(target).y = 0.061;
      danger.scale.setScalar(range);
      howl("prowl");
      note("خرج من الدّائرة!", teleTime);
    } else if (event === "vanish") {
      howl("claws");
    } else if (
      event === "bite" ||
      event === "miss" ||
      event === "clip" ||
      event === "follow"
    ) {
      const combo = event === "clip" || event === "follow";
      kick = 0.61;
      howl("maul");
      fx.burst(target, range, true);
      if (event === "bite" || event === "clip") {
        harm(combo ? 14 : second ? 28 : 22);
        note("سرق ليك الضّو! تفادى باش ترجّعو", 1.54);
        panic = 0.74;
        hitStop = 0.043;
        if (you.distanceTo(target) < range && !rolling) {
          stagger(0);
          // A glancing bite shouldn't push a stationary player clear of the sweep.
          recoil
            .copy(you)
            .sub(foe)
            .normalize()
            .multiplyScalar(combo ? 2.15 : 9.5);
        }
        if (roomLink && other.distanceTo(target) < range && !allyRoll)
          stagger(1);
        if (hud.hp <= 0) {
          end(false);
          return;
        }
      } else if (!combo) {
        howl("rekindle");
        magic.bloom(foe, "#ffd58a", 1.29);
        powerUp(10);
        note("رجع الضّو! ضرب دابا", hunt.left);
      }
      if (combo) {
        target.copy(foe);
        range = sweepRadius;
        teleTime = hunt.span;
        danger.position.copy(target).y = 0.061;
        danger.scale.setScalar(range);
        howl("claws");
        note("بعد عليه! غادي يدور", teleTime);
      }
      hitWindow = combo ? 0 : hunt.left;
    }
    warningLeft =
      hunt.phase === "spring" || hunt.phase === "sweep" ? hunt.left : 0;
    if (warningLeft) {
      inner.scale.setScalar(1 - warningLeft / teleTime);
      warnMat.opacity = 0.86 + 0.12 * Math.sin(time * 24);
    }
  }
  function stepPack(dt: number) {
    for (let i = 0; i < pack.length; i++) {
      const b = pack[i];
      if (b.mode === "gone") continue;
      if (!roomLink) b.slot = 0;
      const victim = b.slot ? other : you;
      const ready =
        !warningLeft &&
        cinematic <= 0 &&
        hud.hurt <= 0 &&
        !pack.some((m) => m.mode === "leap" || m.mode === "coil");
      const result = skitter(
        b,
        dt,
        victim,
        (b.slot ? allyRoll : rolling) > 0,
        ready,
        i === 1 ? -1 : i === 2 ? 0 : 1,
      );
      b.x = clamp(b.x, -size(hud.room), size(hud.room));
      b.z = clamp(b.z, base() - 10.6, base() + 10.6);
      if (result === "hiss") glass("pounce");
      if (result === "bite" || result === "miss") {
        chip(b, false);
        if (result === "bite" && cinematic <= 0) {
          harm(5);
          stagger(b.slot, true);
          hud.hurt = 0.19;
          kick = 0.19;
          if (hud.hp <= 0) {
            end(false);
            return;
          }
        }
      }
    }
  }
  function exposeMask(duration: number) {
    if (mask.phase === "broken") return;
    glass("fracture");
    magic.bloom(foe, "#ffc4ff", 1.22);
    fx.impact(foe.clone().setY(1.67), new V(0, 1, 0), true, true);
    warningLeft = 0;
    mask.phase = "broken";
    mask.left = duration;
    mask.shards = 0;
    hitWindow = Math.max(hitWindow, duration);
    note("تهرّس القناع! ضرب دابا", duration);
  }
  function mirrorShot(charged: boolean) {
    if (hud.shade !== thiefId) return false;
    const result = challenge(mask, charged);
    if (result === "shatter") exposeMask(2.35);
    if (result !== "reflect") return false;
    magic.arc(foe.clone().setY(1.3), "#eb4ed7", 0.92, 0.29);
    audio.cue("r-mirror", 0.47);
    note("كتسرق الضربات! شدّ مطوّل وطلّق", 1.4);
    return true;
  }
  function stepMask(dt: number) {
    const src = mask.slot ? ally : hero;
    const cast = mask.slot
      ? allyCast > 0
        ? 1 - allyCast / (allyHeavy ? 0.54 : 0.365)
        : 0
      : casting > 0
        ? 1 - casting / castSpan
        : 0;
    memory.record(
      dt,
      src.root.position,
      src.root.rotation.y,
      clamp((mask.slot ? allyRoll : rolling) / 0.41, 0, 1),
      clamp(cast, 0, 1),
      mask.slot ? allyHeavy : heavy,
    );
    const prey = roomLink && !mask.slot ? other : you;
    const delta = prey.clone().sub(foe);
    if (mask.phase !== "copy")
      enemy.root.rotation.y +=
        angle(enemy.root.rotation.y, face(delta)) * (1 - Math.exp(-8 * dt));
    if (stun > 0 || cinematic > 0 || hud.bound > 0) {
      exposeMask(1.9);
      mask.left = Math.max(mask.left, hud.bound, stun);
    }
    mask.left = Math.max(0, mask.left - dt);
    if (mask.phase === "broken") {
      if (!mask.left) {
        mask.slot = roomLink && !mask.slot ? 1 : 0;
        memory.reset();
        mask.phase = "appear";
        mask.left = 1.34;
      }
      return;
    }
    if (mask.phase === "appear") {
      if (delta.length() > 4.9)
        foe.addScaledVector(delta.normalize(), dt * 2.34);
      if (!mask.left) {
        memory.place(foe);
        mask.phase = "copy";
        mask.left = second ? 2.68 : 3.35;
        mask.echo = -1;
        glass("veil");
        magic.bloom(foe, "#df79ff", 0.93);
        note("ضربة مشحونة ولا الخيوط باش تهرّس القناع", mask.left);
      }
      return;
    }
    if (mask.phase === "copy") {
      enemy.root.rotation.y = memory.imitate(mask, foe, dt);
      inside(foe);
      const spell = counterspell(mask, dt);
      if (spell === "aim") {
        target.copy(prey);
        teleTime = mask.echo;
        range = 1.62;
        danger.position.copy(target).y = 0.056;
        danger.scale.setScalar(range);
        glass("razor");
        note("ردّي بالك من خيالك!", 0.85);
      }
      if (mask.echo > 0 || spell === "hit") {
        warningLeft = mask.echo;
        inner.scale.setScalar(1 - mask.echo / teleTime);
        warnMat.opacity = 0.83 + 0.15 * Math.sin(time * 24);
        mask.cast = Math.max(0.01, 1 - mask.echo / teleTime);
        mask.roll = 0;
        enemy.root.rotation.y = face(target.clone().sub(foe));
      }
      if (spell === "hit") {
        logEvent("echoShot");
        audio.cue("slam", 0.38, 1.6);
        fx.beam(foe.clone().setY(1.4), target.clone().setY(0.3), true, 0.14);
        fx.burst(target, range, true);
        if (
          (you.distanceTo(target) < range && !rolling) ||
          (roomLink && other.distanceTo(target) < range && !allyRoll)
        ) {
          harm(second ? 14 : 11);
          hud.hurt = 0.34;
          panic = 0.38;
          kick = 0.43;
          if (!hud.hp) {
            end(false);
            return;
          }
        }
      }
      if (!mask.left) {
        mask.phase = "strike";
        mask.left = teleTime = second ? 0.98 : 1.22;
        target.copy(prey);
        range = 2.16 + mask.shards * 0.35;
        danger.position.copy(target).y = 0.056;
        danger.scale.setScalar(range);
        glass("razor");
        note("بعّد من الزّاج!", mask.left);
      }
    }
    if (mask.phase === "strike") {
      warningLeft = mask.left;
      inner.scale.setScalar(1 - warningLeft / teleTime);
      warnMat.opacity = 0.78 + 0.19 * Math.sin(time * 23);
      if (!mask.left) {
        logEvent("slam");
        audio.cue("slam", 0.5, 1.28);
        fx.burst(target, range, true);
        for (let j = -1; j <= 1; j++)
          fx.beam(
            foe.clone().add(new V(j * 0.87, 2.3, 0)),
            target.clone().setY(0.14),
            true,
            0.1,
          );
        if (
          (you.distanceTo(target) < range && !rolling) ||
          (roomLink && other.distanceTo(target) < range && !allyRoll)
        ) {
          harm(14 + 4 * mask.shards + (second ? 3 : 0));
          hud.hurt = 0.4;
          kick = 0.62;
          panic = 0.57;
          if (hud.hp <= 0) {
            end(false);
            return;
          }
        }
        exposeMask(1.43);
      }
    }
  }
  function chainHint(slot: 0 | 1) {
    if (hook.slot === slot)
      return hook.phase === "throw"
        ? "خرج من الدّائرة الحمرا!"
        : "تفادى باش تفلت من السّلسلة!";
    const name = hook.slot ? "دريس" : "نورة";
    return hook.phase === "throw"
      ? "ردّ بالك، غادي يشدّ " + name + "!"
      : "عتق " + name + " بالخيوط!";
  }
  const captains = [you, other],
    solo = [you],
    rollTimes = [0, 0];
  function chains(dt: number) {
    const players = roomLink ? captains : solo;
    if (!roomLink) hook.slot = 0;
    const victim = players[hook.slot];
    const facing = (hook.phase === "throw" ? target : victim).clone().sub(foe);
    if (
      hook.phase === "idle" ||
      hook.phase === "throw" ||
      hook.phase === "pull"
    )
      enemy.root.rotation.y +=
        angle(enemy.root.rotation.y, face(facing)) * (1 - Math.exp(-8 * dt));
    if (stun > 0 || cinematic > 0 || hud.bound > 0) {
      if (hook.phase === "pull" || hook.phase === "throw") {
        iron("snap");
        note("تقطعات السّلسلة! ضرب دابا", 1.35);
      }
      hook.phase = "idle";
      enemyWait = Math.max(0.45, enemyWait);
      warningLeft = 0;
      return;
    }
    if (hook.phase === "idle") {
      if (enemyWait > 0) {
        if (facing.length() > 4.35)
          foe.addScaledVector(facing.normalize(), dt * (second ? 2.15 : 1.63));
        return;
      }
      hookPhase(hook, "throw", second ? 1.1 : 1.41);
      target.copy(victim);
      note(chainHint(0), hook.span);
    }
    rollTimes[0] = rolling;
    rollTimes[1] = allyRoll;
    const event = advanceHook(
      hook,
      dt,
      foe,
      target,
      players,
      rollTimes,
      second,
    );
    if (event === "release") iron("castiron");
    if (event === "caught" || event === "miss" || event === "escape") {
      iron("snap");
      fx.burst(target, 1.35, true);
      if (event === "caught") {
        (hook.slot ? allyVelocity : velocity).setScalar(0);
        note(chainHint(0), hook.span);
        harm(7);
        hud.hurt = 0.24;
        kick = 0.45;
      } else {
        hitWindow = hook.span;
        enemyWait = hitWindow + 0.58;
        note("توحلات ليه السّلسلة! ضرب دابا", hitWindow);
      }
    }
    if (event === "raise") note("بعّد عليه!", hook.span);
    if (event === "hit" || event === "evaded") {
      logEvent("slam");
      fx.burst(target, range, true);
      audio.cue("slam", 0.85, 0.69);
      audio.tone(118, 32, 0.5, 0.19);
      kick = 0.72;
      if (event === "hit") {
        harm(second ? 25 : 21);
        hud.hurt = 0.52;
        if (you.distanceTo(target) < range && !rolling)
          recoil.copy(you).sub(target).normalize().multiplyScalar(12);
        slam = 1;
        hitStop = 0.048;
        panic = 0.88;
      }
      hitWindow = hook.span;
      enemyWait = hitWindow + 0.55;
      note("ضرب دابا!", hitWindow);
    }
    if (hud.hp <= 0) {
      end(false);
      return;
    }
    const radius = warningRadius(hook);
    warningLeft = radius ? hook.left : 0;
    if (radius) {
      range = radius;
      teleTime = hook.span;
      danger.position.copy(target).y = 0.056;
      danger.scale.setScalar(range);
      inner.scale.setScalar(1 - warningLeft / teleTime);
      warnMat.opacity = 0.78 + 0.19 * Math.sin(time * 23);
    }
  }
  function finishReel() {
    const kind = hud.reel;
    if (!kind) return;
    hud.reel = "";
    hud.shot = 0;
    hud.subtitle = "";
    subTime = 0;
    reply = undefined;
    clearInput();
    seen = { ...remote };
    audio.hush(false);
    if (kind === "arrival") {
      yaw = face(you.clone().sub(foe));
      pitch = 0.02;
      wake();
    } else end(kind !== "taken", true);
  }
  function reelStep(dt: number) {
    const start = hud.shot;
    const t = (hud.shot += dt);
    const cue = (at: number) => start < at && t >= at;
    seen = { ...remote };
    hud.hurt = 0;
    if (hud.reel === "arrival") {
      hunt.left = Math.max(0, hushTime - t);
      hunt.dark = clamp(t / 2.6, 0, 1);
      hero.root.rotation.y +=
        angle(hero.root.rotation.y, face(foe.clone().sub(you))) *
        (1 - Math.exp(-dt * 6));
      if (cue(1.89)) howl("nightwind");
      if (cue(2.92)) {
        say("hunter", true);
        hud.speaker = shades[hunterId].name;
      }
      if (cue(7.88)) howl("claws");
      if (cue(8.13)) hud.subtitle = "";
      if (cue(9.2)) {
        howl("maul");
        kick = 0.63;
        target.copy(foe);
        range = 2;
        fx.burst(foe, 2, true);
      }
      if (cue(10.62)) howl("prowl");
    } else {
      hunt.left = Math.max(0, duration(hud.reel) - t);
      if (hud.reel === "taken") {
        hunt.dark = clamp(0.4 + t * 0.45, 0, 1);
        if (cue(0.9)) howl("snuff");
      } else {
        hunt.dark = 1 - ease((t - 0.58) / 1.92);
        if (cue(0.52)) {
          howl("dawn");
          wolf.fall();
          fx.burst(foe, 2.45);
        }
        if (cue(1.78)) howl("rekindle");
        if (hud.reel === "survived") {
          if (cue(0.17)) howl("lastbreath");
          if (cue(2.46)) {
            say("alive", true);
            hud.speaker = "نورة";
          }
        }
      }
    }
    if (t >= duration(hud.reel)) finishReel();
  }
  function step(dt: number) {
    elapsed += dt;
    if (hud.reel) {
      reelStep(dt);
      return;
    }
    recovery = Math.max(0, recovery - dt);
    allyRecovery = Math.max(0, allyRecovery - dt);
    resist = Math.max(0, resist - dt);
    hud.shaken = Math.max(0, hud.shaken - dt);
    hud.companionHurt = Math.max(0, hud.companionHurt - dt);
    if (dashBuffer > 0) {
      dashBuffer -= dt;
      if (!hud.shaken && !hud.roll) {
        dashBuffer = 0;
        action("dash");
      }
    }
    if (hud.mode === "fight") {
      extra(dt);
      if (!playing() || hud.reel) return;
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
      if (!playing() || hud.reel) return;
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
      cinematic > 0 || hud.shaken
        ? 0
        : (held ? 2.4 : running ? 6.1 : 3.62) * strength;
    const wish = dir(yaw)
      .multiplyScalar(y)
      .addScaledVector(dir(yaw + pi / 2), x)
      .normalize();
    const accel = strength ? (velocity.dot(wish) < 0 ? 13 : 9.7) : 16;
    velocity.lerp(wish.multiplyScalar(speed), 1 - Math.exp(-dt * accel));
    const previousZ = you.z;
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
    boundPlayer(you, previousZ);
    treasure(you);
    partnerStep(dt);
    if (hud.reel) return;
    if (!playing()) return;
    if (Math.abs(you.x) >= size(hud.room) && velocity.x * you.x > 0)
      velocity.x = 0;
    if (
      !hud.open &&
      !hud.rescue &&
      Math.abs(you.z - base()) >= 10.6 &&
      velocity.z * (you.z - base()) > 0
    )
      velocity.z = 0;
    const moving = velocity.length();
    // A retreat rolls backwards. The residual dash velocity must not
    // spin the character around while the controls are neutral.
    if (!rolling && ((strength > 0 && moving > 0.1) || casting || held || hud.locked)) {
      const a = hud.locked
        ? face(focusWax(you).clone().sub(you))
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
      travel(dt);
      return;
    }
    hitWindow -= dt;
    stun -= dt;
    enemyWait -= dt;
    reveal = Math.max(0, reveal - dt);
    foe.addScaledVector(throwback, dt);
    throwback.multiplyScalar(Math.exp(-dt * 8.5));
    inside(foe);
    if (pack.length) stepPack(dt);
    if (hud.mode !== "fight" || hud.reel) return;
    if (hud.shade === candleId) stepWax(dt);
    else if (hud.shade === hunterId) stepHunt(dt);
    else if (hud.shade === thiefId) stepMask(dt);
    else if (hud.shade === jailerId) chains(dt);
    else spiritStep(dt);
    if (hud.mode !== "fight" || hud.reel) return;
    const near = foe.distanceTo(you);
    const separation = hud.shade === hunterId ? 2.41 : 1.65;
    if (wax.phase !== "split" && near < separation && rolling <= 0) {
      const away = near > 0.02 ? you.clone().sub(foe).normalize() : dir(yaw);
      foe.addScaledVector(away, -(separation - near));
      inside(foe);
      you.addScaledVector(away, Math.max(0, separation - foe.distanceTo(you)));
      inside(you);
    }
    if (hud.locked) followTarget(you, dt, 9);
  }
  function spiritStep(dt: number) {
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
        logEvent("slam");
        fx.burst(target, range, true);
        audio.cue("slam", 0.78, 0.74);
        audio.tone(119, 33, 0.49, 0.2);
        if (
          curse
            ? you.distanceTo(target) > 3.4 ||
              (!!roomLink && other.distanceTo(target) > 3.4)
            : (you.distanceTo(target) < range && rolling <= 0) ||
              (!!roomLink && other.distanceTo(target) < range && !allyRoll)
        ) {
          harm();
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
        if (hud.shade === 4 && hud.bound <= 0 && !trial) {
          magic.bloom(foe, "#57fff4");
          audio.cue("rush", 0.46);
          foe.x = you.x > 0 ? -4.4 : 4.4;
          foe.z = base() + (you.z > base() ? -3.9 : 3.9);
          fx.burst(foe, 1.6);
          kick = 0.41;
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
        if (!minor() && hud.wave === 2 && attackIndex % 3 === 1) {
          hitWindow = 0.34;
          magic.arc(target.clone().setY(0.5), "#ff4931", range, 0.1);
          note("ردّ بالك! كاينة ضربة ثانية", 1.4);
        }
        enemyWait = hitWindow + 0.28;
        curse = false;
        if (hud.mode === "fight" && hitWindow > 0.4)
          note(
            minor()
              ? "ضرب دابا!"
              : hud.wave === 0
                ? "الحارس عيا! ضرب دابا"
                : "القناع ضوا! ضرب دابا",
            hitWindow,
          );
      }
    } else if (enemyWait <= 0) {
      attackIndex++;
      const crush = attackIndex % 3 === 0;
      source.copy(foe);
      target.copy(roomLink && attackIndex % 2 === 0 ? other : you);
      range = crush ? 4.15 : rage ? 2.55 : 2.12;
      warningLeft = teleTime = crush
        ? 1.07
        : (minor() ? shades[hud.shade].tempo : bosses[hud.wave].tempo) *
          (rage ? 0.83 : 1);
      curse = crush && !minor() && (hud.wave === 2 || (hud.wave === 1 && rage));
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
  }

  let forkView = 0;
  function cameraStep(dt: number) {
    const title = hud.mode === "title";
    const focus = subject();
    if (hud.mode === "haven") {
      const portrait = camera.aspect < 1;
      const x = hud.visit ? 4.74 : 0,
        z = hud.visit ? base() - 11.48 : -4;
      camera.position.set(
        x + (portrait ? 0 : -0.86) + Math.sin(time * 0.27) * 0.19,
        1.44,
        z + 3.75,
      );
      camera.lookAt(x + (portrait ? 0 : -0.87), portrait ? 0.4 : 1.39, z);
      camera.fov = portrait ? 55 : 49;
      camera.updateProjectionMatrix();
      return;
    }
    const tall = camera.aspect < 1;
    const a = title ? 0.088 * Math.sin(time * 0.23) - 0.018 : yaw;
    const back = dir(a),
      side = dir(a + pi / 2);
    const overhead =
      hunt.phase === "snuff"
        ? ease((hushTime - hunt.left) / 1.74) *
          (1 - ease((hud.shot - 8.3) / 1.3))
        : hunt.phase === "drop"
          ? ease(hunt.left / hunt.span)
          : 0;
    const follow = hud.rescue
      ? tall
        ? 4.85
        : 4.22
      : hud.locked
        ? 3.84 + burstTime * 1.96 + (hud.shade === hunterId ? 0.43 : 0)
        : tall
          ? 3.28
          : 3.04;
    const aim = hud.rescue
      ? pitch - 0.086 * ease((focus.z - 24) / 13) + 0.16 * ease((26 - focus.z) / 11)
      : overhead
        ? T.MathUtils.lerp(pitch + (hud.locked ? 0.145 : 0), -0.245, overhead)
        : title
          ? tall
            ? 0.046
            : -0.034
          : pitch + (hud.locked ? 0.145 + burstTime * 0.12 : 0);
    const offset = title ? (tall ? -0.3 : -0.97) : tall ? 0.34 : 0.595;
    const anchor = focus.clone().addScaledVector(side, offset);
    anchor.y = title ? 1.16 : hud.locked ? 1.46 - overhead * 0.28 : 1.18;
    const length = title ? 2.76 : follow;
    let limit = length;
    for (const [pos, vel, max] of [
      [
        anchor.x,
        back.x,
        hud.open && focus.z - base() < -11
          ? 2.05
          : Math.min(10, size(hud.room) + 1.45),
      ],
      [
        anchor.z - base(),
        back.z,
        hud.rescue ||
        (hud.room === 0 &&
          anchor.z > 6 &&
          Math.abs(anchor.x) < 1.65 &&
          back.z > 0 &&
          gateSound &&
          arrival < 3.45)
          ? 48
          : hud.open && Math.abs(anchor.x) < 2.2 && back.z < 0
            ? 31.5
            : hud.open && focus.z - base() < -11
              ? 33
              : 11.84,
      ],
    ]) {
      if (Math.abs(vel) > 0.001)
        limit = Math.min(limit, (max - Math.sign(vel) * pos) / Math.abs(vel));
    }
    limit = Math.max(0.35, limit);
    zoom = zoom ? Math.min(limit, T.MathUtils.damp(zoom, limit, 9, dt)) : limit;
    camera.position.copy(anchor).addScaledVector(back, zoom);
    camera.position.y += (title ? 0.06 : 0.22) + zoom * Math.tan(aim);
    const point = camera.position.clone().addScaledVector(back, -5);
    if (hunt.phase === "spring")
      point.y +=
        clamp(3.6 - zoom, 0, 2) * 0.27 * ease(1 - hunt.left / hunt.span);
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
      camera.position.set(0, 1.58, base() - 5).lerp(oldEye, 1 - fade);
      point.set(0, 2.5, base() - 11).lerp(oldAim, 1 - fade);
    }
    if (hud.reel && !reduced)
      frameHunt(hud, camera.position, point, subject(), foe, tall);
    // Raise the lens at the rail instead of driving through the player's cape.
    if (hud.mode === "fight" && !hud.reel && zoom < 3.45) {
      const lift = ease((3.45 - zoom) / 2.48);
      camera.position.y += lift * 2.28;
      point.lerp(anchor.clone().addScaledVector(back, -1.08), lift);
    }
    forkView = T.MathUtils.damp(forkView, hud.fork ? 1 : 0, 7, dt);
    if (forkView > 0.003) {
      const z = Math.max(-1.6, Math.min(11, focus.z + 5.8));
      camera.position.lerp(
        new V(
          focus.x * 0.36,
          tall ? 6.9 : 4.65,
          tall ? Math.min(11, z + 3) : z,
        ),
        forkView,
      );
      point.lerp(
        new V(focus.x * 0.34, 0.74, Math.max(-7.1, focus.z - 3.7)),
        forkView,
      );
    }
    camera.lookAt(point);
    const closePounce =
      hunt.phase === "spring" ? clamp((3.7 - zoom) * 0.44, 0, 1) : 0;
    const fov =
      (tall ? 66 : 55) +
      closePounce * 13 +
      (hud.mode === "fight" && !hud.reel
        ? 13 * ease((3.45 - zoom) / 2.48)
        : 0) +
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
    if (hud.paused || hud.offline || document.hidden) return;
    if (width !== canvas.clientWidth || height !== canvas.clientHeight)
      resize();
    slow = raw > 0.042 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 30 && quality > 0.66) {
      quality *= 0.84;
      slow = 0;
      resize();
    }
    if (
      !hud.guest &&
      (hud.mode === "offer" || hud.mode === "upgrade") &&
      hud.pactWait > 0
    ) {
      hud.pactWait = Math.max(0, hud.pactWait - real);
      if (!hud.pactWait) {
        const decision = hud.choice;
        hud.choice = "";
        if (decision) action(decision);
        else reportNow();
      }
    }
    if (!hud.guest && hud.mode === "loss" && (lossTime += real) > 4.35) haven();
    if (
      !hud.guest &&
      hud.mode === "haven" &&
      (visitTime += real) > lengths.first + 1
    )
      hud.subtitle = "";
    if (!hud.guest && hud.mode === "ending") {
      farewell += real;
      if (farewell >= lengths.sealed + 0.75) {
        hud.mode = "win";
        reportNow();
      }
    }
    if (!hud.guest && (hud.mode === "release" || hud.mode === "upgrade")) {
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
    if (hud.guest) {
      guestFrame(dt);
      if (hud.reel) hud.shot = Math.min(duration(hud.reel), hud.shot + dt);
    } else if (playing()) {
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
      0,
      hud.reel === "taken" && hud.shot > 0.34,
    );
    ally.root.visible = !!roomLink && playing();
    if (ally.root.visible)
      ally.animate(
        time,
        dt,
        allyRoll / 0.41,
        allyCast > 0
          ? Math.max(0, 1 - allyCast / (allyHeavy ? 0.54 : 0.365))
          : 0,
        hud.companionHurt * 2.8,
        hud.guest ? Math.min(1, allyHeld / 0.65) : Number(remote.held),
        0,
        allyStyle,
        angle(ally.root.rotation.y, face(allyDash)),
        allyHeavy,
      );
    aftermath(hero, hud);
    if (ally.root.visible) aftermath(ally, hud, true);
    const aftermathPose = !!hud.reel && hud.reel !== "arrival";
    if (hud.mode !== "haven") dressHero?.(dt, aftermathPose);
    if (ally.root.visible) dressAlly?.(dt, aftermathPose);
    wakeGold(hero, dt, playing() && !hud.reel && !rolling && !reduced);
    ash(hud, hero, foe);
    const clone =
      !hud.reel && fight && (hud.echo > 0 || echoFade > 0 || hud.ascend > 0);
    shadow.root.visible = clone;
    if (clone) {
      const side = dir(hero.root.rotation.y + pi / 2);
      shadow.root.position.copy(you).addScaledVector(side, 1.4);
      if (
        Math.abs(shadow.root.position.x) > 8.64 ||
        Math.abs(shadow.root.position.z - base()) > 10.78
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
      dressEcho?.(dt);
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
    exposed.visible =
      !hunt.stolen && !hud.reel && (hud.guest ? hud.exposed : hitWindow > 0);
    exposed.rotation.z = time * 2.7;
    foe.y =
      fight &&
      hud.shade !== jailerId &&
      hud.shade !== thiefId &&
      hud.shade !== hunterId &&
      hud.shade !== candleId
        ? reveal * reveal * 1.56
        : 0;
    effigy.update(
      dt,
      time,
      wax,
      enemy.root.visible && hud.shade === candleId,
      enemy.root,
      enemyHurt,
      camera,
    );
    wolf.update(
      dt,
      time,
      hunt,
      enemy.root,
      enemyHurt,
      (hud.reel === "victory" || hud.reel === "survived") && hud.shot > 0.55,
    );
    audio.hush(
      (lobbyPlaying && (hud.mode === "title" || hud.mode === "choose")) ||
        hunt.phase === "snuff" ||
        hunt.phase === "drop" ||
        (!!hud.reel && (hud.reel === "taken" || hud.shot < 2.35)),
    );
    if (hunt.phase === "snuff") {
      yaw +=
        angle(yaw, face(subject().clone().sub(foe))) *
        (1 - Math.exp(-dt * 3.8));
      pitch += (0.02 - pitch) * (1 - Math.exp(-dt * 3));
    }
    apparition.update(
      time,
      dt,
      enemy.root.visible && hud.shade === thiefId,
      enemy.root,
      mask,
      enemyHurt,
    );
    if (apparition.double.visible) dressMirror?.(dt);
    apparition.brood(time, pack, you, other, hud.open);
    keeper.update(
      dt,
      time,
      enemy.root.visible && hud.shade === jailerId,
      enemy.root,
      hook,
      target,
      hook.slot ? other : you,
      enemyHurt,
      hud.guest ? hud.exposed : hitWindow > 0,
      fx.impact,
    );
    if (
      enemy.root.visible &&
      hud.shade !== jailerId &&
      hud.shade !== thiefId &&
      hud.shade !== hunterId &&
      hud.shade !== candleId
    )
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
    guideVisual();
    danger.visible = (fight || hud.rescue) && warningLeft > 0 && !curse;
    sanctuary.visible = fight && warningLeft > 0 && curse;
    hud.counter =
      danger.visible &&
      !curse &&
      warningLeft > 0 &&
      canCounter() &&
      (hook.phase !== "throw" || hook.slot === Number(hud.guest)) &&
      subject().distanceTo(target) < range &&
      hud.stamina >= 24 &&
      hud.roll === 0;
    if (!hud.guest) hud.exposed = !hunt.stolen && fight && hitWindow > 0;
    beacon.visible = hud.mode === "title" || hud.mode === "explore";
    beacon.rotation.z = time * 0.2;
    hero.root.visible = hud.mode !== "haven";
    const here = subject(),
      cache = itinerary[hud.room];
    beacon.position.z = base() - 12.37;
    beacon.visible =
      !hud.fork &&
      !hud.reel &&
      beacon.visible &&
      !hud.open &&
      !delay &&
      !hud.rescue;
    decorate(
      time,
      dt,
      hud.room,
      hud.open,
      here,
      cache.side * (size(hud.room) - 0.65),
      cache.z,
      hud.cache && playing() && !hud.reel,
      hud.mode === "haven",
      hud.haunt,
      hud.visit,
      hunt.dark,
      hud.rescue,
    );
    env(
      time,
      here,
      foe,
      enemy.root.visible,
      power + burstTime * 0.93,
      panic,
      hud.wave,
      schools[hud.school].color,
      hunt.dark,
      ally.root.visible ? (hud.guest ? you : other) : undefined,
    );
    palace(time, here, hud.fork, hud.rescue, hunt.dark);
    groundFeet();
    aura(
      time,
      dt,
      fight,
      !!hud.reel || !playing(),
      hud.charge,
      hud.cast <= 0.165,
      casting,
      rolling,
      allyCast,
      zoom,
    );
    fx.update(dt);
    cameraStep(dt);
    renderer.render(scene, camera);
    if (now - lastReport > 65 && (playing() || hud.mode === "haven")) {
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
      if (!hud.locked && !hud.fork) yaw -= (e.clientX - px) * 0.006;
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
    if (document.hidden && playing() && !hud.paused && !hud.guest) pause();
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
      stopParty();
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
    lobbySong(playing: boolean) {
      lobbyPlaying = playing;
    },
    get level() {
      return monsterLevel;
    },
  };
}
