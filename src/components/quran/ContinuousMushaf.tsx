'use client'
import {t} from '@/lib/i18n'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from 'react'
import { loadSurah, loadTrans, toFa, type Meta, type SurahData, type Translations, type Translator } from '@/lib/quran'
import { pageDivisions } from '@/lib/mushaf-divisions'
import MushafPage from './MushafPage'
import { translationDirection, translationLanguage } from '@/lib/translations'


type ReadingProps = Pick<ComponentProps<typeof MushafPage>, 'selection' | 'highlightRoot' | 'analysisSelection' | 'comparisonRange' | 'comparisonRoots' | 'mutedComparisonRoots' | 'flash' | 'onWordTap' | 'onVerseTap' | 'onOpenSurahs' | 'onPlayOpening'>
type Bundle = { data: Map<number, SurahData>; translations: Map<number, Translations> }
const bundles = new Map<string, Bundle>()
const totalPages = 604
const PAGE_GAP = 12

function PageFolio({ meta, page }: { meta: Meta; page: number }) {
  const { juz, hizb } = pageDivisions(meta.pages[page - 1])
  const range = ({from, to}: typeof juz) =>
    <bdi dir="ltr">{toFa(from)}{from !== to && <>–{toFa(to)}</>}</bdi>
  return <>
    <span className="mushaf-division folio-juz" dir="auto">{t('ui.f74f9b04c7')} {range(juz)}</span>
    <span className="mushaf-folio" aria-hidden="true">{toFa(page)}</span>
    <span className="mushaf-division folio-hizb" dir="auto">{t('audio.hizb')} {range(hizb)}</span>
  </>
}

function PageContent({ meta, page, showTrans, translator, pageHeight, onReady, onMeasure, ...reading }: ReadingProps & {
  meta: Meta; page: number; showTrans: boolean; translator: Translator; pageHeight: number
  onReady: () => void; onMeasure: (page: number, height: number) => void
}) {
  const key = `${page}:${showTrans}:${translator}`
  const [bundle, setBundle] = useState<Bundle | null>(() => bundles.get(key) ?? null)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let live = true
    setError(false)
    const cached = bundles.get(key)
    if (cached) { setBundle(cached); onReady(); return }
    setBundle(null)
    const surahs = [...new Set(meta.pages[page - 1].map(seg => seg.s))]
    Promise.all(surahs.map(async s => [s, await loadSurah(s)] as const))
      .then(async entries => {
        const next: Bundle = { data: new Map(entries), translations: new Map() }
        if (live) { setBundle(next); onReady() }
        if (showTrans) {
          const translations = await Promise.all(surahs.map(async s => [
            s, await loadTrans(s, translator).catch(() => ({})),
          ] as const))
          const translated = { ...next, translations: new Map(translations) }
          if (live) { setBundle(translated); onReady() }
          // A failed translation can be fetched again when the page is reopened.
          if (!translations.some(([, data]) => !Object.keys(data).length)) bundles.set(key, translated)
        } else bundles.set(key, next)
      }).catch(() => { if (live) setError(true) })
    return () => { live = false }
  }, [key, meta, page, showTrans, retry, onReady])
  useLayoutEffect(() => {
    if (!ref.current) return
    const observer = new ResizeObserver(entries => onMeasure(page, entries[0].borderBoxSize?.[0]?.blockSize ?? entries[0].contentRect.height))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [page, onMeasure])
  return <div ref={ref} className="mushaf-frame continuous-mushaf-page" style={{ minHeight: pageHeight }}>
    {!bundle ? <div className="flex items-center justify-center" style={{ minHeight: pageHeight }}>
      {error ? <button className="chip" onClick={() => setRetry(n => n + 1)}>{t("ui.34bee90de8")}</button>
        : <p className="text-xs" role="status" style={{ color: 'var(--ink-faint)' }}>{t("ui.d588c14502")}{' '}{toFa(page)}…</p>}
    </div> : <>
      <div className="mushaf-page-pan" dir="rtl" style={{ minHeight: pageHeight }}>
        <MushafPage meta={meta} page={page} pageData={bundle.data} {...reading} />
        <PageFolio meta={meta} page={page} />
      </div>
      {showTrans && <div className="px-4 py-3 leading-8" dir={translationDirection(translator)} lang={translationLanguage(translator)}>
        {meta.pages[page - 1].map(seg => bundle.data.get(seg.s)!.v.filter(v => v.n >= seg.f && v.n <= seg.t).map(v =>
          <span key={v.n} data-translation-surah={seg.s} data-translation-verse={v.n}>{toFa(v.n)} {bundle.translations.get(seg.s)?.[String(v.n)]?.[translator] || t('translation.unavailable')}{' '}</span>
        ))}
      </div>}
    </>}
  </div>
}

/** Keep cheap page placeholders, mounting Quran text only near the viewport. */
export default function ContinuousMushaf({ meta, page, navigationRevision, onPageChange, onContentReady, showTrans, translator, ...reading }: ReadingProps & {
  meta: Meta; page: number; navigationRevision: number; onPageChange: (page: number) => void; onContentReady: () => void
  showTrans: boolean; translator: Translator
}) {
  const scroll = useRef<HTMLDivElement>(null)
  const sections = useRef(new Map<number, HTMLElement>())
  const heights = useRef(new Map<number, number>())
  const current = useRef(page)
  const requested = useRef(page)
  requested.current = page
  const [size, setSize] = useState({ w: 360, h: 700 })
  const [range, setRange] = useState({ from: Math.max(1, page - 2), to: Math.min(totalPages, page + 2) })
  const frame = useRef(0)
  const anchor = useRef<{ page: number; line: string; top: number } | null>(null)
  const lastNavigation = useRef(navigationRevision)
  const committedSize = useRef(size)
  const report = useRef(onPageChange)
  report.current = onPageChange
  const pageHeight = Math.ceil(Math.max(size.h, Math.min(size.w, 640) * 1.35))
  const rowHeight = pageHeight + PAGE_GAP
  const findPage = useCallback((y: number) => {
    let low = 1, high = totalPages
    while (low < high) {
      const middle = Math.ceil((low + high) / 2)
      if ((sections.current.get(middle)?.offsetTop ?? Infinity) <= y) low = middle
      else high = middle - 1
    }
    return low
  }, [])
  const update = useCallback(() => {
    if (!scroll.current) return
    const el = scroll.current
    // A scroll event can arrive between viewport resize and React committing
    // the new placeholder heights. Keep the last stable line until both agree.
    if (el.clientWidth !== committedSize.current.w || el.clientHeight !== committedSize.current.h) return
    const first = findPage(el.scrollTop)
    const last = findPage(el.scrollTop + el.clientHeight)
    const next = { from: Math.max(1, first - 2), to: Math.min(totalPages, last + 2) }
    setRange(old => old.from === next.from && old.to === next.to ? old : next)
    const active = findPage(el.scrollTop + Math.min(120, el.clientHeight * .2))
    const top = el.getBoundingClientRect().top
    const lines = sections.current.get(active)?.querySelectorAll<HTMLElement>('.mushaf-line')
    const visible = lines && [...lines].find(line => line.getBoundingClientRect().bottom > top + 2)
    anchor.current = visible && visible.getBoundingClientRect().top < top + el.clientHeight
      ? { page: active, line: visible.dataset.line!, top: visible.getBoundingClientRect().top - top } : null
    if (active !== current.current) { current.current = active; report.current(active) }
  }, [findPage])
  const schedule = useCallback(() => {
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(update)
  }, [update])
  const measure = useCallback((p: number, height: number) => {
    heights.current.set(p, Math.ceil(height) + PAGE_GAP)
    schedule()
  }, [schedule])
  useLayoutEffect(() => {
    const el = scroll.current
    if (!el) return
    const resize = () => setSize(old => old.w === el.clientWidth && old.h === el.clientHeight ? old : { w: el.clientWidth, h: el.clientHeight })
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    return () => { observer.disconnect(); cancelAnimationFrame(frame.current) }
  }, [])
  useLayoutEffect(() => {
    const p = requested.current
    current.current = p
    setRange({ from: Math.max(1, p - 2), to: Math.min(totalPages, p + 2) })
    const el = scroll.current
    const section = sections.current.get(p)
    const saved = lastNavigation.current === navigationRevision ? anchor.current : null
    lastNavigation.current = navigationRevision
    const line = saved?.page === p && section?.querySelector<HTMLElement>(`[data-line="${saved.line}"]`)
    if (el && line && saved) {
      // The font fit and browser scroll anchoring may settle after this
      // layout effect. Correct their residual displacement on the next frame.
      const align = () => {
        if (line.isConnected) el.scrollTop += line.getBoundingClientRect().top - el.getBoundingClientRect().top - saved.top
      }
      align()
      const restore = requestAnimationFrame(() => {
        align()
        committedSize.current = size
        schedule()
      })
      return () => cancelAnimationFrame(restore)
    }
    committedSize.current = size
    el?.scrollTo({ top: section?.offsetTop ?? 0, behavior: 'instant' })
    schedule()
  }, [navigationRevision, size, showTrans, schedule])

  return <div ref={scroll} data-reading-scroll data-continuous-mushaf className="relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden nice-scroll"
    onScroll={schedule} style={{ overscrollBehaviorY: 'contain' }}>
    {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => {
      const visible = p >= range.from && p <= range.to
      return <section key={p} ref={el => { if (el) sections.current.set(p, el); else sections.current.delete(p) }}
        data-mushaf-page={p} aria-label={t("ui.f9119fddb7",{p0:(toFa(p))})} className="relative w-full max-w-[640px] mx-auto"
        style={{ minHeight: visible ? rowHeight : heights.current.get(p) ?? rowHeight, paddingBottom: PAGE_GAP }}>
        {visible && <PageContent key={`${p}:${showTrans}`} meta={meta} page={p} showTrans={showTrans} translator={translator}
          pageHeight={pageHeight} onReady={onContentReady} onMeasure={measure} {...reading} />}
      </section>
    })}
  </div>
}
