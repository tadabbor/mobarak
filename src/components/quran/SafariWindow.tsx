'use client'

import {
  BookOpen, Bookmark, ChevronLeft, ChevronRight, Copy, Ellipsis, Mail, MessageCircle,
  PanelsTopLeft, RotateCw, Share, SquarePlus, X,
} from 'lucide-react'
import { currentLanguage, t, uiDirection } from '@/lib/i18n'
import { WEB_APP_NAME } from '@/lib/web-branding'
import './safari-window.css'

type Props = {
  language: string | null
  names: Record<string,string> | null
  modern: boolean
  compact: boolean
  step: number
}

// The compact iPhone toolbar has an extra More step before Share.
export default function SafariWindow({language, names, modern, compact, step}:Props) {
  const locale = names && language ? language : currentLanguage()
  const label = (key:string) => names?.[key] ?? t(key)
  const address = <span className="safari-address">
    <PanelsTopLeft/><bdi dir="ltr">{location.hostname}</bdi><RotateCw/>
  </span>
  return <div className="safari-window" lang={locale} dir={uiDirection(locale)}
      aria-hidden="true" data-step={step} data-compact={compact || undefined}>
    <div className="safari-reader"/>
    {compact ? <div className="safari-compact">
      <ChevronLeft/>{address}<span data-tap={step===-1 || undefined}><Ellipsis/></span>
    </div> : <div className="safari-classic">
      {address}
      <div><ChevronLeft/><ChevronRight/><span data-tap={step===0 || undefined}><Share/></span><BookOpen/><Copy/></div>
    </div>}
    {compact && step===0 && <div className="safari-actions">
      <span data-tap><Share/>{label('install.share')}</span>
      <span><Bookmark/>{label('auto.favoriteAction')}</span>
      <span><Copy/>{label('ui.5573893bf6')}</span>
    </div>}
    {step>0 && <div className="safari-shade"/>}
    {step===1 && <div className="safari-share">
      <header><i/><span><bdi>{WEB_APP_NAME}</bdi><small dir="ltr">{location.hostname}</small></span><X/></header>
      <div className="safari-apps"><MessageCircle/><Mail/><Ellipsis/></div>
      <div className="safari-options">
        <span>{label('ui.5573893bf6')}<Copy/></span>
        <span>{label('auto.favoriteAction')}<Bookmark/></span>
        <span data-tap>{label('install.home')}<SquarePlus/></span>
      </div>
    </div>}
    {step===2 && <div className="safari-confirm">
      <header><span>{label('install.cancel')}</span><strong>{label('install.home')}</strong><span data-tap>{label('install.add')}</span></header>
      <div className="safari-name">
        <i/><span><bdi>{WEB_APP_NAME}</bdi><small dir="ltr">{location.origin}/</small></span>
      </div>
      {modern && <div className="safari-toggle">{label('install.webApp')}<span/></div>}
    </div>}
  </div>
}
