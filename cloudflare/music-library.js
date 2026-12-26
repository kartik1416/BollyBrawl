const KEY='qlib:music',MAX=8*1024*1024,CHUNK=64*1024;
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
export const readMusic=async storage=>await storage.get(KEY)||{version:0,tracks:[]};
export function publicMusic(data){return {version:data.version,tracks:data.tracks.filter(t=>t.enabled).map(({id,title,url,mime,size})=>({id,title,url,mime,size}))};}
function title(value){const text=String(value||'').trim();if(!text||text.length>80||/[\u0000-\u001f<>]/.test(text))fail('Track titles must contain 1–80 plain-text characters.');return text;}
function detect(bytes){const text=(start,n)=>String.fromCharCode(...bytes.slice(start,start+n));if(text(0,3)==='ID3'||(bytes[0]===255&&(bytes[1]&224)===224))return 'audio/mpeg';if(text(0,4)==='RIFF'&&text(8,4)==='WAVE')return 'audio/wav';if(text(0,4)==='OggS')return 'audio/ogg';fail('Use an MP3, WAV or OGG audio file.');}
async function bytes(request){if(Number(request.headers.get('content-length'))>MAX)fail('Maximum size is 8 MB per track.',413);const reader=request.body?.getReader();if(!reader)fail('Choose an audio file.');const parts=[];let count=0;while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>MAX){await reader.cancel();fail('Maximum size is 8 MB per track.',413);}parts.push(value);}if(count<44)fail('The audio file is empty or incomplete.');const out=new Uint8Array(count);let offset=0;for(const part of parts){out.set(part,offset);offset+=part.byteLength;}return out;}
export async function uploadMusic(request,storage){
 const url=new URL(request.url),uploadId=request.headers.get('X-Upload-Id');if(!/^[a-f0-9-]{36}$/.test(uploadId||''))fail('Missing upload identifier.');
 const data=await readMusic(storage),existing=data.tracks.find(t=>t.uploadId===uploadId);if(existing)return data;if(data.tracks.length>=12)fail('The playlist supports up to 12 tracks. Remove a track before uploading another.');
 const name=title(url.searchParams.get('title')),content=await bytes(request),mime=detect(content),id=crypto.randomUUID(),count=Math.ceil(content.length/CHUNK),chunks={};
 for(let i=0;i<count;i++)chunks['media:'+id+':'+i]=content.slice(i*CHUNK,(i+1)*CHUNK).buffer;
 return storage.transaction(async tx=>{const current=await readMusic(tx);if(current.tracks.some(t=>t.uploadId===uploadId))return current;if(current.tracks.length>=12)fail('The playlist supports up to 12 tracks.');await tx.put(chunks);await tx.put('media:'+id,{mime,size:content.length,count});current.tracks.push({id,uploadId,title:name,url:'/media/'+id,mime,size:content.length,enabled:false});current.version++;await tx.put(KEY,current);return current;});
}
export async function saveMusic(storage,input){
 if(input.confirmed!==true)fail('Confirm you have permission to publish the tracks.');
 return storage.transaction(async tx=>{const current=await readMusic(tx);if(input.version!==current.version)fail('The music library changed. Reload it before publishing again.',409);
  if(!Array.isArray(input.tracks)||input.tracks.length!==current.tracks.length)fail('Reload the complete music library first.');const ids=new Set();
  const tracks=input.tracks.map(row=>{if(ids.has(row.id))fail('Duplicate track.');ids.add(row.id);const existing=current.tracks.find(t=>t.id===row.id);if(!existing)fail('Unknown track.');if(typeof row.enabled!=='boolean')fail('Choose whether each track is enabled.');return {...existing,title:title(row.title),enabled:row.enabled};});
  const result={version:current.version+1,tracks};await tx.put(KEY,result);return result;
 });
}
export async function deleteMusic(storage,input){
 return storage.transaction(async tx=>{const current=await readMusic(tx);if(input.version!==current.version)fail('The music library changed. Reload before removing a track.',409);const track=current.tracks.find(t=>t.id===input.id);if(!track)fail('Track not found.',404);
  const meta=await tx.get('media:'+track.id);if(meta){await tx.delete(Array.from({length:meta.count},(_,i)=>'media:'+track.id+':'+i));await tx.delete('media:'+track.id);}const result={version:current.version+1,tracks:current.tracks.filter(t=>t.id!==track.id)};await tx.put(KEY,result);return result;
 });
}
