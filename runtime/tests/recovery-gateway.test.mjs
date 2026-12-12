import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rename,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {getCapability,listCapabilities} from '../dist/nexus.js';
import {OfflineGateway} from '../dist/ai-gateway.js';
import {runGoal} from '../dist/orchestrator.js';
import {GoalJournal} from '../dist/checkpoint.js';
import {parseGoal} from '../dist/goal-contract.js';
const task=(id='a',patch={})=>({id,space:'s',intent:'build',revision:1,command:'echo',input:'hello',deps:[],priority:0,timeoutMs:500,...patch});
const goal=(tasks=[task()])=>({goalId:'g',sessionId:'ss',space:'s',tasks});
const host=(patch={})=>({principal:'worker',space:'s',rules:['echo','skill.read','knowledge.search','ai.mock'].map(command=>({principal:'worker',space:'s',command,effect:'ALLOW'})),permissionRevision:'p1',skills:[],capacity:1,aiBudget:100,...patch});
function memoryPort(){let row=null;let writes=0;return {get row(){return row;},get writes(){return writes;},set row(v){row=v;},load:async()=>structuredClone(row),compareAndSet:async(_key,expected,next)=>{writes++;if((row?.version??0)!==expected)return false;row=structuredClone(next);return true;}};}
const chain=()=>goal([task(),task('b',{deps:['a']})]);
test('capability registry lists only implemented offline boundaries',()=>{assert.deepEqual(listCapabilities().map(x=>x.command),['echo','skill.read','knowledge.search','ai.mock']);assert.ok(listCapabilities().every(x=>x.mode==='OFFLINE'));});
test('unknown and inherited command names are not registered',()=>{assert.equal(getCapability('shell'),null);assert.equal(getCapability('__proto__'),null);});
test('capability metadata immutable',()=>{assert.ok(Object.isFrozen(getCapability('echo')));assert.ok(Object.isFrozen(listCapabilities()));});
test('mock meter measures input and output code units, not tokens',()=>{const g=new OfflineGateway(15);assert.deepEqual(g.run('hello',10,()=>({output:'MOCK:hello'})),{status:'EXECUTED',output:'MOCK:hello'});assert.equal(g.used,15);});
test('admission rejects before provider execution',()=>{const g=new OfflineGateway(14);let calls=0;assert.equal(g.run('hello',10,()=>{calls++;return {output:'MOCK:hello'};}).status,'BLOCKED');assert.equal(calls,0);assert.equal(g.used,0);});
test('reservation rejects reentrant over-budget call',()=>{const g=new OfflineGateway(10);const a=g.run('x',9,()=>{assert.equal(g.run('x',1,()=>({output:'y'})).status,'BLOCKED');return {output:'ok'};});assert.equal(a.status,'EXECUTED');assert.equal(g.used,3);});
test('malformed provider response refused, reservation charged conservatively',()=>{const g=new OfflineGateway(10);assert.equal(g.run('x',9,()=>({output:'ok',secret:'synthetic'})).status,'FAILED');assert.equal(g.used,10);});
test('provider output limit enforced',()=>{const g=new OfflineGateway(10);assert.equal(g.run('x',2,()=>({output:'long'})).status,'FAILED');assert.equal(g.used,3);});
test('provider error sanitized',()=>{const g=new OfflineGateway(10);const r=g.run('x',2,()=>{throw Error('private fixture');});assert.equal(r.status,'FAILED');assert.ok(!JSON.stringify(r).includes('private fixture'));});
test('invalid gateway budget rejected',()=>assert.throws(()=>new OfflineGateway(NaN)));
test('mock route keeps legacy budget behavior',async()=>{const r=await runGoal(goal([task('a',{command:'ai.mock'})]),host({aiBudget:15}));assert.equal(r.tasks[0].output,'MOCK:hello');assert.equal(r.metrics.aiUnits,15);assert.equal(r.metrics.externalCalls,0);});
test('checkpoint records no task content and completes two batches',async()=>{const p=memoryPort();const r=await runGoal(chain(),host({checkpoint:p}));assert.equal(r.status,'VERIFIED');assert.deepEqual(p.row.done,['a','b']);assert.deepEqual(p.row.pending,[]);assert.ok(!JSON.stringify(p.row).includes('hello'));assert.equal(p.writes,4);});
test('durable path rejects external and metered commands before storage',async()=>{const p=memoryPort();await assert.rejects(runGoal(goal([task('a',{command:'skill.read',input:'SK01@1'})]),host({checkpoint:p})),/checkpoint.*echo/);assert.equal(p.writes,0);});
test('restart resumes committed progress without replaying verified work',async()=>{const p=memoryPort();let n=0;const gate=async batch=>{if(++n===2)throw Error('interrupt before second batch');return new Set(batch.map(t=>t.id));};await assert.rejects(runGoal(chain(),host({checkpoint:p}),gate),/interrupt/);assert.deepEqual(p.row.done,['a']);const r=await runGoal(chain(),host({checkpoint:p}));assert.equal(r.status,'VERIFIED');assert.deepEqual(r.batches,[['b']]);assert.equal(r.tasks[0].output,'hello');assert.equal(r.recovered,1);});
test('completed run resumes without writes or execution',async()=>{const p=memoryPort();await runGoal(chain(),host({checkpoint:p}));const writes=p.writes;const r=await runGoal(chain(),host({checkpoint:p}));assert.deepEqual(r.batches,[]);assert.equal(r.recovered,2);assert.equal(p.writes,writes);});
test('resume refuses changed task payload',async()=>{const p=memoryPort();await runGoal(chain(),host({checkpoint:p}));await assert.rejects(runGoal(goal([task('a',{input:'changed'}),task('b',{deps:['a']})]),host({checkpoint:p})),/checkpoint.*binding/);});
test('resume refuses changed permission revision',async()=>{const p=memoryPort();await runGoal(chain(),host({checkpoint:p}));await assert.rejects(runGoal(chain(),host({checkpoint:p,permissionRevision:'p2'})),/checkpoint.*binding/);});
test('resume refuses newly denied completed task',async()=>{const p=memoryPort();await runGoal(chain(),host({checkpoint:p}));await assert.rejects(runGoal(chain(),host({checkpoint:p,rules:[]})),/checkpoint.*permission/);});
test('resume rechecks resource gate before releasing cached results',async()=>{const p=memoryPort();await runGoal(chain(),host({checkpoint:p}));await assert.rejects(runGoal(chain(),host({checkpoint:p}),async()=>new Set()),/checkpoint.*permission/);});
test('CAS conflict stops without blind retry',async()=>{const p=memoryPort();let writes=0;await assert.rejects(runGoal(chain(),host({checkpoint:{load:p.load,compareAndSet:async()=>{writes++;return false;}}})),/checkpoint.*conflict/);assert.equal(writes,1);});
test('ambiguous completion leaves pending checkpoint and next run holds',async()=>{const p=memoryPort();let writes=0;await assert.rejects(runGoal(chain(),host({checkpoint:{load:p.load,compareAndSet:async(k,e,n)=>{if(++writes===2)throw Error('lost receipt');return p.compareAndSet(k,e,n);}}})),/checkpoint.*uncertain/);assert.deepEqual(p.row.pending,['a']);await assert.rejects(runGoal(chain(),host({checkpoint:p})),/checkpoint.*pending/);assert.equal(writes,2);});
test('checkpoint rejects corrupted dependency closure',async()=>{const p=memoryPort();await runGoal(chain(),host({checkpoint:p}));p.row={...p.row,done:['b']};await assert.rejects(runGoal(chain(),host({checkpoint:p})),/checkpoint.*dependency/);});
test('checkpoint rejects malformed storage data',async()=>{const p=memoryPort();p.row={version:1,binding:'x',done:'a',pending:[]};await assert.rejects(runGoal(chain(),host({checkpoint:p})),/checkpoint/);});
test('filesystem readback survives adapter recreation (single process fixture)',async()=>{const dir=await mkdtemp(join(tmpdir(),'waris-p16-'));try{const file=join(dir,'state.json');const adapter=()=>({load:async()=>{try{return JSON.parse(await readFile(file,'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}},compareAndSet:async(_key,version,next)=>{const current=await adapter().load();if((current?.version??0)!==version)return false;await writeFile(file+'.tmp',JSON.stringify(next),{mode:0o600});await rename(file+'.tmp',file);return true;}});await runGoal(chain(),host({checkpoint:adapter()}));const r=await runGoal(chain(),host({checkpoint:adapter()}));assert.equal(r.recovered,2);assert.deepEqual(r.batches,[]);assert.deepEqual(JSON.parse(await readFile(file,'utf8')).done,['a','b']);}finally{await rm(dir,{recursive:true,force:true});}});

test('orchestrator reconciles an interrupted pure task only after trusted verification',async()=>{
 const p=memoryPort(),g=goal([task()]);
 const journal=await GoalJournal.open(p,parseGoal(g,'s'),{principal:'worker',space:'s',permissionRevision:'p1'});
 await journal.begin(['a']);
 assert.deepEqual(p.row.pending,['a']);
 const {reconcilePendingGoal}=await import('../dist/orchestrator.js');
 let checked=0;
 const result=await reconcilePendingGoal(g,host({checkpoint:p}),async pending=>{
  checked++;assert.deepEqual(pending.map(t=>t.id),['a']);return new Set(['a']);
 });
 assert.deepEqual(result.done,['a']);assert.equal(checked,1);assert.deepEqual(p.row.pending,[]);
});

test('pending reconciliation refuses missing evidence and leaves journal pending',async()=>{
 const p=memoryPort(),g=goal([task()]);
 const journal=await GoalJournal.open(p,parseGoal(g,'s'),{principal:'worker',space:'s',permissionRevision:'p1'});await journal.begin(['a']);
 const {reconcilePendingGoal}=await import('../dist/orchestrator.js');
 await assert.rejects(reconcilePendingGoal(g,host({checkpoint:p}),async()=>new Set()),/evidence incomplete/);
 assert.deepEqual(p.row.pending,['a']);assert.deepEqual(p.row.done,[]);
});
test('pending reconciliation refuses changed permission revision before verifier runs',async()=>{
 const p=memoryPort(),g=goal([task()]);
 const journal=await GoalJournal.open(p,parseGoal(g,'s'),{principal:'worker',space:'s',permissionRevision:'p1'});await journal.begin(['a']);
 const {reconcilePendingGoal}=await import('../dist/orchestrator.js');let verifierCalls=0;
 await assert.rejects(reconcilePendingGoal(g,host({checkpoint:p,permissionRevision:'p2'}),async()=>{verifierCalls++;return new Set(['a']);}),/checkpoint.*binding/);
 assert.equal(verifierCalls,0);assert.deepEqual(p.row.pending,['a']);
});
test('pending reconciliation rejects non-pure commands without changing checkpoint',async()=>{
 const p=memoryPort(),g=goal([task('a',{command:'skill.read',input:'SK01@1'})]);
 await assert.rejects((async()=>{const journal=await GoalJournal.open(p,parseGoal(g,'s'),{principal:'worker',space:'s',permissionRevision:'p1'});await journal.begin(['a']);const {reconcilePendingGoal}=await import('../dist/orchestrator.js');return reconcilePendingGoal(g,host({checkpoint:p}),async()=>new Set(['a']));})(),/pure echo only/);
 assert.deepEqual(p.row.pending,['a']);assert.deepEqual(p.row.done,[]);
});
