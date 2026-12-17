import * as T from "three";
import {
  V,
  pi,
  tau,
  solid,
  group,
  tile,
  lit,
  batch,
  mesh,
  flare,
  ball,
  box,
  cyl,
  line,
} from "../art";
export function hall(scene: T.Scene, atlas: T.Texture, glow: T.Texture) {
  scene.background = new T.Color(0x160b28);
  const fog = new T.FogExp2(0x42182b, 0.029);
  scene.fog = fog;
  const room = group(scene),
    gold = solid(0xd99140, 0.44, 0.31),
    cedar = solid(0x492030),
    velvet = tile(atlas, 4),
    light = lit(0xffd185),
    white = lit(0xfff2c9),
    stem = solid(0x14362c);
  const wall = tile(atlas, 0),
    throne = tile(atlas, 1),
    roof = tile(atlas, 2),
    rug = tile(atlas, 3);
  for (const m of [wall, throne, roof, velvet]) {
    if (m !== roof) {
      m.bumpMap = m.map;
      m.bumpScale = m === velvet ? 0.008 : 0.048;
      m.roughnessMap = m.map;
      m.roughness = m === velvet ? 1 : 0.87;
    }
    m.emissiveMap = m.map;
    m.emissive.setHex(0xffb472);
    m.emissiveIntensity = m === throne ? 0.8 : 0.32;
  }
  const roses = [solid(0xc11038), solid(0xffbbb3), solid(0x67071c)];
  let seed = 515;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const glows: T.Sprite[] = [];
  function halo(x: number, y: number, z: number, r: number) {
    glows.push(flare(scene, glow, 0xff9229, x, y, z, r, 0.78));
  }
  function flowers(x: number, y: number, z: number, r: number) {
    for (let j = 0; j < 27; j++) {
      const a = j * 2.4,
        b = r * Math.sqrt(rand()),
        h = 0.16 + rand() * 0.19;
      const p = mesh(
        room,
        new T.IcosahedronGeometry(0.074 + 0.042 * rand(), 1),
        roses[j % 3],
        x + Math.sin(a) * b,
        y + h,
        z + Math.cos(a) * b,
      );
      p.rotation.y = a;
      if (j % 2 === 0)
        mesh(
          room,
          new T.TorusGeometry(0.056, 0.017, 4, 7),
          roses[(j + 2) % 3],
          p.position.x,
          y + h + 0.014,
          p.position.z + 0.055,
        ).rotation.x = -0.48;
      if (j % 2 === 0)
        mesh(
          room,
          new T.OctahedronGeometry(0.114),
          stem,
          p.position.x,
          y + 0.16,
          p.position.z,
        ).scale.y = 1.6;
    }
  }
  for (let k = 0; k < 4; k++) {
    const side = group(room),
      z = k % 2 ? -10.5 : -12.5,
      n = k % 2 ? 5 : 3,
      d = k % 2 ? 5 : 7;
    side.rotation.y = (k * pi) / 2;
    for (let j = 0; j < n; j++) {
      const x = (j - (n - 1) / 2) * d;
      mesh(
        side,
        new T.PlaneGeometry(d + 0.02, 6.75),
        k === 0 && j === 1 ? throne : wall,
        x,
        3.36,
        z,
      );
      box(side, cedar, x, 7.07, z, d, 0.65, 0.4);
      for (const y of [6.43, 6.7, 7.2])
        box(side, gold, x, y, z + 0.23, d, 0.057, 0.15);
      const cx = x - d / 2;
      cyl(side, velvet, cx, 3.24, z + 0.12, 0.23, 0.29, 6.51, 16);
      for (const y of [0.18, 0.47, 3.8, 5.68, 6, 6.23])
        cyl(side, gold, cx, y, z + 0.12, 0.34, 0.32, 0.093, 14);
      for (const offset of [-1, 1]) {
        const pts = Array.from({ length: 11 }, (_, i) => [
          x - d / 2 + (i * d) / 10,
          6.27 - 0.91 * Math.sin((i * pi) / 10) + offset * 0.11,
          z + 0.37 + 0.45 * Math.sin((i * pi) / 10),
        ]);
        line(
          side,
          offset === 1 ? velvet : gold,
          offset === 1 ? 0.224 : 0.022,
          pts,
        );
      }
    }
  }
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      mesh(
        room,
        new T.PlaneGeometry(7.02, 8.35),
        roof,
        i * 7,
        7.35,
        j * 8.33,
      ).rotation.x = pi / 2;
  for (const s of [-1, 1]) {
    for (const z of [-7.7, -2.7, 2.3, 7.3]) {
      const x = s * 9.23;
      cyl(room, velvet, x, 0.54, z, 0.81, 0.91, 1.07, 20);
      cyl(room, gold, x, 1.09, z, 0.86, 0.84, 0.065, 20);
      cyl(room, gold, x, 1.36, z, 0.17, 0.28, 0.5);
      flowers(x, 1.43, z, 0.5);
      for (let j = 0; j < 7; j++) {
        const xx = x + 0.65 * Math.cos(j * 0.898),
          zz = z + 0.65 * Math.sin(j * 0.898);
        cyl(room, white, xx, 1.25, zz, 0.042, 0.048, 0.26, 7);
        ball(room, light, xx, 1.434, zz, 0.037, 0.082, 0.037);
      }
      halo(x, 1.41, z, 2.6);
    }
    for (let j = 0; j < 3; j++) {
      const x = s * (2.45 + j * 0.37),
        z = -10.38 + j * 0.66;
      cyl(room, velvet, x, 0.58, z, 0.19, 0.32, 1.16);
      for (let i = 0; i < 6; i++)
        cyl(
          room,
          gold,
          x,
          0.05 + i * 0.2,
          z,
          0.32 - i * 0.022,
          0.33 - i * 0.022,
          i === 0 ? 0.113 : 0.038,
        );
      flowers(x, 1.14, z, 0.55);
      halo(x, 1.6, z, 2.8);
    }
  }
  for (let j = 0; j < 3; j++) {
    box(
      room,
      rug,
      0,
      0.12 + j * 0.22,
      -11.75 - j * 0.22,
      6.9 - j * 0.64,
      0.22,
      2.54 - j * 0.42,
    );
    box(
      room,
      gold,
      0,
      0.2 + j * 0.22,
      -10.47 - j * 0.43,
      6.93 - j * 0.64,
      0.039,
      0.04,
    );
  }
  for (const z of [-7.4, 0, 7.4]) {
    const y = z === 0 ? 5.28 : 5.06;
    cyl(room, gold, 0, y + 1.1, z, 0.043, 0.043, 2.32);
    for (let k = 0; k < 3; k++) {
      const r = (1.44 - k * 0.46) * (z ? 0.67 : 1),
        h = y - 0.37 * k;
      mesh(
        room,
        new T.TorusGeometry(r, 0.045, 6, 40),
        gold,
        0,
        h,
        z,
      ).rotation.x = pi / 2;
      for (let j = 0; j < 16; j++) {
        const a = (j * pi) / 8,
          x = Math.sin(a) * r,
          zz = z + Math.cos(a) * r;
        if (j % 2 === 0)
          line(room, gold, 0.017, [
            [0, y + 1.22, z],
            [x * 0.84, h + 0.58, zz * 0.84 + z * 0.16],
            [x, h, zz],
          ]);
        cyl(room, light, x, h - 0.13, zz, 0.043, 0.081, 0.3, 6);
        mesh(
          room,
          new T.OctahedronGeometry(0.082),
          white,
          x,
          h - 0.36,
          zz,
        ).scale.y = 1.9;
      }
    }
    halo(0, y - 0.38, z, 4.7);
  }
  for (let k = -3; k <= 3; k++) {
    for (let j = -6; j <= 6; j++) {
      const x = j * 1.56,
        y = 4.75 + 1.42 * Math.pow(j / 6, 2) + 0.2 * Math.abs(k),
        z = 3.55 * k;
      if (j < 6)
        line(room, gold, 0.009, [
          [x, y, z],
          [x + 0.77, y + (0.19 * j) / 6 - 0.09, z],
          [x + 1.56, 4.75 + 1.42 * ((j + 1) / 6) ** 2 + 0.2 * Math.abs(k), z],
        ]);
      ball(room, j % 3 ? light : white, x, y - 0.1, z, 0.052, 0.12, 0.052);
      if (j % 4 === 0) halo(x, y, z, 1.05);
    }
  }
  // inlaid marble picks up pools of reflected candlelight
  const floor = new T.ShaderMaterial({
    uniforms: {
      atlas: { value: atlas },
      night: { value: 0 },
      a: { value: new V() },
      b: { value: new V() },
    },
    vertexShader: `varying vec3 v; void main(){v=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);}`,
    fragmentShader: `uniform sampler2D atlas;uniform float night;uniform vec3 a,b;varying vec3 v;
 void main(){
 vec2 uv=v.xz;
 vec3 eye=normalize(cameraPosition-v);
 vec2 tile=fract(uv*2.);
 vec2 edge=min(tile,1.-tile);
 float grout=smoothstep(.0,.024,min(edge.x,edge.y));
 float fade=1.-smoothstep(2.,9.,distance(v,cameraPosition));
 vec2 st=vec2(.669,.004)+fract(uv/4.)*vec2(.328,.491);
 vec3 c=texture2D(atlas,st).rgb;
 // Subtle view-dependent relief in the mortar. Clamp the offset at grazing angles.
 float h=grout*(.7+.3*c.g);
 st=clamp(st-eye.xz/max(.38,eye.y)*(.0015*(1.-h)*fade),vec2(.669,.004),vec2(.997,.495));
 c=texture2D(atlas,st).rgb*mix(1.,.62+.38*grout,fade);
 vec2 bevel=(1.-smoothstep(vec2(0.),vec2(.029),edge))*sign(tile-.5);
 vec3 n=normalize(vec3(bevel.x*.34*fade,1.,bevel.y*.34*fade));
 if(abs(v.x)<1.84){
 c=texture2D(atlas,vec2(.002,.004)+vec2(v.x/3.68+.5,fract(v.z/4.))*vec2(.328,.491)).rgb;
 n=normalize(vec3(.018*sin(v.x*162.),1.,.014*cos(v.z*123.)));
 }
 vec3 r=reflect(-eye,n);
 vec3 light=vec3(.0);
 for(int s=-1;s<=1;s++)for(int j=-1;j<=1;j++){
 vec3 p=vec3(float(s)*9.,s==0?4.8:1.55,float(j)*7.);
 light+=vec3(1.,.48,.12)*pow(max(0.,dot(normalize(p-v),r)),54.)*.85;
 }
 float shade=exp(-dot(v.xz-a.xz,v.xz-a.xz)*2.7)+exp(-dot(v.xz-b.xz,v.xz-b.xz)*2.7);
 c=(c*mix(vec3(.46,.32,.21),vec3(.17,.13,.24),night)+light*(abs(v.x)<1.84?.095:.19+c.g*.38)*(1.-night*.66))*(1.-.8*min(1.,shade));
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  mesh(scene, new T.PlaneGeometry(22, 26), floor).rotation.x = -pi / 2;
  batch(room);
  const fill = new T.HemisphereLight(0xffe1bc, 0x624068, 1.38),
    rim = new T.DirectionalLight(0xffb065, 2.1);
  rim.position.set(4, 6, -5);
  const candle = new T.PointLight(0xff9642, 52, 13),
    spirit = new T.PointLight(0xff1055, 25, 9);
  candle.position.set(0, 4.6, 0);
  spirit.position.set(0, 2.3, -8);
  const bounce = new T.DirectionalLight(0xb6ddff, 1.18);
  bounce.position.set(2, 4, 7);
  scene.add(fill, rim, candle, spirit, bounce);
  const count = 360,
    petals = new T.InstancedMesh(
      new T.PlaneGeometry(0.076, 0.113),
      new T.MeshBasicMaterial({ side: T.DoubleSide, color: 0xff315a }),
      count,
    );
  petals.frustumCulled = false;
  scene.add(petals);
  const temp = new T.Object3D();
  return (t: number, night: number, a: T.Vector3, b: T.Vector3) => {
    floor.uniforms.a.value.copy(a);
    floor.uniforms.b.value.copy(b);
    floor.uniforms.night.value = night;
    glows.forEach((o, i) => {
      o.material.opacity =
        (0.71 + 0.12 * Math.sin(t * 5 + i)) * (1 - night * 0.77);
    });
    wall.emissiveIntensity = 0.37 - 0.27 * night;
    throne.emissiveIntensity = 0.89 - 0.55 * night;
    fill.intensity = 1.46 - night * 0.73;
    rim.intensity = 1.91 - night * 0.69;
    rim.color.setHex(night > 0.5 ? 0xb6b4ff : 0xffbe72);
    candle.intensity = (1 - night * 0.82) * (62 + Math.sin(t * 4) * 3);
    spirit.intensity = 11 + night * 12;
    fog.density = 0.018 + night * 0.013;
    for (let i = 0; i < count; i++) {
      const s = i * 2.399,
        air = i < 146,
        u = t * 0.14 + i * 0.71;
      temp.position.set(
        8.7 * Math.sin(s) + (air ? 0.51 * Math.cos(u * 5) : 0),
        air ? 6.6 * (1 - (u % 1)) : 0.014,
        10 * Math.sin(s * 3.14) + (air ? 0.61 * Math.sin(u * 4) : 0),
      );
      temp.rotation.set(
        air ? u * 6 : pi / 2,
        air ? s + t : 0,
        s + t * (air ? 0.8 : 0),
      );
      temp.updateMatrix();
      petals.setMatrixAt(i, temp.matrix);
    }
    petals.instanceMatrix.needsUpdate = true;
  };
}
