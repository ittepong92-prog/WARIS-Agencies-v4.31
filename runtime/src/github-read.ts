import {plainDataRecord} from './contract.js';
export type GitHubCommitReceipt=Readonly<{sha:string;message:string;url:string}>;
export type GitHubReaderOptions=Readonly<{timeoutMs?:number;maxResponseBytes?:number}>;
const DEFAULT_TIMEOUT_MS=5000,MAX_TIMEOUT_MS=30000,DEFAULT_MAX_RESPONSE_BYTES=65536;
async function readBoundedBody(response:Response,maxBytes:number,signal:AbortSignal):Promise<string>{
 if(!response.body)throw Error('GitHub read unavailable');
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let total=0;
 const onAbort=()=>{void reader.cancel().catch(()=>{});};
 signal.addEventListener('abort',onAbort,{once:true});
 try{
  for(;;){
   const part=await reader.read();
   if(signal.aborted)throw Error('GitHub read cancelled');
   if(part.done)break;
   total+=part.value.byteLength;
   if(total>maxBytes){await reader.cancel();throw Error('GitHub read unavailable');}
   chunks.push(part.value);
  }
 }catch(error){try{await reader.cancel();}catch{}throw error;}
 finally{signal.removeEventListener('abort',onAbort);}
 const bytes=new Uint8Array(total);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
export function createGitHubCommitReader(repository:string,credential:string,transport:typeof fetch=fetch,options:GitHubReaderOptions={}){
 const timeoutMs=options.timeoutMs??DEFAULT_TIMEOUT_MS,maxResponseBytes=options.maxResponseBytes??DEFAULT_MAX_RESPONSE_BYTES;
 if(!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(repository)||repository.split('/')[1]==='.'||repository.split('/')[1]==='..'||typeof credential!=='string'||!credential.trim()||/[\r\n]/.test(credential)||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>MAX_TIMEOUT_MS||!Number.isSafeInteger(maxResponseBytes)||maxResponseBytes<256||maxResponseBytes>1048576)throw Error('invalid GitHub configuration');
 return async(sha:string,callerSignal:AbortSignal):Promise<GitHubCommitReceipt>=>{
  if(typeof sha!=='string'||!/^[a-f0-9]{40}$/.test(sha)||callerSignal.aborted)throw Error('invalid commit request');
  const controller=new AbortController();
  let timer:ReturnType<typeof setTimeout>|undefined;
  let onAbort:(()=>void)|undefined;
  let timedOut=false;
  const timeout=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{timedOut=true;controller.abort();reject(Error('GitHub read timeout'));},timeoutMs);});
  const cancelled=new Promise<never>((_,reject)=>{onAbort=()=>{controller.abort();reject(Error('GitHub read cancelled'));};callerSignal.addEventListener('abort',onAbort,{once:true});});
  const request=(async()=>{
   try{
    const response=await transport('https://api.github.com/repos/'+repository+'/commits/'+sha,{method:'GET',redirect:'error',signal:controller.signal,headers:{Authorization:'Bearer '+credential,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});
    if(!response.ok||controller.signal.aborted)throw Error();
    const body=await readBoundedBody(response,maxResponseBytes,controller.signal);
    if(controller.signal.aborted)throw Error();
    let raw:unknown;try{raw=JSON.parse(body);}catch{throw Error();}
    if(!plainDataRecord(raw)||raw.sha!==sha||!plainDataRecord(raw.commit)||typeof raw.commit.message!=='string'||!raw.commit.message.trim()||raw.commit.message.length>16384)throw Error();
    return Object.freeze({sha,message:raw.commit.message,url:'https://github.com/'+repository+'/commit/'+sha});
   }catch(error){
    if(timedOut)throw Error('GitHub read timeout');
    if(controller.signal.aborted)throw Error('GitHub read cancelled');
    throw Error('GitHub read unavailable');
   }
  })();
  try{return await Promise.race([request,timeout,cancelled]);}
  finally{if(timer!==undefined)clearTimeout(timer);if(onAbort)callerSignal.removeEventListener('abort',onAbort);}
 };
}
