import {plainDataRecord,denseDataArray} from './contract.js';
import {hashText} from './knowledge.js';
type Hit=Readonly<{id:string;revision:number;sha256:string;sourceUri:string;text:string;score:number}>;
const abstain=()=>({status:'ABSTAIN' as const,hits:[],reason:'insufficient evidence'});
function validHit(v:unknown):v is Hit {
  if(!plainDataRecord(v)||typeof v.id!=='string'||!/^[A-Za-z0-9_.:-]{1,128}$/.test(v.id)||typeof v.revision!=='number'||!Number.isSafeInteger(v.revision)||v.revision<1||typeof v.sha256!=='string'||!/^[a-f0-9]{64}$/.test(v.sha256)||typeof v.text!=='string'||!v.text.trim()||v.text.length>4096||typeof v.score!=='number'||!Number.isFinite(v.score)||v.score<=0||typeof v.sourceUri!=='string'||v.sourceUri.length>1024)return false;
  try{const u=new URL(v.sourceUri);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}
}
// Only a trusted, currently authorized retrieval result is accepted. A matching quote proves text membership, not factual truth or entailment.
export async function assessEvidence(result:unknown,request:unknown){
  if(!plainDataRecord(result)||result.status!=='FOUND'||!denseDataArray(result.hits,10)||!result.hits.length||!result.hits.every(validHit))return abstain();
  const hits=result.hits.map(h=>Object.freeze({...h}));
  if(new Set(hits.map(h=>JSON.stringify([h.id,h.revision]))).size!==hits.length)return abstain();
  if(!(await Promise.all(hits.map(async h=>await hashText(h.text)===h.sha256))).every(Boolean))return abstain();
  if(request===null)return {status:'CANDIDATES_ONLY' as const,hits:Object.freeze(hits)};
  if(!plainDataRecord(request)||Object.keys(request).length!==4||!['id','revision','sha256','quote'].every(k=>Object.hasOwn(request,k))||typeof request.quote!=='string'||!request.quote.trim()||request.quote.length>1024)return abstain();
  const quote=request.quote;
  const h=hits.find(h=>h.id===request.id&&h.revision===request.revision&&h.sha256===request.sha256&&h.text.includes(quote));
  return h?{status:'QUOTE_MATCH' as const,quote,hits:Object.freeze([h])}:abstain();
}
