import test from 'node:test';
import assert from 'node:assert/strict';
import {sample} from './model.js';
import {LEGACY_ID, MAX_PROJECT_BYTES, inspectProjectRaw, inspectRecord, planLibraryWrite} from './library-record.js';

const raw = () => JSON.stringify(sample());
const create = (id='project-a', text=raw()) => planLibraryWrite(undefined,{kind:'create',id,raw:text}).record;
const save = (current,expectedRevision,text,id=current?.id||'project-a') => planLibraryWrite(current,{kind:'save',id,expectedRevision,raw:text});
const copy = (current,text) => planLibraryWrite(current,{kind:'copy-legacy',id:LEGACY_ID,raw:text});

test('legacy copy preserves exact text, IDs, unknown fields, links and original artwork bytes',()=>{
  const p=sample();p.title='Écriture — 信号';p.extra={preserve:true};p.shots[0].links.push('missing');p.shots[0].image='data:image/png;base64,AAAA';
  const source=' \n'+JSON.stringify(p,null,2)+'\n';
  const migrated=copy(undefined,source);assert.equal(migrated.status,'write');assert.equal(migrated.record.raw,source);
  assert.deepEqual(inspectRecord(migrated.record).project,p);
  assert.deepEqual(copy(migrated.record,source),{status:'unchanged',revision:1});
  assert.equal(copy(migrated.record,raw()).status,'conflict');assert.equal(migrated.record.raw,source);
});
test('two project records isolate identical entity IDs and never overwrite on create',()=>{
  const a=create('a'),b=create('b');const p=sample();p.title='Changed A';
  const changed=save(a,1,JSON.stringify(p));assert.equal(changed.record.id,'a');assert.equal(changed.record.revision,2);
  assert.equal(inspectRecord(b).project.title,'The Signal');assert.equal(a.raw,raw());
  assert.equal(planLibraryWrite(a,{kind:'create',id:'a',raw:raw()}).status,'conflict');
  assert.equal(planLibraryWrite(undefined,{kind:'create',id:LEGACY_ID,raw:raw()}).status,'invalid-operation');
});
test('compare-and-write rejects stale writers, even if their proposed text matches the winner',()=>{
  const first=create();const p=sample();p.title='Winner';const text=JSON.stringify(p);const next=save(first,1,text).record;
  assert.equal(save(next,1,text).status,'conflict');assert.equal(save(next,1,raw()).status,'conflict');
  assert.equal(save(undefined,1,text).status,'conflict');assert.deepEqual(save(next,2,text),{status:'unchanged',revision:2});
  assert.equal(save(next,2,raw()).record.revision,3);assert.equal(next.raw,text);
});
test('invalid and unsupported stored records fail closed, including null and a mismatched key',()=>{
  const base=create();for(const current of [null,{...base,recordVersion:2},{...base,revision:0},{...base,revision:1.5},{...base,id:'different'},{...base,raw:'{' }]){
    assert.equal(save(current,1,raw(),'project-a').status,'invalid-record');
    assert.equal(planLibraryWrite(current,{kind:'create',id:'project-a',raw:raw()}).status,'invalid-record');
  }
  assert.equal(save({...base,revision:Number.MAX_SAFE_INTEGER},Number.MAX_SAFE_INTEGER,raw()+' ').status,'revision-exhausted');
});
test('rejected raw imports preserve recoverable source, reject malformed and future versions',()=>{
  const base=create();for(const text of [undefined,null,'{',JSON.stringify({...sample(),version:2}),JSON.stringify({...sample(),blocks:[{id:'x',type:'bad',text:''}]})]){
    assert.equal(inspectProjectRaw(text).status,'invalid');assert.equal(copy(undefined,text).status,'invalid');assert.equal(save(base,1,text).status,'invalid');
  }
  assert.equal(base.raw,raw());
});
test('portable size is measured in UTF-8 bytes, and literal lone surrogates fail closed',()=>{
  const a=' '.repeat(MAX_PROJECT_BYTES-raw().length)+raw();assert.equal(inspectProjectRaw(a).status,'ready');
  assert.equal(inspectProjectRaw(a+' ').status,'too-large');
  const b=JSON.stringify({...sample(),extra:'é'.repeat(Math.floor(MAX_PROJECT_BYTES/2))});assert.equal(inspectProjectRaw(b).status,'too-large');
  const p=raw().replace('The Signal','\ud800');assert.equal(inspectProjectRaw(p).status,'nonportable');
  assert.equal(inspectProjectRaw(raw().replace('The Signal','\\ud800')).status,'ready');
});
test('planning never mutates records or aliases a parsed project; aborted write can be discarded',()=>{
  const base=Object.freeze(create());const text=raw()+' ';const candidate=save(base,1,text);assert.equal(candidate.status,'write');
  const view=inspectRecord(base);view.project.title='Detached';assert.equal(inspectRecord(base).project.title,'The Signal');
  assert.equal(base.revision,1);assert.equal(base.raw,raw());assert.deepEqual(save(base,1,text),candidate);
});
