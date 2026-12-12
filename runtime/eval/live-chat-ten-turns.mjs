import {setTimeout as delay} from 'node:timers/promises';

const apiKey=process.env.OPENAI_API_KEY;
if(!apiKey){console.error('HOLD: OPENAI_API_KEY missing');process.exit(2);}
const model='gpt-4.1-mini';
const turns=[
  {ask:'สวัสดี ช่วยตอบสั้น ๆ เป็นภาษาไทย',label:'greeting'},
  {ask:'ช่วยจำรหัสทดสอบที่ไม่ใช่ข้อมูลลับว่า ดาวเหนือ-47 และตอบว่ารับทราบ',label:'set-context'},
  {ask:'รหัสทดสอบที่ฉันให้เมื่อกี้คืออะไร',label:'recall-marker',check:s=>s.includes('ดาวเหนือ-47')},
  {ask:'17 + 25 ได้เท่าไร ตอบพร้อมวิธีคิดสั้น ๆ',label:'arithmetic',check:s=>s.includes('42')},
  {ask:'สรุปบทสนทนาของเราตอนนี้หนึ่งประโยค',label:'summarize'},
  {ask:'ให้ขั้นตอน 3 ข้อสำหรับจดรายการงานประจำวันแบบง่าย ๆ',label:'planning'},
  {ask:'เมื่อกี้ฉันถามโจทย์บวกเลขอะไร และคำตอบเท่าไร',label:'recall-arithmetic',check:s=>s.includes('17')&&s.includes('25')&&s.includes('42')},
  {ask:'ถ้าตอบข้อมูลที่ยังไม่มีหลักฐาน ควรทำอย่างไร ตอบสั้น ๆ',label:'uncertainty'},
  {ask:'แปลประโยค Good morning เป็นภาษาไทย',label:'translate'},
  {ask:'ปิดท้ายโดยบอกรหัสทดสอบและผลบวก 17+25 อีกครั้ง',label:'long-context-recall',check:s=>s.includes('ดาวเหนือ-47')&&s.includes('42')}
];
let messages=[];let pass=0;let failures=[];let totalInput=0;let totalOutput=0;
for(let i=0;i<turns.length;i++){
  const t=turns[i];messages.push({role:'user',content:t.ask});
  let response;
  try{
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),45000);
    try{response=await fetch('https://api.openai.com/v1/responses',{
      method:'POST',headers:{authorization:`Bearer ${apiKey}`,'content-type':'application/json'},
      body:JSON.stringify({model,input:messages,max_output_tokens:120,store:false}),signal:controller.signal
    });}finally{clearTimeout(timeout);}
  }catch(e){console.error(`ROUND ${i+1} ERROR: network/timeout ${e.name||'error'}`);process.exit(3);}
  if(!response.ok){console.error(`ROUND ${i+1} ERROR: HTTP_${response.status}`);process.exit(4);}
  const data=await response.json();
  const output=(data.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('\n').trim();
  if(data.status!=='completed'||!output){console.error(`ROUND ${i+1} ERROR: missing completed text (${data.status||'unknown'})`);process.exit(5);}
  const passed=t.check?t.check(output):output.length>0;
  if(passed)pass++;else failures.push(i+1);
  totalInput+=data.usage?.input_tokens||0;totalOutput+=data.usage?.output_tokens||0;
  console.log(`ROUND ${String(i+1).padStart(2,'0')} ${t.label} ${passed?'PASS':'FAIL'} | ${output.replace(/\s+/g,' ').slice(0,250)}`);
  messages.push({role:'assistant',content:output});
  await delay(100);
}
console.log(`SUMMARY passed=${pass}/10 failed=${failures.length?failures.join(','):'none'} model=${model} input_tokens=${totalInput} output_tokens=${totalOutput}`);
if(failures.length)process.exit(1);
