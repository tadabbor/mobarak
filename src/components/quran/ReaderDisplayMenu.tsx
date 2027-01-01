'use client'

import { studyT } from '@/lib/study-messages'
import { Eye, Quote } from 'lucide-react'
import { t, uiDirection } from '@/lib/i18n'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import ReaderDisplayControls, { type ReaderDisplayProps } from './ReaderDisplayControls'

export default function ReaderDisplayMenu({ punctuation, onPunctuation, ...display }: ReaderDisplayProps & { punctuation: boolean; onPunctuation: (visible: boolean) => void }) {
  return <Popover>
    <PopoverTrigger asChild><button type="button" className="icon-btn" aria-label={t('ui.8308380b89')} title={t('ui.8308380b89')}><Eye size={22} /></button></PopoverTrigger>
    <PopoverContent className="reader-display-menu" dir={uiDirection()} aria-label={t('ui.8308380b89')} sideOffset={10}>
      <ReaderDisplayControls {...display}>
        <ReaderPunctuationSetting punctuation={punctuation} onPunctuation={onPunctuation}/>
      </ReaderDisplayControls>
    </PopoverContent>
  </Popover>
}

export function ReaderPunctuationSetting({punctuation,onPunctuation,label}:{punctuation:boolean;onPunctuation:(visible:boolean)=>void;label?:string}){
  return (
        <section className="reader-display-translation">
          <span><Quote size={22} aria-hidden />{studyT('punctuation')}</span>
          <button type="button" className="reader-display-switch" role="switch" aria-label={label ?? studyT('punctuation')} aria-checked={punctuation} onClick={() => onPunctuation(!punctuation)}><span /></button>
        </section>
  )
}
