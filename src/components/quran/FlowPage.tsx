'use client'
import { comparisonSide, inComparison, inVerseRange, type ComparisonRange } from '@/lib/root-comparison'

import { ReaderPunctuation } from './useReaderPresentation'
import { useContext, useLayoutEffect, useRef, type ReactNode } from 'react'
import type { Translator, Verse, SurahData, SurahMeta, Translations } from '@/lib/quran'
import { toFa } from '@/lib/quran'
import { QuranVerse } from './QuranText'
import { Bismillah, SujudMark, SurahBand } from './Ornaments'
import { sujudKind } from '@/lib/sujud'
import SelectableWord from './SelectableWord'
import { rootColorStyle } from '@/lib/comparison-colors'
import FlowTranslations from './FlowTranslations'
import { analysisRangeContains, isAnalysisRange, matchesAnalysis, type AnalysisSelection } from '@/lib/analysis'
import type { Selection } from './MushafPage'

interface Props {
  preview?: boolean
  sm: SurahMeta
  surah: SurahData
  trans: Translations | null
  showTrans: boolean
  translator: Translator
  fontSize: number
  selection: Selection | null
  mutedComparisonRoots?: Set<string>
  comparisonRoots?: Record<string, number>
  comparisonRange?: ComparisonRange | null
  analysisSelection?: AnalysisSelection | null
  highlightRoot: string | null
  flash: { s: number; a: number; pos: number } | null
  onPlayOpening?: (s: number) => void
  onOpenSurahs?: () => void
  onVerseTap?: (s: number, verse: Verse) => void
  onWordTap: (sel: Selection) => void
}

/** One reading surface for both the reader and adjacent-surah previews. */
export function FlowSurface({ children }: { children: ReactNode }) {
  return <div className="reader-search-width py-4 pb-8">{children}</div>
}

/** Continuous, flowing surah view (متن پیوسته) */
export default function FlowPage({ preview = false, sm, surah, trans, showTrans, translator, fontSize, selection, highlightRoot, mutedComparisonRoots, comparisonRoots, comparisonRange, analysisSelection, flash, onVerseTap, onWordTap, onPlayOpening, onOpenSurahs }: Props) {
  const punctuation = useContext(ReaderPunctuation)
  const textRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const text = textRef.current
    if (!text || preview) return
    return alignFlowEdges(text, punctuation)
  }, [surah, fontSize, punctuation, preview])
  return (
    <div>
      {(!preview || surah.v[0]?.n === 1) && <div style={{ fontSize: fontSize * 1.12 }}>
        <SurahBand sm={sm} onNavigate={onOpenSurahs} />
        {sm.b && <Bismillah surah={sm.n} active={analysisSelection?.s===sm.n && analysisSelection.a===0} onPlay={onPlayOpening} size={`${fontSize}px`} />}
      </div>}
      <div ref={textRef} data-quran-copy-surface className="font-quran flow-quran mt-2 relative" dir="rtl" lang="ar"
        style={{ fontSize, lineHeight: 2.05, color: 'var(--ink)' }}>
        {surah.v.map(v => {
          const kind = sujudKind(surah.n, v.n)
          const isRange = analysisRangeContains(analysisSelection, surah.n, v.n)
          const comparisonMark = comparisonRange?.s === surah.n ? comparisonSide(v.n, comparisonRange) : undefined
          const continues = comparisonMark && comparisonRange ? comparisonSide(v.n + 1, comparisonRange) === comparisonMark
            : isRange && v.n < surah.vc && analysisRangeContains(analysisSelection, surah.n, v.n + 1)
          return (
          <span key={v.n} data-verse={v.n}>
          <span className={isRange ? 'analysis-range' : undefined} data-comparison-side={comparisonMark}
            data-comparison-range={comparisonMark === 'source' ? 'true' : undefined}>
            <QuranVerse verse={v} beforeMarker={kind && <SujudMark kind={kind} />}
              onActivate={onVerseTap && (() => onVerseTap(surah.n, v))}
              renderWord={(w, i) => {
                const hue = comparisonRange?.s === surah.n && inComparison(v.n, comparisonRange) && w.r ? comparisonRoots?.[w.r] : undefined
                const isFlash = flash && flash.s === surah.n && flash.a === v.n && flash.pos === i + 1
                const activeSelection = isAnalysisRange(analysisSelection) ? null : analysisSelection?.tab === 'word' ? analysisSelection : selection
                const isSelected = activeSelection?.s === surah.n && activeSelection.a === v.n && activeSelection.pos === i + 1
                const isSameRoot = highlightRoot && w.r === highlightRoot
                const isAnalysis = analysisSelection?.tab !== 'root' && matchesAnalysis(analysisSelection, surah.n, v.n, i + 1, w)
                return (
                  <SelectableWord word={w} location={{ s: surah.n, a: v.n, pos: i + 1 }} selection={activeSelection} onWordTap={onWordTap}
                    style={hue !== undefined ? rootColorStyle(hue) : undefined}
                    data-comparison-root={hue !== undefined ? w.r : undefined}
                    className={`quran-word${hue !== undefined ? ` comparison-shared${mutedComparisonRoots?.has(w.r!) ? ' comparison-muted' : ''}${inVerseRange(v.n, comparisonRange!) ? ' comparison-inside' : ' comparison-outside'}` : ''}${isFlash ? ' flash' : ''}${isSameRoot ? ' same-root' : ''}${isSameRoot && comparisonRange?.s === surah.n ? (inVerseRange(v.n, comparisonRange) ? ' range-inside' : ' range-outside') : ''}${isAnalysis ? ' analysis-selected' : ''}${isSelected && (!analysisSelection || analysisSelection.tab === 'root' || analysisSelection.tab === 'word') ? ' selected-word' : ''}`}
                  />
                )
              }} />
            {continues ? ' ' : null}
          </span>{!continues ? ' ' : null}
          </span>
        )})}
        {showTrans && <FlowTranslations container={textRef} surah={surah} trans={trans} translator={translator} fontSize={fontSize} />}
      </div>


    </div>
  )
}

// Justification aligns advance boxes. Hafs leaves different amounts of ink
// outside those boxes, particularly under a final ra. Correct only the painted
// left edge of full lines, without reflowing the selectable text or its spaces.
function alignFlowEdges(text: HTMLElement, punctuation: boolean) {
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return
  ctx.direction = 'rtl'
  ctx.textAlign = 'left'
  ctx.textRendering = 'geometricPrecision'
  const adjusted = new Set<HTMLElement>()
  let lastWidth = 0
  let live = true
  const clear = () => {
    for (const token of adjusted) {
      token.style.removeProperty('left')
      delete token.dataset.opticalEdge
    }
    adjusted.clear()
  }
  const measure = () => {
    if (!live || !text.clientWidth) return
    clear()
    lastWidth = text.clientWidth
    const box = text.getBoundingClientRect()
    const size = parseFloat(getComputedStyle(text).fontSize)
    const changes: [HTMLElement, number][] = []
    const tokens = text.querySelectorAll<HTMLElement>('.quran-word, .ayah-marker')
    for (const token of tokens) {
      // A suffix is painted by the wrapper, outside the Hafs stem. Align
      // its actual ink and move the word and punctuation together.
      const wrapper = token.parentElement!
      const suffix = punctuation && token.dataset.wordPart === 'stem' && wrapper.dataset.readerAfter
      const edge = suffix ? wrapper : token
      const rect = edge.getBoundingClientRect()
      const gap = rect.left - box.left
      if (gap > size * .32 || token === tokens[tokens.length - 1]) continue
      const style = getComputedStyle(edge, suffix ? '::after' : null)
      ctx.font = style.fontSize + ' ' + (suffix ? style.fontFamily : 'Hafs')
      const metrics = ctx.measureText(suffix || token.textContent || '')
      const inset = (suffix ? 0 : (rect.width - metrics.width) / 2) - metrics.actualBoundingBoxLeft
      const shift = size * .04 - gap - inset
      if (Math.abs(shift) > .2 && Math.abs(shift) <= size * .35) changes.push([edge, shift])
    }
    for (const [token, shift] of changes) {
      token.dataset.opticalEdge = ''
      token.style.left = shift + 'px'
      adjusted.add(token)
    }
  }
  const observer = new ResizeObserver(() => {
    if (text.clientWidth !== lastWidth && document.fonts.status === 'loaded') measure()
  })
  observer.observe(text)
  document.fonts.ready.then(measure)
  document.fonts.addEventListener('loadingdone', measure)
  return () => {
    live = false
    observer.disconnect()
    document.fonts.removeEventListener('loadingdone', measure)
    clear()
  }
}
