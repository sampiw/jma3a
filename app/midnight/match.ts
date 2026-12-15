export type Point = { x: number; z: number };
export type Team = 0 | 1;
export const side = 36,
  edge = side / 2,
  size = 512;
export const clamp = (x: number, l: number, h: number) =>
  Math.min(h, Math.max(l, x));
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const angle = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
export const pots = [
  [-6, 6],
  [6, 6],
  [-6, -6],
  [6, -6],
  [0, 0],
  [-12, 0],
  [12, 0],
].map(([x, z]) => ({ x, z }));
export type Puff = Point & {
  id: number;
  team: Team;
  y: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  roll: number;
  stun: number;
  cool: number;
  immune: number;
  trail: number;
  smash: boolean;
  goal: Point;
  brain: number;
  arm: number;
};
export type Drop = Point & {
  team: Team;
  y: number;
  vx: number;
  vy: number;
  vz: number;
  owner: number;
  bounced: boolean;
};
export type Event =
  | "pop"
  | "hit"
  | "oof"
  | "leap"
  | "slam"
  | "super"
  | "chain"
  | "fling"
  | "end";
export interface Control {
  dx: number;
  dz: number;
  yaw: number;
  held: boolean;
  aim: Point | null;
  jump: boolean;
  mega: boolean;
}

export class Ink {
  pixels = new Uint8Array(size * size * 4);
  area = [0, 0];
  version = 0;
  team(x: number, z: number) {
    const k =
      (Math.floor(((x + edge) * size) / side) +
        Math.floor(((z + edge) * size) / side) * size) *
      4;
    return this.pixels[k] ? 0 : this.pixels[k + 1] ? 1 : -1;
  }
  disk(x: number, z: number, r: number, team: Team) {
    const scale = size / side,
      u = (x + edge) * scale,
      v = (z + edge) * scale,
      s = r * scale,
      data = this.pixels;
    for (
      let j = Math.max(0, Math.ceil(v - s));
      j <= Math.min(size - 1, v + s);
      j++
    ) {
      const h = Math.sqrt(s * s - (j - v) * (j - v));
      for (
        let i = Math.max(0, Math.ceil(u - h));
        i <= Math.min(size - 1, u + h);
        i++
      ) {
        const k = 4 * (i + j * size);
        if (data[k + team] === 255) continue;
        this.area[team]++;
        if (data[k + 1 - team]) this.area[1 - team]--;
        data[k + team] = 255;
        data[k + 1 - team] = 0;
      }
    }
    this.version++;
  }
  splat(x: number, z: number, r: number, team: Team) {
    this.disk(x, z, r * 0.81, team);
    for (let n = 0; n < 17; n++) {
      const a = Math.random() * Math.PI * 2,
        c = Math.cos(a) * r,
        s = Math.sin(a) * r,
        d = 1.02 + Math.random() * 0.57;
      this.disk(
        x + c * 0.71,
        z + s * 0.71,
        r * (0.14 + Math.random() * 0.26),
        team,
      );
      this.disk(
        x + c * d,
        z + s * d,
        r * (0.038 + Math.random() * 0.088),
        team,
      );
    }
  }
}
export class Match {
  ink = new Ink();
  actors: Puff[] = [];
  drops: Drop[] = [];
  respawn = pots.map(() => 0);
  time = 60;
  charge = 40;
  hits = 0;
  streak = 0;
  chainTime = 0;
  active = false;
  over = false;
  event: (e: Event, p: Point, team: Team, n: number) => void = () => {};
  constructor() {
    const positions = [
      [0, 12],
      [-5, 8],
      [2, -2],
      [-6, -9],
    ];
    positions.forEach(([x, z], id) => {
      const team = id < 2 ? 0 : 1;
      this.actors.push({
        x,
        z,
        team,
        id,
        y: 0,
        yaw: id >= 2 ? Math.PI : 0,
        vx: 0,
        vy: 0,
        vz: 0,
        roll: 0,
        stun: 0,
        cool: 0.65 * id,
        immune: 0,
        trail: 0,
        smash: false,
        goal: { x, z },
        brain: 0,
        arm: 0,
      });
      this.ink.splat(x, z, 2.25, team);
    });
  }
  private burst(
    point: Point,
    team: Team,
    r: number,
    owner: number,
    kind: Event,
  ) {
    this.ink.splat(point.x, point.z, r, team);
    this.event(kind, point, team, r);
    for (const a of this.actors) {
      const d = dist(a, point);
      if (a.team === team || a.immune > 0 || a.y > 2.6 || d > r + 0.67)
        continue;
      const alpha = Math.atan2(a.x - point.x, a.z - point.z);
      const power = clamp(16 + r * 2.2 - d * 3, 10, 26);
      a.vx = Math.sin(alpha) * power;
      a.vz = Math.cos(alpha) * power;
      a.vy = 7.4 + Math.min(5, r);
      a.roll = 0;
      a.stun = 0.78;
      a.immune = 1.38;
      a.smash = false;
      if (owner === 0) {
        this.charge = Math.min(100, this.charge + 12);
        this.hits++;
        this.streak = this.chainTime > 0 ? this.streak + 1 : 1;
        this.chainTime = 2.3;
        this.event("hit", a, team, this.streak);
      } else if (a.id === 0) this.event("oof", a, team, 1);
    }
    pots.forEach((pot, i) => {
      if (this.respawn[i] > 0 || dist(point, pot) > r + 1) return;
      this.respawn[i] = 8 + Math.random() * 3;
      if (owner === 0) this.charge = Math.min(100, this.charge + 8);
      this.burst(pot, team, 4.35, owner, "chain");
    });
  }
  private fling(a: Puff, target: Point) {
    const d = dist(a, target),
      t = clamp(d / 27, 0.18, 0.76),
      y = a.y + 1.18;
    a.yaw = Math.atan2(target.x - a.x, a.z - target.z);
    a.arm = 0.32;
    this.drops.push({
      x: a.x,
      y,
      z: a.z,
      vx: (target.x - a.x) / t,
      vy: (11 * t * t + 0.33 - y) / t,
      vz: (target.z - a.z) / t,
      team: a.team,
      bounced: false,
      owner: a.id,
    });
    a.cool = a.id ? 0.97 + Math.random() * 0.52 : 0.34;
    if (!a.id) {
      this.charge = Math.min(100, this.charge + 1.7);
      this.event("fling", a, a.team, 1);
    }
  }
  aim(cam: number, point: Point | null) {
    const me = this.actors[0];
    let best = Infinity,
      lock: Puff | undefined;
    for (const o of this.actors) {
      if (o.team === me.team || o.immune > 0.24) continue;
      const d = dist(o, me),
        off = Math.abs(angle(Math.atan2(o.x - me.x, me.z - o.z) - cam));
      if (point ? dist(o, point) > 3.3 : d > 21 || (off > 1.05 && d > 5))
        continue;
      const score = point ? dist(o, point) : off * 13 + d;
      if (score < best) {
        best = score;
        lock = o;
      }
    }
    if (lock) {
      const lead = Math.min(0.54, dist(me, lock) / 29);
      return { x: lock.x + lead * lock.vx, z: lock.z + lead * lock.vz };
    }
    return (
      point ?? { x: me.x + 10 * Math.sin(cam), z: me.z - 10 * Math.cos(cam) }
    );
  }
  tick(dt: number, input: Control) {
    if (!this.active || this.over) return;
    this.time = Math.max(0, this.time - dt);
    this.chainTime -= dt;
    if (this.time <= 0) {
      this.over = true;
      this.event("end", this.actors[0], 0, 0);
      return;
    }
    this.charge = Math.min(100, this.charge + dt * 1.28);
    this.respawn.forEach((t, i) => {
      this.respawn[i] = Math.max(0, t - dt);
    });
    for (const a of this.actors) {
      a.stun = Math.max(0, a.stun - dt);
      a.immune -= dt;
      a.cool -= dt;
      a.arm -= dt;
      a.brain -= dt;
      a.trail -= dt;
      let dx = 0,
        dz = 0;
      if (!a.id) {
        dx = input.dx;
        dz = input.dz;
        if (!a.stun) {
          if (input.jump) {
            if (a.y < 0.02) {
              a.vy = 10.7;
              this.event("leap", a, 0, 0);
            } else {
              a.smash = true;
              a.vy = -22;
            }
          }
          if (input.mega && this.charge >= 100) {
            this.charge = 0;
            a.vy = 7;
            this.burst(a, 0, 7.8, 0, "super");
          }
          if ((input.held || input.aim) && a.cool <= 0) {
            this.fling(a, this.aim(input.yaw, input.aim));
            input.aim = null;
          }
        }
        input.jump = false;
        input.mega = false;
      } else if (!a.stun) {
        const rival = this.actors
          .filter((o) => o.team !== a.team)
          .sort((u, v) => dist(u, a) - dist(v, a))[0];
        if (a.brain <= 0 || dist(a, a.goal) < 1.1) {
          const chase = dist(rival, a) > 12 || Math.random() < 0.48;
          a.goal = {
            x: chase
              ? clamp(rival.x + Math.random() * 14 - 7, -16, 16)
              : Math.random() * 30 - 15,
            z: chase
              ? clamp(rival.z + Math.random() * 14 - 7, -16, 16)
              : Math.random() * 30 - 15,
          };
          a.brain = 1 + Math.random() * 2;
          if (Math.random() < 0.19 && !a.y) a.vy = 8;
        }
        const d = Math.max(0.5, dist(a.goal, a));
        dx = (0.76 * (a.goal.x - a.x)) / d;
        dz = (0.76 * (a.goal.z - a.z)) / d;
        if (a.cool <= 0) {
          const aim = Math.random() < 0.55 ? rival : a.goal;
          this.fling(a, {
            x: aim.x + Math.random() * 5 - 2.5,
            z: aim.z + Math.random() * 5 - 2.5,
          });
        }
      }
      if (a.stun) {
        a.roll += dt * 8.05;
        a.vx *= Math.exp(-dt * 1.54);
        a.vz *= Math.exp(-dt * 1.54);
      } else {
        a.roll = 0;
        const own = this.ink.team(a.x, a.z) === a.team,
          speed = own ? 10.2 : 7.05;
        const accel = 1 - Math.exp(-(a.y > 0.01 ? 4.1 : own ? 7 : 13) * dt);
        a.vx += (dx * speed - a.vx) * accel;
        a.vz += (dz * speed - a.vz) * accel;
        if (a.arm < 0 && Math.hypot(dx, dz) > 0.1)
          a.yaw += angle(Math.atan2(dx, -dz) - a.yaw) * dt * 13;
      }
      a.x += a.vx * dt;
      a.z += a.vz * dt;
      a.vy -= 25 * dt;
      a.y += a.vy * dt;
      if (Math.abs(a.x) > 17.24) {
        a.x = clamp(a.x, -17.24, 17.24);
        a.vx *= -0.74;
      }
      if (Math.abs(a.z) > 17.24) {
        a.z = clamp(a.z, -17.24, 17.24);
        a.vz *= -0.74;
      }
      if (a.y <= 0) {
        a.y = 0;
        if (a.smash) {
          this.burst(a, a.team, 4.8, a.id, "slam");
          a.smash = false;
          a.vy = 3;
        } else if (a.vy < -9) {
          a.vy *= -0.27;
        } else a.vy = 0;
        if (a.trail <= 0) {
          this.ink.disk(a.x, a.z, 0.74, a.team);
          a.trail = 0.063;
        }
      }
      for (const b of this.actors) {
        if (b.id >= a.id || Math.abs(b.y - a.y) > 1.16) continue;
        const d = dist(a, b);
        if (d > 1.42 || d < 0.0001) continue;
        const nx = (a.x - b.x) / d,
          nz = (a.z - b.z) / d;
        const j = Math.max(0, (b.vx - a.vx) * nx + (b.vz - a.vz) * nz) * 0.88;
        a.x += (nx * (1.42 - d)) / 2;
        a.z += (nz * (1.42 - d)) / 2;
        b.x -= (nx * (1.42 - d)) / 2;
        b.z -= (nz * (1.42 - d)) / 2;
        a.vx += j * nx;
        a.vz += j * nz;
        b.vx -= j * nx;
        b.vz -= j * nz;
      }
    }
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.x += d.vx * dt;
      d.z += d.vz * dt;
      d.vy -= 22 * dt;
      d.y += d.vy * dt;
      let hit = false;
      if (Math.abs(d.x) > 17.7) {
        d.x = clamp(d.x, -17.7, 17.7);
        d.vx *= -0.78;
        d.bounced = true;
      }
      if (Math.abs(d.z) > 17.7) {
        d.z = clamp(d.z, -17.7, 17.7);
        d.vz *= -0.78;
        d.bounced = true;
      }
      for (const a of this.actors)
        if (
          a.team !== d.team &&
          dist(a, d) < 1.09 &&
          Math.abs(d.y - a.y - 0.9) < 1.08
        )
          hit = true;
      if (
        d.y < 1.9 &&
        pots.some((p, k) => this.respawn[k] <= 0 && dist(p, d) < 0.97)
      )
        hit = true;
      if (hit || d.y < 0.29) {
        this.burst(
          d,
          d.team,
          d.bounced ? 2.75 : d.owner === 0 ? 2.18 : 1.91,
          d.owner,
          "pop",
        );
        this.drops.splice(i, 1);
      }
    }
  }
}
