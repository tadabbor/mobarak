'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { Check, Download, Trash2 } from 'lucide-react'
import { DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { t, uiDirection } from '@/lib/i18n'
import { toFa, type SurahMeta } from '@/lib/quran'
import { hasOpening, AUDIO_TRANSLATIONS, PLAYBACK_SPEEDS, RECITERS, REPEAT_OPTIONS, type PracticeRange, type Reciter } from '@/lib/recitation'
import { cacheNativeVerse, nativeCommand, nativeRecitationAvailable } from '@/lib/native-recitation'
import { audioDownloadStatus, deleteRecitation, downloadRecitation, getVerseAudio } from '@/lib/recitation-storage'
import CarStudyControls from './CarStudyControls'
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
      if (!signal.aborted) setMessage(t(translation?'ui.026091c23f':'ui.f77fdf433a'))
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
  return <section className="recitation-download">
    <strong>{track.name}</strong>
    {saved.count>0 && <small>{toFa(saved.count)} {t('ui.e1448c3b31')} {toFa(Math.round(saved.bytes/1024/1024*10)/10)} {t('ui.9a29784b98')}</small>}
    {progress!==null ? <>
      <p role="status">{t('ui.0c77df7fdd')} {toFa(progress)} {t('ui.77e7a9224b')} {toFa(surah.vc)}</p>
      <progress value={progress} max={surah.vc}/>
      <button className="chip" onClick={()=>request.current?.abort()}>{t('ui.f8960d4ff6')}</button>
    </> : saved.complete ? <p><Check size={16}/>{t('ui.ac3db18411')}</p> :
      <button className="chip" onClick={download}><Download size={16}/>{t(translation?'auto.downloadTranslation':'ui.4078092b65')}</button>}
    {saved.count>0 && progress===null && <button className="chip" onClick={remove}><Trash2 size={16}/>{t('ui.e2188fd0aa')}</button>}
    {message && <small role="status">{message}</small>}
  </section>
}

export default function RecitationSettings(props:SettingsProps) {
  const {reciter,translation,speed,onReciter,onTranslation,onSpeed,surah,ayah,practice,onPractice,onRepeat} = props
  const native=nativeRecitationAvailable()
  const [tab,setTab]=useState(0)
  const [range,setRange]=useState<PracticeRange|null>(null)
  const verses=Array.from({length:surah.vc},(_,i)=><option key={i+1} value={i+1}>{toFa(i+1)}</option>)
  const repeats=REPEAT_OPTIONS.map(n=><option key={n} value={n}>{n===1?t('auto.noRepeat'):n===0?t('auto.forever'):t('ui.d303a8c08f',{p0:toFa(n)})}</option>)
  const sections=[t('ui.2ea8f68e72'),t('auto.setting_range'),t('downloads.manage')]
  // Keep the transfer components mounted while the settings dialog is closed.
  const arabicTrack = useOfflineTrack(surah,reciter)
  const spokenTrack = useOfflineTrack(surah,translation ?? reciter,!!translation && !native,true)
  const downloads = <div className="recitation-group" hidden={tab!==2}>
    {arabicTrack}
    {!native && translation && spokenTrack}
    <small>{t('ui.27e353abc8')}</small>
  </div>
  return <DialogContent className="recitation-settings" dir={uiDirection()}>
    <DialogHeader>
      <DialogTitle>{t('auto.playbackSettings')}</DialogTitle>
      <DialogDescription>{surah.fa} {toFa(ayah)}</DialogDescription>
    </DialogHeader>
    <div className="recitation-tabs">
      {sections.map((title,i)=><button type="button" key={i} aria-pressed={tab===i}
        onClick={()=>{setTab(i);if(i===1 && tab!==1)setRange(practice)}}>{title}</button>)}
    </div>
    {tab===0 && <div className="recitation-group">
      <Timeline onSeek={props.onSeek} audio={props.audio} ready={props.ready}/>
      <div><span className="text-xs">{t('ui.48288575ed')}</span>
        <ResourcePicker label={t('ui.48288575ed')} ids={RECITERS.map(item=>'reciter:'+item.id)}
          value={'reciter:'+reciter.id} onChange={id=>onReciter(id.slice('reciter:'.length))}/>
      </div>
      <label>{t('auto.setting_translation')}
        <select aria-label={t('auto.setting_translation')} value={translation?.id||''} onChange={e=>onTranslation(e.target.value)}>
          <option value="">{t('auto.off')}</option>
          {AUDIO_TRANSLATIONS.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      {translation && !native && <small>{t('auto.translationHint')}</small>}
      <div className="recitation-pair">
        <label>{t('ui.1dde68b6a8')}<select value={ayah} onChange={e=>props.onMove(Number(e.target.value))}>{verses}</select></label>
        <label>{t('ui.991d782fda')}<select value={speed} onChange={e=>onSpeed(Number(e.target.value))}>
          {PLAYBACK_SPEEDS.map(n=><option key={n} value={n}>{n===1?t('auto.normalSpeed'):toFa(n)+'×'}</option>)}
        </select></label>
      </div>
      <label className="choice-row"><input type="checkbox" checked={props.follow} onChange={e=>props.onFollow(e.target.checked)}/>{t('ui.e3bdacb9c9')}</label>
      <label className="choice-row"><input type="checkbox" checked={props.background} onChange={e=>props.onBackground(e.target.checked)}/>{t('ui.f357dd405c')}</label>
      <CarStudyControls s={surah.n} a={ayah} onNormal={()=>{onSpeed(1);onRepeat('verseRepeats',1);onRepeat('surahRepeats',1)}}/>
      <a href={reciter.sourcePage} target="_blank" rel="noreferrer" className="recitation-source">{t('ui.bb4cb4db3d')} {reciter.source}</a>
    </div>}
    {tab===1 && <div className="recitation-group">
      {!native && <label className="choice-row"><input type="checkbox" checked={!!range} onChange={e=>setRange(e.target.checked?
        {from:ayah,to:Math.min(ayah+2,surah.vc),verse:3,rounds:1,pause:2}:null)}/>{t('auto.setting_range')}</label>}
      {range && <div className="recitation-pair">
        <label>{t('ui.b8efcc0229')}<select value={range.from} onChange={e=>setRange({...range,from:+e.target.value,to:Math.max(range.to,+e.target.value)})}>{verses}</select></label>
        <label>{t('ui.d754a5658e')}<select value={range.to} onChange={e=>setRange({...range,to:+e.target.value,from:Math.min(range.from,+e.target.value)})}>{verses}</select></label>
      </div>}
      <label>{t('ui.9645b5c54f')}<select value={range?.verse??props.verseRepeats} onChange={e=>range?setRange({...range,verse:+e.target.value}):onRepeat('verseRepeats',+e.target.value)}>{repeats}</select></label>
      <label>{t(range?'auto.setting_surah':'ui.2cfa25518d')}<select value={range?.rounds??props.surahRepeats} onChange={e=>range?setRange({...range,rounds:+e.target.value}):onRepeat('surahRepeats',+e.target.value)}>{repeats}</select></label>
      {range && <label>{t('auto.setting_pause')}<select value={range.pause} onChange={e=>setRange({...range,pause:+e.target.value})}>
        {[0,2,3,5,10].map(n=><option key={n} value={n}>{n?t('auto.secondsCount',{count:toFa(n)}):t('auto.off')}</option>)}
      </select></label>}
      {(range||practice) && <button type="button" className="recitation-apply" onClick={()=>{onPractice(range);props.onDone()}}>{t(range?'ui.1f7cc9473a':'auto.normalPlayback')}</button>}
    </div>}
    {downloads}
    {props.notice && <small role="status">{props.notice}</small>}
  </DialogContent>
}
