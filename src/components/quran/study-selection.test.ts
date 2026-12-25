import {expect,test} from "bun:test"
import {bounds,passage,lineBands,matchBands} from "./study-selection"
const model=passage(["وَ مِنَ","ٱلنَّاسِ","مَنْ","٣","كَتَبَ","٤"].map((text,i)=>({
  text,ayah:i<4?3:4,marker:i===3||i===5
})))
const pick=(start:number,end:number)=>model.text.slice(start,end)
test("a number selects only the corresponding verse",()=>{
  expect(model.verses.get(3)).toEqual({start:0,end:model.spans[2].end})
  expect(model.verses.get(4)).toEqual(model.spans[4])
})
test("double click resolves individual words within one protected node",()=>{
  const {start,end}=model.wordAt(4)
  expect(pick(start,end)).toBe("مِنَ")
  expect(model.covered({start,end})).toEqual({first:0,last:0})
})
test("initial selection expands either way, then reverses from the same anchor",()=>{
  const {start:anchor,end:head}=model.spans[1]
  const edge={anchor,head,initial:true}
  const left=model.extend(edge,true)
  const right=model.extend(edge,false)
  expect(pick(left.anchor,left.head)).toBe("ٱلنَّاسِ مَنْ")
  expect(pick(right.head,right.anchor)).toBe("مِنَ ٱلنَّاسِ")
  expect(bounds(model.extend(right,true))).toEqual(model.spans[1])
  expect(model.step(0,false)).toBe(0)
  expect(model.step(model.text.length,true)).toBe(model.text.length)
})
test("Shift extends to whole displayed words, even with vowel marks",()=>{
  const edge={anchor:0,head:0}
  const first=model.extend(edge,true)
  expect(pick(0,first.head)).toBe("وَ")
  const second=model.extend(first,true)
  expect(pick(0,second.head)).toBe("وَ مِنَ")
  expect(model.extend(second,false)).toEqual(first)
})
test("one continuous band per visual line, RTL with justified gaps",()=>{
  expect(lineBands([{left:80,right:100,top:2,bottom:22},{left:30,right:65,top:0,bottom:24},
    {left:75,right:100,top:35,bottom:55}])).toEqual([{left:30,right:100,top:0,bottom:24},{left:75,right:100,top:35,bottom:55}])
})
test("native selection of a long verse uses one band per row, including bold tokens",()=>{
  const rows=[1,15,16,12]
  const boxes=rows.flatMap((count,row)=>Array.from({length:count},(_,i)=>({
    left:640-40*i,right:670-40*i,top:45*row+(i%2),bottom:45*row+39
  })))
  const result=matchBands([{index:0,last:43,skip:0,trim:0}],0,true,i=>[boxes[i]])
  expect(result.active.map(r=>r.right-r.left)).toEqual([30,590,630,470])
  expect(result.other).toHaveLength(0)
})
test("separate repetitions stay distinct and a fine-grained selection is not painted twice",()=>{
  const result=matchBands([0,3,6].map(index=>({index,last:index+1,skip:0,trim:0})),0,false,i=>[
    {left:300-40*i,right:330-40*i,top:10,bottom:40}
  ])
  expect(result.active).toHaveLength(0)
  expect(result.other.map(b=>[b.left,b.right])).toEqual([[140,210],[20,90]])
})

test("repeat geometry excludes detached prefixes on the first token only",()=>{
  const result=matchBands([{index:0,last:1,skip:0,trim:0},{index:4,last:5,skip:3,trim:0}],0,false,
    (i,skip,trim)=>[{left:300-40*i+trim,right:330-40*i-skip,top:10,bottom:40}])
  expect(result.other).toEqual([{left:100,right:167,top:10,bottom:40}])
})

test("add matches from the active occurrence, wrap once, keep separate spans",()=>{
  const results=matchBands([0,2,4,6].map(index=>({index,last:index,skip:0,trim:0})),3,false,i=>[
    {left:i*35,right:i*35+20,top:0,bottom:29}
  ],3)
  expect(results.active.map(x=>x.left)).toEqual([0,70])
  expect(results.other.map(x=>x.left)).toEqual([140])
})
