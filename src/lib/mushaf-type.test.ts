import { expect, test } from 'bun:test'
import { mushafType, MAX_WORD_GAP, MIN_WORD_GAP } from './mushaf-type'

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
