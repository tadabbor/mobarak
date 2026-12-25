import {expect,test} from "bun:test"
import {noteTracks,notesOn,writeRangeNote} from "./study-notes"
import {studyEntries} from "./study-index"

test("same-start notes edit, count and delete independently",()=>{
  const saved={index:2,note:"long",noteEnd:7}
  const added={...saved,...writeRangeNote(saved,4,"short")}
  const changed={...added,...writeRangeNote(added,7,"longer")}
  expect(notesOn(changed).map(n=>[n.last,n.text])).toEqual([[7,"longer"],[4,"short"]])
  const doc={content:[{type:"paragraph",content:[{type:"verseWord",attrs:changed}]}]}
  expect(studyEntries(doc).map(row=>row.last)).toEqual([7,4])
  const withoutFirst={...changed,...writeRangeNote(changed,7,"")}
  expect(notesOn(withoutFirst)).toEqual([{index:2,last:4,text:"short"}])
  expect(notesOn({...added,...writeRangeNote(added,4,"")})).toEqual(notesOn(saved))
})

test("touching, overlapping and nested notes keep separate lines",()=>{
  const notes=[[2,8],[2,5],[4,5],[5,7],[6,9],[10,12]].map(([index,last])=>({index,last,text:"note"}))
  expect(noteTracks(notes).map(n=>n.track)).toEqual([0,1,2,3,1,0])
})
