import * as T from "three";
import { group, mesh, pi } from "./art";

const words = ["ⵜⵉⴼⴰⵡⵜ", "ⴰⵢⵢⵓⵔ"];
// One shared atlas. The last row holds a star and a cross-section of light.
function inscription() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d")!;
  const map = new T.CanvasTexture(canvas);
  const light = c.createLinearGradient(0, 392, 0, 504);
  for (const [u, a] of [
    [0, 0],
    [0.26, 0.09],
    [0.44, 0.32],
    [0.49, 1],
    [0.51, 1],
    [0.56, 0.32],
    [0.74, 0.09],
    [1, 0],
  ])
    light.addColorStop(u, "rgba(255,255,255," + a + ")");
  c.fillStyle = light;
  c.fillRect(128, 392, 384, 112);
  c.fillStyle = c.shadowColor = "white";
  c.shadowBlur = 15;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 10 : 54;
    c.lineTo(64 + r * Math.cos((i * pi) / 4), 448 + r * Math.sin((i * pi) / 4));
  }
  c.fill();
  void new FontFace("DarTifinagh", "url(/dar-night/tifinagh.ttf)")
    .load()
    .then((font) => {
      document.fonts.add(font);
      c.font = "bold 85px DarTifinagh";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.shadowBlur = 10;
      [...words.join("")].forEach((ch, i) =>
        c.fillText(ch, 64 + 128 * (i % 4), 64 + 128 * Math.floor(i / 4)),
      );
      map.needsUpdate = true;
    })
    .catch(() => {
      /* The light and shards can still appear offline. */
    });
  return map;
}

function weave(body: T.Object3D, map: T.Texture, fake: boolean) {
  const root = group(body, 0, 1.24, -0.46);
  root.rotation.order = "YXZ";
  const mat = new T.MeshBasicMaterial({
    map,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexColors: true,
    side: T.DoubleSide,
    toneMapped: false,
    forceSinglePass: true,
  });
  // All four filaments, the script and orbiting sparks share a single draw.
  const steps = 48,
    count = 4 * (steps + 1) * 2 + (words.join("").length + 24) * 4;
  const geo = new T.BufferGeometry();
  const attr = (key: string, n: number) => {
    const a = new T.BufferAttribute(new Float32Array(count * n), n).setUsage(
      T.DynamicDrawUsage,
    );
    geo.setAttribute(key, a);
    return a;
  };
  const pos = attr("position", 3),
    tint = attr("color", 3),
    uv = attr("uv", 2);
  const indices: number[] = [];
  const quad = (i: number) =>
    indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  let k = 0;
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i <= steps; i++) {
      if (i < steps) quad(k);
      uv.setXY(k++, 0.5, 8 / 512);
      uv.setXY(k++, 0.5, 120 / 512);
    }
  }
  for (let i = 0; k < count; i++) {
    const cell = i < words.join("").length ? i : 12;
    quad(k);
    for (let q = 0; q < 4; q++)
      uv.setXY(
        k++,
        ((cell % 4) + (q % 2)) * 0.25,
        1 - (Math.floor(cell / 4) + (q >> 1)) * 0.25,
      );
  }
  geo.setIndex(indices);
  geo.boundingSphere = new T.Sphere(new T.Vector3(), 1.25);
  mesh(root, geo, mat);
  const cyan = new T.Color(fake ? 0xda56ff : 0x53ffe3),
    gold = new T.Color(fake ? 0xff93f8 : 0xffc459);
  let turn = body.rotation.y,
    sway = 0,
    power = 0;
  function vertex(
    x: number,
    y: number,
    z: number,
    color: T.Color,
    gain: number,
  ) {
    pos.setXYZ(k, x, y, z);
    tint.setXYZ(k++, color.r * gain, color.g * gain, color.b * gain);
  }
  function jewel(
    a: number,
    r: number,
    z: number,
    tilt: number,
    w: number,
    h: number,
    color: T.Color,
    gain: number,
  ) {
    const x = r * Math.cos(a),
      y = r * Math.sin(a),
      c = Math.cos(tilt),
      s = Math.sin(tilt);
    for (let j = 0; j < 4; j++) {
      const dx = j % 2 ? w : -w,
        dy = j < 2 ? h : -h;
      vertex(
        x + c * dx - s * dy,
        y + s * dx + c * dy,
        z + dx * 0.22 * Math.sin(a),
        color,
        gain,
      );
    }
  }
  return (
    t: number,
    dt: number,
    strength: number,
    surge: number,
    ready: boolean,
    nearby: number,
  ) => {
    root.visible = strength > 0.02 && body.visible;
    const delta = body.rotation.y - turn;
    turn = body.rotation.y;
    if (!root.visible) {
      sway = power = 0;
      return;
    }
    sway = T.MathUtils.damp(
      T.MathUtils.clamp(sway - Math.sin(delta), -0.52, 0.52),
      0,
      7,
      dt,
    );
    power = T.MathUtils.damp(power, surge, 14, dt);
    const phase = (fake ? -1 : 1) * (t * 0.82 + power * 0.66);
    root.rotation.set(
      -0.2 - 0.56 * (1 - nearby) + 0.07 * Math.sin(t * 1.9),
      pi + sway + 0.14 * Math.sin(t * 1.65),
      -0.18 * sway,
    );
    root.position.set(
      -sway * 0.17,
      1.26 + 0.04 * Math.sin(t * 2.8),
      -0.44 - 0.11 * power,
    );
    root.scale.setScalar(
      (0.87 + 0.13 * power) * (0.65 + 0.35 * strength) * (0.68 + 0.32 * nearby),
    );
    mat.opacity =
      strength *
      (0.68 + 0.32 * nearby) *
      (0.76 + (ready ? 0.14 : 0) + 0.1 * power);
    k = 0;
    for (let j = 0; j < 4; j++) {
      const outer = j < 2;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps,
          taper = Math.sin(pi * u);
        const a = phase + j * pi + (outer ? 0 : 1.1) + u * (fake ? 1.7 : 2.61);
        const wave = Math.sin(2 * a - phase + j * 0.7);
        const z = (outer ? 0.17 : -0.13) * wave + 0.12 * power;
        const radius = (outer ? 0.69 : 0.46) + 0.071 * wave + 0.07 * (u - 0.5);
        const width = (outer ? 0.109 : 0.071) * taper * (1 + power * 0.48);
        const gain = (0.78 + 0.58 * u) * taper;
        for (let side = -1; side <= 1; side += 2) {
          const r = radius + side * width;
          vertex(
            r * Math.cos(a),
            r * Math.sin(a),
            z + side * width * 0.5,
            outer ? cyan : gold,
            gain,
          );
        }
      }
    }
    // Keep the words upright as the strands pass in front of and behind them.
    for (let row = 0; row < 2; row++) {
      const word = words[row],
        sign = row ? -1 : 1;
      for (let i = 0; i < word.length; i++) {
        const tilt = -sign * (i - (word.length - 1) / 2) * 0.395;
        const pulse = Math.cos(tilt * 3 - phase * 3);
        jewel(
          (sign * pi) / 2 + tilt,
          0.57 + 0.024 * pulse,
          0.07 + 0.11 * pulse,
          tilt,
          0.094,
          0.094,
          cyan,
          1.28 + 0.35 * pulse,
        );
      }
    }
    for (let j = 0; j < 24; j++) {
      const a = phase + j * 2.4,
        wave = Math.cos(j * 13 + phase * 3);
      const r = 0.71 + 0.115 * Math.sin(j + phase * 2);
      const size = (j % 6 === 0 ? 0.1 : 0.032) * (0.79 + 0.33 * wave);
      jewel(
        a,
        r,
        0.255 * Math.sin(a * 3 - phase),
        a,
        size * 1.44,
        size * 0.72,
        j % 3 ? cyan : gold,
        fake && j % 6 === 0 ? 0 : 1.36 + wave * 0.55,
      );
    }
    pos.needsUpdate = tint.needsUpdate = true;
  };
}

export function seals(hero: T.Object3D, ally: T.Object3D, copy: T.Object3D) {
  const atlas = inscription();
  const bodies = [hero, ally, copy];
  const rings = bodies.map((body, i) =>
    weave(body, atlas, i === 2),
  );
  let strength = 0;
  return (
    t: number,
    dt: number,
    fight: boolean,
    hidden: boolean,
    charge: number,
    ready: boolean,
    cast: number,
    dash: number,
    guestCast: number,
    zoom: number,
  ) => {
    strength = T.MathUtils.damp(strength, fight ? 1 : 0, 6, dt);
    const nearby = T.MathUtils.smoothstep(zoom, 1.35, 3.15);
    rings.forEach((update, i) => {
      const surge = Math.min(
        1,
        i === 0 ? charge + cast * 1.4 + dash : i === 1 ? guestCast * 2 : 0.3,
      );
      const idle = bodies[i].userData.idleAura ?? 0;
      const tuck = bodies[i].userData.tuck ?? 0;
      update(t, dt, hidden ? 0 : Math.max(strength, idle * .55) * (1 - .83*tuck), surge, ready || i !== 0, nearby);
    });
  };
}
