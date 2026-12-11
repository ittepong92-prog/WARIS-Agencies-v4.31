import {plainDataRecord,denseDataArray,type Task} from './contract.js';
import type {Goal} from './goal-contract.js';
export type Checkpoint=Readonly<{version:number;binding:string;done:readonly string[];pending:readonly string[]}>;
// Trusted storage port. compareAndSet MUST be atomic in a real adapter; version 0 means absent.
// No task payload, output, credential, or provider response is persisted by this journal.
export type CheckpointPort=Readonly<{load:(key:string)=>Promise<unknown>;compareAndSet:(key:string,expectedVersion:number,next:Checkpoint)=>Promise<boolean>}>;
type Scope=Readonly<{principal:string;space:string;permissionRevision:string}>;
const idList=(v:unknown):v is string[]=>denseDataArray(v,512)&&v.every(x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(x))&&new Set(v).size===v.length;
async function digest(value:string){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');}
function validate(raw:unknown,binding:string,tasks:readonly Task[]):Checkpoint {
  if(!plainDataRecord(raw)||Object.keys(raw).length!==4||!Number.isSafeInteger(raw.version)||Number(raw.version)<1||Number(raw.version)>2147483646||!idList(raw.done)||!idList(raw.pending))throw Error('checkpoint invalid');
  if(raw.binding!==binding)throw Error('checkpoint binding mismatch');
  const done=new Set(raw.done),known=new Set(tasks.map(t=>t.id));
  if([...raw.done,...raw.pending].some(id=>!known.has(id))||raw.pending.some(id=>done.has(id)))throw Error('checkpoint unknown or duplicate task');
  if(tasks.some(t=>done.has(t.id)&&t.deps.some(d=>!done.has(d))))throw Error('checkpoint invalid dependency closure');
  return Object.freeze({version:Number(raw.version),binding,done:Object.freeze([...raw.done]),pending:Object.freeze([...raw.pending])});
}
export class GoalJournal {
  private row:Checkpoint;
  private constructor(private readonly port:CheckpointPort,private readonly key:string,row:Checkpoint){this.row=row;}
  static async open(port:CheckpointPort,goal:Goal,scope:Scope){
    // Only pure echo is recoverable here. No live tool or metered AI replay.
    if(goal.tasks.some(t=>t.command!=='echo'))throw Error('checkpoint supports pure echo only');
    const key=JSON.stringify([scope.space,scope.principal,goal.sessionId,goal.goalId]);
    const binding=await digest(JSON.stringify([scope.space,scope.principal,scope.permissionRevision,goal]));
    const raw=await port.load(key).catch(()=>{throw Error('checkpoint read unavailable');});
    const row=raw===null?Object.freeze({version:0,binding,done:Object.freeze([] as string[]),pending:Object.freeze([] as string[])}):validate(raw,binding,goal.tasks);
    if(row.pending.length)throw Error('checkpoint pending reconciliation');
    return new GoalJournal(port,key,row);
  }
  get done(){return this.row.done;}
  private async save(done:readonly string[],pending:readonly string[]){
    const next=Object.freeze({version:this.row.version+1,binding:this.row.binding,done:Object.freeze([...done]),pending:Object.freeze([...pending])});
    let saved:boolean;
    try{saved=await this.port.compareAndSet(this.key,this.row.version,next);}catch{throw Error('checkpoint write uncertain; reconcile before retry');}
    if(saved!==true)throw Error('checkpoint revision conflict');
    this.row=next;
  }
  async begin(ids:readonly string[]){
    if(this.row.pending.length||!ids.length||new Set(ids).size!==ids.length||ids.some(id=>this.row.done.includes(id)))throw Error('checkpoint invalid batch');
    await this.save(this.row.done,ids);
  }
  async finish(verified:readonly string[]){
    if(!this.row.pending.length||new Set(verified).size!==verified.length||verified.some(id=>!this.row.pending.includes(id)))throw Error('checkpoint invalid completion');
    await this.save([...this.row.done,...verified],[]);
  }
}
