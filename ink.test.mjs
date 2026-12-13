import test from 'node:test';
import assert from 'node:assert/strict';
import {bindInk} from './ink.js';

function harness(){
  let captured=null,ink='#e74c53',allowed=true,starts=0,failCapture=false;
  const previews=[],results=[];
  const c={getBoundingClientRect:()=>({left:10,top:20,width:100,height:50}),
    setPointerCapture:id=>{if(failCapture)throw Error('capture failed');captured=id},
    hasPointerCapture:id=>captured===id,
    releasePointerCapture:id=>{captured=null;c.onlostpointercapture({pointerId:id})}};
  const controller=bindInk(c,{canStart:()=>allowed,color:()=>ink,onStart:()=>starts++,preview:(...args)=>previews.push(args),finish:s=>results.push(s)});
  const send=(kind,id,x=60,y=45,extra={})=>c['onpointer'+kind]({pointerId:id,clientX:x,clientY:y,button:0,isPrimary:true,preventDefault(){},...extra});
  return {c,controller,send,previews,results,get starts(){return starts},color:v=>ink=v,allow:v=>allowed=v,failCapture:()=>failCapture=true};
}
test('only owning pointer commits once, with original color and normalized final endpoint',()=>{
  const h=harness();h.send('down',1);h.color('#ffffff');h.send('down',2);h.send('move',2,100,100);h.send('up',2);h.send('cancel',2);
  assert.equal(h.controller.active(),true);assert.deepEqual(h.results,[]);assert.equal(h.previews.length,1);
  h.send('move',1,200,0);h.send('up',1,10,70);h.send('up',1);
  assert.deepEqual(h.results,[{color:'#e74c53',points:[[.5,.5],[1,0],[0,1]]}]);assert.equal(h.controller.active(),false);assert.ok(h.previews.every(x=>x[0]==='#e74c53'));
});
test('cancel, lost capture and explicit discard never commit transient ink',()=>{
  for(const mode of ['cancel','lost','discard','detach']){
    const h=harness();h.send('down',7);h.send('move',7,15,25);
    if(mode==='cancel')h.send('cancel',7);else if(mode==='lost')h.c.onlostpointercapture({pointerId:7});else h.controller.discard(mode!=='detach');
    h.send('up',7);assert.equal(h.controller.active(),false);assert.deepEqual(h.results,mode==='detach'?[]:[null]);
  }
});
test('bounds, duplicate points, point limit and single-point taps',()=>{
  const h=harness();h.send('down',1);h.send('move',1);h.send('up',1);assert.deepEqual(h.results[0].points,[[.5,.5]]);
  h.send('down',2);for(let i=0;i<700;i++)h.send('move',2,10+i%99,20+i%49);h.send('up',2);
  assert.equal(h.results[1].points.length,500);assert.ok(h.results[1].points.flat().every(x=>Number.isFinite(x)&&x>=0&&x<=1));
});
test('unready canvas, nonprimary input, wrong button and failed capture never start',()=>{
  const h=harness();h.allow(false);h.send('down',1);h.allow(true);h.send('down',1,60,45,{button:2});h.send('down',2,60,45,{isPrimary:false});h.send('down',3,NaN,45);h.failCapture();h.send('down',4);
  assert.equal(h.starts,0);assert.equal(h.controller.active(),false);assert.deepEqual(h.results,[]);
});
