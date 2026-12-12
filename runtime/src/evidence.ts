export type EvidenceState='SUPPORTED'|'UNKNOWN'|'REFUTED'|'CONFLICTED';
type Requirement=Readonly<{id:string;revision:string}>;
type Source=Requirement & Readonly<{url:string;state:EvidenceState}>;
// A receipt's authenticity must be established by its trusted caller; URLs are never fetched here.
export function checkSources(required:readonly Requirement[],sources:readonly Source[]):EvidenceState {
  const keys=required.map(r=>JSON.stringify([r.id,r.revision]));
  if(!keys.length||new Set(keys).size!==keys.length)return 'UNKNOWN';
  const states=required.map(r=>{
    const matches=sources.filter(s=>s.id===r.id&&s.revision===r.revision&&/^https:\/\//.test(s.url));
    if(matches.some(s=>s.state==='CONFLICTED')||(matches.some(s=>s.state==='SUPPORTED')&&matches.some(s=>s.state==='REFUTED')))return 'CONFLICTED';
    if(matches.some(s=>s.state==='REFUTED'))return 'REFUTED';
    return matches.length&&matches.every(s=>s.state==='SUPPORTED')?'SUPPORTED':'UNKNOWN';
  });
  return states.includes('CONFLICTED')?'CONFLICTED':states.includes('REFUTED')?'REFUTED':states.every(s=>s==='SUPPORTED')?'SUPPORTED':'UNKNOWN';
}
type ExpectedJob=Readonly<{name:string;kind:'node'|'sql';count:number;checkpointCount?:number}>;
type ExpectedCI=Readonly<{sha:string;runId:number;jobs:readonly ExpectedJob[]}>;
type Job=Readonly<{id:number;name:string;status:string;conclusion:string|null;log:string}>;
type ObservedCI=Readonly<{sha:string;runId:number;conclusion:string|null;jobs:readonly Job[]}>;
export type Gate='PASS_CI_SCOPE'|'UNVERIFIED'|'FAIL';
function numberLine(lines:readonly string[],pattern:RegExp):number|null {
  const matches=lines.flatMap(l=>{const m=l.match(pattern);return m?[Number(m[1])]:[];});
  return matches.length===1&&Number.isSafeInteger(matches[0])?matches[0]!:null;
}
function verifyJob(expected:ExpectedJob,actual:Job,stamp:string):Gate {
  if(actual.status!=='completed'||actual.conclusion===null)return 'UNVERIFIED';
  if(actual.conclusion!=='success')return 'FAIL';
  const lines=actual.log.replace(/\x1b\[[0-9;]*m/g,'').split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\S+Z\s+/,'').trim());
  if(lines.filter(l=>l===stamp).length!==1)return 'UNVERIFIED';
  const exit=numberLine(lines,/^TEST_EXIT_CODE=(\d+)$/);
  if(exit===null)return 'UNVERIFIED';if(exit!==0)return 'FAIL';
  if(expected.kind==='sql'){
    const count=numberLine(lines,/^PASS: (\d+) assertions$/);
    if(count===null)return 'UNVERIFIED';
    if(count!==expected.count)return 'FAIL';
    const pattern=/^PASS: (\d+) checkpoint assertions$/;
    if(expected.checkpointCount===undefined)return lines.some(l=>pattern.test(l))?'UNVERIFIED':'PASS_CI_SCOPE';
    if(!Number.isSafeInteger(expected.checkpointCount)||expected.checkpointCount<1)return 'UNVERIFIED';
    const checkpoints=numberLine(lines,pattern);
    return checkpoints===null?'UNVERIFIED':checkpoints===expected.checkpointCount?'PASS_CI_SCOPE':'FAIL';
  }
  if(expected.checkpointCount!==undefined)return 'UNVERIFIED';
  const nums=['tests','pass','fail','skipped','cancelled'].map(k=>numberLine(lines,new RegExp('^[ℹ#] '+k+' (\\d+)$')));
  if(nums.some(n=>n===null))return 'UNVERIFIED';
  return nums[0]===expected.count&&nums[1]===expected.count&&nums.slice(2).every(n=>n===0)?'PASS_CI_SCOPE':'FAIL';
}
// Checks consistency of trusted CI retrievals, not cryptographic attestation or independent human review.
export function verifyCI(expected:ExpectedCI,actual:ObservedCI):Gate {
  if(!/^[0-9a-f]{40}$/.test(expected.sha)||!Number.isSafeInteger(expected.runId)||expected.runId<1||expected.sha!==actual.sha||expected.runId!==actual.runId||!expected.jobs.length||actual.jobs.length!==expected.jobs.length||new Set(actual.jobs.map(j=>j.id)).size!==actual.jobs.length||new Set(actual.jobs.map(j=>j.name)).size!==actual.jobs.length||new Set(expected.jobs.map(j=>j.name)).size!==expected.jobs.length)return 'UNVERIFIED';
  if(actual.conclusion===null)return 'UNVERIFIED';if(actual.conclusion!=='success')return 'FAIL';
  const statuses=expected.jobs.map(e=>{const j=actual.jobs.find(j=>j.name===e.name);return j&&Number.isSafeInteger(j.id)&&j.id>0&&Number.isSafeInteger(e.count)&&e.count>0?verifyJob(e,j,`SHA=${expected.sha} RUN_ID=${expected.runId}`):'UNVERIFIED';});
  return statuses.includes('FAIL')?'FAIL':statuses.every(s=>s==='PASS_CI_SCOPE')?'PASS_CI_SCOPE':'UNVERIFIED';
}
