import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  Runner,
  clamp,
  mirrorX,
  mirrorZ,
  solid,
  type Control,
} from "./movement";
import { rig } from "./rig";
import { street } from "./street";
import { reflections } from "./water";
import { gradient } from "../../midnight/art";
export type Settings = {
  high: boolean;
  muted: boolean;
  steady: boolean;
  sensitivity: number;
};
export type Hud = { cue: string; running: boolean; location: string };
export async function start(
  canvas: HTMLCanvasElement,
  keys: Control,
  opt: Settings,
  signal: AbortSignal,
  update: (h: Hud) => void,
  fail: (e: string) => void,
) {
  const loader = new T.TextureLoader();
  const [model, atlas, facades, sky] = await Promise.all([
    new GLTFLoader().loadAsync("/splat-casa/idris.glb"),
    loader.loadAsync("/splat-casa/city.webp"),
    loader.loadAsync("/rak-bayn/facades.webp"),
    loader.loadAsync("/midnight/horizon.webp"),
  ]);
  if (signal.aborted) return;
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(58, 1, 0.035, 350);
  const animate = street(scene, atlas, facades, sky);
  const hero = model.scene,
    pose = rig(hero),
    r = new Runner();
  scene.add(hero);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.92, 1.34),
    new T.MeshBasicMaterial({
      color: 0x13071a,
      map: gradient(),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  const water = reflections(scene, atlas);
  let raf = 0,
    frame = 0,
    prev = performance.now(),
    lastStep = 0,
    lastTram = -1,
    status = "",
    dist = 3,
    width = 0,
    height = 0,
    lastQuality = opt.high,
    resolution = 1,
    interval = 0,
    n = 0;
  const from = new T.Vector3(),
    dir = new T.Vector3(),
    p = new T.Vector3();
  let audio: AudioContext | undefined;
  function wake() {
    if (!audio && window.AudioContext && !opt.muted) audio = new AudioContext();
    if (audio?.state === "suspended") void audio.resume();
  }
  window.addEventListener("pointerdown", wake, { signal });
  window.addEventListener("keydown", wake, { signal });
  function tone(
    hz: number,
    end: number,
    duration: number,
    volume: number,
    delay = 0,
  ) {
    if (opt.muted || !audio) return;
    const a = audio.currentTime + delay,
      o = audio.createOscillator(),
      g = audio.createGain();
    o.frequency.setValueAtTime(hz, a);
    o.frequency.exponentialRampToValueAtTime(end, a + duration);
    g.gain.setValueAtTime(volume, a);
    g.gain.exponentialRampToValueAtTime(0.0001, a + duration);
    o.connect(g);
    g.connect(audio.destination);
    o.start(a);
    o.stop(a + duration);
  }
  function view(dt: number) {
    const wide = cam.aspect > 1.1,
      near = r.look;
    const pitch = r.pitch,
      yaw = r.yaw;
    const lift = near
      ? 1.64
      : (wide ? 1.58 : 1.75) +
        Math.sin(r.phase * 4 * Math.PI) * (opt.steady ? 0 : r.speed * 0.0026);
    from.set(r.x, r.y + lift, r.z);
    dir.set(
      -Math.sin(yaw) * Math.cos(pitch),
      -Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    );
    const reach = near ? 1.25 : wide ? 3.03 : 3.52;
    let allowed = reach;
    for (let l = 0.32; l < reach; l += 0.1) {
      p.copy(from).addScaledVector(dir, l);
      if (
        solid(p.x, p.y, p.z, 0.11) ||
        (p.x > 4.03 && p.y > 3.05 && r.y < 1.05 && Math.abs(p.z) < 12.5)
      ) {
        allowed = l - 0.11;
        break;
      }
    }
    dist = Math.min(allowed, T.MathUtils.damp(dist, allowed, 9, dt));
    cam.position.copy(from).addScaledVector(dir, dist);
    const off =
      (near ? (wide ? 0.57 : 0.38) : wide ? 0.56 : 0.31) * Math.min(1, dist);
    p.copy(cam.position).addScaledVector(
      dir.set(Math.cos(yaw), 0, Math.sin(yaw)),
      off,
    );
    if (!solid(p.x, p.y, p.z, 0.075)) cam.position.copy(p);
    cam.rotation.set(pitch, -yaw, 0, "YXZ");
    if (near) {
      const focus = new T.Vector3(2 * mirrorX - r.x, 1.52, r.z);
      cam.lookAt(focus);
      cam.rotateY(-1.65 * (yaw + Math.PI / 2));
      cam.rotateX(pitch + 0.056);
    }
    const fov = near ? (wide ? 28 : 42) : wide ? 57 : 67;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
  }
  function render(now: number) {
    if (signal.aborted) return;
    const dt = clamp((now - prev) / 1000, 0.001, 0.067);
    prev = now;
    frame++;
    if (lastQuality !== opt.high) {
      lastQuality = opt.high;
      resolution = 1;
      width = 0;
    }
    if (width !== canvas.clientWidth || height !== canvas.clientHeight) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const ratio = Math.min(
        devicePixelRatio,
        opt.high ? 1.85 : 1,
        Math.sqrt((opt.high ? 2100000 : 730000) / (width * height)),
      );
      renderer.setPixelRatio(ratio * resolution);
      renderer.setSize(width, height, false);
      cam.aspect = width / height;
      cam.updateProjectionMatrix();
    }
    if (keys.mirror && !r.close) {
      Object.assign(r, new Runner(), {
        x: mirrorX + 0.965,
        z: mirrorZ,
        face: -Math.PI / 2,
      });
      keys.side = keys.forward = 0;
    }
    const lastAction = r.action;
    r.step(keys, dt);
    pose(r, dt);
    view(dt);
    shadow.position.set(r.x, r.action === "vault" ? 0 : r.y + 0.032, r.z);
    animate(r.elapsed);
    if (!r.action && r.speed > 0.55 && Math.floor(r.phase * 2) !== lastStep) {
      tone(138, 45, 0.104, 0.038);
      tone(340, 110, 0.046, 0.013, 0.018);
    }
    lastStep = Math.floor(r.phase * 2);
    if (lastAction !== r.action)
      tone(r.action ? 210 : 100, r.action ? 82 : 31, 0.23, 0.049);
    const bell = Math.floor((r.elapsed + 12.4) / 13.333);
    if (lastTram !== bell && bell > 0) {
      for (const delay of [0, 0.26]) {
        tone(783, 780, 0.84, 0.026, delay);
        tone(1180, 1168, 0.61, 0.012, delay);
      }
    }
    lastTram = bell;
    const cue = r.cue,
      running = r.speed > 2.42,
      location = r.look
        ? "Barber mirror"
        : r.y > 1
          ? "Roof terrace"
          : r.z < -6
            ? "Tram plaza"
            : "Casa • Derb 01";
    const next = cue + running + location;
    water.render(renderer, cam, hero.position, frame, opt.high, r.close);
    if (status !== next) {
      status = next;
      update({ cue, running, location });
    }
    if (frame === 9) interval = now;
    if (frame > 9 && ++n >= 18 && now - interval > 2300) {
      const rate = (n * 1000) / (now - interval);
      if (rate < (opt.high ? 39 : 27) && resolution > 0.73) {
        resolution = Math.max(0.72, resolution * 0.87);
        width = 0;
      }
      interval = now;
      n = 0;
    }
    raf = requestAnimationFrame(tick);
  }
  function tick(now: number) {
    try {
      render(now);
    } catch (e) {
      console.error(e);
      fail("Could not render the street on this device.");
    }
  }
  canvas.addEventListener(
    "webglcontextlost",
    () => {
      cancelAnimationFrame(raf);
      fail("Graphics paused. Reload to rejoin the street.");
    },
    { signal },
  );
  signal.addEventListener(
    "abort",
    () => {
      cancelAnimationFrame(raf);
      void audio?.close();
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Sprite) {
          o.geometry.dispose();
          o.material.map?.dispose();
          o.material.dispose();
          if (o instanceof T.SkinnedMesh) o.skeleton.dispose();
        }
      });
      water.dispose();
      atlas.dispose();
      sky.dispose();
      facades.dispose();
      renderer.dispose();
    },
    { once: true },
  );
  raf = requestAnimationFrame(tick);
}
