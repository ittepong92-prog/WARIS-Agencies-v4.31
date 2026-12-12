import test from 'node:test';
import assert from 'node:assert/strict';
import {createScopedMemoryLoader} from '../dist/scoped-memory-adapter.js';
const q={space:'s',principal:'p',sessionId:'ss',permissionRevision:'v1',id:'a',revision:5};
const row={space:'s',record_id:'a',revision:5,memory_slot:'M5',status:'VERIFIED',evidence_state:'SUPPORTED',content:{entries:[]},source:{url:'https://github.com/example/repo/commit/abc'},valid_from:'2026-01-01T00:00:00Z',valid_to:null,expires_at:null};
test('exact read binds trusted authorization and preserves source',async()=>{
 const loader=createScopedMemoryLoader(async query=>{assert.deepEqual(query,q);return [row]});
 const out=await loader(q,new AbortController().signal);
 assert.equal(out.id,'a');assert.equal(out.principal,'p');assert.equal(out.sourceVersion,row.source.url);assert.equal(out.text,JSON.stringify(row.content));
});
test('wrong revision, scope, duplicate and unsupported rows rejected',async()=>{
 for(const rows of [[{...row,revision:4}],[{...row,space:'other'}],[row,row],[{...row,evidence_state:'UNKNOWN'}],[]]){
  await assert.rejects(createScopedMemoryLoader(async()=>rows)(q,new AbortController().signal));
 }
});
