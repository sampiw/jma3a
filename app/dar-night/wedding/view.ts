import { relics, ease } from "../relics";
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
  const reward = relics(scene, glow, false, atlas),
    eyes = new V(),
    aim = new V(),
    origin = new V();
  let blend = 1;
  const environment = hall(scene, atlas, glow);
  // Only the heroes cast a shadow at this wedding. The local one slips its leash.
  const shadeMaterial = new T.MeshBasicMaterial({
    color: 0x090311,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const shade = group(scene);
  function silhouette(outline: number[][], x = 0, z = 0) {
    const curve = new T.Shape(outline.map(([u, v]) => new T.Vector2(u, v)));
    const o = mesh(shade, new T.ShapeGeometry(curve), shadeMaterial, x, 0, z);
    o.rotation.x = -pi / 2;
    return o;
  }
  silhouette([
    [-0.21, 0.32],
    [-0.32, 0.38],
    [-0.22, 1.02],
    [-0.24, 1.46],
    [-0.15, 1.53],
    [-0.14, 1.76],
    [-0.08, 1.85],
    [0.05, 1.86],
    [0.15, 1.77],
    [0.14, 1.54],
    [0.26, 1.43],
    [0.19, 1.11],
    [0.31, 0.35],
    [0.09, 0.39],
    [0, 0.51],
  ]);
  const limbs = [-1, 1].map((sign) => {
    const leg = silhouette(
      [
        [-0.065, 0],
        [0.07, 0],
        [0.081, 0.71],
        [-0.047, 0.8],
        [-0.093, 0.36],
      ],
      sign * 0.122,
    );
    const arm = silhouette(
      [
        [-0.05, 0],
        [0.108, -0.042],
        [0.132, -0.35],
        [0.057, -0.62],
        [0.065, -0.728],
        [-0.036, -0.79],
        [-0.05, -0.67],
        [-0.013, -0.32],
      ],
      sign * 0.2,
      -1.44,
    );
    arm.scale.x = sign;
    return { sign, leg, arm };
  });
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
    tracks = Array.from({ length: 8 }, marker),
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
    wasPlaying = false,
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
      snap = phase !== prev || run !== s.run || playing !== wasPlaying;
    wasPlaying = playing;
    if (run !== s.run) {
      seen = 0;
      run = s.run;
      fx.clear();
      yaw = 0;
      players.forEach((p) => p.reset());
    }
    if (snap) {
      eyes.copy(camera.position);
      aim.copy(focus);
      blend = prev ? 0 : 1;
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
      o.visible =
        playing && phase !== "gift" && !(phase === "release" && s.age > 1.7);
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
        Math.sin(hero.face - o.rotation.y),
        hero.chain,
        Math.atan2(hero.dx, hero.dy) - hero.face,
        big,
        hero.ultimate > 0 ? 1 - hero.ultimate / 1.05 : 0,
        0,
        !hero.hp,
      );
      const ring = feet[i];
      ring.g.visible =
        o.visible &&
        (duel || hallway) &&
        (i !== slot || !hero.hp || hero.shield > 0.1);
      if (ring.g.visible)
        ring.show(
          hero.x,
          hero.y,
          hero.hp ? 0.49 : 2.65,
          hero.hp ? 0.72 : hero.revive,
          hero.hp ? 0x63fff2 : 0xffb431,
        );
    }
    const actorPosition = players[slot].root.position;
    const escape = hallway ? ease((s.age - 9.4) / 2.3) : reveal ? 1 : 0;
    shade.visible = playing && (hallway || reveal || s.trail.length > 0);
    shade.position.set(actorPosition.x, 0.027, actorPosition.z - escape * 1.27);
    shadeMaterial.opacity = reveal ? 0.76 * (1 - ease(s.age / 1.6)) : 0.68;
    for (const { sign, leg, arm } of limbs) {
      leg.position.z = sign * 0.115 * Math.sin(t * 6) * Math.sin(escape * pi);
      arm.rotation.z =
        sign * (0.19 + (sign > 0 ? 2.07 : 0.29) * ease((escape - 0.36) * 1.7));
    }
    for (const o of targets) o.g.visible = false;
    tracks.forEach((m, j) => {
      const step = s.trail[j];
      m.g.visible = !!step;
      if (step)
        m.show(
          step.x,
          step.y,
          1.52,
          clamp(1 - step.delay / 2, 0, 1),
          step.delay < 0.42
            ? 0xff3828
            : step.slot === slot
              ? 0xffb329
              : 0xf26fff,
        );
    });
    const finale = phase === "bride",
      presence = phase === "entrance";
    for (const [i, p] of crowd.entries()) {
      const npc = s.enemies.find((e) => e.id === i),
        side = i % 2 ? -1 : 1;
      const falling = phase === "release" && s.fall.id === i && s.age < 1.85;
      const active = !!npc,
        peace = hallway || phase === "win" || !playing;
      const o = p.root,
        bar = bars[i];
      o.visible =
        falling ||
        active ||
        peace ||
        reveal ||
        presence ||
        (phase === "guests" && i >= 4);
      bar.root.visible = active;
      if (!o.visible) continue;
      const x = falling ? s.fall.x : (npc?.x ?? side * (3.7 + i * 0.31)),
        y = falling ? s.fall.y : (npc?.y ?? Math.floor(i / 2) * 4 - 5);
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
      o.rotation.x = falling ? ease(s.age / 1.2) * 0.92 : 0;
      o.position.y = falling ? -0.93 * ease(s.age / 1.45) : 0;
      o.scale.setScalar(falling ? 1 - ease((s.age - 1.12) / 0.73) : 1);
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
    if (s.veil && boss)
      targets[6].show(
        boss.x,
        boss.y,
        3.15,
        0.75 + 0.16 * Math.sin(t * 4),
        0xffcc47,
      );
    const b = bride.root;
    const vanishing = phase === "win" && s.age < 1.68;
    b.visible =
      vanishing || hallway || reveal || presence || finale || !playing;
    queen(2, -1, t);
    if (!vanishing)
      place(b, boss?.x ?? 0, boss?.y ?? -9.74, boss?.face ?? 0, dt, snap);
    b.position.y =
      presence || reveal || s.veil ? Math.sin(t * 2) * 0.09 + 0.24 : 0;
    if (vanishing) b.position.y = -3 * ease((s.age - 0.2) / 1.45);
    bride.animate(
      t,
      dt,
      0,
      boss?.tell ? clamp(1 - boss.tell / 1.2, 0, 1) : 0,
      boss?.flash ?? 0,
      0,
      0,
      1,
      0,
      false,
      0,
      s.rage ? 2 : 1,
    );
    bride.rig.head.rotation.z += reveal ? 0.23 * Math.sin(s.age) : 0;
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
      if (playing) {
        // A single move from the carpet, through the veil, and back towards the party.
        const u = s.age,
          push = ease(u / 3.15),
          pull = ease((u - (presence ? 3.25 : 4.1)) / (presence ? 2.25 : 2.44));
        const arc = Math.sin(u * 0.84 - 0.5) * 0.81;
        camera.position.set(
          arc * (1 - pull) + pull * 2.6,
          1.52 + push * 1.04 + pull * 0.75,
          -9.74 + 5.85 - push * 4.22 + pull * 11.8,
        );
        focus.set(0, 1.72 + push * 0.83 - pull * 1.14, -9.74 + pull * 4.8);
        bride.rig.spine.rotation.y += Math.sin(u * 1.25) * 0.21;
        bride.rig.head.rotation.y -= arc * 0.31;
        bride.rig.head.rotation.x += 0.32 * (1 - ease((u - 1.15) / 1.46));
        for (const a of bride.rig.arms) {
          const raise =
            ease((u - 0.73 - (a.side > 0 ? 0 : 1.2)) / 1.8) * (1 - pull);
          a.upper.rotation.x = -0.25 - raise * (a.side > 0 ? 1.22 : 0.65);
          a.upper.rotation.z = a.side * (0.28 + 0.57 * raise);
          a.arm.rotation.x = -0.65 - 0.31 * raise;
          a.palm.rotation.x = 0.16 + 0.48 * raise;
        }
      } else {
        camera.position.set(
          1.1 * Math.sin(t * 0.26),
          tall ? 1.89 : 2.92,
          -9.74 + (tall ? 6.35 : 12.4),
        );
        focus.set(0, tall ? 1.27 : 1.88, -9.74);
      }
    } else {
      if (duel && follow && hero.hp) {
        // Keep the objective in sight while the bride is protected.
        const target =
          boss && s.veil
            ? Math.atan2(boss.x - hero.x, boss.y - hero.y)
            : hero.face;
        yaw = rotate(yaw, target - pi, dt, 5.6);
      }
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
    if (hallway && playing) {
      const gaze = ease((s.age - 8.7) / 1.6) * (1 - ease((s.age - 12.3) / 1.7));
      focus.y -= gaze * 1.04;
      camera.position.y += gaze * 0.65;
    }
    if (phase === "win" && s.age < 3) {
      focus.set(s.fall.x, 1.1, s.fall.y);
      camera.position.set(
        clamp(s.fall.x + 1.3, -8, 8),
        2.4 + s.age * 0.63,
        Math.min(s.fall.y + 3.2 + s.age * 0.67, 11.6),
      );
    }
    const gathering = phase === "release" || phase === "gift";
    reward(
      gathering ? (phase === "gift" ? 3.6 + s.age : s.age) : -1,
      origin.set(s.fall.x, 0, s.fall.y),
      focus,
      camera.position,
      tall,
    );
    if (blend < 1) {
      blend = Math.min(1, blend + dt / (duel ? 0.42 : gathering ? 0.74 : 1.14));
      camera.position.lerp(eyes, 1 - ease(blend));
      focus.lerp(aim, 1 - ease(blend));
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
