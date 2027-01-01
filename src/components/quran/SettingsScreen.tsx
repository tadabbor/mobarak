'use client'

import { useState, useRef, useEffect } from 'react'
import { ShakeSetting } from "./ShakeSetting"
import { ReaderPunctuationSetting } from "./ReaderDisplayMenu"
import { studyT } from "@/lib/study-messages"
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { StudyDisplaySection } from './StudyDisplayControls'
import ReadingPreview from './ReadingPreview'
import { t, uiDirection } from '@/lib/i18n'
import type { Meta, Translator } from '@/lib/quran'
import { AppearanceColors } from './Appearance'
import LanguageSettings from './LanguageSettings'
import CalendarSettings from './CalendarSettings'
import ReadingScreenSettings from './ReadingScreen'
import OfflineSettings from './OfflineSettings'
import DownloadsManager from './DownloadsManager'
import ReaderDisplayControls from './ReaderDisplayControls'
import type { ReadingMode } from '@/lib/reading-route'


type Tab = 'appearance' | 'language' | 'downloads'

interface Props {
  showTranslation: boolean
  onTranslation: (visible: boolean) => void
  meta: Meta
  /** The reader's current view. Owned by useReadingRoute, not by this screen. */
  mode: ReadingMode
  /**
   * The one reading-mode action. Switching view carries the surah across,
   * writes the URL and persists the choice; that all lives in the reader.
   * This screen only renders the choice and reports it.
   */
  onMode: (mode: ReadingMode) => void
  translator: Translator
  onTranslator: (translator: Translator) => void
  scale: number
  onScale: (scale: number) => void
  punctuation: boolean
  onPunctuation: (value:boolean) => void
  quickScope: 'surah' | 'quran'
  changeQuickScope: (value:'surah'|'quran') => void
  onPlayback: () => void
  onBack: () => void
  onClose: () => void
}

export default function SettingsScreen({ showTranslation, onTranslation, meta, mode, onMode, translator, onTranslator, scale, onScale, punctuation, onPunctuation, quickScope, changeQuickScope, onPlayback, onBack, onClose }: Props) {
  const Back = uiDirection() === "rtl" ? ArrowRight : ArrowLeft
  const [tab, setTab] = useState<Tab>('appearance')
  const screen = useRef<HTMLElement>(null)
  useEffect(() => {
    screen.current?.querySelector('button')?.focus()
  }, [])
  const tabs: { id: Tab; label: string }[] = [
    { id: 'appearance', label: t('settings.study') },
    { id: 'language', label: t('settings.language') },
    { id: 'downloads', label: t('settings.downloads') },
  ]
  return <section ref={screen} onKeyDown={event => {
    if (event.defaultPrevented) return
    if (event.key === 'Escape') { event.stopPropagation(); onClose() }
    if (event.key !== 'Tab') return
    const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button:enabled,input:enabled,select:enabled,summary,a[href],[tabindex="0"]')].filter(el => el.getClientRects().length)
    const first = controls[0], last = controls.at(-1)
    if (event.shiftKey && event.target === first) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && event.target === last) { event.preventDefault(); first?.focus() }
  }} className="settings-screen" role="dialog" aria-modal="true" aria-label={t('ui.6badcac8c1')} dir={uiDirection()}>
    <header className="settings-screen-header">
      <button type="button" className="icon-btn" onClick={onBack} aria-label={t('about.backToMenu')}><Back size={22} aria-hidden /></button>
      <h2>{t('ui.6badcac8c1')}</h2>
      <button type="button" className="icon-btn" onClick={onClose} aria-label={t('ui.313cbecb4d')}><X size={22} /></button>
    </header>
    <nav className="settings-screen-tabs" aria-label={t('ui.6badcac8c1')}>
      {tabs.map(item => <button key={item.id} type="button" aria-current={tab === item.id ? 'page' : undefined} className={tab === item.id ? 'active' : ''} onClick={() => setTab(item.id)}>{item.label}</button>)}
    </nav>
    <div key={tab} className="settings-screen-content nice-scroll">
      {tab === 'appearance' && <div className="settings-stack reading-settings">
        <ReadingPreview meta={meta} mode={mode} translator={translator} scale={scale} visible={showTranslation} />
        <ReaderDisplayControls mode={mode} onMode={onMode} scale={scale} onScale={onScale} showTranslation={showTranslation} onTranslation={onTranslation}>
          <ReaderPunctuationSetting punctuation={punctuation} onPunctuation={onPunctuation} label={studyT('punctuation')+' '+t('settings.study')} />
          <ReadingScreenSettings />
          <AppearanceColors />
          <StudyDisplaySection />
          <section className="reader-display-translation">
            <span>{t('quickSearch.tooltip')}</span>
            <select aria-label={t('quickSearch.tooltip')} className="min-h-11 rounded-lg border px-2" value={quickScope}
              onChange={e=>changeQuickScope(e.target.value==='quran'?'quran':'surah')}>
              <option value="surah">{t('occurrence.thisSurah')}</option>
              <option value="quran">{t('occurrence.wholeQuran')}</option>
            </select>
          </section>
          <section><button className="chip" type="button" aria-haspopup="dialog" onClick={onPlayback}>{t('auto.playbackSettings')}</button></section>
          <ShakeSetting />
        </ReaderDisplayControls>
      </div>}
      {tab === 'language' && <div className="settings-stack locale-settings"><LanguageSettings translator={translator} onTranslation={onTranslator} /><CalendarSettings /></div>}
      {tab === 'downloads' && <div className="settings-stack"><DownloadsManager meta={meta} /><OfflineSettings /></div>}
    </div>
  </section>
}
