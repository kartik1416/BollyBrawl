import {initMusicEditor} from './music.js';
import {importQuestions,exportQuestions,getLibrary} from '../library.js';
import {validatePublicQuestions} from '../publishing.js';
const $=id=>document.getElementById(id);
let draft=[],live=null,pending=null,page=0,dirty=false,working=false;
function message(text,bad=false){$('message').textContent=text;$('message').classList.toggle('bad',bad);}
const music=initMusicEditor(api,message);
function login(){music.hide();live=null;$('login').hidden=false;$('editor').hidden=true;$('logout').hidden=true;}
async function api(path,body){
 const response=await fetch('/api/question-library/'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 let data;try{data=await response.json();}catch{throw Error('The editor service is unavailable. Retry on the live site.');}
 if(!response.ok){if(response.status===401)login();const error=Error(data.error||'Request failed.');error.details=data.errors;throw error;}return data;
}
async function work(button,fn){if(working)return;working=true;button.disabled=true;try{await fn();}catch(e){message(e.message+(e.details?' '+e.details.join(' '):''),true);}finally{working=false;button.disabled=false;controls();}}
function controls(){$('publish').disabled=working||!live||!dirty||!$('approve').checked||!draft.some(q=>q.enabled);$('export').disabled=working||!draft.length;}
function changed(){dirty=true;$('approve').checked=false;controls();}
function table(){
 $('draft-count').textContent=draft.length;$('enabled-count').textContent=draft.filter(q=>q.enabled).length;
 const term=$('search').value.toLowerCase(),game=$('filter').value,rows=draft.filter(q=>(game==='all'||q.game===Number(game))&&[q.id,q.question,q.category].some(value=>value.toLowerCase().includes(term)));
 const pages=Math.max(1,Math.ceil(rows.length/25));page=Math.min(page,pages-1);$('question-rows').replaceChildren();
 for(const q of rows.slice(page*25,(page+1)*25)){
  const tr=document.createElement('tr');for(const value of [q.id,'Game '+q.game,q.question,q.category,q.enabled?'Enabled':'Disabled']){const td=document.createElement('td');td.textContent=value;tr.append(td);}
  const td=document.createElement('td'),button=document.createElement('button');button.className='text-button';button.textContent=q.enabled?'Disable':'Enable';button.onclick=()=>{q.enabled=!q.enabled;changed();table();};td.append(button);tr.append(td);$('question-rows').append(tr);
 }
 if(!rows.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=6;td.textContent='No matching questions. Import a deck to get started.';tr.append(td);$('question-rows').append(tr);}
 $('page-label').textContent=`Page ${page+1} of ${pages} · ${rows.length} questions`;$('previous').disabled=page===0;$('next').disabled=page===pages-1;controls();
}
async function load(){
 live=await api('state');draft=structuredClone(live.questions);dirty=false;page=0;$('approve').checked=false;$('review').hidden=true;pending=null;
 $('live-count').textContent=live.questions.filter(q=>q.enabled).length;$('live-version').textContent=`Version ${live.version} · ${live.updated?'Published '+new Date(live.updated).toLocaleString():'Starter deck'}`;
 $('login').hidden=true;$('editor').hidden=false;$('logout').hidden=false;table();music.load();
}
function review(result){
 const checked=result.errors.length?result:validatePublicQuestions(result.questions);pending=checked.errors.length?null:checked.questions;
 $('review').hidden=false;$('review-summary').textContent=pending?`${pending.length} valid questions. ${pending.filter(q=>q.enabled).length} enabled. Review the import action, then use this draft.`:'Nothing has changed. Correct the following issues and re-import.';
 $('review-errors').replaceChildren();for(const error of checked.errors){const li=document.createElement('li');li.textContent=error;$('review-errors').append(li);}$('apply-import').disabled=!pending;
}
$('login-form').onsubmit=e=>{e.preventDefault();work($('sign-in'),async()=>{await api('login',{email:$('email').value,password:$('password').value});$('password').value='';await load();message('Signed in. Published questions are available to all visitors.');});};
$('logout').onclick=()=>work($('logout'),async()=>{await api('logout',{});dirty=false;draft=[];login();message('Signed out.');});
$('import-file').onchange=async()=>{const file=$('import-file').files[0];if(!file)return;await work($('import-file'),async()=>review(await importQuestions(file)));$('import-file').value='';};
$('use-personal').onclick=()=>review({questions:getLibrary(),errors:[]});
$('cancel-import').onclick=()=>{pending=null;$('review').hidden=true;};
$('apply-import').onclick=()=>{
 if(!pending)return;const merged=$('import-action').value==='merge'?[...new Map([...draft,...pending].map(q=>[q.id,q])).values()]:pending;
 const result=validatePublicQuestions(merged);if(result.errors.length){review(result);return;}draft=result.questions;pending=null;$('review').hidden=true;changed();page=0;table();message('Draft updated. Review and publish to make it public.');
};
$('reload').onclick=()=>work($('reload'),async()=>{if(dirty&&!window.confirm('Discard this unpublished draft and reload the live deck?'))return;await load();message('Loaded the current public deck.');});
$('export').onclick=()=>work($('export'),()=>exportQuestions(draft));
$('search').oninput=$('filter').onchange=()=>{page=0;table();};$('previous').onclick=()=>{page--;table();};$('next').onclick=()=>{page++;table();};$('approve').onchange=controls;
$('publish').onclick=async()=>{
 if(working||!live||!dirty||!$('approve').checked)return;
 const checked=validatePublicQuestions(draft);if(checked.errors.length){review(checked);return;}
 $('publish-copy').textContent=`This replaces ${live.questions.filter(q=>q.enabled).length} live questions with ${draft.filter(q=>q.enabled).length} enabled questions. All visitors starting a new room can use them.`;
 const dialog=$('publish-dialog');dialog.showModal();const agreed=await new Promise(resolve=>dialog.addEventListener('close',()=>resolve(dialog.returnValue==='publish'),{once:true}));if(!agreed)return;
 await work($('publish'),async()=>{await api('publish',{questions:draft,version:live.version,confirmed:true});dirty=false;await load();message('Published. Everyone visiting the game can now use the enabled questions.');});
};
window.addEventListener('beforeunload',e=>{if(dirty||document.querySelector('#music-editor')?.dataset.dirty==='true'){e.preventDefault();e.returnValue='';}});
try{await load();}catch(e){if(live)message(e.message,true);else login();}
document.documentElement.dataset.appReady='true';
