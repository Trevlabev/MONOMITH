import {inspectRecord,planLibraryWrite} from './library-record.js';

// Inactive adapter: no database is opened until explicitly requested.
export const LIBRARY_DB = 'monomith.library.v1';
const STORE = 'projects';
const result = status => ({status});
const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id);
const failure = error => result(error?.name === 'QuotaExceededError' ? 'quota' : 'transaction-failed');

export function connectLibrary(factory=globalThis.indexedDB) {
  return new Promise(resolve => {
    let request, settled=false;
    function finish(value){if(!settled){settled=true;resolve(value)}}
    try { request=factory.open(LIBRARY_DB,1); }
    catch { finish(result('unavailable'));return; }
    request.onblocked=()=>finish(result('blocked'));
    request.onerror=()=>finish(result('unavailable'));
    request.onupgradeneeded=event=>{
      // A request that already returned blocked must not create a store later.
      if(settled||event.oldVersion!==0){request.transaction.abort();return}
      request.result.createObjectStore(STORE,{keyPath:'id'});
    };
    request.onsuccess=()=>{
      const db=request.result;
      if(settled){db.close();return}
      try {
        const store=db.transaction(STORE,'readonly').objectStore(STORE);
        if(store.keyPath!=='id'||store.autoIncrement)throw Error('Unexpected store schema');
      }catch{db.close();finish(result('invalid-schema'));return}
      let closed=false;
      const close=()=>{closed=true;db.close()};
      db.onversionchange=close;db.onclose=()=>{closed=true};
      function run(id,operation,signal){
        if(closed)return Promise.resolve(result('unavailable'));
        if(!validId(id))return Promise.resolve(result('invalid-operation'));
        if(signal?.aborted)return Promise.resolve(result('aborted'));
        return new Promise(done=>{
          let tx,decision=null,error=null,cancelled=false;
          try{tx=db.transaction(STORE,operation?'readwrite':'readonly')}
          catch(e){done(failure(e));return}
          const cancel=()=>{try{tx.abort();cancelled=true}catch{/* commit already decided */}};
          const cleanup=()=>signal?.removeEventListener('abort',cancel);
          tx.oncomplete=()=>{cleanup();done(decision||result('transaction-failed'))};
          tx.onabort=()=>{cleanup();done(cancelled?result('aborted'):failure(error||tx.error))};
          tx.onerror=event=>{error=event.target.error||tx.error};
          signal?.addEventListener('abort',cancel,{once:true});
          try{
            const store=tx.objectStore(STORE),get=store.get(id);
            get.onsuccess=()=>{
              try{
                const current=get.result;
                if(!operation){
                  decision=current===undefined?result('missing'):
                    inspectRecord(current).status==='ready'&&current.id===id?{status:'ready',record:current}:result('invalid-record');
                  return;
                }
                const plan=planLibraryWrite(current,operation);
                if(plan.status!=='write'){decision=plan;return}
                // No await between read, comparison and write. Acknowledge on
                // transaction completion, not request success.
                store.put(plan.record);
                decision={status:'saved',revision:plan.record.revision};
              }catch(e){error=e;tx.abort()}
            };
          }catch(e){error=e;tx.abort()}
        });
      }
      finish({status:'ready',library:{close,read:id=>run(id,null),write:(op,signal)=>{
        if(!op||typeof op!=='object')return Promise.resolve(result('invalid-operation'));
        // Freeze the submitted intent, including expected revision, before queuing.
        const operation={kind:op.kind,id:op.id,raw:op.raw,expectedRevision:op.expectedRevision};
        return run(operation.id,operation,signal);
      }}});
    };
  });
}
