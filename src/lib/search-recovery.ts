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

function simpleCorrection(offers: SearchRecovery[]) {
  return offers.find(item => item.query && !Object.keys(item.change).length)
}

export function withWholeQuran(local: SearchRecovery[], global?: SearchRecovery, combinations: SearchRecovery[] = []) {
  const byCount = (a: SearchRecovery, b: SearchRecovery) => a.count - b.count
  const fix = simpleCorrection(local)
  if (fix) {
    // Keep the correction first. Reserve space for both local roots and the
    // same spelling across the Quran before considering other relaxations.
    const expanded = [...local, ...combinations].filter(item => item.query === fix.query && item.count > fix.count)
    const preferred = expanded.filter(item => item.change.includeRoots || item.wholeQuran)
    const others = [...expanded.filter(item => !preferred.includes(item)), ...local.filter(item => !item.query)]
    if (global) others.push(global)
    const next = [...preferred, ...others.sort(byCount)].slice(0, 2)
    return [fix, ...next.sort(byCount)]
  }
  const extras = combinations.filter(offer => !local.some(item =>
    item.query === offer.query && Object.entries(item.change).every(([key,value]) =>
      offer.change[key as keyof Change] === value)))
  return [...(global ? [global] : []), ...local, ...extras].sort(byCount).slice(0, 3)
}

export async function wholeQuranAlternatives(query: string, options: SearchSessionOptions, search: Search,
  corrections: (query: string) => string[], current: () => boolean, local: SearchRecovery[] = [], global?: SearchRecovery): Promise<SearchRecovery[]> {
  if (!options.surahs?.length || !current()) return []
  const fix = simpleCorrection(local)
  if (fix?.query) {
    const broader = wholeQuranRecovery(fix.query, options, search)
    const expanded: SearchRecovery[] = []
    if (broader && broader.count > fix.count) expanded.push({...broader, query:fix.query})
    // If roots added nothing locally, they can still add distinct verses outside the scope.
    if (!options.includeRoots && options.phase3?.relation !== 'phrase' && !local.some(o => o.query === fix.query && o.change.includeRoots)) {
      await new Promise(resolve => setTimeout(resolve, 0))
      if (!current()) return []
      const roots = wholeQuranRecovery(fix.query, {...options, includeRoots:true}, search)
      if (roots && roots.count > (broader?.count ?? fix.count)) {
        expanded.push({...roots, query:fix.query, change:{includeRoots:true}})
      }
    }
    return expanded
  }
  if (global || local.length >= 3) return []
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
  const check = async (change: Change, replacement?: string, minimum = 0) => {
    // Let newer requests supersede this one between full-corpus scans.
    await new Promise(resolve => setTimeout(resolve, 0))
    if (!current() || offers.length >= 3) return false
    const { orderedWords, spellingSensitive, cooccurrence, ...matching } = change
    const hits = search(replacement ?? query, { ...options, ...matching, phase3: {
      ...phase, cooccurrence: cooccurrence ?? phase.cooccurrence, orderedWords: orderedWords ?? phase.orderedWords, spellingSensitive: spellingSensitive ?? phase.spellingSensitive,
    } })
    if (!hits.length) return false
    const key = hits.map(hit => hit.s + ':' + hit.a).sort().join(',')
    if (!seen.has(key)) {
      const count = groupSearchResults(hits).length
      if (count <= minimum) return false
      seen.add(key)
      offers.push({change, query:replacement, count})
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
    // Relaxed keys fold ة into ت. Under exact spelling the two forms
    // can still give different results, even if the original is attested.
    const replacements = new Set(corrections(query))
    if (phase.spellingSensitive && /[ته]$/u.test(query)) {
      replacements.add(query.replace(/[ته]$/u, 'ة'))
    }
    for (const replacement of replacements) {
      if (!current()) return offers
      if (await check({}, replacement)) {
        const correction = offers.find(offer => offer.query === replacement)
        if (correction) {
          onCorrection?.(correction)
          for (const change of [...choices].sort((a,b) => Number(!!b.includeRoots) - Number(!!a.includeRoots))) {
            if (!current() || offers.length === 3) break
            await check(change, replacement, correction.count)
          }
        }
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
