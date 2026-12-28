'use client'
import { t } from '@/lib/i18n'
import { toFa } from '@/lib/quran'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpCircle, Check, CircleAlert, CloudOff, FileText, History, RefreshCw, LoaderCircle } from 'lucide-react'
import { APP_RELEASES, CURRENT_RELEASE, appUpdateStatus, checkAppUpdate, checkNativeUpdate, hasNewReleaseNotes, type AppUpdate } from '@/lib/app-releases'
import InstallerDownloads from './InstallerDownloads'
import ReleaseNotesDialog from './ReleaseNotesDialog'

export async function refreshApplication(onProgress?: (done:number,total:number)=>void) {
  const url = new URL(window.location.href)
  url.searchParams.set('_refresh', Date.now().toString())
  // Verify a fresh document is reachable before leaving a working offline reader.
  const response = await fetch(url.href, { cache: 'no-store', signal: AbortSignal.timeout(15000) })
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw new Error('Update unavailable')
  const html = await response.text()
  const document = new DOMParser().parseFromString(html, 'text/html')
  const assets = [...new Set([...document.querySelectorAll('script[src],link[rel=stylesheet][href],link[rel=modulepreload][href]')].map(node => new URL(node.getAttribute('src') || node.getAttribute('href')!, url)).filter(asset => asset.origin === url.origin && asset.pathname.startsWith('/_next/static/')).map(asset => asset.href))]
  let done = 1, cursor = 0
  const total = assets.length + 1
  onProgress?.(done,total)
  await Promise.all(Array.from({length:Math.min(4,assets.length)},async()=>{
    while(cursor < assets.length){
      const asset = assets[cursor++]
      const result = await fetch(asset,{signal:AbortSignal.timeout(15000)})
      if(!result.ok)throw new Error('Update asset unavailable')
      await result.arrayBuffer()
      onProgress?.(++done,total)
    }
  }))
  if ('serviceWorker' in navigator) {
    const registration = await navigator.serviceWorker.getRegistration().catch(() => undefined)
    await registration?.update().catch(() => undefined)
  }
  window.location.replace(url.href)
}

const native = process.env.NEXT_PUBLIC_DESKTOP === '1'
const build = process.env.NEXT_PUBLIC_APP_VERSION
const nativeVersion = process.env.NEXT_PUBLIC_NATIVE_VERSION
const installedVersion = native ? nativeVersion : CURRENT_RELEASE
const installedHistory: AppUpdate = { build: build || 'local', releases: APP_RELEASES, latest: APP_RELEASES[0] }

type CheckStatus = 'idle' | 'checking' | 'latest' | 'available' | 'unknown' | 'error' | 'offline'
const statusMessages = {
  idle: 'ui.25384e5227', checking: 'ui.25384e5227', latest: 'ui.e7ae3ec09b',
  available: 'about.updateReady', unknown: 'about.updateUnknown', offline: 'about.updateOffline',
  error: 'ui.3da752b258', failed: 'ui.bfa8430237', refreshing: 'ui.15f33a75a4',
}

function useVersionCheck() {
  const [status, setStatus] = useState<CheckStatus>('idle')
  const [pending, setPending] = useState<AppUpdate | null>(null)
  const request = useRef<AbortController | null>(null)
  const check = useCallback(async () => {
    request.current?.abort()
    setPending(null)
    if (!navigator.onLine) {
      request.current = null
      setStatus('offline')
      return
    }
    const controller = new AbortController()
    request.current = controller
    const timeout = window.setTimeout(() => controller.abort('timeout'), 10000)
    const { signal } = controller
    setStatus('checking')
    try {
      if (native) {
        const result = await checkNativeUpdate(nativeVersion ?? '', signal)
        if (!controller.signal.aborted) setStatus(result)
      } else {
        const info = await checkAppUpdate(signal)
        if (controller.signal.aborted) return
        const result = appUpdateStatus(info, build)
        if (result === 'available' && hasNewReleaseNotes(info)) setPending(info)
        setStatus(result)
      }
    } catch {
      if (request.current === controller && (!signal.aborted || signal.reason === 'timeout')) setStatus(navigator.onLine ? 'error' : 'offline')
    } finally { window.clearTimeout(timeout) }
  }, [])
  useEffect(() => {
    void check()
    window.addEventListener('online', check)
    window.addEventListener('offline', check)
    return () => {
      request.current?.abort()
      request.current = null
      window.removeEventListener('online', check)
      window.removeEventListener('offline', check)
    }
  }, [check])
  return { status, check, pending }
}

export default function UpdateFooter({ children, onDialogOpenChange }: {
  children: React.ReactNode
  onDialogOpenChange: (open: boolean) => void
}) {
  const { status, check, pending } = useVersionCheck()
  const [refreshing, setRefreshing] = useState(false)
  const [refreshFailed, setRefreshFailed] = useState(false)
  const [manual, setManual] = useState(false)
  const [notes, setNotes] = useState<AppUpdate | null>(null)
  const historyButton = useRef<HTMLButtonElement>(null)
  const previewButton = useRef<HTMLButtonElement>(null)
  const history = !notes || notes === installedHistory
  const showNotes = (update: AppUpdate) => {
    // Keep an open dialog stable even if the connection changes.
    setNotes(update)
    onDialogOpenChange(true)
  }
  const refresh = async () => {
    setRefreshing(true)
    setRefreshFailed(false)
    try { await refreshApplication() }
    catch { setRefreshing(false); setRefreshFailed(true) }
  }
  const available = status === 'available'
  const checking = status === 'idle' || status === 'checking'
  const busy = checking || refreshing
  const failed = refreshFailed && available
  const display = refreshing ? 'refreshing' : failed ? 'failed' : status
  const message = display === 'available' && pending?.latest
    ? t('ui.98e493291d', { p0: pending.latest.version })
    : t(statusMessages[display])
  const action = failed || status === 'error' ? 'ui.be9b8b4f2b' : available ? 'ui.72eadf7b16' : 'ui.20b05bf19a'
  const ActionIcon = busy ? LoaderCircle : failed || status === 'error' ? CircleAlert :
    available ? ArrowUpCircle : status === 'offline' ? CloudOff : manual && status === 'latest' ? Check : RefreshCw
  const version = t('about.version', { version: installedVersion ?? t('about.unknownVersion') })

  // Feedback belongs to an explicit check. Background checks leave the menu quiet.
  useEffect(() => {
    if (!manual || busy) return
    const timeout = window.setTimeout(() => setManual(false), 3500)
    return () => window.clearTimeout(timeout)
  }, [manual, busy])

  return <footer className="drawer-version-footer">
    {children}
    <section className="drawer-version-meta" aria-label={t('about.updates')} data-available={available}>
      <button ref={historyButton} type="button" className="drawer-history-button" aria-haspopup="dialog"
        aria-label={version + ' ' + t('ui.3a0967fbbe')} title={t('ui.3a0967fbbe')}
        onClick={() => showNotes(installedHistory)}>
        <History size={20} aria-hidden="true" />
        <span className="drawer-installed-version">{version}</span>
        <span className="drawer-version-number">{installedVersion ? toFa(installedVersion) : t('about.unknownVersion')}</span>
      </button>
      <InstallerDownloads onOpenChange={onDialogOpenChange} highlighted={native && available} />
      {pending && <button type="button" ref={previewButton} aria-haspopup="dialog"
        aria-label={t('ui.3234f424d7')} title={t('ui.3234f424d7')} onClick={() => showNotes(pending)}>
        <FileText size={18} aria-hidden="true" />
      </button>}
      {!(available && native) &&
        <button type="button" className={available ? 'drawer-install' : 'drawer-check'}
          aria-label={t(action)} title={t(action)} disabled={busy} aria-busy={busy}
          onClick={() => {
            setManual(true)
            if (available) void refresh()
            else void check()
          }}>
          <ActionIcon size={18} className={busy ? 'motion-safe:animate-spin' : undefined} aria-hidden="true" />
          {available && <span>{t(action)}</span>}
        </button>}
      <span role="status" className={manual && display !== 'available' ? 'drawer-check-result' : 'sr-only'}>{message}</span>
    </section>
    <ReleaseNotesDialog open={!!notes} onOpenChange={open => {
      onDialogOpenChange(open)
      if (open) return
      setNotes(null)
      requestAnimationFrame(() => {
        const trigger = history ? historyButton.current : previewButton.current
        if (trigger) trigger.focus()
        else historyButton.current?.focus()
      })
    }} update={notes} history={history} busy={refreshing} error={!history && failed}
      onUpdate={notes && !history && pending?.build === notes.build ? refresh : undefined} />
  </footer>
}
