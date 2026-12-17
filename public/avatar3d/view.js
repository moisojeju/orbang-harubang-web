import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';

const face = document.querySelector('#face');
const box = document.querySelector('#avatar3d');
const toggle = document.querySelector('#avatar3dToggle');
const angle = document.querySelector('#avatar3dAngle');
const message = document.querySelector('#avatar3dStatus');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let side=false, center, scene, renderer, model, camera, controls, frameId=0, epoch=0, level=0, resize, rafMs=0, wanted=false;
const zAxis=new THREE.Vector3(0,0,1), glanceDelta=new THREE.Vector3();
let eyes=null, moustache=null, moustacheLevel=0;
const prefKey='orbang-avatar-style-v1';
function savedClassic(){try{return localStorage.getItem(prefKey)==='classic';}catch{return false;}}
function saveStyle(style){try{localStorage.setItem(prefKey,style);}catch{}}
const parts={'arm':'Arm.R','wrist':'Wrist.R','jaw':'Jaw','eyeL':'Eye.L','eyeR':'Eye.R'};
function updateUI(on,hint=''){angle.hidden=!on;face.classList.toggle('avatar3d-active',on);box.hidden=!on;toggle.textContent=on?'기존 캐릭터로 돌아가기':'3D 하르방 보기';toggle.setAttribute('aria-pressed',String(on));message.textContent=hint;}
function aim(){if(!camera||!center)return;camera.position.copy(center).add(side?new THREE.Vector3(2.4,1.2,8):new THREE.Vector3(0,0,8));camera.lookAt(center);angle.textContent=side?'정면 보기':'비스듬히 보기';angle.setAttribute('aria-pressed',String(side));box.dataset.angle=side?'angled':'front';}
function disposeObject(obj) {
  obj?.traverse(o=>{o.geometry?.dispose();if(o.material){for(const mat of [].concat(o.material))mat.dispose();}});
}
function restore(hint='') {
  wanted=false;side=false;++epoch;if(frameId)cancelAnimationFrame(frameId);frameId=0;resize?.disconnect();
  const old=renderer;renderer=null;old?.dispose();disposeObject(model);model=null;scene=null;controls=null;eyes=null;moustache=null;moustacheLevel=0;camera=null;
  box.replaceChildren();updateUI(false,hint);toggle.disabled=false;box.dataset.state='classic';
}
function changePose(id,axis,value){
 const p=controls[id];p.node.quaternion.copy(p.q).multiply(new THREE.Quaternion().setFromAxisAngle(axis,value));
}
// Pupil meshes are separate from the whites; move the pupils on the front of
// each eyeball, rather than rolling the eye bones around their own axes.
const easy=t=>t*t*(3-2*t);
const blinkInterval=speaking=>(speaking?2.35:3.55)+Math.random()*(speaking?1.65:2.05);
const gazeSteps=[[0,0],[-.021,.006],[.026,-.008],[.012,.018],[-.028,-.011],[.021,.008],[-.013,.012]];
function eyeParts(rig,white){
 const pupil=rig.children.find(child=>child.isMesh);
 if(!pupil||!white?.isMesh)return null;
 const neutral=pupil.position.clone(), orientation=rig.quaternion.clone().invert();
 return {pupil,white,neutral,orientation,whiteScale:white.scale.clone(),pupilScale:pupil.scale.clone()};
}
function drawEyes(s,speaking,thinking,m){
 if(!eyes)return;
 if(!m){
  eyes.next=0;eyes.blinkAt=-1;eyes.gazeAt=0;eyes.speaking=false;
  for(const eye of eyes.pairs){eye.pupil.position.copy(eye.neutral);eye.pupil.scale.copy(eye.pupilScale);eye.white.scale.copy(eye.whiteScale);}
  box.dataset.blink='0.000';box.dataset.gaze='0.000,0.000';return;
 }
 if(!eyes.next||s-eyes.next>1.5){eyes.next=s+blinkInterval(speaking);eyes.blinkAt=-1;}
 if(speaking&&!eyes.speaking&&s-eyes.blinkAt>.72)eyes.next=Math.min(eyes.next,s+.57+Math.random()*.24);
 eyes.speaking=speaking;
 if(s>=eyes.next){eyes.blinkAt=s;eyes.next=s+blinkInterval(speaking);}
 const bt=s-eyes.blinkAt;
 const closure=bt>=0&&bt<.188?(bt<.073?easy(bt/.073):1-easy((bt-.073)/.115)):0;
 if(!eyes.gazeAt){eyes.gazeAt=s;eyes.holdUntil=s+.4;eyes.from=[0,0];eyes.to=[0,0];}
 if(eyes.thinking!==thinking||s>=eyes.holdUntil){
  eyes.from=eyes.current;eyes.gazeAt=s;eyes.thinking=thinking;
  const next=gazeSteps[++eyes.step%gazeSteps.length], strength=speaking?1:.68;
  eyes.to=thinking?[.023,.017]:[next[0]*strength,next[1]*strength];
  eyes.holdUntil=s+.8+Math.random()*.85;
 }
 const g=easy(Math.min(1,Math.max(0,(s-eyes.gazeAt)/.205)));
 const gx=eyes.from[0]+(eyes.to[0]-eyes.from[0])*g,gy=eyes.from[1]+(eyes.to[1]-eyes.from[1])*g;
 eyes.current=[gx,gy];
 const open=1-.93*closure;
 for(const eye of eyes.pairs){
  eye.white.scale.copy(eye.whiteScale);eye.white.scale.y*=open;
  eye.pupil.scale.copy(eye.pupilScale);eye.pupil.scale.y*=open;
  glanceDelta.set(gx,(gy-.008)*open+.008,-2.6*(gx*gx+gy*gy)).applyQuaternion(eye.orientation);
  eye.pupil.position.copy(eye.neutral).add(glanceDelta);
 }
 box.dataset.blink=closure.toFixed(3);box.dataset.gaze=gx.toFixed(3)+','+gy.toFixed(3);
}
// Each curl rotates about its inner end, keeping the roots attached above the lip.
function curlPivot(mesh,side){
 if(!mesh?.isMesh||!mesh.parent)return null;
 const anchor=new THREE.Vector3(side*.018,2.105,.713);
 const pivot=new THREE.Group();pivot.position.copy(anchor);
 mesh.parent.add(pivot);pivot.add(mesh);mesh.position.sub(anchor);
 return {pivot,anchor,side};
}
function drawMoustache(s,speaking,voice,m){
 if(!moustache)return;
 if(!m)moustacheLevel=0;
 else{
  moustacheLevel+=(voice-moustacheLevel)*(voice>moustacheLevel?.53:.31);
  if(!speaking&&moustacheLevel<.005)moustacheLevel=0;
 }
 const energ=moustacheLevel;
 for(const {pivot,anchor,side} of moustache){
  const syllable=.5+.5*Math.sin(s*12.5+side*.68);
  pivot.position.y=anchor.y+energ*(.014+.009*syllable);
  // Mirrored rotation lifts both outside tips, with a small offset in the twitch.
  pivot.rotation.z=side*energ*(.105+.044*syllable);
 }
 box.dataset.moustache=energ.toFixed(3);
}
function draw(t){
 if(!wanted||!renderer||!controls)return;
 frameId=requestAnimationFrame(draw);
 if(t-rafMs<30||document.hidden)return;rafMs=t;
 const sample=window.orbangAvatarFrame;const state=face.classList.contains('talking');
 const voice=state && Number.isFinite(sample?.mouth)?Math.min(1,Math.max(0,sample.mouth)):0;
 level+=(voice-level)*.45;
 const s=t/1000,m=reduced.matches?0:1;
 const lift=(state?(.13*Math.sin(s*7.7)+.08*level):.027*Math.sin(s*1.55))*m;
 changePose('arm',zAxis,lift);changePose('wrist',zAxis,lift*(state?1.35:.9));
 controls.jaw.node.scale.copy(controls.jaw.scale);controls.jaw.node.scale.z*=.32+.68*level;
 drawEyes(s,state,face.classList.contains('thinking'),m);
 drawMoustache(s,state,voice,m);
 try{renderer.render(scene,camera);box.dataset.speaking=String(state);box.dataset.mouth=level.toFixed(3);}
 catch{restore('3D 표시 문제로 기존 캐릭터로 돌아왔어요.');}
}
async function enable(){
 if(wanted)return;wanted=true;const token=++epoch;toggle.disabled=true;message.textContent='3D 캐릭터 불러오는 중…';
 try{
  renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));
  renderer.setClearColor(0,0);
  renderer.domElement.setAttribute('aria-label','말하는 하하하하르방 3D 캐릭터');
  renderer.domElement.setAttribute('role','img');
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();if(epoch===token)restore('3D 표시 문제로 기존 캐릭터로 돌아왔어요.');},{once:true});
  const gltf=await new GLTFLoader().loadAsync(new URL('./harubang.glb',import.meta.url).href);
  if(token!==epoch){disposeObject(gltf.scene);return;}
  model=gltf.scene;controls={};
  // The Blender mesh was posed with a two-degree lean; keep the torso upright in both camera views.
  const bodyName='하르방 몸체';
  const body=model.getObjectByName(bodyName)||model.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(bodyName));
  if(!body)throw Error('Avatar torso missing');
  body.quaternion.identity();

  for(const [id,name] of Object.entries(parts)){
   const node=model.getObjectByName(name) || model.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));if(!node)throw Error('Avatar joint missing: '+name);
   controls[id]={node,q:node.quaternion.clone(),scale:node.scale.clone()};
  }
  const find=name=>model.getObjectByName(name)||model.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
  const pairs=[eyeParts(controls.eyeL.node,find('눈 흰자')),eyeParts(controls.eyeR.node,find('눈 흰자.001'))];
  eyes=pairs.every(Boolean)?{pairs,next:0,blinkAt:-1,gazeAt:0,holdUntil:0,speaking:false,thinking:false,step:0,current:[0,0]}:null;
  const curls=[find('말린 콧수염'),find('말린 콧수염.001')];
  moustache=curls.every(x=>x?.isMesh&&x.parent)?curls.map((mesh,i)=>curlPivot(mesh,i===0?-1:1)):null;
  scene=new THREE.Scene();scene.add(model,new THREE.HemisphereLight(0xfff4df,0x645a4e,2.15));
  const key=new THREE.DirectionalLight(0xffe6c2,2.5);key.position.set(-3,5,6);scene.add(key);
  const rim=new THREE.DirectionalLight(0xdce8ff,1.1);rim.position.set(4,3,-4);scene.add(rim);
  const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());center=bounds.getCenter(new THREE.Vector3());
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.79;
  camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,100);
  aim();
  function fit(){
   if(!renderer)return;const w=Math.max(1,box.clientWidth),h=Math.max(1,box.clientHeight),aspect=w/h;
   const half=Math.max(size.y*.553,size.x*.66/aspect);
   camera.top=half;camera.bottom=-half;camera.left=-half*aspect;camera.right=half*aspect;camera.updateProjectionMatrix();renderer.setSize(w,h,false);
  }
  box.replaceChildren(renderer.domElement);updateUI(true);fit();
  renderer.render(scene,camera);box.dataset.state='3d';
  resize=new ResizeObserver(fit);resize.observe(box);
  frameId=requestAnimationFrame(draw);
 } catch (error) {console.warn('3D avatar unavailable:',error.message);if(token===epoch)restore('이 기기에서 3D를 표시하지 못해 기존 캐릭터를 유지했어요.');}
 finally {if(token===epoch)toggle.disabled=false;}
}
if(face&&box&&toggle&&angle&&message){
 angle.addEventListener('click',()=>{side=!side;aim();});
 toggle.hidden=false;
 toggle.addEventListener('click',()=>{if(wanted){saveStyle('classic');restore();}else{saveStyle('3d');enable();}});
 const variant=new URLSearchParams(location.search).get('avatar');
 if(variant==='3d'||(variant!=='classic'&&!savedClassic()))enable();
}
