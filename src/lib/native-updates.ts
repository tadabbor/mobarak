import { nativeReleaseStatus } from './app-releases'
import { fetchInstallerRelease, installerCatalogue, installerVersion, rankInstallers, readDevice } from './native-installers'

export function browserGuide(ua: string, touches: number) {
  if (/iPad|iPhone|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touches > 1)) return 'ios'
  if (/Android/i.test(ua)) return 'android'
  if (/Edg\//i.test(ua)) return 'edge'
  if (/Firefox/i.test(ua)) return 'firefox'
  if (/Safari/i.test(ua) && !/Chrom|Edg/i.test(ua)) return 'safari'
  return 'desktop'
}

// Embedded browsers often include Chrome or Safari in their user agent,
// but cannot expose the system browser's install menu.
export function embeddedBrowser(ua: string) {
  return /; wv\)|FBAN|FBAV|Instagram|Telegram|Line\/|MicroMessenger|\bBale\//i.test(ua) ||
    (/iPhone|iPad|iPod/i.test(ua) && /AppleWebKit/i.test(ua) && !/Safari/i.test(ua))
}

type Store = 'play' | 'bazaar' | 'microsoft'
export function storeListing(store: Store, id?: string) {
  if (!id) return
  if (store === 'microsoft') return /^[a-z0-9]{10,14}$/i.test(id) ? 'https://apps.microsoft.com/detail/' + id : undefined
  if (!/^[a-z]\w*(\.[a-z]\w*)+$/i.test(id)) return
  return (store === 'play' ? 'https://play.google.com/store/apps/details?id=' : 'https://cafebazaar.ir/app/') + id
}

// Only offer public listings once the corresponding store has published them.
export const listings = {
  play: storeListing('play', process.env.NEXT_PUBLIC_PLAY_PACKAGE),
  bazaar: storeListing('bazaar', process.env.NEXT_PUBLIC_BAZAAR_PACKAGE),
  microsoft: storeListing('microsoft', process.env.NEXT_PUBLIC_MICROSOFT_PRODUCT),
}

export type NativeInfo = {
  source: Store | 'github' | 'unknown'
  status: 'latest' | 'available' | 'unknown'
  version?: string
  url?: string
  abi?: string
}
type Command = { op: 'check' | 'open'; url?: string }
type UpdateWindow = Window & {
  QuranNativeUpdates?: { postMessage: (data: string) => void; onmessage?: (event: {data: string}) => void }
  __TAURI_INTERNALS__?: { invoke: (cmd: string, args: Command) => Promise<NativeInfo> }
}

let serial = 0
const waiting = new Map<number, (info: NativeInfo & {error?: boolean}) => void>()
function nativeCommand(command: Command, signal: AbortSignal): Promise<NativeInfo> {
  const { QuranNativeUpdates: bridge, __TAURI_INTERNALS__: tauri } = window as UpdateWindow
  if (bridge || tauri) return new Promise((resolve, reject) => {
    const id = ++serial
    const finish = (result?: NativeInfo & {error?: boolean}) => {
      waiting.delete(id)
      signal.removeEventListener('abort', abort)
      if (!result || result.error) reject(new Error('native-update'))
      else resolve(result)
    }
    const abort = () => finish()
    signal.throwIfAborted()
    signal.addEventListener('abort', abort, { once: true })
    if (bridge) {
      waiting.set(id, finish)
      bridge.onmessage = event => {
        let result
        try { result = JSON.parse(event.data) } catch { return }
        if (typeof result?.id === 'number') waiting.get(result.id)?.(result)
      }
      try { bridge.postMessage(JSON.stringify({ ...command, id })) } catch { abort() }
    } else {
      tauri!.invoke('installer_update', command).then(finish, abort)
    }
  })
  // Browser preview of a static export. A missing Android bridge cannot attest ownership.
  return Promise.resolve({source: /Android/i.test(navigator.userAgent) ? 'unknown' : 'github', status: 'unknown'})
}

export async function nativeUpdate(installed: string, signal: AbortSignal, command = nativeCommand): Promise<NativeInfo> {
  const result = await command({op: 'check'}, signal)
  if (result.source !== 'github') return result
  const [release, device] = await Promise.all([fetchInstallerRelease(signal), readDevice()])
  const assets = release.assets?.map(file => file.name) ?? []
  const status = nativeReleaseStatus(installed, assets)
  if (status !== 'available') return {source: 'github', status}
  const catalogue = installerCatalogue(release)
  const file = result.abi
    ? catalogue.groups.find(group => group.platform === 'Android')?.files.find(item => item.arch === result.abi)
    : rankInstallers(catalogue, device).recommended
  if (!file) return {source: 'github', status: 'unknown'}
  return {source: 'github', status, version: installerVersion(assets), url: file.url}
}

export async function openNativeUpdate(info: NativeInfo) {
  if (info.source === 'unknown') return
  if (info.source === 'github' && !info.url) throw new Error('missing-download')
  const host = window as UpdateWindow
  if (!host.QuranNativeUpdates && !host.__TAURI_INTERNALS__ && info.url) {
    window.open(info.url, '_blank', 'noopener,noreferrer')
    return
  }
  await nativeCommand({op:'open', url:info.url}, AbortSignal.timeout(10000))
}
