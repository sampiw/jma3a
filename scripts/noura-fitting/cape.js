import * as T from 'three'

const {sin,cos,PI,max,min,abs}=Math
const {smoothstep:s,lerp}=T.MathUtils
const V=T.Vector3
const rows=22,cols=14,width=cols+1
const index=(i,j)=>j*width+i
const at=(i,j)=>index(max(0,min(cols,i)),max(0,min(rows,j)))

// A fan-cut cape. Each gore has its own length, with a longer centre
// and gathered pleats between two clasps just behind the collarbones.
// Positions are in millimetres in a fixed frame, independent of hip yaw.
export function cape(root,material,gold,velvet,ruby,game=false){
  const body=root.getObjectByName('char1')
  const group=new T.Group()
  group.name='Nape cape'
  group.position.setFromMatrixPosition(body.matrixWorld)
  group.scale.setScalar(.001)
  root.add(group)
  root.updateMatrixWorld(true)
  const spine=body.skeleton.getBoneByName('Spine')
  const bind=spine.matrixWorld.clone().invert().multiply(group.matrixWorld)
  const transform=new T.Matrix4()
  const p=[],last=[],pins=[],anchors=[],constraints=[]
  const q=i=>1-2*i/cols
  const span=(t)=>112+146*(1-Math.exp(-3.1*t))+114*t
  const len=i=>1280-186*q(i)**2+27*cos(q(i)*PI*2)
  for(let i=0;i<=cols;i++){
    const x=q(i)
    anchors.push(new V(112*x,1383-9*x*x,-104+19*x*x))
    pins.push(new V())
  }
  for(let j=0;j<=rows;j++){
    const t=j/rows
    for(let i=0;i<=cols;i++){
      const x=q(i)
      const v=new V(span(t)*x,anchors[i].y-t*len(i)*.935,
        anchors[i].z-65*(1-Math.exp(-5*t))-207*t+16*sin(4*PI*x)*t)
      p.push(v)
      last.push(v.clone())
    }
  }
  function link(i,j,x,y,strength,distance){
    const a=index(i,j),b=index(x,y)
    constraints.push([a,b,distance||p[a].distanceTo(p[b]),strength,j===0?0:.5])
  }
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    if(j<rows)link(i,j,i,j+1,.99)
    if(j+2<=rows)link(i,j,i,j+2,.23)
    if(j&&i<cols)link(i,j,i+1,j,.78)
    if(j&&i+2<=cols)link(i,j,i+2,j,.34)
    if(j<rows&&i<cols)link(i,j,i+1,j+1,.25)
    if(j<rows&&i>0)link(i,j,i-1,j+1,.25)
  }
  const delta=new V(),prior=new V(),step=1/90
  let total=0,seconds=0,wind=0
  function simulate(speed){
    seconds+=step
    wind=T.MathUtils.damp(wind,speed,5,step)
    const gravity=9810*step*step
    for(let i=0;i<=cols;i++){
      p[i].copy(pins[i])
      for(let j=1;j<=rows;j++){
        const t=j/rows,k=index(i,j),v=p[k]
        prior.copy(v)
        v.addScaledVector(delta.subVectors(v,last[k]),.974-.039*t)
        last[k].copy(prior)
        const gust=sin(6.2*seconds-11*t+q(i)*1.7)+.38*cos(8*seconds-4*t+q(i)*6)
        v.y-=gravity*(1-wind*(.59+.78*gust)*t)
        v.z-=gravity*(.145+wind*(.82+1.05*t+.45*gust)+.19*t*gust)
        v.x+=gravity*(.11+.33*wind)*sin(seconds*2.75-4*t+q(i)*.53)*t
        // The cut opens gradually rather than stretching a rectangular sheet.
        const center=lerp(pins[0].x,pins[cols].x,.5)
        v.x+=.012*(center+span(t)*q(i)-v.x)
      }
    }
    for(let pass=0;pass<(game?3:5);pass++){
      for(const [ia,ib,d,k,f] of constraints){
        const a=p[ia],b=p[ib]
        delta.subVectors(b,a)
        delta.multiplyScalar(k*(1-d/max(1e-6,delta.length())))
        if(f)a.addScaledVector(delta,f)
        b.addScaledVector(delta,f-1)
      }
      for(let j=1;j<=rows;j++)for(let i=0;i<=cols;i++){
        const t=j/rows,k=index(i,j),v=p[k]
        const back=pins[i].z-84*(1-Math.exp(-17*t))-84*s(t,.12,.39)
        v.z=min(v.z,back-61*wind*s(t,.17,.55))
        // A short weighted yoke clears the ponytail. Increase the
        // allowed swing gradually down the back instead of a hard hinge.
        if(t<.43){
          const limit=83*(1-Math.exp(-17*t))+200*t+3100*max(0,t-.107)**2
          v.z=max(v.z,pins[i].z-limit)
        }
        v.y=max(39,v.y)
      }
    }
  }
  function cubic(a,b,c,d,t){
    return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
  }
  // Interpolate one surface for all fabric and embroidery, to prevent the
  // gold braid drifting away from a rippling edge.
  const aux=[new V(),new V(),new V(),new V()]
  const up=new V(),pin=new V()
  let gather=0, floor=0
  function surface(u,t,h=0){
    const x=u*cols,y=t*rows,i=Math.floor(x),j=Math.floor(y)
    for(let r=0;r<4;r++){
      const row=j+r-1
      const a=p[at(i-1,row)],b=p[at(i,row)],c=p[at(i+1,row)],d=p[at(i+2,row)]
      for(const dim of ['x','y','z'])aux[r][dim]=cubic(a[dim],b[dim],c[dim],d[dim],x-i)
    }
    const v=new V()
    for(const dim of ['x','y','z'])v[dim]=cubic(aux[0][dim],aux[1][dim],aux[2][dim],aux[3][dim],y-j)
    const ripple=sin(35*u+2*sin(t*4+u*7-seconds*2.35))+.36*sin(69*u-6*t+seconds*2.1)
    const billow=sin(13*t+2*u-seconds*(3+wind*3))+.43*cos(19*t-6*u-seconds*7)
    const fold=(8+16*t)*ripple*s(t,0,.22)+h+
      (13+39*wind)*s(t,.18,.84)*billow
    v.z-=fold*(1-.47*wind)
    v.y-=fold*.82*wind
    if(gather){
      // Keep the yoke attached while the loose train folds against the
      // rounded back. Apply the floor in the rotating cloth frame.
      const k=min(cols-1,i)
      pin.copy(pins[k]).lerp(pins[k+1],x-k)
      const along=sin(t*PI*.5)
      pin.x+=(.5-u)*(165+43*billow)*along
      pin.y=lerp(pin.y,638+fold,along*along)
      pin.z=lerp(pin.z,-128,along)-192*sin(t*PI)-fold*along
      v.lerp(pin,gather)
      v.addScaledVector(up,max(0,floor-up.dot(v)))
    }
    return v
  }
  const passes=[]
  function patch(mat,n,m,fn){
    if(game){
      n=max(1,Math.round(n*.56))
      m=max(1,Math.round(m*.54))
    }
    const g=new T.PlaneGeometry(1,1,n,m)
    const mesh=new T.Mesh(g,mat)
    mesh.frustumCulled=false
    group.add(mesh)
    const pos=g.attributes.position
    pos.setUsage(T.DynamicDrawUsage)
    passes.push(()=>{
      for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
        const v=fn(i/n,j/m)
        pos.setXYZ(j*(n+1)+i,v.x,v.y,v.z)
      }
      pos.needsUpdate=true
      g.computeVertexNormals()
    })
  }
  patch(material,72,50,surface)
  if(!game){
    patch(gold,48,1,(u,v)=>surface(u,.003+.004*v,2))
    for(const sign of [1,-1]){
      const u=d=>sign===1?d:1-d
      patch(velvet,4,60,(a,t)=>surface(u(.043*a),t,1.7))
      for(const off of [.002,.037])patch(gold,1,72,(a,t)=>surface(u(off+.004*a),t,3.2))
      for(const side of [1,-1])patch(gold,1,270,(a,t)=>surface(u(.018+side*.012*sin(PI*t*39)+.003*a),t,3.4))
    }
    patch(velvet,100,3,(u,v)=>surface(u,.966+.034*v,1.5))
    for(const t of [.965,.995])patch(gold,100,1,(u,v)=>surface(u,t+.003*v,3))
    patch(gold,192,1,(u,v)=>surface(u,.979+.009*cos(u*PI*34)+.002*v,3))
  }
  // The bloodline seal hangs below the ponytail in the rear camera.
  for(const r of [.052,.072]){
    patch(gold,96,1,(u,v)=>{
      const a=2*PI*u,d=(r+.005*v)*(.83+.17*cos(8*a))
      return surface(.5+1.23*d*sin(a),.465+d*cos(a),3)
    })
  }
  patch(ruby,32,4,(u,v)=>surface(.5+.024*v*sin(2*PI*u),.465+.024*v*cos(2*PI*u),4))
  patch(gold,1,28,(u,t)=>surface(.498+.004*u,.511+.19*t,3))
  const clasp=new T.Group()
  group.add(clasp)
  clasp.matrixAutoUpdate=false
  for(const sign of [-1,1]){
    const tip=anchors[sign===1?0:cols]
    for(const [mat,size,z] of [[gold,14,0],[ruby,9,-6]]){
      const b=new T.Mesh(new T.OctahedronGeometry(size,1),mat)
      b.position.copy(tip);b.position.z+=z
      clasp.add(b)
    }
  }
  return (speed,dt,tuck=0)=>{
    gather=s(tuck,0,.82)
    if(gather){
      const e=group.matrixWorld.elements
      up.set(e[1],e[5],e[9]).normalize()
      floor=(.027-e[13])*1000
    }
    transform.copy(group.matrixWorld).invert().multiply(spine.matrixWorld).multiply(bind)
    clasp.matrix.copy(transform);clasp.matrixWorldNeedsUpdate=true
    for(let i=0;i<=cols;i++)pins[i].copy(anchors[i]).applyMatrix4(transform)
    total+=min(dt,.12)
    while(total>=step){simulate(speed);total-=step}
    for(const draw of passes)draw()
  }
}
