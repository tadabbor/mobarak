'use client'
import { canShareOnMobile } from '@/lib/mobile-share'
import {t,uiDirection} from '@/lib/i18n'
import {BISMILLAH} from '@/lib/branding'

import { useEffect, useRef, useState } from 'react'
import { Dialog, DialogPortal, DialogOverlay, DialogTitle, DialogClose } from '@/components/ui/dialog'
import { Content as DialogContentPrimitive } from '@radix-ui/react-dialog'
import SharePicker from './SharePicker'
import { PanelTop, PanelBottom, SquarePen, CaseSensitive, CheckCheck, BookOpenCheck, ChevronDown, ChevronUp, Check, Download, ImageIcon, Link2, TextQuote, Eye, Minus, PanelsTopLeft, Plus, Share2, Copy, X } from 'lucide-react'
import type { SurahMeta, SurahData, Verse, Translator, Translations } from '@/lib/quran'
import { verseClipboard, quranCopyText, verseLinks, verseRanges } from '@/lib/verse-copy'
import { deliverVerseImage, verseImage } from '@/lib/verse-image'
import { AyahMarker } from './Ornaments'
import ShareTemplateEditor from './ShareTemplateEditor'
import { needsTranslation, DEFAULT_SHARE_TEMPLATE, saveCopySettings, useCopySettings, type CopySettings } from '@/lib/copy-settings'
import { quranDisplayText } from '@/lib/quran-display'
import ComparisonGestureHint from './ComparisonGestureHint'
import { toFa, loadTrans, loadMeta, loadSurah } from '@/lib/quran'

export async function copyText(text: string, html?: string) {
  if (html && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([new ClipboardItem({
        'text/plain': new Blob([text], {type:'text/plain'}),
        'text/html': new Blob([html], {type:'text/html'}),
      })])
      return
    } catch { /* Fall back to plain text. */ }
  }
  if (navigator.clipboard?.writeText) {
    try { await navigator.clipboard.writeText(text); return } catch { /* Older browsers may require the selection fallback. */ }
  }
  const active = document.activeElement as HTMLElement | null
  const field = document.createElement('textarea')
  field.value = text
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none'
  field.setAttribute('readonly', '')
  document.body.append(field)
  field.select()
  const copied = document.execCommand('copy')
  field.remove()
  active?.focus({ preventScroll: true })
  if (!copied) throw new Error('copy unavailable')
}

const formatIcons = {full:PanelTop, compact:PanelBottom, custom:SquarePen}
const sectionDefaults = {expanded:true, formatOpen:false, editorOpen:true, preview:true}
const sectionKey = 'mobarak.share-sections.v1'

function readSections(custom: boolean) {
  try {
    const saved = JSON.parse(localStorage.getItem(sectionKey) || '{}')
    return {
      expanded:saved.expanded !== false,
      formatOpen:saved.formatOpen === undefined ? custom : saved.formatOpen === true,
      editorOpen:saved.editorOpen !== false,
      preview:saved.preview !== false,
    }
  } catch { return sectionDefaults }
}

export default function VerseActions({ surah: original, verse, translator, wholeSurah = false }: { wholeSurah?: boolean; surah: SurahData; verse: Verse; translator: Translator }) {
  const [open, setOpen] = useState(false)
  const [surah, setSurah] = useState(original)
  const [options, setOptions] = useState<SurahMeta[]>([])
  const [loading, setLoading] = useState(false)
  const [font, setFont] = useState(19)
  const [sections,setSections] = useState(sectionDefaults)
  const {expanded,formatOpen,editorOpen,preview} = sections
  const toggleSection = (key:keyof typeof sections) => {
    const next = {...sections,[key]:!sections[key]}
    setSections(next)
    try { localStorage.setItem(sectionKey,JSON.stringify(next)) } catch { /* session only */ }
    if (key==='expanded' && next.expanded) requestAnimationFrame(() => {
      scroll.current?.querySelector('[data-verse-number][aria-pressed=true]')?.scrollIntoView({block:'center'})
    })
  }
  const request = useRef(0)
  const scroll = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const pane = scroll.current
    const content = pane?.firstElementChild
    if (!open || !pane || !content) return
    const observer = new ResizeObserver(() => {
      pane.toggleAttribute('data-overflow', content.scrollHeight > pane.clientHeight - 8)
    })
    observer.observe(pane)
    observer.observe(content)
    return () => observer.disconnect()
  }, [open])
  const resizeText = (size: number) => {
    const pane = scroll.current
    if (!pane) return
    const box = pane.getBoundingClientRect()
    const center = box.top + box.height / 2
    const current = Array.from(pane.querySelectorAll('[data-verse-number]'))
      .find(node => node.getBoundingClientRect().bottom >= center)
    setFont(Math.min(21,Math.max(13,size)))
    requestAnimationFrame(() => current?.scrollIntoView({block:'center'}))
  }
  const [selected, setSelected] = useState<number[]>([verse.n])
  const anchor = useRef<number | null>(verse.n)
  const initialVerse = useRef<HTMLSpanElement>(null)
  const hold = useRef<{timer: number; x: number; y: number} | null>(null)
  const pinch = useRef<{distance:number; size:number} | null>(null)
  const distance = (points: React.TouchList) => Math.hypot(points[0].clientX-points[1].clientX, points[0].clientY-points[1].clientY)
  const consumed = useRef(false)
  const cancelHold = () => {
    if (hold.current) window.clearTimeout(hold.current.timer)
    hold.current = null
  }
  useEffect(() => cancelHold, [open, expanded])
  const startHold = (n:number, x:number, y:number, fromList=false) => {
    cancelHold()
    consumed.current = false
    hold.current = {x, y, timer:window.setTimeout(() => {
      consumed.current = true
      toggle(n, true, fromList)
      hold.current = null
    }, 420)}
  }
  const moveHold = (x:number,y:number) => {
    const point = hold.current
    if (point && Math.hypot(point.x-x, point.y-y) > 12) cancelHold()
  }
  const toggle = (n: number, range: boolean, fromList=false) => {
    if (fromList) scroll.current?.querySelector(`[data-verse-number="${n}"]`)?.scrollIntoView({block:'center'})
    const start = range ? anchor.current ?? n : n
    anchor.current = n
    setSelected(previous => {
      const next = new Set(previous)
      const remove = next.has(n)
      for (let i = Math.min(start,n); i <= Math.max(start,n); i++) {
        if (remove) next.delete(i)
        else next.add(i)
      }
      return [...next]
    })
    setStatus('')
  }
  const [draft, setDraft] = useState<CopySettings | null>(null)
  const [bismillah, setBismillah] = useState(false)
  const [translations, setTranslations] = useState<Translations | null>(null)
  const [imageFile,setImageFile] = useState<{url:string;name:string} | null>(null)
  useEffect(() => {
    if (imageFile) return () => URL.revokeObjectURL(imageFile.url)
  }, [imageFile])
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [failed, setFailed] = useState(false)
  const stored = useCopySettings()
  const copySettings = draft ?? stored
  const update = (settings: CopySettings) => {
    setDraft(settings)
    saveCopySettings(settings)
    setStatus('')
  }
  const formatLabels = {full:t('copy.sourceFirst'), compact:t('copy.sourceLast'), custom:t('copy.formatCustom')}
  const custom = copySettings.format === 'custom'
  const template = copySettings.shareTemplate ?? DEFAULT_SHARE_TEMPLATE
  const selection = new Set(selected)
  const chosen = surah.v.filter(v => selection.has(v.n))
  const address = verseRanges(chosen.map(v => v.n))
  const separateOpening = ![1,9].includes(surah.n)
  const summary = [bismillah && t('copy.token.basmala'), address].filter(Boolean).join('، ') || '—'
  const reference = t("ui.0d7cba2b23",{p0:(surah.fa),p1:(chosen.length === 1 ? t("ui.1723d54443") : t("ui.d83f4af983")),p2:summary})
  const hasSelection = chosen.length > 0 || bismillah
  const bulkLabel = t(hasSelection ? 'copy.clearAll' : 'copy.selectAll')
  const toggleAll = () => {
    setSelected(hasSelection ? [] : surah.v.map(v=>v.n))
    setBismillah(false)
    anchor.current = null
    setStatus('')
  }
  const includeTranslation = needsTranslation(copySettings)
  const verseEvents = (n:number, fromList=false): React.HTMLAttributes<HTMLElement> => ({
    onContextMenu:e=>e.preventDefault(),
    onPointerDown:e=>{
      if (e.pointerType !== 'touch' && e.button===0) startHold(n,e.clientX,e.clientY,fromList)
    },
    onPointerMove:e=>moveHold(e.clientX,e.clientY),
    onPointerLeave:e=>{if(e.pointerType!=='touch')cancelHold()},
    onPointerCancel:e=>{if(e.pointerType!=='touch')cancelHold()},
    onPointerUp:cancelHold,
    onTouchStart:e=>{
      if(e.touches.length===1) startHold(n,e.touches[0].clientX,e.touches[0].clientY,fromList)
      else cancelHold()
    },
    onTouchMove:e=>{if(e.touches.length)moveHold(e.touches[0].clientX,e.touches[0].clientY)},
    onTouchEnd:cancelHold,
    onTouchCancel:cancelHold,
    onClick:e=>{
      if (!consumed.current || !e.detail) toggle(n,e.shiftKey,fromList)
      consumed.current=false
    }
  })
  const format = (verses: Verse[]) => verseClipboard(verses.map(v => ({
    surah: surah.n, name: surah.fa, ayah: v.n, text: v.w.map(w => w.t).join(' '),
    translation: includeTranslation ? translations?.[String(v.n)]?.[translator] : undefined,
  })), bismillah ? BISMILLAH : undefined, copySettings)
  const {text, html, parts} = !chosen.length && bismillah ? {text:quranCopyText(BISMILLAH), html:undefined, parts:undefined} : format(chosen)
  const canShare = typeof navigator !== 'undefined' && canShareOnMobile()
  const ActionIcon = canShare ? Share2 : Copy
  const actionLabel = canShare ? t(wholeSurah ? 'surah.share' : 'ui.f23b76eb4e') : t('ui.5573893bf6')
  const actions = [
    {key:'text', label:t('ui.0f4147fe60'), Icon:TextQuote},
    {key:'link', label:t('search.linkShort'), Icon:Link2},
    {key:'image', label:t('copy.image'), Icon:ImageIcon},
  ] as const
  const copied = actions.some(action => action.key === status)
  const ready = !!text.trim() && !loading && (chosen.length > 0 || bismillah) && (!includeTranslation || chosen.every(v => translations?.[String(v.n)]?.[translator]))
  useEffect(() => {
    if (!status) return
    const timeout = window.setTimeout(() => setStatus(''), 2000)
    return () => window.clearTimeout(timeout)
  }, [status])
  const readTranslation = (n: number, id: number) => {
    setFailed(false)
    setTranslations(null)
    loadTrans(n, translator).then(data => {
      if (request.current === id) setTranslations(data)
    }).catch(() => { if (request.current === id) setFailed(true) })
  }
  const changeSurah = async (n: number) => {
    const id = ++request.current
    setLoading(true)
    setStatus('')
    try {
      const next = await loadSurah(n)
      if (request.current !== id) return
      setBismillah(false)
      setSurah(next)
      anchor.current = 1
      setSelected([1])
      scroll.current?.scrollTo(0, 0)
      readTranslation(n, id)
    } catch {
      if (request.current === id) {
        setStatus(t('ui.0f59a42726'))
        readTranslation(surah.n, id)
      }
    } finally {
      if (request.current === id) setLoading(false)
    }
  }
  const send = async (kind: typeof actions[number]['key']) => {
    setBusy(true)
    setStatus('')
    try {
      if (kind === 'image') {
        const name = 'mobarak-'+surah.n+'.png'
        const png = verseImage(text,chosen)
        const result = await deliverVerseImage(png,name,reference,canShare)
        if (result === 'copied') setStatus(kind)
        if (result === 'preview') setImageFile({name,url:URL.createObjectURL(await png)})
        return
      }
      const value = kind === 'link' ? verseLinks(surah.n,chosen.map(v => v.n)) : text
      if (canShare) {
        const payload: ShareData = kind === 'link' && chosen.length === 1 ? {url:value} : {text:value}
        payload.title = reference
        if (!navigator.canShare || navigator.canShare(payload)) {
          try {
            await navigator.share(payload)
            return
          } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') return
          }
        }
      }
      await copyText(value, kind === 'text' ? html : undefined)
      setStatus(kind)
    } catch {
      setStatus(kind === 'image' ? t('copy.image')+' · '+t('ui.be9b8b4f2b') : t('ui.fe0cbd12e3'))
    } finally {
      setBusy(false)
    }
  }
  const begin = () => {
    setSections(readSections(stored.format === 'custom'))
    setBismillah(false)
    setSurah(original)
    setLoading(false)
    loadMeta().then(meta => setOptions(meta.surahs)).catch(() => setStatus(t('ui.0f59a42726')))
    setSelected(wholeSurah ? original.v.map(v => v.n) : [verse.n])
    anchor.current = verse.n
    consumed.current = false
    setDraft(null)
    setStatus('')
    setOpen(true)
    readTranslation(original.n, ++request.current)
  }
  return <Dialog open={open} onOpenChange={setOpen}>
    <button className="icon-btn sm" aria-label={actionLabel} title={actionLabel} onClick={begin}><ActionIcon size={18} /></button>
    {open && <DialogPortal>
      <DialogOverlay style={{ zIndex: 10000 }} />
      <DialogContentPrimitive dir={uiDirection()} aria-describedby={undefined}
        onOpenAutoFocus={event => {
          if (!expanded) return
          event.preventDefault()
          initialVerse.current?.focus({preventScroll:true})
          initialVerse.current?.scrollIntoView({block:'center'})
        }} className="verse-share-dialog">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="font-bold">{t(canShare ? "ui.f910f3eee6" : "ui.5573893bf6")}</DialogTitle>
          <DialogClose className="icon-btn" aria-label={t("ui.8911c7385c")}><X size={20} /></DialogClose>
        </div>
        <button type="button" className="verse-share-heading" aria-expanded={expanded} onClick={() => toggleSection('expanded')}>
          <BookOpenCheck size={17} aria-hidden />
          <span className="truncate">{t('copy.choose')}{!expanded && <span className="verse-share-current">: {surah.fa} {summary}</span>}</span>
          <ChevronDown size={17} aria-hidden />
        </button>
        <div hidden={!expanded} className="verse-share-selection">
        <div className="verse-share-range">
          <SharePicker label={t('surah.tab')} value={toFa(surah.n)+'. '+surah.fa} disabled={loading}>
            {(options.length ? options : [surah]).map(item =>
              <button type="button" key={item.n} aria-pressed={item.n===surah.n}
                onClick={()=>{if(item.n!==surah.n) changeSurah(item.n)}}>{toFa(item.n)}. {item.fa}</button>)}
          </SharePicker>
          <SharePicker label={t('ui.d83f4af983')} value={address || '—'} disabled={loading} multiple
            action={<button type="button" className="share-bulk" disabled={loading} aria-label={bulkLabel} title={bulkLabel} onClick={toggleAll}>
              {hasSelection ? <X size={16}/> : <CheckCheck size={18}/>}
            </button>}>
            {surah.v.map(v=><button type="button" key={v.n} aria-pressed={selection.has(v.n)}
              {...verseEvents(v.n,true)}>{toFa(v.n)}</button>)}
          </SharePicker>
          <ComparisonGestureHint hint={t('copy.gestures')} />
        </div>
        <div className="verse-share-reader">
        <div ref={scroll} className="verse-share-scroll nice-scroll" style={{fontSize:font}} dir="rtl" inert={loading || undefined}
          onTouchStart={e => {
            e.stopPropagation()
            const points = e.touches
            if (points.length > 1) {
              cancelHold()
              consumed.current = true
              pinch.current = {distance:Math.max(1,distance(points)),size:font}
              return
            }
          }}
          onTouchMove={e => {
            e.stopPropagation()
            const points = e.touches
            if (points.length >= 2 && pinch.current) {
              const next = Math.round(pinch.current.size * distance(points) / pinch.current.distance)
              if (next !== font) resizeText(next)
            } else if (points.length) moveHold(points[0].clientX,points[0].clientY)
          }}
          onTouchEnd={() => {cancelHold(); pinch.current = null}}
          onTouchCancel={() => {cancelHold(); pinch.current = null}}>
          <div>
          {separateOpening && <div className="text-center"><button type="button" lang="ar" className="verse-share-verse font-quran"
            aria-pressed={bismillah} onClick={() => {setBismillah(!bismillah); setStatus('')}}>{quranDisplayText(BISMILLAH)}</button></div>}
          {surah.v.map(v => <span key={surah.n + ":" + v.n} ref={v.n === verse.n ? initialVerse : undefined}
            role="button" tabIndex={0} aria-pressed={selection.has(v.n)} data-verse-number={v.n}
            className="verse-share-verse font-quran" {...verseEvents(v.n)}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                if (!e.repeat) toggle(v.n, e.shiftKey)
              }
            }}>
            <span className="font-quran" lang="ar">{v.w.map(w => quranDisplayText(w.t)).join(' ')}</span>
            <AyahMarker n={v.n} /><span className="sr-only"> {surah.fa} {toFa(v.n)}</span>
          </span>)}
          </div>
        </div>
          <div className="verse-share-zoom" dir="ltr">
            <button type="button" className="icon-btn sm" aria-label={t('ui.8b885c6faa')} disabled={font >= 21} onClick={() => resizeText(font+2)}><Plus size={22} strokeWidth={2.5}/></button>
            <CaseSensitive size={15} aria-hidden />
            <button type="button" className="icon-btn sm" aria-label={t('ui.2e81f56c3d')} disabled={font <= 13} onClick={() => resizeText(font-2)}><Minus size={22} strokeWidth={2.5}/></button>
        </div>
          </div>
        </div>
        <details className="verse-share-format" open={formatOpen}>
          <summary onClick={e=>{e.preventDefault();toggleSection('formatOpen')}}>
            <PanelsTopLeft size={17} aria-hidden />
            <span>{t('copy.output')}{!formatOpen && <span className="verse-share-current">: {formatLabels[copySettings.format]}</span>}</span>
            <ChevronDown size={17} aria-hidden />
          </summary>
          <div className="reader-display-modes" role="group" aria-label={t('copy.formatLabel')}>
            {(['full','compact','custom'] as const).map(format => {
              const Icon = formatIcons[format]
              return <button key={format} type="button" aria-pressed={copySettings.format === format}
                aria-expanded={format === 'custom' && custom ? editorOpen : undefined}
                onClick={() => custom && format === 'custom' ? toggleSection('editorOpen') : update({...copySettings, format})}>
                <Icon size={15} aria-hidden />{formatLabels[format]}
                {format === 'custom' && custom && (editorOpen ? <ChevronUp size={14} aria-hidden /> : <ChevronDown size={14} aria-hidden />)}
              </button>
            })}
          </div>
          {custom && editorOpen && <ShareTemplateEditor value={template} onChange={shareTemplate => update({...copySettings, shareTemplate})} />}
        </details>
        <details className="verse-share-preview" open={preview}>
          <summary onClick={e=>{e.preventDefault();toggleSection('preview')}}><Eye size={17} aria-hidden />{t('copy.preview')}<ChevronDown size={17} aria-hidden /></summary>
          {preview && <p className="nice-scroll" dir="auto">{!chosen.length ? text || t('ui.5951f88986')
            : !text.trim() && !includeTranslation ? '—' : !ready && includeTranslation ? failed ? t('ui.4468be1c43') : t('ui.bcd4159e9d')
            : parts ? parts.map((part,i) => typeof part === 'string' ? part :
              <a key={i} href={part.href} target="_blank" rel="noopener noreferrer" style={{textDecoration:'underline'}}>{part.label}</a>) : text}</p>}
        </details>
        <div className="verse-share-footer">
          <div className="verse-share-actions" aria-busy={busy}>
            {actions.map(({key,label,Icon}) =>
              <button key={key} type="button" aria-label={label} data-done={status === key}
                disabled={busy || (key === 'link' ? loading || !chosen.length : !ready)}
                onClick={() => send(key)}>
                {status === key ? <Check size={18} /> : <Icon size={18} />}{label}
              </button>)}
          </div>
          <div role="status" className={copied ? 'sr-only' : 'verse-share-error'}>
            {copied ? t('ui.2d3a29b875') : status}
          </div>
        </div>
        {imageFile && <Dialog open onOpenChange={show => { if (!show) setImageFile(null) }}>
          <DialogPortal>
            <DialogOverlay style={{zIndex:10002}} />
            <DialogContentPrimitive className="verse-share-dialog verse-image-preview" dir={uiDirection()} aria-describedby={undefined}>
              <div className="flex items-center justify-between">
                <DialogTitle>{t('copy.image')}</DialogTitle>
                <DialogClose className="icon-btn" aria-label={t('ui.313cbecb4d')}><X size={20} /></DialogClose>
              </div>
              <div className="nice-scroll">
                {/* A local blob URL also allows native long-press saving. */}
                <img src={imageFile.url} alt={reference} />
              </div>
              <a href={imageFile.url} download={imageFile.name}><Download size={18}/>{t('copy.saveImage')}</a>
            </DialogContentPrimitive>
          </DialogPortal>
        </Dialog>}
      </DialogContentPrimitive>
    </DialogPortal>}
  </Dialog>
}
