import {connectLibrary} from '../library-db.js';
import {sample} from '../model.js';
import {LEGACY_ID} from '../library-record.js';

// Synthetic isolated browser context only. No live workspace integration.
export async function exerciseLibrary(){
  const check=(ok,message)=>{if(!ok)throw Error(message)};
  const open=async()=>{const r=await connectLibrary();check(r.status==='ready','open: '+r.status);return r.library};
  const a=await open(),b=await open();
  const source=' '+JSON.stringify(sample(),null,2)+'\n';
  const key='monomith.prototype.v1',legacy=localStorage.getItem(key);
  const copy={kind:'copy-legacy',id:LEGACY_ID,raw:source};
  const create={kind:'create',id:'synthetic-project',raw:source};
  const changed=title=>JSON.stringify({...sample(),title});
  const save=raw=>({kind:'save',id:create.id,expectedRevision:1,raw});
  try{
    check((await a.write(copy)).status==='saved','legacy copy');
    check((await b.write(copy)).status==='unchanged','copy idempotence');
    check((await b.write({...copy,raw:changed('Other')})).status==='conflict','copy conflict');
    check((await a.write(create)).status==='saved','create');
    const race=await Promise.all([a.write(save(changed('A'))),b.write(save(changed('B')))]);
    check(race.map(x=>x.status).sort().join(',')==='conflict,saved','concurrent writers');
    const winner=(await a.read(create.id)).record;
    check(winner.revision===2,'revision increment');
    check(winner.raw===changed('A')||winner.raw===changed('B'),'winner content');
    check((await b.read(LEGACY_ID)).record.raw===source,'isolated exact copy');
    const next={...save(changed('Interrupted')),expectedRevision:2};
    const put=IDBObjectStore.prototype.put,controller=new AbortController();
    try{
      IDBObjectStore.prototype.put=function(...args){const req=put.apply(this,args);req.addEventListener('success',()=>controller.abort(),{once:true});return req};
      check((await a.write(next,controller.signal)).status==='aborted','abort after put success');
      IDBObjectStore.prototype.put=function(){throw new DOMException('Synthetic quota fault','QuotaExceededError')};
      check((await b.write(next)).status==='quota','injected quota rejection');
    }finally{IDBObjectStore.prototype.put=put}
    check((await b.read(create.id)).record.raw===winner.raw,'rollback preserves winner');
    check((await b.read(create.id)).record.revision===2,'rollback preserves revision');
    a.close();b.close();const reopened=await open();
    try{check((await reopened.read(create.id)).record.raw===winner.raw,'reopen committed record');check((await reopened.read(LEGACY_ID)).record.raw===source,'reopen exact legacy copy')}
    finally{reopened.close()}
    check(localStorage.getItem(key)===legacy,'legacy storage untouched');
    return true;
  }finally{a.close();b.close()}
}
