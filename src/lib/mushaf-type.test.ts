import { quranCopyText } from './verse-copy'
import { expect, test } from 'bun:test'
import { mushafSpelling, mushafType, MAX_WORD_GAP, MIN_WORD_GAP } from './mushaf-type'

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

test('fixed ornaments leave only the remaining width for text', () => {
  const dense = {units:14,gaps:8,fixed:24}
  const {sizes}=mushafType(330,[dense,{...dense,fixed:72}],false)
  expect(sizes[1].size).toBeLessThan(sizes[0].size)
})

test('only short endings are centered outside the opening spread', () => {
  const ordinary = {units:16,gaps:8}
  const shorter = {units:11,gaps:6,fixed:24}
  const {sizes}=mushafType(580,[ordinary,ordinary,{...shorter,ending:false},{...shorter,ending:true}],false)
  expect(sizes.map(l=>l.short)).toEqual([false,false,false,true])
})

test('only referenced positions take a display join and copy remains unchanged',async()=>{
  const changed: string[]=[]
  for(let s=1;s<=114;s++){
    const surah=await Bun.file('public/data/surah/'+s+'.json').json()
    for(const verse of surah.v)for(const [i,word] of verse.w.entries()){
      const display=mushafSpelling({s,a:verse.n,pos:i+1,t:word.t})
      if(display===word.t)continue
      changed.push([s,verse.n,i+1].join(':'))
      expect(quranCopyText(display)).toBe(quranCopyText(word.t))
    }
  }
  expect(changed).toEqual(['22:1:8','22:1:9'])
})
