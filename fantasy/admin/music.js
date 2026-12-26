export function initMusicEditor(api,message){
 const $=id=>document.getElementById(id);let data={version:0,tracks:[]},draft=[],busy=false,dirty=false;const uploadIds=new Map();
 try{for(const [key,id] of JSON.parse(sessionStorage.getItem('between-us.music-uploads')||'[]'))if(/^[a-f0-9-]{36}$/.test(id))uploadIds.set(key,id);}catch{}
 function controls(){$('music-publish').disabled=busy||!dirty||!$('music-rights').checked;$('music-files').disabled=busy;$('music-reload').disabled=busy;$('music-summary').textContent=`${draft.filter(t=>t.enabled).length} enabled · ${draft.length} tracks`;$('music-editor').dataset.dirty=String(dirty);}
 function changed(){dirty=true;$('music-rights').checked=false;controls();}
 function adopt(next,preserve=false){const previous=new Map(draft.map(t=>[t.id,t]));data=next;draft=next.tracks.map(t=>preserve?{...t,title:previous.get(t.id)?.title||t.title,enabled:previous.has(t.id)?previous.get(t.id).enabled:true}:{...t});dirty=preserve;$('music-rights').checked=false;render();}
 function render(){
  $('music-tracks').replaceChildren();if(!draft.length){const p=document.createElement('p');p.className='music-empty';p.textContent='No soundtrack yet. Add one track to loop it, or several to play as a playlist.';$('music-tracks').append(p);}
  draft.forEach((track,index)=>{const row=document.createElement('article');row.className='music-track';const number=document.createElement('span');number.className='track-number';number.textContent=String(index+1).padStart(2,'0');
   const body=document.createElement('div'),label=document.createElement('label'),name=document.createElement('input');label.textContent='Track title';name.value=track.title;name.maxLength=80;name.oninput=()=>{track.title=name.value;changed();};label.append(name);
   const audio=document.createElement('audio');audio.controls=true;audio.preload='none';audio.src=track.url;audio.volume=.25;audio.setAttribute('aria-label','Preview '+track.title);audio.onplay=()=>{for(const other of $('music-tracks').querySelectorAll('audio'))if(other!==audio)other.pause();};
   const check=document.createElement('label'),enabled=document.createElement('input');check.className='check';enabled.type='checkbox';enabled.checked=track.enabled;enabled.onchange=()=>{track.enabled=enabled.checked;changed();};check.append(enabled,document.createTextNode('Include in the public playlist'));body.append(label,audio,check);
   const actions=document.createElement('div');actions.className='track-actions';for(const [text,step] of [['Move up',-1],['Move down',1]]){const b=document.createElement('button');b.type='button';b.className='outline';b.textContent=text;b.disabled=busy||index+step<0||index+step>=draft.length;b.onclick=()=>{[draft[index],draft[index+step]]=[draft[index+step],draft[index]];changed();render();};actions.append(b);}
   const remove=document.createElement('button');remove.className='text-button danger';remove.textContent='Remove track';remove.disabled=busy;remove.onclick=async()=>{if(!window.confirm('Remove this audio file and its public track immediately?'))return;busy=true;controls();try{adopt(await api('music/delete',{id:track.id,version:data.version}),true);message('Track removed. Publish any remaining playlist changes when ready.');}catch(e){message(e.message,true);}finally{busy=false;render();}};actions.append(remove);row.append(number,body,actions);$('music-tracks').append(row);
  });controls();
 }
 async function load(){if(busy)return;try{adopt(await api('music/state'));$('music-editor').hidden=false;}catch(e){$('music-editor').hidden=true;message(e.message,true);}}
 $('music-reload').onclick=()=>{if(!dirty||window.confirm('Discard unpublished playlist changes and reload?'))load();};
 $('music-rights').onchange=controls;
 $('music-files').onchange=async()=>{
  const files=[...$('music-files').files];if(!files.length)return;busy=true;controls();let added=0;
  try{for(const [i,file] of files.entries()){
   if(file.size>120*1024*1024)throw Error(file.name+': maximum size is 120 MB.');if(!/\.(mp3|wav|ogg)$/i.test(file.name))throw Error('Use MP3, WAV or OGG files.');
   const key=[file.name,file.size,file.lastModified].join(':');if(!uploadIds.has(key))uploadIds.set(key,crypto.randomUUID());$('music-upload-status').textContent=`Uploading ${i+1} of ${files.length}: ${file.name}`;
   try{sessionStorage.setItem('between-us.music-uploads',JSON.stringify([...uploadIds].slice(-24)));}catch{}
   const title=file.name.replace(/\.[^.]+$/,'').slice(0,80),uploadId=uploadIds.get(key),upload=await api('music/begin',{uploadId,title,size:file.size});
   if(upload.complete){adopt(upload.library,true);added++;continue;}
   const chunk=upload.chunkSize;
   for(let part=upload.next;part*chunk<file.size;part++){
    let result;
    for(let retry=0;retry<3;retry++){try{const r=await fetch('/api/question-library/music/part?'+new URLSearchParams({id:uploadId,index:part}),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file.slice(part*chunk,Math.min(file.size,(part+1)*chunk))});result=await r.json();if(!r.ok)throw Object.assign(Error(result.error||'Upload failed.'),{status:r.status});break;}catch(e){if(retry===2||[400,401,403,404,413].includes(e.status))throw e;await new Promise(resolve=>setTimeout(resolve,500*(retry+1)));}}
    $('music-upload-status').textContent=`${i+1} of ${files.length} · ${file.name} · ${Math.round(result.received/file.size*100)}% (${(result.received/1048576).toFixed(1)} / ${(file.size/1048576).toFixed(1)} MB)`;
   }
   adopt(await api('music/finish',{uploadId}),true);added++;
  }message(`${added} ${added===1?'track uploaded':'tracks uploaded'}. Preview, enable, and publish to make the playlist available to everyone.`);$('music-upload-status').textContent='Upload complete. The tracks are not public until you publish.';
  }catch(e){$('music-upload-status').textContent=`${added} uploaded. ${e.message} Choose the remaining files to retry.`;message(e.message,true);}finally{busy=false;$('music-files').value='';render();}
 };
 $('music-publish').onclick=async()=>{if(busy||!dirty||!$('music-rights').checked)return;busy=true;controls();try{adopt(await api('music/save',{version:data.version,tracks:draft.map(({id,title,enabled})=>({id,title,enabled})),confirmed:true}));message('Playlist published. Players can start it with the Music control.');}catch(e){message(e.message,true);}finally{busy=false;render();}};
 return {load,hide(){$('music-editor').hidden=true;for(const audio of $('music-tracks').querySelectorAll('audio'))audio.pause();}};
}
