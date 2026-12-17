import * as T from "three";
import { V, group, mesh, lit, flare, pi } from "./art";
import { type Wax, windowSeconds } from "./wax";
const ease = (t: number) => T.MathUtils.smoothstep(t, 0, 1);

// All candle wicks and the living flames share a single animated draw.
function combustion(root: T.Group) {
  const clock = { value: 0 };
  const fire = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      uniforms: { clock },
      transparent: true,
      depthWrite: false,
      vertexShader: `
  varying vec2 st;varying float id;
  void main(){
    st=uv;
    id=instanceMatrix[3].x*1.86+instanceMatrix[3].z;
    vec4 center=modelViewMatrix*instanceMatrix[3];
    center.xy+=vec2(position.x*length(instanceMatrix[0].xyz),uv.y*length(instanceMatrix[1].xyz));
    gl_Position=projectionMatrix*center;
  }`,
      fragmentShader: `
  varying vec2 st;varying float id;uniform float clock;
  void main(){
    float y=st.y,t=clock*8.+id;
    float x=st.x-.5+.109*sin(t-6.*y)*y+.052*cos(t*.7-15.*y)*y;
    float width=.23*pow(1.-y,.76)*(.89+.11*cos(17.*y-t))*smoothstep(-.045,.18,y);
    float heat=1.-smoothstep(width*.32,width+.026,abs(x));
    float aura=exp(-abs(x)*7.-y*2.8);
    vec3 c=mix(vec3(1.05,.12,.006),vec3(1.5,.52,.018),heat);
    c=mix(c,vec3(2.5,1.9,.63),smoothstep(.35,.74,heat*(1.-y)));
    float alpha=(heat+aura*.54)*smoothstep(0.,.066,y)*(1.-smoothstep(.71,.99,y));
    gl_FragColor=vec4(c,min(1.,alpha));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
    }),
    12,
  );
  fire.frustumCulled = false;
  root.add(fire);
  const pos = new V(),
    matrix = new T.Matrix4();
  return {
    start(t: number) {
      clock.value = t;
      fire.count = 0;
    },
    emit(bone: T.Object3D, x: number, y: number, z: number, h: number) {
      if (h < 0.015) return;
      pos.set(x, y, z).applyMatrix4(bone.matrixWorld);
      matrix
        .makeScale(
          h * 0.86,
          h * (1 + 0.084 * Math.sin(clock.value * 15 + x * 6)),
          1,
        )
        .setPosition(pos);
      fire.setMatrixAt(fire.count++, matrix);
    },
    finish() {
      fire.instanceMatrix.needsUpdate = true;
    },
  };
}

export function pyre(scene: T.Scene, body: T.Group, glow: T.Texture) {
  const stage = group(scene);
  stage.add(body);
  stage.visible = false;
  const bone = (key: string) => body.getObjectByName(key)!;
  const chest = bone("Ribs"),
    skull = bone("Effigy"),
    skirt = bone("Melt");
  const wax = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.15,
    roughness: 0.56,
  });
  body.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.material.dispose();
      o.material = wax;
    }
  });
  const arms = ["L", "R"].map((key) => ({
    upper: bone("Taper" + key),
    lower: bone("Brazier" + key),
  }));
  const fire = combustion(stage),
    eyes = lit(0xffffcb);
  for (const s of [-1, 1]) {
    mesh(
      skull,
      new T.OctahedronGeometry(0.041, 1),
      eyes,
      s * 0.109,
      0.019,
      0.277,
    ).scale.y = 0.69;
    flare(skull, glow, 0xff4307, s * 0.102, 0.025, 0.302, 0.62, 1.45);
    for (let i = 0; i < 3; i++)
      flare(
        chest,
        glow,
        0xff650b,
        s * (0.56 + i * 0.29),
        1.404 - i * 0.16,
        -0.306,
        1.22,
        0.8,
      );
  }
  const heart = flare(chest, glow, 0xff6108, 0, 0.26, 0.33, 1.82);
  // A fluted veil and brass brow frame each escaped soul. Share the mesh
  // and use vertex colours for the embroidery to keep this to one draw per veil.
  const profile = [
    [0.015, -0.59, 0xf38434],
    [0.185, -0.43, 0x80202a],
    [0.235, -0.396, 0xffbb5e],
    [0.247, -0.375, 0xda6024],
    [0.26, -0.355, 0x4b0a24],
    [0.14, -0.21, 0x230a16],
    [0.165, -0.183, 0xffbd51],
    [0.125, -0.155, 0xff7b23],
    [0.07, -0.092, 0x3b0d19],
  ];
  const veil = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    32,
  );
  const cloth = new T.MeshBasicMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  const points = veil.attributes.position,
    tint = [];
  for (let i = 0; i < points.count; i++) {
    const j = i % profile.length,
      u = (Math.floor(i / profile.length) * pi) / 16;
    const flute = Math.sin(7 * u) * 0.034;
    const length = Math.max(0, -points.getY(i) - 0.22);
    points.setXYZ(
      i,
      points.getX(i) * (1 + flute * 5) + length * 0.39,
      points.getY(i) + flute * length * 7,
      points.getZ(i) - length * 0.69,
    );
    const color = new T.Color(profile[j][2]).multiplyScalar(0.79 + flute * 6);
    tint.push(color.r, color.g, color.b);
  }
  veil.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  const gold = lit(0xffc468);
  const wraiths = Array.from({ length: 3 }, () => {
    const spirit = group(stage);
    const shade = mesh(
      spirit,
      new T.IcosahedronGeometry(0.211, 1),
      lit(0x380b23),
      0,
      0,
      0,
    );
    shade.scale.set(1, 1.21, 0.89);
    const robe = mesh(spirit, veil, cloth);
    mesh(
      spirit,
      new T.OctahedronGeometry(0.058),
      gold,
      0,
      0.154,
      0.161,
    ).scale.y = 1.64;
    for (const s of [-1, 1]) {
      const eye = mesh(
        spirit,
        new T.OctahedronGeometry(0.059, 1),
        eyes,
        0.087 * s,
        0.026,
        0.196,
      );
      eye.scale.set(0.62, 1.22, 0.59);
      eye.rotation.z = -0.22 * s;
    }
    flare(spirit, glow, 0xff3605, 0, 0.1, -0.11, 2.43, 1.27);
    const circle = mesh(
      stage,
      new T.RingGeometry(0.51, 0.539, 36),
      lit(0xffb651),
    );
    circle.rotation.x = -pi / 2;
    return { spirit, circle, robe };
  });
  const embers = new T.InstancedMesh(
    new T.OctahedronGeometry(0.032),
    lit(0xffab29),
    90,
  );
  embers.frustumCulled = false;
  stage.add(embers);
  const piece = new T.Object3D();
  let death = -1;
  function reset() {
    death = -1;
    stage.visible = false;
  }
  function fall() {
    if (stage.visible) death = 0;
  }
  function update(
    dt: number,
    t: number,
    w: Wax,
    visible: boolean,
    enemy: T.Group,
    hurt: number,
    camera: T.Camera,
  ) {
    if (death >= 0) {
      death += dt;
      if (death > 1.44) {
        reset();
        return;
      }
    } else if (!visible) {
      reset();
      return;
    } else {
      body.position.copy(enemy.position);
      body.rotation.y = enemy.rotation.y;
    }
    const u = 1 - w.left / w.span,
      fade = ease(death / 1.31),
      rise = w.phase === "rise" ? ease(u * 3) : 1;
    const split = w.phase === "split",
      scatter = split ? ease((windowSeconds - w.left) / 0.58) : 0;
    const charge = w.phase === "cast" ? ease(u * 1.37) : 0,
      weak = w.phase === "weak" ? ease(w.left / 0.52) : 0;
    const power = rise * (1 - fade) * (1 - scatter);
    stage.visible = true;
    body.scale.setScalar(0.1 + 0.9 * power);
    body.position.y = 0.061 + 0.067 * Math.sin(3.5 * t) + scatter * 1.54;
    body.visible = power > 0.01;
    chest.rotation.set(
      0.098 + 0.34 * weak - 0.24 * charge - 0.24 * hurt + 0.62 * fade,
      0.21 * Math.sin(t * 2.8) + scatter * 4,
      0.11 * Math.sin(2 * t),
    );
    skull.rotation.set(
      -0.19 + 0.49 * weak + 0.18 * Math.sin(3.77 * t),
      0.22 * Math.cos(t * 2.6),
      -0.135 + 0.38 * Math.sin(2.37 * t),
    );
    skirt.rotation.y = 0.22 * Math.cos(t * 2.5) - scatter * 7;
    for (const [i, { upper, lower }] of arms.entries()) {
      const s = i ? 1 : -1;
      upper.rotation.set(
        -0.36 - 0.77 * charge,
        0,
        s *
          (0.61 +
            0.19 * Math.sin(3 * t + i) +
            1.48 * charge +
            0.62 * scatter -
            0.39 * weak),
      );
      lower.rotation.set(
        -0.77 - 0.41 * Math.sin(2 * t + i) - 0.42 * charge,
        0,
        s * 0.4,
      );
    }
    wax.emissive.setRGB(
      0.082 + 0.26 * charge + 0.52 * hurt,
      0.014 + 0.052 * charge,
      0.009,
    );
    heart.material.opacity = power * (0.68 + charge);
    fire.start(t);
    if (body.visible) {
      body.updateMatrixWorld(true);
      fire.emit(skull, 0, 0.676, 0, (0.89 + 0.34 * charge) * power);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++)
          fire.emit(
            chest,
            s * (0.56 + 0.29 * i),
            1.371 - 0.16 * i,
            -0.31,
            power * (0.49 + charge * 0.55),
          );
        fire.emit(
          arms[s === 1 ? 1 : 0].lower,
          0,
          -0.62,
          0.14,
          power * (0.32 + charge * 0.86),
        );
      }
    }

    for (const [i, { spirit, circle, robe }] of wraiths.entries()) {
      const f = w.flames[i];
      circle.visible = spirit.visible = split && !!f?.alive;
      if (!spirit.visible) continue;
      spirit.position.set(f.x, 0.83 + 0.21 * Math.sin(t * 6 + i * 2), f.z);
      spirit.rotation.y = Math.atan2(
        camera.position.x - f.x,
        camera.position.z - f.z,
      );
      spirit.rotation.z = Math.sin(t * 3 + i) * 0.16;
      robe.rotation.z = Math.cos(t * 5 + i) * 0.24;
      spirit.scale.setScalar(scatter);
      circle.position.set(f.x, 0.083, f.z);
      circle.scale.setScalar(0.93 + 0.14 * Math.sin(t * 7 + i));
      spirit.updateMatrixWorld(true);
      fire.emit(spirit, 0, -0.27, -0.079, 1.55 * scatter);
    }
    fire.finish();
    embers.count = 0;
    for (let j = 0; j < 90; j++) {
      const v = (j * 0.137 + t * 0.71) % 1,
        a = j * 2.36 + v * 3.67;
      const r = split
        ? 0.36 + v * 0.23
        : 0.59 + v * 0.68 + charge * 0.79 + fade * 3;
      const point = split ? wraiths[j % 3].spirit : body;
      if (split && !point.visible) continue;
      piece.position.copy(point.position);
      piece.position.x += Math.sin(a) * r;
      piece.position.y += split ? v * 0.85 - 0.22 : v * 2.96;
      piece.position.z += Math.cos(a) * r;
      piece.rotation.set(a, t + j, a * 0.7);
      piece.scale
        .set(0.61, 1.84, 0.56)
        .multiplyScalar(Math.sin(pi * v) * (1 - fade));
      piece.updateMatrix();
      embers.setMatrixAt(embers.count++, piece.matrix);
    }
    embers.instanceMatrix.needsUpdate = true;
  }
  return { reset, fall, update };
}
