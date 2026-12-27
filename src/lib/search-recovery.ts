import { normalizeQuranSearch, typoDistance } from './quran-search'
import type { createSearchSession, SearchCorpus, SearchSessionOptions } from './quran-search-session'
import { groupSearchResults } from './search-excerpts'
import { indexVerses } from './search-corpus'
import type { SearchMatching } from './search-matching'

type Change = Partial<Pick<SearchMatching, 'includePartial' | 'includeRoots' | 'allowWordGaps' | 'orderedWords' | 'spellingSensitive' | 'cooccurrence'>>
export type SearchRecovery = { change: Change; query?: string; wholeQuran?: true; count: number }
type Search = ReturnType<typeof createSearchSession>

// Only the worker has the full corpus. Preserve every constraint except the surah list.
export function wholeQuranRecovery(query: string, options: SearchSessionOptions, search: Search,
  filter?: Parameters<Search>[2], emptySelection = false): SearchRecovery | undefined {
  if (!emptySelection && !options.surahs?.length) return
  const count = groupSearchResults(search(query, { ...options, surahs: [] }, filter)).length
  if (count) return { wholeQuran: true, change: {}, count }
}

export function withWholeQuran(local: SearchRecovery[], global?: SearchRecovery, combinations: SearchRecovery[] = []) {
  if (global) return [global, ...local].slice(0, 3)
  // Prefer a change within the selected surahs when it already works there.
  const extras = combinations.filter(offer => !local.some(item =>
    item.query === offer.query && Object.entries(item.change).every(([key,value]) =>
      offer.change[key as keyof Change] === value)))
  return [...local, ...extras].slice(0, 3)
}

// Only after widening the scope alone failed. Probe roots before spelling so
// that an equivalent rewrite never displaces a match for the original query.
export async function wholeQuranAlternatives(query: string, options: SearchSessionOptions, search: Search,
  corrections: (query: string) => string[], current: () => boolean): Promise<SearchRecovery[]> {
  if (!options.surahs?.length || !current()) return []
  const offers = await searchRecoveries(query, {...options, surahs:[]}, search, corrections, current, undefined, true)
  return offers.map(offer => ({...offer, wholeQuran:true}))
}

// Build only after a miss. Keep the corpus spelling for display, including ة.
export function createCorrections(corpus: SearchCorpus) {
  const words = new Map<string, { text: string; frequency: number }>()
  return (query: string) => {
    const terms = query.trim().split(/\s+/u)
    if (terms.length > 6 || !terms.some(term => term.length >= 3)) return []
    if (!words.size) {
      const index = corpus.index ?? indexVerses(corpus.verses, corpus.waw)
      for (const tokens of index.values()) for (const {text} of tokens) {
        const key = normalizeQuranSearch(text, true)
        const known = words.get(key)
        if (known) known.frequency++
        else if (key.length >= 3) words.set(key, { text: text.replace(/[^\p{L}]|ـ/gu, '').replace(/ٱ/g, 'ا'), frequency: 1 })
      }
    }
    const candidates: { query: string; score: number }[] = []
    terms.forEach((term, i) => {
      const key = normalizeQuranSearch(term, true)
      if (key.length < 3 || key.length > 20 || words.has(key)) return
      for (const [word, {text, frequency}] of words) {
        if (Math.abs(key.length - word.length) > 1 || typoDistance(key, word, 1) !== 1) continue
        const fixed = [...terms]
        fixed[i] = text
        // Adjacent swaps are stronger evidence than a changed letter.
        const swap = key.split('').sort().join('') === word.split('').sort().join('')
        candidates.push({ query: fixed.join(' '), score: Number(swap) * 100 + Math.log1p(frequency) })
      }
    })
    return candidates.sort((a,b) => b.score - a.score).slice(0, 3).map(item => item.query)
  }
}

// Called only for an ordinary, empty search. Preserve the selected surahs and morphology filters.
export async function searchRecoveries(query: string, options: SearchSessionOptions, search: Search,
  corrections: (query: string) => string[], current: () => boolean,
  onCorrection?: (offer: SearchRecovery) => void, prioritizeRoots = false): Promise<SearchRecovery[]> {
  const phase = options.phase3
  if (!phase || !current()) return []
  const text = !options.mode || options.mode === 'text'
  const choices: Change[] = []
  if (phase.relation === 'all' && /\S\s+\S/u.test(query)) {
    if (options.allowWordGaps === false) choices.push({allowWordGaps:true})
    if (phase.orderedWords) choices.push({orderedWords:false})
  }
  if (text && phase.relation !== 'phrase') {
    if (!options.includeRoots) choices.push({includeRoots:true})
    if (options.includePartial === false) choices.push({includePartial:true})
  }
  if (text && phase.spellingSensitive) choices.push({spellingSensitive:false})
  const offers: SearchRecovery[] = []
  const seen = new Set<string>()
  const check = async (change: Change, replacement?: string) => {
    // Let newer requests supersede this one between full-corpus scans.
    await new Promise(resolve => setTimeout(resolve, 0))
    if (!current() || offers.length >= 3) return false
    const { orderedWords, spellingSensitive, cooccurrence, ...matching } = change
    const hits = search(replacement ?? query, { ...options, ...matching, phase3: {
      ...phase, cooccurrence: cooccurrence ?? phase.cooccurrence, orderedWords: orderedWords ?? phase.orderedWords, spellingSensitive: spellingSensitive ?? phase.spellingSensitive,
    } })
    if (!hits.length) return false
    const key = hits.map(hit => hit.s + ':' + hit.a).join(',')
    if (!seen.has(key)) {
      seen.add(key)
      offers.push({change, query:replacement, count:groupSearchResults(hits).length})
    }
    return true
  }
  const missed: Change[] = []
  if (prioritizeRoots) {
    const root = choices.find(change => change.includeRoots)
    if (root) {
      choices.splice(choices.indexOf(root), 1)
      if (!await check(root)) missed.push(root)
    }
  }
  // Check spelling before other relaxations can take all the slots or claim the same verses.
  if (text && !phase.roots.length && !phase.lemmas.length && !phase.forms.length) {
    for (const replacement of corrections(query)) {
      if (!current()) return offers
      if (await check({}, replacement)) {
        const correction = offers.find(offer => offer.query === replacement)
        if (correction) onCorrection?.(correction)
        break
      }
    }
  }
  // Prefer the narrowest productive unit. A single word has no co-occurrence constraint.
  const multiple = normalizeQuranSearch(query).includes(' ')
  const unit = phase.cooccurrence ?? 'verse'
  const broaden = async (change: Change) => {
    if (unit === 'verse' && await check({...change, cooccurrence:'context'})) return true
    return check({...change, cooccurrence:'surah'})
  }
  const canBroaden = multiple && unit !== 'surah' && phase.relation !== 'any'
  const broadened = canBroaden && await broaden({})
  for (const change of choices) {
    if (!current() || offers.length === 3) return offers
    if (!await check(change)) missed.push(change)
  }
  // Never ask for two changes when either alone already worked.
  for (let i = 0; i < missed.length; i++) for (const second of missed.slice(i + 1)) {
    if (!current() || offers.length === 3) return offers
    await check({...missed[i], ...second})
  }
  if (canBroaden && !broadened && offers.length < 3) {
    for (const change of missed) {
      if (!current() || offers.length === 3) break
      await broaden(change)
    }
  }
  return offers
}
