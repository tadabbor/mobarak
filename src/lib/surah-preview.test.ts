import { expect, test } from 'bun:test'
import type { SurahData } from './quran'
import { previewSurah } from './surah-preview'

function fixture(lengths: number[]): SurahData {
  return {
    n: 2, ar: null, fa: '', vc: lengths.length, ri: {},
    v: lengths.map((length, i) => ({
      n: i + 1, p: 1, j: 1, w: Array.from({ length }, () => ({ t: '', l: 1 })),
    })),
  }
}

test('preview keeps complete verses at the correct edge without changing the cached surah', () => {
  const data = fixture([80, 80, 40, 100, 70])
  const next = previewSurah(data, false)
  const previous = previewSurah(data, true)
  expect(next.v.map(v => v.n)).toEqual([1, 2])
  expect(previous.v.map(v => v.n)).toEqual([4, 5])
  expect(previous.v[0]).toBe(data.v[3])
  expect(next.vc).toBe(5)
  expect(data.v.map(v => v.n)).toEqual([1, 2, 3, 4, 5])
})

test('short surahs stay intact and a long edge verse is never cut', () => {
  const short = fixture([3, 7])
  expect(previewSurah(short, false)).toBe(short)
  expect(previewSurah(short, true)).toBe(short)
  const long = fixture([200, 10, 200])
  expect(previewSurah(long, false).v).toEqual([long.v[0]])
  expect(previewSurah(long, true).v).toEqual([long.v[2]])
})
