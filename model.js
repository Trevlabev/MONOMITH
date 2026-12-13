function sample(){return {version:1,title:"The Signal",blocks:[{id:"b1",type:"heading",text:"EXT. OBSERVATORY - NIGHT"},{id:"b2",type:"action",text:"A distant light flickers over an empty valley."},{id:"b3",type:"character",text:"RADIO OPERATOR (V.O.)"},{id:"b4",type:"dialogue",text:"If anyone is listening, keep the light on."}],shots:[{id:"s1",title:"Valley",links:["b2"],duration:4,ratio:"2.40",preset:"wide",image:"",notes:"Establish isolation.",strokes:[]},{id:"s2",title:"Light",links:["b2"],duration:3,ratio:"2.40",preset:"close",image:"",notes:"Find a point of hope.",strokes:[]}],cues:[{id:"a1",title:"Radio operator",links:["b4"],start:1,duration:5}]}}
function valid(p){const str=(x,n)=>typeof x==="string"&&x.length<=n, num=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b, arr=(x,n)=>Array.isArray(x)&&x.length<=n, id=x=>str(x,100)&&x.length>0, links=x=>arr(x,200)&&x.every(id), types=["heading","action","character","dialogue","parenthetical","transition","note"];if(!p||p.version!==1||!str(p.title,200)||!arr(p.blocks,1000)||!arr(p.shots,200)||!arr(p.cues,200))return false;const all=[...p.blocks,...p.shots,...p.cues];return all.every(x=>x&&id(x.id))&&new Set(all.map(x=>x.id)).size===all.length&&p.blocks.every(x=>types.includes(x.type)&&str(x.text,20000))&&p.shots.every(x=>str(x.title,200)&&links(x.links)&&num(x.duration,.1,600)&&["2.40","1.85","1.78","1.33","1.00"].includes(x.ratio)&&["blank","wide","medium","close"].includes(x.preset)&&str(x.notes,10000)&&str(x.image,1800000)&&(!x.image||/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(x.image))&&arr(x.strokes,200)&&x.strokes.every(s=>s&&["#e74c53","#25242a","#ffffff"].includes(s.color)&&arr(s.points,500)&&s.points.length>0&&s.points.every(q=>arr(q,2)&&q.length===2&&q.every(v=>num(v,0,1)))))&&p.cues.every(x=>str(x.title,200)&&links(x.links)&&num(x.start,0,120000)&&num(x.duration,.1,600))}
function timing(shots){let t=0;return shots.map(s=>{let a=t;t+=s.duration;return {id:s.id,start:a,end:t}})}
function missing(p,links){return links.filter(id=>!p.blocks.some(b=>b.id===id))}
function move(list,id,delta){const i=list.findIndex(x=>x.id===id),j=i+delta;if(i<0||j<0||j>=list.length)return false;[list[i],list[j]]=[list[j],list[i]];return true}
// Replace only the explicitly named unresolved identity. Keep link order,
// multiplicity, owner ID and unrelated references unchanged.
function relinkMissing(p,ownerId,oldId,newId){
  if(!valid(p)||!p.blocks.some(b=>b.id===newId)||p.blocks.some(b=>b.id===oldId))return false;
  const owner=[...p.shots,...p.cues].find(x=>x.id===ownerId);
  if(!owner||!owner.links.includes(oldId)||owner.links.includes(newId))return false;
  owner.links=owner.links.map(id=>id===oldId?newId:id);return true;
}
export {sample,valid,timing,missing,move,relinkMissing};
