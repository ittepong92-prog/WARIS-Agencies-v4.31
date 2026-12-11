import type {Task} from './contract.js';
import {parseGoal} from './goal-contract.js';
import {decide,type TrustedContext} from './aegis.js';
import {compileSchedule,type State} from './pm.js';
import {runCommand} from './nexus.js';
import {SnapshotCache,ScopedSkillReader,type SkillLoader} from './chrono.js';
type Skill=Readonly<{id:string;space:string;revision:number;status:string;evidenceState:string;markdown:string}>;
export type Host=TrustedContext & Readonly<{permissionRevision:string;skills:readonly Skill[];capacity:number;aiBudget:number;readSkill?:SkillLoader;skillClock?:()=>number}>;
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
  const execute=async(t:Task):Promise<Receipt>=>{
    if(decide(t,host)!=='ALLOW')return blocked(t,'permission');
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
    if(t.command==='ai.mock'){
      const output='MOCK:'+t.input,units=t.input.length+output.length;
      if(metrics.aiUnits+units>budget)return blocked(t,'mock budget');
      metrics.aiUnits+=units;
      return verified(t,output,output.startsWith('MOCK:')&&output.slice(5)===t.input);
    }
    return blocked(t,'unregistered command');
  };
  for(;;){
    const batch=schedule.ready(states,host.capacity);
    if(!batch.length)break;
    const allowed=batchGate?await batchGate(Object.freeze([...batch])):null;
    batches.push(batch.map(t=>t.id));
    for(const t of batch)states.set(t.id,'RUNNING');
    const results=await Promise.all(batch.map(async t=>{try{return allowed&&!allowed.has(t.id)?blocked(t,'resource permission'):await execute(t);}catch{return {id:t.id,state:'FAILED',reason:'execution error'} as Receipt;}}));
    for(const r of results){states.set(r.id,r.state);receipts.set(r.id,r);}
  }
  const tasks=g.tasks.map(t=>receipts.get(t.id)??blocked(t,'dependency not verified'));
  return {goalId:g.goalId,sessionId:g.sessionId,space:g.space,status:tasks.every(t=>t.state==='VERIFIED')?(g.schemaVersion===2?'EXECUTED':'VERIFIED'):tasks.some(t=>t.state==='FAILED')?'FAILED':'BLOCKED',...(g.schemaVersion===2?{acceptance:'PENDING' as const}:{}),tasks,batches,metrics};
}
