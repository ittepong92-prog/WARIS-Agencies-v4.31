import {plainDataRecord,denseDataArray,type Task} from './contract.js';
import type {Goal} from './goal-contract.js';
import {reviewAction} from './aegis.js';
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
  private busy=false;
  private blocked=false;
  private constructor(private readonly port:CheckpointPort,private readonly key:string,row:Checkpoint,private readonly dependencies:ReadonlyMap<string,readonly string[]>){this.row=row;}
  static async open(port:CheckpointPort,goal:Goal,scope:Scope){
    // Only pure echo is recoverable here. No live tool or metered AI replay.
    if(goal.tasks.some(t=>t.command!=='echo'))throw Error('checkpoint supports pure echo only');
    const key=JSON.stringify([scope.space,scope.principal,goal.sessionId,goal.goalId]);
    const dependencies=new Map(goal.tasks.map(t=>[t.id,Object.freeze([...t.deps])]));
    const binding=await digest(JSON.stringify([scope.space,scope.principal,scope.permissionRevision,goal]));
    const raw=await port.load(key).catch(()=>{throw Error('checkpoint read unavailable');});
    const row=raw===null?Object.freeze({version:0,binding,done:Object.freeze([] as string[]),pending:Object.freeze([] as string[])}):validate(raw,binding,goal.tasks);
    if(row.pending.length)throw Error('checkpoint pending reconciliation');
    return new GoalJournal(port,key,row,dependencies);
  }
  static async reopenPending(port:CheckpointPort,goal:Goal,scope:Scope){
    if(goal.tasks.some(t=>t.command!=='echo'))throw Error('checkpoint supports pure echo only');
    const key=JSON.stringify([scope.space,scope.principal,goal.sessionId,goal.goalId]);
    const dependencies=new Map(goal.tasks.map(t=>[t.id,Object.freeze([...t.deps])]));
    const binding=await digest(JSON.stringify([scope.space,scope.principal,scope.permissionRevision,goal]));
    const raw=await port.load(key).catch(()=>{throw Error('checkpoint read unavailable');});
    if(raw===null)throw Error('checkpoint pending state absent');
    const row=validate(raw,binding,goal.tasks);
    if(!row.pending.length)throw Error('checkpoint has no pending reconciliation');
    return new GoalJournal(port,key,row,dependencies);
  }
  get done(){return this.row.done;}
  get pending(){return this.row.pending;}
  private assertWritable(){
    if(this.blocked)throw Error("checkpoint requires reconciliation");
    if(this.busy)throw Error("checkpoint write in progress");
  }
  private async save(done:readonly string[],pending:readonly string[]){
    this.assertWritable();
    if(this.row.version>=2147483646)throw Error("checkpoint version exhausted");
    const next=Object.freeze({version:this.row.version+1,binding:this.row.binding,done:Object.freeze([...done]),pending:Object.freeze([...pending])});
    this.busy=true;
    try{
      let saved:boolean;
      try{saved=await this.port.compareAndSet(this.key,this.row.version,next);}catch{this.blocked=true;throw Error('checkpoint write uncertain; reconcile before retry');}
      if(saved!==true){this.blocked=true;throw Error('checkpoint revision conflict');}
      try{
        const raw=await this.port.load(this.key);
        if(!plainDataRecord(raw)||Object.keys(raw).length!==4||raw.version!==next.version||raw.binding!==next.binding||!idList(raw.done)||!idList(raw.pending)||JSON.stringify(raw.done)!==JSON.stringify(next.done)||JSON.stringify(raw.pending)!==JSON.stringify(next.pending))throw Error();
      }catch{this.blocked=true;throw Error('checkpoint readback uncertain; reconcile before retry');}
      this.row=next;
    }finally{this.busy=false;}
  }
  async begin(ids:readonly string[]){
    this.assertWritable();
    const done=new Set(this.row.done);
    if(!idList(ids)||this.row.pending.length||!ids.length||ids.some(id=>done.has(id)||!this.dependencies.has(id)||this.dependencies.get(id)!.some(d=>!done.has(d))))throw Error('checkpoint invalid batch');
    await this.save(this.row.done,ids);
  }
  async finish(verified:readonly string[]){
    this.assertWritable();
    if(!idList(verified)||!this.row.pending.length||verified.some(id=>!this.row.pending.includes(id)))throw Error('checkpoint invalid completion');
    await this.save([...this.row.done,...verified],[]);
  }
}

// Offline reservation only. Reuse the journal CAS contract, with a distinct key
// namespace. Trusted host must provide a stable action ID and current preflight
// records. No external side effects, no approval consumption or execution grant.
const reservationResult=(status:'RESERVED_OFFLINE'|'ALREADY_RESERVED'|'HOLD')=>Object.freeze({status,mayExecute:false as const});
async function reservationIdentity(action:unknown,context:unknown,now:number){
  if(!plainDataRecord(action)||!plainDataRecord(context)||!plainDataRecord(context.scope)||!plainDataRecord(context.consent)||!plainDataRecord(context.approval)||!denseDataArray(context.grants,2048)||!context.grants.every(plainDataRecord))return null;
  const a=Object.freeze({...action}),s=Object.freeze({...context.scope});
  const c={...context,scope:s,grants:context.grants.map(g=>Object.freeze({...g})),consent:Object.freeze({...context.consent}),approval:Object.freeze({...context.approval})};
  if((await reviewAction(a,c,now)).status!=='PREVIEW_ONLY')return null;
  // Session and permission revision are bound in the digest, but cannot reset the stable operation key.
  const key=JSON.stringify(['offline-preview-reservation-v1',s.space,s.principal,s.account,a.id]);
  return {key,binding:c.approval.binding as string};
}
function matchesReservation(raw:unknown,binding:string){
  return plainDataRecord(raw)&&Object.keys(raw).length===4&&raw.version===1&&raw.binding===binding&&idList(raw.done)&&raw.done.length===0&&idList(raw.pending)&&raw.pending.length===1&&raw.pending[0]==='reserved';
}
export async function reservePreview(port:CheckpointPort,action:unknown,context:unknown,now:number){
  try{
    const identity=await reservationIdentity(action,context,now);
    if(!identity)return reservationResult('HOLD');
    const {key,binding}=identity,raw=await port.load(key);
    if(raw!==null)return reservationResult(matchesReservation(raw,binding)?'ALREADY_RESERVED':'HOLD');
    const row=Object.freeze({version:1,binding,done:Object.freeze([] as string[]),pending:Object.freeze(['reserved'])});
    // Lost response or conflict: HOLD; never retry within this operation.
    if(await port.compareAndSet(key,0,row)!==true)return reservationResult('HOLD');
    return reservationResult(matchesReservation(await port.load(key),binding)?'RESERVED_OFFLINE':'HOLD');
  }catch{return reservationResult('HOLD');}
}
export async function inspectPreviewReservation(port:CheckpointPort,action:unknown,context:unknown,now:number){
  try{
    const identity=await reservationIdentity(action,context,now);
    if(!identity)return reservationResult('HOLD');
    const raw=await port.load(identity.key);
    // Absence is not proof that an uncertain external action did not occur.
    return reservationResult(matchesReservation(raw,identity.binding)?'ALREADY_RESERVED':'HOLD');
  }catch{return reservationResult('HOLD');}
}
