import test from 'node:test';
import assert from 'node:assert/strict';
import {readAuthenticatedGitHubCommit} from '../dist/identity.js';
const sha='a'.repeat(40);
const rule={principal:'p',space:'s',command:'github.read',resource:'commit:'+sha,revision:1,effect:'ALLOW'};
const session={principal:'p',space:'s',sessionId:'ss',active:true,permissionRevision:'v1',rules:[rule]};
const deps={verify:async()=>({iss:'i',aud:'a',sub:'p',sid:'ss',exp:200}),readSession:async()=>session,issuer:'i',audience:'a',now:()=>100,skills:[],capacity:1,aiBudget:0};
const receipt={sha,message:'change',url:'https://github.com/owner/repo/commit/'+sha};
test('authorized exact commit read',async()=>assert.deepEqual(await readAuthenticatedGitHubCommit('token','s',sha,deps,async()=>receipt),receipt));
test('denied read never dispatches',async()=>{
 let calls=0;await assert.rejects(readAuthenticatedGitHubCommit('token','s',sha,{...deps,readSession:async()=>({...session,rules:[]})},async()=>{calls++;return receipt}));assert.equal(calls,0);
});
test('revoked session never releases receipt',async()=>{
 let reads=0;await assert.rejects(readAuthenticatedGitHubCommit('token','s',sha,{...deps,readSession:async()=>({...session,active:++reads===1})},async()=>receipt));
});
