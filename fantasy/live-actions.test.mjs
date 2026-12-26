import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {DEMO_QUESTIONS} from './schema.js';
const base=process.env.FANTASY_TEST_URL||'http://127.0.0.1:8812';
const clients=[];let host;
async function post(action,body){const r=await fetch(base+'/api/fantasy/'+action,{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify(body)});const data=await r.json();assert.equal(r.status,200,JSON.stringify(data));return data;}
async function until(check){for(let i=0;i<160;i++){if(check())return;await delay(25);}throw Error('Live action timed out.');}
async function open(session){const u=new URL('/api/fantasy/events',base);u.search=new URLSearchParams({code:session.code,token:session.token});u.protocol='ws:';const ws=new WebSocket(u),packets=[];ws.onmessage=e=>packets.push(JSON.parse(e.data));await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});const c={ws,packets,session};clients.push(c);return c;}
async function rpc(c,action,body={},id=crypto.randomUUID()){c.ws.send(JSON.stringify({id,action,body}));await until(()=>c.packets.some(p=>p.ack===id));return c.packets.find(p=>p.ack===id);}
try{
 host=await post('create',{size:2,game:1,name:'Alex',adult:true,consent:true,saveResults:true,questions:DEMO_QUESTIONS});const guest=await post('join',{code:host.code,name:'Blair',adult:true,consent:true,saveResults:true});
 const a=await open(host),b=await open(guest);await until(()=>a.packets.at(-1)?.state?.players.every(p=>p.connected));
 await post('partner',{...host,partnerId:guest.playerId});await post('partner',{...guest,partnerId:host.playerId});await post('start',host);
 let s=(await post('state',host)).state;const id=crypto.randomUUID(),body={questionId:s.question.id,answer:'YES',expectedGame:1,expectedIndex:0};
 assert.equal((await rpc(a,'answer',body,id)).ok,true);assert.equal((await rpc(a,'answer',body,id)).ok,true);
 assert.equal((await post('state',guest)).state.reveal,null);
 assert.equal((await rpc(a,'switch-propose',{game:2})).ok,true);assert.equal((await rpc(b,'switch-accept')).ok,true);
 s=(await post('state',host)).state;assert.equal(s.game,2);assert.equal(s.choices.some(c=>c.id==='BOTH'),true);
 assert.equal((await rpc(a,'answer',{...body,questionId:s.question.id})).status,409);
 for(const c of [a,b])assert.equal((await rpc(c,'answer',{questionId:s.question.id,answer:'BOTH',expectedGame:2,expectedIndex:0})).ok,true);
 s=(await post('state',host)).state;assert.equal(s.phase,'reveal');assert.equal(s.scores[0].points,1);
 await rpc(a,'switch-propose',{game:1});await rpc(b,'switch-accept');s=(await post('state',host)).state;assert.equal(s.game,1);assert.equal(s.yourAnswer,'YES');assert.equal(s.reveal,null);
 await rpc(b,'answer',{questionId:s.question.id,answer:'YES'});s=(await post('state',host)).state;assert.equal(s.phase,'reveal');
 const exported=await post('export',host);assert.equal(exported.history.length,2);assert.deepEqual(new Set(exported.history.map(h=>h.game)),new Set([1,2]));
 console.log('Live actions passed: authenticated WebSocket acknowledgements, duplicate handling, private partial answers, all-player switching, Both matches, stale-action rejection and combined history.');
}finally{if(host)await post('close',host).catch(()=>{});for(const c of clients)c.ws.close();}
