export type SnapshotKey=Readonly<{space:string;principal:string;revision:string;resource:string;permissionRevision:string}>;
type Snapshot=string|number|boolean|null;
type Entry={promise:Promise<Snapshot>;expires:number;pending:boolean};
// Ephemeral, already-authorized read memoization. Not a durable store or permission gate.
export class SnapshotCache {
  private entries=new Map<string,Entry>();
  constructor(private readonly clock:()=>number=()=>performance.now()){}
  read(k:SnapshotKey,ttlMs:number,load:()=>Promise<Snapshot>):Promise<Snapshot>{
    const fields=[k.space,k.principal,k.revision,k.resource,k.permissionRevision];
    if(fields.some(v=>typeof v!=='string'||!v||v.length>256)||!Number.isFinite(ttlMs)||ttlMs<=0||ttlMs>300000)return Promise.reject(Error('invalid snapshot key or ttl'));
    const now=this.clock();const key=JSON.stringify([...fields,ttlMs]);
    for(const [id,e] of this.entries)if(!e.pending&&e.expires<=now)this.entries.delete(id);
    const old=this.entries.get(key);if(old)return old.promise;
    if(this.entries.size>=128)return Promise.reject(Error('cache capacity'));
    const entry:Entry={promise:Promise.resolve(null),expires:0,pending:true};
    entry.promise=Promise.resolve().then(load).then(value=>{
      if(value!==null&&typeof value!=='string'&&typeof value!=='number'&&typeof value!=='boolean')throw Error('invalid snapshot');
      if(typeof value==='string'&&value.length>65536)throw Error('snapshot too large');
      if(typeof value==='number'&&!Number.isFinite(value))throw Error('invalid number');
      entry.pending=false;entry.expires=this.clock()+ttlMs;return value;
    }).catch((err:unknown)=>{this.entries.delete(key);throw err;});
    this.entries.set(key,entry);return entry.promise;
  }
}

// Restricted read port: the trusted host binds parameters, enforces access, and maps storage fields.
// Offline fixtures only. No privileged client, raw SQL interpolation, or production connection.
import {plainDataRecord,type Task} from './contract.js';
export type SkillQuery=Readonly<{space:string;principal:string;permissionRevision:string;id:string;revision:number}>;
export type SkillLoader=(query:SkillQuery,signal:AbortSignal)=>Promise<unknown>;
type SkillReceipt=Readonly<{markdown:string;sourceVersion:string;validFrom:number;validTo:number|null;expiresAt:number|null}>;
const epoch=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
function validReceipt(r:SkillReceipt,now:number){return epoch(now)&&r.validFrom<=now&&(r.validTo===null||now<r.validTo)&&(r.expiresAt===null||now<r.expiresAt);}
function toReceipt(raw:unknown,q:SkillQuery):SkillReceipt|null{
  if(!plainDataRecord(raw)||raw.space!==q.space||raw.id!==q.id||raw.revision!==q.revision||raw.memorySlot!=='M4'||raw.recordKind!=='SKILL'||raw.status!=='REUSABLE'||raw.evidenceState!=='SUPPORTED')return null;
  const {markdown,sourceVersion,validFrom,validTo,expiresAt}=raw;
  if(typeof markdown!=='string'||!markdown.trim()||markdown.length>65536||typeof sourceVersion!=='string'||!sourceVersion.trim()||sourceVersion.length>256||!epoch(validFrom)||(validTo!==null&&(!epoch(validTo)||validTo<=validFrom))||(expiresAt!==null&&!epoch(expiresAt)))return null;
  return Object.freeze({markdown,sourceVersion,validFrom,validTo,expiresAt});
}
async function boundedRead(load:SkillLoader,query:SkillQuery,timeoutMs:number):Promise<unknown>{
  const controller=new AbortController();
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([Promise.resolve().then(()=>load(query,controller.signal)),new Promise<never>((_resolve,reject)=>{timer=setTimeout(()=>{reject(Error('skill read timeout'));controller.abort();},timeoutMs);})]);}
  finally{if(timer!==undefined)clearTimeout(timer);}
}
export class ScopedSkillReader {
  private readonly cache:SnapshotCache;
  private readonly scope:Readonly<Pick<SkillQuery,'space'|'principal'|'permissionRevision'>>;
  constructor(scope:Pick<SkillQuery,'space'|'principal'|'permissionRevision'>,private readonly load:SkillLoader,private readonly clock:()=>number=Date.now){this.scope=Object.freeze({...scope});this.cache=new SnapshotCache(clock);}
  async read(task:Task):Promise<SkillReceipt|null>{
    if(task.space!==this.scope.space||task.command!=='skill.read'||!Number.isSafeInteger(task.timeoutMs)||task.timeoutMs<1||task.timeoutMs>180000)return null;
    const match=/^([A-Za-z0-9_.:-]{1,128})@([1-9][0-9]{0,9})$/.exec(task.input);
    if(!match||Number(match[2])>2147483647)return null;
    const query=Object.freeze({...this.scope,id:match[1]!,revision:Number(match[2])});
    const value=await this.cache.read({...this.scope,resource:query.id+':'+task.timeoutMs,revision:String(query.revision)},300000,async()=>{
      const receipt=toReceipt(await boundedRead(this.load,query,task.timeoutMs),query);
      if(!receipt||!validReceipt(receipt,this.clock()))return null;
      return JSON.stringify(receipt);
    });
    if(typeof value!=='string')return null;
    const receipt=JSON.parse(value) as SkillReceipt;
    return validReceipt(receipt,this.clock())?Object.freeze(receipt):null;
  }
}

 
// Trusted storage port only: the host must authorize each operation and implement atomic CAS.
export type CheckpointRecord=Readonly<{space:string;principal:string;permissionRevision:string;id:string;revision:number;slot:'M5'|'M6';text:string}>;
export type CheckpointPort=Readonly<{compareAndAppend:(record:CheckpointRecord,expectedRevision:number)=>Promise<boolean>;readExact:(record:CheckpointRecord)=>Promise<unknown>}>;
export async function persistCheckpoint(record:CheckpointRecord,expectedRevision:number,port:CheckpointPort):Promise<Readonly<{status:'VERIFIED'|'HOLD'}>>{
  const hold={status:'HOLD'} as const;
  if(!plainDataRecord(record)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||!Number.isSafeInteger(record.revision)||record.revision!==expectedRevision+1||!['M5','M6'].includes(record.slot)||typeof record.text!=='string'||!record.text.trim()||record.text.length>65536)return hold;
  if([record.space,record.principal,record.permissionRevision,record.id].some(v=>typeof v!=='string'||!v||v.length>128))return hold;
  const snapshot=Object.freeze({space:record.space,principal:record.principal,permissionRevision:record.permissionRevision,id:record.id,revision:record.revision,slot:record.slot,text:record.text});
  try{await port.compareAndAppend(snapshot,expectedRevision);}catch{/* uncertain outcome: reconcile, never replay */}
  try{
    const actual=await port.readExact(snapshot);
    if(!plainDataRecord(actual)||!Object.entries(snapshot).every(([k,v])=>actual[k]===v))return hold;
    return {status:'VERIFIED'};
  }catch{return hold;}
}
