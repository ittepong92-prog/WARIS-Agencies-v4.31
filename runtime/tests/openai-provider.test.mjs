import test from 'node:test';
import assert from 'node:assert/strict';
import {createOpenAIProvider} from '../dist/openai-provider.js';
const request={model:'gpt-4.1-mini-2025-04-14',input:'plan',maxOutputTokens:64};
const response={id:'resp_test',model:request.model,status:'completed',usage:{input_tokens:10,output_tokens:5},output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'{}'}]}]};
test('adapter sends bounded request and returns provider receipt',async()=>{
 const signal=new AbortController().signal;
 const client=createOpenAIProvider('test-key',async(url,options)=>{
  assert.equal(url,'https://api.openai.com/v1/responses');
  assert.equal(options.signal,signal);
  assert.equal(options.redirect,'error');
  assert.deepEqual(JSON.parse(options.body),{model:request.model,input:'plan',max_output_tokens:64,store:false});
  return new Response(JSON.stringify(response));
 });
 assert.deepEqual(await client(request,signal),{requestId:'resp_test',model:request.model,inputTokens:10,outputTokens:5,output:'{}'});
});
test('adapter rejects HTTP failure without retry',async()=>{
 let calls=0;
 const client=createOpenAIProvider('test-key',async()=>{calls++;return new Response('',{status:429});});
 await assert.rejects(client(request,new AbortController().signal));
 assert.equal(calls,1);
});
for(const patch of [{status:'incomplete'},{model:'other'},{usage:null},{output:[{type:'message',role:'assistant',content:[{type:'refusal',refusal:'no'}]}]}]){
 test('adapter rejects invalid receipt '+JSON.stringify(patch),async()=>{
  const client=createOpenAIProvider('test-key',async()=>new Response(JSON.stringify({...response,...patch})));
  await assert.rejects(client(request,new AbortController().signal));
 });
}
