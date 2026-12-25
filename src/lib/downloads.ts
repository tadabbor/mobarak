const DATA_CACHES = ['quran-offline-packs-v1', 'quran-native-data-v1', 'quran-startup-v1']
type FileInfo = { url: string; bytes: number; sha256?: string }
export type Manifest = { groups: Record<string, FileInfo[]> }
export type DownloadedPack = {
  id: string; count: number; total: number; bytes: number; remaining: number
  files: { cache: string; url: string }[]
}

export async function downloadManifest(): Promise<Manifest> {
  const response = await fetch('/offline-manifest.json')
  if (!response.ok) throw Error('manifest-unavailable')
  return response.json()
}

// Cache keys percent-encode Arabic filenames. Count a file once for progress,
// but include every stored copy in the deletion estimate.
export async function listDownloadedPacks(manifest?: Manifest): Promise<DownloadedPack[]> {
  const { groups } = manifest ?? await downloadManifest()
  const paths = new Map<string, { pack: DownloadedPack; file: FileInfo }>()
  const packs: DownloadedPack[] = []
  const seen = new Set<string>()
  for (const [id, files] of Object.entries(groups)) {
    if (id === 'core' || id === 'tahqiq') continue
    const pack: DownloadedPack = { id, count: 0, total: files.length, bytes: 0, files: [], remaining: files.reduce((n,f) => n + f.bytes, 0) }
    packs.push(pack)
    for (const file of files) paths.set(new URL(file.url, location.origin).pathname, { pack, file })
  }
  const existing = new Set(await caches.keys())
  for (const name of DATA_CACHES.filter(name => existing.has(name))) {
    const cache = await caches.open(name)
    const requests = await cache.keys()
    let index = 0
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (index < requests.length) {
        const request = requests[index++]
        const url = new URL(request.url)
        const entry = paths.get(url.pathname)
        if (!entry || url.origin !== location.origin) continue
        const { pack, file } = entry
        pack.files.push({ cache: name, url: request.url })
        pack.bytes += file.bytes
        if (seen.has(url.pathname)) continue
        if (file.sha256) {
          const saved = await cache.match(request)
          if (!saved?.ok) continue
          const hash = saved.headers.get('x-content-sha256') ??
            Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await saved.arrayBuffer())), b => b.toString(16).padStart(2,'0')).join('')
          if (hash !== file.sha256) continue
        }
        seen.add(url.pathname)
        pack.count++
        pack.remaining -= file.bytes
      }
    }))
  }
  return packs.filter(pack => pack.files.length)
}

export async function deleteDownloadedPack(pack: DownloadedPack) {
  if (pack.id === 'core' || pack.id === 'tahqiq') throw Error('protected-pack')
  for (const name of new Set(pack.files.map(f => f.cache))) {
    if (!DATA_CACHES.includes(name)) throw Error('invalid-cache')
    const cache = await caches.open(name)
    for (const file of pack.files.filter(f => f.cache === name)) {
      if (new URL(file.url).origin !== location.origin) throw Error('invalid-cache')
      await cache.delete(file.url)
    }
  }
}
