import { Vector3, MathUtils } from "three";
const { damp, clamp, lerp } = MathUtils;
const two = Math.PI * 2;
const smooth = (x: number) => x * x * (3 - 2 * x);
export const envelope = (
  phase: number,
  a: number,
  b: number,
  c: number,
  d: number,
) => {
  const f = clamp((phase - a) / (b - a), 0, 1),
    g = clamp((phase - c) / (d - c), 0, 1);
  return smooth(f) * (1 - smooth(g));
};
function foot(side: number) {
  return {
    side,
    anchor: new Vector3(),
    finish: new Vector3(),
    finishHeight: 0,
    finishTilt: 0,
    point: new Vector3(),
    planted: false,
    x: 0,
    z: 0,
    y: 0.083,
    tilt: 0,
    land: false,
  };
}
export class Stride {
  readonly feet = [foot(-1), foot(1)];
  private previous = new Vector3();
  private direction = new Vector3(0, 0, -1);
  private work = new Vector3();
  private right = new Vector3();
  private front = new Vector3();
  private lastSpeed = 0;
  private walking = false;
  private settling = 1;
  private support = 0;
  private active = false;
  phase = 0;
  speed = 0;
  lean = 0;
  forward = 1;
  across = 0;
  reset() {
    this.active = false;
    this.walking = false;
    this.settling = 1;
    this.forward = 1;
    this.across = 0;
    this.lastSpeed = this.phase = this.speed = this.lean = 0;
    for (const f of this.feet) {
      f.planted = false;
      f.land = false;
      f.tilt = 0;
    }
  }
  advance(pos: Vector3, yaw: number, dt: number, dodge: number) {
    const dx = pos.x - this.previous.x,
      dz = pos.z - this.previous.z;
    this.previous.copy(pos);
    const delta = Math.hypot(dx, dz),
      v = this.active && delta < 1.2 && dt > 0 ? Math.min(delta / dt, 6.3) : 0;
    const snap = !this.active || delta > 1.2;
    if (snap) {
      this.reset();
      this.active = true;
    }
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    this.right.set(c, 0, -s);
    this.front.set(s, 0, c);
    if (snap) this.direction.copy(this.front);
    if (v > 0.1) this.direction.set(dx / delta, 0, dz / delta);
    this.speed = damp(this.speed, v, 16, dt);
    this.lean = damp(
      this.lean,
      clamp((this.speed - this.lastSpeed) / (Math.max(0.001, dt) * 22), -1, 1),
      14,
      dt,
    );
    this.lastSpeed = this.speed;
    this.forward = damp(this.forward, this.direction.dot(this.front), 16, dt);
    this.across = damp(this.across, this.direction.dot(this.right), 16, dt);
    const run = smooth(clamp((this.speed - 1.8) / 3.7, 0, 1)),
      weight = smooth(clamp(this.speed / 1.25, 0, 1));
    // Walk, jog and sprint share a phase. Limit ground travel to the
    // reach of the legs, allowing a flight phase as cadence increases.
    // A longer flight on a straight sprint, with compact steps in a strafe.
    const drive = run * Math.max(0, this.forward) * (1 - this.across ** 2);
    const length = 0.68 + 0.42 * this.speed + 0.205 * run + 0.46 * drive,
      stance = Math.min(0.57, (0.69 + 0.045 * run) / length),
      braking =
        this.walking && v < 0.53 && this.speed < 1.55 && v < this.speed * 0.66,
      moving =
        this.speed > 0.16 &&
        dodge <= 0 &&
        !braking &&
        (this.walking || this.settling >= 1 || v > 0.55);
    if (moving) {
      this.settling = 1;
      if (!this.walking) this.phase = stance * 0.5;
      this.phase = (this.phase + Math.min(delta, 6.3 * dt) / length) % 1;
    } else if (dodge > 0) {
      this.settling = 1;
    } else if (this.walking) {
      // Finish the airborne step first, then lift the supporting boot
      // into the idle pose. Don't drag both soles home at once.
      this.settling = 0;
      const [a, b] = this.feet;
      this.support = a.y < b.y ? a.side : b.side;
      for (const f of this.feet) {
        f.finish.copy(f.point);
        f.finishHeight = f.y;
        f.finishTilt = f.tilt;
      }
    }
    this.settling = Math.min(1, this.settling + dt / 0.28);
    this.walking = moving;
    const lateral = this.across ** 2,
      span = length * stance * 0.5 * weight,
      width = 0.143 - 0.043 * weight + 0.082 * lateral * weight;
    for (const f of this.feet) {
      const u = (this.phase + (f.side > 0 ? 0.5 : 0)) % 1,
        ground = u < stance;
      f.land = false;
      const home = this.work
        .copy(pos)
        .addScaledVector(this.right, f.side * width);
      if (!moving && this.settling < 1) {
        const step = clamp(
          (this.settling - (f.side === this.support ? 0.43 : 0)) / 0.57,
          0,
          1,
        );
        const lift = Math.min(0.059, f.finish.distanceTo(home) * 0.22);
        f.point.lerpVectors(f.finish, home, smooth(step));
        f.y =
          lerp(f.finishHeight, 0.083, smooth(step)) +
          lift * Math.sin(Math.PI * step);
        f.tilt = f.finishTilt * (1 - smooth(step));
        f.planted = false;
      } else if (!moving) {
        f.point.copy(home);
        f.y = 0.083;
        f.tilt = 0;
        f.planted = false;
      } else if (ground) {
        if (!f.planted) {
          f.anchor
            .copy(home)
            .addScaledVector(this.direction, span - length * u * weight);
          f.land = v > 0.65 && u < stance * 0.65;
        }
        f.point.copy(f.anchor);
        f.planted = true;
        const contact = u / stance;
        const toe = smooth(clamp((contact - 0.6) / 0.4, 0, 1));
        f.tilt =
          weight *
          this.forward *
          ((0.34 + 0.22 * run) * toe -
            0.14 * (1 - smooth(Math.min(1, contact * 3.5))));
        f.y = 0.083 + Math.max(0, Math.sin(f.tilt)) * 0.145;
      } else {
        f.planted = false;
        const a = (u - stance) / (1 - stance),
          lift = Math.sin(a * Math.PI),
          // Match the pavement velocity at lift-off and touchdown.
          brake =
            length *
            (1 - stance) *
            a *
            (1 - a) *
            (1 - 2 * a) *
            Math.exp(-4 * a * (1 - a)) *
            weight,
          reach =
            lerp(-span, span, smooth(a)) -
            brake +
            0.088 * drive * lift * Math.sin((a - 0.5) * Math.PI);
        f.point.copy(home).addScaledVector(this.direction, reach);
        const roll =
          (0.34 + 0.22 * run) * (1 - smooth(a)) +
          lift * (0.35 + 0.49 * run) * (1 - a) -
          0.14 * smooth(a);
        f.tilt = roll * weight * this.forward;
        f.y =
          0.083 +
          Math.max(0, Math.sin(f.tilt)) * 0.145 +
          weight *
            lift *
            (0.056 + 0.153 * run + 0.04 * drive) *
            (1 + 0.42 * Math.cos(a * Math.PI));
      }
      const local = this.work.copy(f.point).sub(pos);
      // In a locked strafe keep the trailing knee on its own side.
      const offset = local.dot(this.right) * f.side;
      f.x = f.side * (clamp(offset, 0.064, 0.429) - 0.096);
      f.z = clamp(local.dot(this.front) + 0.025, -0.48, 0.48);
    }
    return { run, weight, cycle: two * this.phase };
  }
}
