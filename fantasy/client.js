export function createClient({onState,onError,onClosed}){
 let session=null,ws=null,retry=0,timer=null,version=0;
 try{session=JSON.parse(sessionStorage.getItem('between-us.session'));}catch{}
 async function post(action,body={}){
  const r=await fetch('/api/fantasy/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...session,...body})});
  let data;try{data=await r.json();}catch{throw Error('Online rooms require the Cloudflare room service. The question library works offline.');}if(!r.ok)throw Object.assign(Error(data.error||'Room request failed.'),{status:r.status});return data;
 }
 function connect(){
  if(!session)return;const generation=++version,query=new URLSearchParams({code:session.code,token:session.token});
  const url=new URL('/api/fantasy/events?'+query,location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';
  const sse=session.transport==='sse';
  ws=sse?new EventSource('/api/fantasy/events?'+query):new WebSocket(url);ws.onopen=()=>{retry=0;};
  ws.onmessage=e=>{if(generation!==version)return;const data=JSON.parse(e.data);if(data.closed){forget();onClosed(data.message);return;}onState(data.state);};
  ws.onclose=()=>{if(!session||generation!==version)return;onError('Connection interrupted. Reconnecting…');timer=setTimeout(connect,Math.min(12000,700*2**retry++)+Math.random()*400);};
  ws.onerror=()=>{if(sse&&session&&generation===version)onError('Connection interrupted. Reconnecting…');};
 }
 function forget(){session=null;version++;clearTimeout(timer);ws?.close();ws=null;sessionStorage.removeItem('between-us.session');}
 async function enter(action,body){const data=await post(action,body);session=data;sessionStorage.setItem('between-us.session',JSON.stringify(data));connect();return data;}
 return {post,get session(){return session;},create:body=>enter('create',body),join:body=>enter('join',body),async restore(){if(!session)return;try{const {state}=await post('state');onState(state);connect();}catch(e){if([403,404].includes(e.status))forget();onError(e.message);}},async leave(){try{await post('leave');}finally{forget();}},forget};
}
