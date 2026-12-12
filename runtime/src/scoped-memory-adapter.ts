import type {MemoryReadQuery,MemoryReadDependencies} from './identity.js';
import {plainDataRecord} from './contract.js';
// The trusted read port must enforce principal/session authorization in storage before returning rows.
export type AuthorizedMemoryRead=(query:MemoryReadQuery,signal:AbortSignal)=>Promise<unknown>;
function timestamp(v:unknown):number {
 if(typeof v!=='string')throw Error('invalid memory timestamp');
 const n=Date.parse(v);
 if(!Number.isFinite(n)||n<0)throw Error('invalid memory timestamp');
 return Math.floor(n/1000);
}
function optionalTimestamp(v:unknown):number|null{return v===null?null:timestamp(v);}
export function createScopedMemoryLoader(read:AuthorizedMemoryRead):MemoryReadDependencies['loadMemory'] {
 return async(query,signal)=>{
  if(signal.aborted)throw Error('memory read cancelled');
  const rows=await read(query,signal);
  if(signal.aborted||!Array.isArray(rows)||rows.length!==1)throw Error('memory unavailable');
  const row:unknown=rows[0];
  if(!plainDataRecord(row)||row.space!==query.space||row.record_id!==query.id||row.revision!==query.revision||row.memory_slot!=='M5'||row.status!=='VERIFIED'||row.evidence_state!=='SUPPORTED'||!plainDataRecord(row.source)||typeof row.source.url!=='string'||!row.source.url.startsWith('https://')||row.source.url.length>256||!plainDataRecord(row.content))throw Error('memory unavailable');
  const text=JSON.stringify(row.content);
  if(!text||text.length>65536)throw Error('memory content unavailable');
  return Object.freeze({space:query.space,id:query.id,revision:query.revision,principal:query.principal,permissionRevision:query.permissionRevision,memorySlot:'M5',status:'VERIFIED',evidenceState:'SUPPORTED',text,sourceVersion:row.source.url,validFrom:timestamp(row.valid_from),validTo:optionalTimestamp(row.valid_to),expiresAt:optionalTimestamp(row.expires_at)});
 };
}
