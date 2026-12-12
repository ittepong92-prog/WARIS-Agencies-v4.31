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
