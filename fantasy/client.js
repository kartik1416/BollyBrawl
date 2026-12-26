const FAST=new Set(['answer','next','next-set','pause','switch-propose','switch-accept','switch-decline']);
export function createClient({onState,onError,onClosed}){
 let session=null,ws=null,retry=0,timer=null,version=0,latest=null;const pending=new Map();
 function remember(data){if(!data.sessionId||!data.saveResults)return;try{const list=JSON.parse(localStorage.getItem('between-us.records')||'[]').filter(x=>x.resultExpires>Date.now()&&!(x.sessionId===data.sessionId&&x.playerId===data.playerId));list.unshift(data);localStorage.setItem('between-us.records',JSON.stringify(list.slice(0,40)));}catch{}}
 try{session=JSON.parse(sessionStorage.getItem('between-us.session'));}catch{}
 function receive(state){if(!state)return;if(latest?.code===state.code&&(state.revision||0)<(latest.revision||0))return;latest=state;onState(state);}
 async function http(action,body={}){
  const generation=version;const r=await fetch('/api/fantasy/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...session,...body})});
  let data;try{data=await r.json();}catch{throw Error('Online rooms require the room service. Please retry.');}if(!r.ok)throw Object.assign(Error(data.error||'Room request failed.'),{status:r.status});if(data.state&&generation===version)receive(data.state);return data;
 }
 function post(action,body={}){
  if(FAST.has(action)&&latest)body={expectedGame:latest.game,expectedIndex:latest.index,...body};
  if(!FAST.has(action)||session?.transport==='sse'||ws?.readyState!==1)return http(action,body);
  return new Promise((resolve,reject)=>{const id=crypto.randomUUID(),timeout=setTimeout(()=>{pending.delete(id);reject(Error('The action was not confirmed yet. Your screen will refresh; please retry if needed.'));},6000);pending.set(id,{resolve,reject,timeout});ws.send(JSON.stringify({id,action,body}));});
 }
 function rejectPending(){for(const request of pending.values()){clearTimeout(request.timeout);request.reject(Error('Connection interrupted. Checking your latest answer…'));}pending.clear();}
 function connect(){
  if(!session)return;const generation=++version,query=new URLSearchParams({code:session.code,token:session.token});const url=new URL('/api/fantasy/events?'+query,location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';const sse=session.transport==='sse';
  ws=sse?new EventSource('/api/fantasy/events?'+query):new WebSocket(url);ws.onopen=()=>{retry=0;};
  ws.onmessage=e=>{if(generation!==version)return;let data;try{data=JSON.parse(e.data);}catch{return;}
   if(data.closed){forget();onClosed(data.message);return;}if(data.state)receive(data.state);
   if(data.ack){const request=pending.get(data.ack);if(request){pending.delete(data.ack);clearTimeout(request.timeout);data.ok?request.resolve({ok:true,state:data.state}):request.reject(Object.assign(Error(data.error||'Action failed.'),{status:data.status}));}}
  };
  ws.onclose=()=>{if(!session||generation!==version)return;rejectPending();onError('Connection interrupted. Reconnecting…');timer=setTimeout(connect,Math.min(12000,700*2**retry++)+Math.random()*400);};
  ws.onerror=()=>{if(sse&&session&&generation===version)onError('Connection interrupted. Reconnecting…');};
 }
 function forget(){session=null;version++;clearTimeout(timer);rejectPending();ws?.close();ws=null;latest=null;sessionStorage.removeItem('between-us.session');}
 async function enter(action,body){const data=await http(action,body);session={...data,name:body.name};latest=null;remember(session);sessionStorage.setItem('between-us.session',JSON.stringify(session));connect();return data;}
 return {post,sync:()=>http('state'),get session(){return session;},create:body=>enter('create',body),join:body=>enter('join',body),async restore(){if(!session)return;try{const {state}=await http('state');session={...session,sessionId:state.sessionId,saveResults:state.saveResults,resultExpires:state.resultExpires};remember(session);connect();}catch(e){if([403,404].includes(e.status))forget();onError(e.message);}},async leave(){try{await http('leave');}finally{forget();}},forget};
}
