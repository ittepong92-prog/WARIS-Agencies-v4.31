import test from 'node:test';
import assert from 'node:assert/strict';
import {runAuthenticatedGoal,decideResource} from '../dist/identity.js';
const now=1000;
const task=(id='a',patch={})=>({id,space:'s',intent:'build',revision:1,command:'echo',input:'hello',deps:[],priority:0,timeoutMs:500,...patch});
const goal=(tasks=[task()])=>({goalId:'g',sessionId:'ss',space:'s',tasks});
const claims={iss:'fixture',aud:'waris',sub:'worker',sid:'ss',exp:1100};
const rule=(id='a',patch={})=>({principal:'worker',space:'s',command:'echo',resource:'task:'+id,revision:1,effect:'ALLOW',...patch});
const session=(rules=[rule()],patch={})=>({principal:'worker',space:'s',sessionId:'ss',active:true,permissionRevision:'p1',rules,...patch});
// Actual cryptographic verification of synthetic tokens, not a production JWT provider.
const key=await crypto.subtle.importKey('raw',new TextEncoder().encode('synthetic-test-key-only'),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
async function sign(c=claims){const p=Buffer.from(JSON.stringify(c)).toString('base64url');const sig=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(p));return p+'.'+Buffer.from(sig).toString('base64url');}
async function verify(token){const [p,s,...extra]=token.split('.');if(!p||!s||extra.length||!await crypto.subtle.verify('HMAC',key,Buffer.from(s,'base64url'),new TextEncoder().encode(p)))return null;return JSON.parse(Buffer.from(p,'base64url').toString());}
const good=await sign();
const deps=(overrides={})=>({verify,readSession:async()=>session(),issuer:'fixture',audience:'waris',now:()=>now,skills:[],capacity:3,aiBudget:100,...overrides});
test('signed synthetic credential and exact resource execute',async()=>assert.equal((await runAuthenticatedGoal(good,goal(),deps())).tasks[0].state,'VERIFIED'));
test('forged signature rejected',async()=>assert.rejects(runAuthenticatedGoal(good.slice(0,good.indexOf('.')+1)+'AAAA',goal(),deps()),/authentication/));
test('expired credential rejected',async()=>assert.rejects(runAuthenticatedGoal(await sign({...claims,exp:now}),goal(),deps()),/authentication/));
test('wrong issuer rejected',async()=>assert.rejects(runAuthenticatedGoal(await sign({...claims,iss:'other'}),goal(),deps()),/authentication/));
test('wrong audience rejected',async()=>assert.rejects(runAuthenticatedGoal(await sign({...claims,aud:'other'}),goal(),deps()),/authentication/));
test('not-before future rejected',async()=>assert.rejects(runAuthenticatedGoal(await sign({...claims,nbf:now+1}),goal(),deps()),/authentication/));
test('goal cannot select another session',async()=>assert.rejects(runAuthenticatedGoal(good,{...goal(),sessionId:'other'},deps()),/session/));
test('cross-space membership rejected',async()=>assert.rejects(runAuthenticatedGoal(good,goal(),deps({readSession:async()=>session([],{space:'other'})})),/session/));
test('revoked session rejected',async()=>assert.rejects(runAuthenticatedGoal(good,goal(),deps({readSession:async()=>session([],{active:false})})),/session/));
test('user metadata cannot grant permission',async()=>{const r=await runAuthenticatedGoal(await sign({...claims,user_metadata:{role:'admin',rules:[rule()]}}),goal(),deps({readSession:async()=>session([])}));assert.equal(r.tasks[0].state,'BLOCKED');});
test('exact resource binding rejects another task',async()=>{const r=await runAuthenticatedGoal(good,goal([task('b')]),deps());assert.equal(r.tasks[0].state,'BLOCKED');});
test('exact revision binding denies stale rule',()=>assert.equal(decideResource(task('a',{revision:2}),session()),'DENY'));
test('deny overrides allow on same resource',()=>assert.equal(decideResource(task(),session([rule(),rule('a',{effect:'DENY'})])),'DENY'));
test('hold overrides allow',()=>assert.equal(decideResource(task(),session([rule(),rule('a',{effect:'HOLD'})])),'HOLD'));
test('skill reference scope exact',()=>{const t=task('a',{command:'skill.read',input:'SK01@2'});assert.equal(decideResource(t,session([rule('a',{command:'skill.read',resource:'skill:SK01@1'})])),'DENY');});
test('permission revision changes prevent output release',async()=>{let reads=0;await assert.rejects(runAuthenticatedGoal(good,goal(),deps({readSession:async()=>session([rule()],{permissionRevision:++reads===1?'p1':'p2'})})),/session changed/);});
test('batch shares current permission read, and final release checks again',async()=>{let reads=0;const r=await runAuthenticatedGoal(good,goal([task('a'),task('b')]),deps({readSession:async()=>{reads++;return session([rule('a'),rule('b')]);}}));assert.equal(r.status,'VERIFIED');assert.equal(reads,3);});
test('malformed verifier receipt rejected',async()=>assert.rejects(runAuthenticatedGoal(good,goal(),deps({verify:async()=>({...claims,exp:NaN})})),/authentication/));
test('session store outage fails closed',async()=>assert.rejects(runAuthenticatedGoal(good,goal(),deps({readSession:async()=>{throw Error('unavailable');}})),/session/));
test('expiry during final session lookup prevents result release',async()=>{let reads=0,clock=now;await assert.rejects(runAuthenticatedGoal(good,goal(),deps({now:()=>clock,readSession:async()=>{if(++reads===3)clock=1100;return session();}})),/session/);});
test('revocation during final release prevents returning output',async()=>{let reads=0;await assert.rejects(runAuthenticatedGoal(good,goal(),deps({readSession:async()=>session([rule()],{active:++reads<3})})),/session/);});
