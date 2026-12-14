import {valid,timing,missing,move,relinkMissing} from './model.js';
import {openProjectStorage} from './storage.js';
import {decodeRaster,readRasterFile,validateProjectImages} from './raster.js';
import {bindInk} from './ink.js';
import {createHistory} from './history.js';
import {scenes,visiblePanels} from './workspace.js';
const $=id=>document.getElementById(id),uid=()=>crypto.randomUUID?.()||('id-'+Date.now()+'-'+Math.random());
const storage=openProjectStorage(()=>localStorage);
let p=storage.project,block,shot,cursor=0,timer=null,epoch=0,dirty=false;
let saveState=storage.state, editEpoch=0, replaceEpoch=0, verifyEpoch=0;
let verifiedOriginal=null,verifiedDraft=null,activeInk=null,recoveryAvailable=storage.recoveryRaw!==null;
const history=createHistory(p);
let mode='write',focusWriting=false;
const status=t=>{if($('status').textContent!==t)$('status').textContent=t;$('status').hidden=t==='Saved locally'};
const saveMessages={draft:'Sample workspace — not saved yet',saved:'Saved locally',recovery:'Recovery mode — original saved data preserved; edits are not saved. Export and verify original before importing a repaired project.',unavailable:'Storage unavailable — edits are not saved. Export JSON and reload.',conflict:'Saved data changed elsewhere — export your draft and reload; local saving stopped.',invalid:'Unsaved — project validation failed. Export JSON for recovery.', 'write-failed':'Unsaved — local storage full or unavailable. Export JSON or retry saving.'};
const draftText=()=>JSON.stringify(p,null,2);
function showBackup(){
  const recovery=saveState==='recovery';
  $('backupTools').hidden=!dirty&&!recovery&&!recoveryAvailable;$('rawRecovery').hidden=!recoveryAvailable;
  $('backupState').textContent=[recovery?(verifiedOriginal!==null?'Original backup verified.':'Export original saved data, then verify that file.'):null,dirty?(verifiedDraft!==null?'Draft backup verified.':'Export JSON, then verify that file before replacing unsaved edits.'):null].filter(Boolean).join(' ');
}
function showSave(state){saveState=state;if($('saveState').textContent!==saveMessages[state])$('saveState').textContent=saveMessages[state];$('saveState').classList.toggle('warn',state!=='saved'&&state!=='draft');$('retrySave').hidden=state!=='write-failed';showBackup()}
showSave(storage.state);
$('rawRecovery').hidden=storage.recoveryRaw===null;
$('rawRecovery').onclick=()=>{if(storage.recoveryRaw!==null)dl('monomith-original-save.txt',new Blob([storage.recoveryRaw],{type:'text/plain;charset=utf-8'}))};
$('retrySave').onclick=()=>{persist();showHistory()};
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
window.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&activeInk?.discard()){event.preventDefault();return}
  if(event.defaultPrevented||event.isComposing||event.altKey||!(event.ctrlKey||event.metaKey))return;
  const target=event.target;
  if(target?.isContentEditable||target?.closest?.('input,textarea,select,[contenteditable=true]'))return;
  const key=event.key.toLowerCase();
  const direction=key==='z'?(event.shiftKey?'redo':'undo'):key==='y'&&!event.shiftKey?'redo':null;
  if(direction&&restoreEdit(direction))event.preventDefault();
});
block=p.blocks[0]?.id;shot=p.shots[0]?.id;
function showHistory(){
  const h=history.info(),busy=activeInk?.active();
  $('undoEdit').disabled=!!busy||h.undo===0;$('redoEdit').disabled=!!busy||h.redo===0;
  const picker=$('revisionSelect'),entries=history.revisions();
  picker.replaceChildren();
  const placeholder=el('option','Choose a retained revision');placeholder.value='';picker.append(placeholder);
  for(const r of entries){const option=el('option',`Revision ${r.id}${r.current?' (current)':''} · ${r.title.slice(0,45)||'Untitled'} · ${r.blocks} passages / ${r.shots} shots / ${r.cues} cues`);option.value=r.id;option.disabled=r.current;picker.append(option)}
  picker.value='';picker.disabled=!!busy||entries.length<2;$('restoreRevision').disabled=true;
  $('historyState').textContent=`Session history (resets on reload): ${h.undo} undo / ${h.redo} redo${h.reason==='limit'?' · history limit reached':h.reason==='invalid'?' · invalid state, history cleared':''}`;
}
function persist(){editEpoch++;verifiedDraft=null;const state=storage.save(p);dirty=state!=='saved';showSave(state);status(state==='saved'?'Saved locally':'Draft remains in memory — export JSON')}
function save(group=null){history.record(p,group);persist();showHistory()}
function applyRevision(next){
  if(!next)return false;
  p=next;block=p.blocks.some(b=>b.id===block)?block:p.blocks[0]?.id;
  shot=p.shots.some(s=>s.id===shot)?shot:p.shots[0]?.id;
  persist();render();return true;
}
function restoreEdit(direction){if(activeInk?.active())return false;return applyRevision(history[direction]())}
$('undoEdit').onclick=()=>restoreEdit('undo');$('redoEdit').onclick=()=>restoreEdit('redo');
$('revisionSelect').onchange=()=>{$('restoreRevision').disabled=!!activeInk?.active()||!history.revisions().some(r=>r.id===$('revisionSelect').value&&!r.current)};
$('restoreRevision').onclick=()=>{if(activeInk?.active())return;const id=$('revisionSelect').value;if(applyRevision(history.restore(id)))$('revisionSelect').focus?.()};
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
  history.reset(p);recoveryAvailable=false;editEpoch++;verifyEpoch++;verifiedDraft=null;verifiedOriginal=null;dirty=false;showSave('saved');status('Saved locally');$('projectMenu').open=false;render();setMode('write');$('title').focus?.();return true;
}
function el(tag,t,cls){const x=document.createElement(tag);if(t!==undefined)x.textContent=t;if(cls)x.className=cls;return x}
function btn(t,fn,name){const b=el('button',t);b.type='button';b.onclick=fn;if(name)b.setAttribute('aria-label',name);return b}
function key(x,k){x.dataset.focusKey=k;return x}
function focusKey(k){for(const x of document.querySelectorAll('[data-focus-key]'))if(x.dataset.focusKey===k&&!x.closest?.('[hidden]')){x.focus?.({preventScroll:true});return true}return false}
function autoSize(x){if(typeof x.scrollHeight==='number'){x.style.height='auto';x.style.height=Math.max(48,x.scrollHeight)+'px'}}
function label(t,x){const l=el('label',t);l.append(x);return l}
function input(v,type,fn,attrs={}){const x=el('input');x.type=type;x.value=v;Object.assign(x,attrs);x.onchange=()=>fn(x.value);return x}
function select(vals,v,fn){const x=el('select');for(const t of vals)x.append(el('option',t));x.value=v;x.onchange=()=>fn(x.value);return x}
// Coalesce only consecutive input from the same focused field. Discrete edits,
// blur/refocus and history traversal start a new history boundary.
function bindTyping(x,fn){let group=null;x.onfocus=()=>{group=Symbol('typing')};x.onblur=()=>{group=null};x.oninput=()=>fn(x.value,group);return x}
function area(v,fn,max=20000){const x=el('textarea');x.value=v;x.maxLength=max;return bindTyping(x,fn)}
function changed(){save();render()}
function dl(name,blob){const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function stop(){if(timer!==null)clearInterval(timer);timer=null;$('play').textContent='Play picture'}
function updateContext(){
  const current=p.blocks.find(b=>b.id===block),selected=p.shots.find(x=>x.id===shot);
  const visual=mode==='direct'||mode==='sequence';
  $('contextTitle').textContent=visual?'Selected shot':'Selected passage';
  $('contextText').textContent=visual?(selected?selected.title+' · '+selected.duration+' s\n'+(selected.notes?selected.notes.slice(0,500)+(selected.notes.length>500?'…':''):'No direction notes yet.'):'No shot selected.'):(current?current.type+' · '+(current.text?current.text.slice(0,500)+(current.text.length>500?'…':''):'Empty passage'):'Choose or add a passage.');
  $('contextLinks').replaceChildren();
  const linked=visual?p.blocks.filter(b=>selected?.links.includes(b.id)):p.shots.filter(x=>x.links.includes(block));
  for(const x of linked){const button=btn(visual?x.type+': '+x.text.slice(0,80):x.title+' · '+x.duration+' s',()=>{if(visual){block=x.id;script();setMode('write');focusKey('block:'+block+':text')}else{shot=x.id;setMode('direct')}});button.className='context-link';$('contextLinks').append(button)}
  if(!linked.length)$('contextLinks').append(el('p',visual?'No linked passages.':'No linked shots.','hint'));
  $('addShot').hidden=visual;$('addShot').disabled=!current;
  $('contextHint').textContent=visual?'Return to a linked passage without changing its text.':'A shot can reference any number of passages. Your writing remains unchanged.';
}
function outline(){
  const groups=scenes(p),nav=$('sceneNav'),cards=$('sceneCards');nav.replaceChildren();cards.replaceChildren();
  $('projectCounts').textContent=groups.length+' scene groups · '+p.shots.length+' shots';
  for(const [i,group] of groups.entries()){
    const jump=()=>{block=group.id;script();setMode('write');focusKey('block:'+block+':text')};
    const link=key(btn(String(i+1).padStart(2,'0')+'  '+group.title,jump),'scene:'+group.id);link.className='scene-nav-button';link.setAttribute('aria-current',String(group.blocks.some(b=>b.id===block)));nav.append(link);
    const card=el('article',undefined,'scene-card');card.append(el('p','SCENE '+String(i+1).padStart(2,'0'),'eyebrow'),el('h2',group.title),el('p',group.blocks.filter(b=>b.type==='action'||b.type==='dialogue').map(b=>b.text).join(' ').slice(0,200)||'No action or dialogue yet.'),el('p',group.blocks.length+' passages · '+group.shots.length+' linked shots · '+group.cues.length+' sound cues'),btn('Open scene',jump));cards.append(card);
  }
  if(!groups.length){nav.append(el('p','No passages yet.','hint'));cards.append(el('p','Begin in Write, or add a scene heading from the outline.','empty'))}
}
function setMode(next){
  if(!['write','structure','direct','sequence'].includes(next))return;
  if(next!==mode&&focusWriting){focusWriting=false;$('focusMode').setAttribute('aria-pressed','false');$('focusMode').textContent='Focus writing'}
  activeInk?.discard();stop();mode=next;const visible=visiblePanels(mode);
  $('atelier').dataset.mode=mode;$('atelier').classList.toggle('focus-writing',mode==='write'&&focusWriting);
  for(const [id,name] of [['modeWrite','write'],['modeStructure','structure'],['modeDirect','direct'],['modeSequence','sequence']])$(id).setAttribute('aria-pressed',String(mode===name));
  $('writePanel').hidden=!visible.write;$('structurePanel').hidden=!visible.structure;$('directPanel').hidden=!visible.direct;$('sequencePanel').hidden=!visible.sequence;$('contextPanel').hidden=!visible.context;
  $('directTitle').textContent=mode==='sequence'?'Picture preview':'Visual direction';$('directKicker').textContent=mode==='sequence'?'04 / PREVIEW':'03 / DIRECT';$('directHint').textContent=mode==='sequence'?'Select a clip or play the picture sequence.':'Frame a moment. Bring artwork or begin with a blocking study.';
  if(visible.direct)board();else epoch++;if(visible.write)for(const x of document.querySelectorAll('#blocks textarea'))autoSize(x);outline();updateContext();
}
for(const [id,name] of [['modeWrite','write'],['modeStructure','structure'],['modeDirect','direct'],['modeSequence','sequence']])$(id).onclick=()=>setMode(name);
$('focusMode').onclick=()=>{focusWriting=!focusWriting;$('focusMode').setAttribute('aria-pressed',String(focusWriting));$('focusMode').textContent=focusWriting?'Exit focus writing':'Focus writing';$('atelier').classList.toggle('focus-writing',focusWriting&&mode==='write')};
$('addScene').onclick=()=>{if(p.blocks.length>=1000)return;block=uid();p.blocks.push({id:block,type:'heading',text:''});changed();setMode('write');focusKey('block:'+block+':text')};
function script(){
  const root=$('blocks');root.replaceChildren();
  if(!p.blocks.length)root.append(el('p','Your story starts here. Add a scene heading or an action passage.','empty'));
  for(const [i,b] of p.blocks.entries()){
    const d=el('div',undefined,'block'+(b.id===block?' selected':''));d.dataset.type=b.type;d.dataset.blockId=b.id;
    const row=el('div',undefined,'tools'),prefix='block:'+b.id+':';
    const choose=key(btn(b.id===block?'Selected · '+b.type:'Select · '+b.type,()=>{block=b.id;script();outline();updateContext();focusKey(prefix+'text')},(b.id===block?'Selected':'Select')+' passage '+(i+1)+' '+b.type),prefix+'select');choose.setAttribute('aria-pressed',String(b.id===block));choose.className=b.id===block?'selected-control':'';
    const kind=key(select(['heading','action','character','dialogue','parenthetical','transition','note'],b.type,v=>{b.type=v;changed()}),prefix+'type');kind.setAttribute('aria-label','Passage '+(i+1)+' type');
    const up=key(btn('↑',()=>{if(move(p.blocks,b.id,-1))changed()},'Move passage '+(i+1)+' up'),prefix+'up'),down=key(btn('↓',()=>{if(move(p.blocks,b.id,1))changed()},'Move passage '+(i+1)+' down'),prefix+'down');up.disabled=i===0;down.disabled=i===p.blocks.length-1;
    row.append(choose,kind,up,down,key(btn('Delete',()=>{if(confirm('Delete block? References remain unresolved.')){p.blocks=p.blocks.filter(x=>x!==b);if(block===b.id)block=p.blocks[0]?.id;changed()}}),prefix+'delete'));
    const text=key(area(b.text,(v,group)=>{b.text=v;save(group);autoSize(text);document.querySelectorAll('[data-label]').forEach(e=>{if(e.dataset.label===b.id)e.textContent=b.type+': '+b.text.slice(0,100)});if(b.type==='heading')outline();updateContext()}),prefix+'text');text.setAttribute('aria-label','Passage '+(i+1)+' '+b.type);const onFocus=text.onfocus;text.onfocus=()=>{onFocus();block=b.id;for(const x of document.querySelectorAll('#blocks .block'))x.classList.toggle('selected',x.dataset.blockId===b.id);for(const x of document.querySelectorAll('#blocks [data-focus-key]'))if(x.dataset.focusKey.endsWith(':select')){const selected=x.dataset.focusKey===prefix+'select';const passage=p.blocks.find(y=>'block:'+y.id+':select'===x.dataset.focusKey);x.textContent=(selected?'Selected · ':'Select · ')+(passage?.type||'passage');x.setAttribute('aria-label',(selected?'Selected':'Select')+' passage '+(p.blocks.indexOf(passage)+1)+' '+(passage?.type||'passage'));x.setAttribute('aria-pressed',String(selected));x.classList.toggle('selected-control',selected)};outline();updateContext()};
    d.append(row,text);root.append(d);autoSize(text);
  }
}
const readyFrames=new WeakMap();
function draw(s,c,token,exportButton){readyFrames.set(c,false);exportButton.disabled=true;const w=960,h=Math.round(w/+s.ratio);c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle='#eae6dc';g.fillRect(0,0,w,h);function overlay(){g.setLineDash([8,8]);g.strokeStyle='#999';g.lineWidth=2;g.strokeRect(12,12,w-24,h-24);g.setLineDash([]);for(const st of s.strokes){g.strokeStyle=st.color;g.fillStyle=st.color;g.lineWidth=4;g.lineCap='round';g.beginPath();st.points.forEach((q,i)=>i?g.lineTo(q[0]*w,q[1]*h):g.moveTo(q[0]*w,q[1]*h));if(st.points.length===1){const q=st.points[0];g.arc(q[0]*w,q[1]*h,2,0,Math.PI*2);g.fill()}else g.stroke()}}function preset(){if(s.preset!=='blank'){g.fillStyle='#a8ada8';g.strokeStyle='#555961';g.lineWidth=4;g.beginPath();g.moveTo(0,h*.74);g.lineTo(w,h*.74);g.stroke();const z=s.preset==='wide'?.18:s.preset==='medium'?.33:.60;for(const x of [w*.36,w*.66]){const r=h*z*.24,y=h*.40;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();g.beginPath();g.moveTo(x,y+r);g.lineTo(x,y+r+h*z);g.moveTo(x-r*2,y+r*2);g.lineTo(x+r*2,y+r*2);g.stroke()}}overlay()}function ready(){readyFrames.set(c,true);exportButton.disabled=false;}if(s.image){decodeRaster(s.image).then(im=>{if(token!==epoch||!c.isConnected)return;const k=Math.min(w/im.naturalWidth,h/im.naturalHeight);g.drawImage(im,(w-im.naturalWidth*k)/2,(h-im.naturalHeight*k)/2,im.naturalWidth*k,im.naturalHeight*k);overlay();ready()}).catch(e=>{if(token===epoch&&c.isConnected){preset();status('Image unavailable — original preserved; PNG export disabled. '+e.message)}})}else{preset();ready()}}
function board(){activeInk?.discard(false);activeInk=null;showHistory();const boardToken=++epoch;const list=$('shots'),root=$('board');list.replaceChildren();root.replaceChildren();for(const s of p.shots){const b=key(btn(s.title+' · '+s.duration+'s',()=>{shot=s.id;board();updateContext();focusKey('shot:'+s.id)}),'shot:'+s.id);b.setAttribute('aria-pressed',String(s.id===shot));if(s.id===shot)b.className='selected';list.append(b)}const s=p.shots.find(x=>x.id===shot);if(!s){root.append(el('p','No shot selected.'));return}const fields=el('div',undefined,'fields');fields.append(label('Shot',input(s.title,'text',v=>{s.title=v;changed()},{maxLength:200})),label('Duration',input(s.duration,'number',v=>{if(+v>=.1&&+v<=600){s.duration=+v;changed()}else board()},{min:.1,max:600,step:.1})),label('Ratio',select(['2.40','1.85','1.78','1.33','1.00'],s.ratio,v=>{s.ratio=v;changed()})),label('Blocking',select(['blank','wide','medium','close'],s.preset,v=>{s.preset=v;changed()})));const c=el('canvas');c.setAttribute('role','img');c.setAttribute('aria-label','Storyboard frame: '+s.title+'. '+(s.notes||'No direction notes.')+'. Draw with a pointer in Direct, or enter direction notes.');root.append(c);let ink='#e74c53',importTicket=0;let gesture;const exportButton=btn('Export PNG',()=>{if(!readyFrames.get(c)||gesture?.active())return;const token=epoch;c.toBlob(b=>{if(token===epoch&&c.isConnected&&!gesture?.active()&&readyFrames.get(c)){if(b)dl('monomith-shot.png',b);else status('PNG export failed')}})});exportButton.className='frame-export';draw(s,c,boardToken,exportButton);const tools=el('div',undefined,'tools board-toolbar'),file=el('input');file.type='file';file.accept='image/png,image/jpeg,image/webp';file.onchange=async()=>{const f=file.files[0];if(!f)return;file.value='';if(gesture?.active()){status('Finish or cancel the current annotation before importing artwork.');return}const ticket=++importTicket,token=epoch;const current=()=>ticket===importTicket&&token===epoch&&c.isConnected&&p.shots.includes(s);try{const url=await readRasterFile(f);if(!current())return;await decodeRaster(url);if(!current())return;s.image=url;changed()}catch(e){if(current())status('Image import rejected: '+e.message)}};tools.append(label('Import drawing',file),label('Ink',select(['#e74c53','#25242a','#ffffff'],ink,v=>ink=v)),btn('Undo ink',()=>{s.strokes.pop();changed()}),btn('Remove image',()=>{s.image='';changed()}),exportButton,key(btn('↑ Shot',()=>{if(move(p.shots,s.id,-1))changed()}),'shot:'+s.id+':up'),key(btn('↓ Shot',()=>{if(move(p.shots,s.id,1))changed()}),'shot:'+s.id+':down'),key(btn('Delete shot',()=>{if(confirm('Delete shot?')){p.shots=p.shots.filter(x=>x!==s);shot=p.shots[0]?.id;changed()}}),'shot:'+s.id+':delete'));root.append(tools,fields);gesture=bindInk(c,{
  canStart:()=>mode==='direct'&&c.isConnected&&readyFrames.get(c)&&p.shots.includes(s)&&s.strokes.length<200,
  color:()=>ink,
  onStart:()=>{stop();epoch++;exportButton.disabled=true;showHistory()},
  preview:(color,a,b)=>{const g=c.getContext('2d');g.strokeStyle=color;g.fillStyle=color;g.lineWidth=4;g.lineCap='round';g.beginPath();if(a){g.moveTo(a[0]*c.width,a[1]*c.height);g.lineTo(b[0]*c.width,b[1]*c.height);g.stroke()}else{g.arc(b[0]*c.width,b[1]*c.height,2,0,Math.PI*2);g.fill()}},
  finish:stroke=>{if(!c.isConnected||!p.shots.includes(s))return;if(stroke){s.strokes.push(stroke);save()}else status('Annotation canceled — committed ink unchanged');draw(s,c,++epoch,exportButton);showHistory()}
});activeInk=gesture;const notes=area(s.notes,(v,group)=>{s.notes=v;save(group);updateContext()},10000);notes.setAttribute('aria-label','Shot direction notes');notes.className='direction-edit';root.append(el('h3','Direction','direction-edit'),notes,el('h3','Linked screenplay blocks','direction-edit'));const links=el('div',undefined,'links');for(const b of p.blocks){const x=key(el('input'),'shot:'+s.id+':link:'+b.id);x.type='checkbox';x.checked=s.links.includes(b.id);x.onchange=()=>{if(x.checked){if(s.links.length>=200){x.checked=false;return}s.links.push(b.id)}else s.links=s.links.filter(id=>id!==b.id);save();outline();updateContext()};const txt=el('span',b.type+': '+b.text.slice(0,100));txt.dataset.label=b.id;const lab=el('label');lab.append(x,txt);links.append(lab)}appendRepairs(s,links);root.append(links)}
function appendRepairs(owner,root){
  for(const id of new Set(missing(p,owner.links))){
    const row=el('div',undefined,'warn repair');row.append(el('span','Unresolved block: '+id));
    const target=el('select');target.setAttribute('aria-label','Replacement for '+id+' in '+owner.title+' ['+owner.id+']');
    const placeholder=el('option','Choose replacement block');placeholder.value='';target.append(placeholder);
    for(const b of p.blocks){if(owner.links.includes(b.id))continue;const option=el('option',b.type+': '+b.text.slice(0,80)+' ['+b.id+']');option.value=b.id;target.append(option)}
    target.value='';const replace=btn('Relink',()=>{if(!p.shots.includes(owner)&&!p.cues.includes(owner))return;if(relinkMissing(p,owner.id,id,target.value))changed();else status('Relink rejected: choose an existing unlinked block')});
    replace.disabled=true;target.onchange=()=>{replace.disabled=!target.value};
    row.append(target,replace,btn('Remove',()=>{if(!p.shots.includes(owner)&&!p.cues.includes(owner))return;owner.links=owner.links.filter(x=>x!==id);changed()}));root.append(row)
  }
}
function total(){return Math.max(.1,...timing(p.shots).map(x=>x.end),...p.cues.map(x=>x.start+x.duration))}
function seek(t){cursor=Math.max(0,Math.min(total(),t));$('scrub').value=cursor;$('time').value=cursor.toFixed(1)+' s';document.querySelectorAll('.head').forEach(e=>e.style.left=cursor/total()*100+'%');const a=timing(p.shots).find(x=>cursor>=x.start&&cursor<x.end);if(a&&a.id!==shot){shot=a.id;board();updateContext()}}
function sequence(){const root=$('timeline'),cr=$('cues'),list=$('sequenceList');root.replaceChildren();cr.replaceChildren();list.replaceChildren();list.className='sequence-list';const ordered=[];const max=total();$('scrub').max=max;cursor=Math.min(cursor,max);for(const [name,items,audio] of [['Picture',timing(p.shots).map((x,i)=>({...x,title:p.shots[i].title})),false],['Audio cues',p.cues.map(x=>({...x,end:x.start+x.duration})),true]]){root.append(el('small',name));const tr=el('div',undefined,'track');for(const x of items){const b=btn(x.title,()=>{stop();seek(x.start);if(!audio){shot=x.id;board();updateContext()}});b.className='clip'+(audio?' audio':'');b.title=x.title+' · '+x.start+'–'+x.end+' s';b.style.left=x.start/max*100+'%';b.style.width=(x.end-x.start)/max*100+'%';tr.append(b);const alternate=btn((audio?'Audio cue · ':'Shot · ')+x.title+' · '+x.start.toFixed(1)+'–'+x.end.toFixed(1)+' s',()=>{stop();seek(x.start);if(!audio){shot=x.id;board();updateContext()}});ordered.push({start:x.start,button:alternate})}const head=el('div',undefined,'head');tr.append(head);root.append(tr)}for(const item of ordered.sort((a,b)=>a.start-b.start))list.append(item.button);for(const a of p.cues){const row=el('div',undefined,'cue');function number(k,v,min,max){if(+v>=min&&+v<=max){a[k]=+v;changed()}else sequence()}row.append(label('Cue',input(a.title,'text',v=>{a.title=v;changed()},{maxLength:200})),label('Start',input(a.start,'number',v=>number('start',v,0,120000),{min:0,step:.1})),label('Duration',input(a.duration,'number',v=>number('duration',v,.1,600),{min:.1,step:.1})),btn('Link selected block',()=>{if(block&&!a.links.includes(block)&&a.links.length<200){a.links.push(block);changed()}}),el('small',a.links.length+' links / '+missing(p,a.links).length+' unresolved'),btn('Clear links',()=>{a.links=[];changed()}),btn('Delete',()=>{p.cues=p.cues.filter(x=>x!==a);changed()}));cr.append(row);appendRepairs(a,cr)}$('scrub').value=cursor;$('time').value=cursor.toFixed(1)+' s';document.querySelectorAll('.head').forEach(e=>e.style.left=cursor/max*100+'%')}
function render(){const focus=document.activeElement?.dataset?.focusKey;stop();$('title').value=p.title;script();board();sequence();outline();updateContext();showHistory();if(focus&&!focusKey(focus))$('workspace').focus?.({preventScroll:true})}
bindTyping($('title'),(v,group)=>{p.title=v;save(group)});$('addBlock').onclick=()=>{if(p.blocks.length>=1000)return;block=uid();p.blocks.push({id:block,type:$('kind').value,text:''});changed();focusKey('block:'+block+':text')};function addShot(){if(p.shots.length>=200)return;shot=uid();p.shots.push({id:shot,title:'Shot '+(p.shots.length+1),links:block?[block]:[],duration:4,ratio:'2.40',preset:'blank',image:'',notes:'',strokes:[]});changed()};$('addShot').onclick=()=>{addShot();setMode('direct')};$('directAddShot').onclick=addShot;$('addCue').onclick=()=>{if(p.cues.length>=200)return;p.cues.push({id:uid(),title:'Audio cue',links:block?[block]:[],start:0,duration:4});changed()};$('scrub').oninput=()=>{stop();seek(+$('scrub').value)};$('play').onclick=()=>{if(timer!==null){stop();return}if(cursor>=total())seek(0);const t=performance.now()-cursor*1000;$('play').textContent='Pause';timer=setInterval(()=>{seek((performance.now()-t)/1000);if(cursor>=total())stop()},100)};$('export').onclick=()=>dl('monomith-project.json',new Blob([draftText()],{type:'application/json'}));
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
setMode('write');
if(window.matchMedia?.('(max-width: 760px)').matches)$('navigation').open=false;
