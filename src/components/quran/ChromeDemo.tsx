'use client'

import { useEffect, useState } from 'react'
import {
  ArrowLeft, ArrowRight, Cast, ChevronRight, CircleUserRound, Download, EllipsisVertical,
  Home, Languages, Link, Minus, MonitorDown, MousePointer2, Plus, Printer, Puzzle,
  RotateCcw, RotateCw, Save, Search, Settings, Share2, SlidersHorizontal, Square,
  SquarePlus, SquareStack, Star, Wrench, X, type LucideIcon,
} from 'lucide-react'
import { currentLanguage, t, uiDirection } from '@/lib/i18n'
import { toFa } from '@/lib/quran'
import { WEB_APP_NAME } from '@/lib/web-branding'
import './chrome-demo.css'

type Props = { mobile: boolean; language: string | null; names: Record<string,string> | null }

// A cropped browser window. Its menus follow the browser locale, independently
// of the reader language used in the captions. Only the controls are interactive.
function ChromeWindow({mobile, language, names, step}: Props & {step:number}) {
  const locale = names && language ? language : currentLanguage()
  const label = (key:string) => names?.[key] ?? t(key)
  const pointer = <span className="chrome-pointer">{!mobile && <MousePointer2/>}</span>
  function row(Icon:LucideIcon, key:string, submenu=false, target=false) {
    return <div className="chrome-item" data-target={target || undefined}>
      <Icon/><span>{label(key)}</span>
      {submenu && <ChevronRight className="chrome-chevron"/>}
      {target && step === 1 && pointer}
    </div>
  }
  return <div className={mobile ? 'chrome-window chrome-mobile' : 'chrome-window'}
      dir={uiDirection(locale)} lang={locale} aria-hidden="true" data-step={step}>
    {!mobile && <div className="chrome-tabs">
      <span><i className="chrome-logo"/><bdi>{WEB_APP_NAME}</bdi><X/></span>
      <Plus/><Minus/><Square/><X/>
    </div>}
    <div className="chrome-toolbar">
      {mobile ? <Home/> : <><ArrowLeft/><ArrowRight/><RotateCw/></>}
      <span className="chrome-url">
        <SlidersHorizontal/><bdi dir="ltr">{location.hostname}</bdi>{!mobile && <Star/>}
      </span>
      {mobile ? <SquareStack/> : <><Puzzle/><CircleUserRound/></>}
      <span className="chrome-dots"><EllipsisVertical/>{step===0 && pointer}</span>
    </div>
    <div className="chrome-reader"/>
    {(step===1 || (!mobile && step===2)) && <div className="chrome-menu">
      {mobile ? <>
        <div className="chrome-tools"><ArrowRight/><Star/><Download/><RotateCw/></div>
        {row(Download,'settings.downloads')}
        {row(Share2,'install.share')}
        {row(Languages,'install.translate')}
        {row(SquarePlus,'install.home',false,true)}
      </> : <>
        {row(Printer,'install.print')}
        {row(Languages,'install.translate')}
        {row(Search,'install.find',true)}
        {row(Cast,'install.shareMenu',true,true)}
        {row(Wrench,'install.tools',true)}
      </>}
      {row(Settings,'ui.6badcac8c1')}
    </div>}
    {step===2 && (mobile ?
      <div className="chrome-sheet">
        <div>
          <strong>{label('install.app')}</strong>
          <span><i className="chrome-logo"/><bdi>{WEB_APP_NAME}</bdi></span>
          <footer>{label('install.cancel')}<b>{label('install.confirm')}{pointer}</b></footer>
        </div>
      </div> :
      <div className="chrome-menu chrome-submenu">
        {row(Save,'install.saveAs')}
        {row(SquarePlus,'install.shortcut')}
        <div className="chrome-item" data-target><MonitorDown/><span>{label('install.page')}…</span>{pointer}</div>
        {row(Link,'ui.3b907474a3')}
      </div>)}
  </div>
}

export default function ChromeDemo(props:Props) {
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [replay, setReplay] = useState(0)
  const labels = props.mobile ? ['install.menu','install.home','install.app'] : ['install.menu','install.shareMenu','install.page']
  const caption = (index:number) => index===0
    ? t('install.first',{browser:t('install.chrome'),action:t('install.menu')})
    : t(labels[index])
  useEffect(() => {
    if (!playing || step===2) return
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    if (media.matches) return
    const timer = setTimeout(() => setStep(step+1), step===0 ? 2100 : 2600)
    const stop = () => clearTimeout(timer)
    media.addEventListener('change', stop)
    return () => { stop(); media.removeEventListener('change', stop) }
  }, [step, playing, replay])

  return <>
    <ChromeWindow key={replay} {...props} step={step}/>
    <div className="chrome-caption">{caption(step)}</div>
    <ol aria-label={t('install.guide')}>
      {labels.map((key,index) => {
        const name = props.names?.[key]
        return <li key={key}>
          <button type="button" aria-current={index===step ? 'step' : undefined}
              onClick={() => { setPlaying(false); setStep(index) }}>
            <span>{toFa(index+1)}</span>
            <span className="sr-only">
              {caption(index)}
              {index>0 && name && name!==t(key) && <small lang={props.language ?? undefined}><bdi>{name}</bdi></small>}
            </span>
          </button>
        </li>
      })}
    </ol>
    <button className="install-replay" type="button"
        onClick={() => { setStep(0); setPlaying(true); setReplay(n=>n+1) }}>
      <RotateCcw size={15}/>{t('install.replay')}
    </button>
  </>
}
