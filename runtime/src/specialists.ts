import {getCapability} from './nexus.js';
import {verifyCI} from './evidence.js';
import type {Gate} from './evidence.js';
export type ExecutionRole='RESEARCH'|'DEVELOPMENT'|'EXECUTION';
type RoleProposal=Readonly<{role:ExecutionRole;mode:'OFFLINE';authority:'NONE'}>;
// A role is a routing label, never a permission, credential, or worker.
const roles:ReadonlyMap<string,ExecutionRole>=new Map([['echo','EXECUTION'],['skill.read','RESEARCH'],['knowledge.search','RESEARCH'],['ai.mock','DEVELOPMENT']]);
export function routeSpecialist(command:string):RoleProposal|null{
  const role=roles.get(command);
  return role&&getCapability(command)?Object.freeze({role,mode:'OFFLINE',authority:'NONE'}):null;
}
// The caller must obtain authentic CI evidence; no network or independent human reviewer here.
export function reviewSpecialistCI(expected:Parameters<typeof verifyCI>[0],observed:Parameters<typeof verifyCI>[1]):Readonly<{role:'VERIFICATION';mode:'OFFLINE';authority:'NONE';evidenceClass:'CI_LOG_CHECK';status:Gate}>{
  return Object.freeze({role:'VERIFICATION',mode:'OFFLINE',authority:'NONE',evidenceClass:'CI_LOG_CHECK',status:verifyCI(expected,observed)});
}
