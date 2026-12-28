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

export interface InstallerDevice {
  userAgent: string
  platform?: string
  maxTouchPoints?: number
  architecture?: string
  bitness?: string
  wow64?: boolean
}

type Platform = typeof PLATFORMS[number]
export function devicePlatform(device: InstallerDevice): Platform | undefined {
  const identity = device.userAgent + ' ' + (device.platform ?? '')
  // iPadOS desktop mode reports a touch-capable Mac. Android UAs contain Linux.
  if (/iPad|iPhone|iPod|iOS|CrOS|Chrome OS|Windows Phone/i.test(identity)) return
  if (/Android/i.test(identity)) return 'Android'
  if (/Windows|Win32|Win64/i.test(identity)) return 'Windows'
  if (/Macintosh|MacIntel|Mac OS|macOS/i.test(identity)) {
    return (device.maxTouchPoints ?? 0) > 1 ? undefined : 'macOS'
  }
  if (/Linux/i.test(identity)) return 'Linux'
}

function deviceArchitecture(device: InstallerDevice, platform: Platform) {
  const cpu = device.architecture?.toLowerCase()
  const identity = device.userAgent + ' ' + (device.platform ?? '')
  if (device.wow64) return 'x64'
  // Client hints describe the CPU family and width separately. A reduced
  // user agent can report Intel even on an ARM Mac or Windows machine.
  if (cpu && !/^(arm(64)?|aarch64|x86(_64)?|amd64|x64)$/.test(cpu)) return
  if (!cpu && /riscv|ppc|s390|mips/i.test(identity)) return
  const arm = cpu ? /^(arm|aarch)/.test(cpu) :
    /arm|aarch64/i.test(identity) || (platform === 'Android' && !/x86|i[3-6]86|amd64/i.test(identity))
  const narrow = device.bitness ? device.bitness === '32' :
    /armv[5-7]|i[3-6]86|\bx86\b/i.test(identity) && !/x86[-_]64|wow64|win64/i.test(identity)
  return arm ? (narrow ? 'arm' : 'arm64') : (narrow ? 'x86' : 'x64')
}

function preferredFormats(platform: Platform, ua: string) {
  if (platform === 'Windows') return ['exe', 'msi']
  if (platform === 'macOS') return ['dmg']
  if (platform === 'Android') return ['apk']
  if (/ubuntu|debian|linux mint|pop!_os/i.test(ua)) return ['deb', 'AppImage']
  if (/fedora|centos|red hat|rhel|suse|rocky linux/i.test(ua)) return ['rpm', 'AppImage']
  return ['AppImage']
}

export function rankInstallers(catalogue: ReturnType<typeof installerCatalogue>, device: InstallerDevice) {
  const platform = devicePlatform(device)
  const group = catalogue.groups.find(item => item.platform === platform)
  const cpu = platform && deviceArchitecture(device, platform)
  const formats = platform ? preferredFormats(platform, device.userAgent) : []
  const compatible = group?.files.filter(file => {
    const arch = file.arch === 'amd64' || file.arch === 'x86_64' ? 'x64' :
      file.arch === 'aarch64' ? 'arm64' : file.arch
    return cpu && arch === cpu
  })
  const recommended = formats.map(format => compatible?.find(file => file.format === format)).find(Boolean)
  const others = catalogue.groups.filter(item => item !== group)
  if (group) {
    const files = group.files.filter(file => file !== recommended)
    if (files.length) others.unshift({ ...group, files })
  }
  return { version: catalogue.version, recommended, groups: others }
}

export async function readDevice(): Promise<InstallerDevice> {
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
