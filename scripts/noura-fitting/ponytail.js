import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const {sin,cos,PI,pow}=Math, tau=PI*2, V=T.Vector3
const vec=p=>new V(...p)
const curve=pts=>new T.CatmullRomCurve3(pts.map(vec))
const smooth=T.MathUtils.smoothstep

// The rigged Grab3D mesh uses meters. Author the hairstyle in millimeters
// relative to the model's rest pose, then bind it to the head in one step.
export function styleHair(root,game=false) {
  const head=root.getObjectByName('Head'), frame=new T.Group()
  const body=root.getObjectByName('char1')
  // Tuck the stock bun down into the base of the tie.
  const pos=body.geometry.attributes.position
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i),z=pos.getZ(i)
    const blend=smooth(-z,.092,.128)*smooth(y,1.565,1.596)
    pos.setZ(i,z+blend*.026)
    pos.setY(i,y+(1.638-y)*Math.max(blend*.35,smooth(-z,.074,.101)*smooth(y,1.64,1.68)*.82))
  }
  pos.needsUpdate=true
  root.updateMatrixWorld(true)
  frame.position.setFromMatrixPosition(body.matrixWorld)
  frame.scale.setScalar(.001)
  head.attach(frame)
  const strands=[],metal=[],stones=[]
  const clock={value:0}, pace={value:0}
  let seed=745
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  const hair=new T.MeshStandardMaterial({vertexColors:true,roughness:.57,metalness:.06})
  const gold=new T.MeshStandardMaterial({color:0xeeb354,roughness:.29,metalness:.49})
  const turquoise=new T.MeshPhysicalMaterial({color:0x048a90,roughness:.21,clearcoat:.8})
  const swaying=(s)=>{
    s.uniforms.seconds=clock
    s.uniforms.pace=pace
    s.vertexShader='uniform float seconds, pace;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float fall=clamp((1660.-position.y)/470.,0.,1.2);
      float tail=smoothstep(92.,144.,-position.z);
      float travel=seconds*6.2831853-fall*3.;
      float sway=sin(travel)*pace+0.16*sin(seconds*1.7-3.*fall);
      transformed.x += tail*fall*(52.*sway+10.*sin(2.*travel+position.x*.018)*pace);
      transformed.z -= tail*fall*(pace*(63.+26.*sin(travel*2.)) + 9.*sin(seconds*1.5-fall));
      transformed.y += tail*fall*pace*(18.+14.*sin(travel*2.));
      transformed.x += smoothstep(50.,75.,position.z)*fall*7.*sway;
    `)
  }
  gold.onBeforeCompile=swaying
  hair.onBeforeCompile=s=>{
    swaying(s)
    s.vertexShader='varying vec2 fiber;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfiber=uv;')
    s.fragmentShader='varying vec2 fiber;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float u=fiber.x*6.2831853+1.6*sin(fiber.y*7.)+.8*sin(fiber.y*11.);
      float grain=sin(17.*u)*.28+sin(29.*u+2.)*.2+sin(5.*u)*.18+sin(44.*u)*.14;
      float detail = 1.-smoothstep(.02,.2,fwidth(fiber.x));
      diffuseColor.rgb*=1.+grain*detail;
    `).replace('#include <opaque_fragment>',`
      outgoingLight*=1.+.42*grain*detail;
      #include <opaque_fragment>
    `)
  }
  function lock(points,r,n=32,sides=6,flat=.72,taper=.62,shade=1) {
    if(game){
      n=Math.max(10,Math.round(n*.46))
      sides=r<4?3:5
    }
    const g=new T.TubeGeometry(curve(points),n,1,sides,false)
    const pos=g.attributes.position, colors=[]
    const tone=.65+rand()*.73,phase=rand()*8
    const base=new T.Color(0x27191a).multiplyScalar(tone*shade)
    for(let i=0;i<=n;i++){
      const t=i/n, center=g.parameters.path.getPointAt(t)
      const radius=r*(1-.98*pow(smooth(t,taper,1),1.34))*(.91+.09*cos(t*10+phase))
      for(let j=0;j<=sides;j++) {
        const k=i*(sides+1)+j, a=j*tau/sides
        const p=center.clone().addScaledVector(g.normals[i],cos(a)*radius)
          .addScaledVector(g.binormals[i],sin(a)*radius*flat)
        pos.setXYZ(k,p.x,p.y,p.z)
        g.attributes.uv.setXY(k,j/sides+phase,t)
        colors.push(base.r,base.g,base.b)
      }
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.computeVertexNormals()
    strands.push(g)
  }
  function wire(pts,r,steps=24) {
    metal.push(new T.TubeGeometry(curve(pts),game?Math.ceil(steps*.42):steps,r,game?3:6,false))
  }
  function cuff(p,axis,r,tube=1.1) {
    const q=new T.Quaternion().setFromUnitVectors(new V(0,0,1),axis.clone().normalize())
    metal.push(new T.TorusGeometry(r,tube,game?3:6,game?11:22).applyQuaternion(q).translate(...p.toArray()))
  }
  // Side plaits follow the skull from the hairline to the crown.
  for(const side of [-1,1]){
    const paths=[
      [[83,1550,49],[94,1565,26],[97,1582,0],[93,1596,-35],[80,1610,-63],[57,1622,-84],[22,1631,-106]],
      [[77,1574,66],[87,1591,45],[90,1607,17],[84,1622,-21],[70,1635,-50],[49,1640,-80],[21,1640,-105]],
      [[63,1598,78],[72,1615,58],[75,1634,26],[68,1647,-11],[54,1654,-48],[34,1656,-80],[12,1650,-105]],
      [[40,1612,92],[47,1634,69],[49,1655,38],[42,1666,-4],[35,1668,-42],[25,1662,-80],[8,1650,-105]]
    ]
    paths.forEach((path,j)=>{
      const c=curve(path.map(([x,y,z],i)=>[x*side+2,y+(side>0?1:2),z+(i<2?1:0)]))
      const f=c.computeFrenetFrames(96,false)
      for(let braid=0;braid<3;braid++) {
        const pts=[]
        for(let i=0;i<=96;i++){
          const a=i/96*7*tau+braid*tau/3
          const p=c.getPointAt(i/96).addScaledVector(f.normals[i],3.65*sin(a))
            .addScaledVector(f.binormals[i],2.5*sin(2*a))
          pts.push(p.toArray())
        }
        lock(pts,3.7,120,6,.92,.92)
      }
      const u=[.51,.36,.6,.31][j]
      for(let k=-1;k<=1;k++){
        const t=u+.014*k
        cuff(c.getPointAt(t),c.getTangentAt(t),7.1,k===0?1.45:.7)
      }
    })
    for(let j=0;j<5;j++){
      const d=j*1.8
      lock([[side*(76+d),1572,57],[side*(85+d),1556,61],[side*(79+d),1533,77],
        [side*(85+d),1509,74],[side*(93+d),1489,66],[side*(86+d),1463,82],
        [side*(76+d),1447,90],[side*(78+d),1427+j*3,80]],j<2?2.7:.64,44,6,.65,.22)
    }
    // Drop earrings leave the jawline clear.
    const x=side*76+5
    wire([[x-side*5,1510,4],[x,1504,5],[x,1484,7]],.93)
    metal.push(new T.SphereGeometry(2.9,10,8).translate(x,1505,5))
    wire([[x,1486,7],[x-7,1474,7],[x,1463,7],[x+7,1474,7],[x,1486,7]],1.3)
    stones.push(new T.OctahedronGeometry(5,1).scale(.82,1.4,.8).translate(x,1474,7))
  }
  // Bound silk and gold at the base of the ponytail.
  const axis=new V(0,.51,-.86).normalize()
  const tie=new V(0,1644,-118)
  for(let i=-2;i<=2;i++){
    const p=tie.clone().addScaledVector(axis,4*i)
    cuff(p,axis,36+i,Math.abs(i)===2?2.5:1.3)
  }
  // An arched root, overlapping waves and progressively finer flyaways.
  for(let j=0;j<(game?76:127);j++){
    const angle=j*2.39996, edge=j>=62, distance=edge?1.05+rand()*.15:Math.sqrt((j+.5)/62)
    const dx=cos(angle)*distance,dz=sin(angle)*distance,ph=rand()*tau
    const width=edge?.34+rand()*.63:8+rand()*9
    const length=387+rand()*131-30*distance
    const pts=[[dx*18,1629+dz*15,-89],[dx*29,1644+dz*22,-119],
      [dx*37,1661+dz*23,-145],[dx*45,1668+dz*26,-171+dz*4],
      [dx*52,1658+dz*18,-195+dz*15],[dx*58,1634+dz*7,-209+dz*28]]
    for(let i=1;i<=15;i++){
      const t=i/15,y=1634-length*t
      const w=1-.48*t*t
      const x=dx*62*w+14*sin(t*11+.2)+t*16+sin(t*16+ph)*(6+10*t)
      const z=-202+22*sin(t*10-.65)+dz*(30+19*smooth(t,0,.26))*w+sin(t*14+ph)*10*smooth(t,0,.18)
      pts.push([x,y,z])
    }
    lock(pts,width,edge?38:55,edge?4:8,.76,.56+rand()*.21,edge?1.9:1)
  }
  // Two thin wrapped accent braids break up the large waves from behind.
  for(const side of [-1,1]){
    const path=curve([[side*12,1648,-124],[side*38,1674,-164],[side*58,1650,-206],
      [side*65,1612,-222],[side*59,1540,-209],[side*43,1470,-228],
      [side*36,1408,-260],[side*51,1337,-230],[side*46,1260,-206],[side*33,1206,-214]])
    const f=path.computeFrenetFrames(200,false)
    for(let j=0;j<4;j++){
      const pts=[]
      for(let i=0;i<=200;i++){
        const a=(j===3? -12:23)*tau*i/200+j*tau/3
        const p=path.getPointAt(i/200),r=j===3?6.7:3.4
        p.addScaledVector(f.normals[i],r*cos(a)).addScaledVector(f.binormals[i],r*sin(a))
        pts.push(p.toArray())
      }
      if(j===3)wire(pts.slice(14,164),.74,215)
      else lock(pts,3.6,215,6,1,.84)
    }
    for(const t of [.17,.39,.63,.81]){
      for(let i=0;i<3;i++)cuff(path.getPointAt(t+i*.005),path.getTangentAt(t),7.2,.98)
    }
  }
  for(const [list,mat] of [[strands,hair],[metal,gold],[stones,turquoise]]){
    const geom=mergeGeometries(list)
    frame.add(new T.Mesh(geom,mat))
    for(const g of list)g.dispose()
  }
  return (seconds,speed)=>{clock.value=seconds;pace.value=speed}
}
