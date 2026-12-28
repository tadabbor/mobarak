'use client'

import { useState, useSyncExternalStore } from 'react'
import { AppWindow, ChevronLeft, ExternalLink, Globe, MonitorDown, Smartphone } from 'lucide-react'
import { t, uiDirection } from '@/lib/i18n'
import { browserGuide, listings } from '@/lib/native-updates'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { native, useAppUpdates } from './AppUpdates'
import InstallerDownloads from './InstallerDownloads'
import { downloadOffline } from './OfflineSettings'

const displayQuery = '(display-mode: standalone), (display-mode: window-controls-overlay), (display-mode: minimal-ui)'
function subscribe(listener: () => void) {
  const media = window.matchMedia(displayQuery)
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}
function displayMode() {
  if (native) {
    const ua = navigator.userAgent
    if (/Android/i.test(ua)) return 'Android'
    if (/Windows/i.test(ua)) return 'Windows'
    if (/Macintosh/i.test(ua)) return 'macOS'
    if (/Linux/i.test(ua)) return 'Linux'
    return 'native'
  }
  return (navigator as Navigator & {standalone?: boolean}).standalone || matchMedia(displayQuery).matches ? 'pwa' : 'web'
}

function WebInstallation({ standalone }: { standalone: boolean }) {
  const { prompt, installed, clearPrompt } = useAppUpdates()
  const guide = browserGuide(navigator.userAgent, navigator.maxTouchPoints)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    setMessage(t('ui.069a6fab08'))
    try {
      await downloadOffline(['reading'], (done,total) => setMessage(t('ui.b33ecce1c3',{p0:done,p1:total})), AbortSignal.timeout(180000))
      setMessage(t('ui.026091c23f'))
    } catch { setMessage(t('ui.d5455de594')) }
    finally { setBusy(false) }
  }
  return <>
    {!standalone && <section>
      <h3><MonitorDown size={18}/>{t('install.browser')}</h3>
      <p>{t(installed ? 'install.done' : 'install.' + guide)}</p>
      {prompt && !installed && <button className="release-action release-action-primary" type="button" onClick={async () => {
        clearPrompt()
        try { await prompt.prompt() } catch { /* The browser-specific steps stay visible. */ }
      }}>{t('install.browser')}</button>}
    </section>}
    <section>
      <h3>{t('ui.995bf8fa6b')}</h3>
      <p>{t('install.offline')}</p>
      <button type="button" className="release-action release-action-secondary" onClick={save} disabled={busy}>
        {t(busy ? 'ui.80516c4adb' : 'install.prepare')}
      </button>
      {message && <p role="status">{message}</p>}
    </section>
  </>
}

export default function InstallationGuide({ onOpenChange }: {onOpenChange: (open:boolean) => void}) {
  const mode = useSyncExternalStore(subscribe, displayMode, () => native ? 'native' : 'web')
  const { installer, openInstaller, opening, failed } = useAppUpdates()
  const source = installer?.source
  const store = source && source !== 'github' && source !== 'unknown'
  const Icon = mode === 'web' ? Globe : mode === 'Android' ? Smartphone : AppWindow
  const label = t(native ? 'install.native' : 'install.'+mode)
  return <Dialog onOpenChange={onOpenChange}>
    <DialogTrigger data-mode={mode} className="drawer-mode-button" aria-label={label + '، ' + t('install.title')} title={t('install.title')}>
      <Icon size={18} aria-hidden="true"/><span>{label}</span><ChevronLeft size={16} aria-hidden="true"/>
    </DialogTrigger>
    <DialogContent className="installer-dialog installation-guide" dir={uiDirection()}>
      <DialogHeader>
        <DialogTitle>{t('install.title')}</DialogTitle>
        <DialogDescription><Icon size={17}/>{label}{native && mode !== 'native' && <> ۔ {t('installer.'+mode)}</>}{source && source !== 'unknown' && <> ۔ {t('install.'+source)}</>}</DialogDescription>
      </DialogHeader>
      {native ? <section>
        <p>{t('install.bundled')}</p>
        {store && <button className="install-option" type="button" disabled={opening} onClick={openInstaller}>
          <ExternalLink size={16}/>{t('install.'+source)}
        </button>}
        {failed && <p role="alert">{t('ui.0f59a42726')}</p>}
      </section> : <WebInstallation standalone={mode === 'pwa'} />}
      <section>
        {(Object.keys(listings) as (keyof typeof listings)[]).map(name => listings[name] && name !== source &&
          <a key={name} className="install-option" href={listings[name]} target="_blank" rel="noreferrer">
            <ExternalLink size={16}/>{t('install.'+name)}
          </a>)}
        <InstallerDownloads />
      </section>
    </DialogContent>
  </Dialog>
}
