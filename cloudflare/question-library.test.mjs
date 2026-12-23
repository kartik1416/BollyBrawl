import assert from 'node:assert/strict';
import {DEMO_QUESTIONS} from '../fantasy/schema.js';
const base=process.env.QUESTION_TEST_URL||'http://127.0.0.1:8812';
if(!process.env.QUESTION_ADMIN_PASSWORD)throw Error('Set QUESTION_ADMIN_PASSWORD for the local admin integration check.');
if(!/^http:\/\/(localhost|127\.0\.0\.1):/.test(base))throw Error('This test modifies the library; run only against a local Worker.');
let cookie='';
async function call(path,body,status=200,options={}){
 const r=await fetch(base+'/api/question-library'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Origin:base,...(cookie?{Cookie:cookie}:{}),...options.headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return {r,data};
}
const initial=(await call('')).data;
await call('/state',undefined,401);await call('/publish',{questions:DEMO_QUESTIONS,version:0,confirmed:true},401);
await call('/login',{email:'admin@123.com',password:'wrong'},401);
const auth=await call('/login',{email:'admin@123.com',password:process.env.QUESTION_ADMIN_PASSWORD});cookie=auth.r.headers.get('set-cookie').split(';')[0];
assert.match(auth.r.headers.get('set-cookie'),/HttpOnly/);assert.match(auth.r.headers.get('set-cookie'),/SameSite=Strict/);
let state=(await call('/state')).data;
await call('/publish',{questions:DEMO_QUESTIONS,version:state.version,confirmed:true},403,{headers:{Origin:'https://example.net'}});
await call('/publish',{questions:DEMO_QUESTIONS,version:state.version-1,confirmed:true},409);
await call('/publish',{questions:[{...DEMO_QUESTIONS[0],question:'sexual content'}],version:state.version,confirmed:true},422);
await call('/publish',{questions:DEMO_QUESTIONS,version:state.version,confirmed:false},400);
const deck=Array.from({length:1200},(_,i)=>({...DEMO_QUESTIONS[i%6],id:'public-test-'+i,enabled:i%4!==0,sort_order:i}));
await call('/publish',{questions:deck,version:state.version,confirmed:true});
state=(await call('/state')).data;assert.equal(state.questions.length,1200);assert.equal((await call('')).data.questions.length,900);
const guest=await fetch(base+'/api/question-library');assert.equal((await guest.json()).questions.length,900);
await call('/publish',{questions:initial.questions,version:state.version,confirmed:true});
await call('/logout',{});await call('/state',undefined,401);
console.log('Question library passed: server authentication, CSRF protection, public enabled-only deck, 1,200-row persistence, version conflicts, content screening, and logout.');
