'use client'

import { useState, useSyncExternalStore } from 'react'
import { minDesktopPaneWidth, maxDesktopPaneWidth } from './DesktopPaneResizeHandle'
import { readStored, writeStored } from '@/lib/reader-storage'

const wideReaderQuery = '(min-width: 1024px)'
const isWideReader = () => window.matchMedia(wideReaderQuery).matches
function subscribeWideReader(notify: () => void) {
  const media = window.matchMedia(wideReaderQuery)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

export function useReaderDesktop() {
  return useSyncExternalStore(subscribeWideReader, isWideReader, () => false)
}

export function usePaneWidth(pane: 'navigation' | 'analysis', fallback: number) {
  const key = `mushaf.desktop-${pane}-width`
  const [width, setWidth] = useState(() => {
    const value = readStored(key, fallback)
    return Number.isFinite(value) ? Math.min(maxDesktopPaneWidth, Math.max(minDesktopPaneWidth, value)) : fallback
  })
  return [width, (next: number) => {
    setWidth(next)
    writeStored(key, next)
  }] as const
}
