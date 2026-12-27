import { expect, test } from 'bun:test'
import { firstQuickResult, freshSearchState, readMatching, saveMatching } from './search-matching'
import type { QuranSearchResult } from './quran-search'

test('reading order starts strictly after the captured word and wraps within supplied results', () => {
  const hits = [[2, 1, 3], [2, 5, 1], [3, 1, 1]].map(([s, a, pos]) => ({ s, a, positions: [pos] })) as QuranSearchResult[]
  expect(firstQuickResult(hits, { s: 2, a: 1, pos: 2 })).toBe(0)
  expect(firstQuickResult(hits, { s: 2, a: 1, pos: 3 })).toBe(1)
  expect(firstQuickResult(hits, { s: 2, a: 6, pos: 1 })).toBe(2)
  expect(firstQuickResult(hits, { s: 3, a: 1, pos: 1 })).toBe(0)
})

test('old root and quick settings survive individual changes and invalid fields', () => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const data = new Map([['mushaf.search-roots.v1', 'true'], ['mushaf.quick-search-matching.v1', '{"orderedWords":true,"allowWordGaps":false,"includePartial":"bad"}']])
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: data.get.bind(data), setItem: data.set.bind(data) } })
  try {
    saveMatching({ includeNear: true })
    expect(freshSearchState('s', { query: 'تواصی', mode: 'text', surahs: [] })).toMatchObject({
      includeRoots: true, includeNear: false, scopeVariant: 'all', phase3: { orderedWords: true },
    })
    expect(readMatching()).toEqual({ includePartial: true, orderedWords: true, allowWordGaps: false, spellingSensitive: false, includeRoots: true, includeNear: false })
  } finally {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

test('fresh quick and advanced defaults differ until explicitly changed', () => {
  expect(readMatching(true)).toMatchObject({ orderedWords: true, allowWordGaps: false, includeRoots: false })
  expect(readMatching()).toMatchObject({ orderedWords: false, allowWordGaps: true, includeRoots: false })
})
