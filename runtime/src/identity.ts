import {plainDataRecord,denseDataArray,type Task} from './contract.js';
import {parseGoal} from './goal-contract.js';
import {runGoal,type Host} from './orchestrator.js';
import type {Effect} from './aegis.js';
import {parseKnowledgeQuery} from './knowledge.js';
export type ResourceRule=Readonly<{principal:string;space:string;command:string;resource:string;revision:number;effect:Effect}>;
export type Session=Readonly<{principal:string;space:string;sessionId:string;active:boolean;permissionRevision:string;rules:readonly ResourceRule[]}>;
type Claims=Readonly<{principal:string;sessionId:string;expires:number}>;
// Only trusted server code supplies these callbacks. verify MUST cryptographically verify the credential before returning claims.
export type IdentityDependencies=Readonly<{
  verify:(credential:string)=>Promise<unknown>;
  readSession:(principal:string,sessionId:string,space:string)=>Promise<unknown>;
  issuer:string;audience:string;now:()=>number;
  skills:Host['skills'];capacity:number;aiBudget:number;readSkill?:Host['readSkill'];skillClock?:Host['skillClock'];checkpoint?:Host['checkpoint'];knowledge?:Host['knowledge'];knowledgeClock?:Host['knowledgeClock'];
}>;
const token=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v);
const revision=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0&&v<=2147483647;
const seconds=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const effect=(v:unknown):v is Effect=>v==='ALLOW'||v==='DENY'||v==='HOLD';
function resourceOf(t:Task):string|null{
  if(t.command==='skill.read')return 'skill:'+t.input;
  if(t.command==='knowledge.search'){try{return 'knowledge:'+parseKnowledgeQuery(t.input).collection;}catch{return null;}}
  return 'task:'+t.id;
}
function parseRule(v:unknown):ResourceRule|null {
  if(!plainDataRecord(v)||!token(v.principal)||!token(v.space)||!token(v.command)||typeof v.resource!=='string'||!v.resource.length||v.resource.length>256||!revision(v.revision)||!effect(v.effect))return null;
  return Object.freeze({principal:v.principal,space:v.space,command:v.command,resource:v.resource,revision:v.revision,effect:v.effect});
}
function parseSession(v:unknown,claims:Claims,space:string):Session {
  if(!plainDataRecord(v)||v.principal!==claims.principal||v.sessionId!==claims.sessionId||v.space!==space||v.active!==true||!token(v.permissionRevision)||!denseDataArray(v.rules,2048))throw Error('session unavailable');
  const rules=v.rules.map(parseRule);
  if(rules.some(r=>r===null))throw Error('session invalid policy');
  return Object.freeze({principal:claims.principal,sessionId:claims.sessionId,space,active:true,permissionRevision:v.permissionRevision,rules:Object.freeze(rules.filter((r):r is ResourceRule=>r!==null))});
}
export function decideResource(task:Task,session:Session):Effect {
  if(session.active!==true||session.space!==task.space)return 'DENY';
  const resource=resourceOf(task);if(resource===null)return 'DENY';
  const rules=session.rules.filter(r=>r.principal===session.principal&&r.space===task.space&&r.command===task.command&&r.resource===resource&&r.revision===task.revision);
  if(!rules.length||rules.some(r=>!effect(r.effect)||r.effect==='DENY'))return 'DENY';
  return rules.some(r=>r.effect==='HOLD')?'HOLD':'ALLOW';
}
async function authenticate(credential:string,d:IdentityDependencies):Promise<Claims>{
  let v:unknown;
  try{if(typeof credential!=='string'||!credential.length||credential.length>16384)throw Error();v=await d.verify(credential);}catch{throw Error('authentication failed');}
  const now=d.now();
  if(!plainDataRecord(v)||!seconds(now)||!d.issuer||!d.audience||v.iss!==d.issuer||v.aud!==d.audience||!token(v.sub)||!token(v.sid)||!seconds(v.exp)||v.exp<=now||(Object.hasOwn(v,'nbf')&&(!seconds(v.nbf)||v.nbf>now)))throw Error('authentication failed');
  return Object.freeze({principal:v.sub,sessionId:v.sid,expires:v.exp});
}
// Protected offline entry point. No network listener, live verifier, database credential or external execution.
export async function runAuthenticatedGoal(credential:string,input:unknown,d:IdentityDependencies){
  const claims=await authenticate(credential,d);
  if(!plainDataRecord(input)||!token(input.space))throw Error('invalid goal');
  const g=parseGoal(input,input.space);
  if(g.sessionId!==claims.sessionId)throw Error('session mismatch');
  const current=async()=>{
    try{const before=d.now();if(!seconds(before)||before>=claims.expires)throw Error();
      const session=parseSession(await d.readSession(claims.principal,claims.sessionId,g.space),claims,g.space);
      const after=d.now();if(!seconds(after)||after<before||after>=claims.expires)throw Error();return session;
    }catch{throw Error('session unavailable');}
  };
  const initial=await current();
  // Command-level gate is internal; the mandatory batch gate below enforces exact resource policy.
  const host:Host={principal:claims.principal,space:g.space,permissionRevision:initial.permissionRevision,skills:d.skills,capacity:d.capacity,aiBudget:d.aiBudget,...(d.readSkill?{readSkill:d.readSkill}:{}),...(d.skillClock?{skillClock:d.skillClock}:{}),...(d.checkpoint?{checkpoint:d.checkpoint}:{}),...(d.knowledge?{knowledge:d.knowledge}:{}),...(d.knowledgeClock?{knowledgeClock:d.knowledgeClock}:{}),rules:[...new Set(g.tasks.map(t=>t.command))].map(command=>({principal:claims.principal,space:g.space,command,effect:'ALLOW'}))};
  const check=async()=>{const s=await current();if(s.permissionRevision!==initial.permissionRevision||JSON.stringify(s.rules)!==JSON.stringify(initial.rules))throw Error('session changed');return s;};
  const normalized=g.schemaVersion===1?{goalId:g.goalId,sessionId:g.sessionId,space:g.space,tasks:g.tasks}:g;
  const result=await runGoal(normalized,host,async batch=>{const s=await check();return new Set(batch.filter(t=>decideResource(t,s)==='ALLOW').map(t=>t.id));});
  // Revalidate before releasing results, including cached skill content. This is not atomic authorization of external side effects.
  await check();return result;
}

// Exact M5 read boundary. Only trusted server code may supply the loader and policy.
export type MemoryReadQuery=Readonly<{space:string;principal:string;sessionId:string;permissionRevision:string;id:string;revision:number}>;
export type MemoryReadDependencies=IdentityDependencies & Readonly<{loadMemory:(query:MemoryReadQuery,signal:AbortSignal)=>Promise<unknown>}>;
export async function readAuthenticatedMemory(credential:string,input:unknown,d:MemoryReadDependencies){
  const claims=await authenticate(credential,d);
  if(!plainDataRecord(input)||!token(input.space)||!token(input.id)||!revision(input.revision))throw Error('invalid memory request');
  const space=input.space,id=input.id,rev=input.revision;
  const current=async()=>{
    const before=d.now();if(!seconds(before)||before>=claims.expires)throw Error('session unavailable');
    const s=parseSession(await d.readSession(claims.principal,claims.sessionId,space),claims,space);
    const after=d.now();if(!seconds(after)||after<before||after>=claims.expires)throw Error('session unavailable');
    const rules=s.rules.filter(r=>r.principal===claims.principal&&r.space===space&&r.command==='memory.read'&&r.resource==='memory:'+id&&r.revision===rev);
    if(!rules.length||rules.some(r=>r.effect!=='ALLOW'))throw Error('memory unavailable');
    return s;
  };
  const initial=await current();
  const query=Object.freeze({space,principal:claims.principal,sessionId:claims.sessionId,permissionRevision:initial.permissionRevision,id,revision:rev});
  const controller=new AbortController();
  let timer:ReturnType<typeof setTimeout>|undefined;
  let raw:unknown;
  try{raw=await Promise.race([Promise.resolve().then(()=>d.loadMemory(query,controller.signal)),new Promise<never>((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('memory read timeout'));},5000);})]);}
  finally{if(timer!==undefined)clearTimeout(timer);}
  const final=await current();
  if(final.permissionRevision!==initial.permissionRevision||JSON.stringify(final.rules)!==JSON.stringify(initial.rules))throw Error('session changed');
  const now=d.now();
  if(!plainDataRecord(raw)||raw.space!==space||raw.id!==id||raw.revision!==rev||raw.principal!==claims.principal||raw.permissionRevision!==initial.permissionRevision||raw.memorySlot!=='M5'||raw.status!=='VERIFIED'||raw.evidenceState!=='SUPPORTED'||!seconds(raw.validFrom)||!seconds(now)||raw.validFrom>now||now>=claims.expires||(raw.validTo!==null&&(!seconds(raw.validTo)||raw.validTo<=now))||(raw.expiresAt!==null&&(!seconds(raw.expiresAt)||raw.expiresAt<=now))||typeof raw.text!=='string'||!raw.text.trim()||raw.text.length>65536||typeof raw.sourceVersion!=='string'||!raw.sourceVersion.trim()||raw.sourceVersion.length>256)throw Error('memory unavailable');
  return Object.freeze({id,revision:rev,text:raw.text,sourceVersion:raw.sourceVersion,space,memorySlot:'M5' as const});
}

import type {LivePlanningGateway} from './ai-gateway.js';
// Plan-only boundary: the caller must explicitly execute through runAuthenticatedGoal.
export async function planAuthenticatedGoal(credential:string,space:string,input:string,d:IdentityDependencies,gateway:LivePlanningGateway,maxOutputTokens:number){
  const claims=await authenticate(credential,d);
  if(!token(space))throw Error('invalid space');
  const current=async()=>{
    const before=d.now();if(!seconds(before)||before>=claims.expires)throw Error('session unavailable');
    const s=parseSession(await d.readSession(claims.principal,claims.sessionId,space),claims,space);
    const after=d.now();if(!seconds(after)||after<before||after>=claims.expires)throw Error('session unavailable');
    return s;
  };
  const initial=await current();
  const allowedCommands=[...new Set(initial.rules.filter(r=>r.principal===claims.principal&&r.space===space&&r.effect==='ALLOW').map(r=>r.command))];
  if(!allowedCommands.length)return {status:'HOLD' as const,reason:'no authorized commands'};
  const result=await gateway.propose(input,{space,sessionId:claims.sessionId,allowedCommands},maxOutputTokens);
  const final=await current();
  if(final.permissionRevision!==initial.permissionRevision||JSON.stringify(final.rules)!==JSON.stringify(initial.rules))throw Error('session changed');
  if(result.status==='PROPOSED'&&result.goal.tasks.some(t=>decideResource(t,final)!=='ALLOW'))return {status:'HOLD' as const,reason:'plan outside resource policy'};
  return result;
}

 // Explicit trusted-host execution entry point; the existing orchestrator rechecks resource permissions.
export async function planAndRunAuthenticatedGoal(credential:string,space:string,input:string,d:IdentityDependencies,gateway:LivePlanningGateway,maxOutputTokens:number){
  const plan=await planAuthenticatedGoal(credential,space,input,d,gateway,maxOutputTokens);
  if(plan.status!=='PROPOSED')return plan;
  // Until live tool approval and recovery are integrated, only pure echo is executable here.
  if(plan.goal.tasks.some(t=>t.command!=='echo'))return {status:'HOLD' as const,reason:'live tool execution not enabled'};
  const g=plan.goal;
  const inputGoal=g.schemaVersion===1?{goalId:g.goalId,sessionId:g.sessionId,space:g.space,tasks:g.tasks}:g;
  const execution=await runAuthenticatedGoal(credential,inputGoal,d);
  if(!execution.tasks.length||!execution.tasks.every(t=>t.state==='VERIFIED'))return {status:'HOLD' as const,reason:'execution did not verify every task',receipt:plan.receipt,execution};
  return {status:'EXECUTED' as const,receipt:plan.receipt,execution};
}

import type {GitHubCommitReceipt} from './github-read.js';
export async function readAuthenticatedGitHubCommit(credential:string,space:string,sha:string,d:IdentityDependencies,read:(sha:string,signal:AbortSignal)=>Promise<GitHubCommitReceipt>){
 const claims=await authenticate(credential,d);
 if(!token(space)||typeof sha!=='string'||!/^[a-f0-9]{40}$/.test(sha))throw Error('invalid commit request');
 const current=async()=>{
  const before=d.now();if(!seconds(before)||before>=claims.expires)throw Error('session unavailable');
  const s=parseSession(await d.readSession(claims.principal,claims.sessionId,space),claims,space);
  const after=d.now();if(!seconds(after)||after<before||after>=claims.expires)throw Error('session unavailable');
  const rules=s.rules.filter(r=>r.principal===claims.principal&&r.space===space&&r.command==='github.read'&&r.resource==='commit:'+sha&&r.revision===1);
  if(!rules.length||rules.some(r=>r.effect!=='ALLOW'))throw Error('commit unavailable');
  return s;
 };
 const initial=await current();
 const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  const receipt=await Promise.race([Promise.resolve().then(()=>read(sha,controller.signal)),new Promise<never>((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('GitHub read timeout'));},5000);})]);
  const final=await current();
  if(final.permissionRevision!==initial.permissionRevision||JSON.stringify(final.rules)!==JSON.stringify(initial.rules))throw Error('session changed');
  if(!plainDataRecord(receipt)||receipt.sha!==sha||typeof receipt.message!=='string'||!receipt.message.trim()||receipt.message.length>16384||typeof receipt.url!=='string'||!/^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+\/commit\/[a-f0-9]{40}$/.test(receipt.url)||!receipt.url.endsWith('/'+sha))throw Error('invalid GitHub receipt');
  return Object.freeze({sha,message:receipt.message,url:receipt.url});
 }finally{if(timer!==undefined)clearTimeout(timer);}
}
