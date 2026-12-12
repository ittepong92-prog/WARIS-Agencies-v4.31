import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../server/app.js',import.meta.url),'utf8');

async function submitProjectRun(response) {
  const elements=new Map();
  function element(id='') {
    return {id,textContent:'',value:'',hidden:false,disabled:false,children:[],handlers:{},
      addEventListener(event,fn){this.handlers[event]=fn;},
      append(...items){this.children.push(...items);},
      replaceChildren(...items){this.children=items;},
      focus(){}};
  }
  const get=id=>{if(!elements.has(id))elements.set(id,element(id));return elements.get(id);};
  const document={
    getElementById:get,
    createElement:tag=>element(tag),
    querySelectorAll:selector=>selector==='[data-example]'?[]:[get('send'),get('message'),get('mode'),get('token')]
  };
  get('mode').value='project-run';
  get('message').value='run a verified task';
  get('token').value='test-project-token';
  let request=null;
  const fetch=async(url,options)=>{request={url,options};return {ok:true,status:200,json:async()=>response};};
  runInNewContext(source,{document,fetch});
  await get('chat').handlers.submit({preventDefault(){}});
  return {
    request,
    receipt:{hidden:get('work-receipt').hidden,text:get('work-receipt-text').textContent},
    messages:get('messages').children.map(article=>({
      label:article.children[0].textContent,
      body:article.children[1].textContent
    }))
  };
}

test('project-run success shows verified task output as readable text, not raw JSON',async()=>{
  const {request,messages}=await submitProjectRun({
    mode:'PROJECT_RUN',status:'EXECUTED',mayExecute:true,
    receipt:{model:'test-model',requestId:'req1',inputTokens:2,outputTokens:3},
    execution:{tasks:[{id:'task1',state:'VERIFIED',output:'hello verified'}]}
  });
  assert.equal(request.url,'/api/project-run');
  const result=messages.find(m=>m.label.includes('Orchestrator'));
  assert.ok(result);
  assert.match(result.body,/task1/);
  assert.match(result.body,/VERIFIED/);
  assert.match(result.body,/hello verified/);
  assert.doesNotMatch(result.body,/^\s*\{/);
});

test('project-run HOLD shows blocked task and never a success heading',async()=>{
  const {messages}=await submitProjectRun({
    mode:'PROJECT_RUN',status:'HOLD',mayExecute:false,reason:'execution did not verify every task',
    execution:{tasks:[{id:'task1',state:'BLOCKED',reason:'permission'}]}
  });
  assert.ok(!messages.some(m=>m.label.includes('ดำเนินการแล้ว')));
  const result=messages.find(m=>m.label.includes('HOLD')||m.label.includes('ไม่สำเร็จ'));
  assert.ok(result);
  assert.match(result.body,/task1/);
  assert.match(result.body,/BLOCKED/);
  assert.match(result.body,/permission/);
});

test('project-run cannot claim success with a blocked task despite inconsistent top-level response',async()=>{
  const {messages}=await submitProjectRun({
    mode:'PROJECT_RUN',status:'EXECUTED',mayExecute:true,
    receipt:{model:'test-model',requestId:'req2',inputTokens:1,outputTokens:1},
    execution:{tasks:[{id:'task1',state:'BLOCKED',reason:'permission'}]}
  });
  assert.ok(!messages.some(m=>m.label.includes('ดำเนินการแล้ว')));
});


test('last task receipt panel exposes verified result and request ID without credential',async()=>{
  const {receipt}=await submitProjectRun({
    mode:'PROJECT_RUN',status:'EXECUTED',mayExecute:true,
    receipt:{model:'test',requestId:'req-accepted',inputTokens:1,outputTokens:1},
    execution:{tasks:[{id:'task1',state:'VERIFIED',output:'user-visible result'}]}
  });
  assert.equal(receipt.hidden,false);
  assert.match(receipt.text,/VERIFIED/);
  assert.match(receipt.text,/user-visible result/);
  assert.match(receipt.text,/req-accepted/);
  assert.doesNotMatch(receipt.text,/test-project-token/);
});

test('last task receipt panel visibly labels blocked work as HOLD',async()=>{
  const {receipt}=await submitProjectRun({
    mode:'PROJECT_RUN',status:'HOLD',mayExecute:false,reason:'execution did not verify every task',
    execution:{tasks:[{id:'task1',state:'BLOCKED',reason:'permission'}]}
  });
  assert.equal(receipt.hidden,false);
  assert.match(receipt.text,/HOLD/);
  assert.match(receipt.text,/BLOCKED/);
  assert.doesNotMatch(receipt.text,/VERIFIED · งานผ่านการยืนยัน/);
});
