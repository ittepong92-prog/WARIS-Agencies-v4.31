import type {Task} from './contract.js';
export type Effect='ALLOW'|'HOLD'|'DENY';
export type Rule=Readonly<{principal:string;space:string;command:string;effect:Effect}>;
// Context must be supplied by a trusted host, never from task input.
export type TrustedContext=Readonly<{principal:string;space:string;rules:readonly Rule[]}>;
export function decide(task:Task,ctx:TrustedContext):Effect {
  if (!ctx.principal||ctx.space!==task.space) return 'DENY';
  const effects=ctx.rules.filter(r=>r.principal===ctx.principal&&r.space===task.space&&r.command===task.command).map(r=>r.effect);
  if (!effects.length||effects.some(e=>e!=='ALLOW'&&e!=='HOLD'&&e!=='DENY')||effects.includes('DENY')) return 'DENY';
  return effects.includes('HOLD')?'HOLD':'ALLOW';
}
