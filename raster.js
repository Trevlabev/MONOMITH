// Raster validation is separate from the v1 structural schema. Never rewrite source bytes.
export const MAX_PIXELS = 20000000;
const MAX_DATA_URL = 1800000, MAX_FILE = 1300000;
const ascii = (b,p,n) => String.fromCharCode(...b.subarray(p,p+n));
const le24 = (b,p) => b[p]+b[p+1]*256+b[p+2]*65536;
const bad = () => { throw Error('Invalid raster signature or header'); };
function bounds(width,height){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>MAX_PIXELS) throw Error('Image exceeds 20 megapixels or has invalid dimensions');
  return {width,height};
}
export function inspectRaster(b,mime){
  const d=new DataView(b.buffer,b.byteOffset,b.byteLength);
  if(mime==='image/png'){
    if(b.length<33||![137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v)||d.getUint32(8)!==13||ascii(b,12,4)!=='IHDR')bad();
    return bounds(d.getUint32(16),d.getUint32(20));
  }
  if(mime==='image/jpeg'){
    if(b.length<4||b[0]!==255||b[1]!==216)bad();
    let p=2;
    while(p<b.length){
      if(b[p++]!==255)bad();
      while(b[p]===255)p++;
      const m=b[p++];
      if(m===218||m===217||p+2>b.length)bad();
      const size=d.getUint16(p);
      if(size<2||p+size>b.length)bad();
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(m)){
        if(size<8)bad();return bounds(d.getUint16(p+5),d.getUint16(p+3));
      }
      p+=size;
    }
    bad();
  }
  if(mime==='image/webp'){
    if(b.length<20||ascii(b,0,4)!=='RIFF'||ascii(b,8,4)!=='WEBP'||d.getUint32(4,true)+8!==b.length)bad();
    const tag=ascii(b,12,4),size=d.getUint32(16,true);
    if(20+size+(size%2)>b.length)bad();
    if(tag==='VP8X'&&size===10)return bounds(1+le24(b,24),1+le24(b,27));
    if(tag==='VP8L'&&size>=5&&b[20]===47){const bits=d.getUint32(21,true);return bounds(1+(bits&16383),1+((bits>>>14)&16383));}
    if(tag==='VP8 '&&size>=10&&(b[20]&1)===0&&b[23]===157&&b[24]===1&&b[25]===42)return bounds(d.getUint16(26,true)&16383,d.getUint16(28,true)&16383);
    bad();
  }
  bad();
}
export function inspectDataUrl(url){
  if(typeof url!=='string'||url.length>MAX_DATA_URL)throw Error('Image data exceeds project limit');
  const match=/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(url);
  if(!match||match[2].length%4!==0)bad();
  const bytes=Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0));
  return inspectRaster(bytes,match[1]);
}
export async function decodeRaster(url,createImage=()=>new Image()){
  inspectDataUrl(url);
  const im=createImage();im.src=url;
  let timeout;
  try{
    await Promise.race([im.decode(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Image decode timed out')),15000)})]);
    bounds(im.naturalWidth,im.naturalHeight);
    return im;
  }finally{clearTimeout(timeout)}
}
export async function readRasterFile(file){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>MAX_FILE)throw Error('Use PNG, JPEG or WebP under 1.3 MB');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(bytes.length>MAX_FILE)throw Error('Image exceeds 1.3 MB');
  inspectRaster(bytes,file.type);
  let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return 'data:'+file.type+';base64,'+btoa(binary);
}
export async function validateProjectImages(project,check=()=>{},decode=decodeRaster){
  for(const shot of project.shots){check();if(shot.image)await decode(shot.image);check();}
}
