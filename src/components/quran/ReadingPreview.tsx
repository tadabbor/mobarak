'use client'

import { useEffect, useState } from 'react'
import { currentLanguage, t } from '@/lib/i18n'
import { toFa, loadSurah, loadTrans, type Meta, type SurahData, type Translator } from '@/lib/quran'
import { readerFontSize } from '@/lib/reader-settings'
import { translationDirection, translationLanguage } from '@/lib/translations'
import MushafPage from './MushafPage'
import { displayWordText } from '@/lib/word-parts'
import QuranText from './QuranText'
import { AyahMarker } from './Ornaments'
import type { ReadingMode } from '@/lib/reading-route'

export default function ReadingPreview({ meta, translator, mode, scale, visible }: {
  meta: Meta; translator: Translator; mode: ReadingMode; scale: number; visible: boolean
}) {
  const [data, setData] = useState<Map<number, SurahData>>()
  const [translation, setTranslation] = useState<{ id: Translator; text: string }>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    loadSurah(94).then(s => { if (live) setData(new Map([[94, s]])) })
      .catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [])
  useEffect(() => {
    if (!visible) return
    let live = true
    loadTrans(94, translator).then(result => result['6']?.[translator]).catch(() => '')
      .then(text => { if (live) setTranslation({ id: translator, text: text || t('translation.unavailable') }) })
    return () => { live = false }
  }, [translator, visible])
  const verse = data?.get(94)?.v.find(v => v.n === 6)
  const surah = meta.surahs[93]
  return <div className="reading-preview text-center">
    {['start','end'].map(edge => <svg key={edge} className={'preview-flower ' + edge} aria-hidden="true" viewBox="-90 -90 180 180" fill="none" stroke="currentColor">
      {Array.from({ length: 12 }, (_, i) => <path key={i} transform={'rotate(' + i * 30 + ')'} d="M0 0 L-17 -41 L0 -87 L17 -41 Z M0 -22 L-11 -48 0 -66 11 -48 Z" />)}
    </svg>)}
    <small className="text-[var(--ink-soft)]">{mode === 'flow'
      ? (currentLanguage() === 'fa' ? surah.fa : surah.ar) + ' ' + toFa(6)
      : t('ui.f9119fddb7', { p0:toFa(surah.pg) })}</small>
    {failed ? t('ui.d5455de594') : !data || !verse ? t('ui.069a6fab08') : mode === 'flow'
      ? <div className="font-quran leading-loose" lang="ar" dir="rtl" style={{ fontSize: readerFontSize(scale) }}>
        <QuranText text={verse.w.map(displayWordText).join(' ')} /> <AyahMarker n={verse.n} />
      </div>
      : <MushafPage preview meta={meta} page={surah.pg} pageData={data} selection={null} highlightRoot={null} flash={null} onWordTap={() => {}} />}
    {visible && translation?.id === translator && <p className="text-sm leading-7" dir={translationDirection(translator)} lang={translationLanguage(translator)}>{translation.text}</p>}
  </div>
}
