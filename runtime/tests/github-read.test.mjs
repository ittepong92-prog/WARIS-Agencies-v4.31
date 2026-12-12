import test from 'node:test';
import assert from 'node:assert/strict';
import {createGitHubCommitReader} from '../dist/github-read.js';
const sha='a'.repeat(40);
test('reads only pinned repository and exact commit',async()=>{
 const read=createGitHubCommitReader('owner/repo','secret',async(url,init)=>{
 assert.equal(url,'https://api.github.com/repos/owner/repo/commits/'+sha);
 assert.equal(init.method,'GET');assert.equal(init.redirect,'error');
 return new Response(JSON.stringify({sha,commit:{message:'verified change'}}));
 });
 assert.deepEqual(await read(sha,new AbortController().signal),{sha,message:'verified change',url:'https://github.com/owner/repo/commit/'+sha});
});
test('rejects arbitrary references and mismatched responses',async()=>{
 let calls=0;const read=createGitHubCommitReader('owner/repo','secret',async()=>{calls++;return new Response(JSON.stringify({sha:'b'.repeat(40),commit:{message:'wrong'}}))});
 await assert.rejects(read('../other',new AbortController().signal));assert.equal(calls,0);
 await assert.rejects(read(sha,new AbortController().signal));assert.equal(calls,1);
});

test('aborts a stalled GitHub response body after the configured deadline',async()=>{
 let observedSignal;
 const read=createGitHubCommitReader('owner/repo','secret',async(_url,init)=>{
  observedSignal=init.signal;
  return {ok:true,body:{getReader:()=>({read:()=>new Promise(()=>{}),cancel:async()=>{}})}};
 },{timeoutMs:10});
 await assert.rejects(read(sha,new AbortController().signal),/GitHub read timeout/);
 assert.equal(observedSignal.aborted,true);
});
test('propagates caller cancellation and sanitizes transport errors',async()=>{
 let observedSignal;
 const controller=new AbortController();
 const read=createGitHubCommitReader('owner/repo','top-secret',async(_url,init)=>{
  observedSignal=init.signal;
  throw Error('top-secret leaked');
 });
 await assert.rejects(read(sha,controller.signal),/GitHub read unavailable/);
 assert.equal(observedSignal.aborted,false);
 controller.abort();
 await assert.rejects(read(sha,controller.signal),/invalid commit request/);
});

test('rejects an oversized streaming response before buffering the full body',async()=>{
 let cancelled=false;
 const body=new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('x'.repeat(300)));},cancel(){cancelled=true;}});
 const read=createGitHubCommitReader('owner/repo','secret',async()=>new Response(body),{maxResponseBytes:256});
 await assert.rejects(read(sha,new AbortController().signal),/GitHub read unavailable/);
 assert.equal(cancelled,true);
});
