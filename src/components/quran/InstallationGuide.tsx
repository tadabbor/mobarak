'use client'

import { useState, useSyncExternalStore } from 'react'
import { AppWindow, ChevronDown, Download, ExternalLink, Globe, MonitorDown, Smartphone, WifiOff } from 'lucide-react'
import { t, uiDirection } from '@/lib/i18n'
import { browserGuide } from '@/lib/native-updates'
import { BrowserSteps } from './BrowserSteps'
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
  const { prompt, installed, clearPrompt, confirmInstall } = useAppUpdates()
  const guide = browserGuide(navigator.userAgent, navigator.maxTouchPoints)
  const [pending, setPending] = useState(false)
  const [expanded, setExpanded] = useState(true)
  const [manual, setManual] = useState(false)
  const browser = navigator as Navigator & { install?: () => Promise<unknown> }
  if (installed) return <p role="status">{t('install.done')}</p>

  // Both APIs require a user gesture. Never open a second prompt on dismissal.
  async function install() {
    setPending(true)
    try {
      if (prompt) {
        clearPrompt()
        await prompt.prompt()
        // The prompt may have been dismissed. Only appinstalled confirms success.
        setManual(true)
      } else if (browser.install) {
        await browser.install()
        confirmInstall()
      }
    } catch {
      setManual(true)
    } finally {
      setPending(false)
    }
  }

  const direct = pending || prompt || (!manual && typeof browser.install === 'function')
  const title = <strong>{t('install.browser')}</strong>
  return <section className="web-install">
    {direct ?
      <button type="button" className="web-choice" disabled={pending} onClick={install}>
        <MonitorDown size={21}/>{title}<Download size={17}/>
      </button>
    : <details open={expanded} onToggle={event => setExpanded(event.currentTarget.open)}>
      <summary className="web-choice">
        <MonitorDown size={21}/>{title}
        <small>{t('install.guide')}</small><ChevronDown size={17}/>
      </summary>
      {expanded && <BrowserSteps guide={guide}/>}
    </details>}
  </section>
}

export default function InstallationGuide({ onOpenChange }: {onOpenChange: (open:boolean) => void}) {
  const mode = useSyncExternalStore(subscribe, displayMode, () => native ? 'native' : 'web')
  const { installed, installer, openInstaller, opening, failed } = useAppUpdates()
  const source = installer?.source
  const store = source && source !== 'github' && source !== 'unknown'
  const Icon = mode === 'web' ? Globe : mode === 'Android' ? Smartphone : AppWindow
  const ActionIcon = mode === 'web' ? MonitorDown : Icon
  const label = t(native ? 'install.native' : 'install.'+mode)
  const title = t(mode === 'web' ? 'install.title' : 'release.installers')
  const action = mode === 'web' ? title : label
  return <Dialog onOpenChange={onOpenChange}>
    <DialogTrigger data-mode={mode} className="drawer-mode-button" aria-label={action + '، ' + (mode === 'web' ? label : title)} title={title}>
      <ActionIcon size={19} aria-hidden="true"/><span>{action}</span>
    </DialogTrigger>
    <DialogContent className="installer-dialog installation-guide nice-scroll" dir={uiDirection()}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          <Icon size={16}/>
          <span>
            {mode === 'web' ? t('install.current') : label}
            {mode === 'web' && !installed && ' ' + t('install.offline')}
            {native && mode !== 'native' && <> ۔ {t('installer.'+mode)}</>}
            {source && source !== 'unknown' && <> ۔ {t('install.'+source)}</>}
          </span>
        </DialogDescription>
      </DialogHeader>
      {mode === 'web' && <WebInstallation/>}
      {store && <button className="install-option" type="button" disabled={opening} onClick={openInstaller}>
        <ExternalLink size={16}/>{t('install.'+source)}
      </button>}
      {failed && <p role="alert">{t('ui.0f59a42726')}</p>}
      <InstallerDownloads showWeb={mode === 'web'} />
      {native && <p className="install-offline-note"><WifiOff size={16}/>{t('install.bundled')}</p>}
    </DialogContent>
  </Dialog>
}
