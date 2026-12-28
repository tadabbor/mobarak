'use client'
import { toFa } from '@/lib/quran'
import { t } from '@/lib/i18n'
import { useRef, useState } from 'react'
import { ArrowUpCircle, FileText, History, RefreshCw, LoaderCircle } from 'lucide-react'
import { APP_RELEASES, CURRENT_RELEASE, hasNewReleaseNotes, type AppUpdate } from '@/lib/app-releases'
import InstallationGuide from './InstallationGuide'
import { build, native, nativeVersion, useAppUpdates } from './AppUpdates'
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

const installedVersion = native ? nativeVersion : CURRENT_RELEASE
const installedHistory: AppUpdate = { build: build || 'local', releases: APP_RELEASES, latest: APP_RELEASES[0] }

const statusMessages = {
  idle: 'ui.25384e5227', checking: 'ui.25384e5227', latest: 'ui.e7ae3ec09b',
  available: 'about.updateReady', unknown: 'about.updateUnknown', offline: 'about.updateOffline',
  error: 'ui.3da752b258', failed: 'ui.bfa8430237', refreshing: 'ui.15f33a75a4',
}

export default function UpdateFooter({ children, onDialogOpenChange }: {
  children: React.ReactNode
  onDialogOpenChange: (open: boolean) => void
}) {
  const { status, check, web, installer, openInstaller, opening, failed } = useAppUpdates()
  const [notes, setNotes] = useState<AppUpdate | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshFailed, setRefreshFailed] = useState(false)
  const historyButton = useRef<HTMLButtonElement>(null)
  const history = notes === installedHistory
  const available = status === 'available'
  const pending = available && web && hasNewReleaseNotes(web) ? web : null
  const busy = refreshing || opening || status === 'checking'
  const problem = status !== 'offline' && (failed || refreshFailed)
  const display = busy ? (opening || refreshing ? 'refreshing' : 'checking') : problem ? 'failed' : status
  const action = problem || status === 'error' ? 'ui.be9b8b4f2b' : available ? 'ui.72eadf7b16' : 'ui.20b05bf19a'
  const ActionIcon = busy ? LoaderCircle : available ? ArrowUpCircle : RefreshCw
  const version = t('about.version', { version: installedVersion ?? t('about.unknownVersion') })
  const update = async () => {
    if (native) return openInstaller()
    setRefreshing(true)
    setRefreshFailed(false)
    try { await refreshApplication() }
    catch { setRefreshing(false); setRefreshFailed(true) }
  }
  const controls = <div className="history-update">
    <div role="status">{t(statusMessages[display])}
      {installer && installer.source !== 'unknown' && <span> ۔ {t('install.'+installer.source)}</span>}
    </div>
    <div>
      {pending && <button type="button" className="release-action release-action-secondary" onClick={() => setNotes(pending)}>
        <FileText size={16}/>{t('ui.3234f424d7')}
      </button>}
      <button type="button" className="release-action release-action-primary" disabled={busy} onClick={() => {
        if (available) void update()
        else { setRefreshFailed(false); void check(true) }
      }}>
        <ActionIcon size={16} className={busy ? 'motion-safe:animate-spin' : undefined}/>{t(action)}
      </button>
    </div>
  </div>
  return <footer className="drawer-version-footer">
    {children}
    <section className="drawer-version-meta" aria-label={t('about.updates')} data-available={available}>
      <button ref={historyButton} type="button" className="drawer-history-button" aria-haspopup="dialog"
        aria-label={version + ' ' + t('ui.3a0967fbbe')} title={t('ui.3a0967fbbe')}
        onClick={() => {setNotes(installedHistory); onDialogOpenChange(true)}}>
        <History size={20} aria-hidden="true" />
        <span className="drawer-version-full">{version}</span>
        <span className="drawer-version-short">{installedVersion ? toFa(installedVersion) : t('about.unknownVersion')}</span>
        {available && <i className="drawer-update-dot" aria-label={t('about.updateReady')}/>}
      </button>
      <InstallationGuide onOpenChange={onDialogOpenChange}/>
    </section>
    <ReleaseNotesDialog open={!!notes} onOpenChange={open => {
      if (open) return
      if (!history) { setNotes(installedHistory); return }
      onDialogOpenChange(false)
      setNotes(null)
      requestAnimationFrame(() => historyButton.current?.focus())
    }} update={notes} history={history} busy={refreshing} error={!history && refreshFailed}
      controls={history ? controls : undefined}
      onUpdate={notes && !history && pending?.build === notes.build ? update : undefined} />
  </footer>
}
