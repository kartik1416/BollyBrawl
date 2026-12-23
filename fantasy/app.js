import {GAME_NAMES,validateQuestions} from './schema.js';
import {getLibrary,saveLibrary,importQuestions,exportQuestions,exportCsv,download,DEMO_QUESTIONS,excel} from './library.js';
import {createClient} from './client.js';
const $=id=>document.getElementById(id);
let library=getLibrary(),game=1,pending=null,page=0,state=null,noticeTimer,activeView=null,published=[],publicLoaded=false,source='public';
function notice(message,bad=false){$('notice').textContent=message;$('notice').classList.toggle('bad',bad);$('notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').hidden=true,6500);}
function view(name){const changed=activeView!==name;activeView=name;for(const id of ['home','library','room','how'])$(id).hidden=id!==name;for(const [id,target] of [['nav-play','home'],['nav-library','library'],['nav-how','how']])$(id).classList.toggle('active',name===target);if(changed)window.scrollTo(0,0);}
async function confirm(title,copy){$('confirm-title').textContent=title;$('confirm-copy').textContent=copy;const dialog=$('confirm-dialog');dialog.showModal();return new Promise(resolve=>dialog.addEventListener('close',()=>resolve(dialog.returnValue==='confirm'),{once:true}));}
async function busy(button,fn){button.disabled=true;try{await fn();}catch(e){notice(e.message,true);}finally{button.disabled=false;}}
function deck(){return source==='public'?published:source==='demo'?DEMO_QUESTIONS:library;}
function counts(){
 $('nav-count').textContent=library.length;$('total-count').textContent=library.length;
 for(const n of [1,2])$('game'+n+'-count').textContent=library.filter(q=>q.game===n).length;
 const n=deck().filter(q=>q.game===game&&q.enabled).length;$('deck-label').textContent=`${source==='public'?'Published library':source==='demo'?'Demo deck':'Your library'} · ${source==='public'&&!publicLoaded?'loading…':n+' enabled '+(n===1?'question':'questions')}`;
 $('use-demo').textContent=source==='demo'?'Use published questions':'Try the 6-card demo';$('deck-source').value=source;$('create-button').disabled=source==='public'&&!publicLoaded;
 $('export-xlsx').disabled=$('export-csv').disabled=!library.length;
}
function table(){
 counts();const query=$('search').value.trim().toLowerCase(),filter=$('filter-game').value;
 const rows=library.filter(q=>(filter==='all'||q.game===Number(filter))&&[q.question,q.category,q.id].some(v=>v.toLowerCase().includes(query)));
 const pages=Math.max(1,Math.ceil(rows.length/30));page=Math.min(page,pages-1);$('question-rows').replaceChildren();
 if(!rows.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=6;td.className='empty';td.textContent=library.length?'No matching questions.':'Your library is empty. Download the template and import your first deck.';tr.append(td);$('question-rows').append(tr);}
 for(const q of rows.slice(page*30,(page+1)*30)){
  const tr=document.createElement('tr');for(const value of [q.id,'Game '+q.game,q.question,q.category,q.enabled?'Enabled':'Disabled']){const td=document.createElement('td');td.textContent=value;tr.append(td);}
  const cell=document.createElement('td'),toggle=document.createElement('button');toggle.className='text-button';toggle.textContent=q.enabled?'Disable':'Enable';toggle.onclick=()=>{q.enabled=!q.enabled;try{saveLibrary(library);table();}catch(e){q.enabled=!q.enabled;notice('Browser storage is full. Export a backup before removing questions.',true);}};cell.append(toggle);tr.append(cell);$('question-rows').append(tr);
 }
 $('page-label').textContent=`Page ${page+1} of ${pages} · ${rows.length} questions`;$('prev-page').disabled=page===0;$('next-page').disabled=page===pages-1;
}
for(const [id,target] of [['nav-play','home'],['nav-library','library'],['open-library','library'],['nav-how','how'],['how-play','home']])$(id).onclick=()=>{view(target);if(target==='library')table();};
for(const b of document.querySelectorAll('[data-game]'))b.onclick=()=>{game=Number(b.dataset.game);for(const peer of document.querySelectorAll('[data-game]'))peer.classList.toggle('selected',peer===b);counts();};
$('use-demo').onclick=()=>{source=source==='demo'?'public':'demo';counts();};$('deck-source').onchange=()=>{source=$('deck-source').value;counts();};
$('search').oninput=$('filter-game').onchange=()=>{page=0;table();};$('prev-page').onclick=()=>{page--;table();};$('next-page').onclick=()=>{page++;table();};
$('import-file').onchange=async()=>{
 const input=$('import-file'),file=input.files[0];if(!file)return;input.disabled=true;pending=null;
 try{const result=await importQuestions(file);$('import-preview').hidden=false;$('import-errors').replaceChildren();
  if(result.errors.length){$('import-summary').textContent='Nothing has been imported. Fix these rows and try again.';const ul=document.createElement('ul');for(const error of result.errors){const li=document.createElement('li');li.textContent=error;ul.append(li);}$('import-errors').append(ul);$('confirm-import').disabled=true;}
  else{pending=result.questions;$('import-summary').textContent=`${pending.length} valid questions found: ${pending.filter(q=>q.game===1).length} in Game 1 and ${pending.filter(q=>q.game===2).length} in Game 2. Review the import action, then save.`;$('confirm-import').disabled=false;}
 }catch(e){notice(e.message,true);}finally{input.value='';input.disabled=false;}
};
$('cancel-import').onclick=()=>{pending=null;$('import-preview').hidden=true;};
$('confirm-import').onclick=async()=>{
 if(!pending)return;
 if($('import-action').value==='replace'&&library.length&&!await confirm('Replace your question library?',`This replaces ${library.length} questions stored on this device. Export a backup first if you need them.`))return;
 const rows=$('import-action').value==='replace'?pending:[...new Map([...library,...pending].map(q=>[q.id,q])).values()];
 const result=validateQuestions(rows);if(result.errors.length){notice(result.errors[0],true);return;}
 try{saveLibrary(result.questions);library=result.questions;source='personal';pending=null;$('import-preview').hidden=true;page=0;table();notice('Your library is saved on this device.');}catch{notice('Browser storage is full. Keep your Excel backup and try a smaller library.',true);}
};
$('export-xlsx').onclick=()=>busy($('export-xlsx'),()=>exportQuestions(library));$('export-csv').onclick=()=>exportCsv(library);
$('clear-library').onclick=async()=>{if(!library.length)return;if(!await confirm('Clear this device’s library?','Export a backup first if you need these questions. Active rooms keep their existing decks.'))return;saveLibrary([]);library=[];table();notice('Library cleared.');};
const client=createClient({onState:renderRoom,onError:message=>{notice(message,true);if(state){state.paused=true;renderRoom(state);}},onClosed:message=>{state=null;view('home');notice(message);}});
function saveName(name){try{localStorage.setItem('between-us.name',name);}catch{}}
try{$('host-name').value=$('guest-name').value=localStorage.getItem('between-us.name')||'';}catch{}
$('create-form').onsubmit=e=>{e.preventDefault();if(client.session){view('room');return;}busy($('create-button'),async()=>{const questions=deck();if(!questions.some(q=>q.enabled&&q.game===game))throw Error('Import questions for this game, or try the demo deck.');saveName($('host-name').value);await client.create({name:$('host-name').value,size:Number($('room-size').value),game,shuffle:$('order').value==='shuffle',questions,adult:$('host-adult').checked,consent:$('host-consent').checked});});};
$('join-form').onsubmit=e=>{e.preventDefault();if(client.session){view('room');return;}busy(e.submitter||$('join-form').querySelector('button'),async()=>{saveName($('guest-name').value);await client.join({name:$('guest-name').value,code:$('join-code').value.trim().toUpperCase(),adult:$('join-adult').checked,consent:$('join-adult').checked});});};
async function copy(text,label){try{await navigator.clipboard.writeText(text);notice(label);}catch{const area=document.createElement('textarea');area.value=text;document.body.append(area);area.select();document.execCommand('copy');area.remove();notice(label);}}
$('copy-code').onclick=()=>copy(state.code,'Room code copied.');$('share-room').onclick=()=>copy(location.origin+'/fantasy?room='+state.code,'Invite link copied.');
$('partner-select').onchange=()=>{if($('partner-select').value)action('partner',{partnerId:$('partner-select').value});};
async function action(name,body={}){try{await client.post(name,body);}catch(e){notice(e.message,true);}}
$('start-room').onclick=()=>busy($('start-room'),()=>client.post('start'));
$('next-question').onclick=()=>busy($('next-question'),()=>client.post('next'));
$('pause-room').onclick=()=>action('pause',{paused:true});$('resume-room').onclick=()=>action('pause',{paused:false});
$('skip-question').onclick=()=>action('answer',{answer:'SKIP',questionId:state.question.id});
async function leave(){if(!await confirm('Leave and close this room?','This closes the room for every player and deletes its questions and answers.'))return;try{await client.leave();state=null;view('home');notice('Room closed and answers deleted.');}catch(e){notice(e.message,true);}}
$('leave-room').onclick=$('end-room').onclick=leave;
$('export-results').onclick=()=>busy($('export-results'),async()=>{
 if(!await confirm('Export the revealed answers?','This creates a file on your device containing everyone’s revealed answers. Make sure all players agree.'))return;
 const {history}=await client.post('export'),{Workbook}=await excel(),book=new Workbook(),sheet=book.addWorksheet('Revealed answers');
 sheet.columns=[{header:'question_id',key:'id',width:20},{header:'game',key:'game',width:10},{header:'question',key:'question',width:80},{header:'category',key:'category',width:20},{header:'player',key:'player',width:25},{header:'answer',key:'answer',width:25}];
 for(const row of history)for(const answer of row.answers)sheet.addRow({...row,player:answer.name,answer:answer.answer});sheet.getRow(1).font={bold:true};sheet.getColumn('question').alignment={wrapText:true};download(new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'between-us-revealed-answers.xlsx');
});
function renderRoom(next){
 state=next;view('room');const me=state.players.find(p=>p.id===state.you),lobby=state.phase==='lobby',complete=state.phase==='complete';
 $('room-title').textContent=lobby?'Waiting for your people':GAME_NAMES[state.game];$('copy-code').textContent=state.code;
 $('people').replaceChildren();for(const p of state.players){const row=document.createElement('div');row.className='person';const avatar=document.createElement('b');avatar.className='avatar color-'+p.seat;avatar.textContent=p.name.slice(0,1).toUpperCase();const copy=document.createElement('div'),name=document.createElement('strong'),small=document.createElement('small');name.textContent=p.name+(p.id===state.you?' (you)':'');small.textContent=!p.connected?'Reconnecting':lobby?(state.players.find(x=>x.id===p.partnerId)?.name?'Partner: '+state.players.find(x=>x.id===p.partnerId).name:'Choosing partner'):p.answered?'Answer locked':'Thinking…';copy.append(name,small);row.append(avatar,copy);const dot=document.createElement('i');dot.className=p.connected?'online':'offline';row.append(dot);$('people').append(row);}
 $('partner-label').hidden=!lobby;$('partner-hint').hidden=!lobby;$('partner-select').replaceChildren(new Option('Select a player',''));for(const p of state.players)if(p.id!==state.you)$('partner-select').append(new Option(p.name,p.id));$('partner-select').value=me.partnerId||'';
 $('partner-hint').textContent=state.pairsConfirmed?'All partners mutually confirmed.':'Both partners must select each other.';
 $('lobby-view').hidden=!lobby;$('question-view').hidden=lobby||complete;$('complete-view').hidden=!complete;
 $('lobby-hint').textContent=`${state.players.length} of ${state.size} seats filled. ${state.host?'Invite everyone, confirm partners, then start.':'The host will start when everyone is here and partners are confirmed.'}`;
 $('start-room').hidden=!state.host;$('start-room').disabled=!state.pairsConfirmed||state.players.some(p=>!p.connected);
 $('pause-room').hidden=lobby||complete;$('pause-overlay').hidden=!state.paused||lobby||complete;
 const connected=state.players.every(p=>p.connected);$('pause-copy').textContent=connected?'Take a moment. Resume when everyone is comfortable.':'Waiting for all players to reconnect. Answers are safe and the question is paused.';$('resume-room').disabled=!connected;
 if(complete){$('complete-copy').textContent=`You shared ${state.completed} question reveals. Start another room with a different deck whenever you like.`;return;}
 if(lobby)return;
 $('question-category').textContent=state.question.category;$('question-progress').textContent=`${state.index+1} / ${state.total}`;$('progress-fill').style.width=((state.index+1)/state.total*100)+'%';$('question-format').textContent=GAME_NAMES[state.game];$('question-text').textContent=state.question.text;
 $('answers').replaceChildren();for(const [index,choice] of state.choices.entries()){const button=document.createElement('button');button.className='answer answer-'+index+(state.yourAnswer===choice.id?' chosen':'');button.textContent=choice.label;button.disabled=state.yourAnswer!==null||state.paused||state.phase==='reveal';button.onclick=()=>action('answer',{answer:choice.id,questionId:state.question.id});$('answers').append(button);}
 $('skip-question').hidden=state.yourAnswer!==null||state.phase==='reveal';$('skip-question').disabled=state.paused;
 const answered=state.players.filter(p=>p.answered).length;$('answer-status').textContent=state.phase==='reveal'?'Everyone answered. Here’s the reveal.':state.yourAnswer!==null?`Your answer is locked. ${answered} of ${state.size} players have answered.`:`Choose your answer. ${answered} of ${state.size} players have answered.`;
 $('reveal').hidden=state.phase!=='reveal';$('reveal-answers').replaceChildren();for(const a of state.reveal||[]){const row=document.createElement('div'),name=document.createElement('strong'),answer=document.createElement('span');name.textContent=a.name;answer.textContent=a.label;row.append(name,answer);$('reveal-answers').append(row);}
 $('next-question').disabled=me.ready||state.paused;$('next-question').textContent=me.ready?'You’re ready — waiting for everyone':state.index===state.total-1?'Ready to finish →':'Ready for next question →';$('next-status').textContent=`${state.players.filter(p=>p.ready).length} of ${state.size} ready. The next card opens only when everyone is ready.`;
}
const invite=new URLSearchParams(location.search).get('room');if(invite){$('join-code').value=invite.toUpperCase().slice(0,6);$('join-form').classList.add('invited');setTimeout(()=>$('guest-name').focus(),100);}
counts();table();view('home');client.restore();document.documentElement.dataset.appReady='true';
try{const response=await fetch('/api/question-library');if(!response.ok)throw Error('Published library unavailable. Retry or choose a deck on this device.');const data=await response.json(),checked=validateQuestions(data.questions);if(checked.errors.length)throw Error('Published library could not be loaded.');published=checked.questions;publicLoaded=true;counts();}catch(e){notice(e.message,true);$('deck-label').textContent='Published library unavailable — choose another deck or reload.';}
