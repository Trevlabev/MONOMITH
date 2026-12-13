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
  function element() {
    return {textContent:'', value:'', hidden:false, children:[], dataset:{}, style:{},
      classList:{toggle(){}}, append(...children){this.children.push(...children)},
      replaceChildren(...children){this.children=children}, setAttribute(){}, click(){this.onclick?.()},
      getContext(){return new Proxy({}, {get:()=>()=>{}})}};
  }
  for (const id of ids) elements.set(id, element());
  const events = new Map(), downloads = [];
  let fail = false;
  const store = {getItem(key){assert.equal(key, PROJECT_KEY); return raw},
    setItem(key,value){assert.equal(key, PROJECT_KEY); if(fail)throw Error('quota'); raw=value}};
  const previous = Object.fromEntries(['document','window','localStorage'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  const oldCreate = URL.createObjectURL, oldRevoke = URL.revokeObjectURL;
  try {
    Object.defineProperties(globalThis, {
      document:{configurable:true,value:{getElementById:id=>elements.get(id),createElement:element,querySelectorAll:()=>[]}},
      window:{configurable:true,value:{addEventListener:(type,fn)=>events.set(type,fn)}},
      localStorage:{configurable:true,value:store}
    });
    URL.createObjectURL=blob=>{downloads.push(blob);return 'blob:synthetic'};
    URL.revokeObjectURL=()=>{};
    await import(`./app.js?test=${Math.random()}`);
    const e=id=>elements.get(id), edit=title=>{e('title').value=title;e('title').oninput()};
    const unload=()=>{let prevented=false;events.get('beforeunload')({preventDefault(){prevented=true}});return prevented};
    await run({e,edit,unload,downloads,read:()=>raw,fail:value=>{fail=value}});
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
