import {randomBytes} from 'node:crypto';
import {createSession,joinSession,findPlayer,applyAction,publicState,sessionRecord,sessionResult,historyQuestion,fail} from './state.js';
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function createFantasyService(){
 const rooms=new Map(),streams=new Map(),records=new Map();
 const connected=(room,p)=>!!streams.get(room.code+':'+p.id)?.size;
 const send=(response,data)=>{if(!response.destroyed&&!response.writableEnded)response.write('data: '+JSON.stringify(data)+'\n\n');};
 function broadcast(room){for(const p of room.players)for(const response of streams.get(room.code+':'+p.id)||[])send(response,{state:publicState(room,p,x=>connected(room,x))});}
 function end(room,message='This room expired. Start a new room.'){
  if(room.saveResults)records.set(room.sessionId,sessionRecord(room));
  for(const p of room.players){const key=room.code+':'+p.id;for(const response of streams.get(key)||[]){send(response,{closed:true,message});response.end();}streams.delete(key);}rooms.delete(room.code);
 }
 const timer=setInterval(()=>{for(const room of rooms.values())if(Date.now()>room.expires)end(room);for(const [id,record] of records)if(record.expires<Date.now())records.delete(id);},30000);timer.unref();
 return {async handle(req,res,url){
  if(!url.pathname.startsWith('/api/fantasy/'))return false;
  res.setHeader('Cache-Control','no-store');
  try{
   const action=url.pathname.split('/').at(-1),origin='http://'+req.headers.host;
   if(req.method!=='GET'&&req.headers.origin!==origin)fail('Request origin rejected.',403);
   if(action==='events'&&req.method==='GET'){
    const room=rooms.get(url.searchParams.get('code')),p=findPlayer(room,url.searchParams.get('token'));
    res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive','X-Accel-Buffering':'no'});res.write(': Between Us\n\n');
    const key=room.code+':'+p.id;const clients=streams.get(key)||new Set();clients.add(res);streams.set(key,clients);broadcast(room);
    req.on('close',()=>{clients.delete(res);if(rooms.has(room.code)){if(['question','reveal','set'].includes(room.phase)&&!room.players.every(x=>connected(room,x)))room.paused=true;broadcast(room);}});return true;
   }
   if(req.method!=='POST')fail('Method not allowed',405);let raw='';for await(const part of req){raw+=part;if(raw.length>4*1024*1024)fail('Library too large.',413);}let body;try{body=JSON.parse(raw);}catch{fail('Invalid request.');}
   let room,player,result={ok:true};
   if(['results','delete-results'].includes(action)){
    const active=rooms.get(String(body.code||'').toUpperCase());
    const record=active?.sessionId===body.sessionId?sessionRecord(active):records.get(body.sessionId);
    if(record?.code!==String(body.code||'').toUpperCase())fail('Saved session not found.',404);
    const data=sessionResult(record,body.token);
    if(action==='delete-results'){if(active?.sessionId===body.sessionId)fail('Close the room before deleting its saved results.',409);records.delete(body.sessionId);}
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(action==='results'?data:{ok:true}));return true;
   }
   if(action==='create'){
    if(rooms.size>=100)fail('Room service is busy. Try again shortly.',503);let code;do{code=Array.from(randomBytes(6),n=>alphabet[n%alphabet.length]).join('');}while(rooms.has(code));
    room=createSession(body,code);rooms.set(code,room);player=room.players[0];result={code,sessionId:room.sessionId,saveResults:!!room.saveResults,created:room.created,resultExpires:room.resultExpires,token:player.token,playerId:player.id,transport:'sse'};
   }else{
    room=rooms.get(String(body.code||'').toUpperCase());
    if(action==='join'){player=joinSession(room,body);result={code:room.code,sessionId:room.sessionId,saveResults:!!room.saveResults,created:room.created,resultExpires:room.resultExpires,token:player.token,playerId:player.id,transport:'sse'};}
    else{
     player=findPlayer(room,body.token);
     if(action==='state')result={state:publicState(room,player,p=>connected(room,p))};
     else if(action==='leave'||action==='end'){if(action==='end'&&player.seat!==0)fail('Only the host can end the room.',403);end(room,'Room closed. Any saved results are in Your sessions.');room=null;}
     else if(action==='export'){result={history:room.history.map(h=>({...historyQuestion(room,h),answers:room.players.map(p=>({name:p.name,answer:room.players.find(x=>x.id===h.answers[p.id])?.name||({BOTH:'Both',NONE:'Neither',SKIP:'Skipped'})[h.answers[p.id]]||h.answers[p.id]}))}))};}
     else applyAction(room,player,action,body,p=>connected(room,p));
    }
   }
   if(room){if(action!=='state'&&action!=='export')room.revision=(room.revision||0)+1;broadcast(room);if(result?.ok)result.state=publicState(room,player,p=>connected(room,p));}res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(result));
  }catch(e){res.writeHead(e.status||500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.status?e.message:'Room action failed. Please retry.'}));}
  return true;
 },close(){clearInterval(timer);for(const room of rooms.values())end(room);}};
}
