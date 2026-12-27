import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { t } from '@/lib/i18n'
import { toFa } from '@/lib/quran'
import type { QuranSearchResult } from '@/lib/quran-search'
import { fullExcerpts, searchExcerpts } from '@/lib/search-excerpts'
import { splitWord } from '@/lib/word-parts'
import QuranText from './QuranText'
import QuranHighlight from './QuranHighlight'

function snippet(result: QuranSearchResult, from: number, to: number) {
  const tokens: { text: string; selected: boolean }[] = []
  for (let i = from; i < to; i++) {
    const { prefix, stem } = splitWord({ t: result.words[i], wa: result.waw.includes(i + 1) })
    const mask = result.parts[i + 1] ?? 0
    if (prefix) tokens.push({ text: prefix, selected: !!(mask & 1) })
    tokens.push({ text: stem, selected: !!(mask & 2) })
  }
  const runs: { selected: boolean; words: string[] }[] = []
  for (const token of tokens) {
    const previous = runs.at(-1)
    if (previous?.selected === token.selected) previous.words.push(token.text)
    else runs.push({ selected: token.selected, words: [token.text] })
  }
  return runs.map((run, i) => <Fragment key={i}>
    {i > 0 && ' '}
    {run.selected ? <QuranHighlight text={run.words.join(' ')} /> : <QuranText text={run.words.join(' ')} />}
  </Fragment>)
}

export default function SearchResultCard({ rows, name, current, total, selected, onOpen, translation }: {
  rows: QuranSearchResult[]
  name: string
  current: number
  total: number
  selected?: {s:number; a:number}
  onOpen: (result: QuranSearchResult, position: number) => void
  translation: (result: QuranSearchResult) => ReactNode
}) {
  const preview = useMemo(() => searchExcerpts(rows), [rows])
  const clipped = preview.length < rows.length || preview.some(({ranges, result}) =>
    ranges.length > 1 || ranges[0][0] > 0 || ranges[0][1] < result.words.length)
  const [expanded, setExpanded] = useState(() => !!selected && rows.some(r => r.s === selected.s && r.a === selected.a)
    && !preview.some(({result}) => result.a === selected.a))
  const excerpts = expanded ? fullExcerpts(rows) : preview
  const group = rows[0].cooccurrenceGroup
  const runs: (typeof excerpts)[] = []
  for (const excerpt of excerpts) {
    const run = runs.at(-1)
    if (run && run[run.length - 1].result.a + 1 === excerpt.result.a) run.push(excerpt)
    else runs.push([excerpt])
  }
  return <article className="search-result-card" data-search-result-index={current}>
    {runs.map((run, runIndex) => <Fragment key={run[0].result.a}>
      {runIndex > 0 && <div className="search-verse-gap" aria-hidden="true">…</div>}
      <div className="search-verse-run" dir="rtl">
        {run.map(({result, ranges}, index) => {
          const {s,a} = result
          const position = result.positions.find(pos => ranges.some(([from,to]) => pos > from && pos <= to)) ?? 1
          return <span key={a} data-search-address={s + ':' + a}>
            {index > 0 && ' '}
            <a className="search-result-open" href={`/s/${s}/a/${a}`}
              aria-current={selected?.s === s && selected.a === a || undefined}
              aria-label={t('ui.a55b5ca0c4',{p0:name,p1:toFa(a)})}
              onClick={event => {
                if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
                event.preventDefault()
                onOpen(result, position)
              }}>
              {index === 0 && (
                <span className="search-result-meta">
                  <b>{name} {t('ui.f922b82cb1')} {toFa(a)}</b>
                  {runIndex === 0 && <>
                    <span className="search-result-position">{t('search.resultPosition', {current,total})}</span>
                    {group?.unit === 'context' && <span>{t('ui.16836d5471')} {toFa(group.from)}–{toFa(group.to)}</span>}
                    {group?.unit === 'surah' && <span>{t('occurrence.thisSurah')}</span>}
                  </>}
                  <span>{t('ui.1abf27acd0')}</span>
                </span>
              )}
              <span className="search-result-text font-quran" lang="ar">
                {ranges.map(([from,to], i) => <Fragment key={from}>
                  {from > 0 && '… '}{snippet(result,from,to)}
                  {i < ranges.length - 1 ? ' ' : to < result.words.length && ' …'}
                </Fragment>)}
              </span>
              {run.length > 1 && <span className="search-verse-number">{toFa(a)}</span>}
            </a>
          </span>
        })}
      </div>
      {run.map(({result}) => <Fragment key={result.a}>{translation(result)}</Fragment>)}
    </Fragment>)}
    {clipped && <button className="search-excerpt-toggle" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? t('ui.a023ed0970') : t('ui.d239a47f24')}
      {expanded ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
    </button>}
  </article>
}
