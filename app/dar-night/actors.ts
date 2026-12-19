import * as T from "three";
import { Stride, envelope } from "./motion";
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
  const horns = group(head),
    shoulders = group(spine);
  if (spirit)
    for (const s of [-1, 1]) {
      line(horns, gold, 0.037, [
        [s * 0.12, 0.1, 0],
        [s * 0.35, 0.28, -0.09],
        [s * 0.41, 0.53, -0.06],
        [s * 0.3, 0.68, 0.09],
      ]);
      ball(shoulders, leather, s * 0.235, 0.474, 0, 0.18, 0.14, 0.188);
      for (let i = 0; i < 3; i++)
        cyl(
          shoulders,
          gold,
          s * (0.19 + i * 0.074),
          0.579,
          0.035,
          0.001,
          0.041,
          0.21 - i * 0.034,
          5,
        ).rotation.z = -s * (0.36 + i * 0.37);
    }
  batch(horns);
  batch(shoulders);
  function costume(stage: number) {
    if (!spirit) return;
    horns.visible = stage === 2;
    shoulders.visible = stage === 0;
    root.scale.set(
      stage === 0 ? 1.94 : 1.47,
      stage === 0 ? 1.31 : stage === 2 ? 1.68 : 1.47,
      1.47,
    );
    cloth.color.setHex([0x476892, 0xffe2c8, 0xee305d][stage]);
    capeMat.emissive.setHex([0x3059a4, 0xa14512, 0xd0153a][stage]);
    gold.color.setHex([0x97bfd7, 0xffbf75, 0xbc6984][stage]);
  }
  function phantom() {
    root.traverse((o) => {
      if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial) {
        const m = o.material;
        m.color.setHex(0xad89d8);
        m.emissive.setHex(0x4c2198);
        m.emissiveIntensity = 0.45;
        m.transparent = true;
        m.opacity = 0.65;
        m.side = T.FrontSide;
      }
    });
  }
  const gait = new Stride();
  // These are the same cues used by the combat rig below. The fitted body
  // consumes them after the cinematic adjustments have been applied.
  const motion = {
    hips, spine, head, arms, feet: gait.feet,
    stride: 0, speed: 0, cycle: 0, action: 0, lift: 0, dodge: 0, coil: 0, roll: 0,
    lunge: 0, kneel: 0, across: 0, forward: 1, dashAngle: 0,
  };
  let trail = 0,
    chargeBlend = 0,
    flutter = 0,
    coatPull = 0,
    kneel = 0,
    leanTurn = 0,
    previousYaw = root.rotation.y,
    airSpeed = 0;
  function reset() {
    gait.reset();
    kneel = leanTurn = 0;
    previousYaw = root.rotation.y;
    trail = chargeBlend = flutter = coatPull = airSpeed = 0;
  }
  function animate(
    t: number,
    dt: number,
    roll: number,
    cast: number,
    hurt: number,
    charge: number,
    turn: number,
    combo = 1,
    dashAngle = 0,
    heavy = false,
    ritual = 0,
    wave = 0,
    down = false,
  ) {
    const {
      cycle,
      weight: stride,
      run,
    } = gait.advance(root.position, root.rotation.y, dt, roll);
    const dir = combo % 2 === 0 ? 1 : -1,
      dual = combo === 5 || heavy;
    const sweep =
      !dual && (combo === 3 || combo === 4) ? Math.sin(pi * cast) : 0;
    const rise = envelope(ritual, 0, 0.29, 0.56, 1);
    const dyaw = root.rotation.y - previousYaw;
    previousYaw = root.rotation.y;
    leanTurn = T.MathUtils.damp(
      leanTurn,
      clamp(
        (Math.atan2(Math.sin(dyaw), Math.cos(dyaw)) / Math.max(0.01, dt)) *
          0.11,
        -1,
        1,
      ),
      11,
      dt,
    );
    kneel = T.MathUtils.damp(kneel, down ? 1 : 0, down ? 6 : 9, dt);
    trail = T.MathUtils.damp(
      trail,
      clamp(turn * 0.45 + leanTurn * 0.76, -1, 1),
      8,
      dt,
    );
    chargeBlend = T.MathUtils.damp(
      chargeBlend,
      charge,
      charge > 0 ? 13 : 24,
      dt,
    );
    const dodge = envelope(roll, 0.01, 0.26, 0.71, 1.01);
    const extend = spirit
      ? Math.sin(pi * cast)
      : envelope(cast, 0.115, 0.318, 0.405, 0.91);
    const gather = spirit ? 0 : envelope(cast, 0, 0.12, 0.14, 0.32);
    const recover = spirit ? 0 : envelope(cast, 0.42, 0.64, 0.69, 1);
    // Ease out of the travel pose as the existing action takes over.
    const travel = spirit
      ? 0
      : 1 -
        Math.min(
          1,
          Math.max(
            dodge,
            rise,
            chargeBlend,
            hurt,
            kneel,
            envelope(cast, 0, 0.1, 0.79, 1),
          ),
        );
    const blend = (action: number, locomotion: number) =>
      T.MathUtils.lerp(action, locomotion, travel);
    const armDrive = -Math.cos(cycle - pi * 0.24) * stride;
    const swingPhase = -Math.cos(cycle - 0.21);
    const bob = Math.cos(2 * cycle - pi * 0.76);
    const air = spirit ? 0.11 * Math.sin(t * 2.6) : 0;
    const breath = 0.5 + 0.5 * Math.sin(t * 2.6);
    const thrust = extend * (dual ? 1.32 : 1);
    const coil = chargeBlend + gather * 0.66;
    const bank = dodge * Math.sin(dashAngle);
    // In a walk the pelvis rises over the planted leg. A runner
    // compresses at mid-stance and rises between footfalls.
    const jog = T.MathUtils.smoothstep(gait.speed, 1.75, 3.48);
    const glide = travel * stride * run * Math.max(0, gait.forward) ** 2;
    const height = T.MathUtils.lerp(
      -0.035 - 0.022 * Math.cos(2 * cycle - 0.38),
      -0.052 - (0.035 + 0.005 * run) * Math.cos(2 * cycle - 1.42),
      jog,
    );
    hips.position.y =
      0.932 +
      air +
      0.01 * breath +
      stride * blend(-0.056 - (0.018 + 0.014 * run) * bob, height) -
      0.255 * dodge -
      0.115 * hurt -
      0.068 * coil -
      0.035 * thrust;
    hips.position.x =
      stride *
        blend(
          -0.039 * Math.sin(cycle + 0.54),
          -(0.032 - 0.018 * jog) * Math.sin(cycle + 0.21),
        ) +
      bank * 0.125 +
      0.036 * dir * extend;
    hips.position.z =
      blend(0.042, 0.013) * stride +
      0.074 * thrust -
      0.042 * coil -
      0.091 * hurt;
    spine.rotation.order = "YXZ";
    spine.rotation.x =
      0.042 +
      glide * 0.127 +
      0.028 * breath +
      stride * blend(0.08 + 0.176 * run, 0.024 + 0.141 * run) * gait.forward +
      blend(0.149, 0.071) * gait.lean +
      0.56 * dodge -
      0.49 * hurt +
      0.182 * thrust -
      0.135 * coil -
      0.067 * recover;
    spine.rotation.y =
      blend(-0.19 * armDrive, swingPhase * stride * (0.095 + 0.095 * run)) *
        gait.forward +
      dir * (0.6 * coil - 0.8 * extend + 0.14 * recover) * (dual ? 0.38 : 1) +
      0.071 * Math.sin(t * 1.9) * (1 - stride) +
      0.4 * bank +
      0.13 * gait.across;
    spine.rotation.z =
      -trail * (0.21 + 0.13 * glide) -
      blend(0.071, 0.026) * armDrive -
      blend(0.21, 0.12) * gait.across * stride -
      0.48 * bank +
      dir * (0.18 * thrust - 0.11 * gather) +
      0.17 * hurt;
    head.rotation.x =
      -spine.rotation.x * 0.67 +
      0.033 * Math.cos(t * 2) +
      0.125 * coil -
      0.22 * hurt;
    head.rotation.y = -spine.rotation.y * 0.71 + trail * 0.19;
    head.rotation.z =
      -spine.rotation.z * 0.48 + 0.07 * Math.sin(t * 1.36) * (1 - stride);
    if (!spirit) {
      hips.position.y -= 0.07 * sweep;
      spine.rotation.y += dir * sweep * (0.93 - 2.45 * cast);
      spine.rotation.z += dir * sweep * 0.21;
      spine.rotation.x -= rise * 0.46;
      head.rotation.x -= rise * 0.31;
      hips.position.y +=
        0.55 * rise - 0.13 * envelope(ritual, 0, 0.07, 0.12, 0.25);
      hips.rotation.y =
        ritual > 0 ? tau * envelope(ritual, 0.12, 0.63, 1, 1.1) : 0;
    }
    if (spirit) {
      head.rotation.z =
        0.17 * Math.cos(t * 1.22) +
        0.28 * Math.pow(Math.max(0, Math.cos(t * 2)), 14);
      head.rotation.x = 0.16 + 0.17 * Math.cos(t * 1.1) - 0.28 * extend;
      spine.rotation.x = 0.19 - 0.2 * extend - 0.36 * hurt;
      spine.rotation.z = 0.072 * Math.sin(t * 1.4);
      hips.position.y += 0.086 + (wave === 2 ? 0.19 * extend : 0);
      spine.rotation.y +=
        wave === 0 ? -0.85 * extend : wave === 2 ? extend * 0.52 : 0;
      if (wave === 0) spine.rotation.x += 0.28 * extend;
    }
    // Set the pelvis from the stance foot before solving either knee.
    if (!spirit) {
      for (const foot of gait.feet)
        if (foot.planted && stride > 0.08) {
          const z = foot.z - hips.position.z,
            x = foot.x - hips.position.x;
          hips.position.y = Math.min(
            hips.position.y,
            foot.y + Math.sqrt(Math.max(0.48, 0.867 ** 2 - x * x - z * z)),
          );
        }
      hips.position.y -= 0.398 * kneel;
      spine.rotation.x += 0.52 * kneel;
      head.rotation.x += 0.38 * kneel;
      spine.rotation.z -= 0.14 * kneel;
      spine.rotation.y -= leanTurn * 0.22;
      head.rotation.y += leanTurn * 0.32;
    }
    for (const { side, hip, knee, ankle } of legs) {
      const foot = gait.feet[side === 1 ? 1 : 0];
      const footZ =
        foot.z +
        (side > 0 ? 0.33 : -0.54) * kneel +
        side * dodge * 0.28 * Math.cos(dashAngle) +
        side * dir * (0.16 * thrust - 0.074 * coil) -
        hips.position.z;
      const footX =
        foot.x - hips.position.x + side * (dodge * 0.147 + 0.051 * coil);
      const reach = hips.position.y - foot.y;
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
        -Math.atan2(footZ, Math.hypot(reach, footX)) -
        Math.atan2(0.432 * Math.sin(bend), 0.438 + 0.432 * Math.cos(bend));
      hip.rotation.z = Math.atan2(footX, reach);
      knee.rotation.x = bend;
      ankle.rotation.x = -hip.rotation.x - bend + foot.tilt;
      ankle.rotation.y = side * 0.11 + gait.across * 0.22;
      ankle.rotation.z = -hip.rotation.z;
    }
    for (const { side, upper, arm, palm, aura } of arms) {
      const lead = side === dir || dual,
        active = lead ? extend : 0;
      const wind = lead ? coil : coil * 0.27;
      const pumping = side * armDrive * gait.forward;
      const swing =
        (1 - 0.87 * Math.max(extend, chargeBlend, gather)) * (1 - dodge);
      // Open the elbow behind the hip. Fold it on the forward stroke.
      const drive = side * swingPhase * gait.forward;
      const rest = -0.08 + 0.072 * side * Math.sin(t * 2.2);
      const shoulder =
        0.11 +
        0.28 * jog +
        drive * (0.32 + 0.39 * run) -
        side * swingPhase * gait.across * 0.09;
      const elbow =
        0.37 + 0.76 * jog + 0.15 * run - drive * (0.18 + 0.11 * run);
      upper.rotation.order = "ZXY";
      upper.rotation.x =
        blend(
          rest + pumping * (0.4 + run * 0.29) * swing,
          T.MathUtils.lerp(rest, shoulder, stride),
        ) -
        1.49 * active +
        0.56 * wind +
        0.43 * extend * (lead ? 0 : 1) +
        0.38 * dodge +
        side * bank * 0.63 +
        0.34 * hurt -
        kneel * (side > 0 ? 0.69 : 0.29);
      upper.rotation.z =
        side *
        (0.175 +
          0.055 * breath +
          blend(0.068, -0.015) * stride +
          0.31 * wind +
          dodge * 0.69 +
          active * (dual ? 0.2 : 0.018) +
          recover * 0.12 +
          0.22 * hurt);
      upper.rotation.y = side * (0.15 + 0.26 * wind - 0.26 * active);
      arm.rotation.x =
        -blend(
          0.39 + 0.76 * stride + 0.26 * run - 0.21 * pumping,
          T.MathUtils.lerp(0.39, elbow, stride),
        ) *
          swing -
        1.19 * wind -
        0.16 * active -
        0.32 * dodge -
        0.32 * recover;
      arm.rotation.z = side * (0.079 - 0.37 * wind + 0.12 * active);
      palm.rotation.x =
        0.1 + 0.41 * active - 0.51 * wind + 0.056 * Math.sin(t * 3 + side);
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
        if (wave === 0) upper.rotation.x -= extend * (side > 0 ? 1.18 : 0.32);
        if (wave === 2) upper.rotation.z += side * extend * 0.85;
      } else {
        upper.rotation.z += side * (sweep * (lead ? 1 : 0.39) + rise * 1.79);
        upper.rotation.x += rise * 0.46;
        arm.rotation.x -= rise * 0.71;
        if (combo === 5) upper.rotation.z += side * coil * 0.84;
      }
      // One arm protects the ember. The other draws a long line behind
      // the shoulder. Blend out before the casting or dodge poses take over.
      if (glide > 0) {
        const back = side < 0;
        upper.rotation.x = T.MathUtils.lerp(
          upper.rotation.x,
          back ? 0.79 + 0.27 * drive : -0.24 + 0.32 * drive,
          glide,
        );
        upper.rotation.z += side * glide * (back ? 0.21 : 0.12);
        upper.rotation.y += side * glide * (back ? 0.22 : 0.58);
        arm.rotation.x = T.MathUtils.lerp(
          arm.rotation.x,
          back ? -0.34 + 0.11 * drive : -1.23 + 0.28 * drive,
          glide,
        );
        arm.rotation.z += side * glide * (back ? 0.24 : -0.51);
        palm.rotation.x += glide * 0.31;
      }
      aura.scale.setScalar(
        0.29 +
          (side > 0 ? 0.38 : 0.18) * glide +
          active * 0.72 +
          charge * 0.65 +
          0.028 * Math.sin(t * 15),
      );
      aura.material.opacity = 0.65 + charge * 0.35;
    }
    if (!hips.visible && !spirit) {
      Object.assign(motion, {
        stride, speed: gait.speed, cycle, action: roll ? 0 : 1 - travel, lift: 0.55 * rise,
        dodge, coil, kneel, roll, dashAngle, across: gait.across, forward: gait.forward,
        lunge: dir * (0.16 * thrust - 0.074 * coil),
      });
      return;
    }
    const drive =
      stride * blend(0.77 + 0.23 * run, 0.22 + 0.68 * run) +
      dodge * 0.69 +
      thrust * 0.28;
    airSpeed += (drive - coatPull) * dt * 69;
    airSpeed *= Math.exp(-dt * 9.2);
    coatPull += airSpeed * dt;
    flutter += dt * (4 + stride * 4.5);
    for (const { side, geo } of panels) {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const q = Math.floor(i / 17) / 14,
          u = (i % 17) / 8 - 1;
        const width = side ? 0.045 : 0.226 + q * 0.128;
        const sway =
          Math.sin(flutter - 6 * q + side) * (0.04 + 0.045 * stride) * q +
          trail * q * 0.38 -
          gait.across * coatPull * q * 0.29 +
          dir * extend * q * 0.134;
        const x = u * width + side * (0.171 + 0.19 * q) + sway;
        const y =
          0.512 -
          q * (side ? 1.29 : 1.138) +
          q *
            q *
            (0.092 * Math.abs(u) +
              0.038 * Math.sin(t * 6 + u * 4) +
              0.236 * coatPull +
              glide * (0.23 + 0.059 * Math.sin(t * 9 - q * 4 + u * 2)) +
              0.13 * dodge +
              0.35 * kneel);
        const z =
          -0.144 -
          0.044 * q -
          (0.5 + 0.27 * glide) * q * q * (coatPull + dodge * 0.29) -
          0.033 * Math.sin(9 * u + 2 * q + t * 2) -
          0.066 * Math.sin(7 * q - flutter) * q +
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
  return {
    root,
    motion,
    animate,
    reset,
    costume,
    phantom,
    feet: gait.feet,
    palms: arms.map((a) => a.palm),
    rig: { head, hips, spine, arms, cloth, capeMat, gold, light },
  };
}
