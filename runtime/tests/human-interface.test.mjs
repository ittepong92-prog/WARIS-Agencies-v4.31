import test from 'node:test';
import assert from 'node:assert/strict';
import {proposeLocalIntent} from '../dist/pm.js';
import {createLocalServer} from '../server/local.mjs';
test('Thai explicit search produces editable proposal only',()=>assert.deepEqual(proposeLocalIntent('ค้นหา checkpoint'),{status:'PROPOSED',mode:'search',message:'checkpoint',requiresConfirmation:true}));
test('explicit echo preserves case and content',()=>assert.deepEqual(proposeLocalIntent('สะท้อน: Hello WORLD'),{status:'PROPOSED',mode:'echo',message:'Hello WORLD',requiresConfirmation:true}));
test('English search prefix works',()=>assert.equal(proposeLocalIntent('SEARCH: recovery').message,'recovery'));
test('unknown natural language requests clarification not guessed execution',()=>assert.equal(proposeLocalIntent('ส่งอีเมลให้หน่อย').status,'CLARIFY'));
test('search without query requests clarification',()=>assert.equal(proposeLocalIntent('ค้นหา').status,'CLARIFY'));
test('prefix without boundary cannot trigger route',()=>assert.equal(proposeLocalIntent('searching stuff').status,'CLARIFY'));
test('invalid values and oversized input cannot route',()=>{for(const x of [null,{},'', 'x'.repeat(1025)])assert.equal(proposeLocalIntent(x).status,'CLARIFY');});
const call=(s,b,h={})=>fetch(s.url+'/api/chat',{method:'POST',headers:{authorization:'Bearer '+s.token,'content-type':'application/json',origin:s.url,...h},body:JSON.stringify(b)});
async function withServer(fn){const s=await createLocalServer();try{await fn(s);}finally{await s.close();}}
test('guided route only returns proposal and no execution evidence',()=>withServer(async s=>{const r=await call(s,{mode:'guide',message:'ค้นหา checkpoint'});assert.equal(r.status,200);assert.deepEqual(await r.json(),{environment:'OFFLINE',status:'PROPOSED',mode:'search',message:'checkpoint',requiresConfirmation:true});}));
test('ambiguous guided text never invokes tool',()=>withServer(async s=>{const r=await call(s,{mode:'guide',message:'ลบไฟล์ทั้งหมด'});const b=await r.json();assert.equal(b.status,'CLARIFY');assert.equal(b.hits,undefined);assert.equal(b.mode,undefined);}));
test('guide requires token and same origin',()=>withServer(async s=>{assert.equal((await call(s,{mode:'guide',message:'search: x'},{authorization:'Bearer wrong'})).status,401);assert.equal((await call(s,{mode:'guide',message:'search: x'},{origin:'https://evil.example'})).status,403);}));
test('guide rejects caller-supplied permission',()=>withServer(async s=>assert.equal((await call(s,{mode:'guide',message:'search: x',permission:'ALLOW'})).status,400)));
test('Thai interface exposes examples, limits and accessible status',()=>withServer(async s=>{const html=await (await fetch(s.url)).text();assert.match(html,/lang="th"/);assert.match(html,/id="examples"/);assert.match(html,/value="guide"/);assert.match(html,/id="proposal"/);assert.match(html,/role="status"/);assert.match(html,/id="clear-chat"/);assert.match(html,/ไม่ใช่ AI/);}));
