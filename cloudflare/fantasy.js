import {createSession,joinSession,findPlayer,applyAction,publicState,sessionRecord,sessionResult,historyQuestion,RESULT_LIFE,fail} from '../fantasy/state.js';
import {saveRecord,readRecord,deleteRecord,deleteActive,scheduleRecords} from './session-records.js';
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function routeFantasy(request,env){
 try{
  if(!env.FANTASY)return json({error:'Room service is not configured.'},503);
  const url=new URL(request.url),action=url.pathname.split('/').at(-1);
  if(!['create','join','events','partner','start','answer','next','next-set','pause','switch-propose','switch-accept','switch-decline','state','export','leave','end','results','delete-results'].includes(action))fail('Unknown action.',404);
  if(request.method!=='GET'&&request.headers.get('Origin')!==url.origin)fail('Request origin rejected.',403);
  if(action==='events'){
   const code=String(url.searchParams.get('code')||'').toUpperCase();if(!/^[A-Z2-9]{6}$/.test(code))fail('Enter a six-character room code.');
   // Browsers always supply Origin on WebSocket handshakes. CLI clients still need a valid seat token.
   if(request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)fail('Request origin rejected.',403);
   return env.FANTASY.getByName(code).fetch(request);
  }
  if(request.method!=='POST')fail('Method not allowed',405);
  if(Number(request.headers.get('content-length'))>4*1024*1024)fail('Question library is too large.',413);
  const raw=await request.text();if(raw.length>4*1024*1024)fail('Question library is too large.',413);
  let body;try{body=JSON.parse(raw);}catch{fail('Invalid request.');}
  if(['results','delete-results'].includes(action)&&!/^[a-f0-9-]{36}$/.test(body.sessionId||''))fail('Invalid session ID.');
  for(let attempt=0;attempt<3;attempt++){
   const code=action==='create'?Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>alphabet[n%alphabet.length]).join(''):String(body.code||'').toUpperCase();
   if(!/^[A-Z2-9]{6}$/.test(code))fail('Enter a six-character room code.');
   const r=await env.FANTASY.getByName(code).fetch(new Request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,code})}));
   if(action!=='create'||r.status!==409)return r;
  }
  fail('Please try creating a room again.',503);
 }catch(e){return json({error:e.status?e.message:'Could not contact the room. Please retry.'},e.status||500);}
}
async function readRoom(storage){
 const data=await storage.get('room');if(!data)return null;
 if(!data.sessionId){data.sessionId=crypto.randomUUID();data.resultExpires=data.created+RESULT_LIFE;await storage.put('room',data);}
 data.history=(data.history||[]).map(h=>({...h,game:h.game||data.game}));
 if(data.bankCounts){const keys=[1,2].flatMap(g=>Array.from({length:data.bankCounts[g]||0},(_,i)=>'bank:'+g+':'+i)),chunks=await storage.get(keys),banks={};for(const g of [1,2])banks[g]=Array.from({length:data.bankCounts[g]||0},(_,i)=>chunks.get('bank:'+g+':'+i)||[]).flat();return {...data,banks,questions:banks[data.game]};}
 const keys=Array.from({length:data.deckCount},(_,i)=>'deck:'+i),chunks=await storage.get(keys),questions=keys.flatMap(key=>chunks.get(key)||[]);
 return {...data,questions,banks:{1:data.game===1?questions:[],2:data.game===2?questions:[]},modes:data.modes||{}};
}
async function writeRoom(storage,room){
 const {questions,banks,...data}=room;
 if(!room.bankCounts){const chunks={},counts={};for(const g of [1,2]){const deck=banks?.[g]||(g===room.game?questions:[]);counts[g]=Math.ceil(deck.length/50);for(let i=0;i<deck.length;i+=50)chunks['bank:'+g+':'+i/50]=deck.slice(i,i+50);}await storage.put(chunks);data.bankCounts=counts;room.bankCounts=counts;if(room.deckCount){await storage.delete(Array.from({length:room.deckCount},(_,i)=>'deck:'+i));data.deckCount=room.deckCount=0;}}
 data.revision=room.revision=(room.revision||0)+1;
 await storage.put('room',data);
}
export class FantasyRoom{
 constructor(ctx){this.ctx=ctx;}
 sockets(){return this.ctx.getWebSockets().filter(ws=>ws.readyState===1);}
 connected(player){return this.sockets().some(ws=>ws.deserializeAttachment()?.id===player.id);}
 async room(){const r=await this.ctx.storage.transaction(readRoom);if(r&&Date.now()>r.expires){await this.end();return null;}return r;}
 broadcast(room){for(const ws of this.sockets())try{const player=findPlayer(room,ws.deserializeAttachment()?.token);ws.send(JSON.stringify({state:publicState(room,player,p=>this.connected(p))}));}catch{}}
 async fetch(request){
  try{
   const url=new URL(request.url),action=url.pathname.split('/').at(-1);
   if(action==='events'){
    const room=await this.room(),player=findPlayer(room,url.searchParams.get('token'));
    if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')fail('WebSocket required.',426);
    for(const ws of this.sockets())if(ws.deserializeAttachment()?.id===player.id)ws.close(1000,'Reconnected');
    const pair=new WebSocketPair();this.ctx.acceptWebSocket(pair[1]);pair[1].serializeAttachment({id:player.id,token:player.token});this.broadcast(room);
    return new Response(null,{status:101,webSocket:pair[0]});
   }
   const body=await request.json();let room,player,result;
   if(action==='results'||action==='delete-results'){
    let response;
    await this.ctx.storage.transaction(async storage=>{
     const active=await readRoom(storage);
     if(active?.sessionId===body.sessionId){
      if(action==='delete-results')fail('Close the room before deleting its saved results.',409);
      response=sessionResult(sessionRecord(active),body.token);
     }else{
      const record=await readRecord(storage,body.sessionId,body.token);
      if(action==='delete-results'){await deleteRecord(storage,body.sessionId);response={ok:true};}
      else response=sessionResult(record,body.token);
     }
    });
    await scheduleRecords(this.ctx.storage);return json(response);
   }
   await this.ctx.storage.transaction(async storage=>{
    room=await readRoom(storage);
    if(room&&Date.now()>room.expires){await saveRecord(storage,room);await deleteActive(storage,room);room=null;}
    if(action==='create'){
     if(room)fail('Room code is occupied.',409);room=createSession(body,body.code);player=room.players[0];
     result={code:room.code,sessionId:room.sessionId,saveResults:!!room.saveResults,token:player.token,playerId:player.id,created:room.created,resultExpires:room.resultExpires};
    }else if(action==='join'){
     player=joinSession(room,body);result={code:room.code,sessionId:room.sessionId,saveResults:!!room.saveResults,token:player.token,playerId:player.id,created:room.created,resultExpires:room.resultExpires};
    }else{
     player=findPlayer(room,body.token);
     if(action==='state'){result={state:publicState(room,player,p=>this.connected(p))};return;}
     if(action==='leave'||action==='end'){
      if(action==='end'&&player.seat!==0)fail('Only the host can end the room.',403);
      await saveRecord(storage,room);await deleteActive(storage,room);room=null;result={ok:true};return;
     }
     if(action==='export'){
      if(room.phase==='lobby')fail('No revealed answers yet.');
      result={history:room.history.map(h=>({...historyQuestion(room,h),game:h.game||room.game,answers:room.players.map(p=>({name:p.name,answer:room.players.find(other=>other.id===h.answers[p.id])?.name||({BOTH:'Both',NONE:'Neither',SKIP:'Skipped'})[h.answers[p.id]]||h.answers[p.id]}))}))};return;
     }
     applyAction(room,player,action,body,p=>this.connected(p));result={ok:true};
    }
    await writeRoom(storage,room);
   });
   if(room){await scheduleRecords(this.ctx.storage);this.broadcast(room);if(result?.ok)result.state=publicState(room,player,p=>this.connected(p));}else{await this.end('Room closed. Any saved results are in Your sessions.');}
   return json(result);
  }catch(e){return json({error:e.status?e.message:'Room action failed. Please retry.'},e.status||500);}
 }
 async webSocketMessage(ws,message){
  let id;
  try{
   if(typeof message!=='string'||message.length>8192)fail('Invalid live action.');
   const input=JSON.parse(message);id=input.id;if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id||''))fail('Invalid request ID.');
   if(!['answer','next','next-set','pause','switch-propose','switch-accept','switch-decline'].includes(input.action))fail('Use the normal API for this action.');
   let room,player;
   await this.ctx.storage.transaction(async storage=>{
    room=await readRoom(storage);player=findPlayer(room,ws.deserializeAttachment()?.token);if(Date.now()>room.expires)fail('This room expired.',404);
    room.receipts||={};const receipts=room.receipts[player.id]||[];const prior=receipts.find(r=>r.id===id);
    if(prior){if(prior.action!==input.action)fail('Request ID was already used.',409);return;}
    applyAction(room,player,input.action,input.body||{},p=>this.connected(p));room.receipts[player.id]=[...receipts,{id,action:input.action}].slice(-20);await writeRoom(storage,room);
   });
   this.broadcast(room);ws.send(JSON.stringify({ack:id,ok:true,state:publicState(room,player,p=>this.connected(p))}));
  }catch(e){try{ws.send(JSON.stringify({ack:id,ok:false,status:e.status||400,error:e.status?e.message:'Live action failed. Please retry.'}));}catch{}}
 }
 async webSocketClose(ws,code,reason){
  try{ws.close(code===1005?1000:code,reason);}catch{}
  let room;
  await this.ctx.storage.transaction(async storage=>{
   room=await readRoom(storage);
   if(room&&['question','reveal','set'].includes(room.phase)&&!room.players.every(p=>this.connected(p))){room.paused=true;await writeRoom(storage,room);}
  });
  if(room)this.broadcast(room);
 }
 webSocketError(ws){return this.webSocketClose(ws,1011,'Connection interrupted');}
 async end(message='This room expired. Any saved results are in Your sessions.'){
  await this.ctx.storage.transaction(async storage=>{const room=await readRoom(storage);if(room){await saveRecord(storage,room);await deleteActive(storage,room);}});
  for(const ws of this.sockets())try{ws.send(JSON.stringify({closed:true,message}));ws.close(1000,'Room closed');}catch{}
  await scheduleRecords(this.ctx.storage);
 }
 async alarm(){const room=await this.ctx.storage.get('room');if(room&&room.expires<=Date.now())await this.end();else await scheduleRecords(this.ctx.storage);}
}
