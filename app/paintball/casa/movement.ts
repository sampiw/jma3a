export const clamp = (n: number, a: number, b: number) =>
  Math.max(a, Math.min(b, n));
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const railX = -3.55,
  wallZ = -5.5,
  mirrorZ = 6,
  mirrorX = -5.73;
export const tables = [
  [4.14, 9],
  [4.28, 4.1],
  [4.24, -0.8],
  [4.2, -6.9],
  [4, -12],
];
export const planters = [
  [-4.67, 11.5],
  [-5, 3.66],
  [-3.11, 1.75],
  [2.93, 6.75],
  [3.22, -3.19],
  [3.46, -9.6],
  [-2.9, -11.1],
  [-5.6, -13.8],
];
export const height = (x: number, z: number) =>
  x < railX ? clamp((2 - z) * 0.39, 0, 2.73) : 0;
export const stepHeight = (x: number, z: number) =>
  Math.ceil(height(x, z) / 0.13 - 1e-6) * 0.13;
export function solid(x: number, y: number, z: number, rad = 0.285) {
  if (
    x < -6.22 + rad ||
    x > 6.12 - rad ||
    Math.abs(z) > 15.38 - rad ||
    height(x, z) > y + 0.13
  )
    return true;
  if (x < mirrorX + rad && Math.abs(z - mirrorZ) < 2.2 + rad) return true;
  if (x < -4.94 + rad && z > 8.42 - rad && z < 11.15 + rad) return true;
  if (
    x > railX - rad &&
    x < 1.65 + rad &&
    Math.abs(z - wallZ) < 0.22 + rad &&
    y < 0.93
  )
    return true;
  if (
    Math.abs(x - railX) < rad + 0.045 &&
    z < 2 + rad &&
    y < height(-5, z) + 0.92
  )
    return true;
  for (const [a, b] of tables)
    if (
      Math.abs(x - a) < 0.65 + rad &&
      Math.abs(z - b) < 1.14 + rad &&
      y < 1.04
    )
      return true;
  for (const [a, b] of planters)
    if (
      (x - a) ** 2 + (z - b) ** 2 < (0.37 + rad) ** 2 &&
      y < height(a, b) + 1.52
    )
      return true;
  return false;
}
export type Control = {
  side: number;
  forward: number;
  dx: number;
  dy: number;
  act: boolean;
  reset: boolean;
  mirror: boolean;
};
export function controls(): Control {
  return {
    side: 0,
    forward: 0,
    dx: 0,
    dy: 0,
    act: false,
    reset: false,
    mirror: false,
  };
}
export class Runner {
  x = 0;
  z = 10.7;
  y = 0;
  face = 0;
  yaw = 0;
  pitch = -0.134;
  vx = 0;
  vz = 0;
  speed = 0;
  phase = 0;
  timer = 0;
  elapsed = 0;
  lean = 0;
  direction = -1;
  startZ = 0;
  look = false;
  lockout = 0;
  action: "vault" | "slide" | "" = "";
  get close() {
    return this.x < -2.65 && Math.abs(this.z - mirrorZ) < 1.65;
  }
  get canVault() {
    return (
      this.x > railX + 0.505 &&
      this.x < 1.52 &&
      Math.abs(this.z - wallZ) < 1.62 &&
      (this.z - wallZ) * Math.cos(this.yaw) > 0.18 &&
      Math.abs(Math.cos(this.yaw)) > 0.52
    );
  }
  get progress() {
    return this.action
      ? clamp(1 - this.timer / (this.action === "vault" ? 0.76 : 0.69), 0, 1)
      : 0;
  }
  get cue() {
    return (
      this.action ||
      (this.canVault
        ? "vault"
        : this.close
          ? this.look
            ? "back"
            : "mirror"
          : "slide")
    );
  }
  step(input: Control, dt: number) {
    if (input.reset) {
      Object.assign(this, new Runner());
      Object.assign(input, controls());
      return;
    }
    this.elapsed += dt;
    this.lockout -= dt;
    this.yaw = angle(this.yaw + input.dx);
    this.pitch = clamp(this.pitch - input.dy, -0.73, 0.35);
    input.dx = input.dy = 0;
    const mag = clamp(Math.hypot(input.forward, input.side), 0, 1);
    const target =
      mag < 0.09 ? 0 : mag < 0.73 ? mag * 2.63 : 1.92 + (mag - 0.73) * 12.55;
    const a = this.yaw + Math.atan2(input.side, input.forward);
    if (input.mirror || (input.act && this.close)) {
      this.look = !this.look;
      if (this.look) {
        this.yaw = -Math.PI / 2;
        this.pitch = -0.056;
      }
    }
    input.mirror = false;
    if (mag > 0.1) this.look = false;
    if (this.look) {
      this.yaw = clamp(this.yaw, -1.91, -1.25);
      this.face = angle(
        this.face + angle(-Math.PI / 2 - this.face) * (1 - Math.exp(-dt * 10)),
      );
    }
    if (input.act && !this.action && this.lockout <= 0 && !this.close) {
      if (this.canVault) {
        this.action = "vault";
        this.timer = 0.76;
        this.startZ = this.z;
        this.direction = Math.sign(wallZ - this.z);
        this.face = this.direction < 0 ? 0 : Math.PI;
      } else if (this.speed > 2.42) {
        this.action = "slide";
        this.timer = 0.69;
      }
    }
    input.act = false;
    const steps = Math.max(1, Math.ceil(dt / 0.009)),
      h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const f = this.progress;
      if (this.action === "vault") {
        // At 47% the shoulder is above the wall. The palm stays at a fixed point.
        const center = wallZ + this.direction * 0.08,
          end = wallZ + this.direction * 1.41;
        const t = f < 0.47 ? f / 0.47 : (f - 0.47) / 0.53;
        this.z =
          f < 0.47
            ? this.startZ + (center - this.startZ) * t
            : center + (end - center) * t;
        this.y = Math.sin(f * Math.PI) * 0.82;
        this.speed = 0;
        this.vx = 0;
        this.vz = this.direction * 2.2;
      } else {
        const slide = this.action === "slide";
        const speed = slide ? 5.4 * (1 - f) ** 1.26 : target;
        const accel = slide ? 33 : speed < this.speed ? 15 : 9;
        const dir = slide ? this.face : a,
          k = 1 - Math.exp(-accel * h);
        this.vx += (Math.sin(dir) * speed - this.vx) * k;
        this.vz += (-Math.cos(dir) * speed - this.vz) * k;
        if (speed > 0.01 && !slide) {
          const turn = angle(dir - this.face);
          this.lean +=
            (clamp(turn, -0.8, 0.8) * this.speed * 0.044 - this.lean) * h * 8;
          this.face = angle(this.face + turn * (1 - Math.exp(-h * 14)));
        } else this.lean *= Math.exp(-h * 8);
        const nx = this.x + this.vx * h,
          nz = this.z + this.vz * h;
        if (!solid(nx, this.y, this.z)) this.x = nx;
        else this.vx = 0;
        if (!solid(this.x, this.y, nz)) this.z = nz;
        else this.vz = 0;
        this.y = height(this.x, this.z);
        this.speed = Math.hypot(this.vx, this.vz);
        if (!slide)
          this.phase +=
            (h * this.speed) /
            (1.55 + 1.75 * clamp((this.speed - 1.72) / 2.5, 0, 1));
      }
      if (this.action && (this.timer -= h) <= 0) {
        if (this.action === "vault") {
          this.z = wallZ + this.direction * 1.41;
          this.y = 0;
        }
        this.action = "";
        this.lockout = 0.21;
      }
    }
  }
}
