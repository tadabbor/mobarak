'use client'

import { useEffect, useState } from 'react'
import {
  AppWindow, Cast, Check, ChevronDown, CircleHelp, Copy, Ellipsis, EllipsisVertical,
  File, Grid2X2, Minus, MonitorDown, Share, SlidersHorizontal, SquarePlus,
} from 'lucide-react'
import { currentLanguage, readUiCatalogue, resolveLanguage, t, uiDirection } from '@/lib/i18n'
import { toFa } from '@/lib/quran'
import { embeddedBrowser, type browserGuide } from '@/lib/native-updates'
import { copyText } from './VerseActions'

export function InstallTradeoffs({method}: {method: 'web' | 'file'}) {
  return <span className="install-tradeoffs">
    <span><Check size={15}/>{t('install.'+method+'Pro')}</span>
    <span><Minus size={15}/>{t('install.'+method+'Con')}</span>
  </span>
}

function BrowserLink({browser}: {browser: string}) {
  const [result, setResult] = useState<'copied' | 'failed'>()
  const url = window.location.origin + window.location.pathname
  return <div className="install-browser-link">
    <p>{t('install.external', {browser})}</p>
    <button type="button" onClick={async () => {
      try { await copyText(url); setResult('copied') }
      catch { setResult('failed') }
    }}>
      {result === 'copied' ? <Check size={15}/> : <Copy size={15}/>}
      <span aria-live="polite">{t(result === 'copied' ? 'ui.dc5c67b8a3' : 'ui.3b907474a3')}</span>
    </button>
    {result === 'failed' && <input readOnly dir="ltr" aria-label={t('search.linkShort')} value={url} onFocus={e=>e.currentTarget.select()}/>}
  </div>
}

export function BrowserSteps({guide}: {guide: ReturnType<typeof browserGuide>}) {
  const ios = guide === 'ios', mac = guide === 'safari', edge = guide === 'edge'
  const external = embeddedBrowser(navigator.userAgent) || guide === 'firefox'
  const browser = t(ios || mac ? 'install.safari' : edge ? 'install.edge' : 'install.chrome')
  const language = resolveLanguage([navigator.language])
  const [names, setNames] = useState<Record<string,string> | null>(null)
  useEffect(() => {
    if (!language || language === currentLanguage()) return
    let cancelled = false
    readUiCatalogue(language).then(result => { if (!cancelled) setNames(result) })
    return () => { cancelled = true }
  }, [language])

  const steps: [typeof Share, string][] = ios ? [
    [Share, 'install.share'], [SquarePlus, 'install.home'], [Check, 'install.add'],
  ] : mac ? [
    [File, 'install.file'], [AppWindow, 'install.dock'], [Check, 'install.add'],
  ] : guide === 'android' ? [
    [EllipsisVertical, 'install.menu'], [SquarePlus, 'install.home'], [MonitorDown, 'install.app'],
  ] : [
    [edge ? Ellipsis : EllipsisVertical, 'install.menu'],
    [edge ? Grid2X2 : Cast, edge ? 'install.apps' : 'install.shareMenu'],
    [MonitorDown, edge ? 'install.site' : 'install.page'],
  ]

  return <div className="browser-steps">
    {external && <BrowserLink browser={browser}/>}
    <ol aria-label={t('install.guide')}>
      {steps.map(([Icon, key], index) =>
        <li key={key}>
          <span className="step-number" aria-hidden="true">{toFa(index+1)}</span>
          <span>
            {index===0 ? t('install.first', {browser, action:t(key)}) : t(key)}
            {key !== 'install.menu' && language && names?.[key] && names[key] !== t(key) &&
              <small lang={language}><bdi>{names[key]}</bdi></small>}
          </span>
          <span className="step-picture" aria-hidden="true" dir={uiDirection(language ?? 'en')}>
            {index===0 && !mac && !ios && <span className="browser-address"><SlidersHorizontal size={12}/><bdi>{location.hostname}</bdi></span>}
            <span className="step-symbol"><Icon size={17}/></span>
          </span>
        </li>)}
    </ol>
    {!external && <details className="install-missing">
      <summary><CircleHelp size={15}/>{t('install.missing')}<ChevronDown size={15}/></summary>
      {(guide === 'desktop' || edge) && <div className="address-install-tip">
        <span className="browser-address" dir={uiDirection(language ?? 'en')}>
          <SlidersHorizontal size={12}/><bdi>{location.hostname}</bdi><MonitorDown size={17}/>
        </span>
        {t('install.app')}
      </div>}
      <BrowserLink browser={browser}/>
    </details>}
  </div>
}
