import test from 'node:test';
import assert from 'node:assert/strict';
import {validateQuestions,DEMO_QUESTIONS} from './schema.js';
import {createSession,joinSession,applyAction,publicState,isRevealed} from './state.js';
function room(size=2,game=1){const r=createSession({size,game,name:'Alex',adult:true,consent:true,questions:DEMO_QUESTIONS},'ABC234');for(let i=1;i<size;i++)joinSession(r,{name:['Blair','Casey','Drew'][i-1],adult:true,consent:true});for(let i=0;i<size;i++)r.players[i].partnerId=r.players[i%2?i-1:i+1].id;return r;}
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
 const p=r.players[2],s=publicState(r,p);assert.equal(s.question.text,'Casey or Drew: who surprises Drew?');assert.deepEqual(s.choices.map(c=>c.label),['Casey','Drew','Neither']);
 assert.throws(()=>applyAction(r,p,'answer',{answer:r.players[0].id,questionId:r.questions[0].id}),/displayed/);
 assert.throws(()=>applyAction(r,p,'answer',{answer:p.id,questionId:'old'}),/changed/);
});
test('pause blocks answer and next actions; completion only follows the final reveal',()=>{
 const r=room();r.questions=r.questions.slice(0,1);applyAction(r,r.players[0],'start',{});applyAction(r,r.players[0],'pause',{paused:true});assert.throws(()=>applyAction(r,r.players[0],'answer',{answer:'YES',questionId:r.questions[0].id}),/Wait/);applyAction(r,r.players[0],'pause',{paused:false});for(const p of r.players)applyAction(r,p,'answer',{answer:'MAYBE',questionId:r.questions[0].id});assert.equal(r.phase,'reveal');for(const p of r.players)applyAction(r,p,'next',{});assert.equal(r.phase,'complete');assert.equal(r.history.length,1);
});
