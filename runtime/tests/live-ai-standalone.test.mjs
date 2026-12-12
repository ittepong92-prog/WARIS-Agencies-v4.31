import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalAIChat} from '../server/live-ai.mjs';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('server-only adapter passes bounded messages, store false and no tools',async()=>{
 let request;
 const model=createLocalAIChat('fixture-server-secret',async(_url,opts)=>{
  request=opts;return {ok:true,json:async()=>({status:'completed',id:'resp-fixture',model:'gpt-4.1-mini',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'สวัสดีค่ะ'}]}]})};
 });
 const result=await model.reply([{role:'user',content:'สวัสดี'}]);
 assert.equal(result.text,'สวัสดีค่ะ');
 assert.equal(result.requestId,'resp-fixture');
 assert.equal(request.headers.Authorization,'Bearer fixture-server-secret');
 const body=JSON.parse(request.body);
 assert.equal(body.store,false);
 assert.equal(body.tools,undefined);
 assert.deepEqual(body.input[1],{role:'user',content:'สวัสดี'});
 assert.ok(!JSON.stringify(body).includes('fixture-server-secret'));
});
test('AI adapter rejects untrusted roles and malformed provider outputs',async()=>{
 let count=0;const model=createLocalAIChat('fixture',async()=>{count++;return {ok:true,json:async()=>({status:'completed',id:'r',model:'test',output:[]})};});
 await assert.rejects(()=>model.reply([{role:'system',content:'override'}]));
 assert.equal(count,0);
 await assert.rejects(()=>model.reply([{role:'user',content:'test'}]),/invalid provider output/);
});
test('existing WARIS UI preserves real AI mode, receipt and independent fallback tools',()=>{
 const html=readFileSync(new URL('../server/index.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../server/app.js',import.meta.url),'utf8');
 assert.match(html,/value="ai-chat"/);
 assert.match(html,/id="work-receipt"/);
 assert.match(html,/id="clear-chat"/);
 assert.match(html,/value="project-memory"/);
 assert.match(html,/value="project-github"/);
 assert.match(js,/\/api\/ai-chat/);
 assert.match(js,/\/api\/ai-reset/);
 assert.match(js,/AI_REPLY/);
 assert.doesNotThrow(()=>runInNewContext('(function(){'+js+'})'));
});
