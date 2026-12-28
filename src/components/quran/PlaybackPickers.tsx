'use client'

import { displayWordText } from '@/lib/word-parts'
import QuranText, { AyahMarker } from './QuranText'
import { IconTranslate } from './Ornaments'

import {useEffect,useState} from 'react'
import {Check,ChevronDown,Search} from 'lucide-react'
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogTrigger} from '@/components/ui/dialog'
import {t,uiDirection} from '@/lib/i18n'
import {normalizeSearch,searchSurahs} from '@/lib/navigation'
import {loadSurah,toFa,type Meta} from '@/lib/quran'
import meta from '../../../public/data/meta.json'
import {AUDIO_TRANSLATIONS} from '@/lib/recitation'

export function TranslationPicker({value,onChange,title=t('auto.setting_translation')}:{value:string;title?:string;onChange:(id:string)=>void}){
  const [open,setOpen]=useState(false)
  const none=t('audio.none')
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger className="resource-select translation-trigger" aria-label={t('ui.558dc6254e',{p0:title})}>
      <span className="resource-portrait"><IconTranslate size={19}/></span>
      <span className="reciter-name"><b>{AUDIO_TRANSLATIONS.find(track=>track.id===value)?.name ?? none}</b></span>
      <ChevronDown size={15}/>
    </DialogTrigger>
    <DialogContent className="resource-picker-dialog audio-picker" dir={uiDirection()} aria-describedby={undefined}>
      <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
      <div className="phase3-relation-options">
        {[{id:'',name:none},...AUDIO_TRANSLATIONS].map(item=>
          <label key={item.id} className="phase3-relation-option">
            <input type="radio" name="spoken-translation" className="sr-only" checked={value===item.id}
              onClick={()=>{if(value===item.id)setOpen(false)}} onChange={()=>{onChange(item.id);setOpen(false)}}/>
            {item.name}
            <span className="phase3-radio-indicator" aria-hidden="true">{value===item.id && <Check size={17}/>}</span>
          </label>)}
      </div>
    </DialogContent>
  </Dialog>
}

export function ChapterSearch({query,setQuery}:{query:string;setQuery:(q:string)=>void}){
  const label=t('ui.a24381d8b8',{p0:t('copy.token.surah')})
  return <div className="resource-picker-search"><Search size={16}/><input type="search" aria-label={label} placeholder={label} value={query} onChange={e=>setQuery(e.target.value)}/></div>
}
export const matchingChapters=(query:string)=>searchSurahs(meta as unknown as Meta,query)

export function AddressPicker({s,ayah,label,opening,onChange}:{opening?:boolean;s:number;ayah?:number;label:string;onChange:(n:number)=>void}){
  const [open,setOpen]=useState(false)
  const [query,setQuery]=useState('')
  const [verses,setVerses]=useState<string[]>([])
  const chapter=meta.surahs[s-1]
  const current=opening ? 0 : ayah ?? s
  useEffect(()=>{
    if(!open || !ayah)return
    let active=true
    void loadSurah(s).then(data=>{
      if(active)setVerses(data.v.map(v=>v.w.map(displayWordText).join(' ')))
    }).catch(()=>{})
    return ()=>{active=false}
  },[s,open,ayah])
  const q=normalizeSearch(query)
  const rows=ayah ? Array.from({length:chapter.vc},(_,i)=>({n:i+1,text:verses[i]??''}))
    .filter(row=>!q || String(row.n)===q || normalizeSearch(row.text).includes(q))
    : matchingChapters(query).map(item=>({n:item.n,text:item.fa}))
  return <Dialog open={open} onOpenChange={next=>{setQuery('');setVerses([]);setOpen(next)}}>
    <DialogTrigger className="address-trigger" aria-label={label}>
      <span>{chapter.fa}{opening ? ' '+t('copy.token.basmala') : ayah && ' '+toFa(ayah)}</span><ChevronDown size={16}/>
    </DialogTrigger>
    <DialogContent className="resource-picker-dialog audio-picker" dir={uiDirection()} aria-describedby={undefined}>
      <DialogHeader><DialogTitle>{label}{ayah && ' · '+chapter.fa}</DialogTitle></DialogHeader>
      {ayah ? <div className="resource-picker-search"><Search size={16}/><input type="search" aria-label={t('ui.d1400e3d47')} placeholder={t('ui.d1400e3d47')} value={query} onChange={e=>setQuery(e.target.value)}/></div>
        : <ChapterSearch query={query} setQuery={setQuery}/>}
      <div className="resource-picker-results nice-scroll" key={query}>
        {opening !== undefined && !q && <button type="button" className="opening-option" aria-pressed={opening}
          onClick={()=>{onChange(0);setOpen(false)}}>{t('copy.token.basmala')}{opening && <Check size={16}/>}</button>}
        {rows.length===0 && <p role="status">{t('ui.b548ad6007')}</p>}
        {rows.map(({n,text})=><button type="button" className="address-option" key={n}
          ref={n===current&&!query?node=>{node?.scrollIntoView({block:'center'})}:undefined}
          aria-pressed={n===current} onClick={()=>{onChange(n);setOpen(false)}}>
          {ayah ? <><AyahMarker n={n}/><span className="sr-only">{toFa(n)} </span></> : <b>{toFa(n)}</b>}
          <span className={ayah?'address-text font-quran':'address-text'} dir="rtl" lang={ayah?'ar':undefined}>{ayah ? <QuranText text={text} /> : text}</span>{n===current && <Check size={16}/>}
        </button>)}
      </div>
    </DialogContent>
  </Dialog>
}
