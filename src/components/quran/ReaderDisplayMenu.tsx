'use client'

import { Eye } from 'lucide-react'
import { t, uiDirection } from '@/lib/i18n'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import ReaderDisplayControls, { type ReaderDisplayProps } from './ReaderDisplayControls'

export default function ReaderDisplayMenu(display: ReaderDisplayProps) {
  return <Popover>
    <PopoverTrigger asChild><button type="button" className="icon-btn" aria-label={t('ui.8308380b89')} title={t('ui.8308380b89')}><Eye size={22} /></button></PopoverTrigger>
    <PopoverContent className="reader-display-menu" dir={uiDirection()} aria-label={t('ui.8308380b89')} sideOffset={10}>
      <ReaderDisplayControls {...display} />
    </PopoverContent>
  </Popover>
}
