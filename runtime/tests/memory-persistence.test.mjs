import test from 'node:test';
import assert from 'node:assert/strict';
import { persistCheckpoint } from '../dist/chrono.js';

const record = {space:'project',principal:'owner',permissionRevision:'p1',id:'task1',revision:1,slot:'M5',text:'completed'};
test('checkpoint requires independent exact readback', async () => {
  const port={compareAndAppend:async()=>true,readExact:async()=>null};
  assert.equal((await persistCheckpoint(record,0,port)).status,'HOLD');
});
test('checkpoint confirms matching readback', async () => {
  const port={compareAndAppend:async()=>true,readExact:async()=>({...record})};
  assert.equal((await persistCheckpoint(record,0,port)).status,'VERIFIED');
});
test('checkpoint does not replay uncertain write', async () => {
  let calls=0;
  const port={compareAndAppend:async()=>{calls++;throw Error('lost response')},readExact:async()=>({...record})};
  assert.equal((await persistCheckpoint(record,0,port)).status,'VERIFIED');
  assert.equal(calls,1);
});
test('checkpoint rejects wrong revision before write', async () => {
  let calls=0;
  const port={compareAndAppend:async()=>{calls++;return true},readExact:async()=>record};
  assert.equal((await persistCheckpoint(record,2,port)).status,'HOLD');
  assert.equal(calls,0);
});
