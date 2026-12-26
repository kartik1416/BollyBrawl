import {renderQuestion} from './schema.js';
import {validatePublicQuestions} from './publishing.js';
export const ROOM_LIFE=12*60*60*1000;
export const RESULT_LIFE=30*24*60*60*1000;
export const SET_SIZE=15;
export const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
export function cleanName(value){const name=String(value||'').trim();if(!name||name.length>24||/[\u0000-\u001f<>]/.test(name))fail('Enter a name with 1–24 characters.');return name;}
export function createPlayer(name,seat){return {id:crypto.randomUUID(),token:crypto.randomUUID()+crypto.randomUUID(),seat,name:cleanName(name),partnerId:null};}
export function createSession(body,code){
 if(!body.adult||!body.consent)fail('Confirm you are 18+ and agree to play voluntarily.');
 if(body.saveResults!==true)fail('Reload the game and agree to private session saving before creating a room.');
 const size=Number(body.size);if(![2,4].includes(size))fail('Choose two or four players.');
 const checked=validatePublicQuestions(body.questions);if(checked.errors.length)fail(checked.errors[0]);
 const game=Number(body.game);if(![1,2].includes(game))fail('Choose a game.');
 const banks={1:checked.questions.filter(q=>q.enabled&&q.game===1),2:checked.questions.filter(q=>q.enabled&&q.game===2)};
 if(!banks[game].length)fail('Import enabled questions for this game, or use the demo.');
 if(body.shuffle)for(const deck of Object.values(banks))for(let i=deck.length-1;i>0;i--){const n=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[deck[n],deck[i]]=[deck[i],deck[n]];}
 return {code,saveResults:true,sessionId:crypto.randomUUID(),resultExpires:Date.now()+RESULT_LIFE,size,game,created:Date.now(),expires:Date.now()+ROOM_LIFE,players:[createPlayer(body.name,0)],banks,modes:{},switchRequest:null,questions:banks[game],phase:'lobby',index:0,answers:{},ready:[],history:[],paused:false};
}
export function findPlayer(room,token){if(!room)fail('Room not found. Check the code.',404);const p=room.players.find(p=>p.token===token);if(!p)fail('This room session is invalid.',403);return p;}
export function isRevealed(room){return room.players.length===room.size&&room.players.every(p=>Object.hasOwn(room.answers,p.id));}
export function pairsConfirmed(room){return room.players.length===room.size&&room.players.every(p=>p.partnerId!==p.id&&room.players.find(other=>other.id===p.partnerId)?.partnerId===p.id);}
export function joinSession(room,body){
 if(!room)fail('Room not found. Check the code.',404);
 if(!body.adult||!body.consent)fail('Confirm you are 18+ and agree to play voluntarily.');
 if(room.saveResults&&body.saveResults!==true)fail('Reload the game and agree to private session saving before joining.');
 if(room.phase!=='lobby'||room.players.length>=room.size)fail('This room is full or already started.');
 const p=createPlayer(body.name,room.players.length);if(room.players.some(x=>x.name.toLowerCase()===p.name.toLowerCase()))fail('Choose a different display name in this room.');
 room.players.push(p);return p;
}
export function applyAction(room,player,action,body,connected=()=>true){
 if(body.expectedGame!==undefined&&body.expectedGame!==room.game)fail('The game changed. Your screen is being refreshed.',409);
 if(body.expectedIndex!==undefined&&body.expectedIndex!==room.index)fail('The question changed. Your screen is being refreshed.',409);
 if(room.switchRequest&&!['switch-accept','switch-decline'].includes(action))fail('Respond to the game-switch request first.',409);
 if(action==='switch-propose'){
  const target=Number(body.game);if(room.phase==='lobby')fail('Start the session before switching games.');
  if(![1,2].includes(target)||target===room.game||!room.banks?.[target]?.length)fail('That game is not available in this session.');
  if(!room.players.every(connected))fail('Wait for everyone to reconnect before switching.');
  room.switchRequest={game:target,by:player.id,accepted:[player.id]};return;
 }
 if(action==='switch-decline'){if(!room.switchRequest)fail('No game-switch request is open.');room.switchRequest=null;return;}
 if(action==='switch-accept'){
  const request=room.switchRequest;if(!request)fail('No game-switch request is open.');if(!room.players.every(connected))fail('Wait for everyone to reconnect.');
  if(!request.accepted.includes(player.id))request.accepted.push(player.id);
  if(room.players.every(p=>request.accepted.includes(p.id))){
   room.modes||={};room.modes[room.game]={index:room.index,phase:room.phase,answers:{...room.answers}};
   room.game=request.game;room.questions=room.banks[room.game];const saved=room.modes[room.game];room.index=saved?.index||0;room.phase=saved?.phase||'question';room.answers={...(saved?.answers||{})};room.ready=[];room.paused=false;room.switchRequest=null;
  }return;
 }
 if(action==='partner'){
  if(room.phase!=='lobby')fail('Partner selection is locked after the game starts.');
  if(body.partnerId===player.id||!room.players.some(p=>p.id===body.partnerId))fail('Choose another player as your partner.');player.partnerId=body.partnerId;return;
 }
 if(action==='start'){
  if(player.seat!==0)fail('Only the host can start.',403);
  if(room.phase!=='lobby')fail('The game has already started.');
  if(!pairsConfirmed(room))fail('Wait for all players and mutual partner selections.');
  if(!room.players.every(connected))fail('Wait for everyone to reconnect.');room.phase='question';return;
 }
 if(action==='answer'){
  if(room.phase!=='question'||room.paused)fail('Wait until the question is open.');
  if(Object.hasOwn(room.answers,player.id))fail('Your answer is already locked.');
  const allowed=room.game===1?['YES','NO','MAYBE','SKIP']:[player.id,player.partnerId,'BOTH','NONE','SKIP'];
  if(!allowed.includes(body.answer))fail('Choose one of the displayed answers.');
  if(body.questionId!==room.questions[room.index].id)fail('This question has changed.');
  room.answers[player.id]=body.answer;
  if(isRevealed(room)){room.phase='reveal';room.history.push({game:room.game,index:room.index,answers:{...room.answers}});}return;
 }
 if(action==='next'){
  if(room.phase!=='reveal'||!isRevealed(room)||room.paused)fail('Everyone must answer before continuing.');
  if(!room.ready.includes(player.id))room.ready.push(player.id);
  if(room.players.every(p=>room.ready.includes(p.id))){room.index++;room.answers={};room.ready=[];room.phase=room.index>=room.questions.length?'complete':room.index%SET_SIZE===0?'set':'question';}return;
 }
 if(action==='next-set'){
  if(room.phase!=='set'||room.paused)fail('Wait for the set results.');
  if(!room.ready.includes(player.id))room.ready.push(player.id);
  if(room.players.every(p=>room.ready.includes(p.id))){room.ready=[];room.phase='question';}return;
 }
 if(action==='pause'){
  if(room.phase==='lobby'||room.phase==='complete')fail('The game is not running.');
  if(body.paused===false&&!room.players.every(connected))fail('Wait for everyone to reconnect.');room.paused=body.paused!==false;return;
 }
 fail('Unknown action.',404);
}
export function pairs(room){return room.players.filter(p=>p.partnerId&&p.seat<room.players.find(other=>other.id===p.partnerId)?.seat).map(p=>[p,room.players.find(other=>other.id===p.partnerId)]);}
export function matchOutcome(answers,pair){
 const a=answers[pair[0].id],b=answers[pair[1].id];
 if(!a||!b||a==='SKIP'||b==='SKIP')return 'skipped';
 return a===b?'match':'different';
}
export function scorePairs(room,set=null,game=room.game){
 const history=room.history.filter(h=>(game===null||(h.game||room.game)===game)&&(set===null||Math.floor(h.index/SET_SIZE)===set));
 return pairs(room).map(pair=>{
  const outcomes=history.map(h=>matchOutcome(h.answers,pair)),points=outcomes.filter(o=>o==='match').length,eligible=outcomes.filter(o=>o!=='skipped').length;
  return {ids:pair.map(p=>p.id),names:pair.map(p=>p.name),points,answered:eligible,played:history.length,skipped:outcomes.length-eligible,percent:eligible?Math.round(points/eligible*100):0};
 });
}
export function historyQuestion(room,h){return (h.game||room.game)===room.game?room.questions[h.index]:room.banks?.[h.game]?.[h.index];}
export function sessionRecord(room){
 if(!room.saveResults)fail('This older room does not retain saved results. Start a new room to save a session.');
 const pending=[];for(const g of [1,2]){const saved=g===room.game?room:room.modes?.[g];if(saved?.phase==='question'&&Object.keys(saved.answers).length){const question=g===room.game?room.questions[saved.index]:room.banks?.[g]?.[saved.index];if(question)pending.push({game:g,question,answers:{...saved.answers}});}}
 return {sessionId:room.sessionId,code:room.code,created:room.created,expires:room.resultExpires||room.created+RESULT_LIFE,ended:Date.now(),game:room.game,total:room.banks?Object.values(room.banks).reduce((n,q)=>n+q.length,0):room.questions.length,players:room.players.map(p=>({...p})),scores:scorePairs(room,null,null),rows:room.history.map(h=>({game:h.game||room.game,index:h.index,set:Math.floor(h.index/SET_SIZE)+1,question:historyQuestion(room,h),answers:h.answers})),pending:pending[0]||null,pendingQuestions:pending};
}
export function sessionResult(record,token){
 if(!record||record.expires<Date.now())fail('Saved session not found or expired.',404);
 const viewer=findPlayer(record,token);
 const players=record.players.map(({id,name,seat,partnerId})=>({id,name,seat,partnerId}));
 const label=answer=>players.find(p=>p.id===answer)?.name||({SKIP:'Skipped',NONE:'Neither',BOTH:'Both'})[answer]||answer;
 const pending=(record.pendingQuestions||[record.pending].filter(Boolean)).filter(p=>Object.hasOwn(p.answers,viewer.id)).map(p=>({game:p.game||p.question.game,question:renderQuestion(p.question.question,viewer,players),answer:label(p.answers[viewer.id])}));
 return {sessionId:record.sessionId,code:record.code,created:record.created,expires:record.expires,game:record.game,total:record.total,scores:record.scores,players,you:viewer.id,history:record.rows.map(row=>({game:row.game||row.question.game,index:row.index,set:row.set,id:row.question.id,question:renderQuestion(row.question.question,viewer,players),category:row.question.category,answers:players.map(p=>({id:p.id,name:p.name,label:label(row.answers[p.id])})),outcomes:pairs(record).map(pair=>({ids:pair.map(p=>p.id),outcome:matchOutcome(row.answers,pair)}))})),yourPendingAnswer:pending[0]||null,yourPendingAnswers:pending};
}
export function publicState(room,viewer,connected=()=>true){
 const q=room.questions[room.index],revealed=room.phase==='reveal';
 const players=room.players.map(({id,name,seat,partnerId})=>({id,name,seat,partnerId,connected:connected({id}),answered:Object.hasOwn(room.answers,id),ready:room.ready.includes(id)}));
 const partner=players.find(p=>p.id===viewer.partnerId),pair=[players.find(p=>p.id===viewer.id),partner].filter(Boolean).sort((a,b)=>a.seat-b.seat);
 const setIndex=Math.floor(Math.max(0,Math.min(room.index-(room.phase==='set'?1:0),room.questions.length-1))/SET_SIZE),setSize=Math.min(SET_SIZE,room.questions.length-setIndex*SET_SIZE);
 return {revision:room.revision||0,availableGames:[1,2].map(game=>({game,count:room.banks?.[game]?.length||(game===room.game?room.questions.length:0),phase:game===room.game?room.phase:room.modes?.[game]?.phase||'new'})),switchRequest:room.switchRequest||null,sessionScores:scorePairs(room,null,null),sessionCompleted:room.history.length,code:room.code,sessionId:room.sessionId,saveResults:!!room.saveResults,resultExpires:room.resultExpires,size:room.size,game:room.game,phase:room.phase,index:room.index,total:room.questions.length,expires:room.expires,paused:room.paused||!!room.switchRequest,players,you:viewer.id,host:viewer.seat===0,pairsConfirmed:pairsConfirmed(room),round:{number:setIndex+1,total:Math.ceil(room.questions.length/SET_SIZE),position:Math.min(setSize,room.index-setIndex*SET_SIZE+1),size:setSize},scores:scorePairs(room),setScores:scorePairs(room,setIndex),match:revealed&&partner?matchOutcome(room.answers,[viewer,partner]):null,question:q?{id:q.id,category:q.category,text:renderQuestion(q.question,viewer,players)}:null,choices:room.game===1?['YES','NO','MAYBE'].map(id=>({id,label:id})):[...pair.map(p=>({id:p.id,label:p.name})),{id:'BOTH',label:'Both'},{id:'NONE',label:'Neither'}],yourAnswer:room.answers[viewer.id]??null,reveal:revealed?room.players.map(p=>({id:p.id,name:p.name,answer:room.answers[p.id],label:room.players.find(other=>other.id===room.answers[p.id])?.name||({NONE:'Neither',BOTH:'Both',SKIP:'Skipped'})[room.answers[p.id]]||room.answers[p.id]})):null,completed:room.history.filter(h=>(h.game||room.game)===room.game).length};
}
