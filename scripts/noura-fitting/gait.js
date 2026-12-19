import * as T from 'three'

const V=T.Vector3,Q=T.Quaternion
const {sin,cos,PI,sqrt,min,max,abs}=Math,TAU=2*PI
const {smoothstep:s,lerp:mix,damp}=T.MathUtils
const rotation=(x,y,z)=>new Q().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const point=b=>b.getWorldPosition(new V())

// The auto-rig spreads influence across both legs and too far up the calf.
// Split at the inseam, keeping a shared pelvis and soft knee transition.
export function fitLegs(body){
  const {skinWeight:w,skinIndex:j,position:p}=body.geometry.attributes
  const bones=body.skeleton.bones
  const index=name=>bones.findIndex(b=>b.name===name)
  const pelvis=index('Hips')
  for(const side of ['Left','Right']){
    const thigh=index(side+'UpLeg'),shin=index(side+'Leg')
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      if((x>0)!==(side==='Left')||abs(x)>.225||y<.16||y>.942)continue
      const upper=s(y,.404+.15*z,.566+.12*z)
      const hip=s(y,.785,.941)
      const across=(1-s(abs(x),0,.05))*s(y,.754,.844)
      const anchor=hip+(1-hip)*across
      j.setXYZW(i,thigh,shin,pelvis,0)
      w.setXYZW(i,(1-anchor)*upper,(1-anchor)*(1-upper),anchor,0)
    }
  }
  w.needsUpdate=j.needsUpdate=true
}

// Each key gives a phase, ankle travel, clearance above the floor and
// foot pitch. The first half is the planted part of the gait cycle.
// Nonuniform cubic interpolation lets the boots roll through toe-off.
const walk=[
  [0,.224,0,-.105],[.08,.152,0,0],[.29,-.037,0,0],
  [.46,-.19,0,.038],[.56,-.273,0,.235],[.62,-.301,.008,.394],
  [.715,-.199,.036,.34],[.81,.027,.049,.115],[.91,.209,.034,-.08],
  [.965,.243,.012,-.137],[1,.224,0,-.105]
]
const run=[
  [0,.214,0,.003],[.105,.033,0,.017],[.21,-.148,0,.081],
  [.32,-.292,0,.42],[.43,-.418,.09,.835],[.525,-.39,.166,1.04],
  [.63,-.208,.171,.91],[.745,.045,.138,.51],[.854,.264,.098,.154],
  [.934,.301,.039,-.023],[1,.214,0,.003]
]
function path(keys,phase){
  let i=0
  while(i<keys.length-2&&keys[i+1][0]<phase)i++
  const a=keys[i],b=keys[i+1]
  const l=keys[i-1]||keys.at(-2),r=keys[i+2]||keys[1]
  const h=b[0]-a[0],t=(phase-a[0])/h
  return [1,2,3].map(k=>{
    const m=h*(b[k]-l[k])/(b[0]-l[0]+(i===0?1:0))
    const n=h*(r[k]-a[k])/(r[0]-a[0]+(i===keys.length-2?1:0))
    return mix(a[k],b[k],t*t*(3-2*t))+t*(1-t)*(m*(1-t)-n*t)
  })
}

export function gait(root){
  root.updateMatrixWorld(true)
  const rest={}
  const world=new Q(),local=new T.Matrix4()
  for(const b of root.getObjectByName('char1').skeleton.bones){
    rest[b.name]={b,p:point(b),q:b.getWorldQuaternion(new Q())}
  }
  function orient(name,delta){
    const {b,q}=rest[name]
    b.quaternion.copy(b.parent.getWorldQuaternion(new Q()).invert()).multiply(world).multiply(delta).multiply(q)
    b.updateWorldMatrix(false,false)
  }
  function aim(name,end,direction,action=null,blend=0){
    const a=rest[end].p.clone().sub(rest[name].p).normalize()
    const q=new Q().setFromUnitVectors(a,direction.normalize())
    if(action){
      const down=new Q().setFromUnitVectors(a,new V(0,-1,0))
      q.slerp(action.clone().multiply(down),blend)
    }
    orient(name,q)
    return q
  }
  const hip=rest.Hips.b,bindHip=hip.position.clone()
  let move=0,sprint=0,phase=0,clock=0,previous=0
  /** @param {ReturnType<typeof import('../../app/dar-night/actors').actor>['motion'] | null} [drive] */
  function pose(mode,dt,drive=null){
    root.updateWorldMatrix(true,false)
    world.setFromRotationMatrix(local.extractRotation(root.matrixWorld))
    local.copy(root.matrixWorld).invert()
    clock+=dt
    if(drive){
      const {stride,run,cycle}=drive
      move=stride
      sprint=run
      // Match the existing distance-based steps, including footfall events.
      if(stride>.01)phase+=((cycle/TAU-previous+1.5)%1)-.5
      else phase=0
      previous=cycle/TAU
    }else{
      move=damp(move,mode==='idle'?0:1,10,dt)
      sprint=damp(sprint,mode==='run'?1:0,8,dt)
      phase+=dt*mix(.885,1.41,sprint)*(.22+.78*move)
    }
    const a=phase*TAU,r=sprint,m=move
    const swing=cos(a+.13),weight=sin(a+.23)
    const bob=mix(-.035-.016*cos(2*a-.31),-.05-.032*cos(2*a-1.56),r)
    const sway=mix(.022,.009,r)*weight*m
    const yaw=-swing*m*mix(.103,.12,r)
    const roll=.035*m*weight
    const action=drive?.action??0
    const offset=new V(sway,bob*m,0)
    if(drive){
      const h=drive.hips.position
      offset.lerp(new V(h.x,h.y-.934-drive.lift,h.z),action)
    }
    hip.position.copy(bindHip).addScaledVector(offset,100)
    orient('Hips',rotation(.016*m,yaw,roll))
    const lean=m*mix(.024,.157,r)
    const torso=drive?.spine.quaternion??new Q()
    const head=torso.clone().multiply(drive?.head.quaternion??new Q())
    orient('Spine02',rotation(lean*.55,yaw*.46,roll*.45).slerp(new Q().slerp(torso,.38),action))
    orient('Spine01',rotation(lean*.88,-yaw*.42,-roll*.36).slerp(new Q().slerp(torso,.72),action))
    orient('Spine',rotation(lean,-yaw*.98,-roll*.65).slerp(torso,action))
    orient('neck',rotation(lean*.38,-yaw*.39,-roll*.19).slerp(torso.clone().slerp(head,.62),action))
    orient('Head',rotation(.008*sin(clock*1.8)+lean*.25,-yaw*.11,.009*sin(a)*m).slerp(head,action))
    for(const sign of [1,-1]){
      const side=sign===1?'Left':'Right'
      const delayed=drive?sign===1:sign===-1
      const f=(phase+1+(delayed ? .5 : 0))%1
      const upper=side+'UpLeg',lower=side+'Leg',foot=side+'Foot'
      const ankle=rest[foot].p.clone(),thigh=point(rest[upper].b).applyMatrix4(local)
      const w=path(walk,f),j=path(run,f)
      const [z,clear,pitch]=w.map((v,k)=>mix(v,j[k],r)*m)
      // Rotate about the sole's contact edge rather than the ankle.
      const pivot=pitch<0?-.058:.177
      const height=ankle.y*cos(pitch)+pivot*sin(pitch)
      const goal=new V(mix(ankle.x,sign*(.065+.006*cos(TAU*f)),m),
        height+max(0,clear),ankle.z+z)
      const slot=sign===1?1:0
      if(drive){
        const step=drive.feet[slot]
        const lateral=min(1,abs(drive.across)+max(0,-drive.forward))
        goal.x=mix(goal.x,step.x+sign*.096,lateral*m)
        goal.z=mix(goal.z,ankle.z+step.z,m*(.42+.58*lateral))
        goal.x+=sign*(drive.dodge*.147+drive.coil*.051)
        goal.z+=sign*(drive.lunge+(sign===1?.33:.54)*drive.kneel)
      }
      const dir=goal.clone().sub(thigh)
      const l1=rest[upper].p.distanceTo(rest[lower].p),l2=rest[lower].p.distanceTo(ankle)
      // Ease into extension instead of snapping into a locked knee.
      const reach=l1+l2-.001
      const d=reach-.005*Math.log1p(Math.exp((reach-dir.length())/.005))
      dir.normalize()
      const along=(l1*l1-l2*l2+d*d)/(2*d)
      const pole=new V(sign*.078,0,1)
      pole.addScaledVector(dir,-pole.dot(dir)).normalize()
      const knee=dir.clone().multiplyScalar(along).addScaledVector(pole,sqrt(max(0,l1*l1-along*along)))
      aim(upper,lower,knee.clone())
      aim(lower,foot,dir.multiplyScalar(d).sub(knee))
      orient(foot,rotation(pitch,-sign*m*.065,0))
      // Relax the shoulders and counter-rotate the arms with a delayed
      // wrist. Keep the elbows below the sternum throughout the sprint.
      const arm=side+'Arm',fore=side+'ForeArm',hand=side+'Hand'
      const beat=cos(a-.14)*sign
      const angle=beat*m*mix(.287,.566,r)+.061+.21*r
      const abduction=.33-.105*m+.041*r+.018*sign*sin(a)
      const controls=drive?.arms[slot]
      const shoulder=controls&&torso.clone().multiply(controls.upper.quaternion)
      const elbow=controls&&shoulder.clone().multiply(controls.arm.quaternion)
      aim(arm,fore,new V(sign*abduction,-cos(angle),-sin(angle)),shoulder,action)
      const bend=angle-(.37+.18*m+.686*r+.086*m*sign*sin(a))
      const forePose=aim(fore,hand,new V(sign*(.255-.16*m-.15*r-.165*m*max(0,-beat)),-cos(bend),-sin(bend)),elbow,action)
      const wrist=rotation(.85*bend+.105*sin(a-.52)*m*sign,-sign*.095,sign*(-.20-.135*r))
      if(controls){
        // The source hand hangs at an angle in bind pose. Straighten the
        // wrist on release, keeping the curling motion during wind-up.
        const flex=controls.palm.rotation.x
        wrist.slerp(forePose.multiply(rotation(flex-.56*s(flex,.23,.46),0,0)),action)
      }
      orient(hand,wrist)
    }
    root.updateMatrixWorld(true)
    return {phase,speed:m*(.36+.64*r),move:m,run:r}
  }
  return pose
}
