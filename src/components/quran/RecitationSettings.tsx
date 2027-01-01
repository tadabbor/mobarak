'use client'

import { useState, type RefObject } from 'react'
import { Play } from 'lucide-react'
import { DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { t, uiDirection } from '@/lib/i18n'
import { toFa, type SurahMeta } from '@/lib/quran'
import { hasOpening, PLAYBACK_SPEEDS, RECITERS, type PracticeRange } from '@/lib/recitation'
import { nativeRecitationAvailable } from '@/lib/native-recitation'
import { AddressPicker, TranslationPicker } from './PlaybackPickers'
import { useAudioLibrary } from './AudioLibrary'
import CarStudyControls from './CarStudyControls'
import { PracticeControls, defaultRange } from './PracticeControls'
import ResourcePicker from './ResourcePicker'
import { Timeline, type VoiceControls } from './RecitationBar'

interface SettingsProps extends VoiceControls {
  preferences?:boolean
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

export default function RecitationSettings(props:SettingsProps) {
  const {reciter,translation,speed,onReciter,onTranslation,onSpeed,surah,ayah,practice,onPractice,onRepeat} = props
  const native=nativeRecitationAvailable()
  const [tab,setTab]=useState(0)
  const [range,setRange]=useState<PracticeRange|null|undefined>(props.preferences ? null : practice ?? undefined)
  const sections=[t('ui.2ea8f68e72'),t('auto.setting_range'),t('downloads.manage')]
  const downloads=useAudioLibrary(surah.n,reciter,translation,tab===2)
  return <DialogContent className="recitation-settings" dir={uiDirection()}>
    <DialogHeader>
      <DialogTitle>{t('auto.playbackSettings')}</DialogTitle>
      <DialogDescription>{surah.fa} {ayah===0 ? t('copy.token.basmala') : toFa(ayah)}</DialogDescription>
    </DialogHeader>
    <div className="recitation-tabs">
      {sections.map((title,i)=><button type="button" key={i} aria-pressed={tab===i}
        onClick={()=>{
          if(i===1 && !props.preferences && !native && range===undefined)setRange(defaultRange(surah.n,ayah,surah.vc))
          setTab(i)
        }}>{title}</button>)}
    </div>
    {tab===0 && <div className="recitation-group">
      {!props.preferences && <Timeline onSeek={props.onSeek} audio={props.audio} ready={props.ready}/>}
      <div className="voice-field">
        <span>{t('ui.48288575ed')}</span>
        <ResourcePicker showSelectedInfo={false} label={t('ui.48288575ed')} ids={RECITERS.map(item=>'reciter:'+item.id)}
          value={'reciter:'+reciter.id} onChange={id=>onReciter(id.slice('reciter:'.length))}/>
      </div>
      <div className="voice-field">
        <span>{t('auto.setting_translation')}</span>
        <TranslationPicker value={translation?.id ?? ''} onChange={onTranslation}/>
      </div>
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
        {!props.preferences && <div className="voice-address"><span>{t('ui.1dde68b6a8')}</span>
          <AddressPicker label={t('ui.1dde68b6a8')} s={surah.n} ayah={ayah || 1} opening={!native && hasOpening(surah.n,reciter) ? ayah===0 : undefined} onChange={props.onMove}/>
        </div>}
        <PlaybackSwitch label={t('ui.e3bdacb9c9')} checked={props.follow} onChange={props.onFollow}/>
        <PlaybackSwitch label={t('ui.f357dd405c')} checked={props.background} onChange={props.onBackground}/>
      </div>
      <CarStudyControls s={surah.n} a={ayah} onNormal={()=>{onSpeed(1);onRepeat('verseRepeats',1);onRepeat('surahRepeats',1)}}/>
    </div>}
    {tab===1 && <div className="recitation-group practice-controls">
      <PracticeControls reciter={reciter} surah={surah.n} native={native || !!props.preferences} total={surah.vc} ayah={ayah} range={range ?? null} onRange={setRange}
        verseRepeats={props.verseRepeats} surahRepeats={props.surahRepeats} onRepeat={onRepeat}/>
      {!props.preferences && (range||practice) && <button type="button" className="recitation-apply" onClick={()=>{onPractice(range ?? null);props.onDone()}}>
        {range && <Play size={16} fill="currentColor"/>}{t(range?'ui.1f7cc9473a':'auto.normalPlayback')}
      </button>}
    </div>}
    {tab===2 && downloads}
    {props.notice && <small role="status">{props.notice}</small>}
  </DialogContent>
}

function PlaybackSwitch({label,checked,onChange}:{label:string;checked:boolean;onChange:(value:boolean)=>void}) {
  return <button type="button" className="practice-range" role="switch" aria-checked={checked} onClick={()=>onChange(!checked)}>
    {label}<span className="reader-display-switch" aria-hidden="true"><span/></span>
  </button>
}
