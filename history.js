import {valid} from './model.js';

// Session-only, bounded reversible snapshots. Serialization preserves v1 IDs,
// relationships and original artwork; no history metadata enters the project.
export function createHistory(initial, {maxStates=50,maxBytes=16*1024*1024}={}) {
  if(!Number.isInteger(maxStates)||maxStates<1||!Number.isSafeInteger(maxBytes)||maxBytes<1)throw Error('Invalid history limits');
  let states=[],index=-1,bytes=0,reason='',lastGroup=null,nextId=0;
  const size=state=>state.raw.length*2; // conservative UTF-16 payload estimate, not heap usage
  function reset(project){
    states=[];index=-1;bytes=0;reason='';lastGroup=null;
    return record(project);
  }
  function record(project, group=null){
    let raw;
    try{if(!valid(project))throw Error('Invalid project');raw=JSON.stringify(project)}catch{
      states=[];index=-1;bytes=0;reason='invalid';lastGroup=null;return false;
    }
    if(raw===states[index]?.raw){if(group!==lastGroup)lastGroup=null;return false;}
    if(raw.length*2>maxBytes){states=[];index=-1;bytes=0;reason='limit';lastGroup=null;return false}
    const coalesce=group!==null&&group===lastGroup&&index>0&&index===states.length-1;
    if(coalesce){
      bytes-=size(states.pop());index--;
      if(raw===states[index].raw){lastGroup=null;return true;}
    }
    for(const item of states.splice(index+1))bytes-=size(item);
    const state={id:String(++nextId),raw,title:project.title,blocks:project.blocks.length,shots:project.shots.length,cues:project.cues.length};
    states.push(state);index=states.length-1;bytes+=size(state);lastGroup=group;
    let trimmed=false;
    while(states.length>maxStates||bytes>maxBytes){bytes-=size(states.shift());index--;trimmed=true}
    reason=trimmed||reason==='limit'?'limit':'';
    return true;
  }
  function visit(target){
    if(index<0||target<0||target>=states.length||target===index)return null;
    // Return an independent mutable copy, not a reference to history.
    const candidate=JSON.parse(states[target].raw);
    if(!valid(candidate))throw Error('Invalid history state');
    index=target;lastGroup=null;return candidate;
  }
  function info(){return {undo:Math.max(0,index),redo:index<0?0:states.length-index-1,bytes,reason}}
  function revisions(){return states.map(({id,title,blocks,shots,cues},i)=>({id,title,blocks,shots,cues,current:i===index}))}
  function restore(id){return visit(states.findIndex(state=>state.id===id))}
  reset(initial);
  return {record,reset,undo:()=>visit(index-1),redo:()=>visit(index+1),info,revisions,restore};
}
