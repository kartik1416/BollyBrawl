import test from 'node:test';
import assert from 'node:assert/strict';
import {DEMO_QUESTIONS} from './schema.js';
import {validatePublicQuestions} from './publishing.js';
import {STARTER_QUESTIONS} from './starter-deck.js';
test('public library accepts neutral cards and validates the existing Excel schema',()=>{
 assert.equal(validatePublicQuestions(DEMO_QUESTIONS).questions.length,6);
 assert.match(validatePublicQuestions([...DEMO_QUESTIONS,DEMO_QUESTIONS[0]]).errors[0],/duplicate/);
});
test('public screening runs on disabled rows and categories as well as question text',()=>{
 for(const q of [{...DEMO_QUESTIONS[0],question:'Explicit sexual content'},{...DEMO_QUESTIONS[0],category:'sexual',enabled:false}])assert.ok(validatePublicQuestions([q]).errors.length);
 assert.ok(validatePublicQuestions([{...DEMO_QUESTIONS[0],question:'se\u200bxual content'}]).errors.length);
 assert.equal(validatePublicQuestions([{...DEMO_QUESTIONS[0],question:'Would you explore Sussex together?'}]).errors.length,0);
});

test('the neutral public starter deck has two complete sets in each format',()=>{
 const checked=validatePublicQuestions(STARTER_QUESTIONS);assert.equal(checked.errors.length,0);assert.equal(checked.questions.length,60);
 assert.equal(checked.questions.filter(q=>q.game===1).length,30);assert.equal(checked.questions.filter(q=>q.game===2).length,30);
});
