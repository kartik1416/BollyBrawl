import {createSession,joinSession,findPlayer,applyAction,publicState,fail} from '../fantasy/state.js';
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function routeFantasy(request,env){
 try{
  if(!env.FANTASY)return json({error:'Room service is not configured.'},503);
  const url=new URL(request.url),action=url.pathname.split('/').at(-1);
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
 const keys=Array.from({length:data.deckCount},(_,i)=>'deck:'+i),chunks=await storage.get(keys);
 return {...data,questions:keys.flatMap(key=>chunks.get(key)||[])};
}
async function writeRoom(storage,room){
 const {questions,...data}=room;
 if(!room.deckCount){const chunks={};for(let i=0;i<questions.length;i+=50)chunks['deck:'+i/50]=questions.slice(i,i+50);await storage.put(chunks);data.deckCount=Math.ceil(questions.length/50);room.deckCount=data.deckCount;}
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
   await this.ctx.storage.transaction(async storage=>{
    room=await readRoom(storage);
    if(room&&Date.now()>room.expires){await storage.delete('room');room=null;}
    if(action==='create'){
     if(room)fail('Room code is occupied.',409);room=createSession(body,body.code);player=room.players[0];
     result={code:room.code,token:player.token,playerId:player.id};
    }else if(action==='join'){
     player=joinSession(room,body);result={code:room.code,token:player.token,playerId:player.id};
    }else{
     player=findPlayer(room,body.token);
     if(action==='state'){result={state:publicState(room,player,p=>this.connected(p))};return;}
     if(action==='leave'||action==='end'){
      if(action==='end'&&player.seat!==0)fail('Only the host can end the room.',403);
      await storage.delete('room');room=null;result={ok:true};return;
     }
     if(action==='export'){
      if(room.phase==='lobby')fail('No revealed answers yet.');
      result={history:room.history.map(h=>({id:room.questions[h.index].id,game:room.questions[h.index].game,question:room.questions[h.index].question,category:room.questions[h.index].category,answers:room.players.map(p=>({name:p.name,answer:room.players.find(other=>other.id===h.answers[p.id])?.name||h.answers[p.id]}))}))};return;
     }
     applyAction(room,player,action,body,p=>this.connected(p));result={ok:true};
    }
    await writeRoom(storage,room);
   });
   if(room){await this.ctx.storage.setAlarm(room.expires);this.broadcast(room);}else{await this.end('A player left. The room and its answers were deleted.');}
   return json(result);
  }catch(e){return json({error:e.status?e.message:'Room action failed. Please retry.'},e.status||500);}
 }
 async webSocketClose(ws,code,reason){
  try{ws.close(code===1005?1000:code,reason);}catch{}
  let room;
  await this.ctx.storage.transaction(async storage=>{
   room=await readRoom(storage);
   if(room&&['question','reveal'].includes(room.phase)&&!room.players.every(p=>this.connected(p))){room.paused=true;await writeRoom(storage,room);}
  });
  if(room)this.broadcast(room);
 }
 webSocketError(ws){return this.webSocketClose(ws,1011,'Connection interrupted');}
 async end(message='This room expired. Start a new room.'){for(const ws of this.sockets())try{ws.send(JSON.stringify({closed:true,message}));ws.close(1000,'Room closed');}catch{}await this.ctx.storage.deleteAll();await this.ctx.storage.deleteAlarm();}
 alarm(){return this.end();}
}
