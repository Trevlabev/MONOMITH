import {LEGACY_ID, inspectProjectRaw, inspectRecord} from './library-record.js';
import {PROJECT_KEY} from './storage.js';
import {validateProjectImages} from './raster.js';

const result=status=>({status});

// Copy only. The legacy workspace remains authoritative. No activation token,
// pointer switch, deletion, or legacy write is performed by this function.
export async function copyLegacyProject({library,verifiedBackup,getStorage=()=>globalThis.localStorage,signal}={}){
  let store,raw;
  const cancelled=()=>signal?.aborted;
  if(cancelled())return result('aborted');
  try{store=getStorage();raw=store.getItem(PROJECT_KEY)}catch{return result('legacy-unavailable')}
  if(raw===null)return result('legacy-missing');
  const parsed=inspectProjectRaw(raw);
  if(parsed.status!=='ready')return result(parsed.status);
  if(verifiedBackup!==raw)return result('backup-required');
  function unchanged(){
    if(cancelled())return 'aborted';
    try{return store.getItem(PROJECT_KEY)===raw?null:'legacy-changed'}catch{return 'legacy-unavailable'}
  }
  try{await validateProjectImages(parsed.project,()=>{const reason=unchanged();if(reason)throw Error(reason)})}
  catch{return result(unchanged()||'invalid-image')}
  const before=unchanged();if(before)return result(before);
  let written,readback;
  try{written=await library.write({kind:'copy-legacy',id:LEGACY_ID,raw},signal)}catch{return result('transaction-failed')}
  if(!['saved','unchanged'].includes(written?.status))return result(written?.status||'transaction-failed');
  // Even when the committed copy is stale, retain it for explicit review.
  // The result can never be used as permission to activate a new backend.
  try{readback=await library.read(LEGACY_ID)}catch{return result('verification-failed')}
  if(readback?.status!=='ready'||inspectRecord(readback.record).status!=='ready'||readback.record.id!==LEGACY_ID||readback.record.raw!==raw||readback.record.revision!==written.revision)return result('verification-failed');
  const after=unchanged();if(after)return result(after);
  return {status:'copy-verified',id:LEGACY_ID,revision:written.revision};
}
