import {GAME_NAMES,validateQuestions} from './schema.js';
import {getLibrary,saveLibrary,importQuestions,exportQuestions,exportCsv,download,DEMO_QUESTIONS,excel} from './library.js';
import {createClient} from './client.js';
import {initMusicPlayer} from './music-player.js';
const $=id=>document.getElementById(id);
let library=getLibrary(),game=1,pending=null,page=0,state=null,noticeTimer,activeView=null,published=[],publicLoaded=false,source='public',savedHandle=null,savedData=null,lastCelebrated='',pendingAnswer=null,pendingReady=null,answerKey='';
function notice(message,bad=false){$('notice').textContent=message;$('notice').classList.toggle('bad',bad);$('notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').hidden=true,6500);}
function view(name){const changed=activeView!==name;activeView=name;for(const id of ['home','library','room','how','sessions'])$(id).hidden=id!==name;for(const [id,target] of [['nav-play',state?'room':'home'],['nav-library','library'],['nav-how','how'],['nav-sessions','sessions']])$(id).classList.toggle('active',name===target);if(changed)window.scrollTo(0,0);}
async function confirm(title,copy){$('confirm-title').textContent=title;$('confirm-copy').textContent=copy;const dialog=$('confirm-dialog');dialog.showModal();return new Promise(resolve=>dialog.addEventListener('close',()=>resolve(dialog.returnValue==='confirm'),{once:true}));}
async function busy(button,fn){button.disabled=true;try{await fn();}catch(e){notice(e.message,true);}finally{if(state&&['start-room','next-question','next-set'].includes(button.id))renderRoom(state);else button.disabled=false;}}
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
for(const [id,target] of [['nav-play','home'],['nav-library','library'],['open-library','library'],['nav-how','how'],['how-play','home'],['nav-sessions','sessions']])$(id).onclick=()=>{view(target==='home'&&state?'room':target);if(target==='library')table();if(target==='sessions')renderSessions();};
for(const b of document.querySelectorAll('[data-game]'))b.onclick=()=>{game=Number(b.dataset.game);for(const peer of document.querySelectorAll('[data-game]')){peer.classList.toggle('selected',peer===b);peer.setAttribute('aria-pressed',String(peer===b));}counts();};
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
const client=createClient({onState:renderRoom,onError:message=>{notice(message,true);if(state){state.paused=true;renderRoom(state);}},onClosed:message=>{state=null;view('sessions');renderSessions();notice(message);}});
function saveName(name){try{localStorage.setItem('between-us.name',name);}catch{}}
try{$('host-name').value=$('guest-name').value=localStorage.getItem('between-us.name')||'';}catch{}
$('create-form').onsubmit=e=>{e.preventDefault();if(client.session){view('room');return;}busy($('create-button'),async()=>{const questions=deck();if(!questions.some(q=>q.enabled&&q.game===game))throw Error('Import questions for this game, or try the demo deck.');saveName($('host-name').value);await client.create({saveResults:true,name:$('host-name').value,size:Number($('room-size').value),game,shuffle:$('order').value==='shuffle',questions,adult:$('host-adult').checked,consent:$('host-consent').checked});});};
$('join-form').onsubmit=e=>{e.preventDefault();if(client.session){view('room');return;}busy(e.submitter||$('join-form').querySelector('button'),async()=>{saveName($('guest-name').value);await client.join({saveResults:true,name:$('guest-name').value,code:$('join-code').value.trim().toUpperCase(),adult:$('join-adult').checked,consent:$('join-adult').checked});});};
async function copy(text,label){try{await navigator.clipboard.writeText(text);notice(label);}catch{const area=document.createElement('textarea');area.value=text;document.body.append(area);area.select();document.execCommand('copy');area.remove();notice(label);}}
$('copy-code').onclick=()=>copy(state.code,'Room code copied.');$('share-room').onclick=()=>copy(location.origin+'/fantasy?room='+state.code,'Invite link copied.');
$('partner-select').onchange=()=>{if($('partner-select').value)action('partner',{partnerId:$('partner-select').value});};
async function action(name,body={}){try{await client.post(name,body);}catch(e){notice(e.message,true);await client.sync().catch(()=>{});}}
$('start-room').onclick=()=>busy($('start-room'),()=>client.post('start'));
$('next-question').onclick=()=>sendReady('next');
$('next-set').onclick=()=>sendReady('next-set');
$('session-id').onclick=()=>copy(state.sessionId,'Private session ID copied. It does not grant access to answers.');
$('pause-room').onclick=()=>action('pause',{paused:true});$('resume-room').onclick=()=>action('pause',{paused:false});
$('skip-question').onclick=()=>sendAnswer('SKIP');
for(const button of document.querySelectorAll('[data-switch-game]'))button.onclick=()=>proposeSwitch(Number(button.dataset.switchGame));
$('play-other-game').onclick=()=>proposeSwitch(state.game===1?2:1);
$('switch-accept').onclick=()=>action('switch-accept');$('switch-decline').onclick=()=>action('switch-decline');
async function proposeSwitch(game){await action('switch-propose',{game});}
function questionKey(s){return s.game+':'+s.index+':'+s.question?.id;}
async function sendAnswer(answer){
 if(!state||state.yourAnswer!==null||pendingAnswer||state.paused||state.phase!=='question')return;
 const key=questionKey(state),questionId=state.question.id;pendingAnswer={key,answer};renderRoom(state);
 try{await client.post('answer',{answer,questionId});}catch(e){notice(e.message,true);await client.sync().catch(()=>{});}finally{if(pendingAnswer?.key===key)pendingAnswer=null;if(state)renderRoom(state);}
}
async function sendReady(action){
 if(!state||state.paused||pendingReady)return;const me=state.players.find(p=>p.id===state.you);if(me.ready)return;
 pendingReady={key:state.game+':'+state.index+':'+state.phase,action};renderRoom(state);
 try{await client.post(action);}catch(e){notice(e.message,true);await client.sync().catch(()=>{});}finally{pendingReady=null;if(state)renderRoom(state);}
}
async function leave(){const saving=!!state?.saveResults;if(!await confirm('Close this room?',saving?'This closes the room for everyone. Your private session answers stay saved for 30 days. You can delete the saved session from Your sessions after closing.':'This older room does not retain results after closing. Export agreed answers first if you need a copy.'))return;try{await client.leave();state=null;view(saving?'sessions':'home');if(saving)renderSessions();notice(saving?'Room closed. Your private results are saved.':'Room closed.');}catch(e){notice(e.message,true);}}
$('leave-room').onclick=$('end-room').onclick=leave;
$('export-results').onclick=()=>busy($('export-results'),async()=>{
 if(!await confirm('Export the revealed answers?','This creates a file on your device containing everyone’s revealed answers. Make sure all players agree.'))return;
 const {history}=await client.post('export'),{Workbook}=await excel(),book=new Workbook(),sheet=book.addWorksheet('Revealed answers');
 sheet.columns=[{header:'question_id',key:'id',width:20},{header:'game',key:'game',width:10},{header:'question',key:'question',width:80},{header:'category',key:'category',width:20},{header:'player',key:'player',width:25},{header:'answer',key:'answer',width:25}];
 for(const row of history)for(const answer of row.answers)sheet.addRow({...row,player:answer.name,answer:answer.answer});sheet.getRow(1).font={bold:true};sheet.getColumn('question').alignment={wrapText:true};download(new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'between-us-revealed-answers.xlsx');
});
function renderRoom(next){
 const entering=!state||state.code!==next.code,previousPhase=state?.phase,previousSwitch=state?.switchRequest;state=next;if(pendingAnswer?.key!==questionKey(state)||state.yourAnswer!==null)pendingAnswer=null;if(pendingReady?.key!==state.game+':'+state.index+':'+state.phase)pendingReady=null;if(entering||activeView==='room')view('room');$('room').dataset.phase=state.phase;const me=state.players.find(p=>p.id===state.you),lobby=state.phase==='lobby',complete=state.phase==='complete',setDone=state.phase==='set';
 if(state.phase==='question'&&['lobby','set'].includes(previousPhase)&&activeView==='room'&&matchMedia('(max-width:760px)').matches)requestAnimationFrame(()=>$('room-main').scrollIntoView({block:'start',behavior:'auto'}));
 $('room-title').textContent=lobby?'Waiting for your people':GAME_NAMES[state.game];$('copy-code').textContent=state.code;
 $('room-set-label').textContent=lobby?'Your private table':`Set ${state.round.number} of ${state.round.total}`;$('session-id').textContent=state.saveResults?state.sessionId:'This older room is not saved';$('session-id').disabled=!state.saveResults;$('view-saved-session').disabled=!state.saveResults;$('session-id').parentElement.querySelector('span').textContent=state.saveResults?'Saved for 30 days. The ID alone cannot open your answers.':'Start a new room to agree to saving your results.';
 $('people').replaceChildren();for(const p of state.players){const row=document.createElement('div');row.className='person';const avatar=document.createElement('b');avatar.className='avatar color-'+p.seat;avatar.textContent=p.name.slice(0,1).toUpperCase();const copy=document.createElement('div'),name=document.createElement('strong'),small=document.createElement('small');name.textContent=p.name+(p.id===state.you?' (you)':'');small.textContent=!p.connected?'Reconnecting':lobby?(state.players.find(x=>x.id===p.partnerId)?.name?'Partner: '+state.players.find(x=>x.id===p.partnerId).name:'Choosing partner'):p.answered?'Answer locked':'Thinking…';copy.append(name,small);row.append(avatar,copy);const dot=document.createElement('i');dot.className=p.connected?'online':'offline';row.append(dot);$('people').append(row);}
 $('partner-label').hidden=!lobby;$('partner-hint').hidden=!lobby;$('partner-select').replaceChildren(new Option('Select a player',''));for(const p of state.players)if(p.id!==state.you)$('partner-select').append(new Option(p.name,p.id));$('partner-select').value=me.partnerId||'';
 $('partner-hint').textContent=state.pairsConfirmed?'All partners mutually confirmed.':'Both partners must select each other.';
 $('lobby-view').hidden=!lobby;$('question-view').hidden=lobby||complete||setDone;$('complete-view').hidden=!complete;$('set-view').hidden=!setDone;
 $('lobby-hint').textContent=`${state.players.length} of ${state.size} seats filled. ${state.host?'Invite everyone, confirm partners, then start.':'The host will start when everyone is here and partners are confirmed.'}`;
 $('start-room').hidden=!state.host;$('start-room').disabled=!state.pairsConfirmed||state.players.some(p=>!p.connected);
 $('pause-room').hidden=lobby||complete;$('pause-overlay').hidden=!state.paused||lobby||complete||!!state.switchRequest;
 $('room-games').hidden=lobby;
 for(const button of document.querySelectorAll('[data-switch-game]')){const option=state.availableGames?.find(g=>g.game===Number(button.dataset.switchGame));const current=Number(button.dataset.switchGame)===state.game;button.disabled=current||!option?.count||!!state.switchRequest;button.classList.toggle('active',current);button.setAttribute('aria-pressed',String(current));button.querySelector('small').textContent=current?'Playing now':!option?.count?'Not in this deck':option.phase==='complete'?'View completed game':option.phase==='new'?'Start game':'Resume progress';}
 $('play-other-game').disabled=!state.availableGames?.some(g=>g.game!==state.game&&g.count>0);
 $('switch-overlay').hidden=!state.switchRequest;
 if(state.switchRequest){const request=state.switchRequest,accepted=request.accepted.includes(state.you),who=state.players.find(p=>p.id===request.by)?.name||'A player';$('switch-copy').textContent=who+' would like to switch to '+GAME_NAMES[request.game]+'. Both games keep their answers and scores.';$('switch-progress').textContent=request.accepted.length+' of '+state.size+' players agree.';$('switch-accept').disabled=accepted||state.players.some(p=>!p.connected);$('switch-accept').textContent=accepted?'Agreed — waiting for everyone':'Switch together';if(!previousSwitch)setTimeout(()=>(accepted?$('switch-decline'):$('switch-accept')).focus(),0);}
 const connected=state.players.every(p=>p.connected);$('pause-copy').textContent=connected?'Take a moment. Resume when everyone is comfortable.':'Waiting for all players to reconnect. Answers are safe and the question is paused.';$('resume-room').disabled=!connected;
 $('room-scores').hidden=lobby;renderRoomScores(state.scores);renderSummary($('final-scores'),state.scores,state.total);renderSummary($('set-summary-scores'),state.setScores,state.round.size);
 if(complete){$('complete-copy').textContent=`${state.completed} questions, ${state.round.total} ${state.round.total===1?'set':'sets'}, and a little more to talk about. `+(state.saveResults?`Saved privately until ${new Date(state.resultExpires).toLocaleDateString()}.`:'This older room does not save results after closing. Export them if everyone agrees.');return;}
 if(setDone){$('set-summary-label').textContent=`Set ${state.round.number} complete`;$('next-set').disabled=me.ready||!!pendingReady||state.paused;$('next-set').textContent=me.ready||pendingReady?'You’re ready — waiting for everyone':'Start the next set →';$('set-ready-status').textContent=`${state.players.filter(p=>p.ready).length} of ${state.size} ready. Everyone moves into the next set together.`;return;}
 if(lobby)return;
 $('question-category').textContent=state.question.category;$('question-progress').textContent=`${state.index+1} / ${state.total}`;$('progress-fill').style.width=((state.index+1)/state.total*100)+'%';$('question-format').textContent=GAME_NAMES[state.game];$('question-text').textContent=state.question.text;
 $('question-progress').textContent=`Card ${state.round.position} of ${state.round.size}`;$('set-dots').replaceChildren();for(let i=1;i<=state.round.size;i++){const dot=document.createElement('i');dot.className=i<state.round.position?'done':i===state.round.position?'current':'';$('set-dots').append(dot);}
 const key=questionKey(state)+':'+state.choices.map(c=>c.id).join(',');if(key!==answerKey){answerKey=key;$('answers').replaceChildren();for(const [index,choice] of state.choices.entries()){const button=document.createElement('button');button.className='answer answer-'+index;button.dataset.choice=choice.id;button.textContent=choice.label;button.onclick=()=>sendAnswer(choice.id);$('answers').append(button);}}
 $('answers').dataset.choices=state.choices.length;for(const button of $('answers').children){const chosen=state.yourAnswer===button.dataset.choice||pendingAnswer?.answer===button.dataset.choice;button.classList.toggle('chosen',chosen);button.setAttribute('aria-pressed',String(chosen));button.classList.toggle('is-sending',!!pendingAnswer&&pendingAnswer.answer===button.dataset.choice);button.disabled=state.yourAnswer!==null||!!pendingAnswer||state.paused||state.phase==='reveal';}
 $('skip-question').hidden=state.yourAnswer!==null||state.phase==='reveal';$('skip-question').disabled=state.paused||!!pendingAnswer;
 const answered=state.players.filter(p=>p.answered).length;$('answer-status').textContent=pendingAnswer?'Sending your answer…':state.phase==='reveal'?'Everyone answered. Here’s the reveal.':state.yourAnswer!==null?`Your answer is locked. ${answered} of ${state.size} players have answered.`:`Choose your answer. ${answered} of ${state.size} players have answered.`;
 $('reveal').hidden=state.phase!=='reveal';$('reveal-answers').replaceChildren();for(const a of state.reveal||[]){const row=document.createElement('div'),name=document.createElement('strong'),answer=document.createElement('span');name.textContent=a.name;answer.textContent=a.label;row.append(name,answer);$('reveal-answers').append(row);}
 if(state.phase==='reveal'){
  const outcome=state.match;$('match-feedback').className='match-feedback '+outcome;
  $('match-title').textContent=outcome==='match'?'Same wavelength.':outcome==='different'?'A new side of you.':'Your pace. Your choice.';
  $('match-copy').textContent=outcome==='match'?'Your answers match. A little magic, together.':outcome==='different'?'Different answers this time. Try the next one — or talk about this one.':'Someone passed. No pressure, and no point lost.';
  $('match-point').textContent=outcome==='match'?'+1':'—';
  const key=state.code+':'+state.game+':'+state.index;if(outcome==='match'&&lastCelebrated!==key){lastCelebrated=key;celebrate();}
 }
 $('next-question').disabled=me.ready||!!pendingReady||state.paused;$('next-question').textContent=me.ready||pendingReady?'You’re ready — waiting for everyone':state.index===state.total-1?'Ready to finish →':'Ready for next question →';$('next-status').textContent=`${state.players.filter(p=>p.ready).length} of ${state.size} ready. The next card opens only when everyone is ready.`;
 if(!me.ready&&!pendingReady&&state.round.position===state.round.size&&state.index<state.total-1)$('next-question').textContent='See this set’s score →';
}
function renderRoomScores(scores){
 $('room-scores').replaceChildren();for(const score of scores||[]){const row=document.createElement('div');row.className='score-row';const copy=document.createElement('div'),names=document.createElement('span'),small=document.createElement('small'),points=document.createElement('strong');names.textContent=score.names.join(' & ');small.textContent=`${score.answered} compared · ${score.percent}% in sync`;points.textContent=score.points;copy.append(names,small);row.append(copy,points);$('room-scores').append(row);}
 const total=state?.sessionScores?.find(s=>s.ids.includes(state.you));if(total){const p=document.createElement('p');p.className='session-total';p.textContent=`Session total: ${total.points} matches across ${state.sessionCompleted} shared reveals`;$('room-scores').append(p);}
}
function renderSummary(target,scores,total){
 target.replaceChildren();for(const score of scores||[]){const card=document.createElement('div'),names=document.createElement('p'),points=document.createElement('strong'),outof=document.createElement('small'),detail=document.createElement('span');card.className='summary-score';names.textContent=score.names.join(' & ');points.textContent=score.points;outof.textContent=' / '+total;points.append(outof);detail.textContent=`${score.percent}% matched · ${score.answered} compared${score.skipped?' · '+score.skipped+' skipped':''}`;card.append(names,points,detail);target.append(card);}
}
function celebrate(){
 const target=$('celebration');target.replaceChildren();for(let i=0;i<24;i++){const particle=document.createElement('i');particle.style.setProperty('--x',Math.round(Math.cos(i*.91)*(80+i*5))+'px');particle.style.setProperty('--y',Math.round(-100-Math.sin(i*.7)*190)+'px');particle.style.setProperty('--r',i*57+'deg');particle.style.setProperty('--delay',(i%6)*25+'ms');if(i%3===0)particle.style.background='#c880a4';target.append(particle);}
 $('room-main').classList.remove('celebrate');void $('room-main').offsetWidth;$('room-main').classList.add('celebrate');
}
function sessionHandles(){try{return JSON.parse(localStorage.getItem('between-us.records')||'[]').filter(h=>h.resultExpires>Date.now());}catch{return [];}}
function forgetHandle(id){try{localStorage.setItem('between-us.records',JSON.stringify(sessionHandles().filter(h=>h.sessionId!==id)));}catch{}}
function renderSessions(){
 $('session-detail').hidden=true;$('session-list').hidden=false;$('session-list').replaceChildren();const handles=sessionHandles();
 if(!handles.length){const empty=document.createElement('div'),title=document.createElement('h2'),copy=document.createElement('p');empty.className='session-empty';title.textContent='Your story starts with a card.';copy.textContent='Play a session on this device and your private results will appear here. Saved sessions are kept for 30 days.';empty.append(title,copy);$('session-list').append(empty);return;}
 for(const handle of handles){const button=document.createElement('button'),copy=document.createElement('div'),name=document.createElement('h3'),meta=document.createElement('p'),id=document.createElement('code'),arrow=document.createElement('span');button.className='session-entry';name.textContent=(handle.name||'Your')+'’s session';meta.textContent=new Date(handle.created||Date.now()).toLocaleDateString()+' · private until '+new Date(handle.resultExpires).toLocaleDateString();id.textContent=handle.sessionId;arrow.textContent='→';copy.append(name,meta,id);button.append(copy,arrow);button.onclick=()=>openSaved(handle);$('session-list').append(button);}
}
async function openSaved(handle){
 if(!handle){notice('Saved access is available only on a device that joined this session.',true);return;}
 try{const data=await client.post('results',handle);savedHandle=handle;savedData=data;view('sessions');$('session-list').hidden=true;$('session-detail').hidden=false;
  $('saved-title').textContent=data.history.length+' shared '+(data.history.length===1?'reveal':'reveals');$('saved-id').textContent='Session '+data.sessionId+' · saved until '+new Date(data.expires).toLocaleDateString();renderSummary($('saved-scores'),data.scores,data.total);$('saved-answers').replaceChildren();
  for(const row of data.history){const card=document.createElement('article'),meta=document.createElement('small'),question=document.createElement('h3'),answers=document.createElement('div');card.className='saved-card';meta.textContent=`${GAME_NAMES[row.game]||"Game"} · Set ${row.set} · Card ${row.index+1} · ${row.category}`;question.textContent=row.question;answers.className='saved-answer-grid';for(const answer of row.answers){const p=document.createElement('p'),name=document.createElement('strong'),label=document.createElement('span');name.textContent=answer.name;label.textContent=answer.label;p.append(name,label);answers.append(p);}card.append(meta,question,answers);
   const outcome=row.outcomes.find(o=>o.ids.includes(data.you));if(outcome){const badge=document.createElement('span');badge.className='pill';badge.textContent=outcome.outcome==='match'?'A match · +1':outcome.outcome==='different'?'Different answers':'Passed with care';card.append(badge);}$('saved-answers').append(card);}
  if(!data.history.length){const p=document.createElement('p');p.className='session-empty';p.textContent='No shared reveals yet. Answers appear here after every player has answered.';$('saved-answers').append(p);}
  $('saved-pending').hidden=!data.yourPendingAnswer;if(data.yourPendingAnswer)$('saved-pending').textContent='Your private, unrevealed answer: '+data.yourPendingAnswer.answer+' — '+data.yourPendingAnswer.question+'. Other players’ unrevealed answers stay hidden.';
 }catch(e){notice(e.message,true);if(e.status===404){forgetHandle(handle.sessionId);renderSessions();}}
}
$('back-sessions').onclick=renderSessions;
document.addEventListener('keydown',e=>{if($('switch-overlay').hidden)return;if(e.key==='Escape'){e.preventDefault();action('switch-decline');}if(e.key==='Tab'){const buttons=[...$('switch-overlay').querySelectorAll('button:not(:disabled)')];if(!buttons.length)return;const first=buttons[0],last=buttons.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
$('view-saved-session').onclick=()=>openSaved(client.session);
$('delete-saved').onclick=async()=>{if(!savedHandle)return;if(!await confirm('Delete this saved session for everyone?','This permanently deletes the saved answers and scores for all participants. Close the room first. Export a copy before deleting if everyone agrees.'))return;try{await client.post('delete-results',savedHandle);forgetHandle(savedHandle.sessionId);savedHandle=null;savedData=null;renderSessions();notice('Saved answers and scores deleted for every player.');}catch(e){notice(e.message,true);}};
$('export-saved').onclick=()=>busy($('export-saved'),async()=>{
 if(!savedData||!await confirm('Export your shared reveals?','The Excel file will contain every player’s revealed answers. Save it only with everyone’s agreement.'))return;
 const {Workbook}=await excel(),book=new Workbook(),sheet=book.addWorksheet('Session answers');sheet.columns=[{header:'session_id',key:'session',width:40},{header:'game',key:'game',width:24},{header:'set',key:'set',width:8},{header:'question',key:'question',width:80},{header:'player',key:'name',width:24},{header:'answer',key:'answer',width:24}];for(const row of savedData.history)for(const a of row.answers)sheet.addRow({session:savedData.sessionId,game:GAME_NAMES[row.game],set:row.set,question:row.question,name:a.name,answer:a.label});sheet.getRow(1).font={bold:true};sheet.getColumn('question').alignment={wrapText:true};download(new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'between-us-session-'+savedData.sessionId+'.xlsx');
});
const invite=new URLSearchParams(location.search).get('room');if(invite){$('join-code').value=invite.toUpperCase().slice(0,6);$('join-form').classList.add('invited');setTimeout(()=>$('guest-name').focus(),100);}
initMusicPlayer();counts();table();view('home');client.restore();document.documentElement.dataset.appReady='true';
try{const response=await fetch('/api/question-library');if(!response.ok)throw Error('Published library unavailable. Retry or choose a deck on this device.');const data=await response.json(),checked=validateQuestions(data.questions);if(checked.errors.length)throw Error('Published library could not be loaded.');published=checked.questions;publicLoaded=true;counts();}catch(e){notice(e.message,true);$('deck-label').textContent='Published library unavailable — choose another deck or reload.';}
