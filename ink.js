// A gesture is transient until its owning pointer completes it. No project mutation here.
export function bindInk(canvas,{canStart,color,onStart,preview,finish}){
  let pending=null;
  const point=e=>{
    const r=canvas.getBoundingClientRect();
    if(!(r.width>0&&r.height>0)||![e.clientX,e.clientY,r.left,r.top].every(Number.isFinite))return null;
    const clamp=v=>Math.max(0,Math.min(1,v));
    return [clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height)];
  };
  function append(e){
    if(!pending||e.pointerId!==pending.id||pending.stroke.points.length>=500)return;
    const b=point(e),a=pending.stroke.points.at(-1);
    if(!b||(a[0]===b[0]&&a[1]===b[1]))return;
    pending.stroke.points.push(b);preview(pending.stroke.color,a,b);
  }
  function end(commit,redraw=true){
    if(!pending)return false;
    const {id,stroke}=pending;pending=null;
    try{if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)}catch{/* capture may already be lost */}
    if(redraw)finish(commit?stroke:null);
    return true;
  }
  canvas.onpointerdown=e=>{
    if(pending||e.button!==0||e.isPrimary===false||!canStart())return;
    const q=point(e);if(!q)return;
    try{canvas.setPointerCapture(e.pointerId)}catch{return}
    pending={id:e.pointerId,stroke:{color:color(),points:[q]}};
    onStart();preview(pending.stroke.color,null,q);e.preventDefault();
  };
  canvas.onpointermove=append;
  canvas.onpointerup=e=>{if(pending?.id===e.pointerId){append(e);end(true)}};
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(pending?.id===e.pointerId)end(false)};
  return {active:()=>pending!==null,discard:(redraw=true)=>end(false,redraw)};
}
