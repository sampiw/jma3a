import * as T from "three";

// The dash uses the preceding pose as a silhouette. Sample the skinned
// surfaces once at departure, then advect those samples on the GPU.
export function shadowStep(root: T.Group, model: T.Object3D, reduced: boolean) {
  const count = reduced ? 480 : 1650;
  const geometry = new T.BufferGeometry();
  const samples = new T.BufferAttribute(new Float32Array(3 * count), 3);
  geometry.setAttribute("position", samples.setUsage(T.DynamicDrawUsage));
  const start = new T.Vector3(), end = new T.Vector3(), previous = new T.Vector3();
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: {
      start: { value: start }, finish: { value: end },
      age: { value: 0 }, pixels: { value: 400 }, sparks: { value: count * .956 },
    },
    vertexShader: `
      uniform vec3 start, finish;
      uniform float age, pixels, sparks;
      varying vec4 ink;
      float hash(float x) { return fract(sin(x * 78.233) * 43758.5453); }
      void main(){
        float id=float(gl_VertexID)+1.;
        float a=hash(id), b=hash(id+267.), c=hash(id+417.);
        float u=smoothstep(.0,.82,age);
        float lag=pow(a,2.2)*(.25+.75*smoothstep(.09,.5,age));
        float f=1.-lag;
        float phase=6.283*b+age*6.+lag*3.;
        float haze=u*(1.-smoothstep(.53,1.06,age))+.16*lag;
        float spark=step(sparks,id);
        vec3 offset=position;
        offset.y=mix(offset.y,.77+.32*cos(f*4.+age*3.),.77*haze);
        offset+=vec3(sin(phase),cos(phase*1.31),sin(phase*1.7))
          *(.125*haze+lag*.15+spark*.18)*(.46+c);
        if(c<.32){
          float curl=lag*7.-age*5.+floor(b*3.)*2.094;
          offset=mix(offset,vec3(.32*sin(curl),.89+.36*cos(curl),.21*sin(curl)),u*.87);
        }
        offset.y+=max(0.,age-.8)*(.3+.47*b);
        vec3 world=mix(start,finish,f)+offset;
        vec4 mv=viewMatrix*vec4(world,1.);
        float fade=(1.-smoothstep(.66,1.02+lag*.36,age))*smoothstep(1.,2.9,-mv.z);
        float violet=.48+.52*cos(phase+.5*offset.y);
        vec3 color=mix(vec3(.009,.004,.035),vec3(.18,.078,.31),violet*violet*.78);
        color=mix(color,mix(vec3(.68,.41,1.),vec3(.23,1.,.93),b),spark);
        ink=vec4(color,fade*mix(.42,1.,spark)*(.55+.45*f));
        float radius=mix(.066+.103*b+.048*haze,.018+.044*b,spark);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(pixels*radius/max(.3,-mv.z),1.,88.);
      }
    `,
    fragmentShader: `
      varying vec4 ink;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float d=dot(q,q);
        float shape=ink.b>.64 ? max(0.,1.-abs(q.x)-abs(q.y)*.84) : pow(max(0.,1.-d),2.);
        gl_FragColor=vec4(ink.rgb,ink.a*shape);
      }
    `,
  });
  const cloud = new T.Points(geometry, material);
  cloud.name = "Shadow step";
  cloud.frustumCulled = cloud.visible = false;
  cloud.renderOrder = 2;
  const size = new T.Vector2();
  cloud.onBeforeRender = renderer => {
    material.uniforms.pixels.value = renderer.getDrawingBufferSize(size).y;
  };
  root.add(cloud);
  const body = model.getObjectByName("char1") as T.SkinnedMesh;
  const cape = model.getObjectByName("Nape cape")!.children[0] as T.Mesh;
  const tmp = new T.Vector3();
  const capture = () => {
    model.updateWorldMatrix(true, true);
    for (let i = 0; i < count; i++) {
      const mesh = i % 4 === 0 ? cape : body;
      const n = mesh.geometry.attributes.position.count;
      mesh.getVertexPosition((i * 7919) % n, tmp);
      tmp.applyMatrix4(mesh.matrixWorld).sub(root.position);
      samples.setXYZ(i, tmp.x, tmp.y, tmp.z);
    }
    samples.needsUpdate = true;
  };
  let age = 2, lastRoll = 0, ready = false;
  return (roll: number, dt: number) => {
    if (roll > 0 && (!lastRoll || roll > lastRoll + .45)) {
      start.copy(ready && previous.distanceToSquared(root.position) < 4 ? previous : root.position);
      capture();
    }
    if (roll > 0) {
      age = 1 - roll;
      end.copy(root.position);
    } else if (lastRoll) {
      age = 1;
      end.copy(root.position);
    } else age += dt / .41;
    if (age > 1 && end.distanceToSquared(root.position) > 9) age = 2;
    cloud.visible = age < (reduced ? 1.05 : 1.45);
    material.uniforms.age.value = age;
    model.visible = roll <= .16;
    lastRoll = roll;
    previous.copy(root.position);
    ready = true;
  };
}

// A floating point of light and two slow orbits of gold dust above the palm.
export function handLight(root: T.Group, hand: T.Group, reduced: boolean) {
  const points = new T.BufferGeometry();
  const count = reduced ? 7 : 24;
  const xyz = new T.BufferAttribute(new Float32Array(count * 3), 3);
  points.setAttribute("position", xyz.setUsage(T.DynamicDrawUsage));
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { strength: { value: 0 }, pixels: { value: 400 } },
    vertexShader: `
      uniform float strength,pixels;
      varying float core;
      varying vec3 hue;
      void main(){
        float i=float(gl_VertexID);
        core=1.-step(.5,i);
        hue=mix(vec3(1.,.63,.18),vec3(.19,1.,.92),step(.5,mod(i,3.))+core);
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(pixels*mix(.031,.45,core)*strength/max(.4,-p.z),1.,120.);
      }
    `,
    fragmentShader: `
      varying float core;
      varying vec3 hue;
      uniform float strength;
      void main(){
        vec2 p=abs(gl_PointCoord*2.-1.);
        float d=length(p);
        float glow=exp(-5.*d)+.68*exp(-36.*min(p.x,p.y)-6.*d);
        float gain=mix(max(0.,1.-d),glow,core);
        gl_FragColor=vec4(hue*1.8+smoothstep(.45,.9,gain),gain*strength);
      }
    `,
  });
  const orb = new T.Points(points,mat), size = new T.Vector2();
  orb.name = "Idle wisp";
  orb.visible = orb.frustumCulled = false;
  orb.onBeforeRender = renderer => { mat.uniforms.pixels.value = renderer.getDrawingBufferSize(size).y; };
  root.add(orb);
  return (t: number, idle: number) => {
    orb.visible = idle > .045;
    if (!orb.visible) return;
    root.worldToLocal(hand.getWorldPosition(orb.position));
    orb.position.y += .146+.022*Math.sin(t*2.4);
    mat.uniforms.strength.value = idle*(.9+.1*Math.sin(t*3.1));
    for(let i=1;i<count;i++){
      const a=i*2.4+t*(i%2?1.78:-1.49), r=.083+.022*Math.sin(t+i);
      xyz.setXYZ(i,r*Math.cos(a),r*Math.sin(a)*(i%2 ? .85 : -.52),r*Math.sin(a)*.7);
    }
    xyz.needsUpdate=true;
  };
}
