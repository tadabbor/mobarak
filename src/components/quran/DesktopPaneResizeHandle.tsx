'use client'

import { useRef } from 'react'

type Props = { edge: 'start' | 'end'; width: number; onResize: (width: number) => void }

export const minDesktopPaneWidth = 240
export const maxDesktopPaneWidth = 420

const clampWidth = (width: number) => Math.min(maxDesktopPaneWidth, Math.max(minDesktopPaneWidth, width))

/** Shared desktop splitter. It stores a bounded width and updates the reader layout atomically. */
export default function DesktopPaneResizeHandle({ edge, width, onResize }: Props) {
  const drag = useRef<{ x: number; width: number } | null>(null)
  const finish = () => { drag.current = null; document.body.classList.remove('desktop-pane-resizing') }
  return <div className={`desktop-pane-resize-handle desktop-pane-resize-${edge}`} role="separator" aria-orientation="vertical" aria-valuemin={minDesktopPaneWidth} aria-valuemax={maxDesktopPaneWidth} aria-valuenow={width} tabIndex={0}
    onPointerDown={event => {
      if (event.button !== 0) return
      drag.current = { x: event.clientX, width }
      event.currentTarget.setPointerCapture(event.pointerId)
      document.body.classList.add('desktop-pane-resizing')
    }}
    onPointerMove={event => {
      const state = drag.current
      if (!state) return
      const sign = edge === 'start' ? -1 : 1
      onResize(clampWidth(Math.round(state.width + (event.clientX - state.x) * sign)))
    }}
    onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
    onKeyDown={event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return
      event.preventDefault()
      event.stopPropagation()
      const sign = edge === 'start' ? -1 : 1
      const next = event.key === 'Home' ? minDesktopPaneWidth : event.key === 'End' ? maxDesktopPaneWidth : clampWidth(width + (event.key === 'ArrowRight' ? 16 : -16) * sign)
      onResize(next)
    }} />
}
