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
// The game covers almost four metres per cycle at full speed. The support
// phase is short, followed by a long rear extension and a folded recovery.
const sprintKeys=[
  [0,.224,0,-.048],[.068,.036,0,.01],[.14,-.185,0,.16],
  [.21,-.365,.012,.52],[.31,-.505,.058,.82],[.405,-.553,.118,.99],
  [.50,-.48,.203,1.12],[.59,-.335,.25,1.13],[.69,-.106,.203,.84],
  [.775,.094,.141,.48],[.858,.27,.103,.166],[.928,.338,.061,-.04],
  [1,.224,0,-.048]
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
  let move=0,sprint=0,phase=0,clock=0,still=0
  /** @param {ReturnType<typeof import('../../app/dar-night/actors').actor>['motion'] | null} [drive] */
  function pose(mode,dt,drive=null){
    root.updateWorldMatrix(true,false)
    world.setFromRotationMatrix(local.extractRotation(root.matrixWorld))
    local.copy(root.matrixWorld).invert()
    clock+=dt
    if(drive){
      const {stride,cycle}=drive
      move=stride
      sprint=s(drive.speed,1.65,4.65)
      // Match the existing distance-based steps, including footfall events.
      if(drive.roll)phase=.088
      else if(stride>.01)phase=cycle/TAU
      else phase=0
    }else{
      move=damp(move,mode==='idle'?0:1,10,dt)
      sprint=damp(sprint,mode==='run'?1:0,8,dt)
      phase+=dt*mix(.885,1.41,sprint)*(.22+.78*move)
    }
    const a=phase*TAU,r=sprint,m=move
    const progress=drive?.roll ? 1-drive.roll : 0
    const tuck=s(progress,0,.27)*(1-s(progress,.71,1))
    const lead=drive&&cos(drive.dashAngle)<0 ? -1 : 1
    const reachTime=lead>0 ? progress : 1-progress
    const brace=tuck*s(reachTime,.06,.23)*(1-s(reachTime,.27,.465))
    const curl=(q,x,y=0,z=0)=>tuck ? q.slerp(rotation(x,y,z),tuck) : q
    const swing=cos(a+.13),weight=sin(a+.23)
    const action=drive?.action??0
    still=damp(still,drive&&m<.06&&!drive.roll&&!action?1:0,5,dt)
    const idle=still*(1-m)*(1-action)
    const breath=sin(clock*1.93),drift=sin(clock*.91)
    const bob=drive?mix(-.021-.011*cos(2*a-.31),.004-.032*cos(2*a-1.02),r)
      :mix(-.035-.016*cos(2*a-.31),-.05-.032*cos(2*a-1.56),r)
    const sway=mix(.022,.009,r)*weight*m
    const yaw=(drive?1:-1)*swing*m*mix(.103,.12,r)+idle*.15
    const roll=.035*m*weight+idle*.047
    const offset=new V(sway+idle*(.033+.007*drift),bob*m+idle*(.006*breath-.008),drive ? .032*m*r : 0)
    if(drive){
      const h=drive.hips.position
      offset.lerp(new V(h.x,h.y-.934-drive.lift,h.z),action)
    }
    hip.position.copy(bindHip).addScaledVector(offset,100)
    // Run from the hips through the ribs. Counter-pitch the neck to keep
    // the gaze level. A locked backpedal needs much less forward drive.
    const push=drive ? m*r*(.43+.57*max(0,drive.forward))*(1-action) : 0
    orient('Hips',curl(rotation(.016*m+.114*push,yaw,roll),-.12,.12*lead))
    const lean=m*mix(.024,drive ? .204 : .157,r)+push*(.32+.024*cos(2*a-.4))-idle*(.03+.014*breath)
    const torso=drive?.spine.quaternion??new Q()
    const head=torso.clone().multiply(drive?.head.quaternion??new Q())
    orient('Spine02',curl(rotation(lean*(drive ? .8 : .55),yaw*.46,roll*.45).slerp(new Q().slerp(torso,.38),action),.45,.09*lead,.11*lead))
    orient('Spine01',curl(rotation(lean*.94,-yaw*.42,-roll*.36).slerp(new Q().slerp(torso,.72),action),.89,-.09*lead,.19*lead))
    orient('Spine',curl(rotation(lean,-yaw*.98,-roll*.65).slerp(torso,action),1.18,-.19*lead,.24*lead))
    orient('neck',curl(rotation(lean*.54,-yaw*.39,-roll*.19).slerp(torso.clone().slerp(head,.62),action),1.56,-.51*lead,.29*lead))
    const glance=idle*s(cos(clock*.77-2.4),.52,1)
    orient('Head',curl(rotation(.008*sin(clock*1.8)+lean*.2-.043*idle+.096*glance,
      -yaw*.11-.21*glance+.036*drift*idle,.009*sin(a)*m-.034*idle).slerp(head,action),2.07,-.86*lead,.19*lead))
    for(const sign of [1,-1]){
      const side=sign===1?'Left':'Right'
      const delayed=drive?sign===1:sign===-1
      const f=(phase+1+(delayed ? .5 : 0))%1
      const upper=side+'UpLeg',lower=side+'Leg',foot=side+'Foot'
      const ankle=rest[foot].p.clone(),thigh=point(rest[upper].b).applyMatrix4(local)
      const w=path(walk,f),j=path(drive?sprintKeys:run,f)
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
        goal.z=mix(goal.z,ankle.z+step.z,m*mix(.42-.22*r,1,lateral))
        goal.z-=idle*sign*.091
        goal.x+=sign*drive.coil*.051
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
      const shin=dir.multiplyScalar(d).sub(knee)
      if(tuck){
        // Stagger the knees and fold the heels under the pelvis.
        const stagger=sign*lead
        const lift=1.95+.17*stagger
        knee.normalize().lerp(new V(.22*sign,-cos(lift),sin(lift)),tuck)
        shin.normalize().lerp(new V(-.14*sign,-.9,-.43+.11*stagger),tuck)
      }
      aim(upper,lower,knee)
      aim(lower,foot,shin)
      orient(foot,curl(rotation(pitch,-sign*m*.065,0),.76,-sign*.095))
      // Relax the shoulders and counter-rotate the arms with a delayed
      // wrist. Keep the elbows below the sternum throughout the sprint.
      const arm=side+'Arm',fore=side+'ForeArm',hand=side+'Hand'
      const beat=drive?-cos(a+.39)*sign:cos(a-.14)*sign
      const focus=sign<0?idle:0
      const angle=beat*m*mix(.287,drive ? .685 : .566,r)+.061+.21*r+.116*push
        +idle*.09-focus*(.38+.045*breath)
      const abduction=.33-.105*m+.041*r+.018*sign*sin(a)+idle*(.13+.052*breath)+.19*focus
      const controls=drive?.arms[slot]
      const shoulder=controls&&torso.clone().multiply(controls.upper.quaternion)
      const elbow=controls&&shoulder.clone().multiply(controls.arm.quaternion)
      const bicep=new V(sign*abduction,-cos(angle),-sin(angle))
      const plant=brace*(sign===lead ? 1 : .64)
      if(tuck)bicep.lerp(new V(.43*sign,-.85,.45),tuck)
        .lerp(new V(.27*sign,-.28,.96),plant)
      aim(arm,fore,bicep,shoulder,action)
      const bend=angle-(.37+.18*m+.686*r+.086*m*sign*sin(a))
        -focus*(1.29+.11*breath+.22*glance)-idle*.17
      const reachArm=new V(sign*(.255-.16*m-.15*r-.165*m*max(0,-beat)+.74*focus),-cos(bend),-sin(bend))
      if(tuck)reachArm.lerp(new V(-sign*.29,-.89,-.11),tuck)
        .lerp(new V(-sign*.28,-.14,1),plant)
      const forePose=aim(fore,hand,reachArm,elbow,action)
      const wrist=rotation(.85*bend+.105*sin(a-.52)*m*sign+.27*focus,-sign*.095-.28*focus,sign*(-.20-.135*r)+.29*focus)
      if(controls){
        // The source hand hangs at an angle in bind pose. Straighten the
        // wrist on release, keeping the curling motion during wind-up.
        const flex=controls.palm.rotation.x
        wrist.slerp(forePose.multiply(rotation(flex-.56*s(flex,.23,.46),0,0)),action)
      }
      orient(hand,curl(wrist,.04-plant*.54,-sign*.25))
    }
    root.updateMatrixWorld(true)
    return {phase,speed:m*(.36+.64*r),move:m,run:r,idle,tuck,progress}
  }
  return pose
}
