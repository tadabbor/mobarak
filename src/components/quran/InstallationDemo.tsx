'use client'

import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { t } from '@/lib/i18n'
import { toFa } from '@/lib/quran'
import ChromeWindow from './ChromeWindow'
import SafariWindow from './SafariWindow'
import './installation-demo.css'

type Props = {
  guide: 'ios' | 'android' | 'desktop' | 'firefox'
  language: string | null
  names: Record<string,string> | null
}

export default function InstallationDemo({guide, language, names}:Props) {
  const ios = guide==='ios'
  const mobile = guide==='android'
  // Safari 26 may freeze the OS token at 18.6. Prefer the Safari version.
  const ua = navigator.userAgent
  const modern = ios && Number(ua.match(/Version\/(\d+)/)?.[1] ?? ua.match(/OS (\d+)/)?.[1]) >= 26
  const compact = modern && /iPhone/i.test(ua)
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [replay, setReplay] = useState(0)
  const labels = ios
    ? [...(compact ? ['install.menu'] : []), 'install.share','install.home','install.add']
    : mobile ? ['install.menu','install.home','install.app'] : ['install.menu','install.shareMenu','install.page']
  const last = labels.length-1
  const caption = (index:number) => {
    const action = t(labels[index])
    if (index===0) return t('install.first',{browser:t(ios ? 'install.safari' : 'install.chrome'),action})
    return modern && index===last ? t('install.webApp') + ' ۔ ' + action : action
  }
  useEffect(() => {
    if (!playing || step===last) return
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    if (media.matches) return
    const timer = setTimeout(() => setStep(step+1), step===0 ? 2100 : 2600)
    const stop = () => clearTimeout(timer)
    media.addEventListener('change', stop)
    return () => { stop(); media.removeEventListener('change', stop) }
  }, [step, playing, replay, last])

  return <>
    {ios
      ? <SafariWindow key={replay} {...{language,names,modern,compact}} step={step-(compact ? 1 : 0)}/>
      : <ChromeWindow key={replay} {...{language,names,mobile,step}}/>}
    <div className="demo-caption">{caption(step)}</div>
    <ol aria-label={t('install.guide')}>
      {labels.map((key,index) => {
        const name = names?.[key]
        return <li key={key}>
          <button type="button" aria-current={index===step ? 'step' : undefined}
              onClick={() => { setPlaying(false); setStep(index) }}>
            <span>{toFa(index+1)}</span>
            <span className="sr-only">
              {caption(index)}
              {(ios || index>0) && name && name!==t(key) && <small lang={language ?? undefined}><bdi>{name}</bdi></small>}
            </span>
          </button>
        </li>
      })}
    </ol>
    <button className="install-replay" type="button"
        onClick={() => { setStep(0); setPlaying(true); setReplay(n=>n+1) }}>
      <RotateCcw size={15}/><span>{t('install.replay')}</span>
    </button>
  </>
}
