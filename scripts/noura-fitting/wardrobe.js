import {dress} from './dress'
import {bloodOath} from './blood-oath'
import {gait} from './gait'
import {seals} from '../../app/dar-night/seal'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { styleHair } from './ponytail'

async function start(){
 const {scene:root,animations}=await new GLTFLoader().loadAsync(MODEL,e=>{
   if(e.lengthComputable)document.querySelector('output').textContent='Loading Noura… '+Math.round(100*e.loaded/e.total)+'%'
 })
 const animateHair=styleHair(root)
 const animateCloth=OATH?bloodOath(root):dress(root,MIDNIGHT)
 const animateGait=OATH?gait(root):null
 const aura=OATH?seals(root,new T.Group(),new T.Group()):null
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(27,1,.015,12)
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
 document.querySelector("main").appendChild(renderer.domElement)
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.toneMappingExposure=1.12
 scene.add(root,new T.HemisphereLight(0xfff5ed,0xab97a1,1.18))
 const shadow=new T.Mesh(new T.PlaneGeometry(1.33,.96),new T.ShaderMaterial({
   transparent:true,depthWrite:false,side:T.DoubleSide,
   vertexShader:'varying vec2 at;void main(){ at=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec2 at;void main(){gl_FragColor=vec4(.002,.006,.012,.87*(1.-smoothstep(.0,.5,length(at))));}'
 }))
 shadow.rotation.x=-Math.PI/2;shadow.position.y=-.013
 scene.add(shadow)
 const light=(col,p,x,y,z)=>{
   const l=new T.DirectionalLight(col,p)
   l.position.set(x,y,z);scene.add(l)
 }
 light(0xffdfc3,2.24,-3,3,4)
 light(0x91cdff,3.9,3,3,-3)
 light(0xffb067,2.3,-3,1,-4)
 const controls=new OrbitControls(cam,renderer.domElement)
 controls.minDistance=.54;controls.maxDistance=7
 controls.minPolarAngle=.85;controls.maxPolarAngle=2
 controls.enablePan=false
 const mixer=new T.AnimationMixer(root)
 const views=[[-.37,.857,4.86,-.045],[-.41,1.216,2.57,0],[OATH?-1.57:1.57,.857,4.86,-.1],[OATH?3.38:3.54,.857,4.86,OATH?-.31:-.1],[Math.PI,1.4,3.04,0]]
 let index=0,spin=false,mode='idle',time=0,previous=0
 const btn=id=>document.getElementById(id)
 const active=(el,on)=>el.setAttribute('aria-pressed',String(on))
 function view(i){
   index=i
   const [a,center,d,z]=views[i]
   // Clear the two rows of touch controls, even with Safari's bars expanded.
   const portrait=cam.aspect<1&&innerWidth<=700
   const y=center-(portrait&&i!==1?.105:0)
   const dist=d*Math.max(portrait?1.17:1,(i===1?.74:.545)/cam.aspect)
   controls.target.set(0,y,z)
   cam.position.set(dist*Math.sin(a),y+(i===1?.05:.16),z+dist*Math.cos(a))
   if(OATH&&i===2){
     controls.target.z=-.38
     cam.position.z=-.38
     cam.position.x=-Math.max(4.9,2.94/cam.aspect)
   }
   cam.fov=i===4?(cam.aspect<1?66:55):27
   cam.updateProjectionMatrix()
   if(i===4){
     const tall=cam.aspect<1, zoom=tall?3.28:3.04
     controls.target.x=tall?-.34:-.595
     cam.position.set(controls.target.x,1.4+zoom*Math.tan(.06),-zoom)
   }
   controls.update()
   document.querySelectorAll('[data-view]').forEach((b,k)=>active(b,i===k))
 }
 function rotate(on){spin=on;active(btn('spin'),on)}
 function motion(name){
   if(animateGait){
     mode=name
     document.querySelectorAll('[data-motion]').forEach(b=>active(b,b.dataset.motion===mode))
     return
   }
   mixer.stopAllAction()
   mode=name;time=0
   if(name!=='idle')mixer.clipAction(animations.find(c=>c.name===name)).play()
   document.querySelectorAll('[data-motion]').forEach(b=>active(b,b.dataset.motion===mode))
 }
 function resize(){
   const {clientWidth:w,clientHeight:h}=renderer.domElement.parentElement
   renderer.setPixelRatio(Math.min(1.5,devicePixelRatio,1120/h))
   renderer.setSize(w,h,false)
   cam.aspect=w/h;cam.updateProjectionMatrix()
   view(index)
 }
 const head=root.getObjectByName('Head')
 const pivot=head.getWorldPosition(new T.Vector3()),point=new T.Vector3()
 function draw(now){
   const dt=Math.min(.10,(now-previous)/1000)
   previous=now
   time+=dt
   if(animateGait){
     const state=animateGait(mode,dt)
     animateCloth(state.phase,state.speed,dt)
     animateHair(state.phase,state.speed)
   }else{
     mixer.update(dt)
     root.position.set(0,0,0)
     head.getWorldPosition(point)
     if(mode!=='idle')root.position.subVectors(pivot,point).multiplyScalar(index===1?.72:.15)
     const phase=time*(mode==='run'?1.6:1)
     animateCloth(phase,mode==='run'?1:mode==='walk'?.37:0,dt)
     animateHair(phase,mode==='run'?1:mode==='walk'?.48:0)
   }
   if(aura)aura(now*.001,dt,index===4,index!==4,0,true,0,0,0,3.04)
   if(spin) {
     cam.position.sub(controls.target).applyAxisAngle(new T.Vector3(0,1,0),dt*.43).add(controls.target)
     controls.update()
   }
   renderer.render(scene,cam)
   requestAnimationFrame(draw)
 }
 document.querySelectorAll('[data-view]').forEach((b,i)=>b.onclick=()=>{rotate(false);view(i)})
 document.querySelectorAll('[data-motion]').forEach(b=>b.onclick=()=>motion(b.dataset.motion))
 btn('spin').onclick=()=>rotate(!spin)
 controls.addEventListener('start',()=>rotate(false))
 addEventListener('resize',resize)
 resize();motion('idle')
 document.querySelector('output').remove()
 draw(performance.now())
}
start().catch(e=>{document.querySelector('output').textContent=e.message;console.error(e)})
