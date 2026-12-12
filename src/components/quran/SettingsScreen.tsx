'use client'

import { useState } from 'react'
import { Settings, X, ChevronDown, MousePointer2 } from 'lucide-react'
import { t, uiDirection } from '@/lib/i18n'
import type { Meta, Translator } from '@/lib/quran'
import { AppearanceColors } from './Appearance'
import LanguageSettings from './LanguageSettings'
import CalendarSettings from './CalendarSettings'
import CopyFormatSettings from './CopyFormatSettings'
import ReadingScreenSettings from './ReadingScreen'
import OfflineSettings from './OfflineSettings'
import DownloadsManager from './DownloadsManager'
import { IconMoon, IconSun } from './Ornaments'
import ReaderDisplayControls from './ReaderDisplayControls'
import type { ReadingMode } from '@/lib/reading-route'

const navigationExamples = [
  ['ui.a37a87553b', 'سوره ۲۰', 'قارعه'],
  ['ui.b1b168c791', 'طه ۴۰', 'آیه ۱۰'],
  ['ui.0572e8936c', 'صفحه ۴۲'],
  ['ui.f74f9b04c7', 'جزء ۳۰'],
  ['ui.16836d5471', 'سیاق طه:۳'],
] as const

const advancedExamples = [
  ['searchP3.relation.all', 'صبر نصر'],
  ['searchP3.relation.phrase', 'لا تخف'],
  ['searchAndGo.guide.find', 'اسما الحسنی'],
] as const

const professionalExamples = [
  ['all', 'صبر نصر'], ['any', 'صبر | نصر'], ['not', 'صبر -نصر'],
  ['group', '(صبر | نصر) الله'], ['phrase', '"ذكر الله"'], ['oneLetter', 'مل?'],
  ['manyLetters', 'ملك*'], ['unlimitedGap', 'قال ... موسى'], ['oneWord', 'قال (*) موسى'],
  ['exactGap', 'قال ...{3} موسى'], ['maximumGap', 'قال ...{0,10} موسى'],
  ['rangeGap', 'قال ...{2,5} موسى'], ['marks', 'ذِكر'],
] as const

type Tab = 'guide' | 'appearance' | 'language' | 'downloads'

interface Props {
  meta: Meta
  theme: 'paper' | 'night'
  onTheme: (theme: 'paper' | 'night') => void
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
  onExample: (query: string) => void
  onClose: () => void
}

export default function SettingsScreen({ onExample, meta, theme, onTheme, mode, onMode, translator, onTranslator, scale, onScale, onClose }: Props) {
  const [tab, setTab] = useState<Tab>('appearance')
  const tabs: { id: Tab; label: string }[] = [
    { id: 'appearance', label: t('appearance.title') },
    { id: 'language', label: t('language.settings') },
    { id: 'guide', label: t('settings.training') },
    { id: 'downloads', label: t('downloads.manage') },
  ]
  return <section className="settings-screen" role="dialog" aria-modal="true" aria-label={t('ui.6badcac8c1')} dir="rtl">
    <header className="settings-screen-header">
      <h2><Settings size={22} aria-hidden="true" />{t('ui.6badcac8c1')}</h2>
      <button type="button" className="icon-btn" onClick={onClose} aria-label={t('ui.313cbecb4d')}><X size={22} /></button>
    </header>
    <nav className="settings-screen-tabs" aria-label={t('ui.6badcac8c1')}>
      {tabs.map(item => <button key={item.id} type="button" aria-current={tab === item.id ? 'page' : undefined} className={tab === item.id ? 'active' : ''} onClick={() => setTab(item.id)}>{item.label}</button>)}
    </nav>
    <div className="settings-screen-content nice-scroll">
      {tab === 'appearance' && <div className="settings-stack">
        <section><h3><>{theme === 'night' ? <IconMoon /> : <IconSun />}</>{t('ui.90ec529f45')}</h3><div className="settings-theme-choices">
          {(['paper', 'night'] as const).map(item => <button key={item} type="button" aria-pressed={theme === item} onClick={() => onTheme(item)}>{item === 'paper' ? t('ui.a97a005a42') : t('ui.95b1ddc4a1')}</button>)}
        </div></section>
        <AppearanceColors />
        <ReaderDisplayControls mode={mode} onMode={onMode} scale={scale} onScale={onScale} />
        <ReadingScreenSettings />
      </div>}
      {tab === 'language' && <div className="settings-stack"><LanguageSettings translator={translator} onTranslation={onTranslator} /><CalendarSettings /><CopyFormatSettings /></div>}
      {tab === 'guide' && <div className="search-and-go-help settings-guide">
        <h2>{t('searchAndGo.help')}</h2>
          <section aria-labelledby={'settings-guide' + '-navigation'}>
            <h2 id={'settings-guide' + '-navigation'}><MousePointer2 size={16} aria-hidden="true" />{t('searchAndGo.guide.navigation')}</h2>
            <dl className="search-guide-examples">
              {navigationExamples.map(([label, ...examples]) => <div key={label}>
                <dt>{t(label)}</dt>
                <dd>{examples.map(example => <span key={example} className="chip"><bdi dir="rtl">{example}</bdi></span>)}</dd>
              </div>)}
            </dl>
            <details className="search-guide-more">
              <summary>{t('ui.14fc761c35')}<ChevronDown size={15} aria-hidden="true" /></summary>
              <div className="search-guide-chips">{['۱۰', 'آ اول', 'ق آخر'].map(example =>
                <span key={example} className="chip"><bdi dir="rtl">{example}</bdi></span>)}</div>
            </details>
          </section>
          <details className="search-guide-section">
            <summary><h2>{t('searchAndGo.guide.search')}</h2><ChevronDown size={16} aria-hidden="true" /></summary>
            <dl className="search-guide-examples">
              {advancedExamples.map(([label, example]) => <div key={label}>
                <dt>{t(label)}</dt>
                <dd><button type="button" className="chip" onClick={() => onExample(example)}><bdi dir="rtl">{example}</bdi></button></dd>
              </div>)}
              {<>
                <div><dt>{t('searchP3.scope')}</dt><dd>{t('searchP3.scope.all')} {uiDirection() === 'rtl' ? '۔' : '·'} {t('searchP3.scopeTab.single')} {uiDirection() === 'rtl' ? '۔' : '·'} {t('searchP3.scopeTab.many')}</dd></div>
                <div><dt>{t('searchP3.sort')}</dt><dd>{t('searchP3.sort.mushaf')} {uiDirection() === 'rtl' ? '۔' : '·'} {t('searchP3.sort.relevance')}</dd></div>
                <div><dt>{t('searchAndGo.guide.features')}</dt><dd>{t('ui.eecfc08eb8')} {uiDirection() === 'rtl' ? '۔' : '·'} {t('ui.8d5e58ddd8')}</dd></div>
                <div><dt>{t('searchP3.settings')}</dt><dd>{t('searchP3.orderedWords')} {uiDirection() === 'rtl' ? '۔' : '·'} {t('ui.2d6258b160')}</dd></div>
              </>}
            </dl>
          </details>
          <details className="search-guide-section">
            <summary id={'settings-guide' + '-professional'}><h2>{t('searchProfessional.title')}</h2><ChevronDown size={16} aria-hidden="true" /></summary>
            <div role="region" aria-labelledby={'settings-guide' + '-professional'} className="search-professional-examples">
              {professionalExamples.map(([label, example]) => <div key={label}>
                <button type="button" className="chip" onClick={() => onExample(example)}><bdi dir="rtl">{example}</bdi></button>
                <span>{t(`searchProfessional.${label}`)}</span>
              </div>)}
            </div>
          </details>
      </div>}
      {tab === 'downloads' && <div className="settings-stack"><DownloadsManager meta={meta} /><OfflineSettings /></div>}
    </div>
  </section>
}
