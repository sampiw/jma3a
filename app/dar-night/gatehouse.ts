import * as T from "three";
import { mesh, pi } from "./art";

// Bake the pierced screens once. Even the distant galleries use the same map.
export function lattice(lantern = false) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#0d0b18";
  c.fillRect(0, 0, 256, 512);
  c.save();
  if (!lantern) {
    c.beginPath();
    c.moveTo(36, 476);
    c.lineTo(36, 249);
    c.bezierCurveTo(-28, 123, 78, 86, 128, 32);
    c.bezierCurveTo(178, 86, 284, 123, 220, 249);
    c.lineTo(220, 476);
    c.closePath();
    c.shadowColor = "#ed7327";
    c.shadowBlur = 28;
    c.strokeStyle = "#744326";
    c.lineWidth = 15;
    c.stroke();
    c.strokeStyle = "#c38b53";
    c.lineWidth = 3;
    c.stroke();
    c.clip();
  }
  const light = c.createRadialGradient(128, 278, 0, 128, 278, 278);
  light.addColorStop(0, "#fff8ba");
  light.addColorStop(0.4, "#ffb342");
  light.addColorStop(1, lantern ? "#ba4710" : "#4f1721");
  c.fillStyle = light;
  c.fillRect(0, 0, 256, 512);
  c.shadowBlur = 0;
  c.strokeStyle = "#230f16";
  c.lineWidth = lantern ? 4 : 9;
  for (let y = 0; y <= 512; y += 64) {
    for (let x = y % 128; x <= 256; x += 128) {
      c.save();
      c.translate(x, y);
      for (let j = 0; j < 2; j++) {
        c.rotate(pi / 4);
        c.strokeRect(-36, -36, 72, 72);
      }
      c.restore();
    }
  }
  c.restore();
  c.fillStyle = "#24101a";
  for (const y of [12, 29, 458, 478]) c.fillRect(0, y, 256, 7);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  if (lantern) {
    map.wrapS = T.RepeatWrapping;
    map.repeat.x = 5;
  }
  return new T.MeshBasicMaterial({ map });
}

// Reflections follow the viewer. Sample only the two nearest lantern rows instead of adding point lights or a second scene render.
export function causeway(road: T.Group, atlas: T.Texture) {
  const surface = new T.ShaderMaterial({
    uniforms: { atlas: { value: atlas } },
    vertexShader: `
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      uniform sampler2D atlas;
      varying vec3 world;
      vec3 stone(vec2 uv){
        // Preserve the texture footprint across the atlas wrap.
        vec2 span=vec2(.328,.491);
        return textureGrad(atlas,vec2(.669,.004)+abs(fract(.5*uv)*2.-1.)*span,dFdx(uv)*span,dFdy(uv)*span).rgb;
      }
      void main(){
        vec2 uv=world.xz*.28+.37;
        vec3 tile=stone(uv);
        vec2 slope=vec2(stone(uv+vec2(.003,0.)).g,stone(uv+vec2(0.,.003)).g)-tile.g;
        vec3 ray=reflect(normalize(world-cameraPosition),normalize(vec3(slope.x*2.,1.,slope.y*2.)));
        float wet=.06+.74*smoothstep(.065,.205,tile.g+.032*sin(world.z*1.61+world.x*.94));
        vec3 color=tile*vec3(.28,.39,.68)+vec3(.004,.005,.014);
        float moon=pow(max(0.,dot(ray,normalize(vec3(-.1,.29,-1.)))),29.);
        color+=vec3(.074,.19,.36)*wet*moon;
        float row=clamp(15.+8.*floor((world.z-15.)/8.),15.,39.);
        for(int i=0;i<2;i++){
          for(int side=-1;side<=1;side+=2){
            vec3 toLight=vec3(3.56*float(side),2.1,row)-world;
            float hot=pow(max(0.,dot(ray,normalize(toLight))),48.);
            float falloff=1.-smoothstep(4.,8.,abs(toLight.z));
            color+=vec3(1.,.37,.065)*(tile.r*.64+2.8*wet*hot)*min(1.,7./dot(toLight,toLight))*falloff;
          }
          row+=8.;
        }
        vec3 gate=vec3(0.,3.4,16.9)-world;
        color+=vec3(1.,.31,.078)*(tile.r*.97+wet*.6*pow(max(0.,dot(ray,normalize(gate))),16.))*min(1.,22./dot(gate,gate));
        color*=1.-.64*smoothstep(2.6,3.54,abs(world.x));
        color=mix(color,vec3(.015,.033,.072),1.-exp(-pow(length(world-cameraPosition)*.031,2.)));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  mesh(road, new T.PlaneGeometry(7.6, 36), surface, 0, 0.003, 31).rotation.x =
    -pi / 2;
}
// Suspended silk on the outer galleries. Pin the top edge and propagate
// a slower gust down the folds, with a shorter ripple along the hem.
export function standards(parent: T.Group, glow: T.Texture) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 512;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#871432";
  c.fillRect(0, 0, 128, 512);
  c.strokeStyle = "#f9b257";
  c.lineWidth = 4;
  c.strokeRect(7, 7, 114, 498);
  for (let j = 0; j < 7; j++) {
    c.save();
    c.translate(64, 60 + j * 65);
    for (let k = 0; k < 2; k++) {
      c.rotate(Math.PI / 4);
      const r = j === 3 ? 31 : 16;
      c.strokeRect(-r, -r, 2 * r, 2 * r);
    }
    c.restore();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const silk = new T.MeshStandardMaterial({
    map,
    emissiveMap: map,
    emissive: 0x894a35,
    side: T.DoubleSide,
  });
  const banners = [-1, 1].map((side) => {
    const flag = mesh(
      parent,
      new T.PlaneGeometry(1.56, 6.24, 10, 24),
      silk,
      side * 8,
      6.19,
      19.78,
    );
    return flag.geometry;
  });
  const dust = new T.BufferGeometry();
  const motes = new T.BufferAttribute(new Float32Array(156 * 3), 3);
  dust.setAttribute("position", motes);
  const sparks = new T.Points(
    dust,
    new T.PointsMaterial({
      size: 0.114,
      map: glow,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      color: 0xffb658,
    }),
  );
  sparks.frustumCulled = false;
  parent.add(sparks);
  return (t: number) => {
    banners.forEach((geometry, j) => {
      const p = geometry.getAttribute("position");
      for (let i = 0; i < p.count; i++) {
        const u = (i % 11) / 10,
          v = Math.floor(i / 11) / 24;
        const gust = Math.sin(v * 5.8 - t * 2.1 + j * 2 + u * 0.6);
        p.setX(i, (u - 0.5) * 1.56 + v * v * (0.61 + 0.49 * gust));
        p.setY(
          i,
          3.12 -
            v * 6.24 +
            v * v * (0.3 * Math.abs(u - 0.5) + 0.16 * Math.sin(6 * u - t * 3)),
        );
        p.setZ(
          i,
          0.095 * Math.cos(u * 14 + v * 2) +
            v * (0.54 + 0.48 * gust + 0.07 * Math.sin(v * 16 - t * 5)),
        );
      }
      p.needsUpdate = true;
      geometry.computeVertexNormals();
    });
    for (let i = 0; i < motes.count; i++) {
      const phase = (t * (0.08 + 0.014 * (i % 5)) + i * 0.618) % 1;
      motes.setXYZ(
        i,
        (i % 2 ? 1 : -1) * 3.54 +
          phase * (2 + 2 * Math.sin(7 * i)) +
          0.22 * Math.sin(t * 2 + i),
        2 + phase * phase * 5,
        15 + 8 * (Math.floor(i / 2) % 4) + phase * Math.sin(i * 17) * 2,
      );
    }
    motes.needsUpdate = true;
  };
}
