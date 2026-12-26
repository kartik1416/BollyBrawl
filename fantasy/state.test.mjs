import test from 'node:test';
import assert from 'node:assert/strict';
import {validateQuestions,DEMO_QUESTIONS} from './schema.js';
import {createSession,joinSession,applyAction,publicState,isRevealed,scorePairs,sessionRecord,sessionResult} from './state.js';
function room(size=2,game=1){const r=createSession({saveResults:true,size,game,name:'Alex',adult:true,consent:true,questions:DEMO_QUESTIONS},'ABC234');for(let i=1;i<size;i++)joinSession(r,{saveResults:true,name:['Blair','Casey','Drew'][i-1],adult:true,consent:true});for(let i=0;i<size;i++)r.players[i].partnerId=r.players[i%2?i-1:i+1].id;return r;}
test('imports over 1,000 questions and rejects duplicates and invalid fields',()=>{
 const rows=Array.from({length:1500},(_,i)=>({...DEMO_QUESTIONS[0],id:'q-'+i,sort_order:i}));assert.equal(validateQuestions(rows).questions.length,1500);
 assert.match(validateQuestions([...rows,rows[0]]).errors[0],/duplicate/);assert.ok(validateQuestions([{id:'x',game:3,question:'',enabled:'wrong'}]).errors.length);
 assert.ok(validateQuestions([{...rows[0],question:'Hello {unknown}'}]).errors.length);
});
test('four-player reveals stay private until all four answers are locked',()=>{
 const r=room(4);applyAction(r,r.players[0],'start',{});const q=r.questions[0].id;
 for(const [i,p] of r.players.entries()){
  if(i<3){applyAction(r,p,'answer',{answer:i===1?'NO':'YES',questionId:q});assert.equal(publicState(r,r.players[3]).reveal,null);assert.equal(publicState(r,r.players[3]).yourAnswer,null);assert.equal(r.phase,'question');}
 }
 assert.throws(()=>applyAction(r,r.players[0],'next',{}),/Everyone/);
 applyAction(r,r.players[3],'answer',{answer:'SKIP',questionId:q});assert.equal(r.phase,'reveal');assert.equal(publicState(r,r.players[0]).reveal.length,4);assert.ok(isRevealed(r));
 assert.throws(()=>applyAction(r,r.players[0],'answer',{answer:'MAYBE',questionId:q}));
 for(const p of r.players.slice(0,3)){applyAction(r,p,'next',{});assert.equal(r.index,0);}applyAction(r,r.players[3],'next',{});assert.equal(r.index,1);assert.equal(r.phase,'question');assert.deepEqual(r.answers,{});
});
test('mutual partner confirmation and host-only start are enforced',()=>{
 const r=room(4);r.players[3].partnerId=null;assert.throws(()=>applyAction(r,r.players[0],'start',{}),/mutual/);r.players[3].partnerId=r.players[2].id;assert.throws(()=>applyAction(r,r.players[1],'start',{}),/host/);assert.throws(()=>applyAction(r,r.players[0],'start',{},()=>false),/reconnect/);
});
test('person-choice answers allow only the confirmed couple and name tokens resolve per viewer',()=>{
 const r=room(4,2);r.questions[0].question='{person_a} or {person_b}: who surprises {partner}?';applyAction(r,r.players[0],'start',{});
 const p=r.players[2],s=publicState(r,p);assert.equal(s.question.text,'Casey or Drew: who surprises Drew?');assert.deepEqual(s.choices.map(c=>c.label),['Casey','Drew','Both','Neither']);
 assert.throws(()=>applyAction(r,p,'answer',{answer:r.players[0].id,questionId:r.questions[0].id}),/displayed/);
 assert.throws(()=>applyAction(r,p,'answer',{answer:p.id,questionId:'old'}),/changed/);
});
test('pause blocks answer and next actions; completion only follows the final reveal',()=>{
 const r=room();r.questions=r.questions.slice(0,1);applyAction(r,r.players[0],'start',{});applyAction(r,r.players[0],'pause',{paused:true});assert.throws(()=>applyAction(r,r.players[0],'answer',{answer:'YES',questionId:r.questions[0].id}),/Wait/);applyAction(r,r.players[0],'pause',{paused:false});for(const p of r.players)applyAction(r,p,'answer',{answer:'MAYBE',questionId:r.questions[0].id});assert.equal(r.phase,'reveal');for(const p of r.players)applyAction(r,p,'next',{});assert.equal(r.phase,'complete');assert.equal(r.history.length,1);
});

test('sets stop after 15 cards and score each matching non-skipped pair once',()=>{
 const r=room();r.questions=Array.from({length:16},(_,i)=>({...DEMO_QUESTIONS[0],id:'set-'+i}));applyAction(r,r.players[0],'start',{});
 for(let i=0;i<15;i++){
  applyAction(r,r.players[0],'answer',{answer:i===14?'SKIP':'YES',questionId:r.questions[i].id});
  assert.equal(publicState(r,r.players[1]).match,null);
  applyAction(r,r.players[1],'answer',{answer:i<10?'YES':'NO',questionId:r.questions[i].id});
  const score=publicState(r,r.players[0]);assert.equal(score.match,i<10?'match':i===14?'skipped':'different');
  for(const p of r.players)applyAction(r,p,'next',{});
 }
 assert.equal(r.phase,'set');assert.equal(r.index,15);assert.equal(scorePairs(r)[0].points,10);assert.equal(scorePairs(r)[0].answered,14);
 const s=publicState(r,r.players[0]);assert.equal(s.round.number,1);assert.equal(s.round.size,15);
 assert.throws(()=>applyAction(r,r.players[0],'answer',{answer:'YES',questionId:r.questions[15].id}));
 applyAction(r,r.players[0],'next-set',{});assert.equal(r.phase,'set');applyAction(r,r.players[1],'next-set',{});assert.equal(r.phase,'question');
 assert.equal(publicState(r,r.players[0]).round.number,2);assert.equal(publicState(r,r.players[0]).round.size,1);
 for(const p of r.players)applyAction(r,p,'answer',{answer:'MAYBE',questionId:r.questions[15].id});for(const p of r.players)applyAction(r,p,'next',{});
 assert.equal(r.phase,'complete');assert.equal(publicState(r,r.players[0]).round.position,1);assert.equal(scorePairs(r)[0].points,11);
});

test('game-two scoring compares the selected person, and four players have separate couple scores',()=>{
 const r=room(4,2);applyAction(r,r.players[0],'start',{});
 for(const [i,p] of r.players.entries())applyAction(r,p,'answer',{questionId:r.questions[0].id,answer:i<2?r.players[0].id:p.id});
 assert.deepEqual(scorePairs(r).map(s=>s.points),[1,0]);assert.equal(publicState(r,r.players[0]).match,'match');assert.equal(publicState(r,r.players[2]).match,'different');
});

test('saved results require participant access and never leak another unsubmitted reveal',()=>{
 const r=room();applyAction(r,r.players[0],'start',{});applyAction(r,r.players[0],'answer',{answer:'YES',questionId:r.questions[0].id});
 const record=sessionRecord(r);assert.throws(()=>sessionResult(record,'wrong'),/invalid/);
 const other=sessionResult(record,r.players[1].token);assert.equal(other.history.length,0);assert.equal(other.yourPendingAnswer,null);assert.equal(other.players.some(p=>p.token),false);
 assert.equal(sessionResult(record,r.players[0].token).yourPendingAnswer.answer,'YES');
 applyAction(r,r.players[1],'answer',{answer:'YES',questionId:r.questions[0].id});
 const done=sessionResult(sessionRecord(r),r.players[1].token);assert.equal(done.history.length,1);assert.equal(done.scores[0].points,1);
 assert.throws(()=>sessionResult({...sessionRecord(r),expires:Date.now()-1},r.players[0].token),/expired/);
});

test('saving a new session requires the current host and joiner consent flow',()=>{
 assert.throws(()=>createSession({size:2,game:1,name:'Alex',adult:true,consent:true,questions:DEMO_QUESTIONS},'ABC234'),/agree to private session saving/);
 const r=createSession({size:2,game:1,name:'Alex',adult:true,consent:true,saveResults:true,questions:DEMO_QUESTIONS},'ABC234');
 assert.throws(()=>joinSession(r,{name:'Blair',adult:true,consent:true}),/agree to private session saving/);
 assert.throws(()=>sessionRecord({...r,saveResults:false}),/older room/);
});

test('new rooms reject explicit imported decks on the server',()=>{
 assert.throws(()=>createSession({size:2,game:1,name:'Alex',adult:true,consent:true,saveResults:true,questions:[{...DEMO_QUESTIONS[0],question:'sexual content'}]},'ABC234'),/non-explicit/);
});

test('Both is a valid matching answer and game switching preserves private progress and combined results',()=>{
 const r=room(),[a,b]=r.players;applyAction(r,a,'start',{});applyAction(r,a,'answer',{answer:'YES',questionId:r.questions[0].id});
 applyAction(r,a,'switch-propose',{game:2});assert.equal(publicState(r,a).paused,true);assert.equal(publicState(r,b).yourAnswer,null);
 assert.throws(()=>applyAction(r,b,'answer',{answer:'NO',questionId:r.questions[0].id}),/switch request/);
 applyAction(r,b,'switch-accept',{});assert.equal(r.game,2);assert.equal(r.phase,'question');assert.deepEqual(r.answers,{});
 for(const p of r.players)applyAction(r,p,'answer',{answer:'BOTH',questionId:r.questions[0].id});
 assert.equal(publicState(r,a).match,'match');assert.equal(scorePairs(r)[0].points,1);
 applyAction(r,a,'switch-propose',{game:1});applyAction(r,b,'switch-accept',{});assert.equal(r.game,1);assert.equal(r.answers[a.id],'YES');assert.equal(r.phase,'question');
 assert.equal(scorePairs(r)[0].points,0);applyAction(r,b,'answer',{answer:'YES',questionId:r.questions[0].id});assert.equal(publicState(r,a).sessionScores[0].points,2);
 const saved=sessionResult(sessionRecord(r),a.token);assert.deepEqual(saved.history.map(h=>h.game),[2,1]);assert.equal(saved.history[0].answers[0].label,'Both');assert.equal(saved.history[0].id,'demo-4');assert.equal(saved.history[1].id,'demo-1');
});

test('every player must agree to switch and declining restores the existing question',()=>{
 const r=room(4),original=r.questions[0].id;applyAction(r,r.players[0],'start',{});applyAction(r,r.players[0],'switch-propose',{game:2});
 applyAction(r,r.players[1],'switch-accept',{});applyAction(r,r.players[2],'switch-accept',{});assert.equal(r.game,1);
 assert.throws(()=>applyAction(r,r.players[3],'switch-accept',{},()=>false),/reconnect/);
 applyAction(r,r.players[3],'switch-decline',{});assert.equal(r.switchRequest,null);assert.equal(r.questions[0].id,original);assert.equal(r.phase,'question');
 applyAction(r,r.players[0],'switch-propose',{game:2});for(const p of r.players.slice(1))applyAction(r,p,'switch-accept',{});assert.equal(r.game,2);
 assert.throws(()=>applyAction(r,r.players[0],'answer',{expectedGame:1,answer:'YES',questionId:original}),/game changed/);
});

test('a completed game can switch to the other format without losing its final score',()=>{
 const r=room(),[a,b]=r.players;applyAction(r,a,'start',{});
 for(let i=0;i<r.questions.length;i++){
  for(const p of r.players)applyAction(r,p,'answer',{questionId:r.questions[r.index].id,answer:'YES'});
  for(const p of r.players)applyAction(r,p,'next',{});
 }
 const score=scorePairs(r)[0].points,sessionId=r.sessionId;assert.equal(r.phase,'complete');
 applyAction(r,a,'switch-propose',{game:2});applyAction(r,b,'switch-accept',{});assert.equal(r.phase,'question');assert.equal(r.sessionId,sessionId);
 applyAction(r,a,'switch-propose',{game:1});applyAction(r,b,'switch-accept',{});assert.equal(r.phase,'complete');assert.equal(scorePairs(r)[0].points,score);
});
