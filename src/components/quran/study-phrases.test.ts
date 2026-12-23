import {expect,test} from "bun:test"
import {studyPhrases} from "./study-phrases"

const words=[
  {ayah:54,text:"ٱلَّذِينَ"},{ayah:54,text:"ءَامَنُوا"},{ayah:54,text:""},
  {ayah:57,text:"وَ ٱلَّذِينَ"},{ayah:57,text:"كَفَرُوا"},{ayah:57,text:""},
  {ayah:58,text:"وَ ٱلَّذِينَ"},{ayah:58,text:"هَاجَرُوا"},{ayah:58,text:""},
]
const model=studyPhrases(words)
test("Hajj 57 and 58: select the displayed stem with or without a preceding wa",()=>{
  for(const [index,skip] of [[0,0],[3,3],[6,3]]){
    const result=model.find(index,index,skip)!
    expect(result.phrase).toBe("ٱلَّذِينَ")
    expect(result.hits.map(h=>h.location)).toEqual([[54,1],[57,2],[58,2]])
    expect(result.hits[result.current].index).toBe(index)
    for(const h of result.hits){
      const text=words[h.index].text
      expect(text.slice(h.skip,text.length-h.trim)).toBe("ٱلَّذِينَ")
      expect(model.context.find(t=>t.kind==="word" && t.a===h.location[0] && t.pos===h.location[1]))
        .toMatchObject({text:"ٱلَّذِينَ"})
    }
  }
})
test("wa alone and the longer phrase have different bounds",()=>{
  expect(model.find(6,6)?.hits.map(h=>h.location)).toEqual([[57,1],[58,1]])
  expect(model.find(6,6)?.length).toBe(2)
  expect(model.find(6,6,0," ٱلَّذِينَ".length)?.phrase).toBe("وَ")
  expect(model.find(6,6,2,-1)?.phrase).toBe("ٱلَّذِينَ")
  expect(model.find(6,6,4)).toBeNull()
  expect(model.find(6,6,3,1)).toBeNull()
})
test("a phrase can start within a protected word and end in the next one",()=>{
  const phrases=studyPhrases([{ayah:3,text:"وَ مِنَ"},{ayah:3,text:"ٱلنَّاسِ"},{ayah:3,text:""},
    {ayah:8,text:"مِنَ"},{ayah:8,text:"النَّاسِ"}])
  expect(phrases.find(0,1,3)?.hits.map(h=>[h.index,h.last,h.skip])).toEqual([[0,1,3],[3,4,0]])
  expect(phrases.find(0,1)).toBeNull()
  expect(phrases.find(1,3)).toBeNull()
})
