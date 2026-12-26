'use client'

import { useState } from 'react'
import { Infinity as Infinite, Minus, Plus } from 'lucide-react'
import { t } from '@/lib/i18n'
import { normalizeDigits } from '@/lib/locale-numbers'
import { toFa } from '@/lib/quran'
import { REPEAT_OPTIONS, type PracticeRange } from '@/lib/recitation'

interface Props {
  native: boolean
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
      <input inputMode="numeric" aria-label={label} value={draft ?? toFa(value)} maxLength={3}
        onFocus={e=>e.target.select()}
        onChange={e=>setDraft(toFa(normalizeDigits(e.target.value).replace(/\D/g,'')))}
        onBlur={()=>change(Number(normalizeDigits(draft ?? '')) || value)}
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

export function PracticeControls({native,total,ayah,range,onRange,verseRepeats,surahRepeats,onRepeat}:Props) {
  const [previous,setPrevious] = useState<PracticeRange|null>(null)
  function toggleRange() {
    if(range) {
      setPrevious(range)
      onRange(null)
    } else {
      onRange(previous ?? {from:ayah,to:Math.min(ayah+2,total),verse:3,rounds:1,pause:2})
    }
  }
  return <>
    {!native && <button type="button" className="practice-range" role="switch" aria-checked={!!range}
      onClick={toggleRange}>
      {t('copy.choose')}
      <span className="reader-display-switch" aria-hidden="true"><span/></span>
    </button>}
    {range && <div className="recitation-pair">
      <VerseNumber label={t('ui.b8efcc0229')} value={range.from} max={total}
        onChange={from=>onRange({...range,from,to:Math.max(range.to,from)})}/>
      <VerseNumber label={t('ui.d754a5658e')} value={range.to} max={total}
        onChange={to=>onRange({...range,to,from:Math.min(range.from,to)})}/>
    </div>}
    <Choices label={t('ui.9645b5c54f')} value={range?.verse ?? verseRepeats}
      onChange={verse=>range ? onRange({...range,verse}) : onRepeat('verseRepeats',verse)}/>
    <Choices label={t(range?'auto.setting_surah':'ui.2cfa25518d')} value={range?.rounds ?? surahRepeats}
      onChange={rounds=>range ? onRange({...range,rounds}) : onRepeat('surahRepeats',rounds)}/>
    {range && <Choices seconds label={t('auto.setting_pause')} value={range.pause}
      onChange={pause=>onRange({...range,pause})}/>}
  </>
}
