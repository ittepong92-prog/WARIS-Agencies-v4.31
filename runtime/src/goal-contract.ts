import {parseTask,plainDataRecord,denseDataArray,type Task} from './contract.js';
type Base=Readonly<{goalId:string;sessionId:string;space:string;tasks:readonly Task[]}>;
export type Goal=Base & (Readonly<{schemaVersion:1}>|Readonly<{schemaVersion:2;revision:number;objective:string;successCriteria:readonly string[];budget:Readonly<{maxTasks:number;maxAiUnits:number}>;evidenceRefs:readonly string[]}>);
const token=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v);
const bounded=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const text=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=2048;
function exact(v:Record<string,unknown>,keys:readonly string[]){return Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));}
const baseKeys=['goalId','sessionId','space','tasks'];
function parseBase(g:Record<string,unknown>,space:string):Base {
  if(!token(g.goalId)||!token(g.sessionId)||g.space!==space||!token(g.space)||!denseDataArray(g.tasks,512)||g.tasks.length<1)throw Error('invalid goal values');
  const tasks=g.tasks.map(parseTask);
  if(tasks.some(t=>t.space!==space))throw Error('cross-space goal');
  return {goalId:g.goalId,sessionId:g.sessionId,space,tasks:Object.freeze(tasks)};
}
// Version 2 metadata is declarative, never a source of authority or proof.
export function parseGoal(v:unknown,space:string):Goal {
  if(!plainDataRecord(v))throw Error('invalid goal');
  if(exact(v,baseKeys))return Object.freeze({...parseBase(v,space),schemaVersion:1});
  if(v.schemaVersion!==2||!exact(v,[...baseKeys,'schemaVersion','revision','objective','successCriteria','budget','evidenceRefs']))throw Error('invalid goal fields');
  const base=parseBase(v,space),{revision,objective,successCriteria,budget,evidenceRefs}=v;
  if(!bounded(revision,1,2147483647)||!text(objective)||!denseDataArray(successCriteria,32)||!successCriteria.length||!successCriteria.every(text)||!denseDataArray(evidenceRefs,64)||!evidenceRefs.every(token)||new Set(evidenceRefs).size!==evidenceRefs.length)throw Error('invalid goal metadata');
  if(!plainDataRecord(budget)||!exact(budget,['maxTasks','maxAiUnits'])||!bounded(budget.maxTasks,base.tasks.length,512)||!bounded(budget.maxAiUnits,0,65536))throw Error('invalid goal budget');
  return Object.freeze({...base,schemaVersion:2,revision,objective,successCriteria:Object.freeze([...successCriteria]),budget:Object.freeze({maxTasks:budget.maxTasks,maxAiUnits:budget.maxAiUnits}),evidenceRefs:Object.freeze([...evidenceRefs])});
}
