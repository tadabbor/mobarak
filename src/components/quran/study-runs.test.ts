import {test, expect} from "bun:test"
import {normalizeWord,phraseStarts,listStart} from "./study-runs"

test("Hajj 3, 8 and 11 share the same opening even with different marks",()=>{
  const verses=["وَمِنَ ٱلنَّاسِ مَن يُجَادِلُ","وَمِنَ النَّاسِ مَن يُجَادِلُ","وَمِنَ ٱلنَّاسِ مَنْ يَعْبُدُ"]
  const words=verses.flatMap(v=>[...v.split(" "),""]).map(normalizeWord)
  expect(phraseStarts(words,0,2)).toEqual([0,5,10])
  expect(phraseStarts(words,5,4)).toEqual([0,5])
  expect(phraseStarts(words,3,2)).toEqual([])
})
test("list continues through a split or empty line and resets after heading",()=>{
  const next=listStart(0,"orderedList",false,1)+2
  expect(listStart(next,"orderedList",false,1)).toBe(3)
  expect(listStart(listStart(next,"paragraph",true,1),"orderedList",false,1)).toBe(3)
  expect(listStart(listStart(next,"heading",false,1),"orderedList",false,1)).toBe(1)
})
