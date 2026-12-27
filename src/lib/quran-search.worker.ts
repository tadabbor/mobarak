import { createCorrections, searchRecoveries, wholeQuranAlternatives, wholeQuranRecovery, withWholeQuran } from './search-recovery'
import { decodeSearchCorpus } from './search-corpus'
import { parseProfessionalQuery } from './professional-query'
import { createSearchSession, type SearchSessionOptions } from './quran-search-session'
import { createSearchSuggestions } from './search-suggestions'
import type { AnalysisSelection } from './analysis'
let latest = 0
let engine: Promise<{ corrections: ReturnType<typeof createCorrections>; search: ReturnType<typeof createSearchSession>; suggest: ReturnType<typeof createSearchSuggestions> }> | undefined
self.addEventListener('message', async (event: MessageEvent<{ warmup: true } | { id: number; query: string; options?: SearchSessionOptions; filter?: AnalysisSelection | null; phase2?: boolean; countsKey?: string; scopeOnly?: boolean; emptyScope?: boolean }>) => {
  if ('warmup' in event.data) { self.postMessage({ ready: true }); return }
  const { id, query, options, filter, phase2, countsKey, emptyScope } = event.data
  latest = id
  const start = performance.now()
  try {
    engine ??= (async () => {
      const url = new URL('/data/quran-search.v3.json', self.location.origin)
      const response = await fetch(url).catch(() => undefined)
      const source = response?.ok ? response : await caches.match('/data/quran-search.json')
      if (!source?.ok) throw new Error('corpus')
      const corpus = decodeSearchCorpus(await source.json())
      return { corrections: createCorrections(corpus), search: createSearchSession(corpus), suggest: createSearchSuggestions(corpus) }
    })().catch(error => { engine = undefined; throw error })
    const { search, suggest, corrections } = await engine
    if (event.data.scopeOnly && options) {
      const global = wholeQuranRecovery(query, options, search)
      const combinations = !global && parseProfessionalQuery(query).status === 'ordinary'
        ? await wholeQuranAlternatives(query, options, search, corrections, () => latest === id) : []
      if (latest === id) self.postMessage({id, global, combinations})
      return
    }
    const ready = performance.now()
    const results = emptyScope ? [] : search(query, options, filter)
    if (countsKey) {
      const counts: Record<number, number> = {}
      for (const result of results) counts[result.s] = (counts[result.s] ?? 0) + (result.occurrences?.length ?? result.positions.length)
      self.postMessage({ key: countsKey, counts })
      return
    }
    const ordinary = !filter && !emptyScope && parseProfessionalQuery(query).status === 'ordinary'
    const suggestions = ordinary ? suggest(query, options?.mode, options?.surahs, phase2) : []
    self.postMessage({ id, results, suggestions, ...(phase2 ? { timing: { initMs: ready - start, searchMs: performance.now() - ready } } : {}) })
    if (!results.length && options?.phase3 && latest === id) {
      await new Promise(resolve => setTimeout(resolve, 220))
      if (latest !== id) return
      const global = wholeQuranRecovery(query, options, search, filter, emptyScope)
      if (global) self.postMessage({ id, offers: [global] })
      if (!ordinary) return
      const local = await searchRecoveries(query, options, search, corrections, () => latest === id, correction => {
        if (latest === id) self.postMessage({id, offers: withWholeQuran([correction], global)})
      }).catch(() => [])
      if (latest !== id) return
      if (!global && local.length) self.postMessage({id, offers: local})
      const combinations = !global && local.length < 3
        ? await wholeQuranAlternatives(query, options, search, corrections, () => latest === id).catch(() => []) : []
      const offers = withWholeQuran(local, global, combinations)
      if (latest === id && offers.length) self.postMessage({ id, offers })
    }
  } catch { self.postMessage({ id, key: countsKey, error: true }) }
})
