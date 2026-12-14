import test from 'node:test';
import assert from 'node:assert/strict';
import {sample} from './model.js';
import {connectLibrary,LIBRARY_DB} from './library-db.js';

// Manual event doubles test adapter wiring, not native transaction semantics.
const raw=JSON.stringify(sample());
const create={kind:'create',id:'a',raw};
function harness(){
  const request={};let last,closed=0;
  const db={close(){closed++},transaction(name,mode){
    const get={},tx={mode,get,staged:undefined,error:null,abort(){queueMicrotask(()=>this.onabort())},objectStore(){return {
      keyPath:'id',autoIncrement:false,get(){return get},put(record){tx.staged=record;if(tx.putError)throw tx.putError}
    }}};last=tx;return tx;
  }};
  const factory={open(name,version){assert.equal(name,LIBRARY_DB);assert.equal(version,1);return request}};
  const opening=connectLibrary(factory);
  return {request,db,opening,open(){request.result=db;request.onsuccess()},tx:()=>last,closed:()=>closed};
}

test('open failure and blocked requests fail closed; late success is closed',async()=>{
  assert.deepEqual(await connectLibrary({open(){throw Error('denied')}}),{status:'unavailable'});
  const h=harness();h.request.onblocked();assert.deepEqual(await h.opening,{status:'blocked'});h.open();assert.equal(h.closed(),1);
});
test('write stays pending after get and put until complete; captures submitted intent',async()=>{
  const h=harness();h.open();const {library}=await h.opening;const op={...create};let settled=false;
  const pending=library.write(op).then(x=>{settled=true;return x});op.raw='invalid';const tx=h.tx();assert.equal(tx.mode,'readwrite');
  tx.get.result=undefined;tx.get.onsuccess();assert.equal(tx.staged.raw,raw);await Promise.resolve();assert.equal(settled,false);
  tx.oncomplete();assert.deepEqual(await pending,{status:'saved',revision:1});
});
test('abort after put and quota throw cannot acknowledge success',async()=>{
  const h=harness();h.open();const {library}=await h.opening;
  const controller=new AbortController();const pending=library.write(create,controller.signal);let tx=h.tx();tx.get.onsuccess();assert.ok(tx.staged);
  controller.abort();assert.deepEqual(await pending,{status:'aborted'});
  const failed=library.write(create);tx=h.tx();tx.putError=new DOMException('synthetic quota','QuotaExceededError');tx.get.onsuccess();assert.deepEqual(await failed,{status:'quota'});
  assert.deepEqual(await library.write(create,controller.signal),{status:'aborted'});
});
test('stale writes and invalid records schedule no put; closed connection rejects writes',async()=>{
  const h=harness();h.open();const {library}=await h.opening;
  const pending=library.write({...create,kind:'save',expectedRevision:1});let tx=h.tx();tx.get.result={recordVersion:1,id:'a',revision:2,raw};tx.get.onsuccess();assert.equal(tx.staged,undefined);tx.oncomplete();assert.deepEqual(await pending,{status:'conflict'});
  const read=library.read('a');tx=h.tx();assert.equal(tx.mode,'readonly');tx.get.result={recordVersion:2,id:'a',revision:1,raw};tx.get.onsuccess();tx.oncomplete();assert.deepEqual(await read,{status:'invalid-record'});
  h.db.onversionchange();assert.equal(h.closed(),1);assert.deepEqual(await library.write(create),{status:'unavailable'});
});
