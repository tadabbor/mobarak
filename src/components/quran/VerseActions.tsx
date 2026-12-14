'use client'
import {translationDirection,translationLanguage} from '@/lib/translations'
import {t,uiDirection} from '@/lib/i18n'
import {BISMILLAH} from '@/lib/branding'

import { useEffect, useRef, useState } from 'react'
import { Dialog, DialogPortal, DialogOverlay, DialogTitle, DialogClose } from '@/components/ui/dialog'
import { Content as DialogContentPrimitive } from '@radix-ui/react-dialog'
import { BookOpenCheck, ChevronDown, Copy, Eye, Minus, PanelsTopLeft, Plus, Share2, X } from 'lucide-react'
import type { SurahMeta, SurahData, Verse, Translator, Translations } from '@/lib/quran'
import { formatVerseCopy } from '@/lib/verse-copy'
import { AyahMarker } from './Ornaments'
import ShareTemplateEditor from './ShareTemplateEditor'
import { DEFAULT_SHARE_TEMPLATE, saveCopySettings, useCopySettings, type CopySettings } from '@/lib/copy-settings'
import { quranDisplayText } from '@/lib/quran-display'
import ComparisonGestureHint from './ComparisonGestureHint'
import { toFa, loadTrans, loadMeta, loadSurah } from '@/lib/quran'

export async function copyText(text: string) {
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

export default function VerseActions({ surah: original, verse, translator, wholeSurah = false }: { wholeSurah?: boolean; surah: SurahData; verse: Verse; translator: Translator }) {
  const [open, setOpen] = useState(false)
  const [surah, setSurah] = useState(original)
  const [options, setOptions] = useState<SurahMeta[]>([])
  const [loading, setLoading] = useState(false)
  const [font, setFont] = useState(19)
  const [preview, setPreview] = useState(false)
  const request = useRef(0)
  const scroll = useRef<HTMLDivElement>(null)
  const resizeText = (size: number) => {
    const pane = scroll.current
    if (!pane) return
    const box = pane.getBoundingClientRect()
    const center = box.top + box.height / 2
    const current = Array.from(pane.querySelectorAll('[data-verse-number]'))
      .find(node => node.getBoundingClientRect().bottom >= center)
    setFont(size)
    requestAnimationFrame(() => current?.scrollIntoView({block:'center'}))
  }
  const [selected, setSelected] = useState<number[]>([verse.n])
  const anchor = useRef(verse.n)
  const initialVerse = useRef<HTMLSpanElement>(null)
  const hold = useRef<{timer: number; x: number; y: number} | null>(null)
  const consumed = useRef(false)
  const cancelHold = () => {
    if (hold.current) window.clearTimeout(hold.current.timer)
    hold.current = null
  }
  useEffect(() => cancelHold, [open])
  const toggle = (n: number, range: boolean) => {
    const start = range ? anchor.current : n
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
  const [formatOpen, setFormatOpen] = useState(false)
  const [draft, setDraft] = useState<CopySettings | null>(null)
  const [bismillah, setBismillah] = useState(false)
  const [translations, setTranslations] = useState<Translations | null>(null)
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
  const reference = t("ui.0d7cba2b23",{p0:(surah.fa),p1:(chosen.length === 1 ? t("ui.1723d54443") : t("ui.d83f4af983")),p2:(chosen.map(v => toFa(v.n)).join('، '))})
  const includeTranslation = custom ? template.includes('{translation}') : !!copySettings.withTranslation
  const first = chosen[0]?.n
  const last = chosen.at(-1)?.n
  const selectRange = (edge: 'start' | 'end', n: number) => {
    const from = edge === 'start' ? n : Math.min(first ?? n, n)
    const to = edge === 'end' ? n : Math.max(last ?? n, n)
    anchor.current = n
    setSelected(surah.v.slice(from - 1, to).map(v => v.n))
    setStatus('')
    scroll.current?.querySelector(`[data-verse-number="${n}"]`)?.scrollIntoView({block:'center'})
  }
  const format = (verses: Verse[]) => formatVerseCopy(verses.map(v => ({
    surah: surah.n, name: surah.fa, ayah: v.n, text: v.w.map(w => w.t).join(' '),
    translation: includeTranslation ? translations?.[String(v.n)]?.[translator] : undefined,
  })), bismillah ? BISMILLAH : undefined, copySettings, custom ? template : undefined)
  const text = format(chosen)
  const canShare = open && typeof navigator.share === 'function' &&
    (!navigator.canShare || navigator.canShare({ title: reference, text }))
  const ready = !!text.trim() && !loading && chosen.length > 0 && (!includeTranslation || chosen.every(v => translations?.[String(v.n)]?.[translator]))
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
  const copy = async (value: string) => {
    try { await copyText(value); setStatus(t("ui.2d3a29b875")) } catch { setStatus(t("ui.fe0cbd12e3")) }
  }
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: reference, text }); return }
      catch (error) { if (error instanceof Error && error.name === 'AbortError') return }
    }
    await copy(text)
  }
  const begin = () => {
    setSurah(original)
    setLoading(false)
    setPreview(false)
    loadMeta().then(meta => setOptions(meta.surahs)).catch(() => setStatus(t('ui.0f59a42726')))
    setSelected(wholeSurah ? original.v.map(v => v.n) : [verse.n])
    anchor.current = verse.n
    consumed.current = false
    setDraft(null)
    setFormatOpen(false)
    setStatus('')
    setOpen(true)
    readTranslation(original.n, ++request.current)
  }
  return <Dialog open={open} onOpenChange={setOpen}>
    <button className="icon-btn sm" aria-label={t(wholeSurah ? "surah.share" : "ui.f23b76eb4e")} title={t(wholeSurah ? "surah.share" : "ui.f23b76eb4e")} onClick={begin}><Share2 size={18} /></button>
    {open && <DialogPortal>
      <DialogOverlay style={{ zIndex: 10000 }} />
      <DialogContentPrimitive dir={uiDirection()} aria-describedby={undefined}
        onOpenAutoFocus={event => {
          event.preventDefault()
          initialVerse.current?.focus({preventScroll:true})
          initialVerse.current?.scrollIntoView({block:'center'})
        }} className="verse-share-dialog">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="font-bold">{t("ui.a0fd1de31c")}</DialogTitle>
          <DialogClose className="icon-btn" aria-label={t("ui.8911c7385c")}><X size={20} /></DialogClose>
        </div>
        <div className="verse-share-heading">
          <BookOpenCheck size={17} aria-hidden /><h3>{t('copy.choose')}</h3>
          <ComparisonGestureHint hint={t('copy.gestures')} />
        </div>
        <div className="verse-share-range">
          <label>{t('surah.tab')}
            <select value={surah.n} disabled={loading} onChange={e => changeSurah(Number(e.target.value))}>
              {(options.length ? options : [surah]).map(item => <option key={item.n} value={item.n}>{toFa(item.n)}. {item.fa}</option>)}
            </select>
          </label>
          {(['start','end'] as const).map(edge => <label key={edge}>{t(edge === 'start' ? 'ui.b8efcc0229' : 'ui.d754a5658e')}
            <select disabled={loading} value={(edge === 'start' ? first : last) ?? ''} onChange={e => selectRange(edge, Number(e.target.value))}>
              {!chosen.length && <option value="" disabled>—</option>}
              {surah.v.map(v => <option key={v.n} value={v.n}>{toFa(v.n)}</option>)}
            </select>
          </label>)}
        </div>
        {first && last && chosen.length < last-first+1 && <small className="truncate">{chosen.map(v => toFa(v.n)).join('، ')}</small>}
        <div className="verse-share-reader">
        <div ref={scroll} className="verse-share-scroll nice-scroll" style={{fontSize:font}} dir="rtl" inert={loading || undefined}>
          {surah.v.map(v => <span key={surah.n + ":" + v.n} ref={v.n === verse.n ? initialVerse : undefined}
            role="button" tabIndex={0} aria-pressed={selection.has(v.n)} data-verse-number={v.n}
            className="verse-share-verse font-quran" onContextMenu={e => e.preventDefault()}
            onPointerDown={e => {
              cancelHold()
              consumed.current = false
              if (!e.isPrimary || e.button !== 0) return
              hold.current = {x:e.clientX, y:e.clientY, timer:window.setTimeout(() => {
                consumed.current = true
                toggle(v.n, true)
                hold.current = null
              }, 500)}
            }}
            onPointerMove={e => {
              const point = hold.current
              if (point && Math.hypot(point.x-e.clientX, point.y-e.clientY) > 10) cancelHold()
            }}
            onPointerCancel={cancelHold} onPointerLeave={cancelHold} onPointerUp={cancelHold}
            onClick={e => {
              if (!consumed.current || !e.detail) toggle(v.n, e.shiftKey)
              consumed.current = false
            }}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                if (!e.repeat) toggle(v.n, e.shiftKey)
              }
            }}>
            <span className="font-quran" lang="ar">{v.w.map(w => quranDisplayText(w.t)).join(' ')}</span>
            <AyahMarker n={v.n} /><span className="sr-only"> {surah.fa} {toFa(v.n)}</span>
            {includeTranslation && <span className="block font-sans text-sm leading-8" dir={translationDirection(translator)} lang={translationLanguage(translator)}>{translations?.[String(v.n)]?.[translator] || (failed ? t("ui.4468be1c43") : t("ui.bcd4159e9d"))}</span>}
          </span>)}
        </div>
          <div className="verse-share-zoom" dir="ltr">
            <button type="button" className="icon-btn sm" aria-label={t('ui.2e81f56c3d')} disabled={font <= 13} onClick={() => resizeText(font-2)}><Minus size={16}/></button>
            <button type="button" className="icon-btn sm" aria-label={t('ui.8b885c6faa')} disabled={font >= 21} onClick={() => resizeText(font+2)}><Plus size={16}/></button>
          </div>
        </div>
        <details className="verse-share-format" open={formatOpen} onToggle={event => {
          setFormatOpen(event.currentTarget.open)
          setPreview(custom && event.currentTarget.open)
        }}>
          <summary>
            <PanelsTopLeft size={17} aria-hidden />
            <span>{t('copy.output')}{!formatOpen && <span className="verse-share-current">: {formatLabels[copySettings.format]}</span>}</span>
            <ChevronDown size={17} aria-hidden />
          </summary>
          <div className="reader-display-modes" role="group" aria-label={t('copy.formatLabel')}>
            {(['full','compact','custom'] as const).map(format =>
              <button key={format} type="button" aria-pressed={copySettings.format === format}
                onClick={() => { setPreview(format === 'custom'); update({...copySettings, format}) }}>
                {formatLabels[format]}
              </button>)}
          </div>
          {custom ? <ShareTemplateEditor value={template} onChange={shareTemplate => { setPreview(true); update({...copySettings, shareTemplate}) }} />
            : <div className="flex flex-wrap items-center gap-x-4 text-xs py-2">
              <label className="flex items-center gap-2 choice-row"><input type="checkbox" checked={!!copySettings.withTranslation} onChange={e => update({...copySettings, withTranslation:e.target.checked})} />{t("ui.d30162bcea")}</label>
              <label className="flex items-center gap-2 choice-row"><input type="checkbox" checked={bismillah} onChange={e => { setBismillah(e.target.checked); setStatus('') }} />{t("ui.18068d691e")}</label>
            </div>}
        </details>
        <details className="verse-share-preview" open={preview} onToggle={event => setPreview(event.currentTarget.open)}>
          <summary><Eye size={17} aria-hidden />{t('copy.preview')}<ChevronDown size={17} aria-hidden /></summary>
          {preview && <p className="nice-scroll" dir="auto">{!chosen.length ? t('ui.5951f88986')
            : !text.trim() && !includeTranslation ? '—' : !ready && includeTranslation ? failed ? t('ui.4468be1c43') : t('ui.bcd4159e9d')
            : custom ? text : format(chosen.slice(0,2)) + (chosen.length > 2 ? ' …' : '')}</p>}
        </details>
        <div className="verse-share-footer">
          <div className="verse-share-actions">
            <button disabled={!ready} onClick={() => copy(text)}><Copy size={17} /><span aria-live="polite">{status || t("ui.5573893bf6")}</span></button>
            {canShare && <button disabled={!ready} onClick={share}><Share2 size={17} />{t("ui.f910f3eee6")}</button>}
          </div>
        </div>
      </DialogContentPrimitive>
    </DialogPortal>}
  </Dialog>
}
