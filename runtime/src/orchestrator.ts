import type {Task} from './contract.js';
import {parseGoal} from './goal-contract.js';
import {decide,type TrustedContext} from './aegis.js';
import {compileSchedule,type State} from './pm.js';
import {getCapability,runCommand} from './nexus.js';
import {routeSpecialist} from './specialists.js';
import {GoalJournal,type CheckpointPort} from './checkpoint.js';
import {OfflineGateway} from './ai-gateway.js';
import {SnapshotCache,ScopedSkillReader,type SkillLoader} from './chrono.js';
import {KnowledgeIndex,parseKnowledgeQuery} from './knowledge.js';
type Skill=Readonly<{id:string;space:string;revision:number;status:string;evidenceState:string;markdown:string}>;
export type Host=TrustedContext & Readonly<{permissionRevision:string;skills:readonly Skill[];capacity:number;aiBudget:number;readSkill?:SkillLoader;skillClock?:()=>number;checkpoint?:CheckpointPort;knowledge?:readonly unknown[];knowledgeClock?:()=>number}>;
type Receipt=Readonly<{id:string;state:State;output?:string;reason?:string}>;
const token=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v);
function indexSkills(host:Host):Map<string,Skill>{
  if(!token(host.principal)||!token(host.space)||!token(host.permissionRevision)||!Number.isSafeInteger(host.aiBudget)||host.aiBudget<0||host.aiBudget>65536||!Array.isArray(host.skills)||host.skills.length>512)throw Error('invalid host');
  const m=new Map<string,Skill>();
  for(const s of host.skills){
    if(!token(s.id)||!token(s.space)||!Number.isSafeInteger(s.revision)||s.revision<1||typeof s.markdown!=='string'||s.markdown.length>65536)throw Error('invalid skill');
    const key=JSON.stringify([s.space,s.id+'@'+s.revision]);
    if(m.has(key))throw Error('duplicate skill');
    m.set(key,Object.freeze({...s}));
  }
  return m;
}
const blocked=(t:Task,reason:string):Receipt=>({id:t.id,state:'BLOCKED',reason});
const verified=(t:Task,output:string,valid:boolean):Receipt=>valid?{id:t.id,state:'VERIFIED',output}:{id:t.id,state:'FAILED',reason:'verification'};
// Offline only: mock budget is UTF-16 code units, not model tokens or money.
export async function runGoal(input:unknown,host:Host,batchGate?:(batch:readonly Task[])=>Promise<ReadonlySet<string>>){
  const g=parseGoal(input,host.space),skills=indexSkills(host),cache=new SnapshotCache();
  const schedule=compileSchedule(g.tasks);
  const states=new Map<string,State>(),receipts=new Map<string,Receipt>(),batches:string[][]=[];
  const metrics={skillReads:0,aiUnits:0,externalCalls:0};
  const reader=host.readSkill?new ScopedSkillReader({space:g.space,principal:host.principal,permissionRevision:host.permissionRevision},async (q,signal)=>{metrics.skillReads++;return host.readSkill!(q,signal);},host.skillClock):null;
  const budget=g.schemaVersion===2?Math.min(host.aiBudget,g.budget.maxAiUnits):host.aiBudget;
  const gateway=new OfflineGateway(budget);
  const knowledgeIndexes=new Map<string,Promise<KnowledgeIndex>>();
  const journal=host.checkpoint?await GoalJournal.open(host.checkpoint,g,host):null;
  const recovered=journal?.done.length??0;
  if(journal&&recovered){
    const completed=g.tasks.filter(t=>journal.done.includes(t.id));
    const allowed=batchGate?await batchGate(Object.freeze([...completed])):null;
    if(completed.some(t=>decide(t,host)!=='ALLOW'||(allowed&&!allowed.has(t.id))))throw Error('checkpoint permission changed');
    for(const t of completed){states.set(t.id,'VERIFIED');receipts.set(t.id,verified(t,t.input,true));}
  }
  const execute=async(t:Task):Promise<Receipt>=>{
    if(decide(t,host)!=='ALLOW')return blocked(t,'permission');
    const capability=getCapability(t.command);
    if(!capability||t.input.length>capability.maxInputUnits)return blocked(t,'unregistered command or invalid input');
    if(t.command==='echo'){
      const r=runCommand(t,host);
      return r.status==='EXECUTED'?verified(t,r.output,r.output===t.input):blocked(t,r.reason);
    }
    if(t.command==='skill.read'){
      if(reader){
        const receipt=await reader.read(t);
        return receipt?verified(t,receipt.markdown,true):blocked(t,'skill unavailable');
      }
      const s=skills.get(JSON.stringify([g.space,t.input]));
      if(!s||s.status!=='REUSABLE'||s.evidenceState!=='SUPPORTED')return blocked(t,'skill unavailable');
      const value=await cache.read({space:g.space,principal:host.principal,revision:String(s.revision),resource:s.id,permissionRevision:host.permissionRevision},300000,async()=>{metrics.skillReads++;return s.markdown;});
      return typeof value==='string'?verified(t,value,value===s.markdown):{id:t.id,state:'FAILED',reason:'invalid skill response'};
    }
    if(t.command==='knowledge.search'){
      const query=parseKnowledgeQuery(t.input);
      if(!host.knowledge)return blocked(t,'knowledge unavailable');
      let index=knowledgeIndexes.get(query.collection);
      if(!index){index=KnowledgeIndex.build(host.knowledge,host,query.collection);knowledgeIndexes.set(query.collection,index);}
      const result=(await index).search(query,host.knowledgeClock?.()??Date.now());
      return result.status==='FOUND'?verified(t,JSON.stringify(result),true):blocked(t,result.reason);
    }
    if(t.command==='ai.mock'){
      const r=gateway.run(t.input,t.input.length+5,input=>({output:'MOCK:'+input}));
      metrics.aiUnits=gateway.used;
      return r.status==='EXECUTED'?verified(t,r.output,r.output==='MOCK:'+t.input):r.status==='BLOCKED'?blocked(t,r.reason):{id:t.id,state:'FAILED',reason:r.reason};
    }
    return blocked(t,'unregistered command');
  };
  for(;;){
    const batch=schedule.ready(states,host.capacity);
    if(!batch.length)break;
    const allowed=batchGate?await batchGate(Object.freeze([...batch])):null;
    if(journal)await journal.begin(batch.map(t=>t.id));
    batches.push(batch.map(t=>t.id));
    for(const t of batch)states.set(t.id,'RUNNING');
    const results=await Promise.all(batch.map(async t=>{try{return allowed&&!allowed.has(t.id)?blocked(t,'resource permission'):await execute(t);}catch{return {id:t.id,state:'FAILED',reason:'execution error'} as Receipt;}}));
    if(journal)await journal.finish(results.filter(r=>r.state==='VERIFIED').map(r=>r.id));
    for(const r of results){states.set(r.id,r.state);receipts.set(r.id,r);}
  }
  const tasks=g.tasks.map(t=>receipts.get(t.id)??blocked(t,'dependency not verified'));
  const trace=Object.freeze(g.tasks.map((t,i)=>Object.freeze({goalId:g.goalId,sessionId:g.sessionId,taskId:t.id,revision:t.revision,role:routeSpecialist(t.command)?.role??null,mode:'OFFLINE' as const,evidenceClass:'OFFLINE_INTERNAL' as const,state:tasks[i]!.state})));
  return {goalId:g.goalId,sessionId:g.sessionId,space:g.space,trace,status:tasks.every(t=>t.state==='VERIFIED')?(g.schemaVersion===2?'EXECUTED':'VERIFIED'):tasks.some(t=>t.state==='FAILED')?'FAILED':'BLOCKED',...(g.schemaVersion===2?{acceptance:'PENDING' as const}:{}),tasks,batches,metrics,...(journal?{recovered}:{})};
}


export async function reconcilePendingGoal(input:unknown,host:Host,verifyPending:(tasks:readonly Task[])=>Promise<ReadonlySet<string>>){
  if(!host.checkpoint)throw Error('checkpoint unavailable');
  const g=parseGoal(input,host.space);
  if(g.tasks.some(t=>t.command!=='echo'))throw Error('checkpoint reconciliation supports pure echo only');
  indexSkills(host);
  const journal=await GoalJournal.reopenPending(host.checkpoint,g,host);
  const pending=g.tasks.filter(t=>journal.pending.includes(t.id));
  const completed=g.tasks.filter(t=>journal.done.includes(t.id));
  if(!pending.length||pending.length!==journal.pending.length)throw Error('checkpoint pending task mismatch');
  if([...completed,...pending].some(t=>decide(t,host)!=='ALLOW'))throw Error('checkpoint permission changed');
  if(pending.some(t=>t.deps.some(dep=>!journal.done.includes(dep))))throw Error('checkpoint dependency unresolved');
  let verifiedIds:ReadonlySet<string>;
  try{verifiedIds=await verifyPending(Object.freeze([...pending]));}catch{throw Error('checkpoint evidence unavailable');}
  if(!(verifiedIds instanceof Set)||verifiedIds.size!==pending.length||pending.some(t=>!verifiedIds.has(t.id)))throw Error('checkpoint evidence incomplete');
  await journal.finish(pending.map(t=>t.id));
  return Object.freeze({goalId:g.goalId,sessionId:g.sessionId,done:journal.done,pending:journal.pending,status:'RECONCILED' as const});
}
