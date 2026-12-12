import type {IdentityDependencies,MemoryReadDependencies} from './identity.js';
import {createScopedMemoryLoader} from './scoped-memory-adapter.js';
import {createSupabaseMemoryRead} from './supabase-memory-read.js';

type HttpResponse=Readonly<{ok:boolean;status:number;headers:Readonly<{get:(name:string)=>string|null}>;json:()=>Promise<unknown>}>;
type HttpRequest=Readonly<{method:'GET'|'POST';headers:Readonly<Record<string,string>>;signal?:AbortSignal;body?:string}>;
export type SupabaseRuntimeTransport=(url:string,init:HttpRequest)=>Promise<HttpResponse>;
type Claims=Readonly<{iss:string;aud:string;sub:string;session_id:string;exp:number;nbf?:number;role:string}>;
export type SupabaseRuntimeConfig=Readonly<{
 url:string;publishableKey:string;transport:SupabaseRuntimeTransport;now:()=>number;
 skills:IdentityDependencies['skills'];capacity:number;aiBudget:number;
 readSkill?:IdentityDependencies['readSkill'];skillClock?:IdentityDependencies['skillClock'];
 checkpoint?:IdentityDependencies['checkpoint'];knowledge?:IdentityDependencies['knowledge'];knowledgeClock?:IdentityDependencies['knowledgeClock'];
}>;
function decodeBase64Url(value:string):string{const normalized=value.replace(/-/g,'+').replace(/_/g,'/');const binary=atob(normalized+'='.repeat((4-normalized.length%4)%4));return new TextDecoder().decode(Uint8Array.from(binary,c=>c.charCodeAt(0)));}
async function sha256(value:string):Promise<string>{const digest=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');}
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const bearer=(v:unknown):v is string=>typeof v==='string'&&v.length>=20&&v.length<=16384&&!/[\r\n\s]/.test(v);
function decode(token:string):Claims|null{
 const p=token.split('.');if(p.length!==3||!p[1])return null;
 try{const c=JSON.parse(decodeBase64Url(p[1])) as unknown;
  if(typeof c!=='object'||c===null||Array.isArray(c))return null;
  const x=c as Record<string,unknown>;
  if(typeof x.iss!=='string'||x.aud!=='authenticated'||!uuid(x.sub)||!uuid(x.session_id)||x.role!=='authenticated'||!Number.isSafeInteger(x.exp)||typeof x.exp!=='number')return null;
  if(x.nbf!==undefined&&(!Number.isSafeInteger(x.nbf)||typeof x.nbf!=='number'))return null;
  return {iss:x.iss,aud:'authenticated',sub:x.sub,session_id:x.session_id,exp:x.exp,role:'authenticated',...(typeof x.nbf==='number'?{nbf:x.nbf}:{})};
 }catch{return null;}
}
function publishableKey(v:string):boolean{
 if(v.startsWith('sb_publishable_'))return v.length>=20&&v.length<=512;
 const p=v.split('.');if(p.length!==3)return false;
 try{const c=JSON.parse(decodeBase64Url(p[1] as string)) as unknown;return typeof c==='object'&&c!==null&&!Array.isArray(c)&&Reflect.get(c,'role')==='anon';}catch{return false;}
}
function validRows(v:unknown):v is Record<string,unknown>[] {return Array.isArray(v)&&v.length<=2048&&v.every(x=>typeof x==='object'&&x!==null&&!Array.isArray(x));}
export function createSupabaseRuntime(config:SupabaseRuntimeConfig):Readonly<{dependencies:MemoryReadDependencies;loadMemory:MemoryReadDependencies['loadMemory']}>{
 let base:URL;try{base=new URL(config.url);}catch{throw Error('invalid Supabase URL');}
 if(base.protocol!=='https:'||base.username||base.password||base.search||base.hash||base.pathname!=='/'||!publishableKey(config.publishableKey)||typeof config.transport!=='function'||typeof config.now!=='function')throw Error('invalid Supabase runtime configuration');
 const origin=base.origin,cache=new Map<string,{token:string;expires:number}>();
 const key=(sub:string,sid:string)=>sub+':'+sid;
 const send=async(path:string,method:'GET'|'POST',token:string,body?:string):Promise<unknown>=>{
  const response=await config.transport(origin+path,{method,headers:{apikey:config.publishableKey,authorization:'Bearer '+token,accept:'application/json',...(method==='POST'?{'content-type':'application/json'}:{})},...(body===undefined?{}:{body})});
  if(!response.ok)throw Error('Supabase request denied ('+response.status+')');
  if(!(response.headers.get('content-type')??'').toLowerCase().includes('application/json'))throw Error('invalid Supabase response');
  return response.json();
 };
 const getToken=async(sub:string,sid:string):Promise<string>=>{
  const entry=cache.get(key(sub,sid));if(!entry||entry.expires<=config.now()){cache.delete(key(sub,sid));throw Error('Supabase session token unavailable');}return entry.token;
 };
 const verify=async(credential:string):Promise<unknown>=>{
  if(!bearer(credential)||credential===config.publishableKey)return null;
  const c=decode(credential);if(!c||c.iss!==origin+'/auth/v1'||c.exp<=config.now()||(c.nbf!==undefined&&c.nbf>config.now()))return null;
  try{
   const user=await send('/auth/v1/user','GET',credential);
   if(typeof user!=='object'||user===null||Array.isArray(user)||Reflect.get(user,'id')!==c.sub)return null;
   cache.set(key(c.sub,c.session_id),{token:credential,expires:c.exp});
   while(cache.size>500)cache.delete(cache.keys().next().value as string);
   return {iss:c.iss,aud:c.aud,sub:c.sub,sid:c.session_id,exp:c.exp,...(c.nbf===undefined?{}:{nbf:c.nbf})};
  }catch{return null;}
 };
 const readSession=async(principal:string,sessionId:string,space:string):Promise<unknown>=>{
  if(!uuid(principal)||!uuid(sessionId)||typeof space!=='string'||!space||space.length>128)throw Error('invalid session query');
  const token=await getToken(principal,sessionId);
  const active=await send('/rest/v1/rpc/waris_session_is_active','POST',token,'{}');
  if(active!==true)throw Error('Supabase session revoked');
  const enc=encodeURIComponent;
  const access=await send('/rest/v1/waris_access_self?select=space,session_id,can_read,valid_from,valid_to,revoked_at&space=eq.'+enc(space)+'&can_read=eq.true&revoked_at=is.null&or=(session_id.is.null,session_id.eq.'+enc(sessionId)+')','GET',token);
  if(!validRows(access)||!access.some(a=>a.space===space&&a.can_read===true&&a.revoked_at===null&&typeof a.valid_from==='string'&&Date.parse(a.valid_from)<=config.now()*1000&&(a.valid_to===null||(typeof a.valid_to==='string'&&Date.parse(a.valid_to)>config.now()*1000))&&(a.session_id===null||a.session_id===sessionId)))throw Error('Supabase project access denied');
  const rows=await send('/rest/v1/waris_policy_read?select=space,revision,action,resource_ref,effect,valid_from,valid_to,enabled&space=eq.'+enc(space)+'&enabled=eq.true&order=revision.asc,action.asc,resource_ref.asc,effect.asc','GET',token);
  if(!validRows(rows))throw Error('invalid Supabase policy response');
  if(!rows.every(x=>x.space===space&&x.enabled===true&&typeof x.action==='string'&&x.action.length>0&&typeof x.resource_ref==='string'&&x.resource_ref.length>0&&Number.isSafeInteger(x.revision)&&typeof x.effect==='string'&&['ALLOW','HOLD','DENY'].includes(x.effect)&&typeof x.valid_from==='string'&&Number.isFinite(Date.parse(x.valid_from))&&Date.parse(x.valid_from)<=config.now()*1000&&(x.valid_to===null||(typeof x.valid_to==='string'&&Number.isFinite(Date.parse(x.valid_to))&&Date.parse(x.valid_to)>config.now()*1000))))throw Error('invalid Supabase policy row');
  const rules=rows.map(x=>({principal,space,command:x.action as string,resource:x.resource_ref as string,revision:x.revision as number,effect:x.effect as 'ALLOW'|'HOLD'|'DENY'}));
  const permissionRevision=await sha256(JSON.stringify(rules));
  return {principal,sessionId,space,active:true,permissionRevision,rules};
 };
 const dependencies:MemoryReadDependencies={
  verify,readSession,issuer:origin+'/auth/v1',audience:'authenticated',now:config.now,
  skills:config.skills,capacity:config.capacity,aiBudget:config.aiBudget,
  loadMemory:async(query,signal)=>memoryLoader(query,signal),
  ...(config.readSkill?{readSkill:config.readSkill}:{}),...(config.skillClock?{skillClock:config.skillClock}:{}),
  ...(config.checkpoint?{checkpoint:config.checkpoint}:{}),...(config.knowledge?{knowledge:config.knowledge}:{}),...(config.knowledgeClock?{knowledgeClock:config.knowledgeClock}:{})
 };
 const memoryRead=createSupabaseMemoryRead({url:origin,publishableKey:config.publishableKey,getAccessToken:getToken,transport:async(url,init)=>config.transport(url,init)});
 const memoryLoader=createScopedMemoryLoader(memoryRead);
 return Object.freeze({dependencies,loadMemory:dependencies.loadMemory});
}
