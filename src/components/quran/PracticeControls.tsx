'use client'

import { useState } from 'react'
import { Infinity as Infinite, Minus, Plus } from 'lucide-react'
import { AddressPicker } from './PlaybackPickers'
import { bounds,chapters,units,unitAt,unitCount,type Unit } from '@/lib/practice-range'
import { t } from '@/lib/i18n'
import { normalizeDigits } from '@/lib/locale-numbers'
import { toFa } from '@/lib/quran'
import { hasOpening, REPEAT_OPTIONS, type Reciter, type PracticeRange } from '@/lib/recitation'

interface Props {
  reciter: Reciter
  native: boolean
  surah: number
  total: number
  ayah: number
  range: PracticeRange | null
  onRange: (range:PracticeRange|null) => void
  verseRepeats: number
  surahRepeats: number
  onRepeat: (kind:'verseRepeats'|'surahRepeats', value:number) => void
}

export function VerseNumber({label,value,max,onChange}:{
  label:string; value:number; max:number; onChange:(value:number)=>void
}) {
  const [draft,setDraft] = useState<string|null>(null)
  function change(n:number) {
    const next=Math.min(max,Math.max(1,n))
    if(next!==value) onChange(next)
    setDraft(null)
  }
  return <div className="practice-number">
    <span>{label}</span>
    <div dir="ltr">
      <button type="button" disabled={value<=1} aria-label={label+' −'} onClick={()=>change(value-1)}><Minus size={16}/></button>
      <input inputMode="numeric" aria-label={label} value={draft ?? (value ? toFa(value) : '')} maxLength={3}
        onFocus={e=>e.target.select()}
        onChange={e=>setDraft(toFa(normalizeDigits(e.target.value).replace(/\D/g,'')))}
        onBlur={()=>{if(draft)change(Number(normalizeDigits(draft)) || value);else setDraft(null)}}
        onKeyDown={e=>{
          if(e.key==='Enter') e.currentTarget.blur()
          if(e.key==='ArrowUp' || e.key==='ArrowDown'){
            e.preventDefault()
            change(value+(e.key==='ArrowUp'?1:-1))
          }
        }}/>
      <button type="button" disabled={value>=max} aria-label={label+' +'} onClick={()=>change(value+1)}><Plus size={16}/></button>
    </div>
  </div>
}

function Choices({label,value,onChange,seconds=false}:{
  label:string; value:number; onChange:(n:number)=>void; seconds?:boolean
}) {
  const options = seconds ? [0,2,3,5,10] : REPEAT_OPTIONS
  const description = (n:number) => seconds
    ? n===0 ? t('auto.off') : t('auto.secondsCount',{count:toFa(n)})
    : n===0 ? t('auto.forever') : n===1 ? t('auto.noRepeat') : t('ui.d303a8c08f',{p0:toFa(n)})
  return <div className="practice-options" role="group" aria-label={label}>
    <div><span>{label}</span><small>{description(value)}</small></div>
    <div className="practice-buttons">
      {options.map(n=><button type="button" key={n} aria-label={description(n)} aria-pressed={value===n}
        onClick={()=>onChange(n)}>{!seconds && n===0 ? <Infinite size={19}/> : toFa(n)}</button>)}
    </div>
  </div>
}

export function defaultRange(surah:number,ayah:number,total:number):PracticeRange {
  return {unit:'verse',fromS:surah,toS:surah,from:ayah,to:Math.min(ayah+2,total),verse:3,rounds:1,pause:2}
}

export function PracticeControls({reciter,native,surah,total,ayah,range,onRange,verseRepeats,surahRepeats,onRepeat}:Props) {
  const [previous,setPrevious] = useState<PracticeRange|null>(null)
  return <>
    {!native && <div className="practice-buttons">
      <button type="button" aria-pressed={!!range} onClick={()=>{
        if(!range)onRange(previous ?? defaultRange(surah,ayah,total))
      }}>{t('audio.custom')}</button>
      <button type="button" aria-pressed={!range} onClick={()=>{
        if(range){setPrevious(range);onRange(null)}
      }}>{t('audio.normal')}</button>
    </div>}
    {range && <RangeEditor reciter={reciter} range={range} onChange={onRange}/>}
    <Choices label={t('ui.9645b5c54f')} value={range?.verse ?? verseRepeats}
      onChange={verse=>range ? onRange({...range,verse}) : onRepeat('verseRepeats',verse)}/>
    <Choices label={t(range?'auto.setting_surah':'ui.2cfa25518d')} value={range?.rounds ?? surahRepeats}
      onChange={rounds=>range ? onRange({...range,rounds}) : onRepeat('surahRepeats',rounds)}/>
    {range && <Choices seconds label={t('auto.setting_pause')} value={range.pause}
      onChange={pause=>onRange({...range,pause})}/>}
  </>
}

function unitName(unit:Unit){
  if(unit==='hizb')return t('audio.hizb')
  return t({verse:'copy.token.text',surah:'copy.token.surah',juz:'ui.f74f9b04c7',page:'ui.0572e8936c'}[unit])
}

function RangeEditor({reciter,range:r,onChange}:{reciter:Reciter;range:PracticeRange;onChange:(r:PracticeRange)=>void}){
  const {unit,fromS,toS,from,to}=r
  function select(next:Unit){
    if(next==='verse')onChange({...r,unit:next})
    else onChange({...r,unit:next,...bounds(next,unitAt(next,fromS,from || 1),unitAt(next,toS,to || 1))})
  }
  function endpoint(start:boolean){
    const s=start?fromS:toS
    const label=t(start?'ui.77e7a9224b':'ui.b1e000640d')
    const name=label+' '+unitName(unit)
    if(unit==='verse'){
      const change=(n:number,v:number)=>{
        const earlier=n<fromS || (n===fromS && v<from)
        const later=n>toS || (n===toS && v>to)
        onChange({...r,...(start||earlier?{fromS:n,from:v}:{}),...(!start||later?{toS:n,to:v}:{})})
      }
      return <div className="range-end">
        <AddressPicker label={label+' '+unitName('surah')} s={s} onChange={n=>change(n,start?1:chapters[n-1].vc)}/>
        {hasOpening(s,reciter) && <button type="button" className="chip" aria-pressed={(start?from:to)===0}
          onClick={()=>change(s,(start?from:to)===0 ? 1 : 0)}>{t('copy.token.basmala')}</button>}
        <VerseNumber label={t(start?'ui.b8efcc0229':'ui.d754a5658e')} value={start?from:to} max={chapters[s-1].vc} onChange={v=>change(s,v)}/>
      </div>
    }
    const a=unitAt(unit,fromS,from), b=unitAt(unit,toS,to)
    const update=(n:number)=>onChange({...r,...bounds(unit,start?n:Math.min(a,n),start?Math.max(b,n):n)})
    return unit==='surah'?<div className="range-end"><span>{name}</span><AddressPicker s={s} label={name} onChange={update}/></div>
      : <VerseNumber label={name} value={start?a:b} max={unitCount(unit)} onChange={update}/>
  }
  return <div className="range-editor">
    <div className="practice-buttons">{units.map(u=><button type="button" key={u} aria-pressed={unit===u} onClick={()=>select(u)}>{unitName(u)}</button>)}</div>
    <div className="recitation-pair">{endpoint(true)}{endpoint(false)}</div>
    <small>{chapters[fromS-1].fa} {from ? toFa(from) : t('copy.token.basmala')} {t('ui.b1e000640d')} {chapters[toS-1].fa} {to ? toFa(to) : t('copy.token.basmala')}</small>
  </div>
}
