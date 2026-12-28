'use client'

import { useEffect, useState } from 'react'
import { Check, ChevronDown, Download, ExternalLink, Laptop, Monitor, Smartphone, Terminal } from 'lucide-react'
import { t } from '@/lib/i18n'
import { toFa } from '@/lib/quran'
import { devicePlatform, fetchInstallerRelease, installerCatalogue, rankInstallers, readDevice, INSTALLER_ARCHIVE, LATEST_INSTALLERS } from '@/lib/native-installers'
import { listings } from '@/lib/native-updates'
import { native, useAppUpdates } from './AppUpdates'

const icons = { Android: Smartphone, Windows: Monitor, macOS: Laptop, Linux: Terminal }
type Catalogue = ReturnType<typeof rankInstallers>
type Installer = NonNullable<Catalogue['recommended']>

function InstallerLink({ file, suggested = false }: { file: Installer; suggested?: boolean }) {
  const { format, arch, bits } = file
  const code = format === 'AppImage' ? format : format.toUpperCase()
  const processor = arch?.startsWith('arm') || arch === 'aarch64' ? 'installer.arm' : 'installer.intel'
  const label = format === 'apk' || format === 'dmg'
    ? bits ? t(processor) + ' ' + t('installer.bits', { bits }) : t('installer.' + file.platform)
    : t('installer.' + format)
  const Icon = icons[file.platform]
  const size = file.size ? toFa((file.size / 1048576).toFixed(1)) + ' ' + t('ui.9a29784b98') : null
  return <a href={file.url} target="_blank" rel="noreferrer" title={file.name}>
    {suggested ? <>
      <Icon size={21} aria-hidden="true"/>
      <span>
        <strong>{t('install.download', {platform:t('installer.' + file.platform)})}</strong>
        <small>{label}{size && <> ۔ {size}</>}</small>
      </span>
    </> : <>
      <span>{label} <bdi dir="ltr">{code} {arch}</bdi></span>
      {size && <small>{size}</small>}
    </>}
    <Download size={17} aria-hidden="true" />
  </a>
}

export default function InstallerDownloads({ showWeb }: { showWeb: boolean }) {
  const { installer, installed } = useAppUpdates()
  const platform = devicePlatform(navigator)
  // Web readers see the matching file immediately. Store installs stay with
  // their distributor and only request GitHub on explicit catalogue access.
  const suggest = !native && !!platform
  const [requested, setRequested] = useState(suggest)
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!requested) return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])
    Promise.all([fetchInstallerRelease(signal).then(installerCatalogue), readDevice()]).then(([catalogue, device]) => {
      if (!controller.signal.aborted) setCatalogue(rankInstallers(catalogue, device))
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [attempt, requested])

  const suggested = catalogue?.recommended
  const recommendation = suggested && <section className="installer-suggestion installer-files" aria-label={t('installer.suggested')}>
    <InstallerLink file={suggested} suggested />
    {showWeb && !installed && <span className="installer-offline"><Check size={15}/>{t('install.filePro')}</span>}
  </section>
  const feedback = requested && !catalogue && <div className="installer-feedback" role="status">
    {t(failed ? 'ui.3da752b258' : 'ui.25384e5227')}
    {failed && <button className="release-action release-action-secondary" type="button"
      onClick={() => { setFailed(false); setAttempt(value => value + 1) }}>{t('ui.be9b8b4f2b')}</button>}
  </div>
  const stores = (Object.keys(listings) as (keyof typeof listings)[]).filter(name => listings[name] && name !== installer?.source)
  const matchesDevice = (name: keyof typeof listings) => !native && platform === (name === 'microsoft' ? 'Windows' : 'Android')
  const storeLink = (name: keyof typeof listings) => <a key={name} className="install-option" href={listings[name]} target="_blank" rel="noreferrer">
    <ExternalLink size={16}/>{t('install.'+name)}
  </a>
  return <>
    {suggest && suggested && !installed && showWeb && <div className="install-or">{t('install.or')}</div>}
    {stores.filter(matchesDevice).map(storeLink)}
    {suggest && (recommendation || feedback)}
    <details className="installer-others" onToggle={event => { if (event.currentTarget.open) setRequested(true) }}>
      <summary>{t(suggest && suggested ? 'install.others' : 'release.installers')}<ChevronDown size={17}/></summary>
      {!suggest && (recommendation || feedback)}
      {stores.filter(name => !matchesDevice(name)).map(storeLink)}
      {catalogue && <p role="status">{t('about.version', { version: catalogue.version })}</p>}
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
    </details>
  </>
}
