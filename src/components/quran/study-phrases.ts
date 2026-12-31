import initialFa from "../../lib/study-fa.json"
import type {ContextToken} from "../../lib/occurrence-context"
import {normalizeWord,phraseStarts} from "./study-runs"

export type WordSlice={index:number;last:number;skip:number;trim:number}
type Token=WordSlice & {pos:number;text:string;ayah:number;key:string}

// The editor protects a complete Quran word as one node. The reader can display
// multiple words in it, notably the detached conjunction in "وَ ٱلَّذِينَ".
// Give the picker the same visible positions as the search, local to this view.
export function studyPhrases(words:{ayah:number;text:string}[],surah?:number){
  const tokens:Token[]=[],context:ContextToken[]=[]
  const offsets:number[]=[]
  // Corpus positions count source words, not detached waw tokens or verse markers.
  const fa=new Set(surah ? initialFa[surah-1] : [])
  const initialKeys:string[]=[]
  let pos=0,ordinal=0
  words.forEach(({ayah,text},index)=>{
    offsets.push(tokens.length)
    if(!text){
      context.push({kind:"marker",a:ayah})
      tokens.push({index,last:index,skip:0,trim:0,ayah,pos:0,text:"",key:""})
      initialKeys.push("")
      pos=0
      return
    }
    const prefixed=fa.has(ordinal++)
    for(const part of text.matchAll(/\S+/gu)){
      const skip=part.index!,trim=text.length-skip-part[0].length
      const key=normalizeWord(part[0])
      // Ignore a corpus-tagged fa only at phrase start. Keep the original
      // token and bounds for navigation, highlighting and editing.
      initialKeys.push(prefixed && !skip && key.startsWith("ف") && key.length>1 ? key.slice(1) : key)
      tokens.push({index,last:index,skip,trim,ayah,pos:++pos,text:part[0],key})
      context.push({kind:"word",a:ayah,pos,part:"stem",text:part[0]})
    }
  })
  offsets.push(tokens.length)
  const keys=tokens.map(t=>t.key)
  function find(index:number,last:number,skip=0,trim=0){
    // Dragging from a justified gap can include adjacent whitespace.
    const left=words[index].text,right=words[last].text
    skip=Math.max(0,skip)
    trim=Math.max(0,trim)
    while(skip<left.length && /\s/u.test(left[skip]))skip++
    while(trim<right.length && /\s/u.test(right[right.length-1-trim]))trim++
    const from=offsets[index],until=offsets[last+1]
    let start=from,end=until-1
    while(start<until && tokens[start].skip<skip)start++
    while(end>=from && tokens[end].trim<trim)end--
    // Never turn a partial letter selection into a different word search.
    if(start>end || tokens[start].index!==index || tokens[end].index!==last ||
       tokens[start].skip!==skip || tokens[end].trim!==trim)return null
    const length=end-start+1
    const starts=phraseStarts(keys,start,length,initialKeys)
    if(starts.length<2)return null
    const hits=starts.map(i=>{
      const a=tokens[i],b=tokens[i+length-1]
      return {index:a.index,last:b.index,skip:a.skip,trim:b.trim,location:[a.ayah,a.pos] as [number,number]}
    })
    return {hits,current:starts.indexOf(start),length,phrase:tokens.slice(start,end+1).map(t=>t.text).join(" ")}
  }
  return {context,find}
}
