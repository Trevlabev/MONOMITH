import {connectLibrary} from '../library-db.js';
import {copyLegacyProject} from '../library-migration.js';
import {LEGACY_ID} from '../library-record.js';
import {PROJECT_KEY} from '../storage.js';
import {sample} from '../model.js';

// Only called from a synthetic isolated browser test context.
export async function exerciseMigration(){
  const check=(ok,message)=>{if(!ok)throw Error(message)};
  const p=sample(),canvas=document.createElement('canvas');canvas.width=2;canvas.height=2;
  canvas.getContext('2d').fillRect(0,0,2,2);p.shots[0].image=canvas.toDataURL('image/png');p.extra={keep:true};
  const raw=' '+JSON.stringify(p,null,2)+'\n',other=JSON.stringify({...p,title:'Other tab'});
  const opened=await connectLibrary();check(opened.status==='ready','open library');const library=opened.library;
  try{
    const invalid=JSON.stringify({...p,shots:p.shots.map(s=>({...s,image:'data:image/png;base64,AAAA'}))});
    localStorage.setItem(PROJECT_KEY,invalid);
    check((await copyLegacyProject({library,verifiedBackup:invalid})).status==='invalid-image','malformed image denied');
    check((await library.read(LEGACY_ID)).status==='missing','no invalid copy');
    localStorage.setItem(PROJECT_KEY,raw);
    check((await copyLegacyProject({library,verifiedBackup:other})).status==='backup-required','exact backup required');
    const wrapped={read:id=>library.read(id),async write(op,signal){const r=await library.write(op,signal);localStorage.setItem(PROJECT_KEY,other);return r}};
    check((await copyLegacyProject({library:wrapped,verifiedBackup:raw})).status==='legacy-changed','late legacy change detected');
    check(localStorage.getItem(PROJECT_KEY)===other,'legacy edit preserved');
    check((await library.read(LEGACY_ID)).record.raw===raw,'exact committed copy preserved');
    check((await copyLegacyProject({library,verifiedBackup:other})).status==='conflict','divergent copy not overwritten');
    // Restore synthetic fixture only, to demonstrate idempotent verification.
    localStorage.setItem(PROJECT_KEY,raw);
    const verified=await copyLegacyProject({library,verifiedBackup:raw});
    check(verified.status==='copy-verified'&&verified.revision===1,'idempotent readback');
    check(localStorage.getItem(PROJECT_KEY)===raw,'source untouched by copy');
    return true;
  }finally{library.close()}
}
