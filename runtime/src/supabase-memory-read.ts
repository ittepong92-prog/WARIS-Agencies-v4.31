import type {MemoryReadQuery} from './identity.js';
import type {AuthorizedMemoryRead} from './scoped-memory-adapter.js';
type SupabaseResponse=Readonly<{ok:boolean;status:number;headers:Readonly<{get:(name:string)=>string|null}>;json:()=>Promise<unknown>}>;
export type SupabaseRestTransport=(url:string,init:Readonly<{method:'GET';headers:Readonly<Record<string,string>>;signal:AbortSignal}>)=>Promise<SupabaseResponse>;
export type SupabaseAccessToken=(principal:string,sessionId:string)=>Promise<string|null>;
export type SupabaseMemoryConfig=Readonly<{url:string;publishableKey:string;getAccessToken:SupabaseAccessToken;transport:SupabaseRestTransport}>;
function decodeBase64Url(value:string):string{const normalized=value.replace(/-/g,'+').replace(/_/g,'/');const binary=atob(normalized+'='.repeat((4-normalized.length%4)%4));return new TextDecoder().decode(Uint8Array.from(binary,c=>c.charCodeAt(0)));}
function publishableKey(value:string):boolean{
 if(value.startsWith('sb_publishable_'))return value.length>=20&&value.length<=512;
 const parts=value.split('.');
 if(parts.length!==3||parts.some(p=>!p))return false;
 try{const payload=JSON.parse(decodeBase64Url(parts[1] as string)) as unknown;return typeof payload==='object'&&payload!==null&&!Array.isArray(payload)&&Reflect.get(payload,'role')==='anon';}catch{return false;}
}
function bearer(value:unknown):value is string{return typeof value==='string'&&value.length>=20&&value.length<=16384&&!/[\r\n\s]/.test(value);}
export function createSupabaseMemoryRead(config:SupabaseMemoryConfig):AuthorizedMemoryRead{
 let base:URL;try{base=new URL(config.url);}catch{throw Error('invalid Supabase URL');}
 if(base.protocol!=='https:'||base.username||base.password||base.search||base.hash||base.pathname!=='/'||!publishableKey(config.publishableKey)||typeof config.getAccessToken!=='function'||typeof config.transport!=='function')throw Error('invalid Supabase memory configuration');
 const endpoint=base.origin+'/rest/v1/waris_memory_read';
 return async(query:MemoryReadQuery,signal:AbortSignal)=>{
  if(signal.aborted)throw Error('memory read cancelled');
  if(!query||typeof query.space!=='string'||!query.space||typeof query.principal!=='string'||!query.principal||typeof query.sessionId!=='string'||!query.sessionId||typeof query.id!=='string'||!query.id||!Number.isSafeInteger(query.revision)||query.revision<1)throw Error('invalid memory query');
  const accessToken=await config.getAccessToken(query.principal,query.sessionId);
  if(!bearer(accessToken)||accessToken===config.publishableKey)throw Error('authenticated Supabase session unavailable');
  const fields='space,record_id,revision,memory_slot,status,evidence_state,content,source,valid_from,valid_to,expires_at';
  const filters='?select='+fields+'&space=eq.'+encodeURIComponent(query.space)+'&record_id=eq.'+encodeURIComponent(query.id)+'&revision=eq.'+query.revision+'&memory_slot=eq.M5&status=eq.VERIFIED&evidence_state=eq.SUPPORTED&or=(session_id.is.null,session_id.eq.'+encodeURIComponent(query.sessionId)+')&limit=2';
  let response:SupabaseResponse;
  try{response=await config.transport(endpoint+filters,{method:'GET',signal,headers:{apikey:config.publishableKey,authorization:'Bearer '+accessToken,accept:'application/json'}});}catch{throw Error('Supabase memory transport failed');}
  if(signal.aborted)throw Error('memory read cancelled');
  if(!response.ok)throw Error('Supabase memory read denied ('+response.status+')');
  if(!(response.headers.get('content-type')??'').toLowerCase().includes('application/json'))throw Error('invalid Supabase memory response');
  const rows=await response.json();if(!Array.isArray(rows))throw Error('invalid Supabase memory response');return rows;
 };
}
