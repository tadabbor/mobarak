'use client'

import { useEffect, useState } from 'react'
import { Download, ExternalLink, Laptop, Monitor, PackageOpen, Smartphone, Terminal } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { t, uiDirection } from '@/lib/i18n'
import { toFa } from '@/lib/quran'
import { fetchInstallerRelease, installerCatalogue, INSTALLER_ARCHIVE, LATEST_INSTALLERS } from '@/lib/native-installers'

const icons = { Android: Smartphone, Windows: Monitor, macOS: Laptop, Linux: Terminal }

function InstallerList() {
  const [catalogue, setCatalogue] = useState<ReturnType<typeof installerCatalogue> | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])
    fetchInstallerRelease(signal).then(installerCatalogue).then(result => {
      if (!controller.signal.aborted) setCatalogue(result)
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [attempt])

  return <>
    <DialogHeader>
      <DialogTitle>{t('release.installers')}</DialogTitle>
      <DialogDescription role="status">
        {catalogue ? t('about.version', { version: catalogue.version }) : failed ? t('ui.3da752b258') : t('ui.25384e5227')}
      </DialogDescription>
    </DialogHeader>
    {failed && <button className="release-action release-action-secondary" type="button"
      onClick={() => { setFailed(false); setAttempt(value => value + 1) }}>{t('ui.be9b8b4f2b')}</button>}
    {catalogue?.groups.map(({ platform, files }) => {
      const Icon = icons[platform]
      return <section key={platform} aria-label={platform}>
        <h3><Icon size={17} aria-hidden="true" />{platform}</h3>
        <div className="installer-files">
          {files.map(file => <a key={file.name} href={file.url} target="_blank" rel="noreferrer" title={file.name}>
            <span>
              <bdi dir="ltr">{file.format === 'AppImage' ? file.format : file.format.toUpperCase()} {file.arch}</bdi>
              {file.size && <small>{toFa((file.size / 1048576).toFixed(1))} {t('ui.9a29784b98')}</small>}
            </span>
            <Download size={16} aria-hidden="true" />
          </a>)}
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
    <DialogTrigger type="button" className={highlighted ? 'drawer-install' : undefined}>
      <PackageOpen size={17} aria-hidden="true" />{t('release.installers')}
    </DialogTrigger>
    <DialogContent className="installer-dialog" dir={uiDirection()}>
      <InstallerList />
    </DialogContent>
  </Dialog>
}
