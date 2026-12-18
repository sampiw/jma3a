import * as T from "three";
import {
  V,
  pi,
  group,
  mesh,
  ball,
  box,
  cyl,
  tile,
  solid,
  lit,
  flare,
  batch,
  line,
} from "./art";
import { burn, wick } from "./lamps";
export function court(
  scene: T.Scene,
  atlas: T.Texture,
  wardrobe: T.Texture,
  glow: T.Texture,
  connect?: (stage: T.Group, floor: T.ShaderMaterial) => void,
) {
  scene.background = new T.Color(0x202c4a);
  const fog = (scene.fog = new T.FogExp2(0x263654, 0.038));
  const skyLight = { value: 1 };
  const sky = mesh(
    scene,
    new T.SphereGeometry(97, 48, 28),
    new T.ShaderMaterial({
      uniforms: { skyLight },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
 varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
 varying vec3 v;
 uniform float skyLight;
 float noise2d(vec2 p){return fract(sin(dot(p,vec2(43.1,79.6)))*1234.775);}
 float grid(vec2 p){vec2 i=floor(p);vec2 a=fract(p);a=a*a*(3.-2.*a);return mix(mix(noise2d(i),noise2d(i+vec2(1.,0.)),a.x),mix(noise2d(i+vec2(0.,1.)),noise2d(i+1.),a.x),a.y);}
 void main(){
 float approach=smoothstep(9.,32.,cameraPosition.z);
 vec3 d=normalize(v);float moon=distance(d,normalize(vec3(mix(.22,-.109,approach),.428,-1.)));
 vec2 p=d.xz/(.15+abs(d.y))*3.;
 float n=grid(p)*.45+grid(p*2.5)*.28+grid(p*5.)*.16+grid(p*13.)*.09+grid(p*22.)*.04;
 vec3 col=mix(vec3(.16,.24,.36),vec3(.013,.025,.084),smoothstep(.02,.64,d.y));
 col+=vec3(.37,.42,.6)*pow(max(0.,n-.32),1.4);
 col*=mix(vec3(1.),vec3(.42,.56,.89),approach);
 col+=vec3(.44,.65,.95)*(.5*exp(-moon*6.)+.92*exp(-moon*27.));
 col+=2.*vec3(1.,.95,.8)*(1.-smoothstep(.050,.051,moon))*(.64+grid(d.xy*115.)*.4);
 col*=skyLight*(.95-.75*smoothstep(.5,.78,n));
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
    }),
  );
  const stage = group(scene);
  const plaster = tile(atlas, 3, 0xa0accb),
    tiles = tile(atlas, 4),
    wood = tile(atlas, 2),
    door = tile(atlas, 1),
    arch = tile(atlas, 0),
    rock = tile(atlas, 5);
  arch.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      "#include <map_fragment>",
      "#include <map_fragment>\nif (max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))<.004) discard;",
    );
  };
  const cedar = solid(0x38241f),
    stone = solid(0x756963),
    iron = solid(0x261c21, 0.38),
    brass = solid(0xb67a36, 0.62, 0.35),
    dark = solid(0x060813),
    flame = lit(0xffcb74),
    ember = lit(0xff9239),
    green = solid(0x244037);
  const dim = { value: 0 },
    pools: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[] = [];
  if (connect) {
    wick(flame, dim);
    wick(ember, dim);
  }
  const glows: T.Sprite[] = [],
    banners: T.Mesh<T.PlaneGeometry>[] = [];
  const cloth = tile(wardrobe, 2),
    lamps: T.Vector2[] = [];
  function wall(
    g: T.Group,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
  ) {
    return mesh(g, new T.PlaneGeometry(w, h), m, x, y, z);
  }
  for (let side = 0; side < 4; side++) {
    const g = group(stage);
    g.rotation.y = (side * pi) / 2;
    const width = side % 2 ? 26 : 22,
      z = side % 2 ? -11 : -13,
      n = side % 2 ? 7 : 5,
      span = width / n;
    const level = side === 0 ? 7.65 : 8.3;
    if (connect && side % 2 === 0) {
      for (const s of [-1, 1]) box(g, dark, s * 6.6, 3.8, z - 1, 9, 8.6, 0.2);
      box(g, dark, 0, 6.5, z - 1, 4.4, 3.1, 0.2);
    } else box(g, dark, 0, 4, z - 1, width + 0.5, 8, 0.2);
    for (let j = 0; j < n; j++) {
      const x = (j - (n - 1) / 2) * span,
        gate = j === (n - 1) / 2 && side === 0;
      if (connect && side % 2 === 0 && j === (n - 1) / 2) {
        for (const s of [-1, 1]) {
          box(g, brass, x + s * 2.14, 2.43, z, 0.095, 4.88, 0.24);
          box(g, wood, x + s * 2.03, 2.45, z - 0.14, 0.15, 4.96, 0.26);
        }
        box(g, brass, x, 4.76, z, 4.32, 0.08, 0.21);
      } else {
        wall(g, gate ? door : arch, x, 2.54, z, span + 0.015, 5.08);
        if (gate) {
          for (const s of [-1, 1]) {
            box(g, brass, s * 0.45, 2.05, z + 0.04, 0.12, 0.2, 0.11);
            mesh(
              g,
              new T.TorusGeometry(0.153, 0.027, 6, 20),
              brass,
              s * 0.45,
              1.94,
              z + 0.116,
            );
          }
          for (let j = 0; j < 4; j++)
            box(
              g,
              rock,
              0,
              0.057 + j * 0.111,
              z + 0.28 * (4 - j),
              4.9 - j * 0.12,
              0.117,
              0.57,
            );
        } else {
          wall(g, wood, x, 1.98, z - 0.53, span * 0.74, 3.97);
          wall(g, tiles, x, 0.575, z - 0.48, span, 0.99);
          for (const s of [-1, 1]) {
            box(
              g,
              cedar,
              x + s * span * 0.29,
              1.98,
              z - 0.435,
              0.13,
              3.97,
              0.13,
            );
            for (let k = 0; k < 5; k++)
              box(
                g,
                ember,
                x + s * (0.2 + k * 0.094),
                3.21,
                z - 0.466,
                0.019,
                0.43,
                0.048,
              );
            for (let k = 0; k < 5; k++)
              box(
                g,
                cedar,
                x + s * 0.391,
                3.03 + k * 0.091,
                z - 0.419,
                0.52,
                0.027,
                0.025,
              );
          }
        }
      }
      wall(
        g,
        plaster,
        x,
        (level + 4.95) / 2,
        z - 0.13,
        span + 0.014,
        level - 4.9,
      );
      wall(g, wood, x, 6.15, z - 0.033, span * 0.78, 2.09);
      for (let k = 0; k < 9; k++)
        box(
          g,
          cedar,
          x + (k - 4) * span * 0.087,
          6.16,
          z + 0.021,
          0.044,
          2.08,
          0.096,
        );
      box(g, stone, x, 5.2, z + 0.072, span, 0.15, 0.38);
      box(g, cedar, x, 7.26, z + 0.163, span, 0.2, 0.47);
      for (let k = -2; k <= 2; k++)
        box(g, stone, x + k * span * 0.19, level + 0.155, z, 0.29, 0.4, 0.36);
      const ax = x - span / 2;
      box(g, plaster, ax, 3.63, z + 0.055, 0.46, 7.25, 0.52);
      box(g, tiles, ax, 0.71, z + 0.108, 0.67, 1.42, 0.75);
      for (const y of [0.1, 1.46, 3.77, 4.09, 5.03, 7.36])
        box(g, stone, ax, y, z + 0.127, 0.78, 0.132, 0.8);
      for (const y of [1.56, 3.67, 4.205])
        box(g, brass, ax, y, z + 0.135, 0.62, 0.051, 0.67);
      if ((j + side) % 2 === 0 || (side === 0 && j === 3)) {
        const a = group(g, ax, 2.88, z + 0.81);
        box(a, iron, 0, 0.65, -0.27, 0.06, 0.06, 0.55);
        cyl(a, iron, 0, 0.457, 0, 0.018, 0.018, 0.42);
        cyl(a, brass, 0, 0.302, 0, 0.03, 0.201, 0.225, 8);
        cyl(a, flame, 0, 0, 0, 0.153, 0.125, 0.43, 8);
        cyl(a, brass, 0, -0.292, 0, 0.174, 0.027, 0.192, 8);
        for (let k = 0; k < 8; k++)
          cyl(
            a,
            iron,
            0.152 * Math.sin((k * pi) / 4),
            0,
            0.152 * Math.cos((k * pi) / 4),
            0.018,
            0.012,
            0.45,
            5,
          );
        const pt = a.localToWorld(new V(0, 0, 0.13));
        glows.push(flare(scene, glow, 0xff8732, pt.x, pt.y, pt.z, 2.8, 0.84));
        lamps.push(new T.Vector2(pt.x, pt.z));
        const pool = mesh(
          scene,
          new T.PlaneGeometry(3.4, 5),
          new T.MeshBasicMaterial({
            map: glow,
            color: 0xff7724,
            transparent: true,
            blending: T.AdditiveBlending,
            depthWrite: false,
            opacity: 0.52,
          }),
        );
        pools.push(pool as T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>);
        pool.position.copy(pt);
        pool.rotation.y = g.rotation.y;
        pool.translateZ(-0.43);
      }
      if (j % 2 === 1 && Math.abs(ax) > 2.4) {
        const banner = mesh(
          scene,
          new T.PlaneGeometry(1.13, 3.43, 8, 19),
          cloth,
        );
        banner.position.copy(g.localToWorld(new V(ax, 5.6, z + 0.62)));
        banner.rotation.y = g.rotation.y;
        banners.push(banner);
      }
    }
    for (const h of connect && side % 2 === 0
      ? [4.94, level]
      : [0.04, 4.94, level])
      box(g, cedar, 0, h, z + 0.052, width, 0.172, 0.59);
    for (let k = 0; k < 88; k++)
      box(g, cedar, width * (k / 88 - 0.5), 4.82, z + 0.22, 0.103, 0.207, 0.49);
  }
  for (const [x, z, h] of [
    [-9, -18, 14],
    [14, -22, 11],
    [-19, -8, 17],
    [19, 10, 15],
    [-12, 21, 15],
    [8, 19, 12],
  ]) {
    if (connect && z > 16) continue;
    const b = group(stage, x, 0, z);
    box(b, plaster, 0, h / 2, 0, 3, h, 3);
    for (let k = -1; k < 2; k++) {
      box(b, dark, k * 0.74, h - 1.42, 1.507, 0.49, 1.55, 0.064);
      box(b, ember, k * 0.74, h - 1.45, 1.55, 0.09, 0.9, 0.015);
    }
    box(b, stone, 0, h, 0, 3.4, 0.35, 3.4);
    box(b, plaster, 0, h + 0.79, 0, 1.8, 1.6, 1.8);
    cyl(b, green, 0, h + 2.28, 0, 0.06, 1.4, 1.65, 4).rotation.y = pi / 4;
    cyl(b, brass, 0, h + 3.49, 0, 0.028, 0.06, 1.05);
    ball(b, brass, 0, h + 3.42, 0, 0.154);
  }
  let rnd = 834;
  const random = () => (rnd = Math.imul(rnd, 16807) >>> 0) / 4294967296;
  // Build tangled overgrowth as a single low-poly layer.
  const wine = solid(0x731329),
    moss = solid(0x253e22);
  for (let j = 0; j < 46; j++) {
    const g = group(stage);
    g.rotation.y = ((j % 4) * pi) / 2;
    const x = (random() - 0.5) * 19,
      z = j % 2 ? -10.41 : -12.47,
      h = 5.12 + random() * 2.4;
    const l = 0.65 + random() * 2.57;
    const points = [];
    for (let k = 0; k <= 10; k++) {
      const u = k / 10,
        dx = x + 0.143 * Math.sin(j + 9 * u),
        y = h - u * l,
        dz = z + 0.13 * Math.cos(j + u * 9);
      points.push([dx, y, dz]);
      const leaf = mesh(
        g,
        new T.OctahedronGeometry(1, 0),
        k % 5 === 1 ? wine : moss,
        dx + (k % 2 ? 0.09 : -0.09),
        y,
        dz + 0.09,
      );
      leaf.scale.set(0.116, 0.183, 0.058);
      leaf.rotation.set(0.3, random(), random() * 2 - 1);
    }
    line(g, moss, 0.023, points);
  }
  for (let j = 0; j < 174; j++) {
    const r = 0.025 + random() * 0.044;
    const leaf = mesh(
      stage,
      new T.OctahedronGeometry(1),
      j % 3 ? wine : cedar,
      (random() - 0.5) * 19,
      0.019,
      (random() - 0.5) * 22,
    );
    leaf.scale.set(r, 0.009, r * 1.7);
    leaf.rotation.y = j * 7.23;
  }
  for (const s of [-1, 1]) {
    for (const z of [-10, -5, 0, 5, 10]) {
      const x = 9.56 * s;
      cyl(stage, rock, x, 0.365, z, 0.36, 0.249, 0.73, 9);
      cyl(stage, brass, x, 0.738, z, 0.405, 0.401, 0.077);
      for (let j = 0; j < 19; j++) {
        const a = j * 2.4,
          r = 0.42 + random() * 0.58;
        const leaf = ball(
          stage,
          green,
          x + Math.sin(a) * r * 0.39,
          0.88 + r * 0.43,
          z + Math.cos(a) * r * 0.39,
          0.094,
          0.46 * r,
          0.046,
        );
        leaf.rotation.order = "YXZ";
        leaf.rotation.y = a;
        leaf.rotation.x = r;
      }
    }
    for (const x of [2.73, 6.94]) {
      for (let j = 0; j < 13; j++) {
        const px = s * x + (random() - 0.5) * 0.82,
          z = -11.34 + random() * 0.55,
          h = 0.11 + random() * 0.26;
        cyl(stage, stone, px, h / 2, z, 0.045, 0.054, h, 8);
        ball(stage, flame, px, h + 0.053, z, 0.023, 0.062, 0.024);
      }
      glows.push(flare(scene, glow, 0xff6f13, s * x, 0.35, -10.87, 2, 0.9));
    }
    for (let j = 0; j < 34; j++) {
      const x = (8 + random() * 1.9) * s,
        z = random() * 21 - 10.5,
        r = random() * 0.16;
      box(stage, stone, x, r * 0.31, z, r * 1.8, r, r).rotation.y = z;
    }
  }
  for (const r of [2.96, 3.1, 3.42, 3.47])
    mesh(
      stage,
      new T.RingGeometry(r, r + 0.032, 80),
      brass,
      0,
      0.013,
      0,
    ).rotation.x = -pi / 2;
  for (let k = 0; k < 16; k++) {
    const wedge = group(stage);
    wedge.rotation.y = (k * pi) / 8;
    box(wedge, brass, 0, 0.012, 3.27, 0.115, 0.012, 0.115).rotation.y = pi / 4;
    for (const s of [-1, 1])
      line(wedge, brass, 0.018, [
        [0, 0.018, 2.87],
        [s * 0.26, 0.018, 1.49],
        [s * 0.35, 0.018, 0.52],
      ]);
  }
  batch(stage);

  const strength = new Float32Array(lamps.length).fill(1);
  const floor = new T.ShaderMaterial({
    uniforms: {
      atlas: { value: atlas },
      hero: { value: new V() },
      enemy: { value: new V() },
      beat: { value: 0 },
      lamps: { value: lamps },
      dim,
      strength: { value: strength },
    },
    vertexShader: `varying vec3 v;void main(){v=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);}`,
    fragmentShader: `uniform sampler2D atlas;uniform vec3 hero,enemy;uniform float beat;varying vec3 v;
 uniform vec2 lamps[${lamps.length}]; uniform float dim;uniform float strength[${lamps.length}];
 vec3 rock(vec2 uv){vec2 span=vec2(.328,.491);return textureGrad(atlas,vec2(.669,.004)+fract(uv)*span,dFdx(uv)*span,dFdy(uv)*span).rgb;}
 void main(){
 vec2 uv=v.xz*.305;vec3 t=rock(uv);float h=t.g;
 vec2 grad=vec2(rock(uv+vec2(.003,0.)).g-h,rock(uv+vec2(0.,.003)).g-h);
 vec3 n=normalize(vec3(grad.x*1.7,1.,grad.y*1.7));
 vec3 view=normalize(cameraPosition-v),r=reflect(-view,n);
 float water=smoothstep(.02,.16,h+.04*sin(v.x*2.+v.z*.21));
 vec3 col=t*vec3(.39,.53,.88)*.63+vec3(.003,.005,.012);
 col+=vec3(.19,.39,.58)*pow(max(0.,dot(r,normalize(vec3(.19,.32,-1.)))),32.)*(.12+.83*water);
 vec2 dh=v.xz-hero.xz,de=v.xz-enemy.xz;
 col+=vec3(.018,.29,.27)*exp(-dot(dh,dh)*.65)*(.27+water)*(.45+beat);
 col+=vec3(.49,.032,.006)*exp(-dot(de,de)*.34)*(.34+water);
 for(int i=0;i<${lamps.length};i++){vec3 toLamp=vec3(lamps[i].x,2.8,lamps[i].y+40.*floor(v.z/40.+.5))-v;float d2=dot(toLamp,toLamp);
 float hot=pow(max(0.,dot(r,normalize(toLamp))),50.);col+=strength[i]*vec3(1.,.36,.095)*(t.r*12./d2*exp(-d2*.024)+hot*(.035+water*.82)*min(1.,50./d2));}
 col=mix(col,vec3(.015,.033,.072),1.-exp(-pow(length(v-cameraPosition)*.033,2.)));
 col*=mix(vec3(1.),vec3(.34,.51,.82),dim);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  if (connect) connect(stage, floor);
  else mesh(scene, new T.PlaneGeometry(24, 28), floor).rotation.x = -pi / 2;
  const moon = new T.DirectionalLight(0xc1dcff, 2.12);
  moon.position.set(4, 9, -8);
  const fill = new T.HemisphereLight(0xaccbff, 0x807080, 1.28);
  scene.add(moon, fill);
  const lantern = new T.PointLight(0xff953d, 47, 11, 1.7);
  lantern.position.set(0, 3.42, -10.2);
  const accent = new T.PointLight(0x55e1ef, 5.1, 4.5, 1.9),
    haunt = new T.PointLight(0xff4617, 8, 6, 1.7);
  scene.add(lantern, accent, haunt);
  const shadowMat = new T.MeshBasicMaterial({
    map: glow,
    transparent: true,
    color: 0x000003,
    opacity: 1,
    depthWrite: false,
  });
  const shade = [0, 1, 2].map(() => {
    const o = mesh(scene, new T.PlaneGeometry(2.4, 1.86), shadowMat);
    o.rotation.x = -pi / 2;
    return o;
  });
  const dust = new T.BufferGeometry(),
    pts = new Float32Array(510 * 3);
  for (let i = 0; i < pts.length; i += 3) {
    pts[i] = random() * 20 - 10;
    pts[i + 1] = random() * 7;
    pts[i + 2] = random() * 22 - 11;
  }
  dust.setAttribute("position", new T.BufferAttribute(pts, 3));
  const motes = new T.Points(
    dust,
    new T.PointsMaterial({
      color: 0xffbb5f,
      size: 0.061,
      map: glow,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  scene.add(motes);
  const haze = Array.from({ length: 18 }, (_, j) =>
    flare(
      scene,
      glow,
      0x83bee6,
      Math.sin(j * 7.3) * 8,
      0.23 + random() * 0.45,
      random() * 21 - 10,
      7,
      0.096,
    ),
  );
  return (
    t: number,
    hero: T.Vector3,
    enemy: T.Vector3,
    active: boolean,
    power: number,
    panic: number,
    wave = 1,
    tint = "#55e1ef",
    dark = 0,
    partner?: T.Vector3,
  ) => {
    dim.value = dark;
    skyLight.value = 1 - 0.988 * dark;
    moon.intensity = 2.12 * (1 - dark * 0.59);
    fill.intensity = 1.28 * (1 - dark * 0.835);
    const dz = connect ? Math.min(0, 40 * Math.round(hero.z / 40)) : 0;
    if (connect) {
      const outside = T.MathUtils.smoothstep(hero.z, 10, 17);
      lantern.position.z = dz - 10.2 + outside * 27.1;
      for (const o of [...banners, ...glows, ...haze]) {
        o.userData.homeZ ??= o.position.z;
        o.position.z = o.userData.homeZ + dz;
      }
    }
    sky.position.copy(hero);
    motes.position.set(
      0.6 * Math.sin(t * 0.35),
      Math.cos(t * 0.44) * 0.58,
      dz + 0.5 * Math.sin(t * 0.52),
    );
    glows.forEach((s, i) => {
      // The closed cedar gate occludes the courtyard's transparent lights.
      s.visible = !connect || hero.z < 21;
      if (i < pools.length) pools[i].visible = s.visible;
      const f = burn(s.position.x, s.position.z, dark);
      if (i < lamps.length) {
        strength[i] = f;
        pools[i].material.opacity = 0.52 * f;
      }
      s.material.opacity =
        f *
        (0.83 +
          0.095 * Math.sin(8 * t + i * 1.6) +
          0.048 * Math.sin(23 * t + i));
    });
    haze.forEach((h, j) => {
      h.visible = !connect || hero.z < 21;
      h.position.x = Math.sin(t * 0.21 + j * 7.3) * 8;
      h.scale.set(11, 2.8, 1);
    });
    for (const b of banners) {
      const a = b.geometry.attributes.position;
      for (let k = 0; k < a.count; k++)
        a.setZ(
          k,
          0.08 * Math.cos((k % 9) * 1.86) +
            Math.floor(k / 9) * 0.012 * Math.sin(k * 0.042 + t * 1.78),
        );
      a.needsUpdate = true;
    }
    lantern.intensity =
      (48 + 2 * Math.sin(t * 17) + panic * 28) * burn(0, -10.2, dark);
    lantern.color.setHex(panic > 0 ? 0xff3b19 : 0xff9c4c);
    accent.position.copy(hero).add(new V(0.75, 1.49, 0.62));
    accent.intensity = 1.72 + power * 12 + dark * 1.62;
    accent.color.set(tint);
    haunt.color.setHex([0x7299ed, 0xff4617, 0xed1848][wave]);
    haunt.position.copy(enemy).y = 2;
    if (dark > 0) {
      const azimuth = Math.atan2(hero.x - enemy.x, hero.z - enemy.z) + 0.84;
      haunt.color.setHex(0x79bcff);
      haunt.position.x += Math.sin(azimuth) * 2.12 * dark;
      haunt.position.z += Math.cos(azimuth) * 2.12 * dark;
      haunt.position.y += 0.68 * dark;
    }
    haunt.intensity = active
      ? (15 + Math.sin(t * 8) * 2) * (1 - 0.31 * dark)
      : 0;
    shade[2].visible = !!partner;
    if (partner) shade[2].position.copy(partner).y = 0.034;
    shade[0].position.copy(hero);
    shade[0].position.y = 0.034;
    shade[1].visible = active;
    shade[1].position.copy(enemy);
    shade[1].position.y = 0.034;
    floor.uniforms.hero.value.copy(hero);
    floor.uniforms.enemy.value.copy(enemy);
    if (!active) floor.uniforms.enemy.value.x = 99;
    floor.uniforms.beat.value = power;
    fog.density = 0.031 - 0.01 * T.MathUtils.smoothstep(hero.z, 15, 38) + panic * 0.014 + dark * 0.014;
    fog.color.setHex(0x263654).multiplyScalar(1 - 0.78 * dark);
  };
}
