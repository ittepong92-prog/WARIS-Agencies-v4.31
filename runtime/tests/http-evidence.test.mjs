import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createLocalServer} from '../server/local.mjs';
import {assessEvidence} from '../dist/answer-evidence.js';
const text='Checkpoint preserves verified state.';
const hit={id:'d1',revision:1,sha256:createHash('sha256').update(text).digest('hex'),sourceUri:'https://example.com/d1',text,score:1};
test('search matches alone never authorize factual answer',async()=>assert.equal((await assessEvidence({status:'FOUND',hits:[hit]},null)).status,'CANDIDATES_ONLY'));
test('literal quotation is verified against source bytes',async()=>assert.equal((await assessEvidence({status:'FOUND',hits:[hit]},{id:'d1',revision:1,sha256:hit.sha256,quote:'verified state'})).status,'QUOTE_MATCH'));
test('unmatched quotation abstains',async()=>assert.equal((await assessEvidence({status:'FOUND',hits:[hit]},{id:'d1',revision:1,sha256:hit.sha256,quote:'price of AI'})).status,'ABSTAIN'));
test('tampered hash abstains',async()=>assert.equal((await assessEvidence({status:'FOUND',hits:[{...hit,text:'altered'}]},null)).status,'ABSTAIN'));
test('no hits abstains',async()=>assert.equal((await assessEvidence({status:'ABSTAIN',hits:[]},null)).status,'ABSTAIN'));
test('wrong revision abstains',async()=>assert.equal((await assessEvidence({status:'FOUND',hits:[hit]},{id:'d1',revision:2,sha256:hit.sha256,quote:'verified state'})).status,'ABSTAIN'));
async function withServer(fn){const s=await createLocalServer({port:0});try{await fn(s);}finally{await s.close();}}
const call=(s,body,headers={})=>fetch(s.url+'/api/chat',{method:'POST',headers:{authorization:'Bearer '+s.token,'content-type':'application/json',origin:s.url,...headers},body:JSON.stringify(body)});
test('local HTTP UI served with strict CSP',()=>withServer(async s=>{const r=await fetch(s.url);assert.equal(r.status,200);assert.match(r.headers.get('content-security-policy'),/default-src 'none'/);assert.match(await r.text(),/WARIS/);}));
test('missing or invalid bearer denied',()=>withServer(async s=>{assert.equal((await call(s,{mode:'echo',message:'hi'},{authorization:'Bearer wrong'})).status,401);}));
test('cross origin request denied',()=>withServer(async s=>{assert.equal((await call(s,{mode:'echo',message:'hi'},{origin:'https://evil.example'})).status,403);}));
test('echo through authenticated orchestrator',()=>withServer(async s=>{const r=await call(s,{mode:'echo',message:'สวัสดี'});assert.equal(r.status,200);const b=await r.json();assert.equal(b.status,'EXECUTED');assert.equal(b.text,'สวัสดี');assert.equal(b.mode,'OFFLINE');}));
test('search returns evidence only not generated answer',()=>withServer(async s=>{const r=await call(s,{mode:'search',message:'checkpoint'});assert.equal(r.status,200);const b=await r.json();assert.equal(b.status,'CANDIDATES_ONLY');assert.ok(b.hits.length);assert.equal(b.answer,undefined);}));
test('unknown query abstains',()=>withServer(async s=>{const r=await call(s,{mode:'search',message:'marsplanetunknown'});assert.equal((await r.json()).status,'ABSTAIN');}));
test('caller cannot select principal or commands',()=>withServer(async s=>{assert.equal((await call(s,{mode:'echo',message:'hi',principal:'admin'})).status,400);assert.equal((await call(s,{mode:'shell',message:'hi'})).status,400);}));
test('oversize payload rejected',()=>withServer(async s=>{assert.equal((await call(s,{mode:'echo',message:'x'.repeat(20000)})).status,413);}));
test('non JSON rejected',()=>withServer(async s=>{assert.equal((await call(s,{mode:'echo',message:'hi'},{'content-type':'text/plain'})).status,415);}));

test('exact quotation returns source bytes and revision via protected route',()=>withServer(async s=>{const r=await call(s,{mode:'quote',message:'preserves verified state'});assert.equal(r.status,200);const b=await r.json();assert.equal(b.status,'QUOTE_MATCH');assert.equal(b.quote,'preserves verified state');assert.equal(b.hits.length,1);assert.equal(b.hits[0].revision,1);assert.equal(b.hits[0].sha256,createHash('sha256').update(b.hits[0].text).digest('hex'));assert.equal(b.answer,undefined);}));
test('lexical overlap does not prove a requested quotation',()=>withServer(async s=>{const r=await call(s,{mode:'quote',message:'Checkpoint preserves tax records'});assert.equal(r.status,200);assert.deepEqual(await r.json(),{mode:'OFFLINE',status:'ABSTAIN',hits:[],reason:'insufficient evidence'});}));
test('quote cannot inject a caller supplied source or authority',()=>withServer(async s=>{assert.equal((await call(s,{mode:'quote',message:'verified state',sourceUri:'https://evil.example'})).status,400);assert.equal((await call(s,{mode:'quote',message:'verified state'},{authorization:'Bearer wrong'})).status,401);assert.equal((await call(s,{mode:'quote',message:'verified state'},{origin:'https://evil.example'})).status,403);}));
test('local interface exposes quotation mode and renders a distinct quote status',()=>withServer(async s=>{const html=await(await fetch(s.url)).text();const js=await(await fetch(s.url+'/app.js')).text();assert.match(html,/value="quote"/);assert.match(js,/QUOTE_MATCH/);assert.match(js,/ไม่ใช่การยืนยันข้อเท็จจริง/);}));
test('Thai quote retrieves original Thai text and no translated claim',()=>withServer(async s=>{const r=await call(s,{mode:'quote',message:'ตรวจสถานะก่อนลองใหม่'});assert.equal(r.status,200);const b=await r.json();assert.equal(b.status,'QUOTE_MATCH');assert.equal(b.quote,'ตรวจสถานะก่อนลองใหม่');assert.equal(b.hits[0].id,'recovery-th-demo');assert.equal(b.answer,undefined);}));

test('project planning fails closed when unconfigured',()=>withServer(async s=>{
 const r=await fetch(s.url+'/api/project-plan',{method:'POST',headers:{authorization:'Bearer project','content-type':'application/json',origin:s.url},body:JSON.stringify({mode:'project-plan',message:'hello'})});assert.equal(r.status,503);
}));
test('project planning rejects fixture token before provider invocation',async()=>{
 let calls=0;const s=await createLocalServer({planningAccess:{space:'s',dependencies:{verify:async()=>{calls++;return null}},gateway:{},maxOutputTokens:64}});
 try{const r=await fetch(s.url+'/api/project-plan',{method:'POST',headers:{authorization:'Bearer '+s.token,'content-type':'application/json',origin:s.url},body:JSON.stringify({mode:'project-plan',message:'hello'})});assert.equal(r.status,401);assert.equal(calls,0);}finally{await s.close();}
});

test('project execution fails closed unless trusted host explicitly enables it',()=>withServer(async s=>{
 const r=await fetch(s.url+'/api/project-run',{method:'POST',headers:{authorization:'Bearer project','content-type':'application/json',origin:s.url},body:JSON.stringify({mode:'project-run',message:'echo hello'})});assert.equal(r.status,503);
}));
test('project execution rejects local fixture token before provider invocation',async()=>{
 let calls=0;const s=await createLocalServer({planningAccess:{executionEnabled:true,space:'s',dependencies:{verify:async()=>{calls++;return null}},gateway:{},maxOutputTokens:64}});
 try{const r=await fetch(s.url+'/api/project-run',{method:'POST',headers:{authorization:'Bearer '+s.token,'content-type':'application/json',origin:s.url},body:JSON.stringify({mode:'project-run',message:'hello'})});assert.equal(r.status,401);assert.equal(calls,0);}finally{await s.close();}
});

test('trusted project-run path executes only an authorized pure echo plan end to end',async()=>{
 const now=Math.floor(Date.now()/1000),credential='project-test-credential';
 const goal={goalId:'goal1',sessionId:'session1',space:'project1',tasks:[{id:'task1',space:'project1',intent:'echo',revision:1,command:'echo',input:'hello from planned task',deps:[],priority:0,timeoutMs:1000}]};
 const dependencies={verify:async value=>value===credential?{iss:'issuer',aud:'audience',sub:'user1',sid:'session1',exp:now+600}:null,readSession:async(p,s,space)=>({principal:p,sessionId:s,space,active:true,permissionRevision:'rev1',rules:[{principal:p,space,command:'echo',resource:'task:task1',revision:1,effect:'ALLOW'}]}),issuer:'issuer',audience:'audience',now:()=>now,skills:[],capacity:1,aiBudget:0};
 const gateway={propose:async()=>({status:'PROPOSED',goal,receipt:{requestId:'test-request',model:'test-model',inputTokens:10,outputTokens:10}})};
 const s=await createLocalServer({planningAccess:{executionEnabled:true,space:'project1',dependencies,gateway,maxOutputTokens:64}});
 try{
  const r=await fetch(s.url+'/api/project-run',{method:'POST',headers:{authorization:'Bearer '+credential,'content-type':'application/json',origin:s.url},body:JSON.stringify({mode:'project-run',message:'say hello'})});
  assert.equal(r.status,200);const body=await r.json();assert.equal(body.mode,'PROJECT_RUN');assert.equal(body.status,'EXECUTED');assert.equal(body.mayExecute,true);assert.equal(body.execution.tasks[0].state,'VERIFIED');assert.equal(body.execution.tasks[0].output,'hello from planned task');
 }finally{await s.close();}
});
