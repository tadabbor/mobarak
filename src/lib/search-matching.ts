import { readStored, writeStored } from './reader-storage'
import { initialSearchLinkState, type SearchLinkState } from './search-link'
import { defaultPhase3SearchOptions } from './search-query'
import type { Translator } from './quran'
import type { VerseAddress } from './verse-link'
import type { QuranSearchResult } from './quran-search'

const key = 'mushaf.quick-search-matching.v1'
const rootKey = 'mushaf.search-roots.v1'
const defaults = { includePartial: true, orderedWords: false, allowWordGaps: true, spellingSensitive: false, includeNear: false }
export type SearchMatching = Omit<typeof defaults, 'allowWordGaps'> & { includeRoots: boolean; allowWordGaps?: boolean }

export function readMatching(): SearchMatching {
  const saved = readStored<Partial<SearchMatching> | null>(key, null)
  const matching = { ...defaults, includeRoots: readStored<unknown>(rootKey, false) === true }
  for (const field of Object.keys(defaults) as (keyof typeof defaults)[]) {
    const value = saved?.[field]
    if (typeof value === 'boolean') matching[field] = value
  }
  return matching
}

export function saveMatching(change: Partial<SearchMatching>) {
  const { includeRoots, ...values } = { ...readMatching(), ...change }
  writeStored(key, values)
  writeStored(rootKey, includeRoots)
}

export function matchingFromLink(state: SearchLinkState): SearchMatching {
  const { includeRoots, includeNear, includePartial, allowWordGaps, phase3 } = state
  return { includeRoots, includeNear, includePartial, allowWordGaps,
    orderedWords: !!phase3?.orderedWords, spellingSensitive: !!phase3?.spellingSensitive }
}

export function firstQuickResult(items: QuranSearchResult[], origin?: VerseAddress) {
  if (!origin) return 0
  const next = items.findIndex(({ s, a, positions }) => s > origin.s ||
    s === origin.s && (a > origin.a || a === origin.a && positions[0] > origin.pos))
  return Math.max(0, next)
}

export function freshSearchState(translator: Translator, start?: Pick<SearchLinkState, 'query' | 'mode' | 'surahs'>): SearchLinkState {
  const { orderedWords, spellingSensitive, ...matching } = readMatching()
  return {
    ...initialSearchLinkState(translator, start), ...matching,
    phase3: { ...defaultPhase3SearchOptions(), orderedWords, spellingSensitive },
    ...(start && !start.surahs.length ? { scopeVariant: 'all' } : {}),
  }
}
