'use client'

import { ChevronDown, ChevronUp, Play } from 'lucide-react'
import { t } from '@/lib/i18n'
import type { RecitationTransportStatus } from './RecitationPlayer'

/** One entry point in the bottom dock, also used to fold the open player. */
export default function AudioToolbarButton({ status, expanded, onOpen, onFold }: {
  status: RecitationTransportStatus
  expanded: boolean
  onOpen: () => void
  onFold: () => void
}) {
  const idle = status === 'idle'
  const label = idle ? t('ui.facfd50c31')
    : expanded ? t('ui.feabb65c6a') : status === 'playing' ? t('ui.7851ddb1df') : t('ui.f432f383bf')
  return (
    <button type="button" className="recitation-toggle" aria-label={label} title={label}
      aria-expanded={expanded}
      onClick={expanded ? onFold : onOpen}>
      {idle ? <Play size={23} fill="currentColor" /> : expanded ? <ChevronDown size={21} /> : <ChevronUp size={21} />}
    </button>
  )
}
