import test from 'node:test';
import assert from 'node:assert/strict';
import {kineticStrike,strikeFootTarget} from './strike-kinematics.js';
import {contactVelocity,fighterMass,separateBodies} from './combat-dynamics.js';
import {createMatch,advance,attack,MOVES,attackTiming} from './combat.js';
test('hip drive precedes extension, contact fully extends, and recovery returns to guard',()=>{
 const attack={name:'kick',frame:5,style:'straight'},timing=attackTiming(attack),early=kineticStrike(attack,timing);assert.ok(early.hip>early.extension);
 attack.frame=timing.startup;assert.equal(kineticStrike(attack,timing).extension,1);
 attack.frame=timing.startup+timing.active+timing.recovery;const end=kineticStrike(attack,timing);assert.equal(end.extension,0);assert.equal(end.hip,0);assert.equal(end.chamber,0);
 for(let frame=0;frame<50;frame++)for(const side of ['L','R']){attack.frame=frame;assert.ok(strikeFootTarget(attack,kineticStrike(attack,timing),side).every(Number.isFinite));}
});
test('body separation conserves the mass-weighted centre and impulses respect target mass',()=>{
 const a={x:0,y:0,kind:'blast'},b={x:.3,y:0,kind:'burst'},centre=a.x*fighterMass(a.kind)+b.x*fighterMass(b.kind);separateBodies(a,b);assert.ok(Math.abs(b.x-a.x-.62)<1e-10);assert.ok(Math.abs(a.x*fighterMass(a.kind)+b.x*fighterMass(b.kind)-centre)<1e-10);assert.ok(contactVelocity('kick','burst')<contactVelocity('kick','blast'));
});
test('contact pause freezes the strike and keeps a follow-up entered during impact',()=>{
 const m=createMatch('local');m.phase='fight';m.fighters[0].x=-.45;m.fighters[1].x=.45;attack(m.fighters[0],'punch');for(let i=0;i<6;i++)advance(m,[{},{}]);assert.ok(m.hitStop>0);
 const frame=m.fighters[0].attack.frame,time=m.time;advance(m,[{kick:true},{}]);assert.equal(m.fighters[0].attack.frame,frame);assert.equal(m.time,time);
 for(let i=0;i<60;i++)advance(m,[{},{}]);assert.equal(m.fighters[0].hits,2);assert.equal(m.fighters[1].hp,100-MOVES.punch.damage-MOVES.kick.damage);
});
