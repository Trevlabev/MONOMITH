// Derived views only: no new persisted identifiers or story structure.
export function scenes(project){
  const result=[];let current;
  for(const b of project.blocks){
    if(!current||b.type==='heading'){
      current={id:b.id,title:b.type==='heading'?(b.text.trim()||'Untitled scene'):'Opening passages',blocks:[]};result.push(current);
    }
    current.blocks.push(b);
  }
  const owners=new Map();
  for(const group of result){group.shots=[];group.cues=[];for(const b of group.blocks)owners.set(b.id,group)}
  for(const [kind,items] of [['shots',project.shots],['cues',project.cues]])for(const item of items){const linked=new Set(item.links.map(id=>owners.get(id)).filter(Boolean));for(const group of linked)group[kind].push(item)}
  return result;
}
export function visiblePanels(mode){return {write:mode==='write',structure:mode==='structure',direct:mode==='direct'||mode==='sequence',sequence:mode==='sequence',context:mode!=='structure'}}
