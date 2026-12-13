import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectRaster,inspectDataUrl,decodeRaster,readRasterFile,validateProjectImages} from './raster.js';

const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAFUlEQVR4nGO8I6fBwMDAwMDAxAADABVUASbOS5W0AAAAAElFTkSuQmCC';
const webp='data:image/webp;base64,UklGRjoAAABXRUJQVlA4IC4AAACQAQCdASoDAAIAAUAmJaACdLoAA5gA/vBsr/3HYG68W//gTv/gTv/gTv/AAAAA';
const bytes=url=>Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
const url=(mime,b)=>'data:'+mime+';base64,'+btoa(String.fromCharCode(...b));

test('raster signatures and predecode dimensions for PNG, JPEG and WebP variants',()=>{
  assert.deepEqual(inspectDataUrl(png),{width:3,height:2});
  assert.deepEqual(inspectDataUrl(webp),{width:3,height:2});
  // Synthetic header-only JPEG: actual payload decoding is a separate gate.
  const jpeg=Uint8Array.from([255,216,255,224,0,4,0,0,255,192,0,8,8,0,2,0,3,1]);
  assert.deepEqual(inspectRaster(jpeg,'image/jpeg'),{width:3,height:2});
  for(const [tag,payload] of [['VP8X',[0,0,0,0,2,0,0,1,0,0]],['VP8L',[47,2,64,0,0]]]){
    const b=Uint8Array.from([...Buffer.from('RIFF'),0,0,0,0,...Buffer.from('WEBP'+tag),payload.length,0,0,0,...payload,...(payload.length%2?[0]:[])]);
    new DataView(b.buffer).setUint32(4,b.length-8,true);
    assert.deepEqual(inspectRaster(b,'image/webp'),{width:3,height:2});
  }
});
test('invalid data URLs, MIME mismatches and truncated headers fail closed',()=>{
  for(const value of ['data:image/png;base64,AAAA','data:image/svg+xml;base64,AAAA',png.replace('image/png','image/jpeg'),png.slice(0,-1),'data:image/png;base64,===='])assert.throws(()=>inspectDataUrl(value));
  for(const length of [0,10,20,32])assert.throws(()=>inspectRaster(bytes(png).slice(0,length),'image/png'));
  assert.throws(()=>inspectRaster(bytes(webp).slice(0,-1),'image/webp'));
  assert.throws(()=>inspectRaster(Uint8Array.from([255,216,255,224,0,100]),'image/jpeg'));
});
test('predecode pixel limit prevents oversized input reaching image factory',async()=>{
  const b=bytes(png),view=new DataView(b.buffer);view.setUint32(16,5001);view.setUint32(20,4000);
  let created=false;
  await assert.rejects(decodeRaster(url('image/png',b),()=>{created=true}),/20 megapixels/);
  assert.equal(created,false);
  view.setUint32(16,5000);assert.deepEqual(inspectRaster(b,'image/png'),{width:5000,height:4000});
  view.setUint32(16,0);assert.throws(()=>inspectRaster(b,'image/png'));
});
test('decode failure and postdecode dimension limits reject before acceptance',async()=>{
  const image={naturalWidth:3,naturalHeight:2,decode:async()=>{}};
  assert.equal(await decodeRaster(png,()=>image),image);assert.equal(image.src,png);
  await assert.rejects(decodeRaster(png,()=>({...image,decode:async()=>{throw Error('bad payload')}})),/bad payload/);
  await assert.rejects(decodeRaster(png,()=>({...image,naturalWidth:10000,naturalHeight:10000})),/20 megapixels/);
});
test('file read preserves exact original bytes and rejects mismatch and oversize',async()=>{
  const data=bytes(png),file={type:'image/png',size:data.length,arrayBuffer:async()=>data.buffer};
  assert.equal(await readRasterFile(file),png);
  await assert.rejects(readRasterFile({...file,type:'image/jpeg'}),/signature/);
  await assert.rejects(readRasterFile({...file,size:1300001}),/1.3 MB/);
});
test('project image checks are sequential and cancel before decoding remaining shots',async()=>{
  const project={shots:[{image:png},{image:''},{image:webp}]};const seen=[];
  await validateProjectImages(project,()=>{},async value=>{seen.push(value)});assert.deepEqual(seen,[png,webp]);
  let cancelled=false;seen.length=0;
  await assert.rejects(validateProjectImages(project,()=>{if(cancelled)throw Error('cancelled')},async value=>{seen.push(value);cancelled=true}),/cancelled/);
  assert.deepEqual(seen,[png]);
});
