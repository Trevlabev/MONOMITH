import test from 'node:test';
import assert from 'node:assert/strict';
import {sample} from './model.js';
import {LEGACY_ID,planLibraryWrite} from './library-record.js';
import {PROJECT_KEY} from './storage.js';
import {copyLegacyProject} from './library-migration.js';

const source=' '+JSON.stringify({...sample(),extra:{untouched:true}},null,2)+'\n';
const other=JSON.stringify({...sample(),title:'Other tab'});
function fixture(raw=source){
  let record, writes=0;
  const storage={getItem(key){assert.equal(key,PROJECT_KEY);return raw}};
  const library={async write(op){writes++;const plan=planLibraryWrite(record,op);if(plan.status!=='write')return plan;record=plan.record;return {status:'saved',revision:record.revision}},async read(id){assert.equal(id,LEGACY_ID);return record?{status:'ready',record:structuredClone(record)}:{status:'missing'}}};
  return {storage,library,change:value=>{raw=value},record:()=>record,writes:()=>writes,run:extra=>copyLegacyProject({getStorage:()=>storage,library,verifiedBackup:source,...extra})};
}
test('exact backup permits copy and independent readback; repeat is idempotent',async()=>{
  const f=fixture();assert.deepEqual(await f.run(),{status:'copy-verified',id:LEGACY_ID,revision:1});
  assert.equal(f.record().raw,source);assert.equal(f.storage.getItem(PROJECT_KEY),source);
  assert.equal((await f.run()).status,'copy-verified');assert.equal(f.record().revision,1);
});
test('missing, denied, invalid, unsupported or unverified source never writes',async()=>{
  for(const [raw,status] of [[null,'legacy-missing'],['{','invalid'],[JSON.stringify({...sample(),version:2}),'invalid']]){const f=fixture(raw);assert.equal((await f.run()).status,status);assert.equal(f.writes(),0)}
  const f=fixture();assert.equal((await f.run({verifiedBackup:other})).status,'backup-required');
  assert.equal((await f.run({getStorage(){throw Error('denied')}})).status,'legacy-unavailable');assert.equal(f.writes(),0);
});
test('malformed artwork is rejected before the copy without rewriting legacy',async()=>{
  const p=sample();p.shots[0].image='data:image/png;base64,AAAA';const raw=JSON.stringify(p);const f=fixture(raw);
  assert.equal((await f.run({verifiedBackup:raw})).status,'invalid-image');assert.equal(f.writes(),0);assert.equal(f.storage.getItem(PROJECT_KEY),raw);
});
test('legacy change before write is detected',async()=>{
  const f=fixture();let reads=0;const get=f.storage.getItem;f.storage.getItem=key=>{if(++reads===2)f.change(other);return get(key)};
  assert.equal((await f.run()).status,'legacy-changed');assert.equal(f.writes(),0);
});
test('legacy change during committed copy keeps both independent versions and denies verification',async()=>{
  const f=fixture(),write=f.library.write;f.library.write=async op=>{const saved=await write(op);f.change(other);return saved};
  assert.equal((await f.run()).status,'legacy-changed');assert.equal(f.record().raw,source);assert.equal(f.storage.getItem(PROJECT_KEY),other);
  assert.equal((await f.run({verifiedBackup:other})).status,'conflict');assert.equal(f.record().raw,source);
});
test('failed transaction, mismatched readback and changed revision never verify',async()=>{
  const f=fixture();for(const status of ['quota','conflict','transaction-failed'])assert.equal((await f.run({library:{write:async()=>({status})}})).status,status);
  assert.equal((await f.run({library:{write:async()=>{throw Error('failure')}}})).status,'transaction-failed');
  for(const record of [{recordVersion:1,id:LEGACY_ID,revision:1,raw:other},{recordVersion:1,id:LEGACY_ID,revision:2,raw:source},null]){
    assert.equal((await f.run({library:{write:async()=>({status:'saved',revision:1}),read:async()=>({status:'ready',record})}})).status,'verification-failed');
  }
  assert.equal(f.storage.getItem(PROJECT_KEY),source);
});
test('cancellation before copying or after commit is never reported as verified',async()=>{
  const f=fixture(),controller=new AbortController();controller.abort();assert.equal((await f.run({signal:controller.signal})).status,'aborted');assert.equal(f.writes(),0);
  const later=new AbortController(),write=f.library.write;f.library.write=async op=>{const saved=await write(op);later.abort();return saved};
  assert.equal((await f.run({signal:later.signal})).status,'aborted');assert.equal(f.record().raw,source);assert.equal(f.storage.getItem(PROJECT_KEY),source);
});
