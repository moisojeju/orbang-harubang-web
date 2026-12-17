import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';

const face = document.querySelector('#face');
const box = document.querySelector('#avatar3d');
const toggle = document.querySelector('#avatar3dToggle');
const angle = document.querySelector('#avatar3dAngle');
const message = document.querySelector('#avatar3dStatus');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let side=false, center, scene, renderer, model, camera, controls, frameId=0, epoch=0, level=0, resize, rafMs=0, wanted=false;
const yAxis=new THREE.Vector3(0,1,0), xAxis=new THREE.Vector3(1,0,0), zAxis=new THREE.Vector3(0,0,1);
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
  const old=renderer;renderer=null;old?.dispose();disposeObject(model);model=null;scene=null;controls=null;camera=null;
  box.replaceChildren();updateUI(false,hint);toggle.disabled=false;box.dataset.state='classic';
}
function changePose(id,axis,value){
 const p=controls[id];p.node.quaternion.copy(p.q).multiply(new THREE.Quaternion().setFromAxisAngle(axis,value));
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
 const glance=(face.classList.contains('thinking')?.10:.085*Math.sin(s*(state?2.5:1.3)))*m;
 changePose('eyeL',zAxis,glance);changePose('eyeR',zAxis,glance);
 const pitch=(face.classList.contains('thinking')?.12:.045*Math.sin(s*1.9))*m;
 controls.eyeL.node.rotateOnAxis(xAxis,pitch);controls.eyeR.node.rotateOnAxis(xAxis,pitch);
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
