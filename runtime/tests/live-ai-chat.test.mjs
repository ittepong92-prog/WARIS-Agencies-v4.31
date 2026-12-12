import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalServer} from '../server/local.mjs';

async function call(s,path,mode,message,token=s.token,origin=s.url){
 return fetch(s.url+path,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json',origin},body:JSON.stringify({mode,message})});
}
test('live conversational mode is disabled unless explicitly configured',async()=>{
 const s=await createLocalServer();try{
  const r=await call(s,'/api/ai-chat','ai-chat','hello');
  assert.equal(r.status,503);assert.match(JSON.stringify(await r.json()),/not configured/);
 }finally{await s.close();}
});
test('live mode enforces local token and origin before invoking model',async()=>{
 let calls=0;const s=await createLocalServer({aiAccess:{reply:async()=>{calls++;return {text:'ok',model:'test-model',requestId:'r1'};}}});
 try{
  assert.equal((await call(s,'/api/ai-chat','ai-chat','hello','wrong')).status,401);
  assert.equal((await call(s,'/api/ai-chat','ai-chat','hello',s.token,'https://invalid.example')).status,403);
  assert.equal(calls,0);
 }finally{await s.close();}
});
test('live mode returns AI replies with bounded conversational context and clears it',async()=>{
 const received=[];
 const s=await createLocalServer({aiAccess:{reply:async history=>{
  received.push(history.map(m=>({...m})));
  return {text:history.length===1?'สวัสดีค่ะ':'จำบริบทได้ค่ะ',model:'test-model',requestId:'r'+received.length};
 }}});
 try{
  const first=await call(s,'/api/ai-chat','ai-chat','สวัสดี');
  assert.equal(first.status,200);const a=await first.json();assert.equal(a.status,'AI_REPLY');assert.equal(a.reply,'สวัสดีค่ะ');
  const second=await call(s,'/api/ai-chat','ai-chat','เมื่อกี้ถามอะไร');
  assert.equal(second.status,200);assert.equal((await second.json()).reply,'จำบริบทได้ค่ะ');
  assert.deepEqual(received[1],[{role:'user',content:'สวัสดี'},{role:'assistant',content:'สวัสดีค่ะ'},{role:'user',content:'เมื่อกี้ถามอะไร'}]);
  const cleared=await call(s,'/api/ai-reset','ai-reset','clear');
  assert.equal(cleared.status,200);assert.equal((await cleared.json()).status,'CLEARED');
  await call(s,'/api/ai-chat','ai-chat','เริ่มใหม่');
  assert.deepEqual(received[2],[{role:'user',content:'เริ่มใหม่'}]);
 }finally{await s.close();}
});
test('live model failure does not corrupt conversation history or report success',async()=>{
 const received=[];let count=0;
 const s=await createLocalServer({aiAccess:{reply:async history=>{received.push(history.map(m=>({...m})));if(++count===1)throw Error('provider offline');return {text:'recovered',model:'test',requestId:'r2'};}}});
 try{
  const fail=await call(s,'/api/ai-chat','ai-chat','failed attempt');assert.equal(fail.status,502);
  const success=await call(s,'/api/ai-chat','ai-chat','retry');assert.equal(success.status,200);
  assert.deepEqual(received[1],[{role:'user',content:'retry'}]);
 }finally{await s.close();}
});
test('live model only accepts strictly bounded request body',async()=>{
 let calls=0;const s=await createLocalServer({aiAccess:{reply:async()=>{calls++;return {text:'hi',model:'test',requestId:'r'};}}});
 try{
  assert.equal((await call(s,'/api/ai-chat','ai-chat','')).status,400);
  assert.equal((await call(s,'/api/ai-chat','ai-chat','x'.repeat(1025))).status,400);
  assert.equal(calls,0);
 }finally{await s.close();}
});

test('provider timeout remains active while reading the response body',async()=>{
 const {createLocalAIChat}=await import('../server/live-ai.mjs');
 const adapter=createLocalAIChat('test-provider-key-1234567890',async(_url,options)=>({
  ok:true,
  json:()=>new Promise((resolve,reject)=>{
   if(options.signal.aborted){reject(options.signal.reason);return;}
   options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true});
  })
 }),{timeoutMs:20});
 const outcome=await Promise.race([
  adapter.reply([{role:'user',content:'hello'}]).then(()=> 'resolved',error=>'rejected:'+error.name),
  new Promise(resolve=>setTimeout(()=>resolve('deadline'),200))
 ]);
 assert.equal(outcome,'rejected:AbortError');
});
