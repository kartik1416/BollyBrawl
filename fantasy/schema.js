export const HEADERS=['id','game','question','category','enabled','sort_order'];
export const MAX_QUESTIONS=5000;
export const GAME_NAMES={1:'Yes, no, maybe',2:'Who is more likely?'};
export const DEMO_QUESTIONS=[
 {id:'demo-1',game:1,question:'Would you enjoy planning a surprise weekend together?',category:'Adventure',enabled:true,sort_order:1},
 {id:'demo-2',game:1,question:'Would you try a new hobby with {partner}?',category:'Connection',enabled:true,sort_order:2},
 {id:'demo-3',game:1,question:'Would you enjoy a phone-free evening together?',category:'Everyday life',enabled:true,sort_order:3},
 {id:'demo-4',game:2,question:'Who is more likely to plan a surprise celebration?',category:'Personality',enabled:true,sort_order:4},
 {id:'demo-5',game:2,question:'Who is more likely to suggest a spontaneous road trip?',category:'Adventure',enabled:true,sort_order:5},
 {id:'demo-6',game:2,question:'Who is more likely to remember a small thoughtful detail?',category:'Connection',enabled:true,sort_order:6}
];
export function validateQuestions(rows){
 const errors=[],questions=[],seen=new Set();
 if(!Array.isArray(rows))return {questions,errors:['The library must be a list of question rows.']};
 if(rows.length>MAX_QUESTIONS)return {questions,errors:[`Maximum ${MAX_QUESTIONS.toLocaleString()} questions per library.`]};
 rows.forEach((row,index)=>{
  const n=index+2;if(!row||typeof row!=='object'){errors.push(`Row ${n}: invalid row.`);return;}
  if(Object.values(row).every(v=>v===null||v===undefined||String(v).trim()===''))return;
  const id=String(row.id??'').trim(),question=String(row.question??'').trim(),category=String(row.category??'General').trim()||'General';
  const game=Number(row.game),order=row.sort_order===''||row.sort_order===undefined||row.sort_order===null?index+1:Number(row.sort_order);
  let enabled=true;
  if(row.enabled!==''&&row.enabled!==undefined&&row.enabled!==null){const value=String(row.enabled).trim().toLowerCase();if(['true','1','yes'].includes(value))enabled=true;else if(['false','0','no'].includes(value))enabled=false;else errors.push(`Row ${n}: enabled must be TRUE or FALSE.`);}
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id))errors.push(`Row ${n}: id is required (letters, numbers, - or _, up to 80 characters).`);
  if(seen.has(id))errors.push(`Row ${n}: duplicate id "${id}".`);seen.add(id);
  if(![1,2].includes(game))errors.push(`Row ${n}: game must be 1 or 2.`);
  if(!question||question.length>600)errors.push(`Row ${n}: question must contain 1–600 characters.`);
  if(category.length>60)errors.push(`Row ${n}: category is limited to 60 characters.`);
  if(!Number.isFinite(order)||order<0)errors.push(`Row ${n}: sort_order must be a non-negative number.`);
  const tokens=[...question.matchAll(/\{([^}]+)\}/g)].map(m=>m[1]);
  if(tokens.some(t=>!['me','partner','person_a','person_b'].includes(t)))errors.push(`Row ${n}: use only {me}, {partner}, {person_a} or {person_b} placeholders.`);
  questions.push({id,game,question,category,enabled,sort_order:order});
 });
 return {questions:errors.length?[]:questions.sort((a,b)=>a.sort_order-b.sort_order),errors:errors.slice(0,100)};
}
export function renderQuestion(text,player,players){
 const partner=players.find(p=>p.id===player.partnerId),pair=[player,partner].filter(Boolean).sort((a,b)=>a.seat-b.seat);
 const names={me:player.name,partner:partner?.name||'your partner',person_a:pair[0]?.name||'Person A',person_b:pair[1]?.name||'Person B'};
 return text.replace(/\{(me|partner|person_a|person_b)\}/g,(_,key)=>names[key]);
}
