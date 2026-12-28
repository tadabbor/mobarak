'use client'

import { useEffect, useState } from 'react'
import { ArrowUpCircle, Download, ExternalLink, Laptop, Monitor, Smartphone, Terminal } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { t, uiDirection } from '@/lib/i18n'
import { toFa } from '@/lib/quran'
import { fetchInstallerRelease, installerCatalogue, rankInstallers, type InstallerDevice, INSTALLER_ARCHIVE, LATEST_INSTALLERS } from '@/lib/native-installers'

const icons = { Android: Smartphone, Windows: Monitor, macOS: Laptop, Linux: Terminal }

type Installer = ReturnType<typeof installerCatalogue>['groups'][number]['files'][number]

function InstallerLink({ file }: { file: Installer }) {
  const { format, arch, bits } = file
  const code = format === 'AppImage' ? format : format.toUpperCase()
  const processor = arch?.startsWith('arm') || arch === 'aarch64' ? 'installer.arm' : 'installer.intel'
  const label = format === 'apk' || format === 'dmg'
    ? bits ? t(processor) + ' ' + t('installer.bits', { bits }) : t('installer.' + file.platform)
    : t('installer.' + format)
  return <a href={file.url} target="_blank" rel="noreferrer" title={file.name}>
    <span>{label} <bdi dir="ltr">{code} {arch}</bdi></span>
    {file.size && <small>{toFa((file.size / 1048576).toFixed(1))} {t('ui.9a29784b98')}</small>}
    <Download size={16} aria-hidden="true" />
  </a>
}

async function readDevice(): Promise<InstallerDevice> {
  const { userAgent, platform, maxTouchPoints } = navigator
  const hints = (navigator as Navigator & { userAgentData?: {
    platform?: string
    getHighEntropyValues?: (keys: string[]) => Promise<Pick<InstallerDevice, 'architecture' | 'bitness' | 'wow64'>>
  } }).userAgentData
  const device = { userAgent, platform: hints?.platform || platform, maxTouchPoints }
  try {
    const cpu = await hints?.getHighEntropyValues?.(['architecture', 'bitness', 'wow64'])
    return { ...device, ...cpu }
  } catch {
    // Browsers may withhold architecture information.
    return device
  }
}

function InstallerList() {
  const [catalogue, setCatalogue] = useState<ReturnType<typeof rankInstallers> | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])
    Promise.all([fetchInstallerRelease(signal).then(installerCatalogue), readDevice()]).then(([catalogue, device]) => {
      if (!controller.signal.aborted) setCatalogue(rankInstallers(catalogue, device))
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [attempt])

  const suggested = catalogue?.recommended
  const SuggestedIcon = suggested && icons[suggested.platform]
  return <>
    <DialogHeader>
      <DialogTitle>{t('release.installers')}</DialogTitle>
      <DialogDescription role="status">
        {catalogue ? t('about.version', { version: catalogue.version }) : failed ? t('ui.3da752b258') : t('ui.25384e5227')}
      </DialogDescription>
    </DialogHeader>
    {failed && <button className="release-action release-action-secondary" type="button"
      onClick={() => { setFailed(false); setAttempt(value => value + 1) }}>{t('ui.be9b8b4f2b')}</button>}
    {suggested && SuggestedIcon && <section className="installer-suggestion" aria-label={t('installer.suggested')}>
      <h3><SuggestedIcon size={17} aria-hidden="true" />{t('installer.' + suggested.platform)}
        <span>{t('installer.suggested')}</span>
      </h3>
      <div className="installer-files"><InstallerLink file={suggested} /></div>
    </section>}
    {catalogue?.groups.map(({ platform, files }) => {
      const Icon = icons[platform]
      const name = t('installer.' + platform)
      return <section key={platform} aria-label={name}>
        <h3><Icon size={17} aria-hidden="true" />{name}</h3>
        <div className="installer-files">
          {files.map(file => <InstallerLink file={file} key={file.name} />)}
        </div>
      </section>
    })}
    <div className="installer-links">
      <a href={LATEST_INSTALLERS} target="_blank" rel="noreferrer">{t('about.installers')}<ExternalLink size={14} aria-hidden="true" /></a>
      <a href={INSTALLER_ARCHIVE} target="_blank" rel="noreferrer">{t('release.more')}<ExternalLink size={14} aria-hidden="true" /></a>
    </div>
  </>
}

export default function InstallerDownloads({ onOpenChange, highlighted }: {
  onOpenChange: (open: boolean) => void
  highlighted: boolean
}) {
  return <Dialog onOpenChange={onOpenChange}>
    <DialogTrigger type="button" className={highlighted ? 'drawer-installer-button drawer-install' : 'drawer-installer-button'}
      aria-label={t('release.installers') + ' ' + t(highlighted ? 'ui.72eadf7b16' : 'settings.download')}
      title={t('release.installers')}>
      {highlighted ? <ArrowUpCircle size={18} aria-hidden="true" /> : <Download size={18} aria-hidden="true" />}
      <span>{t(highlighted ? 'ui.72eadf7b16' : 'settings.download')}</span>
    </DialogTrigger>
    <DialogContent className="installer-dialog" dir={uiDirection()}>
      <InstallerList />
    </DialogContent>
  </Dialog>
}
