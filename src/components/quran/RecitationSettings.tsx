'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { Check, Download, Languages, Play, Square, Trash2 } from 'lucide-react'
import { DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { t, uiDirection } from '@/lib/i18n'
import { toFa, type SurahMeta } from '@/lib/quran'
import { hasOpening, AUDIO_TRANSLATIONS, PLAYBACK_SPEEDS, RECITERS, type PracticeRange, type Reciter } from '@/lib/recitation'
import { cacheNativeVerse, nativeCommand, nativeRecitationAvailable } from '@/lib/native-recitation'
import { audioDownloadStatus, deleteRecitation, downloadRecitation, getVerseAudio } from '@/lib/recitation-storage'
import CarStudyControls from './CarStudyControls'
import { getResource } from '@/lib/resources'
import ResourcePortrait from './ResourcePortrait'
import { PracticeControls, VerseNumber } from './PracticeControls'
import ResourcePicker from './ResourcePicker'
import { Timeline, type VoiceControls } from './RecitationBar'

interface SettingsProps extends VoiceControls {
  audio: RefObject<HTMLAudioElement | null>
  ready: boolean
  onSeek: (time:number) => void
  surah: SurahMeta
  ayah: number
  verseRepeats: number
  surahRepeats: number
  practice: PracticeRange | null
  follow: boolean
  background: boolean
  notice: string
  onMove: (a:number) => void
  onRepeat: (kind:'verseRepeats'|'surahRepeats', n:number) => void
  onPractice: (range:PracticeRange|null) => void
  onFollow: (follow:boolean) => void
  onBackground: (background:boolean) => void
  onDone: () => void
}

function useOfflineTrack(surah:SurahMeta, track:Reciter, enabled=true, translation=false) {
  const request = useRef<AbortController|null>(null)
  const [progress,setProgress] = useState<number|null>(null)
  const [saved,setSaved] = useState({count:0,bytes:0,complete:false})
  const [message,setMessage] = useState('')
  useEffect(() => {
    let active = true
    if (enabled && progress === null) void audioDownloadStatus(surah.n,surah.vc,track)
      .then(result => {if (active) setSaved(result)}).catch(()=>{})
    return () => {active=false}
  },[surah,track,progress,enabled])
  useEffect(()=>{
    setMessage('')
    setSaved({count:0,bytes:0,complete:false})
    return () => request.current?.abort()
  },[track,surah.n])
  const download = async () => {
    const controller = new AbortController()
    request.current = controller
    const {signal} = controller
    setProgress(0)
    setMessage('')
    try {
      await downloadRecitation(surah.n,surah.vc,signal,setProgress,track)
      if (nativeRecitationAvailable()) {
        for (let a=hasOpening(surah.n,track)?0:1; a<=surah.vc && !signal.aborted; a++) {
          const result = await getVerseAudio(surah.n,a,signal,false,track)
          if (!signal.aborted) await cacheNativeVerse(result.blob,{r:track.id,s:surah.n,a},true)
        }
      }
    } catch {
      if (!signal.aborted) setMessage(t('ui.3d82b884ee'))
    } finally {
      request.current=null
      setProgress(null)
    }
  }
  async function remove() {
    try {
      await deleteRecitation(surah.n,track)
      if (nativeRecitationAvailable()) await nativeCommand({op:'deleteCache',r:track.id,s:surah.n})
      setSaved({count:0,bytes:0,complete:false})
      setMessage('')
    } catch {setMessage(t('ui.398f681786'))}
  }
  const action = t(translation?'auto.downloadTranslation':'ui.4078092b65')
  const count = Math.max(progress ?? 0,saved.count)
  const downloading = progress !== null
  return <section className="recitation-download" aria-label={track.name}>
    <div className="download-heading">
      {translation ? <span className="resource-portrait"><Languages size={18}/></span> :
        <ResourcePortrait image={getResource('reciter:'+track.id)?.image}/>}
      <div>
        <strong>{track.name}</strong>
        <small>{surah.fa} · {toFa(surah.vc)} {t('auto.verses')}
          {saved.bytes>0 && !downloading && <> · {toFa(Math.round(saved.bytes/1024/1024*10)/10)} {t('ui.9a29784b98')}</>}
        </small>
      </div>
    </div>
    {(!saved.complete && (downloading || count>0)) && <div className="download-progress">
      <small>{toFa(count)} {t('ui.77e7a9224b')} {toFa(surah.vc)} {t('auto.verses')}</small>
      <progress aria-label={action} value={count} max={surah.vc}/>
    </div>}
    <div className="download-actions">
      {downloading ? <button type="button" onClick={()=>request.current?.abort()}><Square size={14} fill="currentColor"/>{t('ui.f8960d4ff6')}</button>
        : saved.complete ? <p role="status"><Check size={18}/>{t('ui.ac3db18411')}</p>
        : <button type="button" onClick={download}><Download size={17}/>{action}</button>}
      {saved.count>0 && !downloading && <button type="button" className="remove-track" onClick={remove} aria-label={t(translation?'auto.deleteTranslation':'ui.e2188fd0aa')}><Trash2 size={17}/>{t('auto.remove')}</button>}
    </div>
    {message && <small role="status">{message}</small>}
  </section>
}

export default function RecitationSettings(props:SettingsProps) {
  const {reciter,translation,speed,onReciter,onTranslation,onSpeed,surah,ayah,practice,onPractice,onRepeat} = props
  const native=nativeRecitationAvailable()
  const [tab,setTab]=useState(0)
  const [range,setRange]=useState<PracticeRange|null>(practice)
  const sections=[t('ui.2ea8f68e72'),t('auto.setting_range'),t('downloads.manage')]
  // Keep the transfer components mounted while the settings dialog is closed.
  const arabicTrack = useOfflineTrack(surah,reciter)
  const spokenTrack = useOfflineTrack(surah,translation ?? reciter,!!translation && !native,true)
  const downloads = <div className="recitation-group" hidden={tab!==2}>
    {arabicTrack}
    {!native && translation && spokenTrack}
    <details className="download-info">
      <summary>{t('ui.995bf8fa6b')}</summary>
      <small>{t('ui.27e353abc8')}</small>
    </details>
  </div>
  return <DialogContent className="recitation-settings" dir={uiDirection()}>
    <DialogHeader>
      <DialogTitle>{t('auto.playbackSettings')}</DialogTitle>
      <DialogDescription>{surah.fa} {toFa(ayah)}</DialogDescription>
    </DialogHeader>
    <div className="recitation-tabs">
      {sections.map((title,i)=><button type="button" key={i} aria-pressed={tab===i}
        onClick={()=>setTab(i)}>{title}</button>)}
    </div>
    {tab===0 && <div className="recitation-group">
      <Timeline onSeek={props.onSeek} audio={props.audio} ready={props.ready}/>
      <ResourcePicker label={t('ui.48288575ed')} ids={RECITERS.map(item=>'reciter:'+item.id)}
        value={'reciter:'+reciter.id} onChange={id=>onReciter(id.slice('reciter:'.length))}/>
      <fieldset className="voice-choices">
        <legend>{t('auto.setting_translation')}</legend>
        <div className="phase3-relation-options">
          {[{id:'',name:t('auto.off')},...AUDIO_TRANSLATIONS].map(item=>{
            const checked=(translation?.id ?? '')===item.id
            return <label key={item.id} className="phase3-relation-option">
              <input type="radio" name="spoken-translation" className="sr-only" value={item.id}
                checked={checked} onChange={()=>onTranslation(item.id)}/>
              {item.name}
              <span className="phase3-radio-indicator" aria-hidden="true">{checked && <Check size={17}/>}</span>
            </label>
          })}
        </div>
      </fieldset>
      {translation && !native && <small>{t('auto.translationHint')}</small>}
      <fieldset className="voice-choices">
        <legend>{t('ui.991d782fda')}</legend>
        <div className="voice-speeds" dir="ltr">
          {PLAYBACK_SPEEDS.map(n=><label key={n}>
            <input type="radio" name="playback-speed" value={n} className="sr-only" checked={speed===n}
              aria-label={n===1?t('auto.normalSpeed'):toFa(n)+'×'} onChange={()=>onSpeed(n)}/>
            {toFa(n)}×
          </label>)}
        </div>
      </fieldset>
      <div className="voice-options">
        <VerseNumber label={t('ui.1dde68b6a8')} value={ayah} max={surah.vc} onChange={props.onMove}/>
        <PlaybackSwitch label={t('ui.e3bdacb9c9')} checked={props.follow} onChange={props.onFollow}/>
        <PlaybackSwitch label={t('ui.f357dd405c')} checked={props.background} onChange={props.onBackground}/>
      </div>
      <CarStudyControls s={surah.n} a={ayah} onNormal={()=>{onSpeed(1);onRepeat('verseRepeats',1);onRepeat('surahRepeats',1)}}/>
    </div>}
    {tab===1 && <div className="recitation-group practice-controls">
      <PracticeControls native={native} total={surah.vc} ayah={ayah} range={range} onRange={setRange}
        verseRepeats={props.verseRepeats} surahRepeats={props.surahRepeats} onRepeat={onRepeat}/>
      {(range||practice) && <button type="button" className="recitation-apply" onClick={()=>{onPractice(range);props.onDone()}}>
        {range && <Play size={16} fill="currentColor"/>}{t(range?'ui.1f7cc9473a':'auto.normalPlayback')}
      </button>}
    </div>}
    {downloads}
    {props.notice && <small role="status">{props.notice}</small>}
  </DialogContent>
}

function PlaybackSwitch({label,checked,onChange}:{label:string;checked:boolean;onChange:(value:boolean)=>void}) {
  return <button type="button" className="practice-range" role="switch" aria-checked={checked} onClick={()=>onChange(!checked)}>
    {label}<span className="reader-display-switch" aria-hidden="true"><span/></span>
  </button>
}
