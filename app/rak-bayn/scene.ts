import * as T from "three";
import { Ink, angle, clamp } from "../midnight/match";
import { gradient, v, mesh } from "../midnight/art";
import { cast, pigments } from "./actors";
import { cafe } from "./cafe";
import {
  duration,
  ground,
  move,
  obstacle,
  spawn,
  type State,
  type Drop,
  type Pose,
} from "./play";

export type Input = {
  x: number;
  z: number;
  dx: number;
  dy: number;
  jump: boolean;
  tea: boolean;
  paint: boolean;
  steady: boolean;
  muted: boolean;
};
export function controls(): Input {
  return {
    x: 0,
    z: 0,
    dx: 0,
    dy: 0,
    jump: false,
    tea: false,
    paint: false,
    steady: false,
    muted: false,
  };
}
export async function request(data: object): Promise<State> {
  const res = await fetch("/api/rak-bayn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(7000),
  });
  const r = await res.json();
  if (!res.ok) throw new Error(r.error);
  return r;
}
export async function launch(
  canvas: HTMLCanvasElement,
  initial: State,
  input: Input,
  signal: AbortSignal,
  report: (s: State, offset: number) => void,
  notice: (msg: string) => void,
  loaded: () => void,
  again: { current: boolean },
) {
  const loader = new T.TextureLoader();
  const [sky, door, tiles] = await Promise.all(
    [
      "/midnight/horizon.webp",
      "/midnight/arch.webp",
      "/rak-bayn/facades.webp",
    ].map((x) => loader.loadAsync(x)),
  );
  if (signal.aborted) return;
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
    alpha: false,
  });
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(57, 1, 0.045, 360);
  const spark = gradient(),
    ink = new Ink();
  const floor = cafe(scene, spark, ink, sky, door, tiles),
    person = cast(scene, spark);
  const slot = initial.slot,
    hero = person(!!slot),
    friend = person(!slot);
  friend.root.visible = false;
  const me = spawn(slot),
    them = spawn(1 - slot);
  const locals = [
    [-1.8, 0, 10],
    [0.95, -2, 8],
    [-0.15, -9, 5],
    [-2.4, 0, 6],
    [4.1, 4, 0],
    [4.13, -1.5, 0],
    [5, 7.5, 0],
    [4.9, -4, 0],
    [-6, -7, 0],
    [4.2, -10, 0],
  ].map(([x, z, r], i) => ({
    actor: person(i % 2 === 0),
    p: { ...spawn(0), x, y: ground(x, z), z },
    r,
    z,
  }));
  let s = initial,
    offset = initial.now - Date.now(),
    prev = performance.now(),
    t = 0,
    frame = 0,
    ratio = Math.min(devicePixelRatio, 1.6),
    width = 0,
    height = 0,
    raf = 0;
  let yaw = me.a - 0.043,
    pitch = -0.089,
    dist = 3.58,
    vy = 0,
    vx = 0,
    vz = 0,
    lastPaint = -1,
    lastStep = 0,
    waiting: Drop | undefined,
    seen = "",
    lastOk = Date.now(),
    timer = 0;
  let audio: AudioContext | undefined;
  function wake() {
    if (!audio && window.AudioContext) audio = new AudioContext();
    if (audio?.state === "suspended") void audio.resume();
  }
  window.addEventListener("pointerdown", wake, { signal });
  window.addEventListener("keydown", wake, { signal });
  function sound(freq: number, end: number, time: number, vol = 0.045) {
    if (!audio || input.muted) return;
    const o = audio.createOscillator(),
      g = audio.createGain(),
      at = audio.currentTime;
    o.type = "sine";
    o.frequency.setValueAtTime(freq, at);
    o.frequency.exponentialRampToValueAtTime(end, at + time);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + time);
    o.connect(g);
    g.connect(audio.destination);
    o.start();
    o.stop(at + time);
  }
  const drops = new T.InstancedMesh(
    new T.IcosahedronGeometry(1),
    new T.MeshBasicMaterial(),
    160,
  );
  drops.frustumCulled = false;
  scene.add(drops);
  const dummy = new T.Object3D();
  const particles: {
    p: T.Vector3;
    v: T.Vector3;
    end: number;
    c: number;
    size: number;
  }[] = [];
  const blobs: {
    o: T.Mesh;
    a: T.Vector3;
    b: T.Vector3;
    time: number;
    duration: number;
    d: Drop;
    own: boolean;
  }[] = [];
  function launchDrop(p: Pose, d: Drop, own: boolean) {
    const a = v(
        p.x + 0.29 * Math.cos(p.a),
        p.y + 1.38,
        p.z + 0.29 * Math.sin(p.a),
      ),
      b = v(d.x, d.y, d.z);
    const o = mesh(
      new T.IcosahedronGeometry(1, 1),
      new T.MeshBasicMaterial({ color: pigments[d.c] }),
      scene,
      a.x,
      a.y,
      a.z,
      0.111,
    );
    blobs.push({
      o,
      a,
      b,
      time: t,
      duration: clamp(a.distanceTo(b) / 32, 0.06, 0.52),
      d,
      own,
    });
    sound(340, 87, 0.14);
  }
  // Reuse a small ring of decals for the storefronts and rooftop.
  const markCanvas = document.createElement("canvas");
  markCanvas.width = markCanvas.height = 256;
  const ctx = markCanvas.getContext("2d")!;
  ctx.fillStyle = "white";
  for (let i = 0; i < 48; i++) {
    const a = i * 2.4,
      r = i === 0 ? 0 : 56 + Math.sin(i * 29) * 38;
    ctx.beginPath();
    ctx.arc(
      128 + r * Math.cos(a),
      113 + r * Math.sin(a),
      i === 0 ? 66 : 13 + 10 * Math.sin(i * 1.73),
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  for (let i = 0; i < 5; i++) {
    ctx.lineCap = "round";
    ctx.lineWidth = 4 + i;
    ctx.beginPath();
    ctx.moveTo(76 + 26 * i, 130);
    ctx.lineTo(76 + 26 * i, 212 + Math.sin(i * 2.2) * 28);
    ctx.stroke();
  }
  const mark = new T.CanvasTexture(markCanvas);
  const decals = Array.from({ length: 18 }, () => {
    const o = new T.Mesh(
      new T.PlaneGeometry(1.28, 1.28),
      new T.MeshBasicMaterial({ map: mark, alphaTest: 0.55 }),
    );
    scene.add(o);
    o.visible = false;
    return o;
  });
  let next = 0;
  function impact(d: Drop, own: boolean) {
    const wall =
      d.x >= 7.99 ? 8 : d.x <= -9.99 ? -10 : d.x <= -5.99 && d.z >= -5 ? -6 : 0;
    if ((wall && !d.hit) || ground(d.x, d.z) === 4) {
      const m = decals[next++ % decals.length];
      m.visible = true;
      m.material.color.setHex(pigments[d.c]);
      if (wall && !d.hit) {
        m.position.set(wall - Math.sign(wall) * 0.019, d.y, d.z);
        m.rotation.set(0, (-Math.sign(wall) * Math.PI) / 2, 0);
      } else {
        m.position.set(d.x, 4.012, d.z);
        m.rotation.set(-Math.PI / 2, 0, 0);
      }
    } else ink.splat(d.x, d.z, 0.87, d.c);
    for (let i = 0; i < 43; i++)
      particles.push({
        p: v(d.x, d.y, d.z),
        v: v(
          (Math.random() - 0.5) * 8,
          Math.random() * 6,
          (Math.random() - 0.5) * 8,
        ),
        end: t + 0.35 + Math.random() * 0.34,
        c: d.c,
        size: 0.024 + Math.random() * 0.079,
      });
    if (d.hit) (own ? friend : hero).tag(t, d.c);
    sound(130, 32, 0.18, 0.11);
  }
  const dir = v(),
    pt = v(),
    origin = v(),
    target = v(),
    delta = v();
  function splash() {
    if (waiting || t - lastPaint < 0.66) return;
    lastPaint = t;
    me.tea = false;
    me.a = yaw;
    const c = Math.random() < 0.5 ? 0 : 1;
    hero.paint(t, c);
    cam.getWorldDirection(dir);
    // Trace the view first, then check the path from the hand so cover works at corners.
    let hit = false;
    for (let l = Math.max(0.2, dist - 0.25); l < 23; l += 0.072) {
      pt.copy(cam.position).addScaledVector(dir, l);
      if (obstacle(pt.x, pt.y, pt.z) || pt.y <= ground(pt.x, pt.z) || pt.y > 12)
        break;
      if (
        friend.root.visible &&
        Math.hypot(pt.x - them.x, pt.z - them.z) < 0.53 &&
        pt.y > them.y &&
        pt.y < them.y + 1.94
      ) {
        hit = true;
        break;
      }
      const local = locals.find(
        ({ p }) =>
          Math.hypot(pt.x - p.x, pt.z - p.z) < 0.36 &&
          pt.y > p.y &&
          pt.y < p.y + 1.8,
      );
      if (local) {
        local.actor.tag(t, c);
        break;
      }
    }
    target.copy(pt);
    origin.set(me.x, me.y + 1.32, me.z);
    const length = origin.distanceTo(target);
    for (let i = 0; i < length - 0.1; i += 0.08) {
      pt.lerpVectors(origin, target, i / length);
      if (obstacle(pt.x, pt.y, pt.z) || pt.y < ground(pt.x, pt.z)) {
        target.copy(pt);
        hit = false;
        break;
      }
    }
    const d: Drop = {
      id: Math.random().toString(36).slice(2),
      c,
      x: target.x,
      y: target.y,
      z: target.z,
      hit,
    };
    launchDrop(me, d, true);
    if (!s.away) waiting = d;
  }
  async function sync() {
    if (signal.aborted) return;
    const sent = Date.now(),
      drop = waiting;
    try {
      const r = await request({
        code: s.code,
        pose: me,
        round: s.round,
        drop,
        again: again.current,
      });
      if (signal.aborted) return;
      lastOk = Date.now();
      if (waiting === drop) waiting = undefined;
      offset = r.now - (sent + lastOk) / 2;
      if (r.round !== s.round) {
        again.current = false;
        waiting = undefined;
      } else if (r.score[slot] > s.score[slot]) {
        notice(
          r.score[slot] - s.score[slot] === 3 ? "REVENGE  +3" : "SPLASH  +1",
        );
        sound(530, 1050, 0.29, 0.09);
      } else if (r.score[1 - slot] > s.score[1 - slot]) {
        notice("You got painted!");
        hero.tag(t, r.other?.drop?.c ?? 0);
        sound(300, 63, 0.43, 0.1);
      }
      if (r.other && !r.away) {
        if (!friend.root.visible) Object.assign(them, r.other);
        const d = r.other.drop;
        if (d && d.id !== seen && r.now - d.at < 1200) {
          seen = d.id;
          friend.paint(t, d.c);
          launchDrop(them, d, false);
        }
      }
      friend.root.visible = !!r.other && !r.away;
      s = r;
      report(s, offset);
    } catch (e) {
      if (!signal.aborted && Date.now() - lastOk > 2400)
        notice(e instanceof Error ? e.message : "Reconnecting…");
    }
    const finished = s.start > 0 && s.now > s.start + duration;
    if (!signal.aborted)
      timer = window.setTimeout(
        sync,
        document.hidden
          ? 2200
          : Date.now() - lastOk > 2400
            ? 1100
            : s.away || finished
              ? 540
              : Math.max(16, 120 - (Date.now() - sent)),
      );
  }
  function simulate(dt: number) {
    yaw = angle(yaw + input.dx);
    pitch = clamp(pitch - input.dy, -0.77, 0.39);
    input.dx = input.dy = 0;
    const f = Math.min(1, Math.hypot(input.x, input.z));
    if (input.tea) me.tea = !me.tea;
    if (f > 0.12 || input.jump) me.tea = false;
    input.tea = false;
    const speed = f < 0.1 ? 0 : f < 0.75 ? f * 2.25 : 1.69 + (f - 0.75) * 13;
    const a = yaw + Math.atan2(input.x, input.z);
    const braking = speed < me.s;
    vx = T.MathUtils.damp(vx, Math.sin(a) * speed, braking ? 14 : 9, dt);
    vz = T.MathUtils.damp(vz, -Math.cos(a) * speed, braking ? 14 : 9, dt);
    if (speed > 0 && t - lastPaint > 0.18)
      me.a = angle(me.a + angle(a - me.a) * (1 - Math.exp(-15 * dt)));
    if (input.jump && !me.jump) {
      vy = 4.76;
      sound(128, 262, 0.17);
    }
    input.jump = false;
    const x = me.x,
      z = me.z;
    const steps = Math.ceil(dt / 0.013);
    for (let i = 0; i < steps; i++) {
      const h = dt / steps;
      move(me, vx * h, vz * h);
      vy -= 13 * h;
      me.y += vy * h;
      const base = ground(me.x, me.z);
      if (me.y <= base || (vy < 0 && !me.jump && me.y - base < 0.11)) {
        me.y = base;
        vy = 0;
      }
      me.jump = me.y > base + 0.018;
    }
    me.s = Math.min(5, Math.hypot(me.x - x, me.z - z) / dt);
    if (!me.jump && me.s > 0.45 && t - lastStep > Math.max(0.26, 0.81 / me.s)) {
      lastStep = t;
      sound(104 + Math.random() * 14, 33, 0.093, 0.043);
    }
    hero.update(me, t, dt);
    if (s.other && friend.root.visible) {
      const other = s.other;
      for (const k of ["x", "y", "z", "s"] as const)
        them[k] = T.MathUtils.damp(them[k], other[k], 13, dt);
      them.a += angle(other.a - them.a) * (1 - Math.exp(-dt * 12));
      them.tea = other.tea;
      them.jump = other.jump;
    }
    friend.update(them, t, dt);
    locals.forEach(({ actor, p, r, z }, i) => {
      const cycle = ((Date.now() + offset) / 1000 + i * 8) * 0.16;
      p.z = z + r * Math.sin(cycle);
      p.s = r * Math.abs(0.16 * Math.cos(cycle));
      p.tea = !r;
      p.a = r
        ? Math.cos(cycle) > 0
          ? Math.PI
          : 0
        : i % 2
          ? Math.PI * 0.5
          : -Math.PI * 0.5;
      actor.update(p, t, dt);
    });
    const landscape = cam.aspect > 1.2,
      reach = landscape ? 3.58 : 3.84;
    const focus =
      me.y +
      (landscape ? 1.83 : 2.11) +
      (input.steady ? 0 : Math.sin(t * 14) * me.s * 0.003);
    origin.set(me.x, focus, me.z);
    delta.set(
      -Math.sin(yaw) * Math.cos(pitch),
      -Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    );
    let allowed = reach;
    for (let n = 0.32; n < reach; n += 0.11) {
      pt.copy(origin).addScaledVector(delta, n);
      if (
        obstacle(pt.x, pt.y, pt.z, 0.14) ||
        pt.y < ground(pt.x, pt.z) + 0.2 ||
        (pt.x > 1.7 && Math.abs(pt.z) < 14 && pt.y > 3.55 && me.y < 1)
      ) {
        allowed = n - 0.12;
        break;
      }
    }
    dist = Math.min(allowed, T.MathUtils.damp(dist, allowed, 8, dt));
    cam.position.copy(origin).addScaledVector(delta, dist);
    const shoulder = (landscape ? 0.54 : 0.31) * Math.min(1, dist);
    pt.copy(cam.position).addScaledVector(
      dir.set(Math.cos(yaw), 0, Math.sin(yaw)),
      shoulder,
    );
    if (!obstacle(pt.x, pt.y, pt.z, 0.08)) cam.position.copy(pt);
    cam.rotation.set(pitch, -yaw, 0, "YXZ");
    cam.updateMatrixWorld();
    if (input.paint) splash();
    input.paint = false;
  }
  let sample = 0,
    count = 0;
  function render(now: number) {
    if (signal.aborted) return;
    const dt = clamp((now - prev) * 0.001, 0.001, 0.08);
    prev = now;
    t += dt;
    frame++;
    if (width !== canvas.clientWidth || height !== canvas.clientHeight) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      cam.aspect = width / height;
      cam.fov = cam.aspect > 1.2 ? 60 : 68;
      cam.updateProjectionMatrix();
    }
    simulate(dt);
    for (let i = blobs.length - 1; i >= 0; i--) {
      const b = blobs[i],
        f = (t - b.time) / b.duration;
      b.o.position.lerpVectors(b.a, b.b, f);
      b.o.position.y += Math.sin(f * Math.PI) * 0.21;
      if (f >= 1) {
        impact(b.d, b.own);
        scene.remove(b.o);
        b.o.geometry.dispose();
        (b.o.material as T.Material).dispose();
        blobs.splice(i, 1);
      }
    }
    let n = 0;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.v.y -= 13 * dt;
      p.p.addScaledVector(p.v, dt);
      if (p.end < t || p.p.y < 0 || n >= 160) {
        particles.splice(i, 1);
        continue;
      }
      dummy.position.copy(p.p);
      dummy.scale.setScalar(p.size * Math.min(1, (p.end - t) * 4));
      dummy.updateMatrix();
      drops.setMatrixAt(n, dummy.matrix);
      drops.setColorAt(n++, new T.Color(pigments[p.c]));
    }
    drops.count = n;
    drops.instanceMatrix.needsUpdate = true;
    if (drops.instanceColor) drops.instanceColor.needsUpdate = true;
    floor.draw(renderer, cam, t, frame);
    renderer.render(scene, cam);
    if (frame === 2) {
      loaded();
      void sync();
    }
    if (frame > 10 && now - sample > 2000) {
      if (count && (count * 1000) / (now - sample) < 29 && ratio > 0.82) {
        ratio = Math.max(0.8, ratio * 0.8);
        width = 0;
      }
      sample = now;
      count = 0;
    }
    if (sample) count++;
    raf = requestAnimationFrame(render);
  }
  signal.addEventListener(
    "abort",
    () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      void audio?.close();
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Sprite) {
          o.geometry.dispose();
          o.material.map?.dispose();
          o.material.dispose();
        }
      });
      drops.dispose();
      floor.mask.dispose();
      floor.mirror.dispose();
      sky.dispose();
      tiles.dispose();
      door.dispose();
      renderer.dispose();
    },
    { once: true },
  );
  raf = requestAnimationFrame(render);
}
