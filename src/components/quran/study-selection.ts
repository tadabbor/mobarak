import type {WordSlice} from "./study-phrases"
// Display offsets are independent of the protected, one-node-per-word document.
export type Span = { start:number; end:number }
export type Edge = { anchor:number; head:number; initial?:boolean }
export const bounds = ({anchor,head}:Edge):Span => ({
  start:Math.min(anchor,head),end:Math.max(anchor,head)
})

export function passage(parts:{text:string;ayah:number;marker:boolean}[]) {
  let text=""
  const verses=new Map<number,Span>()
  const spans=parts.map(part=>{
    if(text) text+=" "
    const start=text.length
    text+=part.text
    if(!part.marker) verses.set(part.ayah,{start:verses.get(part.ayah)?.start??start,end:text.length})
    return {start,end:text.length}
  })
  const words=Array.from(text.matchAll(/\S+/gu),m=>({start:m.index!,end:m.index!+m[0].length}))
  const breaks=[0]
  if(typeof Intl.Segmenter==="function"){
    for(const s of new Intl.Segmenter("ar",{granularity:"grapheme"}).segment(text))
      breaks.push(s.index+s.segment.length)
  }else{
    for(const m of text.matchAll(/.\p{M}*/gu)) breaks.push(m.index!+m[0].length)
  }
  function step(pos:number,forward:boolean,word:boolean){
    if(word){
      if(forward)return words.find(w=>w.end>pos)?.end??text.length
      for(let i=words.length-1;i>=0;i--)if(words[i].start<pos)return words[i].start
      return 0
    }
    let low=0,high=breaks.length
    while(low<high){
      const mid=(low+high)>>>1
      if(breaks[mid]<pos || (forward && breaks[mid]===pos))low=mid+1
      else high=mid
    }
    return forward?breaks[low]??text.length:breaks[low-1]??0
  }
  function extend(edge:Edge,forward:boolean,word:boolean):Edge {
    const {start,end}=bounds(edge)
    const {anchor,head}=edge.initial?{anchor:forward?start:end,head:forward?end:start}:edge
    if(word && (forward?head<anchor:head>anchor)){
      const next=forward?words.find(w=>w.start>head)?.start:
        words[words.findIndex(w=>w.end>=head)-1]?.end
      return {anchor,head:forward?Math.min(next??anchor,anchor):Math.max(next??anchor,anchor)}
    }
    return {anchor,head:step(head,forward,word)}
  }
  function wordAt(pos:number){
    return words.find(w=>w.end>=pos)??words[words.length-1]
  }
  function covered(range:Span){
    // A space alone still belongs to the preceding protected node.
    const first=Math.max(0,spans.findIndex(s=>s.end>range.start))
    const last=spans.findIndex(s=>s.end>=range.end)
    return {first:Math.min(first,last),last}
  }
  return {spans,verses,text,wordAt,step,extend,covered}
}

export type Line={left:number;right:number;top:number;bottom:number}
export function lineBands(rectangles:Line[]) {
  const lines:Line[]=[]
  for(const r of rectangles){
    if(r.right<=r.left || r.bottom<=r.top)continue
    const prev=lines[lines.length-1]
    const center=(r.top+r.bottom)/2
    if(prev && center>prev.top && center<prev.bottom){
      prev.left=Math.min(prev.left,r.left)
      prev.right=Math.max(prev.right,r.right)
      prev.top=Math.min(prev.top,r.top)
      prev.bottom=Math.max(prev.bottom,r.bottom)
    }else lines.push({left:r.left,right:r.right,top:r.top,bottom:r.bottom})
  }
  return lines
}

// Group each occurrence independently. Two matches on a single line must
// never paint the unrelated words between them.
export function matchBands(hits:WordSlice[],current:number,includeCurrent:boolean,
  rects:(index:number,skip:number,trim:number)=>Line[]) {
  const active:Line[]=[], other:Line[]=[]
  const selected=hits[current]
  hits.forEach((hit,i)=>{
    if(i===current && !includeCurrent)return
    const boxes:Line[]=[]
    for(let j=hit.index;j<=hit.last;j++){
      if(i!==current && j>=selected.index && j<=selected.last)continue
      boxes.push(...rects(j,j===hit.index?hit.skip:0,j===hit.last?hit.trim:0))
    }
    const target=i===current?active:other
    target.push(...lineBands(boxes))
  })
  return {active,other}
}
