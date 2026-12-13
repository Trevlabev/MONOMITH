import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,valid,move,missing} from './model.js';
import {createHistory} from './history.js';

test('history round trips project edits and does not alias mutable state',()=>{
  const p=sample(),original=structuredClone(p),h=createHistory(p);
  p.title='Synthetic revision';p.blocks[1].text='New action';p.shots[0].notes='Direction';p.cues[0].duration=2;
  const edited=structuredClone(p);assert.equal(h.record(p),true);assert.equal(h.record(p),false);
  p.title='unrecorded';const u=h.undo();assert.deepEqual(u,original);u.title='mutated return';
  assert.equal(h.undo(),null);assert.deepEqual(h.redo(),edited);assert.equal(h.redo(),null);assert.deepEqual(h.undo(),original);
});
test('undo restores deleted block identity and unresolved links without rewriting targets',()=>{
  const p=sample(),h=createHistory(p);p.blocks=p.blocks.filter(x=>x.id!=='b2');assert.ok(valid(p));h.record(p);
  assert.deepEqual(missing(p,p.shots[0].links),['b2']);const before=h.undo();assert.equal(before.blocks[1].id,'b2');assert.deepEqual(missing(before,before.shots[0].links),[]);
  const after=h.redo();assert.deepEqual(after,p);assert.deepEqual(after.shots[0].links,['b2']);
});
test('history retains exact source artwork, normalized ink and shot order',()=>{
  const p=sample();p.shots[0].image='data:image/png;base64,AAAA';const h=createHistory(p);const before=structuredClone(p);
  p.shots[0].strokes.push({color:'#e74c53',points:[[0,0],[1,1]]});move(p.shots,'s1',1);h.record(p);
  assert.deepEqual(h.undo(),before);assert.deepEqual(h.redo(),p);assert.equal(p.shots[1].image,before.shots[0].image);
});
test('new edits after undo truncate redo, no-op edits preserve it',()=>{
  const p=sample(),h=createHistory(p);p.title='First';h.record(p);p.title='Second';h.record(p);
  const first=h.undo();assert.equal(h.record(first),false);assert.equal(h.info().redo,1);
  first.title='Branch';h.record(first);assert.equal(h.redo(),null);assert.equal(h.undo().title,'First');assert.equal(h.undo().title,'The Signal');
});
test('state and payload limits evict oldest revisions and oversized projects do not retain history',()=>{
  const p=sample(),h=createHistory(p,{maxStates:3,maxBytes:100000});
  for(let i=0;i<5;i++){p.title='Edit '+i;h.record(p)}
  assert.equal(h.info().undo,2);assert.equal(h.info().reason,'limit');assert.equal(h.undo().title,'Edit 3');assert.equal(h.undo().title,'Edit 2');assert.equal(h.undo(),null);
  const budget=JSON.stringify(sample()).length*2+100;const small=createHistory(sample(),{maxBytes:budget});
  const q=sample();q.title='New';small.record(q);assert.equal(small.info().undo,0);assert.ok(small.info().bytes<=budget);
  q.blocks[0].text='x'.repeat(20000);assert.equal(small.record(q),false);assert.equal(small.info().bytes,0);assert.equal(small.info().reason,'limit');assert.equal(small.undo(),null);
  q.blocks[0].text='Reduced';small.record(q);assert.equal(small.info().undo,0);q.title='Again';small.record(q);assert.ok(small.info().bytes<=budget);
});
test('invalid states and project replacement reset history rather than resurrect unrelated content',()=>{
  const p=sample(),h=createHistory(p);p.title='First';h.record(p);p.version=99;assert.equal(h.record(p),false);assert.equal(h.info().reason,'invalid');assert.equal(h.undo(),null);
  const newProject={version:1,title:'New',blocks:[],shots:[],cues:[]};h.reset(newProject);assert.equal(h.info().undo,0);assert.equal(h.info().redo,0);assert.equal(h.info().reason,'');
  newProject.title='New revision';h.record(newProject);assert.equal(h.undo().title,'New');assert.equal(h.undo(),null);
  assert.throws(()=>createHistory(sample(),{maxStates:0}));
});
