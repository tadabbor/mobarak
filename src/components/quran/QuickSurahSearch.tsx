'use client'
import {DictationInput} from './DictationInput'
import {t} from '@/lib/i18n'
import { useReaderColumnAlignment } from './useReaderDesktop'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, MousePointer2, Search } from 'lucide-react'
import { parseProfessionalQuery } from '@/lib/professional-query'
import { destinationSuggestions, isExplicitDestinationQuery, isNavigationInput, normalizeSearch, type Destination } from '@/lib/navigation'
import DestinationOptions, { useDestinationSelection } from './DestinationOptions'
import type { SurahMeta, Meta } from '@/lib/quran'
import { loadSurah, toFa } from '@/lib/quran'
import { createSearchSession, type SearchCorpus, type SearchSessionOptions } from '@/lib/quran-search-session'
import SearchRecoveryChips from './SearchRecoveryChips'
import { createCorrections, searchRecoveries, withWholeQuran, type SearchRecovery } from '@/lib/search-recovery'
import { createQuranSearchWorker } from '@/lib/quran-search-client'
import { defaultPhase3SearchOptions } from '@/lib/search-query'
import type { QuranSearchResult } from '@/lib/quran-search'
import type { SearchMode } from '@/lib/quran-search-session'
import type { SearchStart } from './QuranSearch'
import OccurrenceStepper from './OccurrenceStepper'
import QuickSearchResultPicker from './QuickSearchResultPicker'
import { AdvancedSearchIcon, QuickSearchIcon } from './ReaderSearchIcon'

import type { VerseAddress } from '@/lib/verse-link'
import { firstQuickResult } from '@/lib/search-matching'
import { useSearchMatching } from './useSearchMatching'
import { MatchUnitChip, SearchWorkspaceSettings } from './SearchPhase3Controls'
import { watchSearchPopupOutside } from './search-popup'

export default function QuickSurahSearch({ origin, optionsBar, active, onActivate, surah: currentSurah, scope, onScopeChange, meta, onNavigate, onClose, onPick, onResetVisit, onAdvanced, onHighlights, resultsBar }: {
  origin?: VerseAddress
  optionsBar: HTMLElement | null
  active: boolean
  onActivate: () => void
  resultsBar: HTMLDivElement | null
  scope: 'surah' | 'quran'; onScopeChange: (scope: 'surah' | 'quran') => void
  meta: Meta; onNavigate: (destination: Destination) => void; surah: SurahMeta; onClose: () => void; onPick: (s: number, a: number, pos: number) => void
  onResetVisit: () => void
  onAdvanced: (start: Omit<SearchStart, 'revision'>) => void
  onHighlights:(value:{results:QuranSearchResult[];index:number})=>void
}) {
  // The source surah belongs to this search, not to whichever hit is revealed.
  const [surah, setSurah] = useState(currentSurah)
  const [query, setQuery] = useState('')
  const [hint, examples] = t('quickSearch.desktopHint').split(' · ')
  const [wasActive, setWasActive] = useState(active)
  if (wasActive !== active) {
    setWasActive(active)
    if (active) setSurah(currentSurah)
    else setQuery('')
  }
  const [mode, setMode] = useState<SearchMode>('text')
  const { matching, updateMatching } = useSearchMatching(undefined, true)
  const surface = useRef<HTMLDivElement>(null)
  useReaderColumnAlignment(surface)
  useEffect(() => {
    if (surface.current) return watchSearchPopupOutside(surface.current)
  }, [])
  const syntax = parseProfessionalQuery(query).status
  const bareNumber = syntax === 'ordinary' && /^\d+$/.test(normalizeSearch(query))
  const destinations = syntax === 'ordinary' && (mode === 'text' || bareNumber)
    ? destinationSuggestions(meta, query, surah.n, { compact: true }) : []
  const namedSurah = !isNavigationInput(query) &&
    destinations.some(item => item.exact && item.destination.kind === 'surah')
  const navigationOnly = bareNumber || (mode === 'text' && syntax === 'ordinary' && !namedSurah &&
    isExplicitDestinationQuery(query, destinations))
  const selection = useDestinationSelection(destinations)
  const activeDestination = navigationOnly || selection.chosenDestination ? selection.active : -1
  const [offers, setOffers] = useState<SearchRecovery[]>([])
  const [results, setResults] = useState<QuranSearchResult[]>([])
  const [index, setIndex] = useState(0)
  const [answered, setAnswered] = useState('')
  const [pendingEnter, setPendingEnter] = useState('')
  const revealed = useRef(false)
  const criteria = JSON.stringify([query, mode, surah.n, scope, matching])
  const exactSurah = namedSurah ? destinations.find(item => item.exact)?.destination : undefined
  const report = useRef(onHighlights)
  useEffect(() => { report.current = onHighlights }, [onHighlights])
  useEffect(()=>{report.current({results,index})},[results,index])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const [engine, setEngine] = useState<{search: ReturnType<typeof createSearchSession>; corrections: ReturnType<typeof createCorrections>} | null>(null)
  const request = useRef(0)
  // A visit spans edits, even though each edit resets the result stepper.
  const visited = useRef(false)

  const miss = active && answered === criteria && !results.length
  useEffect(() => {
    if (!active) visited.current = false
    else if (visited.current && (miss || !query.trim())) {
      visited.current = false
      onResetVisit()
    }
  }, [active, miss, query, onResetVisit])
  const pick = useRef(onPick)
  useEffect(() => { pick.current = onPick }, [onPick])
  const worker = useRef<Worker | null>(null)
  useEffect(() => {
    return () => { worker.current?.terminate(); worker.current = null }
  }, [active])
  useEffect(() => {
    if (active) input.current?.focus({ preventScroll: true })
    else input.current?.blur()
  }, [active])
  useEffect(() => {
    if (!active) return
    let live = true
    setEngine(null)
    loadSurah(surah.n).then(data => {
      const corpus: SearchCorpus = { verses: [], morphology: {}, waw: {} }
      for (const verse of data.v) {
        const key = `${data.n}:${verse.n}`
        corpus.verses.push([data.n, verse.n, verse.w.map(word => word.t)])
        corpus.morphology[key] = verse.w.map(word => [word.r ?? null, word.lemma ?? null, word.form ?? null])
        corpus.waw![key] = verse.w.flatMap((word, i) => word.wa ? [i + 1] : [])
      }
      if (live) setEngine({search:createSearchSession(corpus), corrections:createCorrections(corpus)})
    }).catch(() => { if (live) setError(true) })
    return () => { live = false }
  }, [surah.n, active])
  const jump = useCallback((items: QuranSearchResult[], i: number) => {
    const item = items[i]
    if (item) { visited.current = true; revealed.current = true; setIndex(i); pick.current(item.s, item.a, item.positions[0] ?? 1) }
  }, [])
  const localEngine = scope === 'surah' ? engine : null
  useEffect(() => {
    const id = ++request.current
    setError(false); setOffers([]); setResults([]); setIndex(0); setAnswered('')
    revealed.current = false
    const value = query.trim()
    if (syntax === 'invalid' || navigationOnly) { setBusy(false); return }
    if (syntax === 'ordinary' && value.length < 2) { setBusy(false); return }
    setBusy(true)
    if (scope === 'surah' && !localEngine) return
    const timer = setTimeout(() => {
      const receive = (items: QuranSearchResult[]) => {
        if (id !== request.current) return
        items.sort((a, b) => a.s - b.s || a.a - b.a || a.positions[0] - b.positions[0])
        setResults(items); setAnswered(criteria); setBusy(false)
        const first = firstQuickResult(items, origin)
        if (namedSurah) setIndex(first)
        else jump(items, first)
      }
      try {
        if (id !== request.current) return
        const options: SearchSessionOptions = {
          mode, includeRoots: matching.includeRoots, includeNear: matching.includeNear, includePartial: matching.includePartial, allowWordGaps: matching.allowWordGaps, surahs: scope === 'surah' ? [surah.n] : [],
          // Quick search uses the shared query rules even when the advanced UI is off.
          phase3: { ...defaultPhase3SearchOptions(), cooccurrence: matching.cooccurrence, orderedWords: matching.orderedWords, spellingSensitive: matching.spellingSensitive },
        }
        if (scope === 'quran') {
          worker.current ??= createQuranSearchWorker()
          worker.current.onmessage = (event: MessageEvent<{id:number;offers?:SearchRecovery[];results?:QuranSearchResult[];error?:boolean}>) => {
            if (event.data.id !== request.current) return
            if (event.data.offers) { setOffers(event.data.offers); return }
            if (event.data.error) { setError(true); setBusy(false) }
            else receive(event.data.results ?? [])
          }
          worker.current.onerror = () => { if (id === request.current) { setError(true); setBusy(false) } }
          worker.current.postMessage({ id, query: value, options })
        } else if (localEngine) {
          const hits = localEngine.search(value, options)
          receive(hits)
          if (!hits.length) window.setTimeout(() => {
            const current = () => id === request.current
            if (!current()) return
            // A missing offline corpus must not hide verified suggestions for this surah.
            let local: SearchRecovery[] = []
            let global: SearchRecovery | undefined
            let combinations: SearchRecovery[] = []
            const show = (items: SearchRecovery[]) => {
              local = items
              if (current()) setOffers(withWholeQuran(local, global, combinations))
            }
            if (syntax === 'ordinary') void searchRecoveries(value, options, localEngine.search,
              localEngine.corrections, current, correction => show([correction])).then(show).catch(() => {})
            try {
              worker.current ??= createQuranSearchWorker()
              worker.current.onmessage = (event: MessageEvent<{id:number; global?:SearchRecovery; combinations?:SearchRecovery[]}>) => {
                if (!current() || event.data.id !== id) return
                global = event.data.global
                combinations = event.data.combinations ?? []
                setOffers(withWholeQuran(local, global, combinations))
              }
              worker.current.onerror = () => { worker.current?.terminate(); worker.current = null }
              worker.current.postMessage({id, query:value, options, scopeOnly:true})
            } catch { /* Local search remains available without the whole-Quran worker. */ }
          }, 220)
        }
      } catch { setError(true); setBusy(false) }
    }, 60)
    return () => { clearTimeout(timer); request.current++ }
  }, [query, mode, surah.n, localEngine, scope, syntax, namedSurah, navigationOnly, criteria, jump, matching, origin])
  useEffect(() => {
    if (pendingEnter !== criteria || answered !== criteria) return
    setPendingEnter('')
    if (results.length) jump(results, revealed.current ? (index + 1) % results.length : index)
    else if (exactSurah) onNavigate(exactSurah)
  }, [pendingEnter, criteria, answered, results, index, exactSurah, jump, onNavigate])
  const expand = (all: boolean) => onAdvanced({ query, mode, surahs: all ? [] : [active ? surah.n : currentSurah.n] })
  const activeResult = syntax !== 'invalid' && !busy && !error && results[index]
  const neighborAddress = (result: QuranSearchResult | undefined) => result
    ? `${meta.surahs[result.s - 1].fa} ${toFa(result.a)}` : undefined
  const options = <>
    {miss && <span className="quick-search-status quick-search-miss" role="status">{t('ui.292cf63931')}</span>}
    {active && answered === criteria && offers.length > 0 && <SearchRecoveryChips offers={offers} apply={({change,query:corrected,wholeQuran}) => {
      selection.reset()
      setPendingEnter('')
      if (wholeQuran) onScopeChange('quran')
      if (corrected) setQuery(corrected)
      if (Object.keys(change).length) updateMatching(change)
    }} />}
    {destinations.length > 0 && <div className="quick-jump-options">
      <span className="quick-navigation-label"><MousePointer2 size={15} aria-hidden="true" />{t('quickSearch.goTo')}</span>
      <DestinationOptions id={selection.id} active={activeDestination} options={destinations} onPick={onNavigate} className="quick-destination-chips" asChips />
    </div>}
    {active && <div className="quick-search-actions">
      <div className="quick-search-mode quick-search-segment" role="group" aria-label={t("ui.5e4040c150")}>{([['text', t("ui.0f4147fe60")], ['root', t("ui.eecfc08eb8")], ['lemma', t("ui.8d5e58ddd8")]] as const).map(([key, title]) => <button type="button" key={key} aria-pressed={key === mode} onClick={() => { selection.reset(); setPendingEnter(''); setMode(key) }}><span>{title}</span></button>)}</div>
      <div className="quick-search-scope quick-search-segment" role="group" aria-label={t('occurrence.searchIn')}>
        {(['surah','quran'] as const).map(value => <button type="button" key={value} aria-pressed={scope === value} onClick={() => { setPendingEnter(''); if (value === 'surah' && scope !== value) setSurah(currentSurah); onScopeChange(value) }}><span>{t(value === 'surah' ? 'occurrence.thisSurah' : 'occurrence.wholeQuran')}</span></button>)}
      </div>
      <MatchUnitChip unit={matching.cooccurrence} reset={() => { setPendingEnter(''); updateMatching({cooccurrence:'verse'}) }} />
    </div>}
  </>
  return <div ref={surface} data-has-query={!!query || undefined} className="quick-surah-search reader-search-width" aria-label={t("ui.a1edc5936b")}>
    <form onSubmit={event => {
      event.preventDefault()
      const destination = selection.chosenDestination ?? (navigationOnly ? destinations[0]?.destination : undefined)
      if (destination) onNavigate(destination)
      else if (query.trim() && !navigationOnly && syntax !== 'invalid') {
        // An ordinary pending query will reveal its first hit on receipt.
        if (answered === criteria || namedSurah) setPendingEnter(criteria)
      }
    }}>
      {active && <button type="button" className="icon-btn quick-search-back" aria-label={t("ui.8b070f0497")} onClick={onClose}>
        <ArrowRight size={20} aria-hidden="true" />
      </button>}
      {!active && <button type="button" className="icon-btn reader-quick-search-trigger" aria-label={t("ui.cd32ebbeba")} title={t("quickSearch.tooltip")} onClick={onActivate}><QuickSearchIcon /></button>}
      <DictationInput onFocus={() => { if (!active) onActivate() }} speechLocale="ar" ref={input} type="search" value={query} maxLength={160} leadingIcon={active && <Search size={18} aria-hidden="true" />}
        aria-controls={selection.inputProps['aria-controls']} aria-activedescendant={activeDestination >= 0 ? selection.inputProps['aria-activedescendant'] : undefined}
        enterKeyHint={navigationOnly ? 'go' : 'search'}
        onClear={() => { selection.reset(); setPendingEnter(''); setQuery('') }}
        onChange={event => { if (!active) onActivate(); selection.reset(); setPendingEnter(''); setQuery(event.target.value) }} aria-label={t('ui.26fa3c1923')}
        placeholder={t('ui.a2897ec32a')} fitPlaceholder autoComplete="off" spellCheck={false} onKeyDown={event => { if (event.key === 'Escape') onClose(); else if (!event.nativeEvent.isComposing) selection.move(event) }}
        trailingControl={<SearchWorkspaceSettings quick matching={matching} onTextMode={() => setMode('text')}
          onMatching={change => { setPendingEnter(''); updateMatching(change) }} />} />
      {!query && examples && <span className="quick-examples" aria-hidden="true">
        <span>{hint}</span>
        {examples.split('|').map(sample => <bdi key={sample}>{sample.trim()}</bdi>)}
      </span>}
      <button type="button" className="quick-search-advanced" onClick={() => expand(scope === 'quran')}>
        <AdvancedSearchIcon size={18} />{t('ui.9617b95709')}
      </button>
    </form>
    {optionsBar ? createPortal(options, optionsBar) : options}
    {resultsBar && !miss && (activeResult || (query.trim() && (!navigationOnly || !destinations.length))) && createPortal(
      <div className="quick-search-status">
        {activeResult ? <OccurrenceStepper countLabel={t('ui.61cf4e03c8')}
          previous={{
            label: t(scope === 'quran' ? 'quickSearch.previousResult' : 'ui.1cfdb521b9'),
            count: index, disabled: index <= 0, description: neighborAddress(results[index - 1]),
            onClick: () => jump(results, index - 1),
          }}
          next={{
            label: t(scope === 'quran' ? 'quickSearch.nextResult' : 'ui.3c9bb58eee'),
            count: index === results.length - 1 && results.length > 1 ? undefined : results.length - index - 1, disabled: results.length <= 1,
            description: neighborAddress(results[(index + 1) % results.length]), onClick: () => jump(results, (index + 1) % results.length),
          }}
          center={<QuickSearchResultPicker key={`${scope}:${mode}:${query}`} meta={meta} results={results} index={index}
            onSelect={i => jump(results, i)} onFull={targetScope => onAdvanced({ query, mode, surahs: targetScope === 'quran' ? [] : [activeResult.s] })} />}
        /> : <span role="status">{syntax === 'invalid' ? t('searchProfessional.invalid') : navigationOnly ? t('ui.68f830ec5c') : busy ? t('ui.63509f3da4') : error ? t('ui.e5d91b8562') : (syntax === 'valid' || query.trim().length >= 2) ? t('ui.292cf63931') : t('ui.d1400e3d47')}</span>}
      </div>,
      resultsBar,
    )}
  </div>
}
