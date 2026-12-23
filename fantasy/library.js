import {HEADERS,validateQuestions,DEMO_QUESTIONS} from './schema.js';
const KEY='between-us.library.v1';
export function getLibrary(){try{return validateQuestions(JSON.parse(localStorage.getItem(KEY)||'[]')).questions;}catch{return [];}}
export function saveLibrary(questions){localStorage.setItem(KEY,JSON.stringify(questions));}
export function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}
export async function excel(){
 if(globalThis.ExcelJS)return globalThis.ExcelJS;
 await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/fantasy/vendor/exceljs.min.js';script.onload=resolve;script.onerror=()=>reject(Error('Could not load Excel tools. Check your connection and retry.'));document.head.append(script);});return globalThis.ExcelJS;
}
function csvRows(text){
 const rows=[];let row=[],value='',quoted=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else if(!quoted&&value)throw Error('Unexpected quote in CSV.');else quoted=!quoted;}
  else if(c===','&&!quoted){row.push(value);value='';}
  else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);if(row.some(v=>v.trim()))rows.push(row);row=[];value='';}
  else value+=c;
 }
 if(quoted)throw Error('CSV contains an unclosed quoted field.');row.push(value);if(row.some(v=>v.trim()))rows.push(row);return rows;
}
export async function importQuestions(file){
 if(!file)throw Error('Choose a file.');if(file.size>4*1024*1024)throw Error('Maximum import file size is 4 MB.');
 let matrix;
 if(file.name.toLowerCase().endsWith('.csv'))matrix=csvRows((await file.text()).replace(/^\uFEFF/,''));
 else if(file.name.toLowerCase().endsWith('.xlsx')){
  const {Workbook}=await excel(),workbook=new Workbook();await workbook.xlsx.load(await file.arrayBuffer());const sheet=workbook.getWorksheet('Questions');
  if(!sheet)throw Error('The workbook needs a sheet named Questions. Download the template first.');
  if(sheet.rowCount>5001||sheet.columnCount>20)throw Error('The Questions sheet is larger than the supported template.');
  matrix=[];sheet.eachRow({includeEmpty:false},row=>{const values=[];for(let i=1;i<=HEADERS.length;i++){const cell=row.getCell(i);if(cell.type===6||cell.value?.formula||cell.value?.sharedFormula)throw Error(`Row ${row.number}: formulas are not accepted. Paste plain values.`);values.push(cell.value?.richText?cell.value.richText.map(x=>x.text).join(''):cell.value??'');}matrix.push(values);});
 }else throw Error('Use an .xlsx workbook or a UTF-8 .csv file.');
 if(!matrix.length)throw Error('This file is empty.');
 const headers=matrix.shift().map(x=>String(x).trim().toLowerCase());if(HEADERS.some((h,i)=>headers[i]!==h))throw Error('Keep the six template headers in this order: '+HEADERS.join(', ')+'.');
 const result=validateQuestions(matrix.map(row=>Object.fromEntries(HEADERS.map((h,i)=>[h,row[i]??'']))));
 if(result.errors.length)return result;if(!result.questions.length)throw Error('No question rows found. Fill the Questions sheet below the header.');return result;
}
export async function exportQuestions(questions){
 const {Workbook}=await excel(),book=new Workbook(),sheet=book.addWorksheet('Questions',{views:[{state:'frozen',ySplit:1}]});
 sheet.columns=HEADERS.map((key,i)=>({header:key,key,width:[20,12,85,24,14,16][i]}));
 for(const q of questions)sheet.addRow(Object.fromEntries(HEADERS.map(h=>[h,q[h]])));
 sheet.getRow(1).font={bold:true,color:{argb:'FF263B43'}};sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE8EFF0'}};sheet.getRow(1).height=28;
 sheet.autoFilter={from:'A1',to:'F'+Math.max(1,questions.length+1)};sheet.getColumn('question').alignment={wrapText:true,vertical:'top'};
 for(let r=2;r<=sheet.rowCount;r++){sheet.getRow(r).height=42;sheet.getCell(r,2).dataValidation={type:'list',allowBlank:false,formulae:['"1,2"']};sheet.getCell(r,5).dataValidation={type:'list',allowBlank:true,formulae:['"TRUE,FALSE"']};}
 download(new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'between-us-questions.xlsx');
}
export function exportCsv(questions){const cell=v=>{let text=String(v??'');if(/^[=+@\-\t\r]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};download(new Blob(['\uFEFF'+[HEADERS,...questions.map(q=>HEADERS.map(h=>q[h]))].map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'between-us-questions.csv');}
export {DEMO_QUESTIONS};
