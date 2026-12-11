export type Task = Readonly<{id:string;space:string;intent:string;revision:number;command:string;input:string;deps:readonly string[];priority:number;timeoutMs:number}>;
const keys = ['id','space','intent','revision','command','input','deps','priority','timeoutMs'];
const token = (v:unknown):v is string => typeof v==='string' && /^[A-Za-z0-9_.:-]{1,128}$/.test(v);
const integer = (v:unknown,min:number,max:number):v is number => typeof v==='number' && Number.isSafeInteger(v) && v>=min && v<=max;
export function parseTask(value:unknown):Task {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw Error('invalid task');
  const x=value as Record<string,unknown>;
  if (Object.keys(x).length!==keys.length || keys.some(k=>!Object.hasOwn(x,k))) throw Error('invalid task fields');
  const {id,space,intent,revision,command,input,deps,priority,timeoutMs}=x;
  if (!token(id)||!token(space)||!token(intent)||!token(command)||!integer(revision,1,2147483647)||!integer(priority,-100,100)||!integer(timeoutMs,1,180000)||typeof input!=='string'||input.length>8192) throw Error('invalid task value');
  if (!Array.isArray(deps)||deps.length>512||!deps.every(token)||new Set(deps).size!==deps.length||deps.includes(id)) throw Error('invalid dependencies');
  return Object.freeze({id,space,intent,revision,command,input,deps:Object.freeze([...deps]),priority,timeoutMs});
}
