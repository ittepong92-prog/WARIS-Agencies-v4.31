import test from 'node:test';
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {createSupabaseRuntime} from '../dist/supabase-runtime.js';
const user='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const sid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const record='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const space='project-one';
const now=Math.floor(Date.now()/1000);
const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({iss:'https://example.supabase.co/auth/v1',aud:'authenticated',sub:user,session_id:sid,role:'authenticated',exp:now+600})).toString('base64url')+'.test-signature';
const memory={space,record_id:record,revision:5,memory_slot:'M5',status:'VERIFIED',evidence_state:'SUPPORTED',content:{fact:'verified memory'},source:{url:'https://github.com/example/repo/commit/abc'},valid_from:new Date((now-60)*1000).toISOString(),valid_to:null,expires_at:null};
const ok=body=>({ok:true,status:200,headers:{get:()=> 'application/json; charset=utf-8'},json:async()=>body});
function runtime(overrides={}){
 const calls=[];
 const transport=async(url,init)=>{calls.push({url,init});
  if(url.endsWith('/auth/v1/user'))return ok({id:user});
  if(url.endsWith('/rpc/waris_session_is_active'))return ok(true);
  if(url.includes('/waris_access_self'))return ok([{space,session_id:null,can_read:true,valid_from:new Date((now-60)*1000).toISOString(),valid_to:null,revoked_at:null}]);
  if(url.includes('/waris_policy_read'))return ok([{space,revision:1,action:'memory.read',resource_ref:'memory:'+record,effect:'ALLOW',valid_from:new Date((now-60)*1000).toISOString(),valid_to:null,enabled:true}]);
  if(url.includes('/waris_memory_read'))return ok([memory]);
  return {ok:false,status:404,headers:{get:()=> 'application/json'},json:async()=>({})};
 };
 return {calls,instance:createSupabaseRuntime({url:'https://example.supabase.co',publishableKey:'sb_publishable_test_key_123456',transport,now:()=>now,skills:[],capacity:1,aiBudget:0,...overrides})};
}
test('verifies Supabase user, active session, scoped policy and exact M5 read end to end',async()=>{
 const {calls,instance}=runtime();
 const claims=await instance.dependencies.verify(token);
 assert.equal(claims.sub,user);assert.equal(claims.sid,sid);
 const session=await instance.dependencies.readSession(user,sid,space);
 assert.equal(session.active,true);assert.equal(session.rules.length,1);assert.equal(session.rules[0].command,'memory.read');
 const result=await instance.loadMemory({space,principal:user,sessionId:sid,permissionRevision:session.permissionRevision,id:record,revision:5},new AbortController().signal);
 assert.equal(result.memorySlot,'M5');assert.equal(result.text,JSON.stringify(memory.content));assert.equal(result.sourceVersion,memory.source.url);
 assert.ok(calls.some(c=>c.url.endsWith('/rpc/waris_session_is_active')));
 assert.ok(calls.some(c=>c.url.includes('/waris_policy_read')));
 assert.ok(calls.some(c=>c.url.includes('/waris_memory_read')));
 assert.ok(calls.every(c=>c.init.headers.apikey==='sb_publishable_test_key_123456'));
});
test('rejects token when Auth user endpoint disagrees with verified subject',async()=>{
 const {instance}=runtime({transport:async(url)=>url.endsWith('/auth/v1/user')?ok({id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd'}):ok(true)});
 assert.equal(await instance.dependencies.verify(token),null);
});
test('rejects revoked session before reading policies',async()=>{
 const {instance}=runtime({transport:async(url)=>url.endsWith('/auth/v1/user')?ok({id:user}):url.endsWith('/rpc/waris_session_is_active')?ok(false):ok([])});
 await instance.dependencies.verify(token);
 await assert.rejects(instance.dependencies.readSession(user,sid,space),/revoked/);
});
test('rejects a user without active project membership',async()=>{
 const {instance}=runtime({transport:async(url)=>url.endsWith('/auth/v1/user')?ok({id:user}):url.endsWith('/rpc/waris_session_is_active')?ok(true):url.includes('/waris_access_self')?ok([]):ok([])});
 await instance.dependencies.verify(token);
 await assert.rejects(instance.dependencies.readSession(user,sid,space),/project access denied/);
});
test('fails closed on malformed authorization policy rows',async()=>{
 const {instance}=runtime({transport:async(url)=>url.endsWith('/auth/v1/user')?ok({id:user}):url.endsWith('/rpc/waris_session_is_active')?ok(true):url.includes('/waris_policy_read')?ok([{space,revision:1,action:'memory.read',resource_ref:'memory:'+record,effect:'INVALID',valid_from:new Date((now-60)*1000).toISOString(),valid_to:null,enabled:true}]):ok([{space,session_id:null,can_read:true,valid_from:new Date((now-60)*1000).toISOString(),valid_to:null,revoked_at:null}])});
 await instance.dependencies.verify(token);
 await assert.rejects(instance.dependencies.readSession(user,sid,space),/invalid Supabase policy row/);
});
