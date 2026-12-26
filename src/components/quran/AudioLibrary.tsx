'use client'

import { IconTranslate } from './Ornaments'
import {useEffect,useRef,useState} from 'react'
import {Check,Download,Square,Trash2} from 'lucide-react'
import {t} from '@/lib/i18n'
import {toFa} from '@/lib/quran'
import {AUDIO_TRANSLATIONS,RECITERS,hasOpening,type Reciter} from '@/lib/recitation'
import {audioDownloadStatus,deleteRecitation,downloadRecitation,getVerseAudio,listDownloadedRecitations,type DownloadedRecitation} from '@/lib/recitation-storage'
import {cacheNativeVerse,nativeCommand,nativeRecitationAvailable} from '@/lib/native-recitation'
import {chapters} from '@/lib/practice-range'
import ResourcePicker from './ResourcePicker'
import {ChapterSearch,matchingChapters,TranslationPicker} from './PlaybackPickers'

type Job={track:Reciter;s:number;done:number;index:number;total:number}
const mb=(bytes:number)=>toFa(Math.ceil(bytes/1048576*10)/10)+' '+t('ui.9a29784b98')

// Owned by the player settings so a transfer survives closing the dialog.
export function useAudioLibrary(current:number,reciter:Reciter,translation:Reciter|undefined,visible:boolean){
  const [picked,setPicked]=useState<Reciter>()
  const [spoken,setSpoken]=useState(false)
  const [spokenId,setSpokenId]=useState<string>()
  const voice=AUDIO_TRANSLATIONS.find(item=>item.id===(spokenId ?? translation?.id))
  const track=spoken ? voice : picked ?? reciter
  const [query,setQuery]=useState('')
  const [offline,setOffline]=useState(false)
  const [items,setItems]=useState<DownloadedRecitation[]>([])
  const [selected,setSelected]=useState<number[]>([])
  const [confirm,setConfirm]=useState<number|null>(null)
  const [job,setJob]=useState<Job|null>(null)
  const [message,setMessage]=useState('')
  const request=useRef<AbortController|null>(null)
  const [revision,refresh]=useState(0)
  const native=nativeRecitationAvailable()
  useEffect(()=>()=>request.current?.abort(),[])
  useEffect(()=>{
    let live=true
    if(visible)void listDownloadedRecitations().then(result=>{if(live)setItems(result)})
      .catch(()=>{if(live)setMessage(t('downloads.failed'))})
    return ()=>{live=false}
  },[visible,revision])
  function resetList(){
    setConfirm(null);setSelected([]);setQuery('');setOffline(false);setMessage('')
  }
  function remember(item:Reciter){
    if(spoken)setSpokenId(item.id)
    else setPicked(item)
  }
  const saved=items.filter(row=>row.reciterId===track?.id)
  const bySurah=new Map(saved.map(row=>[row.surah,row]))
  const complete=(s:number)=>track && bySurah.get(s)?.count===chapters[s-1].vc && (!hasOpening(s,track)||bySurah.get(s)?.opening)
  const filtered=matchingChapters(query).filter(s=>!offline||bySurah.has(s.n)).sort((a,b)=>a.n-b.n)
  const available=filtered.filter(s=>!complete(s.n)).map(s=>s.n)
  const action=t(spoken?'auto.downloadTranslation':'ui.4078092b65')
  async function download(numbers:number[]){
    if(request.current || !track)return
    remember(track)
    const controller=new AbortController()
    request.current=controller
    const {signal}=controller
    setMessage('');setConfirm(null)
    try{
      for(const [index,s] of numbers.entries()){
        signal.throwIfAborted()
        const total=chapters[s-1].vc
        const update=(done:number)=>setJob({s,done,index,track,total:numbers.length})
        update(0)
        await downloadRecitation(s,total,signal,update,track)
        if(native){
          for(let a=hasOpening(s,track)?0:1;a<=total;a++){
            signal.throwIfAborted()
            const data=await getVerseAudio(s,a,signal,false,track)
            await cacheNativeVerse(data.blob,{r:track.id,s,a},true)
          }
        }
        const {count,bytes,complete}=await audioDownloadStatus(s,total,track)
        setItems(old=>[...old.filter(r=>r.surah!==s||r.reciterId!==track.id),
          {surah:s,reciterId:track.id,count,bytes,opening:complete}])
        setSelected(old=>old.filter(n=>n!==s))
      }
    }catch{
      if(!signal.aborted)setMessage(t('ui.3d82b884ee'))
    }finally{
      request.current=null;setJob(null);refresh(v=>v+1)
    }
  }
  async function remove(s:number){
    if(!track)return
    try{
      if(native)await nativeCommand({op:'deleteCache',r:track.id,s})
      await deleteRecitation(s,track)
      setItems(rows=>rows.filter(r=>r.surah!==s||r.reciterId!==track.id))
      setMessage('')
    }catch{setMessage(t('ui.398f681786'))}
    setConfirm(null)
  }
  const active=job && job.track.id===track?.id ? job : null
  return <section className="audio-library recitation-download" aria-label={track?.name ?? t('audio.translation')}>
    <div className="library-tracks">
      <button type="button" aria-pressed={!spoken} onClick={()=>{if(spoken){setSpoken(false);resetList()}}}>{t('ui.2ea8f68e72')}</button>
      {!native && <button type="button" aria-pressed={spoken} onClick={()=>{if(!spoken){setSpoken(true);resetList()}}}>
        <IconTranslate size={16}/>{t('audio.translation')}</button>}
    </div>
    {spoken ? <TranslationPicker title={t('audio.translation')} value={voice?.id ?? ''}
        onChange={id=>{setSpokenId(id);resetList()}}/>
      : <ResourcePicker label={t('ui.48288575ed')} ids={RECITERS.map(item=>'reciter:'+item.id)}
          value={'reciter:'+(picked ?? reciter).id} onChange={id=>{setPicked(RECITERS.find(item=>'reciter:'+item.id===id));resetList()}}/>}
    {track && <>
    <ChapterSearch query={query} setQuery={q=>{setQuery(q);setConfirm(null)}}/>
    <div className="library-summary">
      <button type="button" aria-pressed={offline} onClick={()=>{setOffline(!offline);setSelected([]);setConfirm(null)}}>
        {t('auto.downloads')} · {toFa(saved.length)}{saved.length>0 && ' · '+mb(saved.reduce((n,r)=>n+r.bytes,0))}
      </button>
      {!!available.length && !job && <label><input type="checkbox" checked={available.every(n=>selected.includes(n))} onChange={e=>{remember(track);setSelected(e.target.checked?[...new Set([...selected,...available])]:selected.filter(n=>!available.includes(n)))}}/>{t('ui.15270886ea')}</label>}
    </div>
    </>}
    {job ? <div className="library-job">
      <span>{job.track.name} · {chapters[job.s-1].fa} · {toFa(job.done)} / {toFa(chapters[job.s-1].vc)}
        {job.total>1 && <> · {toFa(job.index+1)} {t('ui.77e7a9224b')} {toFa(job.total)}</>}</span>
      <button type="button" onClick={()=>request.current?.abort()}><Square size={13} fill="currentColor"/>{t('ui.f8960d4ff6')}</button>
      <progress aria-label={job.track.name} value={job.done} max={chapters[job.s-1].vc}/>
    </div> : selected.length>0 && <button className="recitation-apply" type="button" onClick={()=>download(selected)}>
      <Download size={18}/>{t('audio.download')} · {toFa(selected.length)} {t('copy.token.surah')}
    </button>}
    {message && <small role="alert">{message}</small>}
    {track && <>
    <div className="library-list nice-scroll" key={track.id+query+offline}>
      {!filtered.length && <p>{t('ui.b548ad6007')}</p>}
      {filtered.map(({n,fa,vc})=>{
        const row=bySurah.get(n)
        const ready=complete(n)
        return <div key={n} className="audio-library-row" data-current={n===current}>
          <label>
            {ready ? <Check size={18}/> : <input type="checkbox" disabled={!!job} checked={selected.includes(n)}
              onChange={e=>{remember(track);setSelected(e.target.checked?[...selected,n]:selected.filter(s=>s!==n))}}/>}
            <span><b>{toFa(n)} · {fa}</b>
              <small>{row && !ready && toFa(row.count)+' / '}{toFa(vc)} {t('auto.verses')}{row && ' · '+mb(row.bytes)}</small>
            </span>
          </label>
          {ready && <span role="status">{t('ui.ac3db18411')}</span>}
          {!!row && !ready && active?.s!==n && <progress aria-label={fa} value={row.count} max={vc}/>}
          {!ready && <button type="button" disabled={!!job} title={action} aria-label={action+' · '+fa} onClick={()=>download([n])}><Download size={18}/></button>}
          {row && <button type="button" disabled={!!job} aria-label={t(spoken?'auto.deleteTranslation':'ui.e2188fd0aa')+' · '+fa}
            onClick={()=>{remember(track);setConfirm(n===confirm?null:n)}}><Trash2 size={16}/></button>}
          {confirm===n && <div className="library-confirm">
            <button type="button" disabled={!!job} onClick={()=>remove(n)}>{t('auto.remove')} · {fa}</button>
            <button type="button" onClick={()=>setConfirm(null)}>{t('ui.313cbecb4d')}</button>
          </div>}
        </div>
      })}
    </div>
    <details className="download-info"><summary>{t('ui.995bf8fa6b')}</summary><small>{t('ui.27e353abc8')}</small></details>
    </>}
  </section>
}
