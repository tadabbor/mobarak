'use client'

import { useSyncExternalStore } from 'react'
import { AppWindow, ExternalLink, Globe, MonitorDown, Smartphone, WifiOff } from 'lucide-react'
import { t, uiDirection } from '@/lib/i18n'
import { browserGuide } from '@/lib/native-updates'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { native, useAppUpdates } from './AppUpdates'
import InstallerDownloads from './InstallerDownloads'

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

function WebInstallation() {
  const { prompt, installed, clearPrompt } = useAppUpdates()
  const guide = browserGuide(navigator.userAgent, navigator.maxTouchPoints)
  if (installed) return <p role="status">{t('install.done')}</p>
  if (prompt) return <button className="web-install release-action release-action-primary" type="button" onClick={async () => {
    clearPrompt()
    try { await prompt.prompt() } catch { /* Show the browser steps if the prompt is unavailable. */ }
  }}><MonitorDown size={18}/>{t('install.browser')}</button>
  return <section className="web-install">
    <h3><MonitorDown size={19}/>{t('install.browser')}</h3>
    <p>{t('install.' + guide)}</p>
  </section>
}

export default function InstallationGuide({ onOpenChange }: {onOpenChange: (open:boolean) => void}) {
  const mode = useSyncExternalStore(subscribe, displayMode, () => native ? 'native' : 'web')
  const { installer, openInstaller, opening, failed } = useAppUpdates()
  const source = installer?.source
  const store = source && source !== 'github' && source !== 'unknown'
  const Icon = mode === 'web' ? Globe : mode === 'Android' ? Smartphone : AppWindow
  const ActionIcon = mode === 'web' ? MonitorDown : Icon
  const label = t(native ? 'install.native' : 'install.'+mode)
  const title = t(mode === 'web' ? 'install.title' : 'release.installers')
  const action = mode === 'web' ? t('install.menu') : label
  return <Dialog onOpenChange={onOpenChange}>
    <DialogTrigger data-mode={mode} className="drawer-mode-button" aria-label={action + '، ' + (mode === 'web' ? label : title)} title={title}>
      <ActionIcon size={19} aria-hidden="true"/><span>{action}</span>
    </DialogTrigger>
    <DialogContent className="installer-dialog installation-guide" dir={uiDirection()}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription><Icon size={16}/>{label}{native && mode !== 'native' && <> ۔ {t('installer.'+mode)}</>}{source && source !== 'unknown' && <> ۔ {t('install.'+source)}</>}</DialogDescription>
      </DialogHeader>
      {mode === 'web' && <WebInstallation/>}
      {store && <button className="install-option" type="button" disabled={opening} onClick={openInstaller}>
        <ExternalLink size={16}/>{t('install.'+source)}
      </button>}
      {failed && <p role="alert">{t('ui.0f59a42726')}</p>}
      <InstallerDownloads />
      {(native || (mode === 'web' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator)) &&
        <p className="install-offline-note"><WifiOff size={16}/>{t(native ? 'install.bundled' : 'install.offline')}</p>}
    </DialogContent>
  </Dialog>
}
