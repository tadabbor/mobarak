import { BISMILLAH } from './branding'
import { quranDisplayText } from './quran-display'
import { quranCopyText, verseRanges } from './verse-copy'
import type { Verse } from './quran'

// Use the reader behind the dialog, even if a different surah is picked in it.
function visibleReader() {
  const surfaces = document.querySelectorAll<HTMLElement>('[data-reading-scroll] [data-quran-copy-surface]')
  return Array.from(surfaces).find(surface => {
    const rect = surface.getBoundingClientRect()
    return rect.width && rect.bottom > 0 && rect.top < innerHeight && rect.left < innerWidth && rect.right > 0
  })
}

// Keep the template's literal text, references, translations and gap separators.
// Restore the display glyphs only where the formatter emitted a numbered verse.
function imageRuns(text: string, verses: Verse[]) {
  const bodies = new Map(verses.map(v => [verseRanges([v.n]), v.w.map(w => w.t).join(' ')]))
  const runs: {text:string; marker?:boolean; arabic?:boolean}[] = []
  let start = 0
  for (const match of text.matchAll(/ \((\p{Nd}+)\)/gu)) {
    const raw = bodies.get(match[1])
    if (!raw) continue
    const copy = quranCopyText(raw)
    if (!text.endsWith(copy, match.index)) continue
    runs.push({text:text.slice(start,match.index-copy.length)}, {text:quranDisplayText(raw),arabic:true}, {text:match[1],marker:true})
    start = match.index + match[0].length
  }
  runs.push({text:text.slice(start)})
  return runs
}

export async function verseImage(text:string, verses:Verse[]):Promise<Blob> {
  const surface = visibleReader()
  const source = surface?.querySelector<HTMLElement>('.quran-word') ?? surface ?? document.querySelector<HTMLElement>('.verse-share-verse')
  if (!source) throw new Error('Reader unavailable')
  const style = getComputedStyle(source)
  const size = parseFloat(style.fontSize)
  const uiFont = getComputedStyle(document.body).fontFamily
  const width = Math.round(surface?.getBoundingClientRect().width || Math.min(640,innerWidth-32))
  const padding = Math.ceil(size*.85)
  const layout = document.createElement('div')
  layout.dir = 'rtl'
  layout.setAttribute('aria-hidden','true')
  Object.assign(layout.style, {
    position:'fixed', top:'0', left:'0', visibility:'hidden', pointerEvents:'none',
    width:width+'px', fontFamily:style.fontFamily, fontSize:style.fontSize,
    lineHeight:style.lineHeight, fontWeight:style.fontWeight, textAlign:'justify', whiteSpace:'pre-wrap',
  })
  // Let the browser wrap and justify the words and resolve mixed RTL/LTR text.
  const pieces: {node:HTMLElement; marker:boolean; text:string}[] = []
  const opening = quranCopyText(BISMILLAH)
  for (const run of imageRuns(text,verses)) {
    const parts = run.arabic || run.marker ? [run.text] : run.text.split(opening)
    parts.forEach((part,index) => {
      if (index) append(quranDisplayText(BISMILLAH),true,false)
      append(part,!!run.arabic,!!run.marker)
    })
  }
  function append(value:string,arabic:boolean,number:boolean) {
    for (const token of value.split(/(\s+)/u)) {
      if (!token) continue
      if (/^\s/u.test(token)) { layout.append(token); continue }
      const node = document.createElement('span')
      if (number) {
        node.className = 'ayah-marker'
        node.style.marginInline = '.45em'
      } else {
        node.textContent = token
        if (!arabic) {
          node.style.fontFamily = uiFont
          node.style.fontSize = Math.max(13,Math.round(size*.72))+'px'
        }
        node.style.display = 'inline-block'
        node.style.whiteSpace = 'nowrap'
      }
      layout.append(node)
      pieces.push({node, marker:number, text:token})
    }
  }
  document.body.append(layout)
  try {
    await document.fonts.ready
    const height = layout.offsetHeight + 2*padding
    const fullWidth = Math.max(width,layout.scrollWidth) + 2*padding
    const scale = Math.min(2, 16384/height, 16384/fullWidth, Math.sqrt(15_000_000/(height*fullWidth)))
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(fullWidth*scale)
    canvas.height = Math.ceil(height*scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable')
    ctx.scale(scale,scale)
    ctx.fillStyle = style.getPropertyValue('--paper')
    ctx.fillRect(0,0,fullWidth,height)
    const origin = layout.getBoundingClientRect()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.direction = 'rtl'
    for (const {node,marker,text} of pieces) {
      const rect = node.getBoundingClientRect()
      const x = rect.left - origin.right + fullWidth - padding + rect.width/2
      const y = rect.top - origin.top + padding + rect.height/2
      const css = getComputedStyle(node)
      if (marker) {
        ctx.beginPath()
        ctx.arc(x,y,rect.width/2,0,Math.PI*2)
        ctx.fillStyle = css.backgroundColor
        ctx.fill()
        ctx.strokeStyle = css.borderColor
        ctx.stroke()
      }
      ctx.fillStyle = marker ? css.color : style.getPropertyValue('--ink')
      ctx.font = css.fontWeight+' '+css.fontSize+' '+css.fontFamily
      if (marker) {
        const metrics = ctx.measureText(text)
        ctx.fillText(text,x,y+(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2)
      } else {
        ctx.fillText(text,x,y)
      }
    }
    return await new Promise<Blob>((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG unavailable')), 'image/png'))
  } finally {
    layout.remove()
  }
}

// Safari needs write() inside the original tap. Older ClipboardItem implementations
// only accept a resolved Blob, so reuse the same PNG if the promise is rejected.
export async function deliverVerseImage(png:Promise<Blob>, name:string, title:string, share:boolean) {
  if (share) {
    const blob = await png
    try {
      const payload = {title, files:[new File([blob],name,{type:'image/png'})]}
      if (!navigator.canShare || navigator.canShare(payload)) {
        await navigator.share(payload)
        return 'shared'
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return 'cancelled'
    }
  }
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([new ClipboardItem({'image/png':share ? await png : png})])
      return 'copied'
    } catch (error) {
      if (!share && !(error instanceof Error && error.name === 'NotAllowedError')) {
        const blob = await png
        try {
          await navigator.clipboard.write([new ClipboardItem({'image/png':blob})])
          return 'copied'
        } catch { /* Offer the rendered file below. */ }
      }
    }
  }
  return 'preview'
}
