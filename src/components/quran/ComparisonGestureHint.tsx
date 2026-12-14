import { useState, useRef, useEffect } from 'react'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Info, createLucideIcon, type IconNode } from 'lucide-react'
import { t } from '@/lib/i18n'

const hand: IconNode = [
  ['path', { d: 'M8 21a9 9 0 0 1-4-7 1.5 1.5 0 0 1 3-.5L8 16V9a1.5 1.5 0 0 1 3 0v5-2a1.5 1.5 0 0 1 3 0v2-1a1.5 1.5 0 0 1 3 0v2a1.5 1.5 0 0 1 3 0v2a7 7 0 0 1-2 5', key: 'hand' }],
]

const Tap = createLucideIcon('Tap', [
  ...hand,
  ['path', { d: 'M9.5 2v2M4.5 4l1.5 1.5M14.5 4 13 5.5', key: 'rays' }],
])

const Hold = createLucideIcon('Hold', [
  ...hand,
  ['path', { d: 'M5.2 11a5 5 0 1 1 8.6 0', key: 'ring' }],
])

export default function ComparisonGestureHint({ hint = t('ui.a8b5fe8641') }: { hint?: string }) {
  const [tap, hold] = hint.split(' · ')
  const [open, setOpen] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const leave = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setOpen(false), 180)
  }
  return <Popover open={open} onOpenChange={next => { clearTimeout(timer.current); setOpen(next) }}>
    <PopoverTrigger className="icon-btn comparison-info" aria-label={hint}
      onPointerEnter={event => {
        if (event.pointerType !== 'mouse') return
        clearTimeout(timer.current)
        timer.current = setTimeout(() => setOpen(true), 350)
      }}
      onPointerLeave={event => { if (event.pointerType === 'mouse') leave() }}
      onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setOpen(true) }}
      onBlur={() => setOpen(false)}>
      <Info size={16} aria-hidden="true" />
    </PopoverTrigger>
    <PopoverContent role="tooltip" style={{zIndex:10002}} className="grid gap-2 w-fit max-w-[85vw] p-3 text-xs bg-[var(--sheet)] text-[var(--ink)] border-[var(--line)]"
      onOpenAutoFocus={event => event.preventDefault()} onCloseAutoFocus={event => event.preventDefault()}
      onPointerEnter={() => clearTimeout(timer.current)} onPointerLeave={leave}>
      <span className="inline-flex items-center gap-1"><Tap size={15} aria-hidden="true" />{tap}</span>
      <span className="inline-flex items-center gap-1"><Hold size={15} aria-hidden="true" />{hold}</span>
    </PopoverContent>
  </Popover>
}
