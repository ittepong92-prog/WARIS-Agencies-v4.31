import {plainDataRecord,denseDataArray} from './contract.js';
export type KnowledgeScope=Readonly<{space:string;principal:string;permissionRevision:string}>;
export type KnowledgeQuery=Readonly<{collection:string;query:string;k:number;maxUnits:number}>;
type Row=Readonly<{id:string;space:string;collection:string;revision:number;text:string;sha256:string;sourceUri:string;validFrom:number;validTo:number|null;expiresAt:number|null;status:string;evidenceState:string;readers:readonly string[]}>;
type Hit=Readonly<{id:string;revision:number;sha256:string;sourceUri:string;text:string;score:number}>;
type Result=Readonly<{status:'FOUND';hits:readonly Hit[]}|{status:'ABSTAIN';hits:readonly [];reason:string}>;
const token=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v);
const int=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const epoch=(v:unknown):v is number=>int(v,0,Number.MAX_SAFE_INTEGER);
const sha=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const exact=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const segmenter=new Intl.Segmenter('th',{granularity:'word'});
// Normalization only for indexing. Raw source text remains unchanged. Units are UTF-16, not model tokens.
export function wordTerms(text:string):string[]{return [...segmenter.segment(text.normalize('NFC').toLowerCase())].filter(s=>s.isWordLike).map(s=>s.segment);}
export async function hashText(text:string):Promise<string>{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');}
export function parseKnowledgeQuery(input:string):KnowledgeQuery{
  if(typeof input!=='string'||input.length>8192)throw Error('invalid knowledge query');
  const v:unknown=JSON.parse(input);
  if(!plainDataRecord(v)||!exact(v,['collection','query','k','maxUnits'])||!token(v.collection)||typeof v.query!=='string'||!v.query.trim()||v.query.length>1024||!int(v.k,1,10)||!int(v.maxUnits,128,32768))throw Error('invalid knowledge query');
  return Object.freeze({collection:v.collection,query:v.query,k:v.k,maxUnits:v.maxUnits});
}
function sourceUri(v:unknown):v is string{
  if(typeof v!=='string'||v.length>1024)return false;
  try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}
}
function toRow(v:unknown):Row|null{
  if(!plainDataRecord(v)||!token(v.id)||!token(v.space)||!token(v.collection)||!int(v.revision,1,2147483647)||typeof v.text!=='string'||!v.text.trim()||v.text.length>4096||!sha(v.sha256)||!sourceUri(v.sourceUri)||!epoch(v.validFrom)||(v.validTo!==null&&(!epoch(v.validTo)||v.validTo<=v.validFrom))||(v.expiresAt!==null&&!epoch(v.expiresAt))||typeof v.status!=='string'||typeof v.evidenceState!=='string'||!denseDataArray(v.readers,128)||!v.readers.every(token))return null;
  return Object.freeze({id:v.id,space:v.space,collection:v.collection,revision:v.revision,text:v.text,sha256:v.sha256,sourceUri:v.sourceUri,validFrom:v.validFrom,validTo:v.validTo,expiresAt:v.expiresAt,status:v.status,evidenceState:v.evidenceState,readers:Object.freeze([...v.readers])});
}
function eligible(r:Row,now:number){return epoch(now)&&r.validFrom<=now&&(r.validTo===null||now<r.validTo)&&(r.expiresAt===null||now<r.expiresAt);}
function counts(terms:readonly string[]){const m=new Map<string,number>();for(const t of terms)m.set(t,(m.get(t)??0)+1);return m;}
type Indexed=Readonly<{row:Row;length:number;terms:ReadonlyMap<string,number>}>;
const abstain=(reason='no eligible evidence'):Result=>({status:'ABSTAIN',hits:[],reason});
function validScope(s:KnowledgeScope){return token(s.space)&&token(s.principal)&&token(s.permissionRevision);}
// Complete trusted snapshot for this collection is required, including superseding invalidations. No network access.
export class KnowledgeIndex{
  private constructor(private readonly docs:readonly Indexed[],private readonly collection:string){}
  static async build(raw:readonly unknown[],scope:KnowledgeScope,collection:string){
    if(!validScope(scope)||!token(collection)||!denseDataArray(raw,128))throw Error('invalid knowledge snapshot');
    const latest=new Map<string,{revision:number;row:Row|null}>();
    for(const v of raw){
      if(!plainDataRecord(v)||v.space!==scope.space||v.collection!==collection||!token(v.id)||!int(v.revision,1,2147483647))continue;
      const old=latest.get(v.id);
      if(old&&old.revision>v.revision)continue;
      if(old&&old.revision===v.revision){latest.set(v.id,{revision:v.revision,row:null});continue;}
      latest.set(v.id,{revision:v.revision,row:toRow(v)});
    }
    const docs:Indexed[]=[];
    // ACL and evidence filtering before term extraction, hashing, scoring or context packing.
    for(const {row:r} of latest.values()){
      if(!r||!r.readers.includes(scope.principal)||!['VERIFIED','REUSABLE'].includes(r.status)||r.evidenceState!=='SUPPORTED'||await hashText(r.text)!==r.sha256)continue;
      const terms=wordTerms(r.text);if(terms.length)docs.push({row:r,length:terms.length,terms:counts(terms)});
    }
    return new KnowledgeIndex(Object.freeze(docs),collection);
  }
  // Exact view uses the same latest-revision, ACL, integrity and temporal gate as search.
  exact(id:string,revision:number,now:number){
    if(!token(id)||!int(revision,1,2147483647)||!epoch(now))return null;
    const r=this.docs.find(d=>d.row.id===id&&d.row.revision===revision&&eligible(d.row,now))?.row;
    if(!r)return null;
    const {readers,space,collection,...visible}=r;
    return Object.freeze(visible);
  }
  search(q:KnowledgeQuery,now:number):Result{
    // Re-validate even typed callers. Excluded documents do not influence IDF or average length.
    const query=parseKnowledgeQuery(JSON.stringify(q));
    if(query.collection!==this.collection||!epoch(now))return abstain();
    const docs=this.docs.filter(d=>eligible(d.row,now)),terms=[...new Set(wordTerms(query.query))];
    if(!docs.length||!terms.length)return abstain();
    const avg=docs.reduce((n,d)=>n+d.length,0)/docs.length;
    const idf=new Map(terms.map(t=>{const df=docs.filter(d=>d.terms.has(t)).length;return [t,Math.log(1+(docs.length-df+0.5)/(df+0.5))];}));
    const ranked=docs.map(d=>{let score=0;for(const t of terms){const f=d.terms.get(t)??0;if(f)score+=idf.get(t)!*f*2.2/(f+1.2*(0.25+0.75*d.length/avg));}return {d,score};}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||(a.d.row.id<b.d.row.id?-1:a.d.row.id>b.d.row.id?1:0));
    const hits:Hit[]=[];
    for(const {d,score} of ranked){
      if(hits.length>=query.k)break;
      const r=d.row,hit=Object.freeze({id:r.id,revision:r.revision,sha256:r.sha256,sourceUri:r.sourceUri,text:r.text,score});
      if(JSON.stringify({status:'FOUND',hits:[...hits,hit]}).length<=query.maxUnits)hits.push(hit);
    }
    return hits.length?{status:'FOUND',hits:Object.freeze(hits)}:abstain(ranked.length?'context budget':'no eligible evidence');
  }
}
// A trusted reviewer must bind the entire canonical candidate, not just a text hash. This gate never persists or promotes facts.
export type ReviewContext=Readonly<{origin:'SOURCE'|'USER'|'AGENT';sensitive:boolean;receipt:unknown}>;
// Canonical binding covers all stored fields, ACL, validity, classification and authority.
export async function candidateBinding(raw:unknown,scope:KnowledgeScope,origin:ReviewContext['origin'],sensitive:boolean):Promise<string|null>{
  const r=toRow(raw);if(!r||!validScope(scope)||!['SOURCE','USER','AGENT'].includes(origin)||typeof sensitive!=='boolean')return null;
  return hashText(JSON.stringify([scope.space,scope.principal,scope.permissionRevision,origin,sensitive,r]));
}
export async function evaluateMemoryCandidate(raw:unknown,scope:KnowledgeScope,review:ReviewContext){
  const r=toRow(raw);
  if(!r||!validScope(scope)||r.space!==scope.space||!r.readers.includes(scope.principal)||await hashText(r.text)!==r.sha256)return {status:'REJECT',persisted:false} as const;
  if(!plainDataRecord(review)||review.origin==='AGENT'||(review.origin!=='SOURCE'&&review.origin!=='USER')||typeof review.sensitive!=='boolean'||r.status==='INVALIDATED'||r.evidenceState==='CONFLICTED'||r.evidenceState==='REFUTED')return {status:'HOLD',persisted:false} as const;
  const a=review.receipt;
  if(!plainDataRecord(a)||a.decision!=='APPROVED'||a.space!==r.space||a.collection!==r.collection||a.id!==r.id||a.revision!==r.revision||a.sha256!==r.sha256||a.sourceUri!==r.sourceUri||a.principal!==scope.principal||a.permissionRevision!==scope.permissionRevision||a.binding!==await candidateBinding(r,scope,review.origin,review.sensitive)||((review.sensitive||review.origin==='USER')&&a.human!==true))return {status:'HOLD',persisted:false} as const;
  // Only draft status. Live promotion additionally needs trusted temporal/conflict lookup, exact argument approval and CAS.
  return {status:'DRAFT',persisted:false,evidenceState:'UNKNOWN',candidate:Object.freeze({...r,status:'DRAFT',evidenceState:'UNKNOWN'})} as const;
}

// Classification is an explicit caller-supplied kind, never inference of sensitive traits or authority.
const memorySlots={EXPLICIT_PREFERENCE:'M2',EXPLICIT_FACT:'M3',PROCEDURE:'M4',TASK_STATE:'M5',OBSERVED_EVENT:'M6',INFERENCE:'M1',PREDICTION:'M1'} as const;
export function classifyMemory(kind:unknown){
  if(typeof kind!=='string'||!Object.hasOwn(memorySlots,kind))return {status:'HOLD' as const,authority:false,durableCandidate:false};
  const slot=memorySlots[kind as keyof typeof memorySlots];
  return Object.freeze({status:'CLASSIFIED' as const,slot,authority:false,durableCandidate:slot!=='M1',requiresReview:true});
}
// A correction review binds BOTH revisions. Neither this helper nor the admission helper performs persistence.
export async function correctionBinding(raw:unknown,scope:KnowledgeScope):Promise<string|null>{
  const r=toRow(raw);if(!r||!validScope(scope))return null;
  return hashText(JSON.stringify(['correction-base-v1',scope.space,scope.principal,scope.permissionRevision,r]));
}
const correctionHold=()=>({status:'HOLD' as const,persisted:false});
export async function proposeMemoryCorrection(previous:unknown,replacement:unknown,scope:KnowledgeScope,review:ReviewContext,now:number){
  const old=toRow(previous),next=toRow(replacement);
  if(!old||!next||!validScope(scope)||!epoch(now)||old.space!==scope.space||next.space!==scope.space||old.id!==next.id||old.collection!==next.collection||next.revision!==old.revision+1)return correctionHold();
  if(!old.readers.includes(scope.principal)||!next.readers.includes(scope.principal)||next.readers.some(p=>!old.readers.includes(p))||!eligible(old,now)||!eligible(next,now)||!['VERIFIED','REUSABLE'].includes(old.status)||old.evidenceState!=='SUPPORTED'||next.status!=='DRAFT'||next.evidenceState!=='UNKNOWN'||await hashText(old.text)!==old.sha256)return correctionHold();
  if(!plainDataRecord(review)||review.origin!=='USER'||!plainDataRecord(review.receipt)||review.receipt.human!==true||!epoch(review.receipt.expiresAt)||review.receipt.expiresAt<=now||review.receipt.previousBinding!==await correctionBinding(old,scope))return correctionHold();
  const admission=await evaluateMemoryCandidate(next,scope,review);
  if(admission.status!=='DRAFT')return correctionHold();
  return Object.freeze({...admission,expectedRevision:old.revision,previousBinding:review.receipt.previousBinding});
}
