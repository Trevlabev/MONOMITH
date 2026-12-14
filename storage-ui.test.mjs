import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sample} from './model.js';
import {PROJECT_KEY} from './storage.js';

// DOM/storage test doubles exercise the actual app event wiring without a browser.
// Real browser qualification is separate in tests/browser_smoke.py.
async function boot(raw, run) {
  const ids = [...readFileSync(new URL('./studio/index.html', import.meta.url), 'utf8').matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  const elements = new Map();
  function element(tag) {
    let captured=null;
    return {tag,isConnected:true,textContent:'', value:'', hidden:false, children:[], dataset:{}, style:{},
      classList:{toggle(){}}, append(...children){this.children.push(...children)},
      replaceChildren(...children){for(const child of this.children)child.isConnected=false;this.children=children}, setAttribute(){}, click(){this.onclick?.()},
      getBoundingClientRect(){return {left:0,top:0,width:100,height:100}},
      setPointerCapture(id){captured=id},hasPointerCapture(id){return captured===id},releasePointerCapture(){captured=null},
      getContext(){return new Proxy({}, {get:()=>()=>{}})}};
  }
  for (const id of ids) elements.set(id, element());
  const events = new Map(), downloads = [];
  let fail = false, approved = true;
  const store = {getItem(key){assert.equal(key, PROJECT_KEY); return raw},
    setItem(key,value){assert.equal(key, PROJECT_KEY); if(fail)throw Error('quota'); raw=value}};
  const previous = Object.fromEntries(['document','window','localStorage','confirm'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  const oldCreate = URL.createObjectURL, oldRevoke = URL.revokeObjectURL;
  try {
    Object.defineProperties(globalThis, {
      document:{configurable:true,value:{getElementById:id=>elements.get(id),createElement:element,querySelectorAll:()=>[]}},
      window:{configurable:true,value:{addEventListener:(type,fn)=>events.set(type,fn)}},
      localStorage:{configurable:true,value:store},
      confirm:{configurable:true,value:()=>approved}
    });
    URL.createObjectURL=blob=>{downloads.push(blob);return 'blob:synthetic'};
    URL.revokeObjectURL=()=>{};
    await import(`./app.js?test=${Math.random()}`);
    const e=id=>elements.get(id), edit=title=>{e('title').value=title;e('title').oninput()};
    const unload=()=>{let prevented=false;events.get('beforeunload')({preventDefault(){prevented=true}});return prevented};
    const pick=(id,text,size=Buffer.byteLength(text))=>{e(id).files=[{size,text:async()=>text}];return e(id).onchange()};
    await run({e,edit,unload,downloads,pick,events,read:()=>raw,fail:value=>{fail=value},approve:value=>{approved=value}});
  } finally {
    URL.createObjectURL=oldCreate; URL.revokeObjectURL=oldRevoke;
    for (const [key,desc] of Object.entries(previous)) {if(desc)Object.defineProperty(globalThis,key,desc);else delete globalThis[key]}
  }
}

test('app startup recovery keeps the original and exports both original and edited draft', async () => {
  const raw='{"version":99,"title":"Synthetic — unsupported"}';
  await boot(raw, async ({e,edit,unload,downloads,read})=>{
    assert.match(e('saveState').textContent,/Recovery mode/);
    assert.equal(e('rawRecovery').hidden,false);
    edit('Recovered draft'); assert.equal(read(),raw); assert.equal(unload(),true);
    e('rawRecovery').click(); e('export').click();
    assert.equal(await downloads[0].text(),raw);
    assert.equal(JSON.parse(await downloads[1].text()).title,'Recovered draft');
    assert.match(e('saveState').textContent,/not saved/);
  });
});

test('app quota failure shows persistent unsaved state, warns on unload and retries', async () => {
  const raw=JSON.stringify(sample());
  await boot(raw, async ({e,edit,unload,read,fail})=>{
    assert.equal(e('saveState').textContent,'Saved locally'); assert.equal(unload(),false);
    fail(true); edit('Synthetic quota edit');
    assert.equal(read(),raw); assert.match(e('saveState').textContent,/Unsaved/);
    assert.equal(e('retrySave').hidden,false); assert.equal(unload(),true);
    fail(false); e('retrySave').click();
    assert.equal(JSON.parse(read()).title,'Synthetic quota edit');
    assert.equal(e('retrySave').hidden,true); assert.equal(unload(),false);
  });
});

test('recovery replacement requires both exact backups when the fallback has unsaved edits', async () => {
  const raw='{"version":99,"title":"Synthetic — unsupported"}';
  await boot(raw, async ({e,edit,pick,downloads,read,fail,approve,unload})=>{
    const candidate={...sample(),title:'Synthetic repaired'};
    const importFile=()=>pick('import',JSON.stringify(candidate));
    edit('Unsaved recovery draft');
    await importFile(); assert.match(e('status').textContent,/verify the original/); assert.equal(read(),raw);
    await pick('verifyBackup',raw+' '); assert.match(e('status').textContent,/rejected/);
    e('rawRecovery').click(); await pick('verifyBackup',await downloads.at(-1).text());
    assert.match(e('backupState').textContent,/Original backup verified/);
    await importFile(); assert.match(e('status').textContent,/current unsaved draft/);
    e('export').click(); await pick('verifyBackup',await downloads.at(-1).text());
    assert.match(e('backupState').textContent,/Draft backup verified/);
    approve(false); await importFile(); assert.equal(read(),raw); assert.equal(e('title').value,'Unsaved recovery draft');
    approve(true); fail(true); await importFile(); assert.equal(read(),raw); assert.equal(e('title').value,'Unsaved recovery draft');
    assert.match(e('status').textContent,/candidate could not be saved/); assert.equal(unload(),true);
    fail(false); await importFile(); assert.deepEqual(JSON.parse(read()),candidate);
    assert.equal(e('title').value,candidate.title); assert.equal(unload(),false);
  });
});

test('normal replacement retains prior workspace on rejected input, cancellation and quota failure', async () => {
  const raw=JSON.stringify(sample());
  await boot(raw, async ({e,pick,read,fail,approve,unload})=>{
    await pick('import','{"version":99}'); assert.equal(read(),raw); assert.match(e('status').textContent,/Import rejected/);
    await pick('import',JSON.stringify(sample()),12000001); assert.match(e('status').textContent,/too large/); assert.equal(read(),raw);
    approve(false); e('new').click(); assert.equal(read(),raw);
    approve(true); fail(true); e('new').click(); assert.equal(read(),raw); assert.equal(e('title').value,'The Signal'); assert.equal(unload(),false);
    await pick('import',JSON.stringify({...sample(),title:'Replacement'})); assert.equal(read(),raw); assert.equal(e('title').value,'The Signal');
    fail(false); e('new').click(); assert.equal(JSON.parse(read()).title,'Untitled'); assert.equal(e('title').value,'Untitled');
  });
});

test('dirty replacement requires current backup, not an earlier verified revision', async () => {
  const raw=JSON.stringify(sample());
  await boot(raw, async ({e,edit,pick,downloads,read,fail})=>{
    fail(true); edit('First draft'); e('export').click(); await pick('verifyBackup',await downloads.at(-1).text());
    edit('Second draft'); e('new').click(); assert.match(e('status').textContent,/current unsaved draft/); assert.equal(read(),raw);
    e('export').click(); await pick('verifyBackup',await downloads.at(-1).text());
    fail(false); e('new').click(); assert.equal(JSON.parse(read()).title,'Untitled');
  });
});

test('asynchronous import cannot replace edits or a newer replacement', async () => {
  const raw=JSON.stringify(sample());
  await boot(raw, async ({e,edit,read,pick})=>{
    function pending(){let resolve; e('import').files=[{size:100,text:()=>new Promise(r=>{resolve=r})}];const task=e('import').onchange();return {task,resolve}}
    const a=pending(); edit('Newer edit'); a.resolve(JSON.stringify(sample())); await a.task;
    assert.equal(JSON.parse(read()).title,'Newer edit'); assert.match(e('status').textContent,/Workspace changed/);
    const b=pending(); await pick('import',JSON.stringify({...sample(),title:'Newer import'}));
    b.resolve(JSON.stringify(sample())); await b.task; assert.equal(JSON.parse(read()).title,'Newer import');
    const c=pending(); e('new').click(); c.resolve(JSON.stringify(sample())); await c.task; assert.equal(JSON.parse(read()).title,'Untitled');
  });
});


test('app transient ink never enters a concurrent save and stale frame export is suppressed', async () => {
  await boot(JSON.stringify(sample()), async ({e,edit,read,downloads,unload})=>{
    e('modeDirect').click();const canvas=e('board').children.find(x=>x.tag==='canvas');
    const button=e('board').children.flatMap(x=>x.children).find(x=>x.textContent==='Export PNG');
    const send=(kind,id=1,x=50)=>canvas['onpointer'+kind]({pointerId:id,clientX:x,clientY:50,button:0,isPrimary:true,preventDefault(){}});
    let callback;canvas.toBlob=fn=>{callback=fn};
    button.click();assert.equal(typeof callback,'function');
    send('down');send('move',1,70);assert.equal(button.disabled,true);assert.equal(unload(),true);
    edit('Concurrent synthetic edit');assert.deepEqual(JSON.parse(read()).shots[0].strokes,[]);
    send('up',2);assert.equal(button.disabled,true);
    send('cancel');assert.equal(button.disabled,false);assert.equal(unload(),false);
    callback(new Blob(['stale']));assert.equal(downloads.length,0);
    send('down');send('up',1,75);assert.equal(button.disabled,false);
    assert.deepEqual(JSON.parse(read()).shots[0].strokes,[{color:'#e74c53',points:[[.5,.5],[.75,.5]]}]);
    send('down');e('shots').children[1].click();send('up');
    assert.equal(JSON.parse(read()).shots[0].strokes.length,1);assert.deepEqual(JSON.parse(read()).shots[1].strokes,[]);
  });
});


test('workspace undo and redo restore persisted edits across project title and linked shot creation', async () => {
  await boot(JSON.stringify(sample()), async ({e,edit,read})=>{
    const original=JSON.parse(read());
    assert.equal(e('undoEdit').disabled,true);assert.equal(e('redoEdit').disabled,true);
    edit('Synthetic title');const titled=JSON.parse(read());e('addShot').click();const linked=JSON.parse(read());
    assert.equal(linked.shots.length,3);assert.deepEqual(linked.shots[2].links,['b1']);
    e('undoEdit').click();assert.deepEqual(JSON.parse(read()),titled);
    e('undoEdit').click();assert.deepEqual(JSON.parse(read()),original);
    assert.equal(e('undoEdit').disabled,true);assert.equal(e('title').value,original.title);
    e('redoEdit').click();e('redoEdit').click();assert.deepEqual(JSON.parse(read()),linked);
    assert.equal(e('redoEdit').disabled,true);e('undoEdit').click();edit('New branch');assert.equal(e('redoEdit').disabled,true);
  });
});

test('undo remains available for unsaved drafts and retry does not erase the redo branch', async () => {
  await boot(JSON.stringify(sample()), async ({e,edit,read,fail,unload})=>{
    fail(true);edit('Synthetic intermediate');edit('Synthetic unsaved');assert.equal(e('undoEdit').disabled,false);
    e('undoEdit').click();assert.equal(e('title').value,'Synthetic intermediate');assert.equal(e('redoEdit').disabled,false);
    assert.equal(unload(),true);fail(false);e('retrySave').click();assert.equal(e('redoEdit').disabled,false);
    e('redoEdit').click();assert.equal(JSON.parse(read()).title,'Synthetic unsaved');assert.equal(unload(),false);
    e('undoEdit').click();e('undoEdit').click();assert.equal(JSON.parse(read()).title,'The Signal');
    fail(true);edit('Unsaved again');e('undoEdit').click();assert.equal(unload(),false);assert.equal(e('retrySave').hidden,true);
  });
});

test('history resets only on successful replacement and cannot commit while ink is active', async () => {
  await boot(JSON.stringify(sample()), async ({e,edit,read,pick,fail})=>{
    edit('Synthetic prior');e('modeDirect').click();const canvas=e('board').children.find(x=>x.tag==='canvas');
    canvas.onpointerdown({pointerId:1,clientX:50,clientY:50,button:0,isPrimary:true,preventDefault(){}});
    assert.equal(e('undoEdit').disabled,true);e('undoEdit').click();assert.equal(e('title').value,'Synthetic prior');
    canvas.onpointercancel({pointerId:1});assert.equal(e('undoEdit').disabled,false);
    fail(true);e('new').click();assert.equal(e('undoEdit').disabled,false);assert.equal(e('title').value,'Synthetic prior');
    fail(false);await pick('import',JSON.stringify({...sample(),title:'Replacement'}));
    assert.equal(JSON.parse(read()).title,'Replacement');assert.equal(e('undoEdit').disabled,true);assert.equal(e('redoEdit').disabled,true);
    edit('After replacement');e('undoEdit').click();assert.equal(JSON.parse(read()).title,'Replacement');assert.equal(e('undoEdit').disabled,true);
  });
});


test('focused typing coalesces while persisting every edit; workspace shortcuts respect native text controls',async()=>{
  await boot(JSON.stringify(sample()),async({e,edit,read,events})=>{
    const title=e('title');title.onfocus();edit('A');assert.equal(JSON.parse(read()).title,'A');edit('AB');edit('ABC');
    assert.match(e('historyState').textContent,/1 undo/);title.onblur();
    const key=(k,extra={})=>{let prevented=false;events.get('keydown')({key:k,ctrlKey:true,preventDefault(){prevented=true},...extra});return prevented};
    assert.equal(key('z',{target:{closest:()=>true}}),false);assert.equal(JSON.parse(read()).title,'ABC');
    assert.equal(key('z',{isComposing:true}),false);assert.equal(key('z'),true);assert.equal(JSON.parse(read()).title,'The Signal');
    assert.equal(key('Z',{shiftKey:true}),true);assert.equal(JSON.parse(read()).title,'ABC');
    title.onfocus();edit('Next session');title.onblur();assert.equal(key('z'),true);assert.equal(JSON.parse(read()).title,'ABC');
    assert.equal(key('y'),true);assert.equal(JSON.parse(read()).title,'Next session');
  });
});
test('shot and cue repair controls perform explicit, independently reversible relinks',async()=>{
  const p=sample();p.blocks=p.blocks.filter(b=>b.id!=='b2');p.cues[0].links=['b2','b4'];
  await boot(JSON.stringify(p),async({e,read})=>{
    function find(node,pred){if(pred(node))return node;for(const child of node.children||[]){const hit=find(child,pred);if(hit)return hit}}
    function relink(root,target){const row=find(root,x=>x.className==='warn repair');assert.ok(row);const select=row.children.find(x=>x.tag==='select');const button=row.children.find(x=>x.textContent==='Relink');assert.equal(button.disabled,true);select.value=target;select.onchange();assert.equal(button.disabled,false);button.click()}
    relink(e('board'),'b3');assert.deepEqual(JSON.parse(read()).shots[0].links,['b3']);assert.deepEqual(JSON.parse(read()).shots[1].links,['b2']);
    relink(e('cues'),'b1');assert.deepEqual(JSON.parse(read()).cues[0].links,['b1','b4']);
    e('undoEdit').click();assert.deepEqual(JSON.parse(read()).cues[0].links,['b2','b4']);e('undoEdit').click();assert.deepEqual(JSON.parse(read()),p);
    e('redoEdit').click();e('redoEdit').click();assert.deepEqual(JSON.parse(read()).shots[0].links,['b3']);assert.deepEqual(JSON.parse(read()).cues[0].links,['b1','b4']);
  });
});


test('four creative modes and focus writing do not change stored data or create history',async()=>{
  await boot(JSON.stringify(sample()),async({e,read})=>{
    const raw=read();assert.equal(e('writePanel').hidden,false);assert.equal(e('directPanel').hidden,true);
    e('modeStructure').click();assert.equal(e('structurePanel').hidden,false);assert.equal(e('writePanel').hidden,true);assert.equal(e('sceneCards').children.length,1);
    e('modeDirect').click();assert.equal(e('directPanel').hidden,false);assert.equal(e('sequencePanel').hidden,true);
    e('modeSequence').click();assert.equal(e('directPanel').hidden,false);assert.equal(e('sequencePanel').hidden,false);assert.equal(e('sequenceList').children.length,3);
    e('modeWrite').click();e('focusMode').click();assert.equal(e('focusMode').textContent,'Exit focus writing');e('focusMode').click();
    assert.equal(e('writePanel').hidden,false);assert.equal(e('undoEdit').disabled,true);assert.equal(read(),raw);
  });
});
test('new scene and linked shot stay in the same v1 document across modes',async()=>{
  await boot(JSON.stringify(sample()),async({e,read})=>{
    e('addScene').click();const scene=JSON.parse(read()).blocks.at(-1);assert.equal(scene.type,'heading');
    e('modeStructure').click();assert.equal(e('sceneCards').children.length,2);e('modeWrite').click();e('addShot').click();
    const p=JSON.parse(read());assert.equal(p.version,1);assert.deepEqual(p.shots.at(-1).links,[scene.id]);assert.equal(e('directPanel').hidden,false);assert.equal(e('writePanel').hidden,true);
    e('undoEdit').click();assert.equal(JSON.parse(read()).shots.length,2);assert.equal(JSON.parse(read()).blocks.at(-1).id,scene.id);
  });
});


test('revision picker restores exact state, honors quota and rejects stale selection after replacement',async()=>{
  await boot(JSON.stringify(sample()),async({e,edit,read,fail,unload,pick})=>{
    const picker=e('revisionSelect'),go=e('restoreRevision');
    const ids=()=>picker.children.slice(1).map(x=>x.value);
    const choose=id=>{picker.value=id;picker.onchange();go.click()};
    const original=JSON.parse(read());const first=ids()[0];assert.equal(picker.disabled,true);
    edit('Intermediate');const middle=ids().at(-1);e('addShot').click();const latest=ids().at(-1),complete=JSON.parse(read());
    choose(first);assert.deepEqual(JSON.parse(read()),original);assert.equal(e('redoEdit').disabled,false);
    choose(latest);assert.deepEqual(JSON.parse(read()),complete);
    fail(true);choose(middle);assert.equal(e('title').value,'Intermediate');assert.deepEqual(JSON.parse(read()),complete);assert.equal(unload(),true);
    fail(false);e('retrySave').click();assert.equal(JSON.parse(read()).shots.length,2);choose(latest);assert.deepEqual(JSON.parse(read()),complete);
    await pick('import',JSON.stringify({...sample(),title:'Replacement'}));assert.equal(picker.disabled,true);
    choose(first);assert.equal(JSON.parse(read()).title,'Replacement');assert.equal(go.disabled,true);
  });
});
