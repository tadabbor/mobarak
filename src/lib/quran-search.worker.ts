import { decodeSearchCorpus } from './search-corpus'
import { parseProfessionalQuery } from './professional-query'
import { createSearchSession, type SearchSessionOptions } from './quran-search-session'
import { createSearchSuggestions } from './search-suggestions'
import type { AnalysisSelection } from './analysis'
let engine: Promise<{ search: ReturnType<typeof createSearchSession>; suggest: ReturnType<typeof createSearchSuggestions> }> | undefined
self.addEventListener('message', async (event: MessageEvent<{ warmup: true } | { id: number; query: string; options?: SearchSessionOptions; filter?: AnalysisSelection | null; phase2?: boolean; countsKey?: string; emptyScope?: boolean }>) => {
  if ('warmup' in event.data) { self.postMessage({ ready: true }); return }
  const { id, query, options, filter, phase2, countsKey, emptyScope } = event.data
  const start = performance.now()
  try {
    engine ??= (async () => {
      const url = new URL('/data/quran-search.v3.json', self.location.origin)
      const response = await fetch(url).catch(() => undefined)
      const source = response?.ok ? response : await caches.match('/data/quran-search.json')
      if (!source?.ok) throw new Error('corpus')
      const corpus = decodeSearchCorpus(await source.json())
      return { search: createSearchSession(corpus), suggest: createSearchSuggestions(corpus) }
    })().catch(error => { engine = undefined; throw error })
    const { search, suggest } = await engine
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
    // Keep an explicit adjacency constraint until the user accepts a broader search.
    const gapCount = phase2 && ordinary && !results.length && options?.allowWordGaps === false &&
      options.phase3?.relation === 'all' && /\S\s+\S/u.test(query)
      ? search(query, { ...options, allowWordGaps: true }).length : 0
    self.postMessage({ id, results, suggestions, gapCount, ...(phase2 ? { timing: { initMs: ready - start, searchMs: performance.now() - ready } } : {}) })
  } catch { self.postMessage({ id, key: countsKey, error: true }) }
})
