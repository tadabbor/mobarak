import {expect,test} from "bun:test"
import hajj from "../../../public/data/surah/22.json"
import {quranDisplayText} from "../../lib/quran-display"
import {displayWordText} from "../../lib/word-parts"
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


const hajjWords=hajj.v.flatMap(v=>[
  ...v.w.map(word=>({ayah:v.n,text:quranDisplayText(displayWordText(word))})),
  {ayah:v.n,text:""},
])

test("Hajj 49, 68 and 72: qul and fa-qul navigate both ways with original word bounds",()=>{
  const source=hajjWords
  const phrases=studyPhrases(source,hajj.n)
  for(const ayah of [49,68,72]){
    const i=source.findIndex(w=>w.ayah===ayah && ["قُلْ","فَقُلِ"].includes(w.text))
    const result=phrases.find(i,i)!
    expect(result.phrase).toBe(source[i].text)
    expect(result.hits[result.current].index).toBe(i)
    expect(result.hits.map(h=>h.location[0])).toEqual([49,68,72])
    expect(result.hits.map(h=>source[h.index].text)).toEqual(["قُلْ","فَقُلِ","قُلْ"])
    expect(result.hits.every(h=>h.skip===0 && h.trim===0 && h.last===h.index)).toBe(true)
  }
})

test("Hajj 19 and 25: optional fa is limited to the opening word",()=>{
  const phrases=studyPhrases(hajjWords,hajj.n)
  for(const ayah of [19,25]){
    const i=hajjWords.findIndex(w=>w.ayah===ayah && w.text.includes("لَّذِينَ"))
    const hits=phrases.find(i,i+1)!.hits
    expect(hits.map(h=>h.location[0])).toContain(19)
    expect(hits.map(h=>h.location[0])).toContain(25)
    expect(hits.map(h=>h.location[0])).not.toContain(50)
  }
  const i=hajjWords.findIndex(w=>w.text==="فَقُلِ")
  const words=hajjWords.concat([{ayah:79,text:hajjWords[i-1].text},{ayah:79,text:"قُلْ"}])
  expect(studyPhrases(words,hajj.n).find(i-1,i)).toBeNull()
})

test("a lexical fa is not a detachable prefix",()=>{
  const words=[{ayah:1,text:"فَتَحَ"},{ayah:1,text:"تَحَ"}]
  expect(studyPhrases(words,22).find(0,0)).toBeNull()
})
