import type {Task} from './contract.js';
import {decide,type TrustedContext} from './aegis.js';
export type Execution=Readonly<{status:'EXECUTED';output:string}|{status:'BLOCKED';reason:string}>;
// Offline bounded commands only. No shell, network, tool or arbitrary code execution.
const commands:ReadonlyMap<string,(input:string)=>string>=new Map([['echo',input=>input]]);
export function runCommand(task:Task,ctx:TrustedContext):Execution {
  if(decide(task,ctx)!=='ALLOW')return {status:'BLOCKED',reason:'permission'};
  const run=commands.get(task.command);
  if(!run)return {status:'BLOCKED',reason:'unregistered command'};
  return {status:'EXECUTED',output:run(task.input)};
}
