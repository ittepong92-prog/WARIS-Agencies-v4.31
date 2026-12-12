import {plainDataRecord,denseDataArray,type Task} from './contract.js';
export type Effect='ALLOW'|'HOLD'|'DENY';
export type Rule=Readonly<{principal:string;space:string;command:string;effect:Effect}>;
// Context must be supplied by a trusted host, never from task input.
export type TrustedContext=Readonly<{principal:string;space:string;rules:readonly Rule[]}>;
export function decide(task:Task,ctx:TrustedContext):Effect {
  if (!ctx.principal||ctx.space!==task.space) return 'DENY';
  const effects=ctx.rules.filter(r=>r.principal===ctx.principal&&r.space===task.space&&r.command===task.command).map(r=>r.effect);
  if (!effects.length||effects.some(e=>e!=='ALLOW'&&e!=='HOLD'&&e!=='DENY')||effects.includes('DENY')) return 'DENY';
  return effects.includes('HOLD')?'HOLD':'ALLOW';
}

// Offline approval preflight. This does not grant execution authority or consume a receipt.
// Only the trusted host may supply scope, grants, consent and the reviewed receipt.
const risks=Object.freeze({'echo':'READ_LOW','skill.read':'READ_SENSITIVE','knowledge.search':'READ_SENSITIVE','ai.mock':'METERED_FIXTURE','memory.correct':'WRITE_REVERSIBLE'} as const);
export function actionRisk(command:unknown){return typeof command==='string'&&Object.hasOwn(risks,command)?risks[command as keyof typeof risks]:null;}
const token=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v);
const integer=(v:unknown,min=0):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min;
const scopeKeys=['principal','space','account','sessionId','permissionRevision'] as const;
const actionKeys=['id','command','resource','revision','purpose','args'] as const;
const matchKeys=['command','resource','revision','purpose'] as const;
const exact=(r:Record<string,unknown>,keys:readonly string[])=>Object.keys(r).length===keys.length&&keys.every(k=>Object.hasOwn(r,k));
function scopeOf(v:unknown){
  if(!plainDataRecord(v)||!exact(v,scopeKeys)||!scopeKeys.every(k=>token(v[k])))return null;
  return Object.freeze(Object.fromEntries(scopeKeys.map(k=>[k,v[k]])));
}
function actionOf(v:unknown){
  if(!plainDataRecord(v)||!exact(v,actionKeys)||!['id','command','resource','purpose'].every(k=>token(v[k]))||!integer(v.revision,1)||typeof v.args!=='string'||v.args.length>8192)return null;
  return Object.freeze(Object.fromEntries(actionKeys.map(k=>[k,v[k]])));
}
async function digest(a:Record<string,unknown>,s:Record<string,unknown>){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['waris-action-preview-v1',scopeKeys.map(k=>s[k]),actionKeys.map(k=>a[k])])));
  return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
export async function actionBinding(action:unknown,scope:unknown){const a=actionOf(action),s=scopeOf(scope);return a&&s?digest(a,s):null;}
function matchesScope(r:Record<string,unknown>,s:Record<string,unknown>){return scopeKeys.every(k=>r[k]===s[k]);}
function matchesAction(r:Record<string,unknown>,a:Record<string,unknown>){return matchKeys.every(k=>r[k]===a[k]);}
const deny=()=>({status:'DENY' as const,mayExecute:false as const});
const hold=()=>({status:'HOLD' as const,mayExecute:false as const});
function granted(grants:unknown,a:Record<string,unknown>,s:Record<string,unknown>,now:number){
  if(!denseDataArray(grants,2048)||!grants.every(plainDataRecord))return false;
  const relevant=grants.filter(r=>matchesScope(r,s)&&matchesAction(r,a));
  return relevant.length>0&&relevant.every(r=>r.effect==='ALLOW'&&integer(r.expiresAt)&&r.expiresAt>now);
}
function consented(c:unknown,a:Record<string,unknown>,s:Record<string,unknown>,now:number){
  return plainDataRecord(c)&&matchesScope(c,s)&&matchesAction(c,a)&&c.active===true&&integer(c.expiresAt)&&c.expiresAt>now;
}
export async function reviewAction(action:unknown,context:unknown,now:number){
  const a=actionOf(action);
  if(!a||!plainDataRecord(context)||!exact(context,['scope','grants','consent','approval'])||!integer(now))return deny();
  const s=scopeOf(context.scope);if(!s)return deny();
  const risk=actionRisk(a.command);if(!risk)return hold();
  if(!granted(context.grants,a,s,now)||!consented(context.consent,a,s,now))return deny();
  const receipt=context.approval;
  if(!plainDataRecord(receipt)||!matchesScope(receipt,s)||receipt.decision!=='APPROVED'||receipt.human!==true||receipt.consumed!==false||!integer(receipt.expiresAt)||receipt.expiresAt<=now||typeof receipt.binding!=='string')return hold();
  const binding=receipt.binding;
  if(binding!==await digest(a,s))return hold();
  return Object.freeze({status:'PREVIEW_ONLY' as const,risk,mayExecute:false as const});
}
