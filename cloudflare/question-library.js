import {STARTER_QUESTIONS} from '../fantasy/starter-deck.js';
import {validatePublicQuestions} from '../fantasy/publishing.js';
import {QUESTION_ADMIN} from './question-admin-verifier.js';
import {readMusic,publicMusic,uploadMusic,saveMusic,deleteMusic,beginMusicUpload,appendMusicUpload,finishMusicUpload} from './music-library.js';

const enc=new TextEncoder(),prefix='qlib:',metaKey=prefix+'meta';
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
const unhex=value=>Uint8Array.from(value.match(/../g),v=>parseInt(v,16));
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const json=(value,status=200,headers={})=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
function cookie(token,url,age){return `fantasy_admin=${token}; HttpOnly; SameSite=Strict; Path=/api/question-library; Max-Age=${age}${url.protocol==='https:'?'; Secure':''}`;}
async function body(request,max=4*1024*1024){
 if(Number(request.headers.get('content-length'))>max)fail('Upload is too large.',413);
 const reader=request.body?.getReader();if(!reader)fail('Empty request.');
 const parts=[];let length=0;while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>max){await reader.cancel();fail('Upload is too large.',413);}parts.push(value);}
 const bytes=new Uint8Array(length);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
 try{return JSON.parse(new TextDecoder().decode(bytes));}catch{fail('Invalid request.');}
}
async function read(storage){
 const meta=await storage.get(metaKey);
 if(!meta)return {version:0,updated:null,questions:STARTER_QUESTIONS};
 const keys=Array.from({length:meta.chunks},(_,i)=>prefix+'deck:'+i),chunks=keys.length?await storage.get(keys):new Map();
 return {version:meta.version,updated:meta.updated,questions:keys.flatMap(key=>chunks.get(key)||[])};
}
async function write(storage,questions,expected){
 const old=await storage.get(metaKey)||{version:0,chunks:0};
 if(expected!==old.version)fail('Another admin changed the library. Reload the published library before publishing again.',409);
 const chunks={};for(let i=0;i<questions.length;i+=50)chunks[prefix+'deck:'+i/50]=questions.slice(i,i+50);
 const count=Math.ceil(questions.length/50);if(count)await storage.put(chunks);
 if(old.chunks>count)await storage.delete(Array.from({length:old.chunks-count},(_,i)=>prefix+'deck:'+(i+count)));
 const meta={version:old.version+1,updated:Date.now(),chunks:count};await storage.put(metaKey,meta);
 return {version:meta.version,updated:meta.updated,questions};
}
export async function handleQuestionLibrary(request,ctx){
 try{
  const url=new URL(request.url),action=url.pathname.slice('/api/question-library'.length)||'/',storage=ctx.storage;
  if(action==='/music'&&request.method==='GET')return json(publicMusic(await readMusic(storage)));
  if(action==='/'&&request.method==='GET'){
   const data=await storage.transaction(read);return json({...data,questions:data.questions.filter(q=>q.enabled)});
  }
  if(request.method!=='GET'&&request.headers.get('Origin')!==url.origin)fail('Request origin rejected.',403);
  if(action==='/login'&&request.method==='POST'){
   const ip=request.headers.get('CF-Connecting-IP')||'local',key=prefix+'attempt:'+hex(await crypto.subtle.digest('SHA-256',enc.encode(ip)));
   await storage.transaction(async tx=>{let attempts=await tx.get(key)||{count:0,until:Date.now()+900000};if(attempts.until<Date.now())attempts={count:0,until:Date.now()+900000};if(attempts.count>=5)fail('Too many attempts. Try again in 15 minutes.',429);attempts.count++;await tx.put(key,attempts);});
   const input=await body(request,2048),material=await crypto.subtle.importKey('raw',enc.encode(String(input.password||'')),'PBKDF2',false,['deriveBits']);
   const hash=hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:unhex(QUESTION_ADMIN.salt),iterations:100000,hash:'SHA-256'},material,256));
   let mismatch=hash.length^QUESTION_ADMIN.hash.length;for(let i=0;i<hash.length;i++)mismatch|=hash.charCodeAt(i)^QUESTION_ADMIN.hash.charCodeAt(i);
   if(String(input.email||'').trim().toLowerCase()!==QUESTION_ADMIN.email||mismatch)fail('Incorrect email or password.',401);
   await storage.delete(key);
   const sessions=await storage.list({prefix:prefix+'session:'});for(const [k,value] of sessions)if(value<Date.now())await storage.delete(k);
   const token=hex(crypto.getRandomValues(new Uint8Array(32)));await storage.put(prefix+'session:'+token,Date.now()+8*3600000);
   return json({ok:true},200,{'Set-Cookie':cookie(token,url,8*3600)});
  }
  const token=(request.headers.get('Cookie')||'').match(/(?:^|;\s*)fantasy_admin=([a-f0-9]{64})(?:;|$)/)?.[1];
  if(!token||(await storage.get(prefix+'session:'+token)||0)<Date.now())fail('Please sign in.',401);
  if(action==='/music/state'&&request.method==='GET')return json(await readMusic(storage));
  if(action==='/music/begin'&&request.method==='POST')return json(await beginMusicUpload(storage,await body(request,2048)));
  if(action==='/music/part'&&request.method==='POST')return json(await appendMusicUpload(request,storage));
  if(action==='/music/finish'&&request.method==='POST')return json(await finishMusicUpload(storage,await body(request,2048)));
  if(action==='/music/upload'&&request.method==='POST')return json(await uploadMusic(request,storage));
  if(action==='/music/save'&&request.method==='POST')return json(await saveMusic(storage,await body(request,16384)));
  if(action==='/music/delete'&&request.method==='POST')return json(await deleteMusic(storage,await body(request,2048)));
  if(action==='/logout'&&request.method==='POST'){await storage.delete(prefix+'session:'+token);return json({ok:true},200,{'Set-Cookie':cookie('',url,0)});}
  if(action==='/state'&&request.method==='GET')return json(await storage.transaction(read));
  if(action==='/publish'&&request.method==='POST'){
   const input=await body(request),checked=validatePublicQuestions(input.questions);
   if(checked.errors.length)return json({error:'The deck could not be published.',errors:checked.errors},422);
   if(!checked.questions.some(q=>q.enabled))fail('Enable at least one question before publishing.');
   if(input.confirmed!==true)fail('Confirm the publication checklist.');
   const result=await storage.transaction(tx=>write(tx,checked.questions,input.version));return json(result);
  }
  fail('Not found.',404);
 }catch(e){return json({error:e.status?e.message:'Question library is unavailable. Please retry.'},e.status||500);}
}
