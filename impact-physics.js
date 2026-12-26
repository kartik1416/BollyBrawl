import * as THREE from 'three';

// Jolt runs cosmetic secondary bodies. Match damage and timing stay authoritative
// in combat.js, including on devices where WASM cannot initialize.
export function createImpactPhysics(scene){
 let J=null,world=null,bodyInterface=null,acc=0,status='loading',failure=null;
 const debris=[],torsos=[],geometry=new THREE.BoxGeometry(.035,.035,.035),material=new THREE.MeshStandardMaterial({color:0xc6ac83,roughness:.92});
 const ready=import('./vendor/jolt/jolt-physics.wasm.js').then(async module=>{
  J=await module.default({locateFile:file=>new URL('./vendor/jolt/'+file,import.meta.url).href});
  const settings=new J.JoltSettings(),filter=new J.ObjectLayerPairFilterTable(2);filter.EnableCollision(0,1);filter.EnableCollision(1,1);
  const bp=new J.BroadPhaseLayerInterfaceTable(2,2);bp.MapObjectToBroadPhaseLayer(0,new J.BroadPhaseLayer(0));bp.MapObjectToBroadPhaseLayer(1,new J.BroadPhaseLayer(1));
  settings.mObjectLayerPairFilter=filter;settings.mBroadPhaseLayerInterface=bp;settings.mObjectVsBroadPhaseLayerFilter=new J.ObjectVsBroadPhaseLayerFilterTable(bp,2,filter,2);
  world=new J.JoltInterface(settings);J.destroy(settings);bodyInterface=world.GetPhysicsSystem().GetBodyInterface();
  make(new J.BoxShape(new J.Vec3(12,.25,7),.01),0,-.19,0,false);
  for(let i=0;i<2;i++){const body=make(new J.CapsuleShape(.22,.18),i?1.65:-1.65,1.25,0,true);bodyInterface.SetGravityFactor(body.GetID(),0);torsos.push({body,baseX:i?1.65:-1.65,initialized:false});}
  status='ready';return true;
 }).catch(error=>{status='fallback';failure=String(error.message||error);console.warn('Secondary physics unavailable; deterministic combat remains active.',error);return false;});
 function make(shape,x,y,z,dynamic){const position=new J.RVec3(x,y,z),rotation=new J.Quat(0,0,0,1),settings=new J.BodyCreationSettings(shape,position,rotation,dynamic?J.EMotionType_Dynamic:J.EMotionType_Static,dynamic?1:0);settings.mRestitution=.24;settings.mFriction=.7;settings.mLinearDamping=dynamic?1.5:0;settings.mAngularDamping=3;const body=bodyInterface.CreateBody(settings);bodyInterface.AddBody(body.GetID(),J.EActivation_Activate);J.destroy(position);J.destroy(rotation);J.destroy(settings);return body;}
 function discard(item){bodyInterface.RemoveBody(item.body.GetID());bodyInterface.DestroyBody(item.body.GetID());scene.remove(item.mesh);}
 function hit(event,fighters){if(status!=='ready')return;const f=fighters?.[event.target],source=fighters?.[event.attacker],dir=source?.facing||1;
  if(f&&torsos[event.target]&&!event.blocked){bodyInterface.ActivateBody(torsos[event.target].body.GetID());const impulse=new J.Vec3(dir*(event.move==='kick'?16:10),1.5,0),point=new J.RVec3(f.x,event.y,.09);torsos[event.target].body.AddImpulse(impulse,point);J.destroy(impulse);J.destroy(point);}
  for(let i=0;i<(event.blocked?2:5);i++){if(debris.length>=36)discard(debris.shift());const body=make(new J.BoxShape(new J.Vec3(.0175,.0175,.0175),.005),event.x,event.y,0,true),velocity=new J.Vec3(dir*(.3+Math.random()*1.5),Math.random()*2,Math.random()-.5);body.SetLinearVelocity(velocity);J.destroy(velocity);const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=true;scene.add(mesh);debris.push({body,mesh,life:1.6});}
 }
 function reset(){if(!J)return;for(const item of debris)discard(item);debris.length=0;for(const torso of torsos)torso.initialized=false;acc=0;}
 function update(dt,fighters,active){if(status!=='ready')return;dt=Math.min(dt,.05);if(!active){if(debris.length)reset();return;}
  for(let i=0;i<torsos.length;i++){const t=torsos[i],f=fighters?.[i];if(!f)continue;t.baseX=f.x;const desiredY=1.25+f.y,p=t.body.GetPosition();
   if(!t.initialized||Math.abs(p.GetX()-f.x)>.65||f.hp<=0){const position=new J.RVec3(f.x,desiredY,0),rotation=new J.Quat(0,0,0,1),zero=new J.Vec3(0,0,0);bodyInterface.SetPositionAndRotation(t.body.GetID(),position,rotation,J.EActivation_Activate);t.body.SetLinearVelocity(zero);t.body.SetAngularVelocity(zero);J.destroy(position);J.destroy(rotation);J.destroy(zero);t.initialized=true;}
  }
  acc+=dt;while(acc>=1/60){for(let i=0;i<torsos.length;i++){const t=torsos[i],f=fighters?.[i];if(!f)continue;const p=t.body.GetPosition(),v=t.body.GetLinearVelocity(),q=t.body.GetRotation(),omega=t.body.GetAngularVelocity();if(Math.abs(f.x-p.GetX())>.01||Math.abs(1.25+f.y-p.GetY())>.01)bodyInterface.ActivateBody(t.body.GetID());const force=new J.Vec3((f.x-p.GetX())*2200-v.GetX()*180,(1.25+f.y-p.GetY())*2200-v.GetY()*180,-p.GetZ()*2200-v.GetZ()*180),torque=new J.Vec3(-q.GetX()*900-omega.GetX()*45,-q.GetY()*900-omega.GetY()*45,-q.GetZ()*900-omega.GetZ()*45);t.body.AddForce(force);t.body.AddTorque(torque);J.destroy(force);J.destroy(torque);}world.Step(1/60,1);acc-=1/60;}
  for(let i=debris.length-1;i>=0;i--){const item=debris[i];item.life-=dt;if(item.life<=0){discard(item);debris.splice(i,1);continue;}const p=item.body.GetPosition(),q=item.body.GetRotation();item.mesh.position.set(p.GetX(),p.GetY(),p.GetZ());item.mesh.quaternion.set(q.GetX(),q.GetY(),q.GetZ(),q.GetW());item.mesh.scale.setScalar(Math.min(1,item.life*4));}
 }
 function reaction(id,facing=1){const t=torsos[id];if(status!=='ready'||!t?.initialized)return {lean:0,shift:0};const q=t.body.GetRotation();return {lean:THREE.MathUtils.clamp(-2*q.GetZ()*facing,-.26,.26),shift:THREE.MathUtils.clamp(t.body.GetPosition().GetX()-t.baseX,-.065,.065)};}
 return {ready,hit,update,reset,reaction,get status(){return status;},snapshot:()=>({status,failure,bodies:debris.length+torsos.length+1})};
}
