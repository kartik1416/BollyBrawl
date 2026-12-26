import assert from 'node:assert/strict';
const base=process.env.QUESTION_TEST_URL||'http://127.0.0.1:8812';if(!/^http:\/\/(localhost|127\.0\.0\.1):/.test(base))throw Error('Run this upload test against a local Worker only.');
if(!process.env.QUESTION_ADMIN_PASSWORD)throw Error('Set QUESTION_ADMIN_PASSWORD.');let cookie='',state;
async function call(path,body,status=200,headers={}){const r=await fetch(base+'/api/question-library/'+path,{method:body===undefined?'GET':'POST',headers:{Origin:base,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...headers},...(body===undefined?{}:{body:typeof body==='string'||body instanceof Uint8Array?body:JSON.stringify(body)})});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return {r,data};}
await call('music/upload?title=test',new Uint8Array(44),401,{'X-Upload-Id':crypto.randomUUID()});
const auth=await call('login',{email:'admin@123.com',password:process.env.QUESTION_ADMIN_PASSWORD});cookie=auth.r.headers.get('set-cookie').split(';')[0];
const original=(await call('music/state')).data;if(original.tracks.length)throw Error('Use a clean local test playlist.');
// A short silent WAV validates upload/streaming without supplying any music.
const wav=new Uint8Array(8044),v=new DataView(wav.buffer),put=(at,text)=>[...text].forEach((c,i)=>wav[at+i]=c.charCodeAt(0));put(0,'RIFF');v.setUint32(4,8036,true);put(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);put(36,'data');v.setUint32(40,8000,true);
try{
 const id=crypto.randomUUID();state=(await call('music/upload?title=Silent%20test%20A',wav,200,{'Content-Type':'application/octet-stream','X-Upload-Id':id})).data;
 const duplicate=await call('music/upload?title=Silent%20test%20A',wav,200,{'Content-Type':'application/octet-stream','X-Upload-Id':id});assert.equal(duplicate.data.tracks.length,1);
 state=(await call('music/upload?title=Silent%20test%20B',wav,200,{'Content-Type':'application/octet-stream','X-Upload-Id':crypto.randomUUID()})).data;assert.equal((await call('music')).data.tracks.length,0);
 const tracks=[...state.tracks].reverse().map(t=>({id:t.id,title:t.title,enabled:true}));
 await call('music/save',{version:state.version-1,tracks,confirmed:true},409);state=(await call('music/save',{version:state.version,tracks,confirmed:true})).data;
 const publicList=await (await fetch(base+'/api/question-library/music')).json();assert.equal(publicList.tracks.length,2);assert.equal(publicList.tracks[0].title,'Silent test B');assert.equal(publicList.tracks.some(t=>t.uploadId),false);
 const range=await fetch(base+publicList.tracks[0].url,{headers:{Range:'bytes=0-43'}});assert.equal(range.status,206);assert.equal((await range.arrayBuffer()).byteLength,44);assert.equal(range.headers.get('Content-Type'),'audio/wav');
 await call('music/upload?title=Invalid',new Uint8Array(44),400,{'X-Upload-Id':crypto.randomUUID()});
 console.log('Music library passed: auth, upload deduplication, draft-only uploads, public publishing, ordering, version checks, streaming ranges and invalid file rejection.');
}finally{
 state=(await call('music/state')).data;for(const t of [...state.tracks])state=(await call('music/delete',{id:t.id,version:state.version})).data;await call('logout',{});
}
