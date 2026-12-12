import {createServer} from 'node:http';
import {randomBytes, timingSafeEqual, randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {runAuthenticatedGoal} from '../dist/identity.js';
import {assessEvidence} from '../dist/answer-evidence.js';
import {proposeLocalIntent} from '../dist/pm.js';
import {hashText} from '../dist/knowledge.js';
const MAX_BYTES=8192;
const principal='local-fixture',space='local-demo',sessionId='local-session';
const headers={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
function reply(res,status,body,type='application/json; charset=utf-8'){res.writeHead(status,{...headers,'content-type':type});res.end(type.startsWith('application/json')?JSON.stringify(body):body);}
function equal(a,b){if(typeof a!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
async function readBody(req){let size=0;const chunks=[];for await(const c of req){size+=c.length;if(size<=MAX_BYTES)chunks.push(c);}return size>MAX_BYTES?null:Buffer.concat(chunks).toString('utf8');}
function valid(v){return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===2&&Object.hasOwn(v,'mode')&&Object.hasOwn(v,'message')&&['echo','search','guide','quote'].includes(v.mode)&&typeof v.message==='string'&&v.message.trim().length>0&&v.message.length<=1024;}
async function fixtureRows(){
  const examples=[['checkpoint-demo','Checkpoint preserves verified state. Recovery checks the current revision before replay.'],['recovery-th-demo','การกู้คืนงานต้องตรวจสถานะก่อนลองใหม่']];
  return Promise.all(examples.map(async([id,text])=>({id,space,collection:'demo',revision:1,text,sha256:await hashText(text),sourceUri:'https://example.com/fixture/'+id,validFrom:0,validTo:null,expiresAt:null,status:'VERIFIED',evidenceState:'SUPPORTED',readers:[principal]})));
}
export async function createLocalServer({port=0}={}){
  const token=randomBytes(32).toString('base64url');const expires=Math.floor(Date.now()/1000)+3600;
  const knowledge=await fixtureRows();const staticFiles=new Map(await Promise.all([['/','index.html','text/html'],['/app.js','app.js','text/javascript'],['/style.css','style.css','text/css']].map(async ([p,f,t])=>[p,{body:await readFile(new URL('./'+f,import.meta.url)),type:t+'; charset=utf-8'}])));
  let url='';let active=false;
  const server=createServer({requestTimeout:10000,headersTimeout:5000,maxHeaderSize:8192},async(req,res)=>{
    try{
      if(req.headers.host!==new URL(url).host){reply(res,403,{error:'invalid host'});return;}
      if(req.method==='GET'&&staticFiles.has(req.url)){const f=staticFiles.get(req.url);reply(res,200,f.body,f.type);return;}
      if(req.url!=='/api/chat'||req.method!=='POST'){reply(res,404,{error:'not found'});return;}
      if(req.headers.origin!==url){reply(res,403,{error:'origin denied'});return;}
      if(!equal(req.headers.authorization,'Bearer '+token)||Math.floor(Date.now()/1000)>=expires){reply(res,401,{error:'authentication required'});return;}
      if(req.headers['content-type']!=='application/json'){reply(res,415,{error:'JSON required'});return;}
      if(Number(req.headers['content-length']??0)>MAX_BYTES){reply(res,413,{error:'payload too large'});return;}
      if(active){reply(res,429,{error:'busy'});return;}
      active=true;
      try{
        const raw=await readBody(req);if(raw===null){reply(res,413,{error:'payload too large'});return;}
        let v;try{v=JSON.parse(raw);}catch{reply(res,400,{error:'invalid JSON'});return;}
        if(!valid(v)){reply(res,400,{error:'invalid request'});return;}
        if(v.mode==='guide'){reply(res,200,{environment:'OFFLINE',...proposeLocalIntent(v.message)});return;}
        const command=v.mode==='echo'?'echo':'knowledge.search';const id=randomUUID();
        const rules=[{principal,space,command,resource:command==='echo'?'task:'+id:'knowledge:demo',revision:1,effect:'ALLOW'}];
        const d={verify:async c=>equal(c,token)?{iss:'local',aud:'waris-demo',sub:principal,sid:sessionId,exp:expires}:null,readSession:async(p,s,t)=>p===principal&&s===sessionId&&t===space?{principal,space,sessionId,active:true,permissionRevision:'local1',rules}:null,issuer:'local',audience:'waris-demo',now:()=>Math.floor(Date.now()/1000),skills:[],capacity:1,aiBudget:0,knowledge};
        const goal={goalId:randomUUID(),sessionId,space,tasks:[{id,space,intent:'demo',revision:1,command,input:v.mode==='echo'?v.message:JSON.stringify({collection:'demo',query:v.message,k:3,maxUnits:4096}),deps:[],priority:0,timeoutMs:1000}]};
        const result=await runAuthenticatedGoal(token,goal,d);const task=result.tasks[0];
        if(task?.state!=='VERIFIED'){reply(res,200,{mode:'OFFLINE',status:'ABSTAIN',hits:[]});return;}
        if(v.mode==='echo'){reply(res,200,{mode:'OFFLINE',status:'EXECUTED',text:task.output});return;}
        const retrieved=JSON.parse(task.output);
        // Reuse the same authenticated retrieval and provenance gate. Quote mode is exact text membership, not an answer.
        let evidence=await assessEvidence(retrieved,null);
        if(v.mode==='quote'){
          const match=evidence.hits.find(h=>h.text.includes(v.message));
          evidence=match?{status:'QUOTE_MATCH',quote:v.message,hits:[match]}:{status:'ABSTAIN',hits:[],reason:'insufficient evidence'};
        }
        reply(res,200,{mode:'OFFLINE',...evidence});
      }finally{active=false;}
    }catch{if(!res.headersSent)reply(res,500,{error:'execution unavailable'});else res.end();}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});url='http://127.0.0.1:'+server.address().port;
  return {url,token,close:()=>new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const s=await createLocalServer({port:8787});console.log('Local fixture only: '+s.url+'\nOne-hour local access token: '+s.token);}
