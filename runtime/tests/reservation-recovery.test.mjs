import test from 'node:test';
import assert from 'node:assert/strict';
import {GoalJournal,reservePreview,inspectPreviewReservation} from '../dist/checkpoint.js';
import {actionBinding} from '../dist/aegis.js';
const scope={principal:'owner',space:'s',account:'local',sessionId:'s1',permissionRevision:'p1'};
const action={id:'a1',command:'memory.correct',resource:'memory:m1',revision:2,purpose:'correct',args:'new text'};
async function context(a=action,s=scope){const target={...s,command:a.command,resource:a.resource,revision:a.revision,purpose:a.purpose,expiresAt:2000};return {scope:s,grants:[{...target,effect:'ALLOW'}],consent:{...target,active:true},approval:{...s,binding:await actionBinding(a,s),decision:'APPROVED',human:true,consumed:false,expiresAt:1500}};}
function port(){const rows=new Map();let writes=0;return {rows,get writes(){return writes},load:async k=>structuredClone(rows.get(k)??null),compareAndSet:async(k,v,n)=>{writes++;if((rows.get(k)?.version??0)!==v)return false;rows.set(k,structuredClone(n));return true;}};}
const task=(id,deps=[])=>({id,space:'s',intent:'build',revision:1,command:'echo',input:'hello',deps,priority:0,timeoutMs:500});
const goal={goalId:'g',sessionId:'s1',space:'s',tasks:[task('a'),task('b',['a'])]};
const now=1000;
test('reviewed preview reservation never grants execution authority',async()=>{const p=port();const r=await reservePreview(p,action,await context(),now);assert.equal(r.status,'RESERVED_OFFLINE');assert.equal(r.mayExecute,false);assert.equal(p.rows.size,1);assert.ok(!JSON.stringify([...p.rows]).includes('new text'));});
test('concurrent reservations have exactly one winner',async()=>{const p=port(),c=await context();const r=await Promise.all([reservePreview(p,action,c,now),reservePreview(p,action,c,now)]);assert.equal(r.filter(x=>x.status==='RESERVED_OFFLINE').length,1);assert.equal(p.rows.size,1);});
test('repeated reviewed action remains reserved after a new caller invocation',async()=>{const p=port(),c=await context();await reservePreview(p,action,c,now);assert.equal((await reservePreview(p,action,c,now)).status,'ALREADY_RESERVED');assert.equal(p.writes,1);});
test('changed arguments with fresh approval cannot reuse same identity',async()=>{const p=port();await reservePreview(p,action,await context(),now);const a={...action,args:'different'};assert.equal((await reservePreview(p,a,await context(a),now)).status,'HOLD');assert.equal(p.writes,1);});
test('reauthentication does not reset reservation identity',async()=>{const p=port();await reservePreview(p,action,await context(),now);const s={...scope,sessionId:'s2',permissionRevision:'p2'};assert.equal((await reservePreview(p,action,await context(action,s),now)).status,'HOLD');assert.equal(p.writes,1);});
test('expired approval cannot create a reservation',async()=>{const p=port();assert.equal((await reservePreview(p,action,await context(),1500)).status,'HOLD');assert.equal(p.writes,0);});
test('wrong account grant cannot create a reservation',async()=>{const p=port(),c=await context();c.scope={...scope,account:'other'};assert.equal((await reservePreview(p,action,c,now)).status,'HOLD');assert.equal(p.writes,0);});
test('lost CAS response holds and readback can observe reservation without a write',async()=>{const p=port(),c=await context();const lost={...p,compareAndSet:async(...args)=>{await p.compareAndSet(...args);throw Error('lost response');}};assert.equal((await reservePreview(lost,action,c,now)).status,'HOLD');assert.equal((await inspectPreviewReservation(p,action,c,now)).status,'ALREADY_RESERVED');assert.equal(p.writes,1);});
test('absence on inspection does not authorize retry',async()=>{const p=port();const r=await inspectPreviewReservation(p,action,await context(),now);assert.equal(r.status,'HOLD');assert.equal(r.mayExecute,false);assert.equal(p.writes,0);});
test('corrupt reservation is held without overwrite',async()=>{const p=port(),c=await context();await reservePreview(p,action,c,now);const k=[...p.rows.keys()][0];p.rows.set(k,{version:1,binding:'bad',done:[],pending:[]});assert.equal((await reservePreview(p,action,c,now)).status,'HOLD');assert.equal(p.writes,1);});
test('journal refuses unknown batch IDs before writing',async()=>{const p=port(),j=await GoalJournal.open(p,goal,scope);await assert.rejects(j.begin(['unknown']),/checkpoint invalid batch/);assert.equal(p.writes,0);});
test('journal refuses a dependent task until prerequisite committed',async()=>{const p=port(),j=await GoalJournal.open(p,goal,scope);await assert.rejects(j.begin(['b']),/checkpoint invalid batch/);await assert.rejects(j.begin(['a','b']),/checkpoint invalid batch/);assert.equal(p.writes,0);});
test('journal serializes writes and rejects overlapping begin',async()=>{const p=port(),j=await GoalJournal.open(p,goal,scope);const r=await Promise.allSettled([j.begin(['a']),j.begin(['a'])]);assert.equal(r.filter(x=>x.status==='fulfilled').length,1);assert.equal(p.writes,1);});
test('journal cannot be reused after uncertain write even if storage has no row',async()=>{let writes=0;const j=await GoalJournal.open({load:async()=>null,compareAndSet:async()=>{writes++;throw Error('lost');}},goal,scope);await assert.rejects(j.begin(['a']),/uncertain/);await assert.rejects(j.begin(['a']),/reconcil/);assert.equal(writes,1);});
test('journal cannot be reused after CAS conflict',async()=>{let writes=0;const j=await GoalJournal.open({load:async()=>null,compareAndSet:async()=>{writes++;return false;}},goal,scope);await assert.rejects(j.begin(['a']),/conflict/);await assert.rejects(j.begin(['a']),/reconcil/);assert.equal(writes,1);});
test('journal accepts valid dependency batches in sequence',async()=>{const p=port(),j=await GoalJournal.open(p,goal,scope);await j.begin(['a']);await j.finish(['a']);await j.begin(['b']);await j.finish(['b']);assert.deepEqual(j.done,['a','b']);assert.equal(p.writes,4);});

test('journal rejects CAS success without persisted row',async()=>{const j=await GoalJournal.open({load:async()=>null,compareAndSet:async()=>true},goal,scope);await assert.rejects(j.begin(['a']),/readback/);await assert.rejects(j.begin(['a']),/reconcil/);});
test('reservation rejects CAS success without persisted row',async()=>{const p={load:async()=>null,compareAndSet:async()=>true};assert.equal((await reservePreview(p,action,await context(),now)).status,'HOLD');});

test('journal reopens an interrupted pending batch for evidence-based reconciliation',async()=>{
 const p=port(),first=await GoalJournal.open(p,goal,scope);
 await first.begin(['a']);
 const resumed=await GoalJournal.reopenPending(p,goal,scope);
 assert.deepEqual(resumed.pending,['a']);
 await resumed.finish(['a']);
 assert.deepEqual(resumed.done,['a']);
 assert.deepEqual(resumed.pending,[]);
});
