import { idle, type Input } from "../../dar-lghoula/types";
import { durations, type Speech } from "./words";
import type { Foe, Hero, Phase, Place, World } from "./state";
const min = Math.min,
  max = Math.max;
const clamp = (v: number, a: number, b: number) => min(b, max(a, v));
const near = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y);
const look = (a: Place, b: Place) => Math.atan2(b.x - a.x, b.y - a.y);
const bounds = (p: Place) => {
  p.x = clamp(p.x, -7.6, 7.6);
  p.y = clamp(p.y, -8.5, 9.25);
};
function dancer(id: number, life: number): Foe {
  const side = id % 2 ? -1 : 1;
  return {
    id,
    x: id === 6 ? 0 : side * (3.7 + id * 0.31),
    y: id === 6 ? -9.6 : Math.floor(id / 2) * 4 - 5,
    face: id === 6 ? 0 : -side * 1.3,
    hp: life,
    life,
    mark: 0,
    markedBy: -1,
    stun: 0,
    flash: 0,
    wait: 0.8 + id * 0.26,
    tell: 0,
    radius: 2,
    tx: 0,
    ty: 0,
    num: 0,
    move: 0,
  };
}
function person(i: number, role: number): Hero {
  return {
    x: i ? 1.1 : -1.1,
    y: 8,
    face: Math.PI,
    hp: 100,
    role,
    artifact: -1,
    damage: 0,
    cast: 0,
    chain: 0,
    charge: 0,
    dash: 0,
    dx: 0,
    dy: 0,
    cd: 0,
    skill: 0,
    power: 25,
    revive: 0,
    shield: 1,
    ultimate: 0,
    blessing: 0,
  };
}
export function combat(phase: Phase) {
  return phase === "guests" || phase === "wave" || phase === "bride";
}
export const palette = ["#49ffec", "#ffc467", "#ff4084"];
export function ceremony(roles = [0, 1], omen = false, run = 1) {
  const state: World = {
    time: 0,
    age: 0,
    phase: "hall",
    heroes: roles.map((r, i) => person(i, r)),
    enemies: [],
    fx: [],
    line: "",
    voiceId: 0,
    voiceLeft: 0,
    combos: 0,
    seed: 0,
    omen,
    veil: false,
    rage: false,
    trail: [],
    fall: { x: 0, y: 0, id: 0 },
    run,
  };
  const s = state;
  const last = [idle(), idle()],
    movement = [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ];
  const safe = new Set<string>();
  let quiet = 0;
  function talk(line: Speech, force = false) {
    if (safe.has(line) || (!force && (s.voiceLeft > 0 || quiet > 0))) return;
    safe.add(line);
    s.line = line;
    s.voiceLeft = durations[line];
    s.voiceId++;
    quiet = durations[line] + 1.8;
  }
  function fx(
    kind: World["fx"][number]["kind"],
    p: Place,
    target = p,
    who = 0,
  ) {
    s.fx.push({
      x: p.x,
      y: p.y,
      tx: target.x,
      ty: target.y,
      id: ++s.seed,
      t: s.time,
      kind,
      who,
    });
    if (s.fx.length > 60) s.fx.shift();
  }
  const strikes = [0, 0],
    chargedHit = [false, false],
    resists = new Map<number, number>();
  const history: Place[][] = [[], []];
  let sample = 0,
    shadowIn = 5;
  function change(phase: Phase) {
    s.phase = phase;
    s.age = 0;
    s.enemies = [];
    s.trail = [];
    strikes.fill(0);
    resists.clear();
    switch (phase) {
      case "hall":
        talk("welkom");
        break;
      case "change":
        talk("reveal", true);
        break;
      case "guests":
        for (const [j, p] of s.heroes.entries()) {
          p.x = j ? 1.3 : -1.3;
          p.y = 4.9;
          p.face = Math.PI;
          movement[j].x = movement[j].y = 0;
        }
        s.enemies = [0, 1, 2, 3].map((i) => dancer(i, 505));
        talk("dance", true);
        break;
      case "wave":
        s.heroes.forEach((h) => {
          if (h.hp > 0) h.hp = min(100, h.hp + 12);
        });
        s.enemies = [0, 2, 3, 4, 5].map((i) => dancer(i, 695));
        talk("drums", true);
        break;
      case "release":
        break;
      case "gift":
        talk("gift", true);
        break;
      case "entrance":
        for (const [i, h] of s.heroes.entries()) {
          Object.assign(h, {
            x: i ? 1.5 : -1.5,
            y: 4,
            hp: min(100, h.hp + 48),
            power: min(100, h.power + 35),
            skill: 0,
            cd: 0,
            shield: 1,
            face: Math.PI,
            ultimate: 0,
            cast: 0,
          });
        }
        talk(s.omen ? "memory" : "veil", true);
        break;
      case "bride":
        s.enemies = [dancer(6, 10700)];
        s.enemies[0].y = -3.6;
        history.forEach((row) => (row.length = 0));
        break;
      case "win":
        talk("saved", true);
        break;
      case "loss":
        talk("dead", true);
        break;
    }
    for (const h of s.heroes) {
      h.blessing = h.cast = 0;
      h.charge = 0;
      h.chain = 0;
      h.dash = 0;
    }
  }
  change("hall");
  function hurt(e: Foe, value: number, by: number) {
    if (e.hp <= 0) return;
    const h = s.heroes[by];
    if (e.id === 6 && s.veil) return;
    const combo = e.mark > 0 && e.markedBy !== by;
    if (combo) {
      value += 130;
      e.mark = 0;
      s.combos++;
      fx("link", s.heroes[1 - by], e, by);
      h.power = min(100, h.power + 13);
      talk("chain");
    }
    e.hp = max(0, e.hp - Math.round(value));
    if (!e.hp) {
      s.fall = { x: e.x, y: e.y, id: e.id };
      fx("shatter", e, e, by);
    }
    e.flash = 0.24;
    if (e.hp <= 0) {
      h.power = min(100, h.power + 10);
    }
  }
  function tickHero(dt: number, i: number, input: Input) {
    const h = s.heroes[i],
      other = s.heroes[1 - i],
      prev = last[i];
    for (const k of [
      "damage",
      "cast",
      "cd",
      "skill",
      "dash",
      "shield",
      "ultimate",
      "blessing",
    ] as const)
      h[k] = max(0, h[k] - dt);
    if (h.hp <= 0) {
      strikes[i] = 0;
      const reviving = other.hp > 0 && near(h, other) < 2.65;
      h.revive = clamp(h.revive + (reviving ? dt / 2.1 : -dt * 0.18), 0, 1);
      if (h.revive >= 1) {
        h.hp = 53;
        h.revive = 0;
        h.shield = 2.3;
        fx("revive", h, h, i);
        talk("back");
      }
      return;
    }
    const targets = s.enemies
      .filter((e) => e.hp > 0)
      .sort((a, b) => near(h, a) - near(h, b));
    const enemy = targets[0],
      d = Math.hypot(input.x, input.y),
      v = movement[i];
    const stride = (input.held ? 2.65 : h.cast > 0.16 ? 3.4 : 5.55) / max(1, d);
    const f = 1 - Math.exp(-dt * (d ? 8.5 : 13));
    v.x += (input.x * stride - v.x) * f;
    v.y += (input.y * stride - v.y) * f;
    if (!h.dash && (enemy || d > 0.1)) {
      const target = enemy ? look(h, enemy) : Math.atan2(input.x, input.y),
        diff = target - h.face;
      h.face +=
        Math.atan2(Math.sin(diff), Math.cos(diff)) *
        (1 - Math.exp(-dt * (enemy ? 15 : 11)));
    }
    if (input.dash !== prev.dash && !h.cd) {
      h.dash = 0.4;
      strikes[i] = 0;
      h.cast = h.blessing = 0;
      h.cd = 1.15;
      h.shield = max(h.shield, 0.47);
      h.dx = d > 0.1 ? input.x / d : Math.sin(h.face) * (enemy ? -1 : 1);
      h.dy = d > 0.1 ? input.y / d : Math.cos(h.face) * (enemy ? -1 : 1);
      fx("dash", h, h, i);
      for (const e of targets)
        if (
          e.tell > 0 &&
          e.tell < 0.29 &&
          e.move !== 2 &&
          near(h, { x: e.tx, y: e.ty }) < e.radius
        ) {
          h.cd = 0.44;
          h.skill = max(0, h.skill - 3);
          h.power = min(100, h.power + 21);
          fx("echo", h, e, i);
          hurt(e, 85, i);
        }
    }
    if (h.dash > 0) {
      const step = dt * (2 + 10 * Math.sin((Math.PI * h.dash) / 0.4));
      h.x += h.dx * step;
      h.y += h.dy * step;
    } else {
      h.x += dt * v.x;
      h.y += dt * v.y;
    }
    bounds(h);
    if (!enemy) return;
    if (strikes[i] > 0 && (strikes[i] -= dt) <= 0) {
      const charged = chargedHit[i],
        big = h.chain === 5,
        reach = charged ? 7.6 : big ? 5.4 : 4.65;
      const dist = near(h, enemy);
      if (dist <= reach) {
        const hit = charged ? 208 : big ? 150 : 51 + h.chain * 4;
        fx(big ? "echoHit" : "hit", h, enemy, i);
        hurt(enemy, hit, i);
        h.power = min(
          100,
          h.power + (big ? 10 : 5) * (h.artifact === 2 ? 2 : 1),
        );
        if (big && h.artifact === 0)
          for (const e of targets
            .filter((o) => near(o, enemy) < 3.4)
            .slice(0, 3)) {
            fx("bolt", h, e, i);
            hurt(e, 83, i);
          }
        if (charged && h.artifact === 1)
          for (const p of s.heroes)
            if (p.hp > 0) {
              p.hp = min(100, p.hp + 5);
              fx("heal", p);
            }
      } else {
        // Misses still travel to the limit of the cast.
        fx(
          "hit",
          h,
          {
            x: h.x + ((enemy.x - h.x) * reach) / dist,
            y: h.y + ((enemy.y - h.y) * reach) / dist,
          },
          i,
        );
      }
    }
    if (input.held) h.charge = min(1, h.charge + dt * 1.5);
    if (
      input.special !== prev.special &&
      h.power >= 100 &&
      near(h, enemy) < 7.6
    ) {
      h.ultimate = 1.05;
      h.power = 0;
      h.shield = 1.3;
      const duo = other.ultimate > 0;
      fx("nova", h, enemy, i);
      for (const e of targets) {
        if (near(h, e) > 7.6) continue;
        hurt(e, duo ? 735 : 365, i);
        if (e.id === 6) continue;
        e.stun = 0.81;
        e.tell = 0;
        e.wait = 1;
      }
      if (duo) {
        s.combos++;
        fx("link", other, h, i);
        talk("chain");
      }
    }
    if (input.skill !== prev.skill && h.skill === 0 && near(h, enemy) <= 7.6) {
      strikes[i] = 0;
      h.skill = h.artifact === 2 ? 4.2 : 7;
      h.cast = 0.52;
      h.chain = 5;
      h.blessing = 0;
      for (const e of targets
        .filter((o) => near(o, enemy) < 4.3 && near(h, o) <= 7.6)
        .slice(0, 3)) {
        const damage = h.role === 0 ? 90 : h.role === 1 ? 185 : 125;
        fx(h.role === 0 ? "echo" : h.role === 1 ? "bolt" : "echoHit", h, e, i);
        hurt(e, damage, i);
        if (
          h.role === 0 &&
          (resists.get(e.id) ?? 0) <= s.time &&
          !(e.tell && e.id === 6)
        ) {
          resists.set(e.id, s.time + 7);
          e.stun = e.id === 6 ? 0.37 : 1.55;
          e.tell = 0;
          e.wait = e.stun + 0.5;
        }
        e.mark = 3.9;
        e.markedBy = i;
      }
      if (h.role === 2)
        for (const p of s.heroes) if (p.hp > 0) p.hp = min(100, p.hp + 14);
    }
    if (input.attack !== prev.attack) {
      h.blessing = max(h.blessing, 0.21);
      h.charge = input.charged ? 1 : h.charge;
    }
    if (h.blessing > 0 && h.cast < 0.085 && h.dash < 0.1 && h.ultimate < 0.56) {
      const charged = h.charge >= 0.91;
      h.blessing = 0;
      h.chain = charged ? 5 : (h.chain % 5) + 1;
      h.cast = h.chain === 5 ? 0.54 : 0.37;
      strikes[i] = h.cast * 0.34;
      chargedHit[i] = charged;
      h.charge = 0;
    }
    if (!input.held && h.blessing <= 0) h.charge = 0;
  }
  function tickEnemy(e: Foe, dt: number) {
    const boss = e.id === 6;
    e.flash = max(0, e.flash - dt);
    e.stun = max(0, e.stun - dt);
    e.mark = max(0, e.mark - dt);
    if (e.stun > 0) return;
    const alive = s.heroes.filter((h) => h.hp > 0);
    if (!alive.length) return;
    if (boss && s.veil) {
      if (alive.some((p) => near(p, e) < 3.15)) {
        s.veil = false;
        e.wait = 1.72;
        e.stun = 0.88;
        fx("shatter", e);
        talk("rage");
      }
      return;
    }
    const target = alive[(e.id + e.num) % alive.length];
    e.face = look(e, target);
    if (e.tell > 0) {
      e.tell = max(0, e.tell - dt);
      if (!e.tell) {
        const at = { x: e.tx, y: e.ty };
        fx(e.move === 2 ? "tide" : "blast", at, at, 2);
        if (e.move === 0) {
          e.x = at.x;
          e.y = at.y;
        }
        for (const p of alive) {
          const d = near(p, at);
          if ((e.move === 2 ? d > e.radius : d < e.radius) && !p.shield) {
            p.hp = max(0, p.hp - (boss ? (s.rage ? 31 : 24) : 15));
            p.damage = 0.45;
            p.shield = 0.69;
            if (!p.hp) {
              fx("shatter", p);
              p.charge = 0;
              talk("help", true);
            }
          }
        }
        e.num++;
        e.wait = boss ? (s.rage ? 0.95 : 1.37) : 2.3 + e.id * 0.18;
      }
    } else if ((e.wait -= dt) <= 0) {
      e.move = boss && e.num % 3 === 2 ? 2 : (e.num + e.id) % 2 === 0 ? 0 : 1;
      e.radius = e.move === 2 ? 3.35 : boss ? 2.9 : e.move === 1 ? 2 : 1.6;
      const dest = e.move === 2 ? e : target;
      e.tx = dest.x;
      e.ty = dest.y;
      e.tell =
        e.move === 2
          ? max(2.1, ...alive.map((h) => near(h, e) / 4 + 0.45))
          : boss
            ? s.rage
              ? 0.69
              : 1.06
            : 1.16;
    } else if (near(target, e) > 2.2) {
      e.x += Math.sin(e.face) * dt * 2.1;
      e.y += Math.cos(e.face) * dt * 2.1;
    }
    for (const o of [...s.enemies, ...alive])
      if (o !== e) {
        const d = near(e, o);
        if (d < 1.45) {
          const dir = d > 0.02 ? look(o, e) : e.id * 2 + 0.72;
          e.x += Math.sin(dir) * dt * 5;
          e.y += Math.cos(dir) * dt * 5;
        }
      }
    bounds(e);
  }
  // The bride borrows both players' footsteps. Resolve on the shared clock.
  function shadows(dt: number, boss: Foe) {
    sample -= dt;
    shadowIn -= dt;
    if (sample <= 0) {
      sample = 0.32;
      s.heroes.forEach((h, i) => {
        history[i].push({ x: h.x, y: h.y });
        if (history[i].length > 4) history[i].shift();
      });
    }
    if (shadowIn <= 0 && !boss.tell && !boss.stun) {
      shadowIn = s.rage ? 6.1 : 8.3;
      boss.wait = 2.45;
      history.forEach((path, slot) => {
        const h = s.heroes[slot];
        if (!h.hp) return;
        path.forEach((p, j) =>
          s.trail.push({ ...p, slot, delay: 1.12 + j * 0.24 }),
        );
      });
    }
    for (const p of s.trail) {
      p.delay -= dt;
      if (p.delay > 0) continue;
      fx("blast", p, p, 2);
      for (const h of s.heroes)
        if (h.hp > 0 && !h.shield && near(p, h) < 1.52) {
          h.hp = max(0, h.hp - (s.rage ? 30 : 23));
          h.shield = 1;
          h.damage = 0.45;
          if (!h.hp) talk("help", true);
        }
      if (
        near(p, boss) < 1.62 &&
        near(p, s.heroes[p.slot]) > 1.8 &&
        !boss.stun
      ) {
        boss.stun = 1.1;
        hurt(boss, 215, p.slot);
        fx("bolt", p, p, p.slot);
      }
    }
    s.trail = s.trail.filter((p) => p.delay > 0);
  }
  function step(dt: number, inputs: Input[]) {
    s.time += dt;
    s.age += dt;
    quiet -= dt;
    s.fx = s.fx.filter((f) => s.time - f.t < 1.1);
    if ((s.voiceLeft -= dt) <= 0) s.line = "";
    if (s.phase === "win") {
      if (s.age > 4.8) talk("next");
      return;
    }
    if (s.phase === "loss") return;
    if (s.phase === "change") {
      if (s.age > 4.25) talk("turn", true);
      if (
        s.age > 4.45 + durations.turn ||
        (s.age > 0.45 && inputs.every((a) => a.held))
      )
        change("guests");
    } else if (s.phase === "release") {
      if (s.age >= 3.6) change("gift");
    } else if (s.phase === "gift") {
      for (const [i, h] of s.heroes.entries())
        if (inputs[i].pick >= 0) h.artifact = inputs[i].pick;
      if (s.age > 3.45 && s.heroes.every((p) => p.artifact >= 0))
        change("entrance");
    } else if (s.phase === "entrance") {
      if (
        s.age > (s.omen ? durations.memory : durations.veil) + 0.45 ||
        (s.age > 0.45 && inputs.every((a) => a.held))
      )
        change("bride");
    } else {
      for (let i = 0; i < 2; i++) tickHero(dt, i, inputs[i]);
      if (s.phase === "hall") {
        if (s.age > 4.6 && s.age < 9.2) talk("hungry", true);
        if (s.age > 9.4 && s.age < 14) talk("secret", true);
        if (s.age > 14) talk("past", true);
        if (
          s.age > 18.2 &&
          s.heroes.some((h) => Math.hypot(h.x, h.y + 7) < 3.55)
        )
          change("change");
      } else {
        for (const e of s.enemies) if (e.hp > 0) tickEnemy(e, dt);
        s.enemies = s.enemies.filter((e) => e.hp > 0);
        if (s.heroes.every((h) => h.hp <= 0)) change("loss");
        else if (!s.enemies.length)
          change(
            s.phase === "guests"
              ? "wave"
              : s.phase === "wave"
                ? "release"
                : "win",
          );
        else if (s.phase === "guests" && s.age > 5) talk("rush");
        else if (s.phase === "bride") {
          const bride = s.enemies.find((e) => e.id === 6);
          if (!bride) {
            change("win");
            return;
          }
          shadows(dt, bride);
          if (bride.hp < bride.life * 0.55 && !s.rage) {
            s.rage = true;
            s.veil = true;
            const positions = [
              { x: 4.5, y: 5.6 },
              { x: -4.5, y: 5.6 },
              { x: 4.5, y: -5.6 },
              { x: -4.5, y: -5.6 },
            ];
            const clearance = (p: Place) =>
              min(...s.heroes.map((h) => near(p, h)));
            positions.sort((a, b) => clearance(b) - clearance(a));
            fx("shatter", bride);
            Object.assign(bride, positions[0], { tell: 0, stun: 0, move: 0 });
            s.trail = [];
            shadowIn = 2.2;
            talk("moon", true);
            s.enemies.push(dancer(1, 625), dancer(4, 625));
            fx("shatter", bride);
          }
          if (s.rage && !s.veil && s.age > 16) talk("rage");
        }
      }
    }
    last[0] = { ...inputs[0] };
    last[1] = { ...inputs[1] };
  }
  return {
    state,
    advance: (seconds: number, inputs: Input[]) => {
      const n = max(1, Math.ceil(seconds * 60));
      for (let i = 0; i < n; i++) step(seconds / n, inputs);
    },
  };
}
