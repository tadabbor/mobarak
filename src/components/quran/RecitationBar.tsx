'use client'

import { IconTranslate } from './Ornaments'

import { useEffect, useState, type CSSProperties, type RefObject } from 'react'
import { LoaderCircle, Pause, Play, Repeat, RotateCw, SkipBack, SkipForward, SlidersHorizontal, X } from 'lucide-react'
import { DialogTrigger } from '@/components/ui/dialog'
import { t, uiDirection } from '@/lib/i18n'
import { toFa, type SurahMeta } from '@/lib/quran'
import { playbackClock, type Reciter } from '@/lib/recitation'
import { useRecitationMotion } from './useRecitationMotion'
import AudioToolbarButton from './AudioToolbarButton'
import type { RecitationTransportStatus } from './RecitationPlayer'

export interface VoiceControls {
  reciter: Reciter
  translation?: Reciter
  speed: number
  onReciter: (value: string) => void
  onTranslation: (value: string) => void
  onSpeed: (value: number) => void
}

type AudioRef = RefObject<HTMLAudioElement | null>

// Keep timeupdate renders local to the slider. Both the web player and the
// native audio adapter report time in seconds and emit the same events.
export function Timeline({audio, ready, onSeek}: {audio: AudioRef; ready: boolean; onSeek: (time:number)=>void}) {
  const [time, setTime] = useState({elapsed:0, duration:0})
  useEffect(() => {
    const element = audio.current
    if (!element) return
    const update = () => {
      const duration = Number.isFinite(element.duration) ? Math.max(0, element.duration) : 0
      setTime({ duration, elapsed:Math.min(duration, Math.max(0, element.currentTime || 0)) })
    }
    const events = ['loadedmetadata', 'durationchange', 'timeupdate', 'seeked', 'emptied']
    events.forEach(event => element.addEventListener(event, update))
    update()
    return () => events.forEach(event => element.removeEventListener(event, update))
  }, [audio])
  const duration = ready ? time.duration : 0
  const elapsed = duration ? time.elapsed : 0
  const at = toFa(playbackClock(elapsed))
  const end = toFa(playbackClock(duration))
  return <div dir="ltr" className="recitation-time">
    <span>{at}</span>
    <input className="page-slider" style={{'--fill':(duration ? elapsed/duration*100 : 0)+'%'} as CSSProperties}
      type="range" min={0} max={duration || 1} step="any" value={elapsed} disabled={!duration}
      aria-label={t('ui.9699c34220')} aria-valuetext={`${at} / ${end}`}
      onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        onSeek(Math.max(0, Math.min(duration, elapsed + (event.key === 'ArrowLeft' ? -1 : 1))))
      }}
      onChange={event => {
        const value = event.currentTarget.valueAsNumber
        onSeek(value)
        setTime({elapsed:value, duration})
      }} />
    <span>{end}</span>
  </div>
}

interface BarProps extends Pick<VoiceControls, 'reciter' | 'translation'> {
  expanded: boolean
  status: RecitationTransportStatus
  surah: SurahMeta
  ayah: number
  translated: boolean
  canSkipBack: boolean
  canSkipForward: boolean
  repeat: string
  countdown: number
  error: string
  onFollow: () => void
  onPrevious: () => void
  onNext: () => void
  onToggle: () => void
  onOpen: () => void
  onCollapse: () => void
  onClose: () => void
}

export default function RecitationBar({
  expanded, status, surah, ayah, translated, repeat, countdown, error,
  canSkipBack, canSkipForward, onFollow, onPrevious, onNext, onToggle, onOpen, onCollapse, onClose,
  reciter, translation,
}: BarProps) {
  const mode = status === 'idle' ? 'idle' : !expanded && !error ? 'folded' : 'bar'
  const {panel, transition, handles, edge} = useRecitationMotion(mode)
  const entry = <AudioToolbarButton edge={edge} status={status} expanded={expanded}
    onOpen={transition(onOpen)} onFold={transition(onCollapse)} />
  if (mode === 'idle') return <div ref={panel} className="recitation-launch" data-edge={edge} {...handles}>{entry}</div>
  const voice = translated && translation ? translation.name : reciter.name
  const pause = status === 'playing' || status === 'loading'
  const play = <button type="button" className="recitation-play" onClick={onToggle}
    aria-busy={status === 'loading'} aria-label={t(error ? 'ui.be9b8b4f2b' : pause ? 'ui.fe2e1906b8' : 'ui.1f7cc9473a')}>
    {status === 'loading' ? <span className="relative inline-flex items-center justify-center" aria-hidden="true">
        <LoaderCircle size={26} className="recitation-start-spinner animate-spin" />
        <Pause size={10} className="absolute" fill="currentColor" />
      </span> : error ? <RotateCw size={21} /> : pause ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
  </button>
  if (mode === 'folded') return <div ref={panel} className="recitation-launch is-folded" dir="ltr" data-edge={edge}>{play}{entry}</div>
  return <div ref={panel} className="recitation-bar" role="region" aria-label={t('ui.1f7cc9473a')} dir={uiDirection()}>
    <button type="button" className="recitation-location" onClick={onFollow} title={t('ui.edcffc5849')}>
      <b dir="rtl">{status === 'playing' && !countdown && <span className="recitation-activity" aria-hidden="true">
          {[0,1,2,3].map(i => <i key={i} style={{animationDelay:i * -.15 + 's'}} />)}
        </span>}{surah.fa} {ayah===0 ? t('copy.token.basmala') : toFa(ayah)}</b>
      <small>
        {translated && <IconTranslate size={13} />}
        {countdown ? t('auto.secondsCount',{count:countdown}) : voice}
      </small>
    </button>
    <div className="recitation-controls" dir="ltr">
      <button type="button" aria-label={t('ui.a8ca409b79')} disabled={!canSkipBack} onClick={onPrevious}><SkipBack size={18} fill="currentColor"/></button>
      {play}
      <button type="button" aria-label={t('ui.add1e314a2')} disabled={!canSkipForward} onClick={onNext}><SkipForward size={18} fill="currentColor"/></button>
    </div>
    <div className="recitation-actions">
      <DialogTrigger asChild>
        <button type="button" aria-label={t('ui.d2ac810b00')} title={repeat || t('ui.d2ac810b00')}>
          {repeat ? <Repeat size={19} color="var(--sage)" /> : <SlidersHorizontal size={19} />}
        </button>
      </DialogTrigger>
      {entry}
      <button type="button" aria-label={t('ui.2c65036980')} onClick={transition(onClose)}><X size={19}/></button>
    </div>
    {error && <div className="recitation-error" role="status">{error}</div>}
  </div>
}
