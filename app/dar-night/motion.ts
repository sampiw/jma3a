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
    liftOff: new Vector3(),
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
  private active = false;
  phase = 0;
  speed = 0;
  lean = 0;
  forward = 1;
  across = 0;
  reset() {
    this.active = false;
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
    if (!this.active || delta > 1.2) {
      this.reset();
      this.active = true;
    }
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    this.right.set(c, 0, -s);
    this.front.set(s, 0, c);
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
    const run = clamp((this.speed - 2.55) / 3.55, 0, 1),
      weight = clamp(this.speed / 1.25, 0, 1);
    // One stride spans two contacts. Shorter ground contact at a sprint leaves a flight phase.
    const length = 1.38 + 1.97 * clamp(this.speed / 6.1, 0, 1),
      stance = lerp(0.53, 0.251, Math.sqrt(run));
    const moving = this.speed > 0.13 && dodge < 0.1;
    if (moving) this.phase = (this.phase + (dt * this.speed) / length) % 1;
    for (const f of this.feet) {
      const u = (this.phase + (f.side > 0 ? 0.5 : 0)) % 1,
        ground = u < stance;
      f.land = false;
      const home = this.work
        .copy(pos)
        .addScaledVector(this.right, f.side * (0.143 - 0.038 * weight));
      if (!moving) {
        if (!f.planted || f.point.distanceTo(home) > 0.34)
          f.point.lerp(home, 1 - Math.exp(-dt * 15));
        if (f.point.distanceTo(home) > 0.62 || !this.speed) f.point.copy(home);
        f.tilt = damp(f.tilt, 0, 20, dt);
        f.y = damp(f.y, 0.083, 24, dt);
        f.tilt = damp(f.tilt, 0, 20, dt);
        f.planted = false;
        f.liftOff.copy(f.point);
      } else if (ground) {
        if (!f.planted) {
          f.anchor
            .copy(home)
            .addScaledVector(
              this.direction,
              length * (stance * 0.5 - u) * weight,
            );
          f.land = v > 0.75 && u < 0.18;
        }
        f.point.copy(f.anchor);
        f.liftOff.copy(f.anchor);
        f.planted = true;
        f.y = 0.083;
        f.tilt = -0.1 * weight * (1 - u / stance);
      } else {
        f.planted = false;
        const a = (u - stance) / (1 - stance),
          lift = Math.sin(a * Math.PI);
        const ahead =
          Math.min(0.58, length * (stance * 0.5 + (1 - u) * 0.48)) * weight;
        f.point.lerpVectors(
          f.liftOff,
          home.addScaledVector(this.direction, ahead),
          smooth(a),
        );
        f.y =
          0.083 +
          lift *
            (0.098 + 0.158 * run) *
            weight *
            (1 + 0.29 * Math.cos(Math.PI * a));
        f.tilt = lift * (0.46 + 0.32 * run) * weight * (1 - a);
      }
      const local = this.work.copy(f.point).sub(pos);
      f.x = clamp(local.dot(this.right) - 0.096 * f.side, -0.33, 0.33);
      f.z = clamp(local.dot(this.front), -0.47, 0.47) + 0.025;
    }
    return { run, weight, cycle: two * this.phase };
  }
}
