import type {Task} from './contract.js';
import {decide,type TrustedContext} from './aegis.js';
export type Execution=Readonly<{status:'EXECUTED';output:string}|{status:'BLOCKED';reason:string}>;
export type Capability=Readonly<{command:string;provider:string;mode:'OFFLINE';permission:string;inputSchema:string;outputSchema:string;maxInputUnits:number;maxOutputUnits:number;recovery:'PURE'|'READ_ONLY'|'METERED_FIXTURE'}>;
const registry:readonly Capability[]=Object.freeze([
  Object.freeze({command:'echo',provider:'local',mode:'OFFLINE' as const,permission:'echo',inputSchema:'string',outputSchema:'string',maxInputUnits:8192,maxOutputUnits:8192,recovery:'PURE' as const}),
  Object.freeze({command:'skill.read',provider:'scoped-read-port',mode:'OFFLINE' as const,permission:'skill.read',inputSchema:'skill-id@revision',outputSchema:'validated markdown',maxInputUnits:139,maxOutputUnits:65536,recovery:'READ_ONLY' as const}),
  Object.freeze({command:'knowledge.search',provider:'scoped-lexical-index',mode:'OFFLINE' as const,permission:'knowledge.search',inputSchema:'collection/query/k/maxUnits JSON',outputSchema:'bounded provenance-bearing search result',maxInputUnits:8192,maxOutputUnits:32768,recovery:'READ_ONLY' as const}),
  Object.freeze({command:'ai.mock',provider:'scripted',mode:'OFFLINE' as const,permission:'ai.mock',inputSchema:'string',outputSchema:'scripted output',maxInputUnits:8192,maxOutputUnits:8197,recovery:'METERED_FIXTURE' as const})
]);
const byCommand=new Map(registry.map(c=>[c.command,c]));
export function listCapabilities(){return registry;}
export function getCapability(command:string):Capability|null{return byCommand.get(command)??null;}
// Offline bounded commands only. No shell, network, tool or arbitrary code execution.
const commands:ReadonlyMap<string,(input:string)=>string>=new Map([['echo',input=>input]]);
export function runCommand(task:Task,ctx:TrustedContext):Execution {
  if(decide(task,ctx)!=='ALLOW')return {status:'BLOCKED',reason:'permission'};
  const run=commands.get(task.command);
  if(!run)return {status:'BLOCKED',reason:'unregistered command'};
  return {status:'EXECUTED',output:run(task.input)};
}
