import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalServer} from '../server/local.mjs';
const sha='a'.repeat(40);
const receipt={sha,message:'change',url:'https://github.com/owner/repo/commit/'+sha};
const deps={verify:async c=>c==='project'?{iss:'i',aud:'a',sub:'p',sid:'ss',exp:200}:null,readSession:async()=>({principal:'p',space:'s',sessionId:'ss',active:true,permissionRevision:'v1',rules:[{principal:'p',space:'s',command:'github.read',resource:'commit:'+sha,revision:1,effect:'ALLOW'}]}),issuer:'i',audience:'a',now:()=>100,skills:[],capacity:1,aiBudget:0};
test('project GitHub route returns exact authorized receipt only',async()=>{
 const s=await createLocalServer({githubAccess:{space:'s',dependencies:deps,read:async()=>receipt}});
 try{
 const send=token=>fetch(s.url+'/api/project-github',{method:'POST',headers:{origin:s.url,authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({mode:'project-github',message:sha})});
 assert.equal((await send(s.token)).status,401);
 const response=await send('project');assert.equal(response.status,200);assert.deepEqual((await response.json()).receipt,receipt);
 }finally{await s.close();}
});
