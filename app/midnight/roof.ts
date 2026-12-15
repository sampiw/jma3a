import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  ball,
  cuboid,
  glow,
  ink,
  light,
  line,
  mesh,
  palette,
  tau,
  torus,
  v,
} from "./art";
import { type Ink, pots, side, size } from "./match";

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
        vec2 tile=abs(fract(p/1.5)-.5);
        float grout=smoothstep(.48,.499,max(tile.x,tile.y));
        float grain=noise(floor(p*158.));
        vec2 oct=abs(fract(p/3.)-.5);
        float star=max(max(oct.x,oct.y),.707*(oct.x+oct.y));
        float filigree=band(star-.32,.005)+band(star-.28,.004)+band(star-.16,.007);
        vec3 base=vec3(.027,.023,.081)+grain*.011+vec3(.04,.05,.077)*filigree;
        base*=1.-grout*.65;
        float d=length(p);
        float marks=band(d-5.4,.05)+band(d-5.8,.015)+band(p.y,.039)+band(max(abs(p.x),abs(p.y))-16.84,.042);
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
        color+=reflectColor*(.21+.68*fres)*(1.-.44*paint);
        color+=vec3(.67,.86,1.)*(.12*sheen+.42*length(grad)*paint);
        color+=.006*grain;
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

function architecture(scene: T.Scene, spark: T.Texture, arch: T.Texture) {
  const staticGroup = new T.Group();
  scene.add(staticGroup);
  const navy = ink(0x15234e),
    copper = ink(0xffb554, 0.22, 0.8),
    gold = light(0xffbf59),
    warm = light(0xffefb2);
  const mat = new T.MeshBasicMaterial({ map: arch });
  for (let n = 0; n < 4; n++) {
    const g = new T.Group();
    g.rotation.y = (n * Math.PI) / 2;
    staticGroup.add(g);
    mesh(cuboid, navy, g, 0, 0.25, -18.33, 37, 0.62, 0.68);
    mesh(cuboid, copper, g, 0, 0.58, -18.33, 37, 0.12, 0.77);
    mesh(cuboid, gold, g, 0, 0.45, -17.977, 36, 0.048, 0.04);
    const posts = n % 2 ? [-17, -9, 0, 9, 17] : [-17, -11, 11, 17];
    for (const x of posts) {
      const h = Math.abs(x) > 15 ? 8 : n % 2 ? 5.65 : 2.47;
      mesh(cuboid, navy, g, x, h * 0.5, -18.54, 0.56, h, 1);
      for (const y of [0.65, h - 0.28, h])
        mesh(cuboid, copper, g, x, y, -18.54, 0.81, 0.16, 1.14);
      mesh(ball, warm, g, x, h + 0.49, -18.54, 0.31, 0.52, 0.31);
      mesh(new T.ConeGeometry(0.391, 0.46, 8), copper, g, x, h + 1.09, -18.54);
      mesh(cuboid, gold, g, x, h / 2, -18.025, 0.076, h, 0.063);
      glow(g, spark, x, h + 0.45, -18, 4, 0xff8527, 0.93);
    }
    if (n % 2) {
      for (const x of [-13, -4.5, 4.5, 13]) {
        const h = Math.abs(x) > 10 ? 9 : 7;
        mesh(cuboid, navy, g, x, h / 2, -19.49, 8.6, h, 1.8);
        mesh(new T.PlaneGeometry(8.64, h), mat, g, x, h / 2, -18.553);
        mesh(cuboid, copper, g, x, h, -19.19, 8.87, 0.29, 2.02);
        for (const s of [-1, 1])
          glow(g, spark, x + s * 3.42, h * 0.47, -18.09, 3.7, 0xff8534, 0.77);
      }
    }
    for (const s of [-1, 1]) {
      let last: undefined | T.Vector3;
      for (let j = 0; j <= 12; j++) {
        const k = j / 12;
        const a = v(
          s * (17 - 11 * k),
          8.9 - 3.15 * Math.sin(k * Math.PI),
          -17 - 8 * k,
        );
        if (last) line(g, navy, last, a, 0.026);
        last = a;
        mesh(
          ball,
          j % 3 ? warm : gold,
          g,
          a.x,
          a.y - 0.12,
          a.z,
          0.113,
          0.154,
          0.113,
        );
        if (j % 3 === 0)
          glow(g, spark, a.x, a.y - 0.12, a.z, 1.33, 0xff9634, 0.76);
      }
    }
    for (let j = -8; j <= 8; j++) {
      mesh(cuboid, navy, g, j * 2, 0.884, -18.29, 0.13, 0.76, 0.137);
      mesh(ball, warm, g, j * 2, 1.312, -18.29, 0.073);
    }
    mesh(cuboid, copper, g, 0, 1.13, -18.29, 36, 0.054, 0.063);
  }
  // Merge stationary work by material so the ornament costs a handful of draws.
  for (const side of staticGroup.children) {
    side.updateMatrixWorld();
    const batches = new Map<T.Material, T.BufferGeometry[]>();
    const old: T.Mesh[] = [];
    side.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const list = batches.get(o.material) ?? [];
      const geo = o.geometry.clone().applyMatrix4(o.matrix);
      list.push(geo);
      batches.set(o.material, list);
      old.push(o);
    });
    for (const o of old) o.removeFromParent();
    for (const [m, list] of batches) {
      mesh(mergeGeometries(list), m, side, 0, 0, 0);
      for (const g of list) g.dispose();
    }
  }
  return (cam: T.Vector3) => {
    const walls = staticGroup.children;
    walls[0].visible = cam.z > -17.88;
    walls[1].visible = cam.x > -17.88;
    walls[2].visible = cam.z < 17.88;
    walls[3].visible = cam.x < 17.88;
  };
}

function jelly(
  scene: T.Scene,
  spark: T.Texture,
  x: number,
  y: number,
  z: number,
  scale: number,
  c: number,
) {
  const g = new T.Group();
  scene.add(g);
  const color = new T.Color(c);
  const material = new T.ShaderMaterial({
    uniforms: { color: { value: color }, time: { value: 0 } },
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      varying vec3 norm;varying vec3 local;
      void main(){local=position;norm=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      uniform vec3 color;uniform float time;varying vec3 norm;varying vec3 local;
      void main(){
        float rim=pow(1.-abs(normalize(norm).z),2.);
        float a=atan(local.z,local.x);
        float rays=pow(max(0.,cos(a*16.+local.y*.7)),9.);
        float stripe=pow(max(0.,cos(17.*local.y-time*2.)),7.);
        float f=.077+.61*rim+.2*rays+.11*stripe;
        gl_FragColor=vec4(color+.14*rim,f);
        #include <colorspace_fragment>
      }`,
  });
  const dome = mesh(
    new T.SphereGeometry(1, 44, 26, 0, tau, 0, 1.77),
    material,
    g,
    0,
    0,
    0,
    1,
    0.78,
    1,
  );
  const rim = mesh(torus, light(c), g, 0, -0.125, 0, 0.979, 0.979, 0.34);
  rim.rotation.x = Math.PI / 2;
  glow(g, spark, 0, 0.19, 0, 4.6, c, 0.64);
  const ribbon = new T.LineBasicMaterial({
    color: c,
    transparent: true,
    opacity: 0.78,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const points = new T.BufferAttribute(new Float32Array(20 * 24 * 6), 3);
  const geom = new T.BufferGeometry();
  geom.setAttribute("position", points);
  const strings = new T.LineSegments(geom, ribbon);
  strings.frustumCulled = false;
  g.add(strings);
  return (t: number) => {
    g.position.set(
      x + 3 * Math.sin(t * 0.23 + x),
      y + 1.27 * Math.sin(t * 0.65 + z),
      z + 1.4 * Math.sin(t * 0.32 + x),
    );
    g.scale.setScalar(scale);
    g.rotation.z = 0.147 * Math.sin(t * 0.62 + x);
    material.uniforms.time.value = t;
    const width = 0.95 + 0.079 * Math.cos(t * 2.7 + z);
    rim.scale.x = rim.scale.y = width;
    dome.scale.set(width, 1.71 - width, width);
    for (let i = 0; i < 20; i++) {
      const a = (tau * i) / 20;
      for (let j = 0; j <= 24; j++) {
        const h = j / 24,
          k = i * 48 + j * 2;
        const r = (0.91 - h * 0.55) * width;
        const px =
          r * Math.cos(a) +
          0.45 * h * Math.sin(7 * h - 2 * t + a) +
          h * h * 0.43;
        const py = -0.13 - h * (1.24 + (i % 4) * 0.49);
        const pz = r * Math.sin(a) + 0.29 * h * Math.sin(a * 2 + h * 7 + t);
        if (j < 24) points.setXYZ(k, px, py, pz);
        if (j > 0) points.setXYZ(k - 1, px, py, pz);
      }
    }
    points.needsUpdate = true;
  };
}

export function roof(
  scene: T.Scene,
  spark: T.Texture,
  inkMap: Ink,
  sky: T.Texture,
  arch: T.Texture,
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
      float h=.157+asin(d.y)*1.41;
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
  const key = new T.DirectionalLight(0xe3faff, 2.9),
    rim = new T.DirectionalLight(0xff639e, 3.4);
  key.position.set(-7, 10, 5);
  rim.position.set(5, 4, -9);
  scene.add(key, rim);
  const cull = architecture(scene, spark, arch);
  const jellyfish = [
    jelly(scene, spark, -11, 9, -23, 3.19, 0x39dcff),
    jelly(scene, spark, 14, 10.2, -29, 3.97, 0xff459d),
    jelly(scene, spark, -6, 6.3, -33, 1.5, 0xf9a7ff),
    jelly(scene, spark, 5, 11, 27, 3.75, 0x69eaff),
  ];
  const dust = new T.BufferGeometry(),
    pos = new Float32Array(480 * 3);
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] = (Math.random() - 0.5) * 54;
    pos[i + 1] = Math.random() * 21;
    pos[i + 2] = (Math.random() - 0.5) * 54;
  }
  dust.setAttribute("position", new T.BufferAttribute(pos, 3));
  const stars = new T.Points(
    dust,
    new T.PointsMaterial({
      color: 0xffd397,
      size: 0.19,
      map: spark,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  scene.add(stars);
  const jars = pots.map((a, i) => {
    const g = new T.Group();
    scene.add(g);
    g.position.set(a.x, 0, a.z);
    const shell = ink(0xff9622, 0.11, 0.45);
    mesh(new T.OctahedronGeometry(0.79, 2), shell, g, 0, 0, 0, 0.83, 1, 0.83);
    mesh(torus, light(0xffeca3), g, 0, 0, 0, 0.676).rotation.x = Math.PI / 2;
    mesh(torus, light(palette[i % 2]), g, 0, 0.33, 0, 0.62).rotation.x = -1.16;
    mesh(
      new T.CylinderGeometry(0.23, 0.3, 0.24, 14),
      ink(0x442661),
      g,
      0,
      0.78,
      0,
    );
    mesh(ball, light(0xffeba4), g, 0, 0.95, 0, 0.172);
    glow(g, spark, 0, 0, 0, 4, 0xffb000, 0.36);
    return g;
  });
  return {
    floor,
    animate(t: number, timers: number[], cam: T.Vector3) {
      cull(cam);
      for (const move of jellyfish) move(t);
      stars.rotation.y = t * 0.041;
      stars.position.y = Math.sin(t * 0.47);
      jars.forEach((g, i) => {
        g.visible = timers[i] <= 0;
        g.position.y = 1 + 0.109 * Math.sin(t * 2 + i);
        g.rotation.set(
          0.22 * Math.cos(t * 2 + i),
          t * 1.6,
          0.21 * Math.sin(t * 2 + i),
        );
      });
    },
  };
}
