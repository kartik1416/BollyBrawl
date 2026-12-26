import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {Reflector} from 'three/addons/objects/Reflector.js';

export function createRenderQuality(renderer,scene,camera){
 const coarse=matchMedia('(pointer:coarse)').matches,reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;let quality='balanced',composer=null,reflection=null,width=1,height=1;
 try{quality=localStorage.getItem('bollybrawl.quality')||(coarse?'performance':'balanced');}catch{}
 const pmrem=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();scene.environment=pmrem.fromScene(room,.06).texture;scene.environmentIntensity=.34;room.dispose();pmrem.dispose();
 function configure(value){quality=['performance','balanced','cinematic'].includes(value)?value:'balanced';try{localStorage.setItem('bollybrawl.quality',quality);}catch{}
  renderer.setPixelRatio(Math.min(devicePixelRatio,quality==='performance'?1:quality==='cinematic'?1.75:1.35));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const key=scene.children.find(o=>o.isDirectionalLight&&o.castShadow);if(key){const size=quality==='cinematic'?2048:1024;key.shadow.mapSize.set(size,size);key.shadow.map?.dispose();key.shadow.map=null;}
  if(quality!=='performance'&&!composer){composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));composer.addPass(new UnrealBloomPass(new THREE.Vector2(width,height),.18,.45,1.15));composer.addPass(new OutputPass());}
  if(quality==='performance'&&composer){for(const pass of composer.passes)pass.dispose?.();composer.dispose();composer=null;}
  if(quality==='cinematic'&&!reflection){reflection=new Reflector(new THREE.PlaneGeometry(5.6,1.7),{textureWidth:512,textureHeight:256,color:0x555f6c,clipBias:.004});reflection.rotation.x=-Math.PI/2;reflection.position.set(0,.061,.35);scene.add(reflection);}
  if(quality!=='cinematic'&&reflection){scene.remove(reflection);reflection.dispose();reflection.geometry.dispose();reflection=null;}
  resize(width,height);document.documentElement.dataset.quality=quality;const control=document.getElementById('visual-quality');if(control)control.value=quality;
 }
 function resize(w,h){width=w;height=h;renderer.setSize(w,h);if(composer){composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(w,h);}}
 function render(arena){if(reflection)reflection.visible=quality==='cinematic'&&arena==='cinema';if(quality==='performance'||!composer)renderer.render(scene,camera);else composer.render();}
 configure(quality);
 return {configure,resize,render,reduced,get quality(){return quality;}};
}
