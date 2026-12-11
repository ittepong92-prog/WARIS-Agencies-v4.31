import type {Task} from './contract.js';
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
export function readyBatch(tasks:readonly Task[],states:ReadonlyMap<string,State>,capacity:number):Task[]{
  if(!Number.isInteger(capacity)||capacity<1||capacity>4)throw Error('invalid capacity');
  validateGraph(tasks);
  const running=tasks.filter(t=>states.get(t.id)==='RUNNING').length;
  return tasks.filter(t=>!states.has(t.id)&&t.deps.every(d=>states.get(d)==='VERIFIED'))
    .sort((a,b)=>b.priority-a.priority||(a.id<b.id?-1:a.id>b.id?1:0)).slice(0,Math.max(0,capacity-running));
}
