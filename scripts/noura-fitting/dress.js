import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const {PI,sin,cos,abs,max,min,sqrt,pow}=Math, tau=2*PI
const V=T.Vector3, smooth=T.MathUtils.smoothstep, mix=T.MathUtils.lerp
const steps=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
const spline=points=>new T.CatmullRomCurve3(points)
const at=(rows,t)=>{
  const i=min(rows.length-2,Math.floor(t))
  return rows[i].map((v,k)=>mix(v,rows[i+1][k],t-i))
}
function grid(n,m,point) {
  const g=new T.PlaneGeometry(1,1,n,m)
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const p=point(i/n,j/m)
    g.attributes.position.setXYZ(j*(n+1)+i,p.x,p.y,p.z)
  }
  g.computeVertexNormals()
  return g
}

function cloth(color,sheen) {
  const m=new T.MeshPhysicalMaterial({color,side:T.DoubleSide,roughness:.69,
    sheen:.55,sheenColor:new T.Color(sheen),sheenRoughness:.6})
  return m
}

// All patterns and trims below are cut in millimetres in the bind pose.
// The fitted pieces share the actor's skeleton. The trains bend separately.
export function dress(root,midnight=false) {
  const body=root.getObjectByName('char1'), rig=body.skeleton
  const jade=cloth(0x04535c,0x58b6ac),deep=cloth(0x073441,0x2a828d)
  const sash=cloth(0x571831,0xb4434e),ink=cloth(0x15172a,0x424462)
  const leather=new T.MeshStandardMaterial({color:0x271725,side:T.DoubleSide,roughness:.48})
  const gold=new T.MeshStandardMaterial({color:0xf3b85a,metalness:.51,roughness:.31,side:T.DoubleSide})
  const antique=new T.MeshStandardMaterial({color:0xa85b24,metalness:.43,roughness:.46,side:T.DoubleSide})
  const gem=new T.MeshPhysicalMaterial({color:0x009995,clearcoat:1,roughness:.21})
  if(midnight){
    jade.color.setHex(0x05242f)
    jade.sheenColor.setHex(0x1c686b)
    deep.color.setHex(0x101025)
    deep.sheenColor.setHex(0x2d3857)
    sash.color.setHex(0x191022)
    sash.sheenColor.setHex(0x552451)
    leather.color.setHex(0x16121e)
    gold.color.setHex(0xdca867)
    antique.color.setHex(0x95582c)
    gem.emissive.setHex(0x00efd8)
    gem.emissiveIntensity=.55
  }
  const piles=new Map()
  function add(mat,g){
    if(!piles.has(mat))piles.set(mat,[])
    piles.get(mat).push(g)
  }
  function edge(mat,points,r,n=points.length*2){
    add(mat,new T.TubeGeometry(spline(points),n,r,6))
  }
  function bead(mat,p,x,y=x,z=x){
    add(mat,new T.SphereGeometry(1,10,7).scale(x,y,z).translate(...p.toArray()))
  }
  function mount(geo,mat,name) {
    const m=new T.SkinnedMesh(geo,mat)
    m.name=name
    m.bind(rig,body.bindMatrix)
    m.frustumCulled=false
    body.parent.add(m)
    return m
  }
  // Keep the lower shell as a separate pair of fitted trousers. Preserve
  // skin weights at the knee, crotch and hip seams, remove the covered faces.
  const base=body.geometry, p=base.attributes.position, normals=base.attributes.normal
  const upper=[],pants=[],idx=base.index.array
  for(let i=0;i<idx.length;i+=3){
    const k=idx[i],y=p.getY(k)*1000,x=abs(p.getX(k)*1000)
    if(y<1015 && x<248) {
      if(y>372)pants.push(k,idx[i+1],idx[i+2])
    }else{
      const coveredBack=p.getZ(k)<-.055 && x<108 && y>1190 && y<1326
      if(!coveredBack && (y>1195 || x>161 || y<1000))upper.push(k,idx[i+1],idx[i+2])
    }
  }
  const trouser=base.clone()
  trouser.setIndex(pants)
  const q=trouser.attributes.position
  for(const i of new Set(pants)){
    const y=p.getY(i)*1000,x=abs(p.getX(i)*1000)
    const folds=sin(y*.135+x*.054)*smooth(y,450,480)*(1-smooth(y,490,585))
    const offset=.005+.003*folds
    const tuck=1-.093*smooth(y,864,990)
    q.setXYZ(i,tuck*(p.getX(i)+offset*normals.getX(i)),p.getY(i),tuck*(p.getZ(i)+offset*normals.getZ(i)))
  }
  mount(trouser,ink,'Sarouel')
  base.setIndex(upper)
  body.material.color.setRGB(.87,.70,.62)

  // Each row gives height, half width, opening, the centre seam depth,
  // outer seam depth, and the amount of fullness over the chest.
  const front=[
    [980,164,0,125,10,0],[1010,150,0,121,18,0],[1040,134,0,126,25,0],
    [1070,129,0,134,29,0],[1100,135,0,140,23,0],[1140,145,0,144,18,0],
    [1170,153,0,149,12,6],[1195,160,0,157,10,9],[1220,163,0,155,12,11],
    [1240,163,0,146,36,12],[1260,161,0,124,47,16],[1278,157,0,91,52,22],
    [1290,153,28,84,51,15],[1310,146,48,67,49,9],[1330,141,57,51,43,5],
    [1350,136,62,37,29,3],[1366,129,65,23,13,1],[1381,122,67,9,-6,0],
    [1390,115,68,-7,-22,0],[1395,110,68,-34,-34,0]]
  const back=[
    [980,164,0,-94,10,0],[1010,150,0,-78,18,0],[1040,134,0,-70,25,0],
    [1070,129,0,-75,29,0],[1100,135,0,-89,23,0],[1140,145,0,-96,18,0],
    [1170,153,0,-104,12,0],[1195,160,0,-113,10,0],[1220,163,0,-119,-41,0],
    [1240,163,0,-120,-81,0],[1260,161,0,-121,-95,0],[1278,157,0,-122,-103,0],
    [1290,153,0,-122,-106,0],[1310,146,0,-121,-107,0],[1330,141,0,-119,-104,0],
    [1350,136,37,-112,-94,0],[1366,129,56,-106,-82,0],[1381,122,63,-94,-67,0],
    [1390,115,66,-82,-55,0],[1395,110,68,-34,-34,0]]
  function panel(rows,s,u,t){
    const [y,w,open,z,side,full]=at(rows,t)
    const a=mix(u*PI/2,Math.asin(u),smooth(t,7,10))
    const x=mix(open,w,sin(a))
    const f=pow(max(0,cos(a)),mix(.72,1.55,smooth(t,8,13)))
    const folds=sin(u*22+.066*y)*sin(PI*u)*(1-smooth(t,7,12))*2.7
    const tuck=1-.075*(1-smooth(y,980,1030))-.054*(1-smooth(y,1095,1140))*sin(PI*u)
    return new V(s*x*tuck,y-smooth(y,1360,1395)*(4+6*u),(mix(side,z,f)+full*sin(u*PI)+folds)*tuck)
  }
  for(const s of [-1,1]){
    for(const rows of [front,back]){
      const end=rows.length-1, start=rows===front?11:14
      const pt=(u,t)=>panel(rows,s,u,t)
      add(jade,grid(26,end*3,(u,v)=>pt(u,v*end)))
      edge(deep,steps(36,v=>pt(1,mix(7,end,v))),5.2)
      edge(gold,steps(36,v=>pt(1,mix(7,end,v)).add(new V(4*s,0,rows===front?2:-2))),1.7)
      const neck=spline(steps(50,v=>pt(0,mix(start,end,v))))
      edge(deep,neck.points,7.5)
      const raised=(u,dx)=>neck.getPointAt(u).add(new V(s*dx,0,rows===front?6:-6))
      for(const offset of [-3,3])edge(gold,steps(42,u=>raised(u,offset)),1.9)
      edge(antique,steps(76,u=>raised(u,3*sin(u*PI*32))),1.5)
      for(let i=1;i<14;i++)bead(gold,raised(i/15,0),2.7)
    }
    // A second cut of cloth wraps across the lower ribs.
    const wrap=(u,v)=>panel(front,s,u,1.8+v*3.7+u*1.7).add(new V(4*s*u,0,5*(1-u)))
    add(deep,grid(28,10,wrap))
    for(const v of [.86,1])edge(v===1?gold:antique,steps(30,u=>wrap(u,v)),1.6)
    const placket=steps(44,v=>panel(front,s,.031,mix(2,11,v)).add(new V(0,0,6)))
    edge(deep,placket,5.5)
    edge(gold,placket.map(p=>p.clone().add(new V(0,0,4))),2.1)
    for(let i=0;i<13;i++){
      const a=i/13
      const line=steps(10,t=>panel(front,s,.052+.055*sin(PI*t),2+(a+t/13)*9).add(new V(0,0,9)))
      edge(gold,line,1.3,10)
    }
  }
  for(let i=0;i<13;i++){
    const p=panel(front,1,0,2+i*.71)
    p.z+=10
    bead(gold,p,5.2,5.2,4)
  }

  // Packed waist sash under a pierced, curved metal belt.
  const belt=(a,t,r=0)=>{
    const y=1003+95*t-19*pow(max(0,cos(a)),8)
    const ripple=3*cos(18*t+1.9*sin(a*3))
    const extra=(1-t)*(1-t)*22+ripple+r+5*sin(a*2)**2
    return new V((144+extra)*sin(a),y,22+(124+extra*.57)*cos(a))
  }
  add(sash,grid(96,25,(u,t)=>belt(tau*u,t)))
  for(const t of [.02,.19,.76,.98])edge(gold,steps(90,u=>belt(u*tau,t,3)),t===.02||t===.98?3.4:2)
  for(let i=0;i<24;i++){
    const a=i*tau/24
    for(const offset of [0,.05]){
      const pts=steps(16,u=>belt(a+.116*pow(abs(sin(tau*u)),1.65)*Math.sign(sin(tau*u)),.475+(.253-offset)*cos(tau*u),6))
      edge(offset?antique:gold,pts,offset?1.7:2.5,22)
    }
    bead(gold,belt(a,.475,6),6,9,6)
  }
  function pendant(y,z,r){
    const center=new V(0,y,z)
    for(const size of [1,.77]){
      const pts=steps(64,t=>{
        const a=t*tau,d=r*size*(.84+.16*cos(a*8))
        return new V(d*sin(a),y+d*1.13*cos(a),z+1)
      })
      edge(gold,pts,r*.067,80)
    }
    for(let i=0;i<8;i++){
      const a=i*PI/4
      bead(gold,new V(r*.82*sin(a),y+1.13*r*.82*cos(a),z+2),r*.095)
    }
    bead(antique,center,.56*r,.65*r,.22*r)
    bead(gem,new V(0,y,z+.15*r),.39*r,.5*r,.23*r)
  }
  pendant(1029,164,42)
  pendant(1236,158,18)
  // A pair of fine swags joins the clasp to the outer belt medallions.
  for(const s of [-1,1]){
    for(const depth of [26,42]){
      const chain=steps(36,t=>{
        const a=.15+1.19*t
        return new V(s*(176-22*t**4)*sin(a),1008+23*t-depth*sin(t*PI),19+151*cos(a))
      })
      edge(gold,chain,1.55)
      for(let i=2;i<36;i+=4)bead(gold,chain[i],2.8)
      if(depth===42){
        const p=chain[18].clone()
        p.y-=9
        bead(gold,p,7,10,7)
        p.z+=5
        bead(gem,p,4,6,4)
      }
    }
  }
  // Stacked bracelets align with the tilted forearms, not the world axes.
  for(const s of [-1,1]){
    const axis=new V(-.67*s,1,-.32).normalize()
    const along=new V(1,.67*s,0).normalize()
    const across=new V().crossVectors(along,axis).normalize()
    for(const [t,r,thick] of [[-16,32,2],[-7,34,3.3],[3,35,1.7],[13,36,2.4],[51,40,3.6]]){
      const center=new V(353*s,954,s>0?10:14).addScaledVector(axis,t)
      const ring=steps(32,u=>center.clone().addScaledVector(along,.91*r*sin(u*tau)).addScaledVector(across,r*cos(u*tau)))
      edge(t===3?antique:gold,ring,thick)
      if(t===51)for(let i=0;i<32;i+=4)bead(gem,ring[i],4.3)
    }
  }
  // Soft calf boots with folded cuffs, welt, stacked heel and gold cord.
  for(const s of [-1,1]){
    const boot=[
      [0,151,26,51,123],[13,151,26,51,123],[24,151,26,50,122],
      [40,149,17,48,110],[61,145,-3,43,83],[90,141,-26,40,57],
      [117,140,-36,39,50],[141,140,-39,40,48],[153,140,-39,46,53],
      [166,140,-39,41,49],[185,140,-41,43,50],[222,139,-46,50,57],
      [275,137,-49,61,66],[316,133,-51,69,73],[356,133,-49,70,74],
      [395,128,-46,67,70],[419,125,-41,66,71],[427,123,-40,72,74],
      [454,116,-29,70,72],[463,115,-28,69,72]]
    function shoe(u,v,extra=0){
      const [y,x,z,w,d]=at(boot,v),a=tau*u
      const round=k=>Math.sign(k)*pow(abs(k),mix(.65,1,smooth(y,30,105)))
      return new V(s*(x+(w+extra)*round(sin(a))+13*max(0,cos(a))*(1-smooth(y,35,96))),y,z+(d+extra)*round(cos(a)))
    }
    for(const [l,h,m] of [[0,1,ink],[1,17,leather],[17,19,deep]]){
      add(m,grid(32,2*(h-l),(u,t)=>shoe(u,mix(l,h,t))))
    }
    add(ink,grid(32,1,(u,v)=>shoe(u,0).lerp(new V(s*151,0,26),v)))
    for(const k of [1,8,17,18.7])edge(k===1?antique:gold,steps(36,u=>shoe(u,k,1)),k===1?1.7:2.5)
    for(const d of [-1,1])edge(antique,steps(50,t=>shoe(.045*d*sin(5*PI*t),mix(9,17,t),2)),2.4)
    for(let i=0;i<6;i++)bead(gold,shoe(0,9+i*1.6,3),4.7)
  }
  for(const [mat,list] of piles){
    const g=mergeGeometries(list)
    const pos=g.attributes.position,indices=[],weights=[]
    for(let i=0;i<pos.count;i++){
      const y=pos.getY(i),x=pos.getX(i)
      let a,b,t
      if(abs(x)>235){
        a=x>0?14:22;b=a;t=0
      }else if(y<500){
        a=x>0?2:6;b=a+1;t=1-smooth(y,66,156)
      }else if(y<1100){a=0;b=9;t=.32}
      else if(y<1190){
        const blend=smooth(y,1100,1190)
        indices.push(0,9,10,0)
        weights.push(.68*(1-blend),.32*(1-blend),blend,0)
        continue
      }
      else if(y<1280){a=10;b=11;t=smooth(y,1170,1280)}
      else{a=11;b=x>0?12:20;t=smooth(abs(x),40,144)*smooth(y,1280,1350)*.78}
      indices.push(a,b,0,0);weights.push(1-t,t,0,0)
    }
    g.scale(.001,.001,.001)
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
    mount(g,mat,'Kaftan · '+mat.color.getHexString())
    for(const item of list)item.dispose()
  }
  return trains(root,rig,{jade,deep,gold,antique,sash})
}

// Deform both sides in the pelvis frame. The gold borders and lining are
// sampled from the same surface as the pleats, so they follow every fold.
function trains(root,rig,{jade,deep,gold,antique,sash}){
  const hip=rig.bones[0],frame=new T.Group()
  frame.position.setFromMatrixPosition(root.getObjectByName('char1').matrixWorld)
  frame.scale.setScalar(.001)
  hip.attach(frame)
  const parts=[]
  const add=(mat,n,m,fn)=>{
    const g=grid(n,m,()=>new V())
    const mesh=new T.Mesh(g,mat)
    mesh.frustumCulled=false
    frame.add(mesh)
    parts.push({g,n,m,fn})
  }
  let beat=0,pace=0,lift=0
  const toe=new V()
  for(const s of [-1,1]){
    function fall(u,t,extra=0){
      const hang=smooth(t,.02,.37),back=smooth(u,.14,.91)
      const spread=smooth(t,0,.65)
      const wave=sin(beat-6*t+s*.4)
      const angle=mix(.022+1.13*spread+.42*pace*smooth(t,.05,.34),PI,u)
      const folds=sin(27*u+.58*sin(6*t+beat*.4))*1.1+.4*cos(49*u-3*t)
      const pleat=(5+13*spread)*folds*smooth(t,0,.21)*sin(PI*u)
      const hem=538+336*back+50*sin(PI*u)+23*cos(3*PI*u)
      const w=153+65*smooth(t,0,.20)+91*t*t+14*pace*hang
      const depth=120+61*smooth(t,0,.19)+54*t+12*pace*smooth(t,.01,.10)
      const swing=t*t*(14+27*pace)*sin(beat-5*t)
      const x=s*(w+pleat+extra)*sin(angle)+swing
      const z=19-27*smooth(t,.03,.24)+(depth+pleat+extra)*cos(angle)-
        t*t*103-pace*smooth(t,.11,1)*(353+99*back)-pace*hang*(22+54*back)+pace*wave*15*t
      // Lift the train from its inside, with a gradual falloff out to the
      // side slits and hem. A shared lift keeps the back seam together.
      const flare=smooth(-z,140,346)*smooth(pace,.34,.92)
      const drop=1020-t*hem+pace*t*t*(98+76*back+24*wave)+11*t*wave
      const clearance=lift+155-(max(0,-z-505)*.78)-.00075*x*x
      const y=mix(drop,(drop+clearance+Math.hypot(drop-clearance,60))*.5+extra*1.25,flare)
      return new V(x,y,z)
    }
    add(jade,64,42,(u,t)=>fall(u,t))
    add(deep,6,40,(u,t)=>fall(u*.075,t,2.2))
    add(deep,64,4,(u,v)=>fall(u,.936+.064*v,2.5))
    for(const offset of [0,.014,.062])add(gold,1,42,(u,t)=>fall(offset+u*.006,t,4))
    for(const offset of [.946,.982,.994])add(gold,64,1,(u,v)=>fall(u,offset+.006*v,4))
    add(antique,1,144,(u,t)=>fall(.032+.014*cos(t*PI*31)+u*.007,t,5))
    add(gold,160,1,(u,v)=>fall(u,.959+.009*sin(PI*30*u)+.005*v,4))
    // Short over-panels fan out over the hips.
    const layer=(u,t,e=0)=>fall(u,t*(.24+.46*sin(PI*u/2)),6+16*t*t+e)
    add(deep,50,21,(u,t)=>layer(u,t))
    for(const offset of [.918,.978])add(gold,64,1,(u,t)=>layer(u,offset+.016*t,2))
    add(antique,160,1,(u,t)=>layer(u,.941+.014*cos(PI*u*30)+.012*t,3))
    add(gold,1,18,(u,t)=>layer(u*.009,t,2))
  }
  return (seconds,speed,dt)=>{
    beat=seconds*tau
    pace=speed
    const previous=lift
    lift=0
    for(const k of [3,4,7,8]){
      frame.worldToLocal(rig.bones[k].getWorldPosition(toe))
      lift=max(lift,toe.y*smooth(-toe.z,102,285))
    }
    lift=max(lift,previous-dt*1600)
    for(const {g,n,m,fn} of parts){
      const pos=g.attributes.position
      for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
        const p=fn(i/n,j/m)
        pos.setXYZ(j*(n+1)+i,p.x,p.y,p.z)
      }
      pos.needsUpdate=true
      g.computeVertexNormals()
    }
  }
}
