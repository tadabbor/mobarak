// Each distinct pair of locked word indexes owns one editable note. Keep
// the original single-note fields as the first slot in saved notebooks.
export type RangeNote = {index:number; last:number; text:string}
type Attrs = Record<string,unknown>

export function notesOn(attrs?:Attrs):RangeNote[]{
  if(!attrs || typeof attrs.note!=="string" || !attrs.note.trim())return []
  const index=attrs.index as number
  const notes=[{index,last:typeof attrs.noteEnd==="number"?attrs.noteEnd:index,text:attrs.note}]
  if(Array.isArray(attrs.moreNotes)){
    for(const extra of attrs.moreNotes){
      if(Number.isInteger(extra?.last) && typeof extra?.text==="string" && extra.text.trim())
        notes.push({index,last:extra.last,text:extra.text})
    }
  }
  return notes
}

export function writeRangeNote(attrs:Attrs,last:number,value:string){
  const text=value.trim(), notes=notesOn(attrs)
  const slot=notes.findIndex(n=>n.last===last)
  if(slot>=0 && !text)notes.splice(slot,1)
  else if(slot>=0)notes[slot].text=text
  else if(text)notes.push({index:attrs.index as number,last,text})
  const [first,...rest]=notes
  return {
    note:first?.text??null,
    noteEnd:first && first.last>first.index?first.last:null,
    moreNotes:rest.length?rest.map(({last,text})=>({last,text})):null,
  }
}

// Allocate tracks in reading order, reusing one only after its last word.
export function noteTracks(notes:RangeNote[]){
  const ends:number[]=[]
  return notes.map(note=>{
    const free=ends.findIndex(end=>end<note.index)
    const track=free===-1?ends.length:free
    ends[track]=note.last
    return {...note,track}
  })
}
