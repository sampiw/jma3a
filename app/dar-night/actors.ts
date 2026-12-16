import * as T from "three";
import {
  V,
  pi,
  tau,
  clamp,
  group,
  mesh,
  ball,
  box,
  cyl,
  line,
  tailor,
  tile,
  solid,
  lit,
  flare,
  batch,
} from "./art";

export function actor(
  parent: T.Scene,
  wardrobe: T.Texture,
  glow: T.Texture,
  spirit = false,
) {
  const root = group(parent),
    hips = group(root, 0, 0.93),
    spine = group(hips),
    head = group(spine, 0, 0.64);
  const cloth = tile(wardrobe, spirit ? 2 : 1),
    leather = tile(wardrobe, 3, 0xbca38e),
    black = solid(0x100f19),
    gold = solid(0xd8a05c, 0.5, 0.35),
    light = lit(spirit ? 0xff6511 : 0x8cfff7);
  const capeMat = tile(wardrobe, spirit ? 2 : 0);
  capeMat.emissiveMap = capeMat.map;
  capeMat.emissive.setHex(spirit ? 0x7e473d : 0xbccce1);
  capeMat.emissiveIntensity = 0.47;
  const body = group(spine);
  tailor(
    body,
    cloth,
    [
      [-0.155, 0.172, 0.128],
      [-0.08, 0.19, 0.141],
      [0.03, 0.168, 0.132],
      [0.135, 0.133, 0.112],
      [0.235, 0.14, 0.111],
      [0.33, 0.185, 0.139, 0.021],
      [0.405, 0.205, 0.15, 0.015],
      [0.47, 0.21, 0.124],
      [0.515, 0.206, 0.103],
      [0.555, 0.11, 0.085],
    ],
    0.024,
  );
  tailor(body, leather, [
    [0.035, 0.174, 0.137],
    [0.095, 0.164, 0.127],
    [0.154, 0.15, 0.122],
  ]);
  for (const y of [0.04, 0.137])
    cyl(
      body,
      gold,
      0,
      y,
      0,
      0.169 - (y - 0.04) * 0.19,
      0.171 - (y - 0.04) * 0.19,
      0.009,
      28,
    ).scale.z = 0.8;
  box(body, gold, 0, 0.091, 0.136, 0.087, 0.066, 0.014).rotation.z = pi / 4;
  for (const s of [-1, 1]) {
    line(body, gold, 0.006, [
      [s * 0.085, 0.54, 0.06],
      [s * 0.12, 0.43, 0.14],
      [s * 0.056, 0.31, 0.165],
      [s * 0.03, 0.15, 0.117],
    ]);
    line(body, gold, 0.004, [
      [s * 0.183, 0.487, 0.071],
      [s * 0.118, 0.35, 0.13],
      [0, 0.26, 0.141],
    ]);
    ball(body, gold, s * 0.18, 0.045, 0, 0.028);
    for (let j = 0; j < 6; j++)
      ball(
        body,
        gold,
        s * (0.02 + j * 0.02),
        0.378 + j * 0.012,
        0.17 - j * 0.004,
        0.011,
        0.016,
        0.01,
      );
  }
  ball(body, light, 0, 0.318, 0.163, 0.018, 0.032, 0.012);
  tailor(
    body,
    cloth,
    [
      [0.446, 0.225, 0.14],
      [0.491, 0.255, 0.153],
      [0.54, 0.2, 0.15],
      [0.575, 0.155, 0.125],
      [0.605, 0.137, 0.123],
    ],
    0.045,
  );
  for (let j = 0; j < 2; j++)
    line(body, gold, 0.005, [
      [-0.224, 0.472 + j * 0.033, 0],
      [-0.132, 0.452 + j * 0.033, -0.14],
      [0, 0.432 + j * 0.033, -0.161],
      [0.132, 0.452 + j * 0.033, -0.14],
      [0.224, 0.472 + j * 0.033, 0],
    ]);
  batch(body);
  const hood = group(head);
  // Recess the sculpted face behind the hood opening.
  tailor(
    hood,
    cloth,
    [
      [-0.135, 0.162, 0.132],
      [-0.065, 0.147, 0.153],
      [0.05, 0.142, 0.165],
      [0.123, 0.131, 0.147],
      [0.163, 0.092, 0.105],
      [0.185, 0.03, 0.046],
      [0.188, 0.002, 0.002],
    ],
    0.028,
    38,
    0.825,
    tau - 0.825,
  );
  ball(hood, black, 0, 0.027, 0, 0.131, 0.152, 0.119);
  tailor(
    hood,
    tile(wardrobe, spirit ? 4 : 5),
    [
      [-0.11, 0.069, 0.103, 0.013],
      [-0.073, 0.106, 0.134, 0.008],
      [-0.027, 0.12, 0.14],
      [0.015, 0.123, 0.146],
      [0.075, 0.125, 0.145],
      [0.128, 0.115, 0.132],
      [0.154, 0.066, 0.102],
    ],
    0,
    32,
    -1.21,
    1.21,
  );
  for (const s of [-1, 1]) {
    line(hood, gold, 0.006, [
      [0, 0.156, 0.118],
      [s * 0.073, 0.134, 0.114],
      [s * 0.098, 0.076, 0.112],
      [s * 0.111, -0.01, 0.108],
      [s * 0.117, -0.11, 0.09],
    ]);
    ball(hood, gold, s * 0.131, -0.028, 0.086, 0.014, 0.041, 0.014);
    if (spirit) ball(hood, light, s * 0.052, 0.069, 0.134, 0.022, 0.007, 0.008);
  }
  if (spirit) {
    for (let j = -7; j <= 7; j++) {
      const a = j * 0.212,
        tip = cyl(
          hood,
          gold,
          Math.sin(a) * 0.174,
          0.198 + 0.038 * Math.cos(a * 3),
          Math.cos(a) * 0.148,
          0.001,
          0.023,
          0.226 + 0.076 * Math.cos(a * 3) + 0.078 * (j % 2 === 0 ? 1 : 0),
          5,
        );
      tip.rotation.z = -a * 0.85;
    }
    cyl(hood, gold, 0, 0.133, 0, 0.155, 0.15, 0.027, 24);
    tailor(
      hood,
      cloth,
      [
        [-0.32, 0.245, 0.201, -0.084],
        [-0.176, 0.18, 0.162, -0.045],
        [0.067, 0.156, 0.158],
        [0.136, 0.148, 0.163],
      ],
      0.107,
      49,
      0.79,
      tau - 0.79,
    );
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++)
        line(hood, gold, 0.0026, [
          [side * 0.124, 0.117, 0.093],
          [side * (0.153 + k * 0.018), -0.121, 0.093],
          [side * (0.131 + k * 0.014), -0.266 - k * 0.042, 0.092],
        ]);
    }
  }
  batch(hood);
  if (spirit)
    for (const s of [-1, 1])
      flare(head, glow, 0xff4411, s * 0.054, 0.067, 0.144, 0.145, 1.4);
  const arms: {
      side: number;
      upper: T.Group;
      arm: T.Group;
      palm: T.Group;
      aura: T.Sprite;
    }[] = [],
    legs: { side: number; hip: T.Group; knee: T.Group; ankle: T.Group }[] = [];
  for (const side of [-1, 1]) {
    const upper = group(spine, side * 0.203, 0.48),
      arm = group(upper, 0, -0.294),
      palm = group(arm, 0, -0.258);
    const sleeve = group(upper);
    tailor(
      sleeve,
      cloth,
      [
        [-0.325, 0.078, 0.077],
        [-0.272, 0.088, 0.08],
        [-0.25, 0.074, 0.067],
        [-0.21, 0.085, 0.082],
        [-0.136, 0.093, 0.098],
        [-0.08, 0.091, 0.095],
        [0.011, 0.08, 0.085],
        [0.05, 0.055, 0.067],
        [0.065, 0.019, 0.022],
      ],
      0.053,
    );
    for (const y of [-0.268, -0.116, -0.097])
      cyl(sleeve, gold, 0, y, 0, 0.094, 0.095, 0.009, 21);
    batch(sleeve);
    const bracer = group(arm);
    tailor(
      bracer,
      leather,
      [
        [-0.274, 0.043, 0.046],
        [-0.191, 0.055, 0.054],
        [-0.115, 0.069, 0.064],
        [-0.026, 0.073, 0.073],
        [0.028, 0.06, 0.063],
      ],
      0.018,
    );
    for (const y of [-0.09, -0.115, -0.229, -0.25])
      cyl(
        bracer,
        gold,
        0,
        y,
        0,
        0.083 + y * 0.116,
        0.084 + y * 0.116,
        0.012,
        18,
      );
    batch(bracer);
    ball(palm, leather, 0, -0.045, 0, 0.036, 0.061, 0.046);
    for (let j = 0; j < 4; j++) {
      const k = spirit ? 1.96 : 1;
      line(palm, spirit ? gold : leather, 0.011, [
        [0, -0.066, (j - 1.5) * 0.02],
        [side * 0.006, -0.118 * k, (j - 1.5) * 0.022 * k],
        [
          -side * (spirit ? 0.08 : 0.025),
          -0.146 * k + 0.015 * Math.abs(j - 1.5),
          (j - 1.5) * 0.028 * k,
        ],
      ]);
    }
    line(palm, leather, 0.014, [
      [0, -0.028, 0.032],
      [-side * 0.021, -0.06, 0.06],
      [-side * 0.038, -0.082, 0.04],
    ]);
    batch(palm);
    const aura = flare(
      palm,
      glow,
      spirit ? 0xff3515 : 0x21fff0,
      0,
      -0.103,
      0.026,
      0.43,
      0.65,
    );
    arms.push({ side, upper, arm, palm, aura });
    if (!spirit) {
      const hip = group(hips, 0.096 * side, 0),
        knee = group(hip, 0, -0.438),
        ankle = group(knee, 0, -0.432);
      const thigh = group(hip);
      tailor(
        thigh,
        black,
        [
          [-0.456, 0.066, 0.073],
          [-0.395, 0.079, 0.081],
          [-0.326, 0.094, 0.097],
          [-0.27, 0.1, 0.11],
          [-0.171, 0.114, 0.12],
          [-0.064, 0.112, 0.12],
          [0.04, 0.077, 0.082],
        ],
        0.044,
      );
      batch(thigh);
      const shin = group(knee);
      tailor(
        shin,
        leather,
        [
          [-0.451, 0.052, 0.067],
          [-0.36, 0.056, 0.065],
          [-0.23, 0.073, 0.078, -0.014],
          [-0.14, 0.076, 0.079, -0.012],
          [-0.076, 0.068, 0.076],
          [-0.053, 0.082, 0.084],
          [0.04, 0.073, 0.077],
        ],
        0.018,
      );
      for (const y of [-0.37, -0.315, -0.09])
        cyl(shin, gold, 0, y, 0, 0.089 + 0.068 * y, 0.091 + 0.068 * y, 0.013);
      batch(shin);
      ball(ankle, leather, 0, -0.012, 0.049, 0.066, 0.068, 0.134);
      ball(ankle, black, 0, -0.057, 0.056, 0.069, 0.026, 0.145);
      batch(ankle);
      legs.push({ side, hip, knee, ankle });
    }
  }
  if (spirit) {
    const skirt = group(hips);
    tailor(
      skirt,
      cloth,
      [
        [-0.91, 0.39, 0.35, -0.157],
        [-0.62, 0.28, 0.256, -0.084],
        [-0.35, 0.237, 0.207, -0.022],
        [-0.106, 0.211, 0.17],
        [0.065, 0.15, 0.124],
      ],
      0.108,
      56,
    );
    for (let j = -3; j <= 3; j++)
      line(skirt, gold, 0.005, [
        [j * 0.017, 0.02, 0.131],
        [j * 0.033, -0.38, 0.205],
        [j * 0.051, -0.89, 0.264],
      ]);
    batch(skirt);
    root.scale.setScalar(1.48);
  }
  // A simulated trailing mantle and two narrow ribbons move independently of the torso.
  const panels = [0, -1, 1].map((side) => {
    const geo = new T.PlaneGeometry(1, 1, 16, 14);
    const o = mesh(spine, geo, side ? cloth : capeMat);
    o.frustumCulled = false;
    return { side, geo };
  });
  let cycle = 0,
    velocity = 0,
    trail = 0;
  function animate(
    t: number,
    dt: number,
    speed: number,
    roll: number,
    cast: number,
    hurt: number,
    charge: number,
    turn: number,
    travel = 0,
  ) {
    velocity = T.MathUtils.damp(velocity, speed, 12, dt);
    trail = T.MathUtils.damp(trail, clamp(turn, -1, 1), 6, dt);
    const run = clamp((velocity - 2.3) / 3.2, 0, 1),
      stride = clamp(velocity / 2, 0, 1);
    cycle += (dt * velocity * tau) / (1.68 + 1.37 * run);
    const dodge = Math.sin(pi * roll),
      extend = Math.sin(pi * cast),
      air = spirit ? 0.11 * Math.sin(t * 2.6) : 0;
    hips.position.y =
      0.945 +
      air +
      0.007 * Math.sin(t * 2.9) +
      stride * (-0.071 - 0.039 * Math.cos(cycle * 2)) -
      0.26 * dodge -
      0.073 * hurt;
    hips.position.x = 0.026 * stride * Math.sin(cycle);
    spine.rotation.x =
      0.02 +
      stride * (0.082 + run * 0.19) +
      dodge * 0.53 -
      hurt * 0.28 -
      extend * 0.15;
    spine.rotation.y =
      -0.2 * Math.sin(cycle) * stride -
      0.55 * extend +
      0.095 * Math.sin(t * 1.6) * (1 - stride);
    spine.rotation.z = -trail * 0.15 - 0.055 * Math.cos(cycle) * stride;
    head.rotation.x = -spine.rotation.x * 0.62 + 0.04 * Math.cos(t * 2);
    head.rotation.y = -spine.rotation.y * 0.65;
    if (spirit) {
      head.rotation.z =
        0.17 * Math.cos(t * 1.22) +
        0.28 * Math.pow(Math.max(0, Math.cos(t * 2)), 14);
      head.rotation.x = 0.16 + 0.17 * Math.cos(t * 1.1) - 0.28 * extend;
      spine.rotation.x = 0.19 - 0.2 * extend - 0.36 * hurt;
      spine.rotation.z = 0.072 * Math.sin(t * 1.4);
      hips.position.y += 0.086;
    }
    for (const { side, hip, knee, ankle } of legs) {
      const phase = cycle + (side < 0 ? pi : 0),
        s = Math.sin(phase);
      const footZ =
        0.036 +
        stride * (0.295 + run * 0.149) * s * Math.cos(travel) +
        side * dodge * 0.31;
      const footX = 0.051 * side + stride * s * 0.302 * Math.sin(travel);
      const lift = Math.max(0, Math.cos(phase));
      const footY =
        0.083 + stride * lift * (0.146 + run * 0.22) * (1 - 0.43 * s);
      const reach = hips.position.y - footY;
      const bend = Math.acos(
        clamp(
          (reach * reach +
            footX * footX +
            footZ * footZ -
            0.438 ** 2 -
            0.432 ** 2) /
            (2 * 0.438 * 0.432),
          -0.999,
          0.997,
        ),
      );
      hip.rotation.order = "ZXY";
      hip.rotation.x =
        -Math.atan2(footZ, Math.hypot(reach, footX)) - 0.5 * bend;
      hip.rotation.z = Math.atan2(footX, reach) + side * 0.12 * dodge;
      knee.rotation.x = bend;
      ankle.rotation.x =
        -hip.rotation.x - bend + lift * stride * (0.49 - 0.57 * s);
      ankle.rotation.y = side * 0.095;
      ankle.rotation.z = -hip.rotation.z;
    }
    for (const { side, upper, arm, palm, aura } of arms) {
      const active = side < 0 ? extend : extend * 0.43;
      upper.rotation.x = spirit
        ? -0.43 - Math.sin(t * 2.8 + side) * 0.24 - extend * 1.35
        : -0.136 +
          side * Math.sin(cycle) * stride * 0.78 -
          active * 1.42 -
          0.75 * charge;
      upper.rotation.z =
        side *
        ((spirit ? 0.81 : 0.145) +
          0.035 * Math.sin(t * 3) +
          dodge * 0.64 +
          0.29 * charge);
      arm.rotation.x =
        -(0.245 + 0.88 * stride + 0.85 * charge) * (1 - active) - 0.3 * active;
      palm.rotation.x = 0.12 + extend * 0.36;
      if (spirit) {
        upper.rotation.order = "ZXY";
        upper.rotation.x =
          -0.52 -
          side * 0.47 -
          0.25 * Math.cos(t * 2.56 + side) -
          extend * 0.84;
        upper.rotation.z =
          side * (0.48 + 0.29 * Math.sin(t * 1.68 + side) + 0.46 * extend);
        arm.rotation.x = -0.63 + 0.42 * Math.sin(t * 2.25 + side);
        arm.rotation.z = -side * 0.34;
        palm.rotation.x = 0.78 + 0.5 * Math.sin(t * 3.4 + side);
      }
      aura.scale.setScalar(
        0.29 + active * 0.72 + charge * 0.65 + 0.028 * Math.sin(t * 15),
      );
      aura.material.opacity = 0.65 + charge * 0.35;
    }
    for (const { side, geo } of panels) {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const q = Math.floor(i / 17) / 14,
          u = (i % 17) / 8 - 1;
        const width = side ? 0.045 : 0.226 + q * 0.128;
        const sway =
          Math.sin(t * 4 - 6 * q + side) * 0.054 * q + trail * q * 0.33;
        const x = u * width + side * (0.171 + 0.19 * q) + sway;
        const y =
          0.512 -
          q * (side ? 1.29 : 1.138) +
          q *
            q *
            (0.092 * Math.abs(u) +
              0.038 * Math.sin(t * 6 + u * 4) +
              0.218 * stride +
              0.23 * dodge);
        const z =
          -0.144 -
          0.044 * q -
          0.5 * q * q * (stride + dodge * 0.46) -
          0.033 * Math.sin(9 * u + 2 * q + t * 2) -
          0.066 * Math.sin(7 * q - 5 * t) * q +
          0.06 * u * u * (1 - q) +
          (side ? -0.052 * q : 0);
        pos.setXYZ(
          i,
          x,
          y -
            (spirit ? q * q * (0.3 + 0.095 * Math.sin(16 * u + t * 0.46)) : 0),
          z,
        );
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    }
  }
  return { root, animate, palm: arms[0].palm };
}
