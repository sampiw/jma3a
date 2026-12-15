import * as T from "three";
import {
  ball,
  glow,
  gradient,
  ink,
  light,
  mascot,
  mesh,
  palette,
  tau,
  v,
} from "./art";
import {
  angle,
  clamp,
  dist,
  pots,
  Match,
  size,
  type Control,
  type Event,
  type Point,
} from "./match";
import { roof } from "./roof";

export interface Snapshot {
  cyan: number;
  rose: number;
  sec: number;
  hits: number;
  charge: number;
  air: boolean;
  toast: string;
  over: boolean;
  danger: boolean;
  target: number | null;
}
const calls = ["ها الصباغة!", "وشّمتو!", "سير تسبح!", "عطيه حمّام!"];
function synth() {
  let ctx: AudioContext | undefined,
    muted = false;
  function init() {
    if (window.AudioContext && !muted) {
      ctx ??= new AudioContext();
      if (ctx.state === "suspended") void ctx.resume();
    }
  }
  function tone(
    f: number,
    to: number,
    len: number,
    vol: number,
    delay = 0,
    type: OscillatorType = "sine",
  ) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator(),
      g = ctx.createGain(),
      t = ctx.currentTime + delay;
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + len);
  }
  function effect(e: Event) {
    if (e === "fling") tone(270, 670, 0.119, 0.055);
    if (e === "leap") tone(220, 990, 0.32, 0.1);
    if (e === "hit" || e === "oof") {
      tone(e === "hit" ? 780 : 350, 90, 0.235, 0.11, 0, "triangle");
      tone(570, 810, 0.165, 0.069, 0.089);
    }
    if (e === "chain" || e === "slam" || e === "super") {
      tone(215, 32, 0.56, 0.33);
      tone(990, 310, 0.21, 0.088, 0.06);
    }
    if (e === "end" || e === "super" || e === "hit")
      [523, 659, 784, 1046, 1318]
        .slice(0, e === "hit" ? 3 : 5)
        .forEach((f, i) => tone(f, f, 0.37, 0.102, i * 0.079, "triangle"));
    if (e === "pop" || e === "chain" || e === "slam") {
      for (let i = 0; i < 6; i++)
        tone(
          150 + Math.random() * 300,
          43 + Math.random() * 145,
          0.115,
          0.038,
          i * 0.024,
        );
    }
  }
  return {
    init,
    effect,
    mute(value: boolean) {
      muted = value;
      if (!muted) init();
    },
    close() {
      void ctx?.close();
    },
  };
}

export type Session = {
  game: Match;
  intro: boolean;
  yaw: number;
  tilt: number;
  paused: boolean;
};
export async function boot(
  canvas: HTMLCanvasElement,
  update: (s: Snapshot) => void,
  aborted: () => boolean,
  resume?: Session,
) {
  const loader = new T.TextureLoader();
  const [sky, arch] = await Promise.all(
    ["horizon", "arch"].map((x) =>
      loader.loadAsync("/midnight/" + x + ".webp"),
    ),
  );
  if (aborted()) {
    sky.dispose();
    arch.dispose();
    return;
  }
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: !resume,
    alpha: false,
    powerPreference: "high-performance",
  });
  const cam = new T.PerspectiveCamera(62, 1, 0.081, 330),
    scene = new T.Scene();
  let game = resume?.game ?? new Match();
  const map = gradient(),
    stage = roof(scene, map, game.ink, sky, arch);
  const audio = synth(),
    avatars = game.actors.map((a) => mascot(scene, map, a.team, a.id));
  const goo = [ink(palette[0], 0.13, 0.09), ink(palette[1], 0.13, 0.09)];
  const balls = Array.from({ length: 20 }, () => {
    const b = mesh(ball, goo[0], scene, 0, 0, 0, 0.274);
    const flare = glow(b, map, 0, 0, 0, 7.8, palette[0], 0.48);
    return { b, flare };
  });
  const bar = new T.InstancedMesh(
    new T.SphereGeometry(1, 7, 5),
    new T.MeshStandardMaterial({ roughness: 0.23 }),
    420,
  );
  bar.frustumCulled = false;
  scene.add(bar);
  const dummy = new T.Object3D(),
    up = v(0, 1, 0),
    dir = v();
  const parts = Array.from({ length: 420 }, () => ({
    pos: v(),
    vel: v(),
    life: 0,
    color: new T.Color(),
    r: 0.1,
  }));
  const waves = Array.from({ length: 18 }, () => {
    const o = mesh(
      new T.TorusGeometry(1, 0.021, 5, 48),
      light(0xffffff),
      scene,
      0,
      0,
      0,
    );
    o.rotation.x = Math.PI / 2;
    o.material.transparent = true;
    o.material.depthWrite = false;
    o.visible = false;
    return { o, life: 0, r: 0 };
  });
  const pip = mesh(
    new T.RingGeometry(0.808, 0.852, 36),
    new T.MeshBasicMaterial({
      color: 0xffffff,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.87,
    }),
    scene,
    0,
    0.042,
    0,
  );
  pip.rotation.x = -Math.PI / 2;
  const markers = game.actors.map((a) => {
    const m = mesh(
      new T.ConeGeometry(0.145, 0.24, 4),
      light(palette[a.team]),
      scene,
      a.x,
      2.8,
      a.z,
    );
    m.rotation.z = Math.PI;
    glow(m, map, 0, 0, 0, 0.83, palette[a.team], 0.6);
    return m;
  });
  let spark = 0,
    wave = 0,
    slow = 0,
    kick = 0,
    toast = "",
    until = 0,
    snap = 0,
    t = 0,
    paused = false;
  let intro = resume?.intro ?? true,
    anim = 0,
    last = 0,
    frame = 0,
    scale = resume ? 0.8 : 1,
    check = 0,
    fpsTime = 0;
  let w = 0,
    h = 0,
    tilt = resume?.tilt ?? 0,
    yaw = resume?.yaw ?? 0,
    viewY = 0,
    turn = 0,
    moveX = 0,
    moveY = 0;
  paused = resume?.paused ?? false;
  const keys = new Set<string>();
  const input: Control = {
    dx: 0,
    dz: 0,
    jump: false,
    held: false,
    aim: null,
    yaw: 0,
    mega: false,
  };
  const reset = () => {
    keys.clear();
    moveX = moveY = 0;
    input.held = input.jump = input.mega = false;
    input.aim = null;
  };
  function event(e: Event, p: Point, team: 0 | 1, n: number) {
    const msg = (s: string) => {
      toast = s;
      until = t + 1.09;
    };
    if (e === "hit") {
      kick = 0.132;
      slow = 0.146;
      msg(n > 1 ? "COMBO ×" + n : calls[game.hits % calls.length]);
    }
    if (e === "oof") {
      kick = 0.179;
      msg("صبغوك!");
    }
    if (e === "chain" && !team) msg("بوووم!");
    if (e === "slam" || e === "super") {
      kick = 0.216;
      slow = 0.18;
      msg(e === "super" ? "SUPER SPLAT!" : "طرطاشة!");
    }
    if (e === "end") reset();
    audio.effect(e);
    if (!["chain", "slam", "super", "pop"].includes(e)) return;
    const a = waves[wave++ % waves.length];
    a.life = 0.42;
    a.r = n;
    a.o.visible = true;
    a.o.position.set(p.x, 0.15, p.z);
    (a.o.material as T.MeshBasicMaterial).color.set(palette[team]);
    const count = e === "pop" ? 30 : 105;
    for (let i = 0; i < count; i++) {
      const z = parts[spark++ % parts.length],
        angle = Math.random() * tau,
        d = (0.25 + Math.random()) * Math.sqrt(n) * 4.2;
      z.life = 0.27 + Math.random() * 0.68;
      z.pos.set(p.x, 0.29, p.z);
      z.color.set(i % 8 ? palette[team] : 0xfff3a3);
      z.vel.set(
        Math.cos(angle) * d,
        1.7 + Math.random() * d * 0.92,
        Math.sin(angle) * d,
      );
      z.r = 0.036 + Math.random() * 0.14;
    }
  }
  game.event = event;
  function start() {
    audio.init();
    audio.effect("leap");
    const fresh = new Match();
    game.ink.pixels.set(fresh.ink.pixels);
    game.ink.area = fresh.ink.area;
    game.ink.version++;
    fresh.ink = game.ink;
    game = fresh;
    game.event = event;
    reset();
    intro = false;
    paused = false;
    game.active = true;
    yaw = tilt = turn = kick = slow = until = viewY = 0;
    for (const p of parts) p.life = 0;
    for (const w of waves) {
      w.life = 0;
      w.o.visible = false;
    }
  }
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    cam.aspect = w / h;
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, 2, Math.sqrt(1280000 / (w * h))) *
        scale,
    );
    renderer.setSize(w, h, false);
  }
  resize();
  const keydown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || intro || paused || game.over)
      return;
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    keys.add(e.code);
    if (e.code === "Space" && !e.repeat) input.jump = true;
    if (e.code === "KeyE") input.mega = true;
    if (e.code === "KeyF") input.held = true;
  };
  function keyup(e: KeyboardEvent) {
    keys.delete(e.code);
    if (e.code === "KeyF") input.held = false;
  }
  window.addEventListener("resize", resize);
  window.addEventListener("blur", reset);
  window.addEventListener("keydown", keydown);
  window.addEventListener("keyup", keyup);
  const held = (a: string, b: string) => +(keys.has(a) || keys.has(b));
  const ray = new T.Raycaster(),
    ground = new T.Plane(v(0, 1, 0), 0),
    pt = v();
  function select(x: number, y: number) {
    ray.setFromCamera(new T.Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), cam);
    const p = game.actors[0];
    let near = 65,
      focus: Point | undefined;
    for (const a of [
      ...game.actors.slice(2),
      ...game.respawn.flatMap((cd, i) => (!cd ? [pots[i]] : [])),
    ]) {
      const proj = pt.set(a.x, 1, a.z).project(cam);
      const d = Math.hypot(
        ((proj.x + 1) * w) / 2 - x,
        ((1 - proj.y) * h) / 2 - y,
      );
      if (d < near && proj.z < 1) {
        near = d;
        focus = { x: a.x, z: a.z };
      }
    }
    if (focus) input.aim = focus;
    else if (ray.ray.intersectPlane(ground, pt))
      input.aim = { x: clamp(pt.x, -18, 18), z: clamp(pt.z, -18, 18) };
    else
      input.aim = { x: p.x + 15 * Math.sin(yaw), z: p.z - 15 * Math.cos(yaw) };
  }
  function loop(ms: number) {
    const step = Math.min(0.064, (ms - (last || ms - 16)) * 0.001);
    last = ms;
    if (paused && frame > 0) {
      anim = requestAnimationFrame(loop);
      return;
    }
    frame++;
    fpsTime += step;
    check++;
    if (check === 86) {
      if (check / fpsTime < 34 && scale > 0.65) {
        scale *= 0.83;
        resize();
      }
      check = 0;
      fpsTime = 0;
    }
    slow = Math.max(0, slow - step);
    const dt = paused ? 0 : step * (slow > 0 ? 0.36 : 1);
    t += dt;
    const p = game.actors[0];
    const az = held("ArrowRight", "KeyL") - held("ArrowLeft", "KeyJ");
    if (az) {
      yaw += az * dt * 2.6;
      turn = t;
    }
    if (
      !intro &&
      t - turn > 2.8 &&
      input.held &&
      Math.hypot(moveX, moveY) < 0.25
    ) {
      const a = game.actors.slice(2).sort((a, b) => dist(p, a) - dist(p, b))[0];
      yaw +=
        clamp(angle(Math.atan2(a.x - p.x, p.z - a.z) - yaw), -1.1, 1.1) *
        dt *
        1.57;
    }
    const mx = moveX + held("KeyD", "KeyD") - held("KeyA", "KeyQ"),
      my =
        moveY +
        Math.max(held("KeyW", "KeyZ"), +keys.has("ArrowUp")) -
        held("KeyS", "ArrowDown");
    const length = Math.max(1, Math.hypot(mx, my));
    input.dx = (Math.cos(yaw) * mx + Math.sin(yaw) * my) / length;
    input.dz = (Math.sin(yaw) * mx - Math.cos(yaw) * my) / length;
    input.yaw = yaw;
    if (!intro)
      for (let remain = dt; remain > 0; remain -= 1 / 90)
        game.tick(Math.min(remain, 1 / 90), input);
    const preview = yaw + (intro ? 0.073 * Math.sin(t * 0.392) : 0);
    const distance = intro ? (w < h ? 4.86 : 5.68) : w < h ? 5.02 : 5.84;
    const elevated = intro ? 2.04 : w < h ? 3.83 : 3.46;
    viewY += (0.54 * p.y - viewY) * (1 - Math.exp(-dt * 13));
    const shake = () => kick * (Math.random() - 0.5);
    cam.position.set(
      p.x - Math.sin(preview) * distance + shake(),
      elevated + viewY + shake(),
      p.z + Math.cos(preview) * distance + shake(),
    );
    const pitch = intro
      ? w < h
        ? 0.142
        : 0.111
      : 0.306 + tilt + 0.047 * viewY;
    cam.rotation.set(-pitch, -preview, shake() * 0.204, "YXZ");
    cam.fov = (w < h ? 66 : 53) + (intro ? 0 : 4) + kick * 32;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    kick *= Math.exp(-dt * 9);
    const aim = game.aim(yaw, input.aim);
    pip.position.set(
      clamp(aim.x, -17.7, 17.7),
      0.039,
      clamp(aim.z, -17.7, 17.7),
    );
    pip.visible = !intro;
    for (const [i, a] of game.actors.entries()) {
      avatars[i](a, t, intro);
      markers[i].visible = !intro && !!i;
      markers[i].position.set(
        a.x,
        a.y + 2.64 + Math.sin(t * 4 + i) * 0.087,
        a.z,
      );
      markers[i].rotation.y = t * 3.5;
    }
    for (const [i, { b, flare }] of balls.entries()) {
      const d = game.drops[i];
      b.visible = !!d;
      if (!d) continue;
      b.position.set(d.x, d.y, d.z);
      b.material = goo[d.team];
      flare.material.color.set(palette[d.team]);
      b.quaternion.setFromUnitVectors(
        up,
        dir.set(d.vx, d.vy, d.vz).normalize(),
      );
      b.scale.set(0.26, 0.414, 0.26);
    }
    let total = 0;
    for (const a of parts)
      if ((a.life -= dt) > 0) {
        a.vel.y -= dt * 23;
        a.pos.addScaledVector(a.vel, dt);
        if (a.pos.y < 0.043) {
          a.pos.y = 0.043;
          a.vel.y *= -0.33;
          a.vel.x *= 0.57;
          a.vel.z *= 0.57;
        }
        dummy.position.copy(a.pos);
        dummy.quaternion.setFromUnitVectors(up, dir.copy(a.vel).normalize());
        const r = a.r * Math.min(1, 4 * a.life);
        dummy.scale.set(r, r * (1 + a.vel.length() * 0.087), r);
        dummy.updateMatrix();
        bar.setMatrixAt(total, dummy.matrix);
        bar.setColorAt(total++, a.color);
      }
    bar.count = total;
    bar.instanceMatrix.needsUpdate = true;
    if (bar.instanceColor) bar.instanceColor.needsUpdate = true;
    for (const a of waves)
      if (a.o.visible) {
        a.life -= dt;
        a.o.visible = a.life > 0;
        a.o.scale.setScalar(a.r * (1.38 - 3.2 * a.life));
        a.o.material.opacity = clamp(a.life * 3, 0, 1);
      }
    stage.animate(t, game.respawn, cam.position);
    stage.floor.draw(renderer, cam, t, frame);
    renderer.render(scene, cam);
    if (ms - snap > 72 || frame === 1) {
      snap = ms;
      const [blue, pink] = game.ink.area;
      const target = game.actors
        .slice(2)
        .sort((a, b) => dist(p, a) - dist(p, b))[0];
      const off = angle(Math.atan2(target.x - p.x, p.z - target.z) - yaw);
      update({
        cyan: Math.round((blue / size / size) * 1000) / 10,
        rose: Math.round((pink / size / size) * 1000) / 10,
        sec: Math.ceil(game.time),
        charge: Math.floor(game.charge),
        hits: game.hits,
        air: p.y > 0.13,
        over: game.over,
        toast: t < until ? toast : "",
        danger: p.stun > 0.32,
        target: Math.abs(off) > 0.43 ? off : null,
      });
    }
    anim = requestAnimationFrame(loop);
  }
  anim = requestAnimationFrame(loop);
  return {
    start,
    select,
    jump() {
      input.jump = true;
    },
    mega() {
      input.mega = true;
    },
    hold(on: boolean) {
      if (on && !input.held) input.aim = game.aim(yaw, null);
      input.held = on;
    },
    move(x: number, y: number) {
      moveX = x;
      moveY = y;
    },
    look(dx: number, dy: number) {
      yaw += dx * 0.006;
      tilt = clamp(tilt + dy * 0.0035, -0.29, 0.53);
      turn = t;
    },
    face() {
      const p = game.actors[0],
        a = game.actors.slice(2).sort((a, b) => dist(p, a) - dist(p, b))[0];
      yaw = Math.atan2(a.x - p.x, p.z - a.z);
      tilt = 0;
      turn = t;
    },
    pause(b: boolean) {
      paused = b;
      reset();
      if (!b) audio.init();
    },
    mute: audio.mute,
    save(): Session {
      return { game, intro, yaw, tilt, paused };
    },
    destroy() {
      cancelAnimationFrame(anim);
      audio.close();
      window.removeEventListener("resize", resize);
      window.removeEventListener("blur", reset);
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("keyup", keyup);
      const materials = new Set<T.Material>();
      scene.traverse((o) => {
        if (
          o instanceof T.Mesh ||
          o instanceof T.Points ||
          o instanceof T.Sprite ||
          o instanceof T.LineSegments
        ) {
          o.geometry.dispose();
          materials.add(o.material);
        }
      });
      materials.forEach((m) => m.dispose());
      bar.dispose();
      map.dispose();
      sky.dispose();
      arch.dispose();
      stage.floor.mirror.dispose();
      stage.floor.mask.dispose();
      renderer.dispose();
    },
  };
}
export type Controls = NonNullable<Awaited<ReturnType<typeof boot>>>;
