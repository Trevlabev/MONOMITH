import test from 'node:test';import assert from 'node:assert/strict';import {sample,valid,timing,missing,move,relinkMissing} from './model.js';test('sample, timing and stable links',()=>{const p=sample();assert.ok(valid(p));assert.equal(timing(p.shots)[1].start,4);assert.deepEqual(missing(p,['b2','gone']),['gone']);assert.ok(move(p.shots,'s2',-1));assert.equal(p.shots[0].id,'s2');assert.ok(valid({...p,blocks:p.blocks.filter(b=>b.id!=='b2')}))});test('reject malformed input',()=>{const p=sample();assert.equal(valid({...p,shots:[{...p.shots[0],duration:-1}]}),false);assert.equal(valid({...p,shots:[{...p.shots[0],image:'data:image/svg+xml;base64,AAAA'}]}),false);assert.equal(valid({...p,blocks:[p.blocks[0],p.blocks[0]]}),false)});
// MON-02A: preserve the v1 domain contract before persistence refactoring.
test('all screenplay types and Unicode survive JSON round-trip', () => {
  const p = sample();
  p.blocks = ['heading','action','character','dialogue','parenthetical','transition','note'].map((type,i) => ({id:`block-${i}`,type,text:`Scene ${i} — lumière` }));
  p.shots[0].links = ['block-0','block-3'];
  p.cues[0].links = ['block-3'];
  assert.ok(valid(p));
  assert.deepEqual(JSON.parse(JSON.stringify(p)), p);
  assert.ok(valid(JSON.parse(JSON.stringify(p))));
});
test('global identity and unresolved references survive reorder and deletion', () => {
  const p = sample();
  p.shots[0].links = ['b2','b4'];
  p.shots[1].links = ['b2','b4'];
  p.cues[0].links = ['b4','b2'];
  assert.equal(move(p.blocks,'b4',-1),true);
  assert.deepEqual(missing(p,p.shots[0].links),[]);
  p.blocks = p.blocks.filter(b => b.id !== 'b2');
  assert.ok(valid(p));
  for (const entry of [...p.shots,...p.cues]) {
    assert.deepEqual(missing(p,entry.links),['b2']);
    assert.ok(entry.links.includes('b4'));
  }
  p.cues[0].id = p.shots[0].id;
  assert.equal(valid(p),false);
});
test('empty project and boundary moves are safe', () => {
  const p = {version:1,title:'Empty',blocks:[],shots:[],cues:[]};
  assert.ok(valid(p));
  assert.deepEqual(timing(p.shots),[]);
  assert.deepEqual(missing(p,['missing']),['missing']);
  assert.equal(move(p.shots,'unknown',1),false);
  const s = sample();
  const before = structuredClone(s.shots);
  assert.equal(move(s.shots,'s1',-1),false);
  assert.equal(move(s.shots,'s2',1),false);
  assert.equal(move(s.shots,'unknown',1),false);
  assert.deepEqual(s.shots,before);
});
test('picture timings derive from shot order, not audio cues', () => {
  const p = sample();
  p.shots[0].duration = 0.5;
  p.shots[1].duration = 1.25;
  p.cues[0].start = 10;
  const cues = structuredClone(p.cues);
  assert.deepEqual(timing(p.shots),[{id:'s1',start:0,end:0.5},{id:'s2',start:0.5,end:1.75}]);
  assert.ok(move(p.shots,'s2',-1));
  assert.deepEqual(timing(p.shots),[{id:'s2',start:0,end:1.25},{id:'s1',start:1.25,end:1.75}]);
  assert.deepEqual(p.cues,cues);
});
test('duration, cue offset and ratio bounds', () => {
  for (const duration of [0.1,600]) {
    const p = sample(); p.shots[0].duration = duration; p.cues[0].duration = duration;
    assert.ok(valid(p));
  }
  for (const duration of [0,0.099,600.1,NaN,Infinity,'4']) {
    const p = sample(); p.shots[0].duration = duration; assert.equal(valid(p),false);
    const q = sample(); q.cues[0].duration = duration; assert.equal(valid(q),false);
  }
  for (const start of [0,120000]) { const p=sample(); p.cues[0].start=start; assert.ok(valid(p)); }
  for (const start of [-1,120001,Infinity]) { const p=sample(); p.cues[0].start=start; assert.equal(valid(p),false); }
  for (const ratio of ['2.40','1.85','1.78','1.33','1.00']) { const p=sample(); p.shots[0].ratio=ratio; assert.ok(valid(p)); }
  const p=sample(); p.shots[0].ratio='16:9'; assert.equal(valid(p),false);
});
test('schema, types, counts and text bounds fail closed', () => {
  for (const version of [0,2,'1',null]) assert.equal(valid({...sample(),version}),false);
  for (const input of [null,[],{},'project',42]) assert.equal(valid(input),false);
  const p=sample(); p.blocks[0].type='unsupported'; assert.equal(valid(p),false);
  const q=sample(); q.blocks[0].text='x'.repeat(20000); assert.ok(valid(q));
  q.blocks[0].text+='x'; assert.equal(valid(q),false);
  const r=sample(); r.blocks=Array.from({length:1000},(_,i)=>({id:`b-${i}`,type:'action',text:''})); assert.ok(valid(r));
  r.blocks.push({id:'extra',type:'action',text:''}); assert.equal(valid(r),false);
});
test('annotation bounds and raster envelope validation are non-mutating', () => {
  const p=sample();
  p.shots[0].strokes=[{color:'#e74c53',points:[[0,0],[1,1],[0.5,0.5]]}];
  p.shots[0].image='data:image/png;base64,AAAA'; // syntax only; not a decoded image fixture
  const before=structuredClone(p);
  assert.ok(valid(p)); assert.deepEqual(p,before);
  for (const points of [[],[[1.01,0]],[[0,-0.01]],[[0]],[[0,0,0]],[[NaN,0]]]) {
    const q=structuredClone(p); q.shots[0].strokes[0].points=points; assert.equal(valid(q),false);
  }
  for (const image of ['https://example.invalid/image.png','data:image/svg+xml;base64,AAAA','data:image/png;base64,!!!!']) {
    const q=structuredClone(p); q.shots[0].image=image; assert.equal(valid(q),false);
  }
});


test('explicit relink repairs only the selected owner and unresolved ID',()=>{
  const p=sample();p.blocks=p.blocks.filter(b=>b.id!=='b2');p.shots[0].links=['missing','b2','b4','b2'];p.cues[0].links=['b2','b4'];
  const before=structuredClone(p);
  assert.equal(relinkMissing(p,'s1','b2','b3'),true);
  assert.deepEqual(p.shots[0].links,['missing','b3','b4','b3']);
  assert.deepEqual(p.shots[1],before.shots[1]);assert.deepEqual(p.cues,before.cues);assert.deepEqual(p.blocks,before.blocks);
  assert.equal(relinkMissing(p,'a1','b2','b1'),true);assert.deepEqual(p.cues[0].links,['b1','b4']);assert.ok(valid(p));
});
test('invalid, live-source, duplicate-target and stale relink requests never mutate a project',()=>{
  const p=sample();p.shots[0].links=['gone','b2'];const before=structuredClone(p);
  for(const args of [['s1','gone','b2'],['s1','gone','absent'],['s1','b2','b1'],['missing','gone','b1'],['s1','stale','b1'],['b1','gone','b1']]){
    assert.equal(relinkMissing(p,...args),false);assert.deepEqual(p,before);
  }
});
