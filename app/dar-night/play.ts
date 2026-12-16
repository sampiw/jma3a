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
const path = "/dar-night/";
function sound() {
  let ctx: AudioContext | undefined;
  let mute = false;
  let gain: GainNode | undefined,
    voice: AudioBufferSourceNode | undefined,
    serial = 0;
  const tracks = ["night", "warning", "lure", "growl"].map((name) =>
    fetch(path + name + ".mp3")
      .then((r) => r.arrayBuffer())
      .catch(() => null),
  );
  let decoded: Promise<AudioBuffer | null>[] = [];
  function start() {
    if (!window.AudioContext) return;
    if (!ctx) {
      const c = (ctx = new AudioContext());
      gain = c.createGain();
      gain.gain.value = mute ? 0 : 1;
      gain.connect(c.destination);
      decoded = tracks.map(async (track) => {
        const data = await track;
        return data ? c.decodeAudioData(data).catch(() => null) : null;
      });
      void decoded[0].then((buffer) => {
        if (!buffer || !gain || c.state === "closed") return;
        const loop = c.createBufferSource(),
          volume = c.createGain();
        loop.buffer = buffer;
        loop.loop = true;
        volume.gain.value = 0.51;
        loop.connect(volume).connect(gain);
        loop.start();
      });
    }
    void ctx.resume().catch(() => {});
  }
  function say(index: number) {
    const seq = ++serial;
    void decoded[index]?.then((buffer) => {
      if (!ctx || !buffer || !gain || seq !== serial || ctx.state === "closed")
        return;
      voice?.stop();
      voice = ctx.createBufferSource();
      voice.buffer = buffer;
      voice.connect(gain);
      voice.start();
    });
  }
  function tone(
    f: number,
    to: number,
    seconds: number,
    amp = 0.12,
    delay = 0,
    kind: OscillatorType = "sine",
  ) {
    if (!ctx || mute) return;
    const t = ctx.currentTime + delay,
      o = ctx.createOscillator(),
      g = ctx.createGain();
    o.type = kind;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(to, t + seconds);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp, t + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + seconds + 0.01);
  }
  return {
    start,
    say,
    tone,
    mute: (b: boolean) => {
      mute = b;
      if (gain) gain.gain.value = b ? 0 : 1;
    },
    stop: () => {
      serial++;
      void ctx?.close();
    },
    pause: () => {
      void ctx?.suspend();
    },
  };
}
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
  function beam(a: T.Vector3, b: T.Vector3, charged: boolean) {
    anim(a, 0.37, (g) => {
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
        const f = Math.min(1, u * 3);
        orb.position.copy(diff).multiplyScalar(f);
        orb.material.opacity = 1 - u;
        for (const { tube, mat } of bolts) {
          const start = Math.max(0, Math.floor((u - 0.27) * 44));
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
  return { burst, beam, clear, update };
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
    stepTime = 0,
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
    zoom = 0;
    elapsed =
      rolling =
      casting =
      power =
      panic =
      stepTime =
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
    if (!title) {
      audio.start();
      subtitle("نورة… إيلا سمعتي صوتي، ما تحلّيش الباب.", 1, 5.45);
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
    hud.mode = win ? "win" : "loss";
    hud.locked = false;
    clearInput();
    danger.visible = false;
    hud.subtitle = "";
    hud.hint = "";
    if (win) {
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
    note("تفادى الحمرة، وضرب ملي يتحلّ القناع", 3.6);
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
      note("ردّي بالك… تبدّلات الضربة", 1.4);
    }
  }
  function attack() {
    if (!held) return;
    held = false;
    const heavy = holdTime >= 0.65;
    holdTime = hud.charge = 0;
    if (!playing() || hud.paused || hud.cast > 0 || rolling > 0) return;
    if (heavy && hud.stamina < 19) {
      note("عييتي… تسنّى شوية");
      return;
    }
    const aim = hud.locked ? foe.clone().sub(you).normalize() : dir(yaw + pi);
    hero.root.rotation.y = face(aim);
    casting = 0.41;
    hud.cast = heavy ? 0.69 : 0.38;
    power = heavy ? 1 : 0.54;
    if (heavy) hud.stamina -= 19;
    chain = chainTime > 0 ? (chain % 3) + 1 : 1;
    chainTime = 1.26;
    const rel = foe.clone().sub(you);
    const lands =
      hud.mode === "fight" &&
      rel.length() <= 16 &&
      rel.normalize().dot(aim) > 0.86;
    hero.root.updateMatrixWorld();
    const start = hero.palm
      .getWorldPosition(new V())
      .addScaledVector(aim, 0.19);
    start.y = 1.17;
    const to = lands ? foe.clone() : you.clone().addScaledVector(aim, 12);
    to.y = lands ? 1.63 : 1.17;
    fx.beam(start, to, heavy || chain === 3);
    audio.tone(
      heavy ? 106 : 525,
      heavy ? 618 : 142,
      0.36,
      0.115,
      0,
      "triangle",
    );
    if (lands) {
      fx.burst(foe, heavy ? 1.72 : 0.88);
      hit(heavy ? 175 : chain === 3 ? 119 : 68);
    } else fx.burst(to.clone().setY(0), 1);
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
    if (k === "attack" && hud.cast <= 0.09 && !rolling) {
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
      rolling = 0.41;
      held = false;
      holdTime = hud.charge = 0;
      audio.tone(275, 38, 0.36, 0.134, 0, "triangle");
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
        note("تفادي فـ الوقت! القناع تحلّ");
        audio.tone(440, 1220, 0.83, 0.18);
      }
    }
    if (k === "skill" && !hud.skill && !rolling && hud.stamina >= 18) {
      hud.stamina -= 18;
      hud.skill = 8;
      power = 1;
      casting = 0.52;
      audio.tone(440, 1320, 1, 0.15);
      audio.tone(73, 36, 0.72, 0.25);
      fx.burst(you, 6);
      if (hud.mode === "fight" && foe.distanceTo(you) < 6.2 && !curse) {
        warningLeft = 0;
        stun = 1.7;
        enemyWait = 2.12;
        hitWindow = 2.2;
        hit(103);
        if (hitWindow > 0) note("خيوط نورة شدّاتها! ضرب دابا");
        for (let j = 0; j < 5; j++)
          fx.beam(
            you.clone().setY(0.5 + j * 0.19),
            foe.clone().setY(2.15 - j * 0.32),
            false,
          );
      } else if (curse) note("دخل للدائرة الخضرا!");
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
    velocity.lerp(
      wish.multiplyScalar(speed),
      1 - Math.exp(-dt * (strength ? 9 : 14)),
    );
    if (rolling > 0)
      you.addScaledVector(dash, dt * (5 + 6 * Math.sin((rolling * pi) / 0.41)));
    else you.addScaledVector(velocity, dt);
    inside(you);
    const moving = velocity.length();
    if (moving > 0.6 && !rolling) {
      stepTime -= dt;
      if (stepTime < 0) {
        stepTime = 0.25 + 0.055 * (1 - moving / 6);
        audio.tone(109 + Math.random() * 20, 38, 0.14, 0.058);
        audio.tone(380, 140, 0.06, 0.028, 0, "triangle");
      }
    }
    if ((moving > 0.05 && !casting) || hud.locked) {
      const a = hud.locked ? face(foe.clone().sub(you)) : face(velocity);
      const diff = angle(hero.root.rotation.y, a);
      turn = clamp(diff * 1.6, -1, 1);
      hero.root.rotation.y += diff * (1 - Math.exp(-dt * 14));
    } else turn = 0;
    if (!rolling && !held) hud.stamina = Math.min(100, hud.stamina + dt * 14.5);
    if (hud.mode === "explore") {
      const d = Math.hypot(you.x, you.z + 11.34);
      hud.meters = Math.ceil(d);
      if (!whisper && d < 11 && subTime <= 0) {
        whisper = true;
        subtitle("حلّي ليا آ بنيتي… راني أنا جدّاتك.", 2, 4.86);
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
        audio.tone(119, 23, 0.7, 0.37, 0, "triangle");
        if (
          curse
            ? you.distanceTo(target) > 3.4
            : you.distanceTo(target) < range && rolling <= 0
        ) {
          hud.hp = Math.max(0, hud.hp - (rage ? 44 : 34));
          hud.hurt = 0.52;
          panic = 0.91;
          if (hud.hp <= 0) end(false);
        }
        hitWindow = curse ? 1.78 : rage ? 1.05 : 1.43;
        enemyWait = hitWindow + 0.28;
        curse = false;
        if (hud.mode === "fight") note("القناع تحلّ! ضرب دابا", hitWindow);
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
        note("دخل للدائرة الخضرا! قرّب ليها", teleTime);
      }
      danger.position.copy(target).y = 0.056;
      danger.scale.setScalar(range);
      audio.tone(84, 330, teleTime, 0.175, 0, "triangle");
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
    const recoil = hud.hurt * 0.106 + power * 0.009;
    camera.position.x += Math.cos(time * 172) * recoil;
    camera.position.y += Math.sin(time * 143) * recoil;
    camera.lookAt(point);
    const fov =
      (tall ? 66 : 55) +
      clamp(velocity.length() - 3, 0, 3) * 1.5 -
      3 * hud.charge;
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
      dt = clamp(raw, 0, 0.09);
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
    const move = velocity.length();
    hero.animate(
      time,
      dt,
      move,
      rolling / 0.41,
      clamp(casting / 0.44, 0, 1),
      hud.hurt * 1.9,
      hud.charge,
      turn,
      angle(hero.root.rotation.y, face(velocity)),
    );
    exposed.visible = hitWindow > 0;
    exposed.rotation.z = time * 2.7;
    foe.y = fight ? reveal * reveal * 1.56 : 0;
    if (enemy.root.visible)
      enemy.animate(
        time,
        dt,
        0,
        0,
        warningLeft > 0 ? 1 - warningLeft / teleTime : 0,
        enemyHurt,
        0,
        0,
      );
    danger.visible = fight && warningLeft > 0 && !curse;
    sanctuary.visible = fight && warningLeft > 0 && curse;
    hud.counter = danger.visible && warningLeft < .31 && you.distanceTo(target) < range && hud.stamina>=24 && hud.roll === 0;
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
  return { action, stick };
}
