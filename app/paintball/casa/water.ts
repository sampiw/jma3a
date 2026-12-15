import * as T from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { mirrorX, mirrorZ } from "./movement";
export function reflections(scene: T.Scene, atlas: T.Texture) {
  const mirror = new Reflector(new T.PlaneGeometry(3.3, 2.57), {
    textureWidth: 960,
    textureHeight: 720,
    color: 0x888584,
    clipBias: 0.002,
    multisample: 0,
  });
  mirror.position.set(mirrorX, 1.45, mirrorZ);
  mirror.rotation.y = Math.PI / 2;
  scene.add(mirror);
  const floorTex = new T.WebGLRenderTarget(640, 360),
    virtual = new T.PerspectiveCamera(),
    project = new T.Matrix4();
  const shader = new T.ShaderMaterial({
    uniforms: {
      stone: { value: atlas },
      image: { value: floorTex.texture },
      project: { value: project },
      captain: { value: new T.Vector3() },
    },
    vertexShader: `
 varying vec3 pos; varying vec4 ref; uniform mat4 project;
 void main(){vec4 wp=modelMatrix*vec4(position,1.);pos=wp.xyz;ref=project*wp;gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader: `
 varying vec3 pos; varying vec4 ref; uniform sampler2D image,stone; uniform vec3 captain;
 float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.0973,.1099));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 void main(){
 vec2 p=pos.xz;
 vec2 uv=fract(p/vec2(3.3,2.8));
 vec3 cob=texture2D(stone,vec2(.67,.336)+uv*.326).rgb;
 float grain=hash(floor(p*135.))-.5;
 float d=length(p-cameraPosition.xz);
 float f=1.-normalize(cameraPosition-pos).y;
 float pool=smoothstep(-.86,1.6,sin(p.y*2.2)+cos(p.x*2.6)+sin(dot(p,vec2(3.3,3.1)))*.5+grain*.7);
 vec2 q=ref.xy/ref.w*.5+.5+vec2(cob.r*.017,grain*.009+cob.b*.032);
 vec3 lights=texture2D(image,q).rgb*.56+texture2D(image,q+vec2(.001,.007)).rgb*.26+texture2D(image,q-vec2(.002,.006)).rgb*.18;
 vec3 base=cob*vec3(.55,.55,.65)+vec3(.019,.016,.04);
 vec3 outCol=base+lights*(.17+.77*f*f)*(.28+.84*pool);
 float shadow=length((p-captain.xz)*vec2(1.,.78));
 outCol*=1.-.78*(1.-smoothstep(.03,.56,shadow))*(1.-clamp(captain.y,0.,1.));
 outCol*=1.-.64*smoothstep(4.48,6.6,abs(p.x));
 gl_FragColor=vec4(outCol,1.);
 #include <colorspace_fragment>
 }`,
  });
  const floor = new T.Mesh(new T.PlaneGeometry(90, 90), shader);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const drawMirror = mirror.onBeforeRender;
  let update = true;
  mirror.onBeforeRender = function (...args) {
    if (update) drawMirror.apply(this, args);
  };
  return {
    render(
      renderer: T.WebGLRenderer,
      cam: T.PerspectiveCamera,
      hero: T.Vector3,
      frame: number,
      high: boolean,
      near: boolean,
    ) {
      shader.uniforms.captain.value.copy(hero);
      const a = cam.aspect,
        scale = high ? 720 : 344;
      const w = Math.round(scale * Math.min(1, a)),
        h = Math.round(scale * Math.min(1, 1 / a));
      const size = near && high ? 1024 : high ? 640 : 384;
      const mirrorRT = mirror.getRenderTarget();
      if (
        mirrorRT.width !== Math.round(size * Math.min(1, a)) ||
        mirrorRT.height !== Math.round(size * Math.min(1, 1 / a))
      ) {
        mirrorRT.setSize(
          Math.round(size * Math.min(1, a)),
          Math.round(size * Math.min(1, 1 / a)),
        );
        update = true;
      } else
        update =
          frame < 3 || frame % (near ? (high ? 1 : 2) : high ? 3 : 6) === 0;
      if (
        frame < 2 ||
        frame % (high ? 2 : 4) === 0 ||
        floorTex.width !== w ||
        floorTex.height !== h
      ) {
        floorTex.setSize(w, h);
        virtual.copy(cam);
        virtual.position.y *= -1;
        const f = cam.getWorldDirection(new T.Vector3());
        f.y *= -1;
        virtual.up.set(0, -1, 0);
        virtual.lookAt(f.add(virtual.position));
        virtual.updateMatrixWorld();
        project.multiplyMatrices(
          virtual.projectionMatrix,
          virtual.matrixWorldInverse,
        );
        floor.visible = mirror.visible = false;
        renderer.setRenderTarget(floorTex);
        renderer.render(scene, virtual);
        renderer.setRenderTarget(null);
        floor.visible = mirror.visible = true;
      }
      renderer.render(scene, cam);
    },
    dispose() {
      floorTex.dispose();
      mirror.dispose();
    },
  };
}
