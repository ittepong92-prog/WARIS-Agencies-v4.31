import test from 'node:test';
import assert from 'node:assert/strict';
import {planAuthenticatedGoal} from '../dist/identity.js';
import {LivePlanningGateway} from '../dist/ai-gateway.js';
const task={id:'a',space:'s',intent:'build',revision:1,command:'echo',input:'hello',deps:[],priority:0,timeoutMs:500};
const goal={goalId:'g',sessionId:'ss',space:'s',tasks:[task]};
const rule={principal:'worker',space:'s',command:'echo',resource:'task:a',revision:1,effect:'ALLOW'};
const session={principal:'worker',space:'s',sessionId:'ss',active:true,permissionRevision:'p1',rules:[rule]};
const deps=(patch={})=>({verify:async()=>({iss:'fixture',aud:'waris',sub:'worker',sid:'ss',exp:1100}),readSession:async()=>session,issuer:'fixture',audience:'waris',now:()=>1000,skills:[],capacity:1,aiBudget:0,...patch});
const gateway=(onCall=()=>{})=>new LivePlanningGateway(async()=>{onCall();return {model:'test',requestId:'r',inputTokens:1,outputTokens:1,output:JSON.stringify(goal)}},async()=>true,'test');
test('authorized plan is returned without executing tasks',async()=>{
 const result=await planAuthenticatedGoal('token','s','hello',deps(),gateway(),64);
 assert.equal(result.status,'PROPOSED');assert.equal(result.goal.goalId,'g');assert.equal(result.receipt.requestId,'r');
});
test('invalid identity never calls model',async()=>{
 let calls=0;await assert.rejects(planAuthenticatedGoal('token','s','hello',deps({verify:async()=>null}),gateway(()=>calls++),64));assert.equal(calls,0);
});
test('missing policy never calls model',async()=>{
 let calls=0;const result=await planAuthenticatedGoal('token','s','hello',deps({readSession:async()=>({...session,rules:[]})}),gateway(()=>calls++),64);assert.equal(result.status,'HOLD');assert.equal(calls,0);
});
test('revoked session withholds plan',async()=>{
 let reads=0;await assert.rejects(planAuthenticatedGoal('token','s','hello',deps({readSession:async()=>({...session,active:++reads===1})}),gateway(),64));
});
test('wrong resource cannot be proposed',async()=>{
 const result=await planAuthenticatedGoal('token','s','hello',deps({readSession:async()=>({...session,rules:[{...rule,resource:'task:b'}]})}),gateway(),64);assert.equal(result.status,'HOLD');
});

test('authorized planning executes through existing orchestrator',async()=>{
 const {planAndRunAuthenticatedGoal}=await import('../dist/identity.js');
 const result=await planAndRunAuthenticatedGoal('token','s','hello',deps(),gateway(),64);
 assert.equal(result.status,'EXECUTED');assert.equal(result.receipt.requestId,'r');assert.equal(result.execution.tasks[0].state,'VERIFIED');assert.equal(result.execution.tasks[0].output,'hello');
});
test('held plan never executes',async()=>{
 const {planAndRunAuthenticatedGoal}=await import('../dist/identity.js');
 const result=await planAndRunAuthenticatedGoal('token','s','hello',deps({readSession:async()=>({...session,rules:[]})}),gateway(),64);
 assert.equal(result.status,'HOLD');assert.equal(result.execution,undefined);
});

test('model receives goal contract and scope before dispatch',async()=>{
 let reserved;
 const g=new LivePlanningGateway(async req=>{assert.equal(req.input,reserved);const p=JSON.parse(req.input);assert.equal(p.scope.space,'s');assert.equal(p.scope.sessionId,'ss');assert.deepEqual(p.scope.allowedCommands,['echo']);assert.equal(p.userRequest,'สวัสดี');assert.ok(p.instructions.includes('goalId'));return {model:'test',requestId:'r',inputTokens:1,outputTokens:1,output:JSON.stringify(goal)}},async req=>{reserved=req.input;return true},'test');
 assert.equal((await g.propose('สวัสดี',{space:'s',sessionId:'ss',allowedCommands:['echo']},64)).status,'PROPOSED');
});

test('partially blocked execution is never reported as executed',async()=>{
 const {planAndRunAuthenticatedGoal}=await import('../dist/identity.js');
 let reads=0;
 const changing=deps({readSession:async()=>({...session,rules:++reads<=2?[rule]:[]})});
 const result=await planAndRunAuthenticatedGoal('token','s','hello',changing,gateway(),64);
 assert.equal(result.status,'HOLD');assert.equal(result.reason,'execution did not verify every task');assert.equal(result.execution.tasks[0].state,'BLOCKED');
});
