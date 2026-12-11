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
