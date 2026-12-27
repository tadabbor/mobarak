import { readStored, writeStored } from './reader-storage'
import { initialSearchLinkState, type SearchLinkState } from './search-link'
import { defaultPhase3SearchOptions } from './search-query'
import type { Translator } from './quran'
import type { VerseAddress } from './verse-link'
import type { QuranSearchResult } from './quran-search'

const key = 'mushaf.quick-search-matching.v1'
const rootKey = 'mushaf.search-roots.v1'
const defaults = { includePartial: true, orderedWords: false, allowWordGaps: false, spellingSensitive: false, includeNear: false }
export type SearchMatching = Omit<typeof defaults, 'allowWordGaps'> & { includeRoots: boolean; allowWordGaps?: boolean; cooccurrence?: 'verse' | 'context' | 'surah' }

export function readMatching(quick = false): SearchMatching {
  const saved = readStored<Partial<SearchMatching> | null>(key, null)
  const matching = { ...defaults, orderedWords: quick, allowWordGaps: !quick, includeRoots: readStored<unknown>(rootKey, false) === true }
  for (const field of Object.keys(defaults) as (keyof typeof defaults)[]) {
    if (field === 'includeNear') continue
    const value = saved?.[field]
    if (typeof value === 'boolean') matching[field] = value
  }
  const unit = saved?.cooccurrence
  return unit === 'verse' || unit === 'context' || unit === 'surah' ? { ...matching, cooccurrence: unit } : matching
}

export function saveMatching(change: Partial<SearchMatching>) {
  const { includeRoots, ...values } = change
  if (Object.keys(values).length) writeStored(key, { ...readStored(key, {}), ...values })
  if (includeRoots !== undefined) writeStored(rootKey, includeRoots)
}

export function matchingFromLink(state: SearchLinkState): SearchMatching {
  const { includeRoots, includePartial, allowWordGaps, phase3 } = state
  return { includeRoots, includeNear: false, includePartial, allowWordGaps,
    cooccurrence: phase3?.cooccurrence, orderedWords: !!phase3?.orderedWords, spellingSensitive: !!phase3?.spellingSensitive }
}

export function firstQuickResult(items: QuranSearchResult[], origin?: VerseAddress) {
  if (!origin) return 0
  const next = items.findIndex(({ s, a, positions }) => s > origin.s ||
    s === origin.s && (a > origin.a || a === origin.a && positions[0] > origin.pos))
  return Math.max(0, next)
}

export function freshSearchState(translator: Translator, start?: Pick<SearchLinkState, 'query' | 'mode' | 'surahs'>): SearchLinkState {
  const { orderedWords, spellingSensitive, cooccurrence, ...matching } = readMatching()
  return {
    ...initialSearchLinkState(translator, start), ...matching,
    phase3: { ...defaultPhase3SearchOptions(), cooccurrence, orderedWords, spellingSensitive },
    ...(start && !start.surahs.length ? { scopeVariant: 'all' } : {}),
  }
}
