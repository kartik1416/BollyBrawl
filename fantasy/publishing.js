import {validateQuestions} from './schema.js';

// Public decks are for non-explicit relationship and compatibility questions.
// This conservative check is an additional safeguard, not a semantic moderation service.
const restricted = /\b(?:incest|rape|molest\w*|bestial\w*|zoophil\w*|necrophil\w*|minor\w*|underage|child\w*|non[- ]?consensual)\b/i;
export function validatePublicQuestions(rows){
 const checked=validateQuestions(rows);
 if(checked.errors.length)return checked;
 for(const q of checked.questions){
  const text=(q.question+' '+q.category).normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g,'');
  if(restricted.test(text))checked.errors.push(`Question ${q.id}: public decks accept non-explicit relationship and compatibility content only.`);
 }
 if(checked.errors.length)checked.questions=[];
 checked.errors=checked.errors.slice(0,100);return checked;
}
