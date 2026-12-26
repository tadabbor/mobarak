import { useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'

type Mode = 'idle' | 'folded' | 'bar'
const edgeKey = 'mubarak.recitation.edge'
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function primary(node: HTMLElement) {
  return node.querySelector<HTMLElement>('.recitation-play, .recitation-launch .recitation-toggle')
}

export function useRecitationMotion(mode: Mode) {
  const panel = useRef<HTMLDivElement>(null)
  const origin = useRef<DOMRect | null>(null)
  const [right, setRight] = useState(() => {
    try { return localStorage.getItem(edgeKey) === 'right' } catch { return false }
  })

  // Measure before the dock reserves a row and moves the word sheet.
  function transition(action: () => void) {
    return () => {
      origin.current = panel.current ? primary(panel.current)?.getBoundingClientRect() ?? null : null
      action()
    }
  }

  useLayoutEffect(() => {
    const from = origin.current
    origin.current = null
    const node = panel.current
    const button = node && primary(node)
    if (!from?.width || !node || !button) return
    button.focus({preventScroll:true})
    if (reduced()) return
    const to = button.getBoundingClientRect()
    if (!to.width) return
    const dx = from.x - to.x + (from.width - to.width) / 2
    const dy = from.y - to.y + (from.height - to.height) / 2
    const moving = mode === 'folded' ? node : button
    // Keep the glass visible during lift-off, then fill it as the track opens.
    const tint = mode === 'bar' ? button.animate([
      {backgroundColor:'color-mix(in srgb, var(--sheet) 30%, transparent)', color:'var(--ink)', boxShadow:'inset 0 1px 3px #fff5, 0 3px 12px #0001'},
      {backgroundColor:'var(--ink)', color:'var(--paper)', boxShadow:'none'},
    ], {duration:185, easing:'ease-out'}) : null
    const animation = moving.animate([
      {transform:`translate(${dx}px,${dy}px) scale(${from.width / to.width})`},
      {transform:`translate(${dx * .38}px,${dy * .38 - 12}px) scale(1.09,.94)`, offset:.46},
      {transform:'translate(0,0) scale(.96,1.04)', offset:.82},
      {transform:'none'},
    ], {duration:420, easing:'cubic-bezier(.32,.23,.26,1)'})
    return () => { animation.cancel(); tint?.cancel() }
  }, [mode])

  const drag = useRef<{id:number; x:number; start:number; moved:boolean} | null>(null)
  const suppress = useRef(false)
  function snap(node: HTMLElement, next: boolean) {
    const from = node.getBoundingClientRect().left
    node.style.removeProperty('translate')
    node.removeAttribute('data-dragging')
    node.dataset.edge = next ? 'right' : 'left'
    setRight(next)
    try { localStorage.setItem(edgeKey, node.dataset.edge) } catch { /* session only */ }
    const distance = from - node.getBoundingClientRect().left
    if (distance && !reduced()) node.animate([{translate:distance+'px'}, {translate:'0px'}],
      {duration:265, easing:'cubic-bezier(.22,1.16,.5,1)'})
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current
    if (gesture?.id !== event.pointerId) return
    drag.current = null
    const node = event.currentTarget
    const cancelled = event.type !== 'pointerup'
    const held = event.timeStamp - gesture.start >= 550
    suppress.current = cancelled || gesture.moved || held
    if (!suppress.current) return
    const box = node.getBoundingClientRect()
    snap(node, cancelled ? right : gesture.moved ? box.left + box.width/2 > innerWidth/2 : !right)
  }

  const handles = {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (!event.isPrimary || event.button !== 0) return
      suppress.current = false
      drag.current = {id:event.pointerId, x:event.clientX, start:event.timeStamp, moved:false}
      event.currentTarget.querySelector('button')?.setPointerCapture(event.pointerId)
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const gesture = drag.current
      if (gesture?.id !== event.pointerId) return
      const dx = event.clientX - gesture.x
      if (!gesture.moved && Math.abs(dx) < 8) return
      gesture.moved = true
      const node = event.currentTarget
      const travel = Math.max(0, innerWidth - node.offsetWidth - 28)
      node.dataset.dragging = ''
      node.style.translate = Math.max(right ? -travel : 0, Math.min(right ? 0 : travel, dx))+'px'
    },
    onPointerUp: finish,
    onPointerCancel: finish,
    onLostPointerCapture: finish,
    onClickCapture(event: MouseEvent) {
      if (event.detail && suppress.current) event.stopPropagation()
    },
    onContextMenu(event: MouseEvent) { event.preventDefault() },
    onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      event.stopPropagation()
      snap(event.currentTarget, event.key === 'ArrowRight')
    },
  }
  const edge: 'left' | 'right' = right ? 'right' : 'left'
  return {panel, transition, handles, edge} as const
}
