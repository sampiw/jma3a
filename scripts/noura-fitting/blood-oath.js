import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {cape} from './cape'
import {fitLegs} from './gait'

const {PI,cos,sin,pow,abs,max,min,sqrt}=Math, TAU=2*PI, V=T.Vector3
const {smoothstep:s,lerp:mix}=T.MathUtils
const line=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
function sheet(n,m,fn){
  const g=new T.PlaneGeometry(1,1,n,m)
  if(fn) update(g,n,m,fn)
  return g
}
function update(g,n,m,fn){
  const p=g.attributes.position
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const v=fn(i/n,j/m)
    p.setXYZ(j*(n+1)+i,v.x,v.y,v.z)
  }
  p.needsUpdate=true
  g.computeVertexNormals()
}
function sample(rows,t){
  let k=0
  while(k+2<rows.length&&rows[k+1][0]<t)k++
  const a=rows[k],b=rows[k+1]
  return a.map((v,i)=>mix(v,b[i],T.MathUtils.clamp((t-a[0])/(b[0]-a[0]),0,1)))
}
function silk(color,sheen){
  return new T.MeshPhysicalMaterial({color,side:T.DoubleSide,roughness:.76,sheen:.56,
    sheenColor:new T.Color(sheen),sheenRoughness:.48})
}
function lined(mantle=false){
  const cloth=silk(0x19151d,0x614858)
  cloth.customProgramCacheKey=()=>mantle?'oath-mantle':'oath-silk'
  cloth.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 weave;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nweave=uv;')
    shader.fragmentShader='varying vec2 weave;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(!gl_FrontFacing) diffuseColor.rgb=vec3(.115,.002,.009);
      float thread=sin(weave.x*1150.+sin(weave.y*38.)*3.)*sin(weave.y*1281.);
      diffuseColor.rgb*=1.+.21*thread*(1.-smoothstep(.001,.005,fwidth(weave.x)));
    `)
    // At chase distance the embroidered threads are subpixel. Filter the
    // border in cloth UVs so it stays continuous as the hem ripples.
    if(mantle)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 uvCape = vec2(weave.x,1.-weave.y);
      float edge = min(uvCape.x,1.-uvCape.x);
      float seam = min(edge*.65,1.-uvCape.y);
      float aa = min(.024,max(.002,fwidth(seam)*.65));
      float border = 1.-smoothstep(.029-aa,.029+aa,seam);
      float braid = abs(seam-.015-.005*sin(uvCape.y*101.+uvCape.x*75.));
      float gold = min(abs(seam-.005),min(abs(seam-.026),braid));
      float trim = (1.-smoothstep(.001,.003+aa,gold))*.003/(.003+.48*aa);
      float rim = 1.-abs(dot(normal,normalize(vViewPosition)));
      outgoingLight += vec3(.006,.009,.021)*(.48+rim*rim*3.);
      outgoingLight += border*vec3(.082,.003,.011)+trim*vec3(.55,.26,.058);
      #include <opaque_fragment>
    `)
  }
  return cloth
}

// Tailoring in millimetres in the rest frame of the CC0 Grab3D rig.
export function bloodOath(root){
  return tailorOath(root)(root)
}

// Share the fitted mesh across players. Each skeleton gets its own cloth.
export function tailorOath(root,game=false){
  const body=root.getObjectByName('char1'), skeleton=body.skeleton
  fitLegs(body)
  const silkBlack=silk(0x1b161e,0x634b52), charcoal=silk(0x15121b,0x53434e)
  const velvet=silk(0x66091b,0xa02838),shoe=silk(0x211820,0x392d33)
  const metal=color=>new T.MeshStandardMaterial({color,metalness:.52,roughness:.36,side:T.DoubleSide})
  const gold=metal(0xe9ac5c),silver=metal(0xd3ba97),tarnish=metal(0x68432c)
  if(game)gold.emissive.setRGB(.095,.041,.008)
  const ruby=new T.MeshPhysicalMaterial({color:0x8a001f,clearcoat:1,roughness:.18,
    emissive:0xbc0014,emissiveIntensity:.24})
  const time={value:0}
  const base=body.geometry, idx=base.index.array, pos=base.attributes.position
  const visible=[],shorts=[]
  for(let i=0;i<idx.length;i+=3){
    const k=idx[i],x=pos.getX(k)*1000,y=pos.getY(k)*1000
    if(abs(x)<225&&y<210)continue
    if(abs(x)<185&&y>977&&y<1195 && abs(x)<(y<1150?165:153))continue
    if(abs(x)<224 && y<977 && y>636)shorts.push(idx[i],idx[i+1],idx[i+2])
    if(abs(x)>224||y<785+.26*x||y>=977)visible.push(idx[i],idx[i+1],idx[i+2])
  }
  function bind(g,mat,name){
    const mesh=new T.SkinnedMesh(g,mat)
    mesh.bind(skeleton,body.bindMatrix)
    mesh.name=name
    mesh.frustumCulled=false
    body.parent.add(mesh)
  }
  const inner=base.clone()
  inner.setIndex(shorts)
  const under=inner.attributes.position
  for(const i of new Set(shorts)){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    const f=1.054-.13*s(y,.837,.933)
    under.setXYZ(i,(x-Math.sign(x)*.09)*f+Math.sign(x)*.09,y,z*f)
  }
  // Use a continuous slant cut rather than cutting along model triangles.
  charcoal.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 lining;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlining=position*1000.;')
    shader.fragmentShader='varying vec3 lining;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float hem=lining.y-730.-lining.x*.18-5.*sin(lining.x*.023);
      if(hem<0.)discard;
      if(hem<3.8||abs(hem-9.)<1.2)diffuseColor.rgb=vec3(.68,.342,.091);
    `)
  }
  bind(inner,charcoal,'Bias-cut underlayer')
  base.setIndex(visible)
  // Smooth the shallow sportswear ridges without changing the rest of
  // the skin, hair or face. Keep the original bone weights and UV seams.
  const normals=base.attributes.normal
  const patches=[]
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i)
    if((abs(x)<.151&&y>1.224&&y<1.42)||(abs(x)<.216&&y>.605&&y<.795)){
      patches.push({i,p:new V().fromBufferAttribute(pos,i),n:new V().fromBufferAttribute(normals,i)})
    }
  }
  const buckets=new Map()
  const key=(v,dx=0,dy=0,dz=0)=>Math.floor(v.x*50)+dx+64*(Math.floor(v.y*50)+dy+128*(Math.floor(v.z*50)+dz))
  for(const item of patches){
    const k=key(item.p)
    if(!buckets.has(k))buckets.set(k,[])
    buckets.get(k).push(item)
  }
  const n0=new V(),tmp=new V()
  for(const {i,p,n} of patches){
    const fade=p.y>1?s(p.y,1.224,1.29)*(1-s(p.y,1.394,1.42))*(1-s(abs(p.x),.106,.151)):s(p.y,.605,.655)*(1-s(p.y,.735,.795))
    if(!fade)continue
    let sum=0,offset=0
    n0.setScalar(0)
    for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
      const list=buckets.get(key(p,x,y,z))
      if(!list)continue
      for(const item of list){
        const w=max(0,1-p.distanceToSquared(item.p)/.0004)*max(0,n.dot(item.n))
        n0.addScaledVector(item.n,w)
        sum+=w
        offset+=tmp.subVectors(item.p,p).dot(n)*w
      }
    }
    if(sum>0){
      tmp.copy(p).addScaledVector(n,fade*offset/sum)
      pos.setXYZ(i,tmp.x,tmp.y,tmp.z)
      n0.normalize().lerp(n,1-fade).normalize()
      normals.setXYZ(i,n0.x,n0.y,n0.z)
    }
  }
  body.material.color.setRGB(.87,.7,.62)
  // The source mesh has baked-in sportswear. Blend the exposed strap area
  // to surrounding skin, and mark the left wrist in bind coordinates.
  body.material.onBeforeCompile=shader=>{
    shader.uniforms.clockOath=time
    shader.vertexShader='varying vec3 rest;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrest=position*1000.;')
    shader.fragmentShader='varying vec3 rest; uniform float clockOath;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      if(abs(rest.x)<219. && rest.y<931. && rest.y>740.+rest.x*.18) discard;
      if(abs(rest.x)<145. && rest.y>1170. && rest.y<1201.+178.*acos(-rest.x/156.)/3.14159) discard;
      float shoulder=smoothstep(1195.,1240.,rest.y)*(1.-smoothstep(1393.,1414.,rest.y))*(1.-smoothstep(124.,166.,abs(rest.x)));
      float thighs=(1.-smoothstep(205.,230.,abs(rest.x)))*smoothstep(571.,625.,rest.y)*(1.-smoothstep(840.,862.,rest.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.607,.289,.155),max(thighs,shoulder));
      vec2 v=(rest.xy-vec2(381.,918.))*mat2(.83,.56,-.56,.83);
      float mark=abs(length(v)-10.+3.6*cos(atan(v.y,v.x)*8.));
      float sigil=(1.-smoothstep(.66,1.8,min(mark,abs(length(v)-3.))))*step(34.,rest.z);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21+.15*sin(clockOath*2.),.002,.013),sigil);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.68,max(thighs,shoulder));
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      metalnessFactor*=1.-max(thighs,shoulder);
    `).replace('#include <normal_fragment_maps>',`
      vec3 natural=normal;
      #include <normal_fragment_maps>
      normal=normalize(mix(normal,natural,max(shoulder,thighs)));
      // Interpolate the underlying shoulder curve across the embossed
      // strap. Its baked ridge would otherwise catch the studio rim light.
      float collar=shoulder*smoothstep(1225.,1280.,rest.y)*(1.-smoothstep(1375.,1404.,rest.y));
      vec3 arc=normalize(vec3(rest.x*.0019,.38+.76*smoothstep(1322.,1390.,rest.y),clamp((rest.z+32.)/57.,-1.,1.)));
      normal=normalize(mix(normal,normalize(mat3(viewMatrix)*arc),collar*.93));
    `)
  }

  // Batch by fabric and joint group. Rigid ornaments move as a single
  // piece. The bodice interpolates weights from the pelvis to the clavicle.
  const piles=new Map()
  let part='Torso'
  function add(mat,g){
    if(!piles.has(mat))piles.set(mat,[])
    piles.get(mat).push({part,g})
  }
  function wire(mat,pts,r,n=pts.length){
    add(mat,new T.TubeGeometry(new T.CatmullRomCurve3(pts),game?max(6,Math.ceil(n*.38)):n,r,game?3:6))
  }
  function bead(mat,p,w,h=w,d=w){
    add(mat,new T.SphereGeometry(1,game?5:12,game?4:8).scale(w,h,d).translate(...p.toArray()))
  }
  function cord(fn,count,width,r=1.15){
    for(const k of [-1,1]){
      wire(gold,line(count*6,t=>fn(t,k*width)),r*1.5)
      wire(gold,line(count*12,t=>fn(t,k*width*.74*sin(t*PI*count))),r)
    }
    for(let i=0;i<count;i++)bead(gold,fn((i+.5)/count,0),r*1.6)
  }

  // Horizontal cross sections. Front and back each run from the bare
  // right underarm to the left shoulder. Their top edges meet over it.
  const profile=[
    [964,159,128,-100,9],[1000,155,125,-91,16],[1040,136,127,-77,25],
    [1070,131,137,-80,24],[1110,139,140,-96,21],[1150,151,144,-103,14],
    [1180,157,153,-111,7],[1200,163,160,-118,0],[1220,165,158,-119,-4],
    [1240,165,144,-121,-9],[1260,164,123,-123,-13],[1280,158,97,-124,-18],
    [1300,153,76,-122,-21],[1320,149,58,-120,-23],[1340,146,47,-113,-25],
    [1360,138,32,-103,-28],[1380,128,11,-83,-33],[1394,119,-34,-34,-34]]
  function wrap(side,u,t,lift=0){
    const top=1216+178*pow(u,.94)
    const y=mix(979,top,t)
    const [,width,front,back,z0]=sample(profile,y)
    const a=PI*(u-.5),c=max(0,cos(a))
    const x=width*sin(a)
    const bulge=(side>0?14:8)*s(y,1140,1210)*(1-s(y,1280,1360))*sin(u*TAU)**2
    const phi=t*TAU*6.25-1.95*sin(PI*u)-1.7*u+1.3*sin(PI*t)
    const pleats=(.63+.37*sin(PI*u))*(5*cos(phi)+1.9*sin(2*phi)+.6*sin(3*phi+.3))
    const h=(5+pleats*(.34+.66*c)+lift)*(1-s(y,1350,1394))
    const z=mix(z0,side>0?front:back,pow(c,side>0?.69:.72))
    return new V(x+h*sin(a),y,z+side*(bulge+h*c))
  }
  for(const side of [-1,1]){
    add(silkBlack,sheet(game?32:64,game?40:84,(u,v)=>wrap(side,u,v)))
    const band=(u,f,h)=>wrap(side,u,1-.22*(1-u)-.086*sin(PI*u)+f/(247+178*u),h)
    add(velvet,sheet(56,7,(u,v)=>band(u,-42+36*v,5)))
    add(charcoal,sheet(56,8,(u,v)=>band(u,-19+20*v,7)))
    cord((u,d)=>band(u,-10+d,10),18,9)
    wire(gold,line(64,u=>wrap(side,u,1,2)),1.4)
    const mid=(u,d)=>wrap(side,u,.306+.26*u-.052*sin(PI*u)+d/(247+178*u),5)
    cord(mid,20,8.3)
    const waist=(u,d)=>wrap(side,u,.134+.031*sin(PI*u)+d/(247+178*u),8)
    cord(waist,18,8.4)
  }
  // Overlapping bias pleats at the shoulder, drawn from the same neckline.
  for(const side of [-1,1]){
    const corner=(u,v)=>{
      const p=wrap(side,.641+u*.359,.866+u*.036,6)
      const ridge=new V(74+64*u,1396-12*u+6*sin(PI*u),-33)
      const top=new V(79+67*u,1370-13*u,side>0?33:-116)
      const point=ridge.lerp(top,min(1,v*2.9)).lerp(p,s(v,.19,1))
      point.z+=side*(4*sin(PI*u*5)+5)*sin(v*PI)
      return point
    }
    add(silkBlack,sheet(18,16,corner))
    wire(gold,line(30,v=>corner(0,v)),1.6)
    wire(gold,line(30,v=>corner(.1,v)),1.4)
  }
  // Delicate chains over the uncovered right shoulder.
  for(let k=0;k<2;k++){
    const pts=[[100,1383,-19],[75,1374,18],[17,1350-k*5,46],[-58,1320-k*9,78],
      [-130,1301-k*18,68],[-191,1292-k*19,43],[-221,1290-k*21,-4],
      [-214,1290-k*21,-76],[-169,1297-k*17,-102],[-65,1324-k*10,-100],[67,1378,-82],[105,1386,-26]]
    const c=new T.CatmullRomCurve3(pts.map(p=>new V(...p)))
    wire(gold,c.getPoints(80),1.48)
    for(let i=0;i<55;i++){
      const p=c.getPointAt(i/55)
      bead(gold,p,1.85)
      if(i%3===0&&p.x< -54&&k===1){
        p.y-=7
        bead(gold,p,3.9,7,3.4)
      }
    }
  }
  // Garnet fibulae, concentric hand-worked filigree and paired swags.
  part='Pin'
  function brooch(center,scale,angle){
    const at=(x,y,z=0)=>new V(x,y,z).multiplyScalar(scale).applyAxisAngle(new V(0,1,0),angle).add(center)
    const rim=(a,h)=>at(41*h*sin(a),60*h*cos(a),7)
    for(const r of [1,.82]){
      const points=line(72,t=>{
        const a=TAU*t,ratio=r/(abs(sin(a))+abs(cos(a)))
        return rim(a,ratio)
      })
      wire(silver,points,2.3*scale)
    }
    for(let k=0;k<4;k++){
      const a=PI*k/2
      bead(gold,rim(a,1),4.6*scale)
      bead(silver,rim(a,.6),6.7*scale)
      bead(tarnish,rim(a,.6).add(new V(0,0,4*scale)),3.2*scale)
      for(const sign of [-1,1])wire(gold,line(26,t=>{
        const b=a+sign*.39*sin(t*PI)
        return rim(b,.34+.45*t)
      }),1.22*scale)
    }
    for(const r of [16,20,23])wire(r===20?gold:silver,line(44,t=>at(r*sin(t*TAU),r*cos(t*TAU),9)),1.9*scale)
    for(let i=0;i<24;i++)bead(gold,at(20*sin(TAU*i/24),20*cos(TAU*i/24),11),1.8*scale)
    bead(tarnish,at(0,0,1),20*scale,22*scale,11*scale)
    bead(ruby,at(0,0,11),14*scale,16*scale,12*scale)
    bead(gold,at(0,-66,7),4*scale,6*scale,4*scale)
  }
  brooch(new V(-102,1024,134),1.19,-.5)
  brooch(new V(111,965,131),.58,.46)
  brooch(new V(-92,1007,-110),.55,PI+.4)
  for(const depth of [58,88]){
    const f=t=>new V(-99+210*t,1010-43*t-depth*sin(t*PI),143+49*sin(t*PI)-8*t)
    wire(silver,line(48,f),1.6)
    for(let i=0;i<36;i++)bead(gold,f(i/36),2.35)
  }
  // Bracelets.
  for(const sign of [-1,1]){
    part=sign>0?'LeftForeArm':'RightForeArm'
    const axis=new V(-.67*sign,1,-.32).normalize()
    const along=new V(1,.67*sign,0).normalize(),across=new V().crossVectors(along,axis)
    for(let i=0;i<6;i++){
      const r=32+1.16*i,origin=new V(353*sign,954,sign>0?10:14).addScaledVector(axis,7*i-15)
      wire(i%3?gold:tarnish,line(40,u=>origin.clone().addScaledVector(along,.9*r*sin(u*TAU)).addScaledVector(across,r*cos(u*TAU))),i%2?2.45:3)
    }
  }
  // Low Moroccan leather boots, diamond-shaped couching around the ankle.
  for(const sign of [-1,1]){
    part=sign>0?'LeftFoot':'RightFoot'
    const rows=[[0,151,26,51,123],[14,151,26,51,123],[28,151,24,50,120],
      [41,149,14,48,108],[65,144,-8,42,78],[93,141,-28,40,55],
      [122,140,-36,38,48],[141,140,-39,41,47],[154,140,-39,43,52],
      [175,140,-40,42,51],[213,139,-45,49,57],[229,139,-45,54,60],[246,138,-46,53,61]]
    const boot=(u,y,h=0)=>{
      const [,x,z,w,d]=sample(rows,y),a=u*TAU
      const round=q=>Math.sign(q)*pow(abs(q),mix(.64,1,s(y,30,102)))
      return new V(sign*(x+(w+h)*round(sin(a))+15*max(0,cos(a))*(1-s(y,35,98))),y,z+(d+h)*round(cos(a)))
    }
    add(shoe,sheet(game?20:40,game?20:40,(u,v)=>boot(u,246*v)))
    add(charcoal,sheet(40,1,(u,v)=>boot(u,14*v,2)))
    add(shoe,sheet(40,1,(u,v)=>boot(u,0,2).lerp(new V(sign*151,0,26),v)))
    add(charcoal,sheet(40,1,(u,v)=>boot(u,0,2).lerp(new V(sign*151,0,26),v)))
    for(const y of [14,143,224,243])wire(y===14?tarnish:gold,line(48,u=>boot(u,y,2)),1.6)
    for(const k of [-1,1]){
      wire(gold,line(40,t=>boot(k*.085*sin(2*PI*t),123+118*t,2)),1.65)
      wire(tarnish,line(42,t=>boot(k*.048*sin(2*PI*t),123+118*t,2)),1.45)
    }
    for(const y of [125,182,238])bead(gold,boot(0,y,3),4.1)
  }
  part='RightArm'
  const band=(t,v)=>{
    const a=t*TAU
    return new V(-211+v*.4+52*cos(a)*.93,1191+v-18*cos(a),-35+53*sin(a))
  }
  add(charcoal,sheet(48,8,(u,v)=>band(u,34*v-17)))
  cord((t,d)=>band(t,d).add(new V(cos(t*TAU)*2,0,sin(t*TAU)*2)),15,12)
  const id=Object.fromEntries(skeleton.bones.map((b,i)=>[b.name,i]))
  for(const [material,items] of piles){
    const g=mergeGeometries(items.map(item=>item.g))
    const indices=[],weights=[]
    for(const {part,g:geo} of items){
      const p=geo.attributes.position
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i)
        let a=part,b=part,f=0
        if(part==='Torso'||part==='Pin'){
          if(part==='Pin'||y<1100){
            a='Hips'; b='Spine02'; f=.2+.8*s(y,1020,1100)
            if(part==='Pin')f=.2
          }else if(y<1180){a='Spine02';b='Spine01';f=s(y,1100,1180)}
          else if(y<1280){a='Spine01';b='Spine';f=s(y,1180,1280)}
          else if(x< -150){a='RightShoulder';b='RightArm';f=.6*s(-x,150,225)}
          else{a='Spine';b=x>0?'LeftShoulder':'RightShoulder';f=s(abs(x),45,150)*s(y,1280,1330)}
        }else if(part.endsWith('Foot')){
          b=part.replace('Foot','Leg');f=s(y,69,163)
        }
        indices.push(id[a],id[b],0,0);weights.push(1-f,f,0,0)
      }
      geo.dispose()
    }
    g.scale(.001,.001,.001)
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
    bind(g,material,'Blood Oath · '+material.color.getHexString())
  }

  return target=>movingCloth(target,gold,velvet,ruby,time,band,game)
}

function movingCloth(root,gold,velvet,ruby,time,band,game){
  const body=root.getObjectByName('char1')
  const bone=name=>body.skeleton.getBoneByName(name)
  root.updateMatrixWorld(true)
  // The movable fabric shares a single rest frame. Sample the leg bones
  // there each frame so the hems part around the stride.
  const hip=bone('Hips'), frame=new T.Group()
  frame.position.setFromMatrixPosition(body.matrixWorld)
  frame.scale.setScalar(.001)
  hip.attach(frame)
  const moving=[]
  function fabric(mat,n,m,fn){
    if(game){
      n=max(1,Math.round(n*.49))
      m=max(1,Math.round(m*.42))
    }
    const g=sheet(n,m),mesh=new T.Mesh(g,mat)
    g.attributes.position.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    frame.add(mesh)
    moving.push(()=>update(g,n,m,fn))
  }
  let pace=0,phase=0,elapsed=0,dodge=0
  const knee=new V(),otherKnee=new V(),left=new V(),right=new V()
  const trailing=new V(),sleeveLag=new V()
  // A single wrap starts and ends under the large right-hand fibula.
  // The inner face is claret. A turned edge exposes it along the slit.
  function fall(u,t,h=0){
    const spread=s(t,.03,.79)
    const edge=s(t,0,.39)
    // Open the split above a deeply bent knee during the dash. The waist
    // stays pinned while the lower panels sweep behind the leading shin.
    const open=dodge*s(t,.075,.395)
    const start=mix(-.69+.57*spread+.35*t*t+pace*.55*spread,1.66+.32*t,open)
    const end=mix(TAU-.69-.57*spread-.88*t*t-.31*pace*edge,4.63-.32*t,open)
    const angle=mix(start,end,u)
    const back=s(u,0,.52)*(1-.45*s(u,.65,1))
    const drift=sin(phase-4*t+2*u)
    const pleat=sin(32*u+3*t+drift*.58)+.36*sin(53*u+5*t)
    const gathers=sin(27*t-12*sin(PI*u)+.43*sin(22*t+7*u))
    const softness=1-.76*pow(abs(sin(angle)),4)*(1-s(t,.17,.35))
    const fold=((4+10*spread)*pleat*edge+gathers*7*(1-spread))*softness
    const crouch=game?s(max(knee.y,otherKnee.y),535,740):0
    const width=155+70*s(t,0,.319)+33*t*t+crouch*45*spread
    const depth=122+52*s(t,0,.35)+26*t
    const lobe=sin(angle),front=cos(angle)
    const extent=468+74*back+41*sin(TAU*u)-84*u
    const sweep=t*t*(.45+.55*pace)
    const x=(width+fold+h)*lobe+sweep*(15*drift+trailing.x*.36)
    const drop=1034-t*extent*(1-.43*dodge)-52*sin(PI*u)*(1-spread)+sweep*11*drift
    // The waist wrap follows the two thighs independently. The back
    // hangs clear of the calves, so there is no heel-driven shelf.
    function follow(hip,k){
      const bend=k.z-hip.z
      const along=T.MathUtils.clamp((hip.y-drop+abs(bend)*.161)/max(108,hip.y-k.y),0,1)
      const away=abs(x-mix(hip.x,k.x,along))
      return mix(hip.z,k.z,along)*(1-s(away,67+42*crouch,202+48*crouch))*s(t,.039,.245)
    }
    const a=follow(left,knee),b=follow(right,otherKnee)
    const push=max(0,a,b)*s(front,-.06,.38)
    const pull=min(0,a,b)*s(-front,-.06,.4)
    const z=14+(depth+fold+h)*front-20*edge+push+pull-
      sweep*(23+35*pace-23*drift)*s(-front,0,.6)
    const y=drop+.105*push+.06*abs(pull)+sweep*15*pace
    return new V(x,y,z)
  }
  const lining=lined()
  const flutter=cape(root,game?lined(true):lining,gold,velvet,ruby,game)
  const thread=silk(0x860f1b,0x8b241d)
  thread.emissive.setHex(0x620612)
  thread.emissiveIntensity=.34
  fabric(lining,100,72,(u,t)=>fall(u,t))
  // Woven borders follow the garment surface rather than a flat decal.
  function border(fn,cycles,span){
    for(const offset of [-1,1])fabric(gold,1,72,(u,t)=>fn(t,span*(offset+.17*u),2.2))
    for(const k of [-1,1])fabric(gold,1,cycles*10,(u,t)=>fn(t,span*(.72*k*sin(t*cycles*PI)+.136*u),2.6))
  }
  for(const k of [0,1]){
    const d=k?-1:1
    const trim=(t,f,h)=>fall(k+d*(.019+f)/(1-.53*t*t),t,h)
    fabric(velvet,6,72,(u,t)=>trim(t,-.031+u*.019,1.1))
    border(trim,36,.013)
    // Fine garnet branches in the weave just above the hem.
    function vein(start,offset,dx,dy,seed,thickness){
      const point=t=>[start+dy*t+.012*sin(10*t+seed)*sin(PI*t),
        offset+dx*t+.01*sin(16*t+seed)*sin(PI*t)]
      fabric(thread,1,42,(u,t)=>{
        const [height,f]=point(t)
        return trim(height,f+thickness*(1-t*.94)*u,3.1)
      })
      return point
    }
    if(game)continue
    const trunk=vein(.977,.025,.063,-.33,1,.0037)
    for(let j=0;j<5;j++){
      const [height,f]=trunk(.12+j*.143)
      vein(height,f,j%2?-.034:.064,-.069,j,.0027)
    }
  }
  fabric(gold,100,1,(u,v)=>fall(u,.994+.004*v,2))

  const sleeveTop=new T.Matrix4(),upper=bone('RightArm')
  const restUpper=upper.matrixWorld.clone().invert().multiply(frame.matrixWorld)
  const elbow=new V(),origin=new V()
  // Split sleeve, gathered under the armlet, trailing past the elbow.
  function sleeve(u,t,h=0){
    const a=.184-.85*u
    const p=band(a,-10).applyMatrix4(sleeveTop)
    const spread=s(t,.0,.52),wind=sin(phase-6*t)
    const side=sin(PI*u),len=206+286*side
    const drop=t*len*(1-.63*dodge)
    const delta=p.clone().sub(origin)
    const center=origin.clone().lerp(elbow,1-Math.exp(-drop/164))
    const w=sin(19*u-5*t)
    center.y-=drop*(1-.26*pace)
    center.lerp(sleeveLag,.42*spread)
    center.z+=spread*(-45-pace*125+20*wind)-66*t+spread*(17*w+38*cos(PI*u))
    center.x+=spread*(-56-79*t+24*wind+10*w)+46*t*cos(PI*u)
    center.addScaledVector(delta,1+.24*spread+.083*w-.47*t+h/54)
    return center
  }
  fabric(lining,44,38,(u,t)=>sleeve(u,t))
  for(const k of [0,1]){
    const d=k?-1:1
    border((t,f,h)=>sleeve(k+d*(.05+f),t,h),13,.038)
  }
  border((u,f,h)=>sleeve(u,.954+f,h),24,.026)
  const inv=new T.Matrix4()
  const local=(name,target)=>bone(name).getWorldPosition(target).applyMatrix4(inv)
  return (seconds,speed,dt,evade=0)=>{
    elapsed+=dt
    dodge=evade
    time.value=elapsed
    phase=TAU*seconds
    pace=speed
    root.updateMatrixWorld(true)
    inv.copy(frame.matrixWorld).invert()
    sleeveTop.copy(inv).multiply(upper.matrixWorld).multiply(restUpper)
    origin.set(-215,1181,-35).applyMatrix4(sleeveTop)
    local('RightForeArm',elbow)
    local('LeftLeg',knee)
    local('RightLeg',otherKnee)
    local('LeftUpLeg',left)
    local('RightUpLeg',right)
    sleeveLag.lerp(elbow,sleeveLag.y?1-Math.exp(-7*dt):1)
    trailing.x=T.MathUtils.damp(trailing.x,(knee.z-otherKnee.z)*.16,5,dt)
    flutter(pace,dt,dodge)
    for(const redraw of moving)redraw()
  }
}
