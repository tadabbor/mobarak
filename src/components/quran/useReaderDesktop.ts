'use client'

import { type RefObject, useLayoutEffect, useState, useSyncExternalStore } from 'react'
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

export function useReaderColumnAlignment(surface: RefObject<HTMLElement | null>) {
  const desktop = useReaderDesktop()
  // The flex slot bounds are the space left by the two toolbar groups.
  // Intersect it with the live text column, including pane and scrollbar widths.
  useLayoutEffect(() => {
    const slot = surface.current
    const main = slot?.closest('.reader-app')?.querySelector('.quran-main')
    if (!desktop || !slot || !main) return
    const align = () => {
      const area = slot.getBoundingClientRect()
      const column = main.querySelector('.surah-pull-content [data-quran-copy-surface], [data-continuous-mushaf] [data-quran-copy-surface]')
      const rect = (column ?? main).getBoundingClientRect()
      const inset = column ? 0 : Math.max(16, (rect.width - 688) / 2)
      const left = Math.max(0, rect.left + inset - area.left)
      const right = Math.max(0, area.right - rect.right + inset)
      if (area.width - left - right < 180) {
        slot.style.removeProperty('--field-left')
        slot.style.removeProperty('--field-right')
        return
      }
      slot.style.setProperty('--field-left', left + 'px')
      slot.style.setProperty('--field-right', right + 'px')
    }
    const resize = new ResizeObserver(align)
    resize.observe(main)
    resize.observe(slot)
    const changes = new MutationObserver(align)
    changes.observe(main, { childList: true, subtree: true })
    align()
    return () => { resize.disconnect(); changes.disconnect() }
  }, [desktop, surface])
}
