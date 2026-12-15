import { pots, tables, ground } from "./play";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { cuboid, glow, ink, light, line, mesh, v } from "../midnight/art";
import { type Ink, side, size } from "../midnight/match";

function tiles(scene: T.Scene, ink: Ink) {
  const mask = new T.DataTexture(ink.pixels, size, size, T.RGBAFormat);
  mask.magFilter = T.LinearFilter;
  mask.minFilter = T.LinearFilter;
  mask.needsUpdate = true;
  const mirror = new T.WebGLRenderTarget(360, 640);
  const reflected = new T.PerspectiveCamera(),
    project = new T.Matrix4(),
    forward = v();
  const shader = new T.ShaderMaterial({
    uniforms: {
      mask: { value: mask },
      mirror: { value: mirror.texture },
      project: { value: project },
      clock: { value: 0 },
    },
    vertexShader: `
      varying vec3 pt;
      varying vec4 samplePoint;
      uniform mat4 project;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        pt=world.xyz;
        samplePoint=project*world;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: `
      uniform sampler2D mirror;
      uniform sampler2D mask;
      uniform float clock;
      varying vec3 pt;
      varying vec4 samplePoint;
      float noise(vec2 uv){
        vec3 p=fract(vec3(uv.xyx)*vec3(.1031,.103,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float band(float r,float w){return 1.-smoothstep(w,w+max(.009,fwidth(r)),abs(r));}
      void main(){
        vec2 st=pt.xz/36.+.5;
        vec2 p=pt.xz;
        vec2 raw=texture2D(mask,st).rg;
        float paint=raw.x+raw.y;
        float cyan=smoothstep(.36,.64,raw.x);
        vec2 tile=abs(fract(vec2(p.x+.34*mod(floor(p.y/.45),2.),p.y)/vec2(.68,.45))-.5);
        float grout=smoothstep(.48,.499,max(tile.x,tile.y));
        float grain=noise(floor(p*158.));
        vec2 oct=abs(fract(p/3.)-.5);
        float star=max(max(oct.x,oct.y),.707*(oct.x+oct.y));
        float filigree=band(star-.32,.005)+band(star-.28,.004)+band(star-.16,.007);
        vec3 base=vec3(.027,.023,.081)+grain*.011+vec3(.04,.05,.077)*filigree*.18;
        base*=1.-grout*.65;
        float d=length(p);
        float marks=band(abs(p.x+1.1)-2.52,.019);
        base=mix(base,vec3(.77,.47,.26),marks*.59);
        vec2 wave=vec2(sin(p.x*6.+clock)*cos(p.y*4.3),sin(p.y*14.+clock*1.51+p.x*3.));
        vec2 grad=vec2(dFdx(paint),dFdy(paint));
        vec2 uv=samplePoint.xy/samplePoint.w*.5+.5;
        uv+=wave*.0019+(grain-.5)*.005+.009*grad+grout*.004;
        vec3 reflectColor=texture2D(mirror,uv).rgb;
        reflectColor+=texture2D(mirror,uv+vec2(.001,.006)).rgb*.4;
        vec3 ray=normalize(cameraPosition-pt);
        float fres=pow(1.-ray.y,2.);
        float sheen=pow(.5+.25*wave.x+.25*wave.y,8.);
        vec3 gel=mix(vec3(.89,.012,.095),vec3(.004,.53,.78),cyan);
        gel*=.72+.28*smoothstep(.3,1.,paint)+wave.y*.028;
        vec3 color=mix(base,gel,smoothstep(.24,.68,paint));
        color+=reflectColor*(.22+.57*fres)*(1.-.44*paint);
        color+=vec3(.67,.86,1.)*(.12*sheen+.42*length(grad)*paint);
        color+=.006*grain;
        float edge=1.-smoothstep(0.,2.,min(abs(8.-p.x),abs(-4.-p.x)));
        color*=1.-.48*edge;
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
  const floor = mesh(new T.PlaneGeometry(side, side), shader, scene, 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  let version = -1;
  return {
    mirror,
    mask,
    draw(
      renderer: T.WebGLRenderer,
      cam: T.PerspectiveCamera,
      t: number,
      frame: number,
    ) {
      shader.uniforms.clock.value = t;
      if (version !== ink.version && frame % 2 === 0) {
        mask.needsUpdate = true;
        version = ink.version;
      }
      if (frame % 2 && frame > 1) return;
      const ratio = cam.aspect;
      mirror.setSize(
        Math.round(540 * Math.min(1, ratio)),
        Math.round(540 * Math.min(1, 1 / ratio)),
      );
      reflected.copy(cam);
      reflected.position.y *= -1;
      cam.getWorldDirection(forward);
      forward.y *= -1;
      reflected.up.set(0, -1, 0);
      reflected.lookAt(forward.add(reflected.position));
      reflected.updateMatrixWorld();
      project.multiplyMatrices(
        reflected.projectionMatrix,
        reflected.matrixWorldInverse,
      );
      floor.visible = false;
      renderer.setRenderTarget(mirror);
      renderer.render(scene, reflected);
      renderer.setRenderTarget(null);
      floor.visible = true;
    },
  };
}

export function cafe(
  scene: T.Scene,
  spark: T.Texture,
  inkMap: Ink,
  sky: T.Texture,
  arch: T.Texture,
  atlas: T.Texture,
) {
  const floor = tiles(scene, inkMap);
  sky.colorSpace = arch.colorSpace = T.SRGBColorSpace;
  sky.mapping = T.EquirectangularReflectionMapping;
  scene.environment = sky;
  scene.environmentIntensity = 1.24;
  const dome = new T.Mesh(
    new T.SphereGeometry(250, 44, 24),
    new T.ShaderMaterial({
      uniforms: { sky: { value: sky } },
      depthWrite: false,
      side: T.BackSide,
      vertexShader: `varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 dir;uniform sampler2D sky;
    void main(){
      vec3 d=normalize(dir);
      float az=atan(d.x,-d.z);
      float u=acos(clamp(cos(1.495+az+.49*sin(az)),-1.,1.))/3.14159265;
      float h=.19+asin(d.y)*1.55;
      vec3 c=texture2D(sky,vec2(u,clamp(h,.012,.992))).rgb;
      c=mix(vec3(.012,.007,.063),c,smoothstep(-.22,.124,h));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  dome.renderOrder = -9;
  scene.add(dome);
  scene.add(new T.HemisphereLight(0xbde6ff, 0x954be0, 1.56));
  const key = new T.DirectionalLight(0xffece4, 2.2),
    rim = new T.DirectionalLight(0xff74ae, 2.8);
  key.position.set(-7, 10, 5);
  rim.position.set(5, 4, -9);
  scene.add(key, rim);

  const group = new T.Group();
  const cream = ink(0xdbc4a8),
    navy = ink(0x121439),
    teal = ink(0x036573),
    red = ink(0x931333),
    gold = ink(0xe19b48, 0.3, 0.55),
    leaf = ink(0x07715c),
    green = ink(0x36aa6c),
    bulb = light(0xffe7a1),
    pink = light(0xff3d83),
    cyan = light(0x36dcff);
  const cyl = new T.CylinderGeometry(1, 1, 1, 12),
    dot = new T.SphereGeometry(1, 8, 5);
  const box = (
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => mesh(cuboid, m, group, x, y, z, w, h, d);
  const post = (
    m: T.Material,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
  ) => mesh(cyl, m, group, x, y, z, r, h, r);
  const orb = (m: T.Material, x: number, y: number, z: number, r: number) =>
    mesh(dot, m, group, x, y, z, r);
  function panel(
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    a: number,
  ) {
    mesh(new T.PlaneGeometry(w, h), m, group, x, y, z).rotation.y = a;
  }
  atlas.colorSpace = T.SRGBColorSpace;
  const fronts = [0, 1, 2, 3].map((i) => {
    const texture = atlas.clone();
    texture.repeat.set(0.494, 0.494);
    texture.offset.set(0.003 + 0.5 * (i % 2), 0.003 + (i < 2 ? 0.5 : 0));
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return new T.MeshBasicMaterial({ map: texture });
  });
  const door = new T.MeshBasicMaterial({ map: arch });
  for (let k = 0; k < 6; k++) {
    const z = k * 5.5 - 13.75;
    for (const s of [1, -1]) {
      const x = s > 0 ? 8 : k < 2 ? -10 : -6;
      const face =
        s > 0
          ? fronts[k === 5 ? 1 : 0]
          : [door, fronts[1], fronts[3], door, fronts[1], fronts[3]][k];
      const h = k < 2 && s < 0 ? 4 : 0;
      box(navy, x + s, 6, z, 1.96, 12, 5.5);
      panel(face, x, 2.15 + h, z, 5.5, 4.3, -s * 1.57);
      for (let i = 0; i < (h ? 1 : 2); i++) {
        const y = 4.3 + h + i * 4;
        panel(fronts[2], x, y + 2, z, 5.5, 4, -s * 1.57);
        box(cream, x - s * 0.22, y + 0.025, z, 0.68, 0.19, 5.51);
        box(k % 2 ? pink : cyan, x - s * 0.576, y - 0.01, z, 0.03, 0.035, 5.5);
        box(navy, x - s * 0.55, y + 0.83, z, 0.036, 0.055, 5.5);
        for (let j = -7; j <= 7; j++)
          box(navy, x - s * 0.54, y + 0.44, z + j * 0.36, 0.024, 0.77, 0.024);
        for (let j = 0; j < 16; j++)
          orb(
            j % 3 ? red : leaf,
            x - s * 0.57,
            y + 0.69 + Math.cos(j * 2.39) * 0.24,
            z + Math.sin(j * 2.4) * 0.56 + 1.72,
            0.2,
          );
      }
      box(cream, x - s * 0.035, 2 + h, z - 2.74, 0.36, 4.3, 0.2);
      box(gold, x - s * 0.13, 1 + h, z - 2.74, 0.23, 0.07, 0.25);
    }
  }
  // Striped terrace canopy, brass edge, tiled pillars and globe lanterns.
  for (let j = 0; j < 96; j++) {
    const z = -14 + j * 0.294,
      m = j % 4 === 0 ? cream : red;
    box(m, 4.94, 3.73, z, 6.4, 0.095, 0.3);
    box(m, 1.8, 3.37, z, 0.095, 0.37, 0.3);
  }
  box(gold, 1.8, 3.17, 0, 0.14, 0.045, 28.25);
  for (let z = -14; z <= 14; z += 7) {
    post(teal, 1.8, 1.72, z, 0.126, 3.44);
    for (const y of [0.11, 0.32, 1.15, 2.84, 3.08])
      post(gold, 1.8, y, z, 0.17, 0.095);
    post(navy, 1.8, 0.14, z, 0.18, 0.28);
    for (let i = 0; i < 2; i++) {
      const x = i === 0 ? 1.44 : 6.67;
      post(gold, x, 2.96, z, 0.018, 0.98);
      post(gold, x, 2.6, z, 0.185, 0.45);
      post(bulb, x, 2.6, z, 0.19, 0.33);
      glow(scene, spark, x - 0.14, 2.57, z, 2.6, 0xff8226, 0.55);
    }
  }
  for (const [x, z] of tables) {
    const y = ground(x, z);
    post(navy, x, y + 0.06, z, 0.28, 0.07);
    post(gold, x, y + 0.41, z, 0.057, 0.82);
    post(gold, x, y + 0.81, z, 0.515, 0.08);
    post(teal, x, y + 0.855, z, 0.478, 0.023);
    for (let j = -1; j <= 1; j += 2) {
      const zz = z + j * 0.71;
      post(red, x, y + 0.47, zz, 0.254, 0.081);
      for (let s = -1; s <= 1; s += 2)
        for (let f = -1; f <= 1; f += 2)
          post(gold, x + s * 0.17, y + 0.24, zz + f * 0.17, 0.024, 0.47);
      for (let s = -2; s <= 2; s++)
        post(gold, x + s * 0.102, y + 0.71, zz + j * 0.215, 0.02, 0.46);
      box(red, x, y + 0.89, zz + j * 0.22, 0.45, 0.18, 0.063);
      post(cream, x + j * 0.23, y + 0.89, z, 0.098, 0.025);
      post(gold, x + j * 0.23, y + 0.956, z, 0.047, 0.13);
    }
    post(bulb, x, y + 0.976, z, 0.078, 0.218);
    post(gold, x, y + 1.1, z, 0.085, 0.037);
    glow(scene, spark, x, y + 1, z, 0.9, 0xff9831, 0.54);
  }
  for (const [x, z] of pots) {
    const y = ground(x, z);
    post(teal, x, y + 0.36, z, 0.42, 0.72);
    for (const h of [0.12, 0.59, 0.7]) post(gold, x, y + h, z, 0.434, 0.038);
    const tall = x < 0 && x > -4;
    for (let k = 0; k < 13; k++) {
      const a = k * 2.4;
      orb(
        k % 3 ? red : pink,
        x + 0.32 * Math.cos(a),
        y + 1.24 + 0.14 * Math.sin(k * 3.7),
        z + 0.32 * Math.sin(a),
        0.084,
      );
    }
    if (tall) {
      post(gold, x, 2.7, z, 0.13, 4.2);
      for (let j = 0; j < 14; j++)
        post(bulb, x, 0.9 + j * 0.27, z, 0.139, 0.038);
    }
    for (let j = 0; j < 19; j++) {
      const a = j * 2.4,
        r = 0.29 + (j % 4) * 0.066;
      const o = mesh(
        dot,
        j % 2 ? leaf : green,
        group,
        x + r * Math.sin(a),
        y + 0.97 + 0.17 * Math.cos(j),
        z + r * Math.cos(a),
        0.092,
        0.48,
        0.056,
      );
      o.rotation.set(0.73, a, 0.24, "YXZ");
      if (tall) {
        const f = mesh(
          dot,
          j % 2 ? green : leaf,
          group,
          x + Math.sin(a),
          4.66 + Math.cos(j) * 0.41,
          z + Math.cos(a),
          0.26,
          0.094,
          1.38,
        );
        f.rotation.set(0.34 + 0.41 * Math.sin(j), a, 0.34, "YXZ");
      }
    }
  }
  for (let z = -12; z <= 13; z += 6) {
    let prev = v(-6, 5.5, z);
    for (let i = 1; i <= 25; i++) {
      const x = -6 + i * 0.49,
        y = 5.5 - 1.58 * Math.sin((Math.PI * i) / 25);
      const pt = v(x, y, z);
      line(group, navy, prev, pt, 0.017);
      prev = pt;
      orb(i % 3 ? bulb : i % 2 ? pink : cyan, x, y - 0.09, z, 0.078);
      if (i % 3 === 0)
        glow(
          scene,
          spark,
          x,
          y - 0.1,
          z,
          1.12,
          i % 2 ? 0xff3b87 : 0x16dcff,
          0.6,
        );
    }
  }
  // Stone stair stringer with brass balusters.
  line(group, gold, v(-4.07, 0.95, 5), v(-4.07, 4.95, -3), 0.036);
  line(group, gold, v(-4.07, 4.95, -3), v(-4.07, 4.95, -15.8), 0.036);
  for (let j = 0; j <= 12; j++) {
    const z = 5 - (j * 2) / 3;
    post(gold, -4.07, ground(-4.07, z) + 0.49, z, 0.022, 0.96);
    if (j % 4 === 0) orb(bulb, -4.07, ground(-4.07, z) + 0.98, z, 0.083);
  }
  for (let j = 1; j < 20; j++)
    post(gold, -4.07, 4.47, -3 - j * 0.65, 0.022, 0.96);
  box(navy, -7, 1.97, -9.75, 6, 3.96, 13.5);
  box(cream, -7, 3.96, -9.75, 6, 0.08, 13.5);
  box(gold, -4, 3.9, -9.75, 0.055, 0.1, 13.5);
  for (let i = 0; i < 24; i++) {
    const z = 5 - (i + 0.5) / 3,
      h = (i + 1) / 6;
    box(teal, -5, h * 0.5, z, 2, h, 0.334);
    box(cream, -5, h, z, 2, 0.028, 0.333);
    box(cyan, -5, h - 0.055, z + 0.169, 2, 0.022, 0.014);
  }
  for (const z of [-16, 16]) {
    box(navy, 0, 0.35, z, 22, 0.7, 0.5);
    box(cream, 0, 0.72, z, 22, 0.09, 0.52);
    box(gold, 0, 1.12, z, 22, 0.065, 0.13);
    for (let i = -10; i < 10; i++) post(gold, i, 0.93, z, 0.036, 0.4);
  }
  const batch = new Map<T.Material, T.BufferGeometry[]>();
  for (const child of group.children) {
    const o = child as T.Mesh<T.BufferGeometry, T.Material>;
    o.updateMatrix();
    const arr = batch.get(o.material) ?? [];
    arr.push(o.geometry.clone().applyMatrix4(o.matrix));
    batch.set(o.material, arr);
  }
  for (const [material, parts] of batch) {
    scene.add(new T.Mesh(mergeGeometries(parts), material));
    parts.forEach((p) => p.dispose());
  }
  return floor;
}
