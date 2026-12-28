const repo = 'tadabbor/mobarak'
export const INSTALLER_ARCHIVE = `https://github.com/${repo}/releases`
export const LATEST_INSTALLERS = `${INSTALLER_ARCHIVE}/latest`

const PLATFORMS = ['Android', 'Windows', 'macOS', 'Linux'] as const
const formats = {
  apk: 'Android', exe: 'Windows', msi: 'Windows', dmg: 'macOS',
  deb: 'Linux', rpm: 'Linux', AppImage: 'Linux',
} as const

interface InstallerAsset { name: string; size?: number }
interface Release { tag_name?: string; assets?: InstallerAsset[] }

export function installerVersion(assets: readonly string[]) {
  return assets.map(name => /_(\d+\.\d+\.\d+)_.*\.msi$/.exec(name)?.[1]).find(Boolean)
}

export function installerCatalogue({ tag_name: tag, assets = [] }: Release) {
  if (!tag || !/^[a-zA-Z0-9][\w.-]*$/.test(tag)) throw new Error('invalid-release')
  const files = assets.flatMap(({ name, size }) => {
    if (typeof name !== 'string' || !/^[\w.-]+\.[a-zA-Z]+$/.test(name)) return []
    const format = name.split('.').pop() as keyof typeof formats
    if (!Object.hasOwn(formats, format)) return []
    const arch = /(?:^|[-_.])(x86_64|x86|amd64|x64|arm64|arm|aarch64)(?=[-_.])/.exec(name)?.[1]
    return [{
      name, format, arch,
      bits: arch ? (arch.endsWith('64') ? 64 : 32) : undefined,
      platform: formats[format],
      size: size && size > 0 && Number.isFinite(size) ? size : undefined,
      // Never forward an arbitrary API-supplied URL to the browser.
      url: `${INSTALLER_ARCHIVE}/download/${tag}/${name}`,
    }]
  })
  if (!files.length) throw new Error('no-installers')
  return {
    version: installerVersion(files.map(file => file.name)) ?? tag,
    groups: PLATFORMS.map(platform => ({
      platform, files: files.filter(file => file.platform === platform),
    })).filter(group => group.files.length),
  }
}

export async function fetchInstallerRelease(signal: AbortSignal): Promise<Release> {
  const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { signal, cache: 'no-store' })
  if (!response.ok) throw new Error('native-release')
  return response.json()
}
