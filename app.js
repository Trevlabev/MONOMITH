import {valid,timing,missing,move} from './model.js';
import {openProjectStorage} from './storage.js';
import {decodeRaster,readRasterFile,validateProjectImages} from './raster.js';
import {bindInk} from './ink.js';
import {createHistory} from './history.js';
const $=id=>document.getElementById(id),uid=()=>crypto.randomUUID?.()||('id-'+Date.now()+'-'+Math.random());
const storage=openProjectStorage(()=>localStorage);
let p=storage.project,block,shot,cursor=0,timer=null,epoch=0,dirty=false;
let saveState=storage.state, editEpoch=0, replaceEpoch=0, verifyEpoch=0;
let verifiedOriginal=null,verifiedDraft=null,activeInk=null;
const history=createHistory(p);
const status=t=>$('status').textContent=t;
const saveMessages={draft:'Sample workspace — not saved yet',saved:'Saved locally',recovery:'Recovery mode — original saved data preserved; edits are not saved. Export and verify original before importing a repaired project.',unavailable:'Storage unavailable — edits are not saved. Export JSON and reload.',conflict:'Saved data changed elsewhere — export your draft and reload; local saving stopped.',invalid:'Unsaved — project validation failed. Export JSON for recovery.', 'write-failed':'Unsaved — local storage full or unavailable. Export JSON or retry saving.'};
const draftText=()=>JSON.stringify(p,null,2);
function showBackup(){
  const recovery=saveState==='recovery';
  $('backupTools').hidden=!dirty&&!recovery;
  $('backupState').textContent=[recovery?(verifiedOriginal!==null?'Original backup verified.':'Export original saved data, then verify that file.'):null,dirty?(verifiedDraft!==null?'Draft backup verified.':'Export JSON, then verify that file before replacing unsaved edits.'):null].filter(Boolean).join(' ');
}
function showSave(state){saveState=state;$('saveState').textContent=saveMessages[state];$('saveState').classList.toggle('warn',state!=='saved'&&state!=='draft');$('retrySave').hidden=state!=='write-failed';showBackup()}
showSave(storage.state);
$('rawRecovery').hidden=storage.recoveryRaw===null;
$('rawRecovery').onclick=()=>{if(storage.recoveryRaw!==null)dl('monomith-original-save.txt',new Blob([storage.recoveryRaw],{type:'text/plain;charset=utf-8'}))};
$('retrySave').onclick=()=>save();
$('verifyBackup').onchange=async()=>{
  const f=$('verifyBackup').files[0];$('verifyBackup').value='';if(!f)return;
  const ticket=++verifyEpoch;
  try{
    if(f.size>24000000)throw Error('Backup file too large');
    const raw=await f.text();if(ticket!==verifyEpoch)return;
    let matched=false;
    if(saveState==='recovery'&&raw===storage.recoveryRaw){verifiedOriginal=raw;matched=true}
    if(dirty&&raw===draftText()){verifiedDraft=raw;matched=true}
    if(!matched)throw Error('File does not exactly match the original save or current draft');
    showBackup();status('Backup file verified locally');
  }catch(e){if(ticket===verifyEpoch)status('Backup verification rejected: '+e.message)}
};
window.addEventListener('beforeunload',event=>{if(dirty||activeInk?.active()){event.preventDefault();event.returnValue=''}});
window.addEventListener('blur',()=>activeInk?.discard());
window.addEventListener('keydown',event=>{if(event.key==='Escape'&&activeInk?.discard())event.preventDefault()});
block=p.blocks[0]?.id;shot=p.shots[0]?.id;
function showHistory(){
  const h=history.info(),busy=activeInk?.active();
  $('undoEdit').disabled=!!busy||h.undo===0;$('redoEdit').disabled=!!busy||h.redo===0;
  $('historyState').textContent=`Session history (resets on reload): ${h.undo} undo / ${h.redo} redo${h.reason==='limit'?' · history limit reached':h.reason==='invalid'?' · invalid state, history cleared':''}`;
}
function persist(){editEpoch++;verifiedDraft=null;const state=storage.save(p);dirty=state!=='saved';showSave(state);status(state==='saved'?'Saved locally':'Draft remains in memory — export JSON')}
function save(){history.record(p);persist();showHistory()}
function restoreEdit(direction){
  if(activeInk?.active())return;
  const next=history[direction]();if(!next)return;
  p=next;block=p.blocks.some(b=>b.id===block)?block:p.blocks[0]?.id;
  shot=p.shots.some(s=>s.id===shot)?shot:p.shots[0]?.id;
  persist();render();
}
$('undoEdit').onclick=()=>restoreEdit('undo');$('redoEdit').onclick=()=>restoreEdit('redo');
function replaceProject(candidate,kind){
  if(activeInk?.active()){status('Replacement blocked: finish or cancel the current annotation first.');return false}
  if(!valid(candidate)){status('Replacement rejected: invalid project');return false}
  const recovering=saveState==='recovery';
  if(recovering&&(kind!=='import'||verifiedOriginal===null)){
    status('Replacement blocked: verify the original recovery file, then import a repaired project.');return false;
  }
  if(dirty&&verifiedDraft!==draftText()){
    verifiedDraft=null;showBackup();status('Replacement blocked: export and verify the current unsaved draft.');return false;
  }
  const prompt=recovering?'Restore this project using your verified original backup?':kind==='new'?'Create empty project? Export a backup first.':'Replace workspace? Export a backup first.';
  if(!confirm(prompt+(dirty?' Your verified draft file will be needed to restore unsaved edits.':'')))return false;
  const state=recovering?storage.restore(candidate,verifiedOriginal):storage.save(candidate);
  if(state!=='saved'){
    if(state==='conflict'){dirty=true;showSave(state)}
    status('Replacement rejected: '+(state==='write-failed'?'candidate could not be saved.':saveMessages[state])+ ' Current workspace retained.');return false;
  }
  p=candidate;block=p.blocks[0]?.id;shot=p.shots[0]?.id;cursor=0;
  history.reset(p);editEpoch++;verifyEpoch++;verifiedDraft=null;verifiedOriginal=null;dirty=false;showSave('saved');status('Saved locally');render();return true;
}
function el(tag,t,cls){const x=document.createElement(tag);if(t!==undefined)x.textContent=t;if(cls)x.className=cls;return x}
function btn(t,fn){const b=el('button',t);b.type='button';b.onclick=fn;return b}
function label(t,x){const l=el('label',t);l.append(x);return l}
function input(v,type,fn,attrs={}){const x=el('input');x.type=type;x.value=v;Object.assign(x,attrs);x.onchange=()=>fn(x.value);return x}
function select(vals,v,fn){const x=el('select');for(const t of vals)x.append(el('option',t));x.value=v;x.onchange=()=>fn(x.value);return x}
function area(v,fn,max=20000){const x=el('textarea');x.value=v;x.maxLength=max;x.oninput=()=>fn(x.value);return x}
function changed(){save();render()}
function dl(name,blob){const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function stop(){if(timer!==null)clearInterval(timer);timer=null;$('play').textContent='Play picture'}
function script(){const root=$('blocks');root.replaceChildren();for(const b of p.blocks){const d=el('div',undefined,'block'+(b.id===block?' selected':''));d.dataset.type=b.type;const row=el('div',undefined,'tools');row.append(btn(b.id===block?'Selected':'Select',()=>{block=b.id;render()}),select(['heading','action','character','dialogue','parenthetical','transition','note'],b.type,v=>{b.type=v;changed()}),btn('↑',()=>{if(move(p.blocks,b.id,-1))changed()}),btn('↓',()=>{if(move(p.blocks,b.id,1))changed()}),btn('Delete',()=>{if(confirm('Delete block? References remain unresolved.')){p.blocks=p.blocks.filter(x=>x!==b);if(block===b.id)block=p.blocks[0]?.id;changed()}}));d.append(row,area(b.text,v=>{b.text=v;save();document.querySelectorAll('[data-label]').forEach(e=>{if(e.dataset.label===b.id)e.textContent=b.type+': '+b.text.slice(0,100)})}));root.append(d)}}
const readyFrames=new WeakMap();
function draw(s,c,token,exportButton){readyFrames.set(c,false);exportButton.disabled=true;const w=960,h=Math.round(w/+s.ratio);c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle='#eae6dc';g.fillRect(0,0,w,h);function overlay(){g.setLineDash([8,8]);g.strokeStyle='#999';g.lineWidth=2;g.strokeRect(12,12,w-24,h-24);g.setLineDash([]);for(const st of s.strokes){g.strokeStyle=st.color;g.fillStyle=st.color;g.lineWidth=4;g.lineCap='round';g.beginPath();st.points.forEach((q,i)=>i?g.lineTo(q[0]*w,q[1]*h):g.moveTo(q[0]*w,q[1]*h));if(st.points.length===1){const q=st.points[0];g.arc(q[0]*w,q[1]*h,2,0,Math.PI*2);g.fill()}else g.stroke()}}function preset(){if(s.preset!=='blank'){g.fillStyle='#a8ada8';g.strokeStyle='#555961';g.lineWidth=4;g.beginPath();g.moveTo(0,h*.74);g.lineTo(w,h*.74);g.stroke();const z=s.preset==='wide'?.18:s.preset==='medium'?.33:.60;for(const x of [w*.36,w*.66]){const r=h*z*.24,y=h*.40;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();g.beginPath();g.moveTo(x,y+r);g.lineTo(x,y+r+h*z);g.moveTo(x-r*2,y+r*2);g.lineTo(x+r*2,y+r*2);g.stroke()}}overlay()}function ready(){readyFrames.set(c,true);exportButton.disabled=false;}if(s.image){decodeRaster(s.image).then(im=>{if(token!==epoch||!c.isConnected)return;const k=Math.min(w/im.naturalWidth,h/im.naturalHeight);g.drawImage(im,(w-im.naturalWidth*k)/2,(h-im.naturalHeight*k)/2,im.naturalWidth*k,im.naturalHeight*k);overlay();ready()}).catch(e=>{if(token===epoch&&c.isConnected){preset();status('Image unavailable — original preserved; PNG export disabled. '+e.message)}})}else{preset();ready()}}
function board(){activeInk?.discard(false);activeInk=null;showHistory();const boardToken=++epoch;const list=$('shots'),root=$('board');list.replaceChildren();root.replaceChildren();for(const s of p.shots){const b=btn(s.title+' · '+s.duration+'s',()=>{shot=s.id;board()});if(s.id===shot)b.className='selected';list.append(b)}const s=p.shots.find(x=>x.id===shot);if(!s){root.append(el('p','No shot selected.'));return}const fields=el('div',undefined,'fields');fields.append(label('Shot',input(s.title,'text',v=>{s.title=v;changed()},{maxLength:200})),label('Duration',input(s.duration,'number',v=>{if(+v>=.1&&+v<=600){s.duration=+v;changed()}else board()},{min:.1,max:600,step:.1})),label('Ratio',select(['2.40','1.85','1.78','1.33','1.00'],s.ratio,v=>{s.ratio=v;changed()})),label('Blocking',select(['blank','wide','medium','close'],s.preset,v=>{s.preset=v;changed()})));root.append(fields);const c=el('canvas');c.setAttribute('aria-label','Storyboard preview and annotation canvas');root.append(c);let ink='#e74c53',importTicket=0;let gesture;const exportButton=btn('Export PNG',()=>{if(!readyFrames.get(c)||gesture?.active())return;const token=epoch;c.toBlob(b=>{if(token===epoch&&c.isConnected&&!gesture?.active()&&readyFrames.get(c)){if(b)dl('monomith-shot.png',b);else status('PNG export failed')}})});draw(s,c,boardToken,exportButton);const tools=el('div',undefined,'tools'),file=el('input');file.type='file';file.accept='image/png,image/jpeg,image/webp';file.onchange=async()=>{const f=file.files[0];if(!f)return;file.value='';if(gesture?.active()){status('Finish or cancel the current annotation before importing artwork.');return}const ticket=++importTicket,token=epoch;const current=()=>ticket===importTicket&&token===epoch&&c.isConnected&&p.shots.includes(s);try{const url=await readRasterFile(f);if(!current())return;await decodeRaster(url);if(!current())return;s.image=url;changed()}catch(e){if(current())status('Image import rejected: '+e.message)}};tools.append(label('Import drawing',file),label('Ink',select(['#e74c53','#25242a','#ffffff'],ink,v=>ink=v)),btn('Undo ink',()=>{s.strokes.pop();changed()}),btn('Remove image',()=>{s.image='';changed()}),exportButton,btn('↑ Shot',()=>{if(move(p.shots,s.id,-1))changed()}),btn('↓ Shot',()=>{if(move(p.shots,s.id,1))changed()}),btn('Delete shot',()=>{if(confirm('Delete shot?')){p.shots=p.shots.filter(x=>x!==s);shot=p.shots[0]?.id;changed()}}));root.append(tools);gesture=bindInk(c,{
  canStart:()=>c.isConnected&&readyFrames.get(c)&&p.shots.includes(s)&&s.strokes.length<200,
  color:()=>ink,
  onStart:()=>{stop();epoch++;exportButton.disabled=true;showHistory()},
  preview:(color,a,b)=>{const g=c.getContext('2d');g.strokeStyle=color;g.fillStyle=color;g.lineWidth=4;g.lineCap='round';g.beginPath();if(a){g.moveTo(a[0]*c.width,a[1]*c.height);g.lineTo(b[0]*c.width,b[1]*c.height);g.stroke()}else{g.arc(b[0]*c.width,b[1]*c.height,2,0,Math.PI*2);g.fill()}},
  finish:stroke=>{if(!c.isConnected||!p.shots.includes(s))return;if(stroke){s.strokes.push(stroke);save()}else status('Annotation canceled — committed ink unchanged');draw(s,c,++epoch,exportButton);showHistory()}
});activeInk=gesture;root.append(el('h3','Direction'),area(s.notes,v=>{s.notes=v;save()},10000),el('h3','Linked screenplay blocks'));const links=el('div',undefined,'links');for(const b of p.blocks){const x=el('input');x.type='checkbox';x.checked=s.links.includes(b.id);x.onchange=()=>{if(x.checked){if(s.links.length>=200){x.checked=false;return}s.links.push(b.id)}else s.links=s.links.filter(id=>id!==b.id);save()};const txt=el('span',b.type+': '+b.text.slice(0,100));txt.dataset.label=b.id;const lab=el('label');lab.append(x,txt);links.append(lab)}for(const id of missing(p,s.links)){const row=el('div','Unresolved block: '+id,'warn');row.append(btn('Remove',()=>{s.links=s.links.filter(x=>x!==id);changed()}));links.append(row)}root.append(links)}
function total(){return Math.max(.1,...timing(p.shots).map(x=>x.end),...p.cues.map(x=>x.start+x.duration))}
function seek(t){cursor=Math.max(0,Math.min(total(),t));$('scrub').value=cursor;$('time').value=cursor.toFixed(1)+' s';document.querySelectorAll('.head').forEach(e=>e.style.left=cursor/total()*100+'%');const a=timing(p.shots).find(x=>cursor>=x.start&&cursor<x.end);if(a&&a.id!==shot){shot=a.id;board()}}
function sequence(){const root=$('timeline'),cr=$('cues');root.replaceChildren();cr.replaceChildren();const max=total();$('scrub').max=max;cursor=Math.min(cursor,max);for(const [name,items,audio] of [['Picture',timing(p.shots).map((x,i)=>({...x,title:p.shots[i].title})),false],['Audio cues',p.cues.map(x=>({...x,end:x.start+x.duration})),true]]){root.append(el('small',name));const tr=el('div',undefined,'track');for(const x of items){const b=btn(x.title,()=>{stop();seek(x.start);if(!audio){shot=x.id;board()}});b.className='clip'+(audio?' audio':'');b.title=x.title+' · '+x.start+'–'+x.end+' s';b.style.left=x.start/max*100+'%';b.style.width=(x.end-x.start)/max*100+'%';tr.append(b)}const head=el('div',undefined,'head');tr.append(head);root.append(tr)}for(const a of p.cues){const row=el('div',undefined,'cue');function number(k,v,min,max){if(+v>=min&&+v<=max){a[k]=+v;changed()}else sequence()}row.append(label('Cue',input(a.title,'text',v=>{a.title=v;changed()},{maxLength:200})),label('Start',input(a.start,'number',v=>number('start',v,0,120000),{min:0,step:.1})),label('Duration',input(a.duration,'number',v=>number('duration',v,.1,600),{min:.1,step:.1})),btn('Link selected block',()=>{if(block&&!a.links.includes(block)&&a.links.length<200){a.links.push(block);changed()}}),el('small',a.links.length+' links / '+missing(p,a.links).length+' unresolved'),btn('Clear links',()=>{a.links=[];changed()}),btn('Delete',()=>{p.cues=p.cues.filter(x=>x!==a);changed()}));cr.append(row)}$('scrub').value=cursor;$('time').value=cursor.toFixed(1)+' s';document.querySelectorAll('.head').forEach(e=>e.style.left=cursor/max*100+'%')}
function render(){stop();$('title').value=p.title;script();board();sequence();showHistory()}
$('title').oninput=()=>{p.title=$('title').value;save()};$('addBlock').onclick=()=>{if(p.blocks.length>=1000)return;block=uid();p.blocks.push({id:block,type:$('kind').value,text:''});changed()};$('addShot').onclick=()=>{if(p.shots.length>=200)return;shot=uid();p.shots.push({id:shot,title:'Shot '+(p.shots.length+1),links:block?[block]:[],duration:4,ratio:'2.40',preset:'blank',image:'',notes:'',strokes:[]});changed()};$('addCue').onclick=()=>{if(p.cues.length>=200)return;p.cues.push({id:uid(),title:'Audio cue',links:block?[block]:[],start:0,duration:4});changed()};$('scrub').oninput=()=>{stop();seek(+$('scrub').value)};$('play').onclick=()=>{if(timer!==null){stop();return}if(cursor>=total())seek(0);const t=performance.now()-cursor*1000;$('play').textContent='Pause';timer=setInterval(()=>{seek((performance.now()-t)/1000);if(cursor>=total())stop()},100)};$('export').onclick=()=>dl('monomith-project.json',new Blob([draftText()],{type:'application/json'}));
$('import').onchange=async()=>{
  const f=$('import').files[0];$('import').value='';if(!f)return;
  const ticket=++replaceEpoch,revision=editEpoch,snapshot=draftText();
  try{
    if(f.size>12000000)throw Error('File too large');
    const v=JSON.parse(await f.text());if(ticket!==replaceEpoch)return;
    if(revision!==editEpoch||snapshot!==draftText())throw Error('Workspace changed while reading; select the file again');
    if(!valid(v))throw Error('Invalid project');
    const check=()=>{if(ticket!==replaceEpoch||revision!==editEpoch)throw Error('Workspace changed while validating images; select the file again')};
    await validateProjectImages(v,check);
    if(snapshot!==draftText())throw Error('Workspace changed while validating images; select the file again');
    replaceProject(v,'import');
  }catch(e){if(ticket===replaceEpoch)status('Import rejected: '+e.message)}
};
$('new').onclick=()=>{replaceEpoch++;replaceProject({version:1,title:'Untitled',blocks:[],shots:[],cues:[]},'new')};
render();
