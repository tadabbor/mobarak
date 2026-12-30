import { splitWord } from './word-parts'
import { quranDisplayText } from './quran-display'
import { quranCopyText } from './verse-copy'
import { expect, test } from 'bun:test'
import { kashidaSites, naturalEnding, mushafType, MAX_WORD_GAP, MIN_WORD_GAP } from './mushaf-type'

test('ordinary lines use bounded word spacing and short endings stay natural', () => {
  const lines = [13.5, 14, 14.8, 16, 5].map(units => ({ units, gaps:8, ending:units===5 }))
  for (const width of [280,330,590]) {
    const { sizes,base } = mushafType(width, lines, false)
    for (const [i, {size,short}] of sizes.entries()) {
      expect(short).toBe(i===4)
      if (short) expect(size).toBe(base)
      else {
        const gap = sizes[i].gap
        expect(size).toBeLessThanOrEqual(base)
        expect(gap).toBeGreaterThanOrEqual(MIN_WORD_GAP)
        expect(gap).toBeLessThanOrEqual(MAX_WORD_GAP+.001)
      }
    }
    expect(mushafType(width,lines.slice(0,4),true).sizes.every(line=>line.justify)).toBe(true)
  }
})

test('fixed ornaments leave only the remaining width for text and joining strokes', () => {
  const dense = {units:14.5,gaps:8,fixed:24}
  const loose = {units:11,gaps:8,fixed:48,extensions:Array(6).fill({ extra:.32 })}
  const {sizes}=mushafType(330,[dense,dense,loose],false)
  expect(sizes[0].chosen.length).toBe(0)
  expect(sizes[2].chosen.length).toBeGreaterThan(0)
  expect(sizes[2].size).toBe(sizes[0].size)
  expect(mushafType(330,[loose],true).sizes[0].justify).toBe(true)
})

test('joins keep the marks on the preceding letter and preserve copy text', () => {
  for (const word of ['شَىْءٌ','عَظِيمٌ','تَكْتُمُونَ','رَبَّكُمْ']) {
    const site=kashidaSites(word)[0]
    const extended=word.slice(0,site.index)+'ـ'+word.slice(site.index)
    expect(extended[site.index+1]).not.toMatch(/\p{M}/u)
    expect(quranCopyText(extended)).toBe(quranCopyText(word))
  }
  for(const word of ['ٱللَّهِ','لَا','هَـٰذَا','أَوْ','أَدْرِى'])expect(kashidaSites(word)).toHaveLength(0)
})

test('only explicitly permitted short endings skip justification', () => {
  const ordinary = {units:16,gaps:8}
  const shorter = {units:10,gaps:6,fixed:24}
  const {sizes}=mushafType(580,[ordinary,ordinary,{...shorter,ending:false},{...shorter,ending:true},{...shorter,units:11,ending:true}],false)
  expect(sizes.map(l=>l.short)).toEqual([false,false,false,true,false])
})

test('all candidate joins in the corpus preserve the copied word',async()=>{
  for(let s=1;s<=114;s++){
    const surah=await Bun.file('public/data/surah/'+s+'.json').json()
    for(const verse of surah.v)for(const word of verse.w){
      const text=quranDisplayText(splitWord(word).stem)
      let extended = text
      for (const {index} of kashidaSites(text).sort((a,b)=>b.index-a.index)) {
        extended = extended.slice(0,index)+'ـ'+extended.slice(index)
      }
      expect(quranCopyText(extended)).toBe(quranCopyText(text))
    }
  }
})

test('punctuated lines share the same reading scale across pages',()=>{
  const width=331
  const dense={units:16.1,gaps:9,fixed:24}
  const sparse={units:12,gaps:6}
  const a=mushafType(width,[dense],false,0,true)
  const b=mushafType(width,[sparse],false,0,true)
  expect(a.base).toBe(b.base)
  expect(b.sizes[0].size-a.sizes[0].size).toBeLessThan(a.base*.04)
  expect(mushafType(width,[sparse],false).base).toBe(width/17.5)
})

test('changing page density cannot enlarge a sparse line',()=>{
  const sparse={units:11,gaps:6,ending:false}
  const dense={units:18,gaps:9,ending:false}
  for(const width of [284,332,594]){
    const a=mushafType(width,[sparse,dense,dense],false)
    const b=mushafType(width,[sparse,sparse,sparse],false)
    expect(a.base).toBe(b.base)
    expect(a.sizes[0].size).toBe(b.sizes[0].size)
    expect(b.sizes[0].size).toBe(b.base)
    expect(b.sizes[0].gap).toBeLessThanOrEqual(MAX_WORD_GAP)
  }
})

test('sparse rows fill both margins unless they close a short final surah', () => {
  expect(naturalEnding(105,5,5)).toBe(false)
  expect(naturalEnding(106,4,4)).toBe(true)
  expect(naturalEnding(114,4,6)).toBe(false)
  expect(naturalEnding(114,5,6)).toBe(true)
  expect(naturalEnding(114,6,6)).toBe(true)
  const sparse = {units:8,gaps:5,extensions:Array(8).fill({extra:.25})}
  for (const opening of [true,false]) {
    const {sizes} = mushafType(580,[sparse],opening)
    expect(sizes[0].justify).toBe(true)
    expect(sizes[0].chosen.length).toBeGreaterThan(0)
  }
})

test('very short opening lines share extra length evenly across eligible joins', () => {
  const opening = { units:5, gaps:2, extensions:[{extra:.32},{extra:.32},{extra:.32}] }
  const { chosen } = mushafType(580,[opening],true,.32).sizes[0]
  expect(chosen.length).toBeGreaterThan(3)
  expect(chosen.every((index,i) => index===i%3)).toBe(true)
})
