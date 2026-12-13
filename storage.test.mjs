import test from 'node:test';
import assert from 'node:assert/strict';
import {sample} from './model.js';
import {openProjectStorage, PROJECT_KEY} from './storage.js';

function memory(initial = null) {
  let raw = initial, writes = 0;
  return {
    fail: false, failRead: false,
    getItem(key) { assert.equal(key, PROJECT_KEY); if (this.failRead) throw Error('read denied'); return raw; },
    setItem(key, value) { assert.equal(key, PROJECT_KEY); if (this.fail) throw Error('quota'); raw = value; writes++; },
    get raw() { return raw; }, get writes() { return writes; },
    external(value) { raw = value; }
  };
}

test('empty storage starts an unsaved sample; first edit saves v1 without changing IDs', () => {
  const store = memory(), session = openProjectStorage(() => store);
  assert.equal(session.state, 'draft'); assert.equal(store.writes, 0);
  session.project.title = 'Original synthetic edit';
  assert.equal(session.save(session.project), 'saved');
  assert.deepEqual(JSON.parse(store.raw), session.project);
  assert.equal(session.project.blocks[0].id, 'b1');
  assert.equal(session.save(session.project), 'saved'); assert.equal(store.writes, 1);
  const restored = openProjectStorage(() => store);
  assert.equal(restored.state, 'saved'); assert.deepEqual(restored.project, session.project);
});

test('malformed, empty and unsupported raw saves stay exactly recoverable; no overwrite', () => {
  for (const raw of ['', '{unfinished', '{"version":99}', 'null', '  malformed — λ\n']) {
    const store = memory(raw), session = openProjectStorage(() => store);
    assert.equal(session.state, 'recovery'); assert.equal(session.recoveryRaw, raw);
    session.project.title = 'Fallback draft';
    assert.equal(session.save(session.project), 'recovery');
    assert.equal(session.save(sample()), 'recovery');
    assert.equal(store.raw, raw); assert.equal(store.writes, 0);
  }
});

test('storage access failure never treats unknown existing data as empty', () => {
  const store = memory(JSON.stringify(sample())); store.failRead = true;
  const session = openProjectStorage(() => store); store.failRead = false;
  assert.equal(session.state, 'unavailable'); assert.equal(session.recoveryRaw, null);
  assert.equal(session.save(sample()), 'unavailable'); assert.equal(store.writes, 0);
  assert.equal(openProjectStorage(() => { throw Error('disabled'); }).state, 'unavailable');
});

test('quota failure preserves previous raw and draft; successful retry can save', () => {
  const original = JSON.stringify(sample()), store = memory(original);
  const session = openProjectStorage(() => store); session.project.title = 'Unsaved edit';
  store.fail = true;
  assert.equal(session.save(session.project), 'write-failed'); assert.equal(store.raw, original);
  assert.equal(session.project.title, 'Unsaved edit');
  store.fail = false;
  assert.equal(session.save(session.project), 'saved'); assert.equal(JSON.parse(store.raw).title, 'Unsaved edit');
});

test('invalid candidates and read failures do not replace a valid stored project', () => {
  const original = JSON.stringify(sample()), store = memory(original), session = openProjectStorage(() => store);
  assert.equal(session.save({...sample(), version: 2}), 'invalid'); assert.equal(store.raw, original);
  store.failRead = true;
  assert.equal(session.save(sample()), 'write-failed'); assert.equal(store.writes, 0);
  store.failRead = false;
  assert.equal(session.save(sample()), 'saved'); assert.equal(store.raw, original);
});

test('observed external changes permanently lock stale sessions without overwrite', () => {
  for (const original of [null, JSON.stringify(sample())]) {
    const store = memory(original), session = openProjectStorage(() => store);
    const other = JSON.stringify({...sample(), title: 'Other tab'});
    store.external(other); session.project.title = 'Stale tab';
    assert.equal(session.save(session.project), 'conflict'); assert.equal(store.raw, other);
    store.external(original);
    assert.equal(session.save(session.project), 'conflict'); assert.equal(store.writes, 0);
  }
});

test('recovery restoration requires the exact original and a valid candidate', () => {
  for (const original of ['', '{bad', '{"version":99}']) {
    const store = memory(original), session = openProjectStorage(() => store);
    const restored = {...sample(), title:'Synthetic restored'};
    assert.equal(session.restore(restored,null),'recovery');
    assert.equal(session.restore(restored,original+'x'),'recovery');
    assert.equal(session.restore({...restored,version:99},original),'invalid');
    assert.equal(store.raw,original); assert.equal(store.writes,0);
    assert.equal(session.restore(restored,original),'saved');
    assert.deepEqual(JSON.parse(store.raw),restored);
    restored.title='Synthetic next edit';
    assert.equal(session.save(restored),'saved');
    assert.equal(openProjectStorage(()=>store).project.title,'Synthetic next edit');
  }
});

test('recovery write failure retains original and allows a verified retry', () => {
  const original='{broken', store=memory(original), session=openProjectStorage(()=>store);
  store.fail=true;
  assert.equal(session.restore(sample(),original),'write-failed');
  assert.equal(store.raw,original); assert.equal(session.save(sample()),'recovery');
  store.fail=false;
  assert.equal(session.restore(sample(),original),'saved');
  assert.deepEqual(JSON.parse(store.raw),sample());
});

test('verified backup cannot override a newer observed storage value', () => {
  const original='{broken', store=memory(original), session=openProjectStorage(()=>store);
  const other=JSON.stringify({...sample(),title:'Other session'}); store.external(other);
  assert.equal(session.restore(sample(),original),'conflict');
  assert.equal(session.restore(sample(),original),'conflict');
  assert.equal(store.raw,other); assert.equal(store.writes,0);
});
