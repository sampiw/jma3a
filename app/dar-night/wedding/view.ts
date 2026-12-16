import * as T from "three";
import { V, mesh, pi, group, haloMap, cleanup, clamp } from "../art";
import { actor } from "../actors";
import { effects } from "../play";
import { sorcery } from "../sorcery";
import { newRun } from "../ritual";
import { dancer, dressUp } from "./cast";
import { hall } from "./hall";
import { combat, palette } from "./game";
import type { World } from "./state";

const damp = T.MathUtils.damp;
const rotate = (a: number, b: number, dt: number, k = 13) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * (1 - Math.exp(-k * dt));
export async function stage(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const loader = new T.TextureLoader();
  const [cloth, atlas, mask] = await Promise.all(
    ["wardrobe", "wedding/brocade", "wedding/porcelain"].map((k) =>
      loader.loadAsync("/dar-night/" + k + ".webp"),
    ),
  );
  if (signal.aborted) {
    cloth.dispose();
    atlas.dispose();
    mask.dispose();
    return;
  }
  for (const t of [cloth, atlas, mask]) t.colorSpace = T.SRGBColorSpace;
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new T.Scene(),
    glow = haloMap(),
    camera = new T.PerspectiveCamera(55, 1, 0.065, 58);
  const environment = hall(scene, atlas, glow);
  const players = [actor(scene, cloth, glow), actor(scene, cloth, glow)];
  const bride = actor(scene, cloth, glow, true);
  bride.costume(1);
  const queen = dressUp(bride, atlas, glow, mask, true);
  const clothing = players.map((p) => dressUp(p, atlas, glow, mask));
  const crowd = Array.from({ length: 6 }, (_, i) =>
    dancer(scene, atlas, cloth, glow, i),
  );
  const fx = effects(scene, glow);
  const magic = sorcery(scene, players[0].root, bride.root, glow, fx.anim);
  const ritual = newRun();
  function marker() {
    const g = group(scene),
      rim = new T.MeshBasicMaterial({
        color: 0xff3422,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      }),
      m = rim.clone();
    m.opacity = 0.22;
    mesh(g, new T.RingGeometry(0.967, 1, 56), rim).rotation.x = -pi / 2;
    mesh(g, new T.CircleGeometry(1, 52), m).rotation.x = -pi / 2;
    const pulse = mesh(g, new T.RingGeometry(0.957, 1, 48), rim);
    pulse.rotation.x = -pi / 2;
    return {
      g,
      pulse,
      show(x: number, z: number, r: number, t: number, color: number) {
        g.visible = true;
        g.position.set(x, 0.046, z);
        g.scale.setScalar(r);
        pulse.scale.setScalar(t);
        rim.color.setHex(color);
        m.color.copy(rim.color);
      },
    };
  }
  const targets = Array.from({ length: 7 }, marker),
    feet = [marker(), marker()];
  const bars = Array.from({ length: 6 }, () => {
    const root = group(scene);
    mesh(
      root,
      new T.PlaneGeometry(0.95, 0.083),
      new T.MeshBasicMaterial({ color: 0x170819 }),
    );
    const hp = mesh(
      root,
      new T.PlaneGeometry(0.9, 0.045),
      new T.MeshBasicMaterial({ color: 0xff5b69 }),
      0,
      0,
      0.01,
    );
    return { root, hp };
  });
  let yaw = 0,
    pitch = 0.19,
    follow = true,
    prev = "",
    seen = 0,
    night = 0,
    kick = 0,
    burst = 0,
    quality = 1,
    width = 0,
    height = 0,
    slow = 0,
    run = -1;
  const focus = new V(),
    here = new V(),
    to = new V();
  const place = (
    root: T.Group,
    x: number,
    y: number,
    face: number,
    dt: number,
    snap: boolean,
  ) => {
    here.set(x, 0, y);
    if (snap || root.position.distanceToSquared(here) > 13) {
      root.position.copy(here);
      root.rotation.y = face;
    } else {
      root.position.lerp(here, 1 - Math.exp(-19 * dt));
      root.rotation.y = rotate(root.rotation.y, face, dt);
    }
  };
  function draw(s: World, slot: number, dt: number, playing: boolean) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    if (playing && dt > 0.049) slow++;
    else slow = Math.max(0, slow - 1);
    if (slow > 27 && quality > 0.67) {
      quality *= 0.84;
      slow = 0;
      width = 0;
    }
    if (w !== width || h !== height) {
      width = w;
      height = h;
      camera.aspect = w / h;
      renderer.setPixelRatio(
        Math.min(1.65, devicePixelRatio, Math.sqrt(1230000 / (w * h))) *
          quality,
      );
      renderer.setSize(w, h, false);
    }
    const tall = w < h,
      phase = s.phase,
      duel = combat(phase),
      reveal = phase === "change",
      hallway = phase === "hall",
      snap = phase !== prev || run !== s.run;
    if (run !== s.run) {
      seen = 0;
      run = s.run;
      fx.clear();
      yaw = 0;
      players.forEach((p) => p.reset());
    }
    if (snap) {
      prev = phase;
      follow = true;
      if (phase === "entrance" || phase === "guests" || hallway) yaw = 0;
    }
    const t = playing ? s.time : performance.now() * 0.001;
    night = damp(
      night,
      !playing || hallway || phase === "win"
        ? 0.04
        : reveal || s.rage
          ? 1
          : 0.71,
      4,
      dt,
    );
    for (const [i, p] of players.entries()) {
      const hero = s.heroes[i],
        o = p.root;
      o.visible = playing;
      if (!playing) continue;
      clothing[i](hero.role, hero.artifact, t);
      place(o, hero.x, hero.y, hero.face, dt, snap);
      const big = hero.chain === 5,
        cast =
          hero.cast > 0 ? clamp(1 - hero.cast / (big ? 0.54 : 0.37), 0, 1) : 0;
      p.animate(
        t,
        dt,
        hero.dash / 0.4,
        cast,
        hero.damage * 2,
        hero.charge,
        0,
        hero.chain,
        Math.atan2(hero.dx, hero.dy) - hero.face,
        big,
        hero.ultimate > 0 ? 1 - hero.ultimate / 1.05 : 0,
      );
      p.rig.spine.rotation.x += hero.hp ? 0 : 1.16;
      o.scale.y = damp(o.scale.y, hero.hp ? 1 : 0.57, 10, dt);
      const ring = feet[i];
      ring.g.visible = i !== slot || !hero.hp || hero.shield > 0.1;
      if (ring.g.visible)
        ring.show(
          hero.x,
          hero.y,
          hero.hp ? 0.49 : 2.65,
          hero.hp ? 0.72 : hero.revive,
          hero.hp ? 0x63fff2 : 0xffb431,
        );
    }
    for (const o of targets) o.g.visible = false;
    const finale = phase === "bride",
      presence = phase === "entrance";
    for (const [i, p] of crowd.entries()) {
      const npc = s.enemies.find((e) => e.id === i),
        side = i % 2 ? -1 : 1;
      const active = !!npc,
        peace = hallway || phase === "win" || !playing;
      const o = p.root,
        bar = bars[i];
      o.visible =
        active || peace || reveal || presence || (phase === "guests" && i >= 4);
      bar.root.visible = active;
      if (!o.visible) continue;
      const x = npc?.x ?? side * (3.7 + i * 0.31),
        y = npc?.y ?? Math.floor(i / 2) * 4 - 5;
      const fear = reveal
        ? clamp((s.age - 0.25 - i * 0.13) * 2, 0, 1)
        : peace
          ? 0
          : 1;
      const look = Math.atan2(s.heroes[slot].x - x, s.heroes[slot].y - y);
      place(o, x, y, npc?.face ?? (fear > 0.45 ? look : -side * 1.3), dt, snap);
      p.pose(
        t,
        fear,
        active && !npc.tell,
        npc?.tell ? 1 - npc.tell / 1.2 : 0,
        npc?.flash ?? 0,
      );
      if (npc) {
        bar.root.position.set(x, 2.09, y);
        bar.hp.scale.x = npc.hp / npc.life;
        bar.hp.material instanceof T.MeshBasicMaterial &&
          bar.hp.material.color.setHex(npc.mark ? 0x77ffea : 0xff476c);
      }
    }
    for (const e of s.enemies)
      if (e.tell > 0)
        targets[e.id].show(
          e.tx,
          e.ty,
          e.radius,
          1 - clamp(e.tell / (e.move === 2 ? 2.3 : 1.16), 0, 1),
          e.move === 2 ? 0x37eacb : 0xff3922,
        );
    const boss = s.enemies.find((e) => e.id === 6);
    const b = bride.root;
    b.visible = hallway || reveal || presence || finale || !playing;
    queen(2, -1, t);
    place(b, boss?.x ?? 0, boss?.y ?? -9.74, boss?.face ?? 0, dt, snap);
    b.position.y = presence || reveal ? Math.sin(t * 2) * 0.09 + 0.24 : 0;
    bride.animate(
      t,
      dt,
      0,
      boss?.tell ? clamp(1 - boss.tell / 1.2, 0, 1) : reveal ? 0.52 : 0,
      boss?.flash ?? 0,
      0,
      0,
      1,
      0,
      false,
      0,
      s.rage ? 2 : 1,
    );
    bride.rig.head.rotation.z += reveal ? 0.45 * Math.sin(s.age) : 0;
    if (reveal || presence)
      bride.rig.head.rotation.x = -0.12 + 0.09 * Math.sin(t * 3);
    for (const f of s.fx) {
      if (f.id <= seen) continue;
      seen = f.id;
      const a = new V(f.x, 0, f.y),
        d = new V(f.tx, 0, f.ty),
        color = palette[s.heroes[f.who]?.role ?? 2];
      const ground = d.clone();
      a.y = 1.26;
      d.y = 1.21;
      if (
        f.kind === "hit" ||
        f.kind === "echoHit" ||
        f.kind === "echo" ||
        f.kind === "link"
      ) {
        fx.beam(a, d, f.kind !== "hit", 0.085);
        magic.arc(
          d,
          color,
          f.kind === "hit" ? 0.79 : 1.5,
          f.id % 2 ? 0.56 : -0.51,
        );
        fx.impact(d, d.clone().sub(a).normalize(), f.kind === "echoHit", false);
        if (f.kind === "link") {
          magic.bolt(ground);
          magic.bloom(ground, color);
        }
      } else if (f.kind === "blast" || f.kind === "tide")
        fx.burst(ground, f.kind === "tide" ? 3.25 : 2, true);
      else if (f.kind === "dash") fx.burst(ground, 1.3);
      else if (f.kind === "bolt") magic.bolt(ground);
      else if (f.kind === "nova") {
        magic.bloom(a.setY(0), color);
        magic.bolt(ground);
        fx.burst(ground, 4.2);
      } else
        magic.bloom(ground, f.kind === "shatter" ? "#ff6373" : "#6dffd2", 0.7);
      kick = f.kind === "hit" ? 0.22 : 0.61;
    }
    const me = players[slot].root.position,
      hero = s.heroes[slot];
    ritual.wave = 2;
    ritual.bound = boss?.mark ?? 0;
    ritual.ascend = s.heroes[0].ultimate;
    ritual.mana = s.heroes[0].power;
    ritual.school = s.heroes[0].role === 0 ? "ghost" : "volt";
    magic.update(ritual, duel, t, dt, burst);
    fx.update(dt);
    environment(t, night, me, players[1 - slot].root.position);
    burst = damp(burst, hero.ultimate > 0 ? 1 : 0, 6, dt);
    kick *= Math.exp(-dt * 10);
    if (!playing || presence || reveal) {
      const close = playing && (presence || s.age < 4.1),
        phaseT = clamp(s.age / 4, 0, 1);
      const d = close
        ? 3.68 - phaseT * 2.17
        : playing
          ? 11
          : tall
            ? 6.35
            : 12.4;
      camera.position.set(
        close ? Math.cos(t * 0.7) * 0.81 : 1.1 * Math.sin(t * 0.26),
        close ? 2.54 : tall ? 1.89 : 2.92,
        -9.74 + d,
      );
      focus.set(0, close ? 2.56 : tall ? 1.27 : 1.88, -9.74);
    } else {
      if (duel && follow && hero.hp) yaw = rotate(yaw, hero.face - pi, dt, 5.6);
      const range = (duel ? 5.28 : 3.57) + burst * 1.64,
        tilt = duel ? Math.max(0.32, pitch) : pitch;
      const shoulder = tall ? 0.26 : 0.58;
      focus.copy(me);
      focus.x += shoulder * Math.cos(yaw);
      focus.z -= shoulder * Math.sin(yaw);
      focus.y = 1.32;
      const sx = Math.sin(yaw),
        sz = Math.cos(yaw);
      let len = range;
      for (const [pos, dir, max] of [
        [focus.x, sx, 8.48],
        [focus.z, sz, 11.96],
      ])
        if (Math.abs(dir) > 0.001)
          len = Math.min(
            len,
            Math.max(1.14, (max - Math.sign(dir) * pos) / Math.abs(dir)),
          );
      camera.position
        .copy(focus)
        .add(
          to.set(
            sx * len,
            Math.tan(tilt) * len + 0.36 + (range - len) * 0.29,
            sz * len,
          ),
        );
      focus.add(to.set(-sx * 2, -Math.tan(tilt) * 2, -sz * 2));
    }
    camera.position.y += kick * 0.086 * Math.sin(t * 108);
    camera.lookAt(focus);
    camera.fov = damp(
      camera.fov,
      (tall ? 68 : 54) + burst * 8 + (duel ? 5 : 0) - hero.charge * 3,
      9,
      dt,
    );
    camera.updateProjectionMatrix();
    for (const bar of bars)
      if (bar.root.visible) bar.root.quaternion.copy(camera.quaternion);
    renderer.render(scene, camera);
  }
  signal.addEventListener(
    "abort",
    () => {
      fx.clear();
      cleanup(scene);
      glow.dispose();
      atlas.dispose();
      cloth.dispose();
      renderer.dispose();
    },
    { once: true },
  );
  return {
    draw,
    turn: (x: number, y: number) => {
      if (Math.abs(x) + Math.abs(y) > 0) {
        follow = false;
        yaw -= x * 0.007;
        pitch = clamp(pitch + y * 0.004, -0.1, 0.66);
      }
    },
    lock: () => {
      follow = true;
    },
    axes: (x: number, y: number) => ({
      x: x * Math.cos(yaw) + y * Math.sin(yaw),
      y: y * Math.cos(yaw) - x * Math.sin(yaw),
    }),
  };
}
