import {
  idle,
  type Leader,
  type Enemy,
  type Hero,
  type Effect,
  type Point,
  type Input,
  type World,
} from "./types";
export const DASH_CD = 2.4,
  SKILL_CD = 6;
export const SPECIAL_CD = 12,
  CHARGE_TIME = 0.75;
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
function closest<T extends Point>(a: Point, b: T[]) {
  return b.reduce<T | undefined>(
    (n, m) => (!n || dist(a, m) < dist(a, n) ? m : n),
    undefined,
  );
}
function move(p: Point, x: number, y: number, s: number) {
  const m = Math.max(1, Math.hypot(x, y));
  p.x = clamp(p.x + (x * s) / m, 10);
  p.y = clamp(p.y + (y * s) / m, 6);
}
const data = new WeakMap<World, ReturnType<typeof memory>>();
function memory(seed: number) {
  return {
    id: 1,
    rng: seed,
    spawns: 0,
    next: 1,
    bell: 10,
    last: [idle(), idle()],
    cool: [0.25, 0.45],
    comboUntil: [0, 0],
    pending: [0, 0],
    impacts: [] as {
      id: number;
      x: number;
      y: number;
      dmg: number;
      owner: number;
      at: number;
      radius: number;
    }[],
    rev: [0, 0],
    speed: [0, 0],
    delays: [] as {
      x: number;
      y: number;
      owner: number;
      t: number;
      carry: boolean;
    }[],
    mobs: new Map<number, { cd: number; stun: number }>(),
  };
}
export function createRun(seed: number, leaders: [Leader, Leader]): World {
  const person = (leader: Leader, i: number): Hero => ({
    leader,
    x: i ? 1.8 : -1.8,
    y: 1,
    hp: 100,
    maxHp: 100,
    face: i ? -1 : 1,
    moving: false,
    dashCd: 0,
    skillCd: 0,
    specialCd: 0,
    attackCd: 0,
    charge: 0,
    chain: 0,
    shield: 0,
    down: false,
  });
  const w: World = {
    t: 0,
    phase: "play",
    seed,
    wave: 1,
    kills: 0,
    combos: 0,
    heroes: [person(leaders[0], 0), person(leaders[1], 1)],
    fx: [],
    shades: [],
    enemies: [],
    gift: -1,
    relic: -1,
    choices: [],
    draftLeft: 0,
  };
  data.set(w, memory(seed));
  return w;
}
export function step(
  w: World,
  inputs: [Input, Input],
  dt: number,
  bot: boolean,
) {
  const m = data.get(w);
  if (!m || w.phase === "win" || w.phase === "loss") return;
  const rand = () => {
    m.rng = (Math.imul(m.rng, 1664525) + 1013904223) >>> 0;
    return m.rng / 4294967296;
  };
  const add = (
    kind: Effect["kind"],
    p: Point,
    owner: number,
    r: number,
    duration = 0.4,
    dest?: Point,
  ) => {
    w.fx.push({
      id: m.id++,
      kind,
      x: p.x,
      y: p.y,
      owner,
      r,
      life: duration,
      duration,
      ...(dest ? { tx: dest.x, ty: dest.y } : {}),
    });
  };
  if (w.phase === "draft") {
    w.draftLeft -= dt;
    const [a, b] = inputs.map((v) => v.pick);
    if (w.draftLeft > 0 && !(a >= 0 && (bot || b === a))) return;
    const votes = (bot ? [a] : [a, b]).filter((i) => i >= 0 && i < 3);
    const chosen =
      w.choices[votes.length ? votes[Math.floor(rand() * votes.length)] : 0];
    if (w.wave === 1) w.relic = chosen;
    else w.gift = chosen;
    w.wave++;
    w.phase = "play";
    m.spawns = 0;
    m.next = w.t + 0.7;
    m.bell = w.t + 10;
    w.choices = [];
    for (const h of w.heroes) {
      h.down = false;
      h.hp = Math.min(100, h.hp + 40);
      h.skillCd = 0;
      h.attackCd = h.charge = h.chain = h.specialCd = 0;
      h.dashCd = 0;
    }
    return;
  }
  w.t += dt;
  w.fx = w.fx.filter((f) => (f.life -= dt) > 0);
  const { heroes: hs, enemies: es } = w;
  const total = [0, 7, 10, 8][w.wave];
  if (w.t >= m.next && m.spawns < total && es.length < 6) {
    const boss = w.wave === 3 && m.spawns === 0,
      theta = rand() * Math.PI * 2,
      hp = boss ? 1100 : w.wave === 1 ? 56 : 83;
    const e: Enemy = {
      id: m.id++,
      boss,
      hp,
      maxHp: hp,
      face: 1,
      flash: 0,
      tell: 0,
      tx: 0,
      ty: 0,
      radius: boss ? 3.15 : 1.55,
      x: boss ? 0 : Math.cos(theta) * 9.9,
      y: boss ? -2 : Math.sin(theta) * 5.9,
    };
    es.push(e);
    m.mobs.set(e.id, { cd: 1, stun: 0 });
    m.next = w.t + (m.spawns < 2 ? 0.58 : w.wave === 3 ? 3.2 : 1.85);
    m.spawns++;
  }
  function hit(e: Enemy, dmg: number) {
    e.hp -= dmg;
    e.flash = 0.1;
  }
  function hurt(i: number, amt: number) {
    const h = hs[i];
    if (h.shield > 0 || h.down) return;
    h.hp = Math.max(0, h.hp - amt);
    h.down = h.hp <= 0;
    h.shield = 0.45;
    add(h.down ? "down" : "hurt", h, i, 0.92);
  }
  function blast(
    p: Point,
    i: number,
    r: number,
    power: number,
    kind: Effect["kind"],
  ) {
    add(kind, p, i, r, 0.55);
    for (const e of es) if (dist(e, p) < r) hit(e, power);
  }
  function cross(i: number, p: Point) {
    w.combos++;
    const h = hs[i],
      ally = hs[1 - i],
      r = w.relic === 2 ? 5.4 : 3.6;
    blast(p, i, r, w.relic === 2 ? 125 : 76, "burst");
    if (w.relic === 0)
      m!.delays.push({
        ...p,
        x: p.x,
        y: p.y,
        t: w.t + 0.65,
        owner: i,
        carry: false,
      });
    if (w.relic === 1)
      for (const e of es
        .filter((e) => e.hp > 0)
        .sort((a, b) => dist(a, p) - dist(b, p))
        .slice(0, 2))
        blast(e, i, 2.3, 50, "echo");
    if (w.relic === 2)
      for (const s of w.shades)
        if (s !== p && s.life > 0) {
          s.life = 0;
          blast(s, i, 3.8, 90, "echo");
        }
    if (w.relic === 6)
      for (const e of es) {
        if (dist(p, e) < 6) {
          e.x = p.x + (e.x - p.x) * 0.26;
          e.y = p.y + (e.y - p.y) * 0.26;
          e.tell = 0;
          m!.mobs.get(e.id)!.stun = 1.4;
        }
      }
    if (w.relic === 7)
      for (const hero of hs) {
        hero.skillCd = 0;
        hero.dashCd = Math.min(hero.dashCd, 0.8);
      }
    if (w.gift === 8) m!.speed = [w.t + 3, w.t + 3];
    if (w.gift === 9)
      for (const e of es)
        if (e.hp > 0 && dist(e, p) > 3) {
          add("strike", p, i, 0.2, 0.38, e);
          hit(e, 60);
        }
    if (w.gift === 3) {
      const x = h.x,
        y = h.y;
      h.x = ally.x;
      h.y = ally.y;
      ally.x = x;
      ally.y = y;
      h.shield = ally.shield = 1.2;
      blast(h, i, 3, 75, "echo");
    }
    if (w.gift === 4)
      m!.delays.push({ x: p.x, y: p.y, t: w.t + 1.4, owner: i, carry: true });
    if (w.gift === 5) {
      ally.down = false;
      ally.hp = Math.min(100, ally.hp + 25);
      h.hp = Math.min(100, h.hp + 12);
      add("heal", ally, i, 2);
    }
  }
  m.delays = m.delays.filter((d) => {
    if (d.t > w.t) return true;
    blast(d.carry ? hs[d.owner] : d, d.owner, 4.5, 88, "echo");
    return false;
  });
  const automatic = () => {
    const h = hs[1],
      a = hs[0],
      last = m.last[1];
    const shade = closest(
      h,
      w.shades.filter((s) => s.owner === 0 && s.life > 0),
    );
    const foe = closest(h, es),
      danger = es.find(
        (e) => e.tell > 0 && dist(h, { x: e.tx, y: e.ty }) < e.radius + 0.25,
      );
    let x = 0,
      y = 0;
    if (danger) {
      x = h.x - danger.tx;
      y = h.y - danger.ty;
      if (Math.abs(x) + Math.abs(y) < 0.25) {
        x = -h.x || 1;
        y = -h.y || 1;
      }
    } else if (a.down || shade || dist(h, a) > 4) {
      const target = a.down ? a : shade || a;
      x = target.x - h.x;
      y = target.y - h.y;
    } else if (foe) {
      const dir = dist(h, foe) < 2.1 ? -1 : 1;
      x = (foe.x - h.x) * dir;
      y = (foe.y - h.y) * dir;
    }
    return {
      ...idle(),
      x,
      y,
      dash:
        last.dash +
        Number(
          h.dashCd <= 0 &&
            !!(
              danger ||
              (!a.down && foe && dist(h, a) < 3 && !shade && dist(foe, h) < 3)
            ),
        ),
      skill: last.skill + Number(h.skillCd <= 0 && !!foe && dist(h, foe) < 3.8),
      pick: -1,
    };
  };
  for (let i = 0; i < 2; i++) {
    const h = hs[i],
      a = hs[1 - i],
      u = bot && i === 1 ? automatic() : inputs[i],
      prev = m.last[i];
    m.last[i] = { ...u };
    h.dashCd = Math.max(0, h.dashCd - dt);
    h.skillCd = Math.max(0, h.skillCd - dt);
    h.attackCd = Math.max(0, h.attackCd - dt);
    h.specialCd = Math.max(0, h.specialCd - dt);
    if (w.t > m.comboUntil[i]) h.chain = 0;
    h.charge = u.held && !h.down ? Math.min(1, h.charge + dt / CHARGE_TIME) : 0;
    h.shield = Math.max(0, h.shield - dt);
    m.cool[i] -= dt;
    if (h.down) {
      h.moving = false;
      m.rev[i] = !a.down && dist(a, h) < 1.65 ? m.rev[i] + dt : 0;
      if (m.rev[i] >= 0.8) {
        h.down = false;
        h.hp = 38;
        h.shield = 2;
        m.rev[i] = 0;
        add("heal", h, i, 2);
      }
      continue;
    }
    h.moving = Math.hypot(u.x, u.y) > 0.12;
    if (Math.abs(u.x) > 0.13) h.face = Math.sign(u.x);
    if (h.moving) move(h, u.x, u.y, dt * 4.65);
    if (u.dash > prev.dash && h.dashCd <= 0) {
      const shade = { x: h.x, y: h.y, id: m.id++, owner: i, life: 3 };
      w.shades.push(shade);
      h.dashCd = DASH_CD;
      h.shield = 0.38;
      const d = h.moving ? Math.hypot(u.x, u.y) : 1;
      move(h, h.moving ? u.x / d : h.face, h.moving ? u.y / d : 0, 3.35);
      add("dash", shade, i, 1, 0.34, h);
      if (h.leader === "noura")
        for (const e of es)
          if (dist(e, h) + dist(e, shade) < dist(h, shade) + 0.85) hit(e, 48);
    }
    if (u.skill > prev.skill && h.skillCd <= 0) {
      h.skillCd = SKILL_CD;
      if (h.leader === "noura") {
        for (const e of es)
          if (dist(h, e) < 6) {
            add("strike", h, i, 1, 0.38, e);
            hit(e, 51);
          }
        add("echo", h, i, 3);
      } else if (h.leader === "driss") {
        blast(h, i, 3.5, 68, "echo");
        h.shield = 2.5;
      } else {
        blast(h, i, 5, 40, "bell");
        for (const e of es)
          if (dist(e, h) < 5) {
            m.mobs.get(e.id)!.stun = e.boss ? 0.7 : 2;
            e.tell = 0;
          }
      }
    }
    if (u.special > prev.special && h.specialCd <= 0) {
      h.specialCd = SPECIAL_CD;
      const target = closest(
        h,
        es.filter((e) => e.hp > 0),
      );
      if (h.leader === "noura") add("vortex", target || h, i, 4.4, 3);
      else if (h.leader === "driss") add("meteor", target || h, i, 3.6, 2.45);
      else add("ward", h, i, 4.5, 4);
    }
    if (u.attack > prev.attack) m.pending[i] = u.charged ? 2 : 1;
    if (m.pending[i] && h.attackCd === 0) {
      const charged = m.pending[i] === 2;
      m.pending[i] = 0;
      h.chain = charged ? 0 : (h.chain % 3) + 1;
      m.comboUntil[i] = w.t + 1;
      const heavy = charged || h.chain === 3;
      h.attackCd = charged ? 0.46 : 0.29;
      const target = closest(
        h,
        es.filter((e) => e.hp > 0 && dist(e, h) < (charged ? 10 : 7.5)),
      );
      const dest = target || { x: clamp(h.x + h.face * 5, 10), y: h.y };
      h.face = Math.sign(dest.x - h.x) || h.face;
      const radius = charged ? 3.2 : heavy ? 2.25 : 0;
      const dmg = charged ? 83 : heavy ? 41 : 19;
      add(
        heavy ? "surge" : "bolt",
        h,
        i,
        charged ? 2 : heavy ? 1.5 : 1,
        0.36,
        dest,
      );
      m.impacts.push({
        id: target?.id ?? -1,
        x: dest.x,
        y: dest.y,
        owner: i,
        dmg,
        at: w.t + 0.12,
        radius,
      });
      m.cool[i] = 0.66;
    }
    if (m.cool[i] <= 0 && !u.held) {
      const e = closest(
        h,
        es.filter((f) => f.hp > 0),
      );
      if (e && dist(e, h) < 4.9) {
        if (!h.moving) h.face = Math.sign(e.x - h.x) || 1;
        m.cool[i] = m.speed[i] > w.t ? 0.18 : 0.63;
        add("strike", h, i, 0.5, 0.24, e);
        hit(e, 12);
      }
    }
  }
  m.impacts = m.impacts.filter((p) => {
    if (p.at > w.t) return true;
    const center = es.find((e) => e.id === p.id) ?? p;
    for (const e of es)
      if (e.hp > 0 && (e.id === p.id || dist(e, center) < p.radius)) {
        hit(e, p.dmg);
        if (p.radius && !e.boss) {
          const h = hs[p.owner];
          move(e, e.x - h.x, e.y - h.y, p.radius * 0.37);
          e.tell = 0;
          m.mobs.get(e.id)!.stun = 0.31;
        }
      }
    add("impact", center, p.owner, p.radius || 0.8, 0.44);
    if (p.id !== -1) w.fx[w.fx.length - 1].amount = p.dmg;
    return false;
  });
  for (const f of w.fx) {
    if (f.kind !== "vortex" && f.kind !== "meteor" && f.kind !== "ward")
      continue;
    const elapsed = f.duration - f.life;
    const tick = Math.floor(elapsed / 0.6) !== Math.floor((elapsed - dt) / 0.6);
    if (f.kind === "ward") {
      f.x = hs[f.owner].x;
      f.y = hs[f.owner].y;
      for (const hero of hs)
        if (!hero.down && dist(f, hero) < f.r) {
          hero.shield = Math.max(hero.shield, 0.25);
          if (tick) hero.hp = Math.min(100, hero.hp + 4);
        }
    } else if (f.kind === "vortex") {
      for (const e of es)
        if (dist(e, f) < f.r) {
          if (!e.boss) move(e, f.x - e.x, f.y - e.y, dt * 6);
          if (tick) hit(e, 19);
        }
    } else if (tick && elapsed > 0.3) {
      blast(f, f.owner, f.r, 47, "impact");
    }
  }
  for (const s of w.shades) {
    s.life -= dt;
    const i = 1 - s.owner;
    if (s.life > 0 && !hs[i].down && dist(s, hs[i]) < 1.12) {
      s.life = 0;
      cross(i, s);
    }
  }
  w.shades = w.shades.filter((s) => s.life > 0);
  w.bellIn = Math.max(0, m.bell - w.t);
  if (w.t >= m.bell) {
    m.bell = w.t + (w.wave === 3 ? 7 : 11);
    for (const s of w.shades) {
      add("bell", s, -1, 2.4, 0.68);
      hs.forEach((h, i) => {
        if (dist(h, s) < 2.4) hurt(i, 15);
      });
    }
    w.shades = [];
  }
  for (const e of es) {
    if (e.hp <= 0) continue;
    const state = m.mobs.get(e.id)!;
    e.flash = Math.max(0, e.flash - dt);
    state.cd -= dt;
    state.stun -= dt;
    if (state.stun > 0) continue;
    if (e.tell > 0) {
      e.tell = Math.max(0, e.tell - dt);
      if (!e.tell) {
        e.x = e.tx;
        e.y = e.ty;
        add("howl", e, -1, e.radius);
        hs.forEach((h, i) => {
          if (dist(e, h) < e.radius) hurt(i, e.boss ? 33 : 16);
        });
        state.cd = e.boss ? 1.18 : 1.4;
      }
      continue;
    }
    const target = closest(e, [
      ...hs.filter((h) => !h.down).map((h) => ({ x: h.x, y: h.y })),
      ...w.shades.filter((s) => hs[s.owner].leader === "driss"),
    ]);
    if (!target) continue;
    const d = dist(e, target);
    e.face = Math.sign(target.x - e.x) || 1;
    if (d < (e.boss ? 5 : 2.15) && state.cd <= 0) {
      e.tell = e.boss ? 1 : 0.65;
      e.tx = target.x;
      e.ty = target.y;
    } else if (d > 0.55)
      move(
        e,
        target.x - e.x,
        target.y - e.y,
        dt * (e.boss ? 2 : 2.35 + 0.25 * w.wave),
      );
    for (const f of es)
      if (f !== e && dist(e, f) < 1.22) move(e, e.x - f.x, e.y - f.y, dt * 3);
  }
  w.enemies = es.filter((e) => {
    if (e.hp > 0) return true;
    add("kill", e, -1, e.boss ? 4 : 1.2);
    m.mobs.delete(e.id);
    w.kills++;
    return false;
  });
  if (hs.every((h) => h.down)) {
    w.phase = "loss";
    return;
  }
  if (m.spawns >= total && !w.enemies.length) {
    if (w.wave === 3) {
      w.phase = "win";
      return;
    }
    w.phase = "draft";
    w.draftLeft = 12;
    w.shades = [];
    w.fx = [];
    m.delays = [];
    m.impacts = [];
    m.pending = [0, 0];
    w.choices = w.wave === 1 ? [0, 1, 2, 6, 7] : [3, 4, 5, 8, 9];
    for (let j = 4; j > 0; j--) {
      const k = Math.floor(rand() * (j + 1));
      [w.choices[j], w.choices[k]] = [w.choices[k], w.choices[j]];
    }
    w.choices.length = 3;
  }
}
