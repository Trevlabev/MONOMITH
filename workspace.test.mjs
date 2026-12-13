import test from 'node:test';
import assert from 'node:assert/strict';
import {sample} from './model.js';
import {scenes,visiblePanels} from './workspace.js';

test('scene outline preserves authored order and stable block IDs without mutating project',()=>{
  const p=sample();p.blocks.unshift({id:'intro',type:'note',text:'Opening note'});p.blocks.push({id:'s3-heading',type:'heading',text:'INT. STUDIO - DAY'},{id:'after',type:'action',text:'A second scene'});
  const raw=JSON.stringify(p),groups=scenes(p);
  assert.deepEqual(groups.map(x=>x.id),['intro','b1','s3-heading']);assert.equal(groups[0].title,'Opening passages');assert.deepEqual(groups[1].blocks.map(x=>x.id),['b1','b2','b3','b4']);assert.deepEqual(groups[1].shots.map(x=>x.id),['s1','s2']);assert.deepEqual(groups[1].cues.map(x=>x.id),['a1']);assert.equal(JSON.stringify(p),raw);
});
test('scene grouping counts multiple links only once within a scene and across scene perspectives',()=>{
  const p=sample();p.blocks.push({id:'b5',type:'heading',text:''});p.shots[0].links=['b1','b2','b5','missing'];p.cues[0].links=['b5'];
  const [first,second]=scenes(p);assert.equal(first.shots.length,2);assert.equal(second.shots.length,1);assert.equal(second.title,'Untitled scene');assert.equal(second.cues.length,1);assert.equal(p.shots[0].links.length,4);
  assert.deepEqual(scenes({blocks:[],shots:[],cues:[]}),[]);
});
test('four modes expose the relevant creative surface and share the picture canvas',()=>{
  assert.deepEqual(visiblePanels('write'),{write:true,structure:false,direct:false,sequence:false,context:true});
  assert.deepEqual(visiblePanels('structure'),{write:false,structure:true,direct:false,sequence:false,context:false});
  assert.deepEqual(visiblePanels('direct'),{write:false,structure:false,direct:true,sequence:false,context:true});
  assert.deepEqual(visiblePanels('sequence'),{write:false,structure:false,direct:true,sequence:true,context:true});
});
