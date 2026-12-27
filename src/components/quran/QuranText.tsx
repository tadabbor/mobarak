'use client'

import { Fragment, type ReactNode } from 'react'
import { ayahMarker } from '@/lib/ayah-marker'
import { t } from '@/lib/i18n'
import { toFa, type Verse, type Word } from '@/lib/quran'
import { quranDisplayText } from '@/lib/quran-display'
import { displayWordText } from '@/lib/word-parts'

/** Leave joining and mark placement to Hafs. Never wrap individual diacritics. */
export default function QuranText({ text, emphasis }: { text: string; emphasis?: readonly string[] }) {
  const clean = quranDisplayText(text)
  if (!emphasis) return <>{clean}</>
  return <>{clean.split(' ').map((word, i) => <Fragment key={i}>
    {i > 0 && ' '}{emphasis.includes(word) ? <strong>{word}</strong> : word}
  </Fragment>)}</>
}

export function AyahMarker({ n, onActivate }: { n: number; onActivate?: () => void }) {
  const { text, ...attrs } = ayahMarker(n)
  if (!onActivate) return <span {...attrs} aria-hidden>{text}</span>
  return <button type="button" {...attrs} aria-label={t('ui.91e40f6b9f', { p0: toFa(n) })}
    onClick={event => {
      if (event.detail && window.getSelection()?.toString().trim()) return
      onActivate()
    }}>{text}</button>
}

// Continuous text and highlighted excerpts share the same ending. The page
// renderer places these same primitives independently in measured Mushaf lines.
type VerseContent = {
  verse: Verse
  renderWord?: (word: Word, index: number) => ReactNode
  beforeMarker?: ReactNode
} | { children: ReactNode; number?: number }
export function QuranVerse(props: VerseContent & { onActivate?: () => void; className?: string }) {
  const number = 'verse' in props ? props.verse.n : props.number
  const marker = number !== undefined && <AyahMarker n={number} onActivate={props.onActivate} />
  if ('verse' in props && props.renderWord) {
    const { verse, renderWord, beforeMarker } = props
    return <>{verse.w.map((word, i) => {
      const last = i === verse.w.length - 1
      return <span key={i} className={last ? 'whitespace-nowrap' : undefined}>
        {renderWord(word, i)}{' '}{last && <>{beforeMarker}{marker}</>}
      </span>
    })}</>
  }
  return <>
    <span className={props.className ? 'font-quran ' + props.className : 'font-quran'} lang="ar" dir="rtl">
      {'verse' in props ? <QuranText text={props.verse.w.map(displayWordText).join(' ')} /> : props.children}
    </span>
    {marker && <>{' '}{marker}</>}
  </>
}

/** A notebook selection may begin or end inside a verse. */
export function QuranRange({ tokens }: { tokens: readonly { word?: Word; ayah: number }[] }) {
  return <bdi className="font-quran" lang="ar" dir="rtl">
    {tokens.map(({word, ayah}, i) => <Fragment key={i}>
      {i > 0 && ' '}
      {word ? <QuranText text={displayWordText(word)} /> : <AyahMarker n={ayah} />}
    </Fragment>)}
  </bdi>
}
