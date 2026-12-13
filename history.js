import {valid} from './model.js';

// Session-only, bounded reversible snapshots. Serialization preserves v1 IDs,
// relationships and original artwork; no history metadata enters the project.
export function createHistory(initial, {maxStates=50,maxBytes=16*1024*1024}={}) {
  if(!Number.isInteger(maxStates)||maxStates<1||!Number.isSafeInteger(maxBytes)||maxBytes<1)throw Error('Invalid history limits');
  let states=[],index=-1,bytes=0,reason='',lastGroup=null;
  const size=raw=>raw.length*2; // conservative UTF-16 payload estimate, not heap usage
  function reset(project){
    states=[];index=-1;bytes=0;reason='';lastGroup=null;
    return record(project);
  }
  function record(project, group=null){
    let raw;
    try{if(!valid(project))throw Error('Invalid project');raw=JSON.stringify(project)}catch{
      states=[];index=-1;bytes=0;reason='invalid';lastGroup=null;return false;
    }
    if(raw===states[index]){if(group!==lastGroup)lastGroup=null;return false;}
    if(size(raw)>maxBytes){states=[];index=-1;bytes=0;reason='limit';lastGroup=null;return false}
    const coalesce=group!==null&&group===lastGroup&&index>0&&index===states.length-1;
    if(coalesce){
      bytes-=size(states.pop());index--;
      if(raw===states[index]){lastGroup=null;return true;}
    }
    for(const item of states.splice(index+1))bytes-=size(item);
    states.push(raw);index=states.length-1;bytes+=size(raw);lastGroup=group;
    let trimmed=false;
    while(states.length>maxStates||bytes>maxBytes){bytes-=size(states.shift());index--;trimmed=true}
    reason=trimmed||reason==='limit'?'limit':'';
    return true;
  }
  function step(delta){
    const target=index+delta;
    if(index<0||target<0||target>=states.length)return null;
    // Return an independent mutable copy, not a reference to history.
    const candidate=JSON.parse(states[target]);
    if(!valid(candidate))throw Error('Invalid history state');
    index=target;lastGroup=null;return candidate;
  }
  function info(){return {undo:Math.max(0,index),redo:index<0?0:states.length-index-1,bytes,reason}}
  reset(initial);
  return {record,reset,undo:()=>step(-1),redo:()=>step(1),info};
}
