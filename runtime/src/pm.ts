import {parseTask,plainDataRecord,denseDataArray,type Task} from './contract.js';
export type State='RUNNING'|'EXECUTED'|'VERIFIED'|'FAILED'|'BLOCKED';
function validateGraph(tasks:readonly Task[]):void {
  if(tasks.length>512) throw Error('graph too large');
  const byId=new Map(tasks.map(t=>[t.id,t]));
  if(byId.size!==tasks.length) throw Error('duplicate task');
  const edges=new Map<string,string[]>(); const degree=new Map<string,number>();
  for(const t of tasks){
    degree.set(t.id,t.deps.length);
    for(const d of t.deps){
      if(byId.get(d)?.space!==t.space) throw Error('missing or cross-space dependency');
      const next=edges.get(d)??[];next.push(t.id);edges.set(d,next);
    }
  }
  const queue=tasks.filter(t=>t.deps.length===0).map(t=>t.id);
  for(let i=0;i<queue.length;i++) for(const id of edges.get(queue[i]!)??[]){
    const n=degree.get(id)!-1;degree.set(id,n);if(n===0)queue.push(id);
  }
  if(queue.length!==tasks.length) throw Error('dependency cycle');
}
// Compile once per immutable plan, rather than validating/sorting the DAG at every batch.
export function compileSchedule(input:readonly Task[]){
  if(!denseDataArray(input,512))throw Error('invalid task list');
  const tasks=Object.freeze(input.map(parseTask));
  validateGraph(tasks);
  const sorted=[...tasks].sort((a,b)=>b.priority-a.priority||(a.id<b.id?-1:a.id>b.id?1:0));
  return Object.freeze({
    ready(states:ReadonlyMap<string,State>,capacity:number):Task[]{
      if(!Number.isInteger(capacity)||capacity<1||capacity>4)throw Error('invalid capacity');
      const running=tasks.filter(t=>states.get(t.id)==='RUNNING').length;
      return sorted.filter(t=>!states.has(t.id)&&t.deps.every(d=>states.get(d)==='VERIFIED')).slice(0,Math.max(0,capacity-running));
    },
    unresolved(states:ReadonlyMap<string,State>){
      return tasks.filter(t=>!states.has(t.id)).map(t=>({id:t.id,reason:t.deps.some(d=>states.get(d)!=='VERIFIED')?'dependency not verified':'not executed'}));
    }
  });
}
export function readyBatch(tasks:readonly Task[],states:ReadonlyMap<string,State>,capacity:number):Task[]{
  return compileSchedule(tasks).ready(states,capacity);
}
type PlanScope=Readonly<{space:string;allowed:readonly string[];allowedSkills:readonly string[]}>;
type Plan=Readonly<{kind:'KNOWN';status:'PROPOSED';source:string;tasks:readonly Task[]}|{kind:'NOVEL'|'AMBIGUOUS'|'OUT_OF_SCOPE';status:'HOLD'}>;
const token=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v);
// Structured intent only. The host supplies policy and approved structured templates; text is never executable.
export function planIntent(request:unknown,scope:PlanScope,templates:readonly unknown[]):Plan{
  if(!plainDataRecord(request)||!token(request.space)||!token(request.intent)||!Number.isSafeInteger(request.revision)||Number(request.revision)<1||Number(request.revision)>2147483647)throw Error('invalid intent');
  if(request.space!==scope.space||!scope.allowed.includes(request.intent))return {kind:'OUT_OF_SCOPE',status:'HOLD'};
  if(!denseDataArray(templates,512))throw Error('invalid templates');
  const matches=templates.filter(t=>plainDataRecord(t)&&token(t.id)&&t.space===request.space&&t.intent===request.intent&&t.revision===request.revision&&t.status==='REUSABLE'&&t.evidenceState==='SUPPORTED'&&scope.allowedSkills.includes(t.id+'@'+t.revision)) as Record<string,unknown>[];
  if(!matches.length)return {kind:'NOVEL',status:'HOLD'};
  if(matches.length!==1)return {kind:'AMBIGUOUS',status:'HOLD'};
  const m=matches[0]!;
  if(!denseDataArray(m.tasks,512)||!m.tasks.length)throw Error('invalid approved template');
  const tasks=Object.freeze(m.tasks.map(parseTask));
  if(tasks.some(t=>t.space!==scope.space||t.intent!==request.intent))throw Error('cross-scope template');
  validateGraph(tasks);
  return Object.freeze({kind:'KNOWN',status:'PROPOSED',source:m.id+'@'+m.revision,tasks});
}

export type LocalIntentProposal=Readonly<{status:'PROPOSED';mode:'echo'|'search';message:string;requiresConfirmation:true}|{status:'CLARIFY';question:string}>;
// This is suggestion-only, not a general natural-language parser or authorization decision.
export function proposeLocalIntent(input:unknown):LocalIntentProposal{
  const clarify=():LocalIntentProposal=>({status:'CLARIFY',question:'ตอนนี้ทดลองได้เฉพาะค้นหลักฐานหรือสะท้อนข้อความ โปรดเลือกงานที่ต้องการและระบุข้อความ'});
  if(typeof input!=='string'||input.length>1024||!input.trim())return clarify();
  const m=/^(ค้นหา|ค้น|search|สะท้อน|echo)(?:\s*[:：]\s*|\s+)([\s\S]+)$/iu.exec(input.trim());
  if(!m||!m[2]?.trim())return clarify();
  return Object.freeze({status:'PROPOSED',mode:/^(ค้นหา|ค้น|search)$/iu.test(m[1]!)?'search':'echo',message:m[2].trim(),requiresConfirmation:true});
}
