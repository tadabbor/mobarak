import { expect, test } from 'bun:test'
import meta from '../../public/data/meta.json'
import { divisionStart, pageDivisions } from './mushaf-divisions'
import { unitAt } from './practice-range'
import type { SurahData } from './quran'

test('all 240 boundaries agree with the source, hizb numbering and juz starts', async () => {
  let count = 0
  for (const {n} of meta.surahs) {
    const surah: SurahData = await Bun.file(`public/data/surah/${n}.json`).json()
    for (const verse of surah.v) {
      const mark = divisionStart(n, verse.n)
      if (verse.n !== 1) expect(!!mark).toBe(verse.w[0].t.includes('۞'))
      if (!mark) continue
      expect(mark).toEqual({ hizb: Math.floor(count / 4) + 1, quarter: count % 4 })
      expect(mark.hizb).toBe(unitAt('hizb', n, verse.n))
      if (count % 8 === 0) expect(Object.values(meta.juz)[count / 8]).toEqual([n, verse.n])
      count++
    }
  }
  expect(count).toBe(240)
})

test('folios include both values where a boundary falls inside a page', () => {
  expect(pageDivisions(meta.pages[107])).toEqual({ juz: {from:6,to:6}, hizb: {from:11,to:11} })
  expect(pageDivisions(meta.pages[120])).toEqual({ juz: {from:6,to:7}, hizb: {from:12,to:13} })
  expect(pageDivisions(meta.pages[603])).toEqual({ juz: {from:30,to:30}, hizb: {from:60,to:60} })
})
