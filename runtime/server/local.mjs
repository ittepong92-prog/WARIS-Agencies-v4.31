import {createLocalAIChat} from './live-ai.mjs';
import {createProjectRuntime} from './project-runtime.mjs';
import {createServer} from 'node:http';
import {randomBytes, timingSafeEqual, randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {runAuthenticatedGoal,readAuthenticatedMemory,planAuthenticatedGoal,planAndRunAuthenticatedGoal,readAuthenticatedGitHubCommit} from '../dist/identity.js';
import {assessEvidence} from '../dist/answer-evidence.js';
import {proposeLocalIntent} from '../dist/pm.js';
import {hashText,KnowledgeIndex,candidateBinding,correctionBinding} from '../dist/knowledge.js';
import {actionRisk} from '../dist/aegis.js';
const MAX_BYTES=8192;
const principal='local-fixture',space='local-demo',sessionId='local-session';
const headers={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
function reply(res,status,body,type='application/json; charset=utf-8'){res.writeHead(status,{...headers,'content-type':type});res.end(type.startsWith('application/json')?JSON.stringify(body):body);}
function equal(a,b){if(typeof a!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
async function readBody(req){let size=0;const chunks=[];for await(const c of req){size+=c.length;if(size<=MAX_BYTES)chunks.push(c);}return size>MAX_BYTES?null:Buffer.concat(chunks).toString('utf8');}
function valid(v){return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===2&&Object.hasOwn(v,'mode')&&Object.hasOwn(v,'message')&&['echo','search','guide','quote','memory','correction','status'].includes(v.mode)&&typeof v.message==='string'&&v.message.trim().length>0&&v.message.length<=1024;}
async function fixtureRows(){
  const examples=[['checkpoint-demo','Checkpoint preserves verified state. Recovery checks the current revision before replay.'],['recovery-th-demo','การกู้คืนงานต้องตรวจสถานะก่อนลองใหม่']];
  return Promise.all(examples.map(async([id,text])=>({id,space,collection:'demo',revision:1,text,sha256:await hashText(text),sourceUri:'https://example.com/fixture/'+id,validFrom:0,validTo:null,expiresAt:null,status:'VERIFIED',evidenceState:'SUPPORTED',readers:[principal]})));
}
export async function createLocalServer({port=0,memoryAccess=null,planningAccess=null,githubAccess=null,aiAccess=null}={}){
  const token=randomBytes(32).toString('base64url');const expires=Math.floor(Date.now()/1000)+3600;
  const knowledge=await fixtureRows();const staticFiles=new Map(await Promise.all([['/','index.html','text/html'],['/app.js','app.js','text/javascript'],['/style.css','style.css','text/css']].map(async ([p,f,t])=>[p,{body:await readFile(new URL('./'+f,import.meta.url)),type:t+'; charset=utf-8'}])));
  const memoryScope={space,principal,permissionRevision:'local1'};
  const memoryIndex=await KnowledgeIndex.build(knowledge,memoryScope,'demo');
  const history=[]; // bounded, ephemeral, no messages or output bodies
  let aiHistory=[]; // private in-process conversation, never written to M5 or browser storage
  let url='';let active=false;
  const server=createServer({requestTimeout:10000,headersTimeout:5000,maxHeaderSize:8192},async(req,res)=>{
    try{
      if(req.headers.host!==new URL(url).host){reply(res,403,{error:'invalid host'});return;}
      if(req.method==='GET'&&staticFiles.has(req.url)){const f=staticFiles.get(req.url);reply(res,200,f.body,f.type);return;}
      if(!['/api/chat','/api/project-memory','/api/project-plan','/api/project-run','/api/project-github','/api/ai-chat','/api/ai-reset'].includes(req.url)||req.method!=='POST'){reply(res,404,{error:'not found'});return;}
      if(req.headers.origin!==url){reply(res,403,{error:'origin denied'});return;}
      if(['/api/chat','/api/ai-chat','/api/ai-reset'].includes(req.url)&&(!equal(req.headers.authorization,'Bearer '+token)||Math.floor(Date.now()/1000)>=expires)){reply(res,401,{error:'authentication required'});return;}
      if(req.headers['content-type']!=='application/json'){reply(res,415,{error:'JSON required'});return;}
      if(Number(req.headers['content-length']??0)>MAX_BYTES){reply(res,413,{error:'payload too large'});return;}
      if(active){reply(res,429,{error:'busy'});return;}
      active=true;
      try{
        const raw=await readBody(req);if(raw===null){reply(res,413,{error:'payload too large'});return;}
        let v;try{v=JSON.parse(raw);}catch{reply(res,400,{error:'invalid JSON'});return;}
        if(req.url==='/api/ai-reset'){
          if(!v||typeof v!=='object'||Object.keys(v).length!==2||v.mode!=='ai-reset'||v.message!=='clear'){reply(res,400,{error:'invalid reset request'});return;}
          aiHistory=[];reply(res,200,{mode:'AI_CHAT',status:'CLEARED'});return;
        }
        if(req.url==='/api/ai-chat'){
          if(!aiAccess||typeof aiAccess.reply!=='function'){reply(res,503,{error:'AI chat not configured'});return;}
          if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==2||v.mode!=='ai-chat'||typeof v.message!=='string'||!v.message.trim()||v.message.length>1024){reply(res,400,{error:'invalid AI chat request'});return;}
          const candidate=[...aiHistory.slice(-10),{role:'user',content:v.message}];
          try{
            const data=await aiAccess.reply(candidate);
            if(!data||typeof data.text!=='string'||!data.text.trim()||data.text.length>8192||typeof data.model!=='string'||!data.model||typeof data.requestId!=='string'||!data.requestId)throw Error('invalid model response');
            aiHistory=[...candidate,{role:'assistant',content:data.text}].slice(-12);
            reply(res,200,{mode:'AI_CHAT',status:'AI_REPLY',reply:data.text,model:data.model,requestId:data.requestId,historyLength:aiHistory.length,permanentMemory:false,externalTools:false});
          }catch{reply(res,502,{error:'AI provider unavailable'});}return;
        }
        if(req.url==='/api/project-github'){
          if(!githubAccess){reply(res,503,{error:'project GitHub not configured'});return;}
          const auth=req.headers.authorization;
          if(typeof auth!=='string'||!auth.startsWith('Bearer ')||equal(auth,'Bearer '+token)){reply(res,401,{error:'project credential required'});return;}
          if(!v||typeof v!=='object'||Object.keys(v).length!==2||v.mode!=='project-github'||typeof v.message!=='string'||!/^[a-f0-9]{40}$/.test(v.message)){reply(res,400,{error:'invalid commit reference'});return;}
          try{const receipt=await readAuthenticatedGitHubCommit(auth.slice(7),githubAccess.space,v.message,githubAccess.dependencies,githubAccess.read);reply(res,200,{mode:'PROJECT_GITHUB',status:'READ',receipt,mayWrite:false});}
          catch{reply(res,403,{error:'project GitHub unavailable'});}return;
        }
        if(req.url==='/api/project-plan'){
          if(!planningAccess){reply(res,503,{error:'project planning not configured'});return;}
          const auth=req.headers.authorization;
          if(typeof auth!=='string'||!auth.startsWith('Bearer ')||equal(auth,'Bearer '+token)){reply(res,401,{error:'project credential required'});return;}
          if(!v||typeof v!=='object'||Object.keys(v).length!==2||v.mode!=='project-plan'||typeof v.message!=='string'||!v.message.trim()||v.message.length>1024){reply(res,400,{error:'invalid planning request'});return;}
          try{const plan=await planAuthenticatedGoal(auth.slice(7),planningAccess.space,v.message,planningAccess.dependencies,planningAccess.gateway,planningAccess.maxOutputTokens);reply(res,200,{mode:'PROJECT_PLAN',...plan,mayExecute:false});}
          catch{reply(res,403,{error:'project planning unavailable'});}return;
        }
        if(req.url==='/api/project-run'){
          if(!planningAccess||planningAccess.executionEnabled!==true){reply(res,503,{error:'project execution not enabled'});return;}
          const auth=req.headers.authorization;
          if(typeof auth!=='string'||!auth.startsWith('Bearer ')||equal(auth,'Bearer '+token)){reply(res,401,{error:'project credential required'});return;}
          if(!v||typeof v!=='object'||Object.keys(v).length!==2||v.mode!=='project-run'||typeof v.message!=='string'||!v.message.trim()||v.message.length>1024){reply(res,400,{error:'invalid execution request'});return;}
          try{const result=await planAndRunAuthenticatedGoal(auth.slice(7),planningAccess.space,v.message,planningAccess.dependencies,planningAccess.gateway,planningAccess.maxOutputTokens);reply(res,200,{mode:'PROJECT_RUN',...result,mayExecute:result.status==='EXECUTED'});}
          catch{reply(res,403,{error:'project execution unavailable'});}return;
        }
        if(req.url==='/api/project-memory'){
          if(!memoryAccess){reply(res,503,{error:'project memory not configured'});return;}
          const auth=req.headers.authorization;
          if(typeof auth!=='string'||!auth.startsWith('Bearer ')||equal(auth,'Bearer '+token)){reply(res,401,{error:'project credential required'});return;}
          const m=typeof v?.message==='string'&&v.message.length<=1024?/^([A-Za-z0-9_.:-]{1,128})@([1-9][0-9]{0,9})$/.exec(v.message):null;
          if(!m||v.mode!=='project-memory'){reply(res,400,{error:'invalid memory reference'});return;}
          try{const record=await readAuthenticatedMemory(auth.slice(7),{space:memoryAccess.space,id:m[1],revision:Number(m[2])},memoryAccess.dependencies);reply(res,200,{mode:'PROJECT',status:'PROJECT_MEMORY',record,mayWrite:false});}
          catch{reply(res,403,{error:'project memory unavailable'});}return;
        }
        if(!valid(v)){reply(res,400,{error:'invalid request'});return;}
        if(v.mode==='guide'){reply(res,200,{environment:'OFFLINE',...proposeLocalIntent(v.message)});return;}
        if(v.mode==='status'){
          if(v.message!=='status'){reply(res,400,{error:'invalid status request'});return;}
          reply(res,200,{mode:'OFFLINE',status:'TASK_HISTORY',tasks:history});return;
        }
        if(v.mode==='memory'||v.mode==='correction'){
          const split=v.message.indexOf('\n');
          const ref=v.mode==='correction'&&split>=0?v.message.slice(0,split):v.message;
          const m=/^([A-Za-z0-9_.:-]{1,128})@([1-9][0-9]{0,9})$/.exec(ref);
          const record=m?memoryIndex.exact(m[1],Number(m[2]),Date.now()):null;
          if(!record){reply(res,200,{mode:'OFFLINE',status:'ABSTAIN',hits:[],reason:'memory unavailable'});return;}
          if(v.mode==='memory'){reply(res,200,{mode:'OFFLINE',status:'MEMORY_VIEW',record,mayWrite:false});return;}
          const replacement=split>=0?v.message.slice(split+1):'';
          if(!replacement.trim()){reply(res,400,{error:'replacement required'});return;}
          const old=knowledge.find(r=>r.id===record.id&&r.revision===record.revision);
          const next={...old,text:replacement,sha256:await hashText(replacement),revision:record.revision+1,status:'DRAFT',evidenceState:'UNKNOWN'};
          const previousBinding=await correctionBinding(old,memoryScope),binding=await candidateBinding(next,memoryScope,'USER',false);
          if(!previousBinding||!binding||Math.floor(Date.now()/1000)>=expires){reply(res,200,{mode:'OFFLINE',status:'ABSTAIN',hits:[],reason:'memory unavailable'});return;}
          reply(res,200,{mode:'OFFLINE',status:'CORRECTION_PREVIEW',id:record.id,expectedRevision:record.revision,nextRevision:next.revision,text:replacement,previousBinding,candidateBinding:binding,risk:actionRisk('memory.correct'),approval:'REQUIRED',persisted:false,mayExecute:false});return;
        }
        const command=v.mode==='echo'?'echo':'knowledge.search';const id=randomUUID();
        const rules=[{principal,space,command,resource:command==='echo'?'task:'+id:'knowledge:demo',revision:1,effect:'ALLOW'}];
        const d={verify:async c=>equal(c,token)?{iss:'local',aud:'waris-demo',sub:principal,sid:sessionId,exp:expires}:null,readSession:async(p,s,t)=>p===principal&&s===sessionId&&t===space?{principal,space,sessionId,active:true,permissionRevision:'local1',rules}:null,issuer:'local',audience:'waris-demo',now:()=>Math.floor(Date.now()/1000),skills:[],capacity:1,aiBudget:0,knowledge};
        const goal={goalId:randomUUID(),sessionId,space,tasks:[{id,space,intent:'demo',revision:1,command,input:v.mode==='echo'?v.message:JSON.stringify({collection:'demo',query:v.message,k:3,maxUnits:4096}),deps:[],priority:0,timeoutMs:1000}]};
        const result=await runAuthenticatedGoal(token,goal,d);const task=result.tasks[0];
        if(task){history.push({taskId:task.id,command,state:task.state,evidenceClass:'OFFLINE_INTERNAL',acceptance:'UNVERIFIED'});if(history.length>20)history.shift();}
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
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const project=createProjectRuntime(process.env);
 const s=await createLocalServer({port:8787,...project,aiAccess:process.env.OPENAI_API_KEY?createLocalAIChat(process.env.OPENAI_API_KEY):null});
 console.log('Local WARIS Chat: '+s.url+'\\nProject adapters: '+JSON.stringify(project.status)+'\\nAI mode: '+(process.env.OPENAI_API_KEY?'ENABLED':'DISABLED (set OPENAI_API_KEY on server)')+'\\nOne-hour local access token: '+s.token);
}
