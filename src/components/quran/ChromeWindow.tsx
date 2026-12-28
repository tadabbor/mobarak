'use client'

import {
  ArrowLeft, ArrowRight, Cast, ChevronRight, CircleUserRound, Download, EllipsisVertical,
  Home, Languages, Link, Minus, MonitorDown, MousePointer2, Plus, Printer, Puzzle,
  RotateCw, Save, Search, Settings, Share2, SlidersHorizontal, Square,
  SquarePlus, SquareStack, Star, Wrench, X, type LucideIcon,
} from 'lucide-react'
import { currentLanguage, t, uiDirection } from '@/lib/i18n'
import { WEB_APP_NAME } from '@/lib/web-branding'
import './chrome-demo.css'

type Props = { mobile: boolean; language: string | null; names: Record<string,string> | null }

// A cropped browser window. Its menus follow the browser locale, independently
// of the reader language used in the captions. Only the controls are interactive.
export default function ChromeWindow({mobile, language, names, step}: Props & {step:number}) {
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
