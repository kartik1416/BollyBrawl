import * as THREE from 'three';

export function createBattleEffects(renderer,scene){
 let context=null,effect=null,status='loading',time=0,error=null;
 const count=512,positions=new Float32Array(count*3),velocities=new Float32Array(count*3),birth=new Float32Array(count).fill(-100),colours=new Float32Array(count*3);let cursor=0;
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('velocity',new THREE.BufferAttribute(velocities,3));geometry.setAttribute('birth',new THREE.BufferAttribute(birth,1));geometry.setAttribute('color',new THREE.BufferAttribute(colours,3));
 const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,vertexColors:true,blending:THREE.AdditiveBlending,uniforms:{now:{value:0},size:{value:renderer.getPixelRatio()*15}},vertexShader:`attribute vec3 velocity;attribute float birth;varying vec3 tint;varying float fade;uniform float now;uniform float size;void main(){float age=now-birth;fade=step(0.,age)*(1.-smoothstep(.08,.42,age));vec3 p=position+velocity*max(age,0.);p.y-=3.8*age*age;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(size/max(1.,-mv.z),1.,9.);tint=color;}`,fragmentShader:`varying vec3 tint;varying float fade;void main(){float r=length(gl_PointCoord-vec2(.5));gl_FragColor=vec4(tint,fade*(1.-smoothstep(.1,.5,r)));}`});
 const points=new THREE.Points(geometry,material);points.frustumCulled=false;scene.add(points);
 const ready=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='./vendor/effekseer/effekseer.js';script.onload=resolve;script.onerror=reject;document.head.append(script);}).then(()=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Effect runtime timed out')),15000);window.effekseer.initRuntime('./vendor/effekseer/effekseer.wasm',()=>{clearTimeout(timer);resolve();},()=>{clearTimeout(timer);reject(Error('Effect runtime unavailable'));});})).then(()=>{
  context=window.effekseer.createContext();context.init(renderer.getContext());context.setRestorationOfStatesFlag(true);
  return new Promise((resolve,reject)=>{effect=context.loadEffect('./vendor/effekseer/impact-ring.efk',.015,resolve,reject);});
 }).then(()=>{status='ready';return true;}).catch(e=>{status='fallback';error=String(e?.message||e);console.warn('Effekseer unavailable; GPU impact particles remain active.');return false;});
 function hit(event,dir=1){const color=new THREE.Color(event.blocked?0x78cfff:event.signature?0xff6e35:0xffd389),amount=event.blocked?10:22;
  for(let i=0;i<amount;i++){const n=cursor++%count;positions.set([event.x,event.y,.12],n*3);velocities.set([dir*(.2+Math.random()*1.9),Math.random()*2-.2,(Math.random()-.5)*1.5],n*3);birth[n]=time;colours.set([color.r*1.5,color.g*1.5,color.b*1.5],n*3);}
  for(const key of ['position','velocity','birth','color'])geometry.attributes[key].needsUpdate=true;
  if(status==='ready'){const handle=context.play(effect,event.x,event.y,.09);handle?.setScale(.35,.35,.35);handle?.setRotation(0,Math.PI/2,0);handle?.setAllColor(event.blocked?120:255,event.blocked?200:185,event.blocked?255:90,200);handle?.setSpeed(2.8);}
 }
 function update(dt){time+=dt;material.uniforms.now.value=time;if(status==='ready')context.update(Math.min(dt,.05)*60);}
 function draw(camera){if(status!=='ready')return;context.setProjectionMatrix(camera.projectionMatrix.elements);context.setCameraMatrix(camera.matrixWorldInverse.elements);context.draw();renderer.resetState();}
 return {ready,hit,update,draw,get status(){return status;},snapshot:()=>({status,error,particles:Math.min(cursor,count)})};
}
