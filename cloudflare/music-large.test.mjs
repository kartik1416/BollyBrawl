import assert from 'node:assert/strict';
const base=process.env.QUESTION_TEST_URL||'http://127.0.0.1:8812';if(!/^http:\/\/(localhost|127\.0\.0\.1):/.test(base))throw Error('Local Worker only.');if(!process.env.QUESTION_ADMIN_PASSWORD)throw Error('Set QUESTION_ADMIN_PASSWORD.');let cookie='',trackId;
async function call(path,body,status=200){const binary=body instanceof Uint8Array,r=await fetch(base+'/api/question-library/'+path,{method:body===undefined?'GET':'POST',headers:{Origin:base,'Content-Type':binary?'application/octet-stream':'application/json',Cookie:cookie},...(body===undefined?{}:{body:binary?body:JSON.stringify(body)})});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return {r,data};}
try{
 const login=await call('login',{email:'admin@123.com',password:process.env.QUESTION_ADMIN_PASSWORD});cookie=login.r.headers.get('set-cookie').split(';')[0];
 await call('music/begin',{uploadId:crypto.randomUUID(),title:'Oversized',size:120*1048576+1},413);
 const uploadId=crypto.randomUUID(),size=120*1048576,first=(await call('music/begin',{uploadId,title:'Local 120 MB silent test',size})).data,chunk=first.chunkSize;
 for(let i=0;i<size/chunk;i++){
  const bytes=new Uint8Array(chunk);if(i===0){const v=new DataView(bytes.buffer),put=(n,s)=>[...s].forEach((c,j)=>bytes[n+j]=c.charCodeAt(0));put(0,'RIFF');v.setUint32(4,size-8,true);put(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);put(36,'data');v.setUint32(40,size-44,true);}
  const part=(await call('music/part?id='+uploadId+'&index='+i,bytes)).data;assert.equal(part.received,(i+1)*chunk);
  if(i===0){assert.equal((await call('music/part?id='+uploadId+'&index=0',bytes)).data.next,1);await call('music/finish',{uploadId},400);assert.equal((await call('music/begin',{uploadId,title:'Local 120 MB silent test',size})).data.next,1);}
 }
 const library=(await call('music/finish',{uploadId})).data,track=library.tracks.find(t=>t.uploadId===uploadId);trackId=track.id;assert.equal(track.size,size);assert.equal(track.enabled,false);
 const streamed=await fetch(base+track.url,{headers:{Range:'bytes=0-9437183'}});assert.equal(streamed.status,206);let total=0;for await(const bytes of streamed.body)total+=bytes.length;assert.equal(total,9*1048576);
 const tail=await fetch(base+track.url,{headers:{Range:'bytes='+(size-16)+'-'}});assert.equal((await tail.arrayBuffer()).byteLength,16);
 const head=await fetch(base+track.url,{method:'HEAD'});assert.equal(Number(head.headers.get('Content-Length')),size);
 console.log('120 MB upload passed: bounded parts, duplicate retry, resume, incomplete/oversize rejection, draft-only finalize, 9 MB streamed range, final-byte range and HEAD.');
}finally{if(cookie){const state=(await call('music/state')).data;if(trackId)await call('music/delete',{id:trackId,version:state.version});await call('logout',{});}}
