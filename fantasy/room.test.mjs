import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {DEMO_QUESTIONS} from './schema.js';
const base=process.env.FANTASY_TEST_URL||'http://127.0.0.1:4173';
const clients=[];
async function post(action,body,expected=200){if(['create','join'].includes(action))body={saveResults:true,...body};const r=await fetch(base+'/api/fantasy/'+action,{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify(body)});const data=await r.json();assert.equal(r.status,expected,JSON.stringify(data));return data;}
async function open(session){
 const packets=[],controller=new AbortController(),c={session,packets,close(){controller.abort();this.ws?.close();}};clients.push(c);
 const url=new URL('/api/fantasy/events',base);url.search=new URLSearchParams({code:session.code,token:session.token});
 if(session.transport==='sse'){
  const r=await fetch(url,{signal:controller.signal});assert.equal(r.status,200);const reader=r.body.getReader();
  c.read=(async()=>{let text='';try{while(true){const {done,value}=await reader.read();if(done)break;text+=new TextDecoder().decode(value,{stream:true});let end;while((end=text.indexOf('\n\n'))>=0){const line=text.slice(0,end);text=text.slice(end+2);if(line.startsWith('data: '))packets.push(JSON.parse(line.slice(6)));}}}catch(e){if(e.name!=='AbortError')throw e;}})();
 }else{
  url.protocol=url.protocol==='https:'?'wss:':'ws:';c.ws=new WebSocket(url);
  c.ws.onmessage=e=>packets.push(JSON.parse(e.data));await new Promise((resolve,reject)=>{c.ws.onopen=resolve;c.ws.onerror=reject;});
 }
 return c;
}
async function until(check){for(let i=0;i<160;i++){if(check())return;await delay(25);}throw Error('Timed out waiting for room state');}
try{
 const host=await post('create',{size:4,game:2,name:'Alex',adult:true,consent:true,questions:DEMO_QUESTIONS});
 const sessions=[host];for(const name of ['Blair','Casey','Drew'])sessions.push(await post('join',{code:host.code,name,adult:true,consent:true}));
 for(const s of sessions)await open(s);
 await until(()=>clients.every(c=>c.packets.at(-1)?.state?.players.every(p=>p.connected)));
 for(let i=0;i<4;i++)await post('partner',{...sessions[i],partnerId:sessions[i%2?i-1:i+1].playerId});
 await post('start',sessions[1],403);await post('state',{...host,token:'wrong'},403);await post('start',host);
 let state=(await post('state',host)).state;
 await post('answer',{...host,questionId:state.question.id,answer:sessions[2].playerId},400);
 for(let i=0;i<3;i++)await post('answer',{...sessions[i],questionId:state.question.id,answer:sessions[i].playerId});
 for(const session of sessions){const snapshot=(await post('state',session)).state;assert.equal(snapshot.reveal,null);assert.equal(snapshot.phase,'question');assert.equal(snapshot.history,undefined);assert.equal(snapshot.answers,undefined);assert.equal(snapshot.players.some(p=>p.token),false);}
 await post('next',host,400);await post('answer',{...sessions[3],questionId:state.question.id,answer:'NONE'});
 state=(await post('state',host)).state;assert.equal(state.phase,'reveal');assert.equal(state.reveal.length,4);
 const exported=await post('export',host);assert.equal(exported.history.length,1);assert.equal(exported.history[0].answers.length,4);
 for(let i=0;i<3;i++)await post('next',sessions[i]);assert.equal((await post('state',host)).state.index,0);await post('next',sessions[3]);assert.equal((await post('state',host)).state.index,1);
 clients[3].close();await until(()=>clients[0].packets.at(-1)?.state?.paused);await post('pause',{...host,paused:false},400);
 const reconnected=await open(sessions[3]);await until(()=>reconnected.packets.at(-1)?.state?.players.every(p=>p.connected));await post('pause',{...host,paused:false});
 await post('leave',host);await until(()=>clients[1].packets.at(-1)?.closed);await post('state',host,404);
 const saved=await post('results',host);assert.equal(saved.history.length,1);assert.equal(saved.history[0].answers.length,4);assert.equal(saved.sessionId,host.sessionId);assert.equal(saved.players.some(p=>p.token),false);
 await post('results',{...host,token:'wrong'},403);await post('delete-results',host);await post('results',sessions[1],404);
 const many=Array.from({length:1200},(_,i)=>({...DEMO_QUESTIONS[0],id:'bulk-'+i,sort_order:i}));const big=await post('create',{size:2,game:1,name:'Host',adult:true,consent:true,questions:many});assert.equal((await post('state',big)).state.total,1200);await post('leave',big);
 console.log('Room integration passed: four seats, pair confirmation, no early answer leaks, shared reveal, all-ready advance, disconnect/reconnect, saved results after close, authenticated deletion and 1,200-card deck.');
}finally{for(const c of clients)c.close();}
