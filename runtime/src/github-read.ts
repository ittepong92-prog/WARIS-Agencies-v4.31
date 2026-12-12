import {plainDataRecord} from './contract.js';
export type GitHubCommitReceipt=Readonly<{sha:string;message:string;url:string}>;
export function createGitHubCommitReader(repository:string,credential:string,transport:typeof fetch=fetch){
 if(!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(repository)||repository.split('/')[1]==='.'||repository.split('/')[1]==='..'||typeof credential!=='string'||!credential.trim()||/[\r\n]/.test(credential))throw Error('invalid GitHub configuration');
 return async(sha:string,signal:AbortSignal):Promise<GitHubCommitReceipt>=>{
  if(typeof sha!=='string'||!/^[a-f0-9]{40}$/.test(sha)||signal.aborted)throw Error('invalid commit request');
  const response=await transport('https://api.github.com/repos/'+repository+'/commits/'+sha,{method:'GET',redirect:'error',signal,headers:{Authorization:'Bearer '+credential,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});
  if(!response.ok||signal.aborted)throw Error('GitHub read unavailable');
  const raw:unknown=await response.json();
  if(signal.aborted||!plainDataRecord(raw)||raw.sha!==sha||!plainDataRecord(raw.commit)||typeof raw.commit.message!=='string'||!raw.commit.message.trim()||raw.commit.message.length>16384)throw Error('invalid GitHub receipt');
  return Object.freeze({sha,message:raw.commit.message,url:'https://github.com/'+repository+'/commit/'+sha});
 };
}
