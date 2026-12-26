'use client'

import { ChevronLeft, ChevronRight, Play } from 'lucide-react'
import { t } from '@/lib/i18n'
import type { RecitationTransportStatus } from './RecitationPlayer'

/** One entry point in the bottom dock, also used to fold the open player. */
export default function AudioToolbarButton({ status, expanded, edge, onOpen, onFold }: {
  status: RecitationTransportStatus
  expanded: boolean
  edge: 'left' | 'right'
  onOpen: () => void
  onFold: () => void
}) {
  const idle = status === 'idle'
  const towardLeft = expanded ? edge === 'left' : edge === 'right'
  const Arrow = towardLeft ? ChevronLeft : ChevronRight
  const label = idle ? t('ui.facfd50c31')
    : expanded ? t('ui.feabb65c6a') : status === 'playing' ? t('ui.7851ddb1df') : t('ui.f432f383bf')
  return (
    <button type="button" className="recitation-toggle" aria-label={label} title={label}
      aria-expanded={expanded}
      onClick={expanded ? onFold : onOpen}>
      {idle ? <Play size={23} fill="currentColor" /> : <Arrow size={21} />}
    </button>
  )
}
