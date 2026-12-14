'use client'
import {translationDirection,translationLanguage} from '@/lib/translations'
import {t,uiDirection} from '@/lib/i18n'
import {BISMILLAH} from '@/lib/branding'

import { useEffect, useRef, useState } from 'react'
import { Dialog, DialogPortal, DialogOverlay, DialogTitle, DialogClose } from '@/components/ui/dialog'
import { Content as DialogContentPrimitive } from '@radix-ui/react-dialog'
import { Copy, Link, Share2, X } from 'lucide-react'
import type { SurahData, Verse, Translator, Translations } from '@/lib/quran'
import { formatVerseCopy } from '@/lib/verse-copy'
import { AyahMarker } from './Ornaments'
import { CustomCopyFields } from './CopyFormatSettings'
import { useCopySettings, type CopySettings } from '@/lib/copy-settings'
import { quranDisplayText } from '@/lib/quran-display'
import { versePath } from '@/lib/verse-link'
import { toFa, loadTrans } from '@/lib/quran'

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

export default function VerseActions({ surah, verse, translator, wholeSurah = false }: { wholeSurah?: boolean; surah: SurahData; verse: Verse; translator: Translator }) {
  const [open, setOpen] = useState(false)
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
  const [customOpen, setCustomOpen] = useState(false)
  const [draft, setDraft] = useState<CopySettings | null>(null)
  const [withTranslation, setWithTranslation] = useState(false)
  const [bismillah, setBismillah] = useState(false)
  const [translations, setTranslations] = useState<Translations | null>(null)
  const [status, setStatus] = useState('')
  const [failed, setFailed] = useState(false)
  const stored = useCopySettings()
  const copySettings = draft ?? stored
  const update = (settings: CopySettings) => { setDraft(settings); setStatus('') }
  const selection = new Set(selected)
  const chosen = surah.v.filter(v => selection.has(v.n))
  const reference = t("ui.0d7cba2b23",{p0:(surah.fa),p1:(chosen.length === 1 ? t("ui.1723d54443") : t("ui.d83f4af983")),p2:(chosen.map(v => toFa(v.n)).join('، '))})
  const includeTranslation = copySettings.format === 'custom' ? copySettings.custom.translation : withTranslation
  const text = formatVerseCopy(chosen.map(v => ({ surah: surah.n, name: surah.fa, ayah: v.n, text: v.w.map(w => w.t).join(' '), translation: includeTranslation ? translations?.[String(v.n)]?.[translator] : undefined })), bismillah ? BISMILLAH : undefined, copySettings)
  const ready = chosen.length > 0 && (!includeTranslation || chosen.every(v => translations?.[String(v.n)]?.[translator]))
  const links = () => wholeSurah && chosen.length === surah.v.length ? new URL(`/s/${surah.n}`, process.env.NEXT_PUBLIC_DESKTOP === '1' ? 'https://mobarak.app/' : window.location.origin).href : chosen.map(v => new URL(versePath({ s: surah.n, a: v.n, pos: 1 }), process.env.NEXT_PUBLIC_DESKTOP === '1' ? 'https://quran-vajeh.vercel.app/' : window.location.origin).href).join('\n')
  const copy = async (value: string) => {
    try { await copyText(value); setStatus(t("ui.2d3a29b875")) } catch { setStatus(t("ui.fe0cbd12e3")) }
  }
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: reference, text }); setStatus(t("ui.e47a2e66d2")); return }
      catch (error) { if (error instanceof Error && error.name === 'AbortError') return }
    }
    await copy(text)
  }
  const begin = () => {
    setSelected(wholeSurah ? surah.v.map(v => v.n) : [verse.n])
    anchor.current = verse.n
    consumed.current = false
    setDraft(null)
    setCustomOpen(false)
    setStatus('')
    setOpen(true)
    setFailed(false); setTranslations(null)
    loadTrans(surah.n,translator).then(setTranslations).catch(() => setFailed(true))
  }
  return <Dialog open={open} onOpenChange={setOpen}>
    <button className="icon-btn sm" aria-label={t(wholeSurah ? "surah.share" : "ui.f23b76eb4e")} title={t(wholeSurah ? "surah.share" : "ui.f23b76eb4e")} onClick={begin}><Share2 size={18} /></button>
    <DialogPortal>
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
        <div className="reader-display-modes" role="group" aria-label={t('copy.formatLabel')}>
          {(['full','compact','custom'] as const).map(format =>
            <button key={format} type="button" aria-pressed={copySettings.format === format}
              aria-expanded={format === 'custom' ? customOpen : undefined}
              onClick={() => {
                setCustomOpen(format === 'custom' && !customOpen)
                update({...copySettings, format})
              }}>
              {t(format === 'full' ? 'copy.referenceStart' : format === 'compact' ? 'copy.referenceEnd' : 'copy.formatCustom')}
            </button>)}
        </div>
        {customOpen && <div className="copy-format-settings nice-scroll">
          <CustomCopyFields settings={copySettings} update={update} />
        </div>}
        <div className="flex flex-wrap items-center gap-x-4 text-xs">
          {copySettings.format !== 'custom' && <label className="flex items-center gap-2 choice-row"><input type="checkbox" checked={withTranslation} onChange={e => { setWithTranslation(e.target.checked); setStatus('') }} />{t("ui.d30162bcea")}</label>}
          <label className="flex items-center gap-2 choice-row"><input type="checkbox" checked={bismillah} onChange={e => { setBismillah(e.target.checked); setStatus('') }} />{t("ui.18068d691e")}</label>
        </div>
        <div className="verse-share-scroll nice-scroll" dir="rtl">
          {bismillah && <p className="font-quran text-center">{BISMILLAH}</p>}
          {surah.v.map(v => <span key={v.n} ref={v.n === verse.n ? initialVerse : undefined}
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
        <div className="verse-share-footer">
          <div className="flex items-center justify-between gap-2 text-xs">
            <p role="status">{status || (chosen.length ? t("ui.cde1dfe998",{p0:toFa(chosen.length)}) : t("ui.5951f88986"))}</p>
            <button disabled={!chosen.length} onClick={() => copy(links())}><Link size={15} />{t("ui.3b907474a3")} {chosen.length > 1 ? t("ui.d83f4af983") : t("ui.b1b168c791")}</button>
          </div>
          <div className="verse-share-actions">
            <button disabled={!ready} onClick={() => copy(text)}><Copy size={17} />{t("ui.5573893bf6")}</button>
            <button disabled={!ready} onClick={share}><Share2 size={17} />{t("ui.f910f3eee6")}</button>
          </div>
        </div>
      </DialogContentPrimitive>
    </DialogPortal>
  </Dialog>
}
