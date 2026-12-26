import {sessionRecord,sessionResult,fail} from '../fantasy/state.js';
const key=id=>'record:'+id;
const rows=(id,count)=>Array.from({length:count},(_,i)=>'saved:'+id+':'+i);
export async function saveRecord(storage,room){
 if(!room.sessionId||!room.saveResults)return;
 const record=sessionRecord(room),{rows:history,...meta}=record,chunks={};
 for(let i=0;i<history.length;i+=50)chunks['saved:'+room.sessionId+':'+i/50]=history.slice(i,i+50);
 meta.chunks=Math.ceil(history.length/50);if(meta.chunks)await storage.put(chunks);await storage.put(key(room.sessionId),meta);
}
export async function readRecord(storage,id,token){
 const meta=await storage.get(key(id));if(!meta||meta.expires<Date.now())fail('Saved session not found or expired.',404);
 // Authenticate before reading the answer chunks.
 sessionResult({...meta,rows:[]},token);
 const keys=rows(id,meta.chunks),chunks=keys.length?await storage.get(keys):new Map();return {...meta,rows:keys.flatMap(k=>chunks.get(k)||[])};
}
export async function deleteRecord(storage,id){const meta=await storage.get(key(id));if(meta){const keys=rows(id,meta.chunks);if(keys.length)await storage.delete(keys);await storage.delete(key(id));}}
export async function deleteActive(storage,room){
 await storage.delete('room');const keys=Array.from({length:room.deckCount||Math.ceil(room.questions.length/50)},(_,i)=>'deck:'+i);if(keys.length)await storage.delete(keys);
 const bankKeys=[1,2].flatMap(g=>Array.from({length:room.bankCounts?.[g]||0},(_,i)=>'bank:'+g+':'+i));if(bankKeys.length)await storage.delete(bankKeys);
}
export async function scheduleRecords(storage){
 const active=await storage.get('room'),saved=await storage.list({prefix:'record:'});let next=active?.expires||Infinity;
 for(const [k,meta] of saved){if(meta.expires<=Date.now())await deleteRecord(storage,k.slice(7));else next=Math.min(next,meta.expires);}
 if(Number.isFinite(next))await storage.setAlarm(Math.max(Date.now()+1000,next));else await storage.deleteAlarm();
}
