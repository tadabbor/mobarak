import { splitWord } from './word-parts'
import { quranDisplayText } from './quran-display'
import { quranCopyText } from './verse-copy'
import { expect, test } from 'bun:test'
import { kashidaSite, mushafType, MAX_WORD_GAP, MIN_WORD_GAP } from './mushaf-type'

test('ordinary lines share margins within bounded word spacing and short endings stay natural', () => {
  const lines = [13.5, 14, 14.8, 16, 5].map(units => ({ units, gaps:8 }))
  for (const width of [280,330,590]) {
    const { sizes,base } = mushafType(width, lines, false)
    for (const [i, {size,short}] of sizes.entries()) {
      expect(short).toBe(i===4)
      if (short) expect(size).toBe(base)
      else {
        const gap = (width/size-lines[i].units)/lines[i].gaps
        expect(gap).toBeGreaterThanOrEqual(MIN_WORD_GAP)
        expect(gap).toBeLessThanOrEqual(MAX_WORD_GAP+.001)
      }
    }
    expect(mushafType(width,lines,true).sizes.every(line=>line.short)).toBe(true)
  }
})

test('fixed ornaments leave only the remaining width for text and joining strokes', () => {
  const dense = {units:14,gaps:8,fixed:24}
  const loose = {units:11,gaps:8,fixed:48,extensions:[.32,.32,.32,.32,.32,.32]}
  const {sizes}=mushafType(330,[dense,dense,loose],false)
  expect(sizes[0].count).toBe(0)
  expect(sizes[2].count).toBeGreaterThan(0)
  expect(sizes[2].size).toBe(sizes[0].size)
  expect(mushafType(330,[loose],true).sizes[0].count).toBe(0)
})

test('joins keep the marks on the preceding letter and preserve copy text', () => {
  for (const word of ['شَىْءٌ','عَظِيمٌ','تَكْتُمُونَ','رَبَّكُمْ']) {
    const site=kashidaSite(word)!
    const extended=word.slice(0,site.index)+'ـ'+word.slice(site.index)
    expect(extended).not.toMatch(/ـ\p{M}/u)
    expect(quranCopyText(extended)).toBe(quranCopyText(word))
  }
  for(const word of ['ٱللَّهِ','لَا','هَـٰذَا','أَوْ','عَلَىٰ'])expect(kashidaSite(word)).toBeUndefined()
})

test('only short endings are centered outside the opening spread', () => {
  const ordinary = {units:16,gaps:8}
  const shorter = {units:11,gaps:6,fixed:24}
  const {sizes}=mushafType(580,[ordinary,ordinary,{...shorter,ending:false},{...shorter,ending:true}],false)
  expect(sizes.map(l=>l.short)).toEqual([false,false,false,true])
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
