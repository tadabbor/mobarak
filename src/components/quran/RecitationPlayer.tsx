'use client'
import { t } from '@/lib/i18n'
import { useCallback, useEffect, useLayoutEffect, useEffectEvent, useRef, useState } from 'react'
import RecitationBar, { type VoiceControls } from './RecitationBar'
import RecitationSettings from './RecitationSettings'
import { NativeRecitationAudio, nativeRecitationAvailable, nativeCommand, subscribeNativePlaybackState, type CarOptions } from '@/lib/native-recitation'
import { useRecitationMediaSession } from './useRecitationMediaSession'
import { Dialog } from '@/components/ui/dialog'
import { toFa, type SurahMeta } from '@/lib/quran'
import {
  RECITER, RECITERS, AUDIO_TRANSLATIONS, PLAYBACK_SPEEDS, REPEAT_OPTIONS,
  nextRecitation, hasOpening, type PlaybackPosition, type PracticeRange,
} from '@/lib/recitation'
import { nextPractice } from '@/lib/practice-range'
import { cleanAudioCache, getVerseAudio } from '@/lib/recitation-storage'

export type RecitationTransportStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error'
interface Props {
  preferences?: boolean
  onPreferences?: (open:boolean)=>void
  open: boolean
  controlsVisible: boolean
  surah: SurahMeta
  openingRequest?: {s:number;a:number} | null
  startAyah: number
  selectedAyah?: number | null
  previousSurahVerses?: number
  onOpen: () => void
  onCollapse: () => void
  onClose: () => void
  onNativeActive?: (s: number, a: number) => void
  onFollow: (s: number, a: number) => void
  onPlaying: (s: number, a: number) => void
  onNextSurah: (s: number, a?: number) => void
}
const initial = (ayah: number): PlaybackPosition => ({ ayah, verseRound: 1, surahRound: 1 })

export default function RecitationPlayer({
  preferences, onPreferences, onNativeActive, controlsVisible, open, surah, startAyah, openingRequest, onOpen, onCollapse, onClose, onFollow,
  selectedAyah, onPlaying, onNextSurah, previousSurahVerses,
}: Props) {
  const audio = useRef<HTMLAudioElement|null>(null)
  const nativeAudio=useRef<NativeRecitationAudio|null>(null)
  const nativeOptions=useRef<CarOptions|null>(null)
  const nativeAdopting=useRef<{r:string;s:number;a:number}|null>(null)
  const nativePositionCallback=useRef<(p:{r:string;s:number;a:number},state:{playing:boolean;speed:number})=>void>(()=>{})
  const attachAudio=useCallback((element:HTMLAudioElement|null)=>{
    nativeAudio.current?.dispose();nativeAudio.current=null
    if(element&&nativeRecitationAvailable())nativeAudio.current=new NativeRecitationAudio(element,(p,state)=>nativePositionCallback.current(p,state))
    audio.current=nativeAudio.current?(nativeAudio.current as unknown as HTMLAudioElement):element
  },[])
  const [saved] = useState(() => {
    try {
      const value = JSON.parse(localStorage.getItem('quran-recitation-settings') || '{}')
      return {
        reciter: RECITERS.find(item=>item.id===value.reciter)?.id,
        translation: nativeRecitationAvailable() ? '' : AUDIO_TRANSLATIONS.find(item=>item.id===value.translationAudio)?.id,
        verse: REPEAT_OPTIONS.find(n=>n===value.verseRepeats),
        surah: REPEAT_OPTIONS.find(n=>n===value.surahRepeats),
        speed: PLAYBACK_SPEEDS.find(n=>n===value.speed),
        follow: value.follow !== false,
        background: value.background !== false,
      }
    } catch { return null }
  })
  const [reciterId,setReciterId]=useState(saved?.reciter ?? RECITER.id)
  const [translationId,setTranslationId]=useState(saved?.translation ?? '')
  const [translationPhase,setTranslationPhase]=useState(false)
  const translation=AUDIO_TRANSLATIONS.find(item=>item.id===translationId)
  const reciter=RECITERS.find(item=>item.id===reciterId)??RECITER
  // Queuing a translation during Arabic must not replace the current media.
  const recording = translationPhase && translation ? translation : reciter
  const [practice, setPractice] = useState<PracticeRange | null>(null)
  const [countdown, setCountdown] = useState(0)
  const [gapPaused, setGapPaused] = useState(false)
  const [position, setPosition] = useState(() => initial(startAyah))
  const [positionSurah, setPositionSurah] = useState(0)
  const pendingSurah = useRef<number | null>(null)
  const pendingAutoplay = useRef(true)
  const pendingRound = useRef(1)
  const pendingAyah = useRef(1)
  const [settings, setSettings] = useState(false)
  const [verseRepeats, setVerseRepeats] = useState(saved?.verse ?? 1)
  const [surahRepeats, setSurahRepeats] = useState(saved?.surah ?? 1)
  const [speed, setSpeed] = useState(saved?.speed ?? 1)
  const currentSpeed = useRef(speed)
  const [follow, setFollow] = useState(saved?.follow ?? true)
  const [background, setBackground] = useState(saved?.background ?? true)
  const [playing, setPlaying] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loadPaused,setLoadPaused]=useState(false)
  // Zero is a web recording, never a Quran verse address or native queue item.
  const firstTrack = !nativeRecitationAvailable() && hasOpening(surah.n,reciter) ? 0 : 1
  const requestedOpening = openingRequest?.s === surah.n && openingRequest.a === 0 ? openingRequest : null
  const pendingAudio=useRef<AbortController|null>(null)
  const transportStatus: RecitationTransportStatus = !open ? 'idle' : error ? 'error'
    : loadPaused || (countdown && gapPaused) ? 'paused' : !ready ? 'loading' : playing || countdown ? 'playing' : 'paused'
  const intent = useRef(false)
  const wasOpen = useRef(false)
  const source = useRef('')
  const current = useRef({ position, verseRepeats, surahRepeats, total: surah.vc, follow, onFollow, onPlaying, onNextSurah, surah: surah.n })
  const start = useRef(startAyah)
  useLayoutEffect(() => {
    start.current = startAyah
    currentSpeed.current = speed
    current.current = { position, verseRepeats, surahRepeats, total: surah.vc, follow, onFollow, onPlaying, onNextSurah, surah: surah.n }
    nativePositionCallback.current=(p,state)=>{
      setReciterId(p.r);setSpeed(state.speed)
      if(p.s===current.current.surah){setPosition(old=>old.ayah===p.a?old:initial(p.a));setPositionSurah(p.s)}
      else current.current.onNextSurah(p.s,p.a)
      if(state.playing){current.current.onPlaying(p.s,p.a);if(current.current.follow)current.current.onFollow(p.s,p.a)}
      if(state.playing&&!open)onNativeActive?.(p.s,p.a)
    }
  })
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    void cleanAudioCache().catch(() => {})
  }, [])
  const saveSetting = (key: string, value: number | boolean | string) => {
    try { const saved = JSON.parse(localStorage.getItem('quran-recitation-settings') || '{}'); localStorage.setItem('quran-recitation-settings', JSON.stringify({ ...saved, [key]: value })) } catch {}
  }
  useEffect(()=>subscribeNativePlaybackState(state=>{
    if(!state.options)return
    nativeOptions.current=state.options
    setTranslationId(state.options.translationAudio);setSpeed(state.options.speed);setVerseRepeats(state.options.verse);setSurahRepeats(state.options.surah)
  }),[])
  useEffect(() => { if(nativeAudio.current&&(!nativeOptions.current||nativeOptions.current.speed===speed))return;if (audio.current) audio.current.playbackRate = speed }, [speed])
  useEffect(() => {
    const starting=open && (!wasOpen.current || !!requestedOpening)
    wasOpen.current=open
    const continuing=open && pendingSurah.current===surah.n
    if(nativeAudio.current?.state.item&&open&&(!starting||nativeAudio.current.state.playing)){
      const item=nativeAudio.current.state.item.split('/')
      if(Number(item[2])===surah.n||starting&&nativeAudio.current.state.playing){if(starting&&nativeAudio.current.state.playing)nativeAdopting.current={r:item[1],s:Number(item[2]),a:Number(item[3])};intent.current=nativeAudio.current.state.playWhenReady;setPosition(initial(Number(item[3])));setPositionSurah(Number(item[2]));return}
    }
    if(open)nativeAudio.current?.expect({r:reciter.id,s:surah.n,a:Math.max(1,continuing?pendingAyah.current:Math.min(surah.vc,start.current))})
    intent.current=(starting || continuing && pendingAutoplay.current) && (background || !document.hidden);pendingSurah.current=null;if(!nativeAudio.current||!open)audio.current?.pause();setPlaying(false); setSettings(false); setError(''); setNotice('')
    const requested = continuing ? pendingAyah.current : start.current
    const track = Math.max(firstTrack, Math.min(surah.vc, requested))
    setPosition({...initial(track),surahRound:continuing ? pendingRound.current : 1})
    pendingRound.current=1
    setPositionSurah(open ? surah.n : 0);setTranslationPhase(false)
    setLoadPaused(false)
    if (open && requestedOpening) setRetry(value=>value+1)
    if (!continuing) setPractice(null)
    setCountdown(0)
  }, [open, surah.n, surah.vc, requestedOpening])

  useEffect(() => {
    const element = audio.current
    if (!element || !open || loadPaused || positionSurah!==surah.n) return
    const controller = new AbortController()
    pendingAudio.current=controller
    const native=nativeAudio.current
    if(native){
      const target={r:reciter.id,s:surah.n,a:position.ayah}
      if(nativeAdopting.current){const p=nativeAdopting.current;if(p.r!==target.r||p.s!==target.s||p.a!==target.a)return;nativeAdopting.current=null}
      source.current='native'
      if(native.matches(target)){setReady(native.state.ready);return}
      native.expect(target);setReady(false);setError('')
      getVerseAudio(surah.n,position.ayah,controller.signal,false,reciter).then(async result=>{
        if(!controller.signal.aborted)await native.prepare(result.blob,target,()=>intent.current,verseRepeats,surahRepeats,controller.signal)
      }).catch(()=>{if(!controller.signal.aborted){intent.current=false;setError(t("ui.823d089129"))}})
      return()=>{controller.abort();native.cancel(target)}
    }
    setReady(false); setError(''); element.pause(); setPlaying(false)
    let objectUrl = ''
    const media = getVerseAudio(surah.n,position.ayah,controller.signal,false,recording)
    media.then(result => {
      if (controller.signal.aborted) return
      objectUrl = URL.createObjectURL(result.blob); source.current = objectUrl
      element.src = objectUrl; element.playbackRate = currentSpeed.current; setReady(true)
      if (!result.saved) setNotice(t("ui.dfc48e5fbf"))
      if (intent.current) void element.play().catch(() => { if (!controller.signal.aborted) { intent.current = false; setError(t("ui.4a08c7828a")) } })
    }).catch(() => {
      if (!controller.signal.aborted) { intent.current = false; setError(t("ui.823d089129")) }
    })
    return () => { controller.abort(); element.pause(); element.removeAttribute('src'); element.load(); if (objectUrl) URL.revokeObjectURL(objectUrl); source.current = '' }
  }, [open, surah.n, positionSurah, position.ayah, retry,reciter.id,recording,loadPaused])
  // Same verse repeats do not reload or download its audio.
  useEffect(()=>{const o=nativeOptions.current;if(o&&(o.verse!==verseRepeats||o.surah!==surahRepeats))nativeAudio.current?.configure(verseRepeats,surahRepeats)},[verseRepeats,surahRepeats])
  const travel = (s:number,a:number,round=1) => {
    pendingSurah.current=s
    pendingAyah.current=a
    pendingRound.current=round
    pendingAutoplay.current=intent.current
    setReady(false)
    onNextSurah(s,a || 1)
  }
  const advance = (next: PlaybackPosition & {s?:number}) => {
    if(next.s && next.s!==surah.n) return travel(next.s,next.ayah===1 && next.s>surah.n ? 0 : next.ayah,next.surahRound)
    setTranslationPhase(false)
    setPosition(next)
    if (!translationPhase && next.ayah === position.ayah && audio.current) {
      audio.current.currentTime = 0
      if (intent.current) void audio.current.play().catch(() => { intent.current = false; setError(t("ui.4a08c7828a")) })
    }
  }
  const nextPosition = () => practice ? nextPractice(surah.n,position,practice)
    : nextRecitation(position,surah.vc,verseRepeats,surahRepeats,firstTrack)
  const finishGap = useEffectEvent(() => {
    const next = nextPosition()
    if (next && intent.current && open && practice) advance(next)
  })
  useEffect(() => {
    if (!countdown || gapPaused) return
    const timer = window.setTimeout(() => {
      setCountdown(countdown - 1)
      if (countdown === 1) finishGap()
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [countdown, gapPaused])
  const ended = () => {
    if (nativeAudio.current) return
    if (!background && document.hidden) { intent.current = false; setPlaying(false); return }
    if (position.ayah !== 0 && translation && !translationPhase) { setTranslationPhase(true); return }
    const next = nextPosition()
    if (next) {
      if (practice?.pause && intent.current) { setGapPaused(false); setCountdown(practice.pause); return }
      advance(next)
    } else if (practice) {
      // A finished lesson waits at its first verse, never spilling into the next surah.
      intent.current = false
      audio.current?.pause()
      setPlaying(false)
      if(practice.fromS!==surah.n) travel(practice.fromS,practice.from)
      else { move(practice.from); setPosition(initial(practice.from)) }
    } else if (surah.n < 114) {
      pendingAyah.current = 0
      pendingAutoplay.current = true
      pendingSurah.current = surah.n + 1
      intent.current = true
      setReady(false)
      onNextSurah(surah.n + 1)
    } else { intent.current = false; setPlaying(false) }
  }
  const toggle = () => {
    if (countdown) { if (gapPaused) resume(); else pause(); return }
    if(loadPaused || error){intent.current=true;setLoadPaused(false);setError('');setRetry(v=>v+1);return}
    if(!ready){intent.current=false;pendingAudio.current?.abort();audio.current?.pause();setPlaying(false);setLoadPaused(true);return}
    const element = audio.current
    if (!element || !ready) return
    if (!element.paused) { intent.current = false; element.pause(); return }
    intent.current = true; setError('')
    const target=!practice && selectedAyah && selectedAyah>=1 && selectedAyah<=surah.vc?selectedAyah:position.ayah
    onPlaying(surah.n,target)
    if (target !== position.ayah) { move(target); return }
    if (element.ended) { element.currentTime = 0; setPosition(initial(position.ayah)) }
    void element.play().catch(() => { intent.current = false; setError(t("ui.e3832a276d")) })
  }
  const move = (a: number) => {
    if (a < firstTrack || a > surah.vc) return
    setCountdown(0)
    if (practice && ((surah.n===practice.fromS && a < practice.from) || (surah.n===practice.toS && a > practice.to))) setPractice(null)
    setTranslationPhase(false);setPosition({...initial(a),surahRound:practice ? position.surahRound : 1});onPlaying(surah.n,a)
    if (follow) onFollow(surah.n,a)
    if (a === position.ayah && audio.current) audio.current.currentTime = 0
  }
  const pause = () => {
    intent.current = false
    audio.current?.pause()
    if (countdown) setGapPaused(true)
    setPlaying(false)
  }
  const resume = () => {
    if(!background && document.hidden)return
    if (countdown) { intent.current=true; setGapPaused(false); return }
    intent.current=true;setError('')
    if(audio.current?.ended){audio.current.currentTime=0;setPosition(initial(position.ayah))}
    if(ready && audio.current)void audio.current.play().catch(()=>{intent.current=false;setError(t("ui.4a08c7828a"))})
  }
  const skipNext = () => {
    if (practice && surah.n===practice.toS && position.ayah >= practice.to) return
    if(position.ayah<surah.vc)move(position.ayah+1)
    else if(surah.n<114)travel(surah.n+1,0,position.surahRound)
  }
  const skipPrevious = () => {
    if (practice && surah.n===practice.fromS && position.ayah <= practice.from) return
    if(position.ayah>firstTrack)move(position.ayah-1)
    else if(surah.n>1 && previousSurahVerses)travel(surah.n-1,previousSurahVerses,position.surahRound)
  }
  useEffect(()=>{
    const visibility=()=>{if(!background && document.hidden)pause()}
    document.addEventListener('visibilitychange',visibility);visibility()
    return()=>document.removeEventListener('visibilitychange',visibility)
  },[background])
  useRecitationMediaSession({
    audio, active:open, playing: playing || (!!countdown && !gapPaused),
    title:position.ayah===0 ? surah.fa+' '+t('copy.token.basmala') : t('ui.cb282cb444', {p0:surah.fa, p1:toFa(position.ayah)}), artist:recording.name,
    surah:surah.n, onPlay:resume, onPause:pause, onNext:skipNext, onPrevious:skipPrevious, onStop:() => { pause(); onClose() },
  })

  const voices: VoiceControls = {
    reciter, translation, speed,
    onReciter: id => {
      if (id === reciter.id) return
      setCountdown(0)
      setTranslationPhase(false)
      const next = RECITERS.find(item=>item.id===id)
      if (next && !hasOpening(surah.n,next)) {
        if (position.ayah===0) move(1)
        if (practice && (!practice.from || !practice.to)) setPractice(null)
      }
      setReciterId(id)
      saveSetting('reciter', id)
    },
    onTranslation: id => {
      if (translationId === id) return
      if (!id) setTranslationPhase(false)
      setTranslationId(id)
      saveSetting('translationAudio', id)
      if (nativeAudio.current) void nativeCommand({op:'carOption', key:'translation', value:id || 'off'})
        .catch(() => setNotice(t('auto.actionFailed')))
    },
    onSpeed: value => { setSpeed(value); saveSetting('speed', value) },
  }
  const changePractice = (next: PracticeRange | null) => {
    if (next) {
      if (!next.from && !hasOpening(next.fromS,reciter)) next = {...next,from:1}
      if (!next.to && !hasOpening(next.toS,reciter)) next = {...next,to:1}
      intent.current = true
      setLoadPaused(false)
      setError('')
      if(next.fromS!==surah.n) { setPractice(next); travel(next.fromS,next.from); return }
      move(next.from)
      setPosition(initial(next.from))
      // Restart even when the practice starts on the currently paused verse.
      setRetry(value => value + 1)
    }
    if (!next) { setCountdown(0); setPosition(initial(position.ayah)) }
    setPractice(next)
  }
  const changeRepeat = (kind: 'verseRepeats' | 'surahRepeats', value: number) => {
    if (kind === 'verseRepeats') setVerseRepeats(value)
    else setSurahRepeats(value)
    saveSetting(kind, value)
  }
  const trackLabel = (n: number) => n ? toFa(n) : t('copy.token.basmala')
  const repeat = practice ? (practice.fromS===practice.toS ? trackLabel(practice.from) + '–' + trackLabel(practice.to) : t('auto.setting_range'))
    : verseRepeats !== 1 ? toFa(verseRepeats || '∞') : surahRepeats !== 1 ? toFa(surahRepeats || '∞') : ''
  return <>
    <audio ref={attachAudio} preload="none" onCanPlay={()=>setReady(true)} onLoadStart={()=>setReady(false)} onRateChange={()=>{if(nativeAudio.current)setSpeed(nativeAudio.current.playbackRate)}} onEnded={ended} onPlay={() => {
      if(!background && document.hidden){intent.current=false;audio.current?.pause();return}
      setPlaying(true)
      if(nativeAudio.current){intent.current=nativeAudio.current.state.playWhenReady;return}
      const c=current.current;c.onPlaying(c.surah,c.position.ayah);if(c.follow)c.onFollow(c.surah,c.position.ayah)
    }} onPause={() => {setPlaying(false);if(nativeAudio.current&&!nativeAudio.current.state.playWhenReady)intent.current=false}} onError={() => { if(source.current) { intent.current=false;setPlaying(false);setError(t("ui.69833552b5")) } }} />

    <Dialog open={preferences || (open && settings)} onOpenChange={preferences ? onPreferences : setSettings}>
      <RecitationBar {...voices} status={transportStatus} expanded={open && controlsVisible}
        surah={surah} ayah={position.ayah} error={error} repeat={repeat} countdown={countdown}
        translated={translationPhase}
        canSkipBack={practice ? surah.n>practice.fromS || position.ayah > practice.from : position.ayah > 1 || surah.n > 1}
        canSkipForward={practice ? surah.n<practice.toS || position.ayah < practice.to : position.ayah < surah.vc || surah.n < 114}
        onPrevious={skipPrevious} onNext={skipNext} onToggle={toggle}
        onOpen={() => { onOpen(); if (open && (transportStatus === 'paused' || error)) toggle() }}
        onCollapse={onCollapse} onClose={() => { pause(); onClose() }}
        onFollow={() => onFollow(surah.n, position.ayah)} />
      {(open || preferences) && <RecitationSettings preferences={preferences} {...voices} audio={audio} onSeek={time => { if (audio.current) audio.current.currentTime = time }} ready={ready && !error && !countdown} onDone={() => preferences ? onPreferences?.(false) : setSettings(false)} surah={surah} ayah={position.ayah} onMove={move}
        follow={follow} background={background} verseRepeats={verseRepeats} surahRepeats={surahRepeats}
        practice={practice} onPractice={changePractice} onRepeat={changeRepeat} notice={notice}
        onFollow={value => { setFollow(value); saveSetting('follow', value) }}
        onBackground={value => { setBackground(value); saveSetting('background', value) }} />}
    </Dialog>
  </>
}
