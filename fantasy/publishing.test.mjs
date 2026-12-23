import test from 'node:test';
import assert from 'node:assert/strict';
import {DEMO_QUESTIONS} from './schema.js';
import {validatePublicQuestions} from './publishing.js';
test('public library accepts neutral cards and validates the existing Excel schema',()=>{
 assert.equal(validatePublicQuestions(DEMO_QUESTIONS).questions.length,6);
 assert.match(validatePublicQuestions([...DEMO_QUESTIONS,DEMO_QUESTIONS[0]]).errors[0],/duplicate/);
});
test('public screening runs on disabled rows and categories as well as question text',()=>{
 for(const q of [{...DEMO_QUESTIONS[0],question:'Explicit sexual content'},{...DEMO_QUESTIONS[0],category:'sexual',enabled:false}])assert.ok(validatePublicQuestions([q]).errors.length);
 assert.ok(validatePublicQuestions([{...DEMO_QUESTIONS[0],question:'se\u200bxual content'}]).errors.length);
 assert.equal(validatePublicQuestions([{...DEMO_QUESTIONS[0],question:'Would you explore Sussex together?'}]).errors.length,0);
});
