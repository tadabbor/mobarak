'use client'
import { comparisonSide, inComparison, inVerseRange, type ComparisonRange } from '@/lib/root-comparison'

import { ReaderPunctuation } from './useReaderPresentation'
import { useContext, useLayoutEffect, useMemo, useRef } from 'react'
import type { Meta, SurahData, SurahMeta, Verse } from '@/lib/quran'
import { divisionStart } from '@/lib/mushaf-divisions'
import { Bismillah, HizbMark, SujudMark, SurahBand } from './Ornaments'
import { sujudKind } from '@/lib/sujud'
import { kashidaSites, MIN_WORD_GAP, mushafType, naturalEnding } from '@/lib/mushaf-type'
import { displayWordText } from '@/lib/word-parts'
import QuranText, { AyahMarker } from './QuranText'
import SelectableWord from './SelectableWord'
import { rootColorStyle } from '@/lib/comparison-colors'
import { analysisRangeContains, isAnalysisRange, matchesAnalysis, type AnalysisSelection } from '@/lib/analysis'

export interface Selection {
  s: number
  a: number
  pos: number
  text: string
  root: string | null
  part?: 'prefix' | 'stem'
  fromMarker?: boolean
}

type LineItem =
  | { kind: 'band'; sm: SurahMeta }
  | { kind: 'bism'; s: number }
  | { kind: 'division'; hizb: number; quarter: number }
  | { kind: 'word'; s: number; a: number; pos: number; t: string; r: string | null; form?: string; wa?: boolean }
  | { kind: 'marker'; s: number; verse: Verse }

interface Props {
  meta: Meta
  page: number
  pageData: Map<number, SurahData>
  preview?: boolean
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

export default function MushafPage({ meta, page, pageData, preview, selection, highlightRoot, mutedComparisonRoots, comparisonRoots, comparisonRange, analysisSelection, flash, onVerseTap, onWordTap, onPlayOpening, onOpenSurahs }: Props) {
  const punctuation = useContext(ReaderPunctuation)
  const frameRef = useRef<HTMLDivElement>(null)
  const lines = useMemo(() => {
    const map = new Map<number, LineItem[]>()
    const push = (ln: number, item: LineItem) => {
      if (!map.has(ln)) map.set(ln, [])
      map.get(ln)!.push(item)
    }
    const segs = meta.pages[page - 1] || []
    for (const seg of segs) {
      const surah = pageData.get(seg.s)
      if (!surah) continue
      const sm = meta.surahs[seg.s - 1]
      for (const v of surah.v) {
        if (v.n < seg.f || v.n > seg.t || v.p !== page) continue
        const vLines = v.w.map(w => w.l).filter((x): x is number => x != null)
        if (vLines.length === 0) continue
        if (v.n === 1) {
          const first = Math.min(...vLines)
          const headerLine = first - (sm.b ? 2 : 1)
          // Some Madani pages start their text on line 2: the surah band
          // occupies the slot above the numbered text lines (slot 0).
          if (headerLine >= 0) push(headerLine, { kind: 'band', sm })
          if (sm.b && headerLine + 1 >= 1) push(headerLine + 1, { kind: 'bism', s: seg.s })
        }
        const start = divisionStart(seg.s, v.n)
        if (start) push(vLines[0], { kind: 'division', ...start })
        let lastLn = vLines[vLines.length - 1]
        v.w.forEach((w, i) => {
          const ln = w.l ?? lastLn
          push(ln, { kind: 'word', s: seg.s, a: v.n, pos: i + 1, t: w.t, r: w.r ?? null, form: w.form, wa: w.wa })
          lastLn = ln
        })
        push(lastLn, { kind: 'marker', s: seg.s, verse: v })
      }
    }
    return map
  }, [meta, page, pageData])

  const lineNums = Array.from({ length: 16 }, (_, i) => i).filter(ln => {
    const items = lines.get(ln)
    return (!preview || ln >= 13) && items && items.length > 0
  })

  // lines containing the highlighted root → edge ticks (at-a-glance root map)
  const tickIdx = useMemo(() => {
    if (!highlightRoot) return []
    const out: number[] = []
    lineNums.forEach((ln, idx) => {
      const items = lines.get(ln) || []
      if (items.some(it => it.kind === 'word' && it.r === highlightRoot)) out.push(idx)
    })
    return out
  }, [lines, lineNums, highlightRoot])

  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    let live = true
    // Only the rendered text node gets a joining stroke. Keep the original
    // word, search coordinates and selection model untouched.
    const strokes = new Map<Text, string>()
    function restore() {
      for (const [node, original] of strokes) node.data = original
      strokes.clear()
    }
    const ctx = document.createElement('canvas').getContext('2d')
    if (ctx) {
      ctx.font = '100px Hafs'
      ctx.direction = 'rtl'
      ctx.textRendering = 'geometricPrecision'
    }
    const measure = () => {
      if (!live) return
      const pageLines = [...frame.querySelectorAll<HTMLElement>('.mushaf-line')]
      if (!pageLines.length || !frame.clientWidth) return
      const available = pageLines[0].getBoundingClientRect().width - 1
      if (available <= 0) return
      // Read intrinsic runs at a common size before justifying. Batch writes
      // and reads to avoid one synchronous layout per line.
      restore()
      const probe = available / 16
      frame.style.fontSize = probe + 'px'
      for (const line of pageLines) {
        line.style.fontSize = ''
        line.style.columnGap = '0px'
        line.style.justifyContent = 'center'
      }
      const spanWidth = (line: HTMLElement) =>
        line.firstElementChild!.getBoundingClientRect().right - line.lastElementChild!.getBoundingClientRect().left
      const candidates = pageLines.map(line => {
        if (!ctx || !document.fonts.check('30px Hafs')) return []
        return [...line.querySelectorAll('[data-word-part="stem"]')].flatMap(el => {
          const node = el.firstChild
          if (!(node instanceof Text)) return []
          const sites = kashidaSites(node.data)
          if (!sites.length) return []
          const width = ctx.measureText(node.data).width
          return sites.flatMap(({index: at, score}, rank) => {
            const extended = node.data.slice(0, at) + 'ـ' + node.data.slice(at)
            const extra = (ctx.measureText(extended).width - width) / 100
            return extra > .12 && extra < .55 ? [{node, at, extra, score, rank}] : []
          })
        }).sort((a,b) => a.rank - b.rank || b.score - a.score)
      })
      const runs = pageLines.map((line,i) => {
        const fixed = [...line.querySelectorAll('.ayah-marker')].reduce((sum,m)=>sum+m.getBoundingClientRect().width,0)
        const last = lines.get(Number(line.dataset.line))?.at(-1)
        const ending = last?.kind === 'marker' &&
          naturalEnding(last.s, last.verse.n, meta.surahs[last.s - 1].vc)
        return { fixed, ending, units: (spanWidth(line)-fixed)/probe, gaps: line.childElementCount-1,
          extensions: candidates[i] }
      })
      const strokeWidth = ctx ? ctx.measureText('ـ').width / 100 : 0
      const { base, sizes } = mushafType(available, runs, page <= 2, strokeWidth, punctuation)
      frame.style.fontSize = base + 'px'
      pageLines.forEach((line, i) => {
        // Insert from rightmost string offset first so earlier offsets stay valid.
        const joins = sizes[i].chosen.map(index => candidates[i][index])
        for (const {node, at} of joins.sort((a,b) => b.at - a.at)) {
          if (!strokes.has(node)) strokes.set(node, node.data)
          node.insertData(at, 'ـ')
        }
        line.style.fontSize = sizes[i].size + 'px'
        line.style.columnGap = (sizes[i].justify ? MIN_WORD_GAP : sizes[i].gap) + 'em'
      })
      // Hinting can move the last glyph by a fraction of a pixel.
      for (let pass = 0; pass < 4; pass++) {
        const widths = pageLines.map(spanWidth)
        if (widths.every(w => w <= available)) break
        widths.forEach((w,i) => {
          if (w <= available) return
          sizes[i].size *= (available - runs[i].fixed - 1) / (w - runs[i].fixed)
          pageLines[i].style.fontSize = sizes[i].size + 'px'
        })
      }
      pageLines.forEach((line,i) => {
        if (sizes[i].justify) line.style.justifyContent = 'space-between'
      })
      for (const line of pageLines) {
        line.removeAttribute('data-comparison-band')
        const bounds = line.getBoundingClientRect()
        const runs: { left: number; right: number; side: string }[] = []
        let previousSide: string | null = null
        for (const child of line.children) {
          const side = child.getAttribute('data-comparison-side')
          if (side) {
            const rect = child.getBoundingClientRect()
            const run = side === previousSide ? runs.at(-1) : undefined
            if (run) {
              run.left = Math.min(run.left, rect.left)
              run.right = Math.max(run.right, rect.right)
            } else runs.push({ left: rect.left, right: rect.right, side })
          }
          previousSide = side
        }
        if (runs.length) {
          line.style.setProperty('--comparison-underlines', runs.map(({ left, right, side }) => {
            const color = side === 'source' ? 'var(--comparison-source)' : 'var(--comparison-destination)'
            return `linear-gradient(${color}, ${color}) ${left - bounds.left}px bottom / ${right - left}px 2px no-repeat`
          }).join(', '))
          line.setAttribute('data-comparison-band', 'true')
        }
        line.removeAttribute('data-analysis-range')
        if (!isAnalysisRange(analysisSelection)) continue
        const words = [...line.querySelectorAll<HTMLElement>('.analysis-selected')].map(word => word.closest<HTMLElement>('[data-surah][data-ayah]') ?? word)
        words.push(...line.querySelectorAll<HTMLElement>('[data-analysis-marker]'))
        if (!words.length) continue
        const rects = words.map(word => word.getBoundingClientRect())
        const left = Math.min(...rects.map(rect => rect.left))
        const right = Math.max(...rects.map(rect => rect.right))
        line.style.setProperty('--range-left', `${left - bounds.left}px`)
        line.style.setProperty('--range-width', `${right - left}px`)
        line.setAttribute('data-analysis-range', 'true')
      }
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    document.fonts.ready.then(measure)
    document.fonts.addEventListener("loadingdone", measure)
    return () => { live = false; restore(); observer.disconnect(); document.fonts.removeEventListener("loadingdone", measure) }
  }, [analysisSelection, comparisonRange, lines, meta, page, punctuation])

  const n = lineNums.length

  return (
    <div
      ref={frameRef} lang="ar" data-quran-copy-surface
      className="font-quran mushaf-typeset relative w-full"
      data-opening={page <= 2 || undefined}
      style={{ lineHeight: 1.75, color: 'var(--ink)' }}
      dir="rtl"
    >
      {tickIdx.map(idx => (
        <span
          key={`tick-${idx}`}
          className="root-tick"
          style={{ top: n > 1 ? `${(idx / (n - 1)) * 96 + 2}%` : '50%' }}
        />
      ))}
      {lineNums.map(ln => {
        const items = lines.get(ln)!
        if (items.length === 1 && items[0].kind === 'band')
          return <SurahBand key={ln} sm={items[0].sm} onNavigate={onOpenSurahs} />
        if (items.length === 1 && items[0].kind === 'bism')
          return <Bismillah key={ln} surah={items[0].s} active={analysisSelection?.s===items[0].s && analysisSelection.a===0} onPlay={onPlayOpening} />
        return (
          <div key={ln} data-line={ln} className="mushaf-line">
            {items.map((it, i) => {
              if (it.kind === 'division') return <HizbMark key={i} hizb={it.hizb} quarter={it.quarter} />
              if (it.kind === 'marker') {
                const { s, verse } = it
                const comparisonMark = comparisonRange?.s === s ? comparisonSide(verse.n, comparisonRange) : undefined
                const analysisMarker = analysisRangeContains(analysisSelection, s, verse.n)
                const kind = sujudKind(s, verse.n)
                return <span key={i} data-analysis-marker={analysisMarker?'true':undefined} data-comparison-side={comparisonMark} data-comparison-range={comparisonMark === 'source' ? 'true' : undefined}>{kind&&<SujudMark kind={kind}/>}<AyahMarker n={verse.n} onActivate={onVerseTap && (() => onVerseTap(s, verse))} /></span>
              }
              if (it.kind !== 'word') return null
              if (preview) return <span key={i}><QuranText text={displayWordText(it)} /></span>
              const isFlash = flash && flash.s === it.s && flash.a === it.a && flash.pos === it.pos
              const activeSelection = isAnalysisRange(analysisSelection) ? null : analysisSelection?.tab === 'word' ? analysisSelection : selection
              const isSelected = activeSelection?.s === it.s && activeSelection.a === it.a && activeSelection.pos === it.pos
              const isSameRoot = highlightRoot && it.r === highlightRoot
              const comparisonMark = comparisonRange?.s === it.s ? comparisonSide(it.a, comparisonRange) : undefined
              const hue = comparisonRange?.s === it.s && inComparison(it.a, comparisonRange) && it.r ? comparisonRoots?.[it.r] : undefined
              const isAnalysis = analysisSelection?.tab !== 'root' && matchesAnalysis(analysisSelection, it.s, it.a, it.pos, { t: it.t, l: null, r: it.r ?? undefined, form: it.form })
              return (
                <SelectableWord word={{ t: it.t, l: null, r: it.r ?? undefined, wa: it.wa }} location={{ s: it.s, a: it.a, pos: it.pos }} selection={activeSelection} onWordTap={onWordTap}
                  key={i}
                  style={hue !== undefined ? rootColorStyle(hue) : undefined}
                  data-comparison-root={hue !== undefined ? it.r : undefined}
                  data-comparison-side={comparisonMark} data-comparison-range={comparisonMark === 'source' ? 'true' : undefined}
                  className={`quran-word${hue !== undefined ? ` comparison-shared${mutedComparisonRoots?.has(it.r!) ? ' comparison-muted' : ''}${inVerseRange(it.a, comparisonRange!) ? ' comparison-inside' : ' comparison-outside'}` : ''}${isFlash ? ' flash' : ''}${isSameRoot ? ' same-root' : ''}${isSameRoot && comparisonRange?.s === it.s ? (inVerseRange(it.a, comparisonRange) ? ' range-inside' : ' range-outside') : ''}${isAnalysis ? ' analysis-selected' : ''}${isSelected && (!analysisSelection || analysisSelection.tab === 'root' || analysisSelection.tab === 'word') ? ' selected-word' : ''}`}
                />
              )
            })}
          </div>
        )
      })}
    </div>
  )
}
