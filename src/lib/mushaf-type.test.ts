import { splitWord } from './word-parts'
import { quranDisplayText } from './quran-display'
import { quranCopyText } from './verse-copy'
import { expect, test } from 'bun:test'
import { kashidaSite, mushafType, MAX_WORD_GAP, MIN_WORD_GAP } from './mushaf-type'

test('ordinary lines use bounded word spacing and short endings stay natural', () => {
  const lines = [13.5, 14, 14.8, 16, 5].map(units => ({ units, gaps:8 }))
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
    expect(mushafType(width,lines,true).sizes.every(line=>line.short)).toBe(true)
  }
})

test('fixed ornaments leave only the remaining width for text and joining strokes', () => {
  const dense = {units:14.5,gaps:8,fixed:24}
  const loose = {units:11,gaps:8,fixed:48,extensions:Array(6).fill({ extra:.32, score:4 })}
  const {sizes}=mushafType(330,[dense,dense,loose],false)
  expect(sizes[0].chosen.length).toBe(0)
  expect(sizes[2].chosen.length).toBeGreaterThan(0)
  expect(sizes[2].size).toBe(sizes[0].size)
  expect(mushafType(330,[loose],true).sizes[0].chosen.length).toBe(0)
})

test('joins keep the marks on the preceding letter and preserve copy text', () => {
  for (const word of ['شَىْءٌ','عَظِيمٌ','تَكْتُمُونَ','رَبَّكُمْ']) {
    const site=kashidaSite(word)!
    const extended=word.slice(0,site.index)+'ـ'+word.slice(site.index)
    expect(extended[site.index+1]).not.toMatch(/\p{M}/u)
    expect(quranCopyText(extended)).toBe(quranCopyText(word))
  }
  for(const word of ['ٱللَّهِ','لَا','هَـٰذَا','أَوْ','أَدْرِى'])expect(kashidaSite(word)).toBeUndefined()
})

test('only short endings skip justification attempts outside the opening spread', () => {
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
      const at=kashidaSite(text)?.index
      if(at)expect(quranCopyText(text.slice(0,at)+'ـ'+text.slice(at))).toBe(quranCopyText(text))
    }
  }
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
