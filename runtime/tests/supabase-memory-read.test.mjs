import test from 'node:test';
import assert from 'node:assert/strict';
import {createSupabaseMemoryRead} from '../dist/supabase-memory-read.js';
const query={space:'project-one',principal:'user-one',sessionId:'11111111-1111-4111-8111-111111111111',permissionRevision:'r1',id:'22222222-2222-4222-8222-222222222222',revision:5};
const anonKey='eyJhbGciOiJub25lIn0.eyJyb2xlIjoiYW5vbiJ9.signature';
const userJwt='eyJhbGciOiJub25lIn0.eyJzdWIiOiJ1c2VyLW9uZSIsInJvbGUiOiJhdXRoZW50aWNhdGVkIn0.signature';
const response=(body,status=200)=>({ok:status>=200&&status<300,status,headers:{get:n=>n==='content-type'?'application/json; charset=utf-8':null},json:async()=>body});
test('read uses caller JWT, publishable key, RLS-protected public view and exact session filters',async()=>{
 let request;
 const read=createSupabaseMemoryRead({url:'https://example.supabase.co',publishableKey:anonKey,getAccessToken:async(p,s)=>{assert.equal(p,query.principal);assert.equal(s,query.sessionId);return userJwt;},transport:async(url,init)=>{request={url,init};return response([]);}});
 assert.deepEqual(await read(query,new AbortController().signal),[]);
 assert.equal(request.init.method,'GET');assert.equal(request.init.headers.apikey,anonKey);
 assert.equal(request.init.headers.authorization,'Bearer '+userJwt);assert.equal(request.url.split('?')[0],'https://example.supabase.co/rest/v1/waris_memory_read');assert.equal(request.init.headers.accept,'application/json');
 assert.match(request.url,/space=eq.project-one/);assert.match(request.url,/record_id=eq.22222222/);
 assert.match(request.url,/revision=eq.5/);assert.match(request.url,/memory_slot=eq.M5/);
 assert.match(request.url,/status=eq.VERIFIED/);assert.match(request.url,/session_id/);
});
test('rejects secret key and insecure URL before dispatch',()=>{
 assert.throws(()=>createSupabaseMemoryRead({url:'https://example.supabase.co',publishableKey:'sb_secret_not_for_clients',getAccessToken:async()=>userJwt,transport:async()=>response([])}));
 assert.throws(()=>createSupabaseMemoryRead({url:'http://example.supabase.co',publishableKey:anonKey,getAccessToken:async()=>userJwt,transport:async()=>response([])}));
});
test('rejects missing caller JWT or publishable key reused as caller JWT',async()=>{
 const read=createSupabaseMemoryRead({url:'https://example.supabase.co',publishableKey:anonKey,getAccessToken:async()=>anonKey,transport:async()=>{throw Error('must not dispatch');}});
 await assert.rejects(read(query,new AbortController().signal));
});
test('rejects API errors and non-JSON response',async()=>{
 const denied=createSupabaseMemoryRead({url:'https://example.supabase.co',publishableKey:anonKey,getAccessToken:async()=>userJwt,transport:async()=>response({message:'denied'},403)});
 await assert.rejects(denied(query,new AbortController().signal),/403/);
 const bad=createSupabaseMemoryRead({url:'https://example.supabase.co',publishableKey:anonKey,getAccessToken:async()=>userJwt,transport:async()=>({ok:true,status:200,headers:{get:()=> 'text/plain'},json:async()=>[]})});
 await assert.rejects(bad(query,new AbortController().signal));
});
test('honors cancellation before dispatch',async()=>{
 let calls=0;const read=createSupabaseMemoryRead({url:'https://example.supabase.co',publishableKey:anonKey,getAccessToken:async()=>userJwt,transport:async()=>{calls++;return response([]);}});
 const c=new AbortController();c.abort();await assert.rejects(read(query,c.signal));assert.equal(calls,0);
});
