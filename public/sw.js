// Reopen the saved reader immediately. Fresh documents enter through explicit updates.
const CACHE = 'quran-startup-v1'
const PACKS = 'quran-offline-packs-v1'
const SHELL = '/__last-successful-document'
const STUDY = '/__study-taha-document'
const CANDIDATE = '/__reader-update-candidate'
function shellFor(url) {
  const path = url.pathname
  if (/^\/study(?:\/taha)?\/?$/.test(path)) return STUDY
  if (/^\/about(?:\/index\.html)?\/?$/.test(path)) return '/__about-document'
  if (/^\/(?:q|search)?\/?$|^\/(?:p|page)\/\d+\/?$|^\/s\/\d+(?:\/a\/\d+(?:\/w\/\d+)?)?\/?$|^\/surah\/\d+(?:\/ayah\/\d+(?:\/word\/\d+)?)?\/?$/.test(path)) return SHELL
  return null
}
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil((async () => {
  // Repair notebooks left behind by a previous worker without losing offline access.
  await caches.open(CACHE).then(cache => markStale(cache, STUDY)).catch(() => {})
  await self.clients.claim()
})()))

const unavailable = () => new Response(`<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#faf4df"><title>قرآن مبارک</title><body style="margin:0;background:#faf4df;color:#0e2a22;font-family:system-ui;display:grid;place-content:center;min-height:100dvh;text-align:center;padding:0 24px;box-sizing:border-box"><h1>قرآن مبارک</h1><p>فایل‌های لازم برای باز کردن برنامه در دسترس نیستند. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.</p><button onclick="location.reload()" style="font:inherit;padding:12px;border:1px solid #0e2a22;border-radius:12px;background:transparent;color:inherit">تلاش دوباره</button></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })

const fetchWithDeadline = (request, options) => fetch(request, {
  ...options,
  signal: AbortSignal.timeout(6000),
})
const digest = async bytes => Array.from(
  new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
  byte => byte.toString(16).padStart(2, '0'),
).join('')

async function shellAssets(response) {
  const html = await response.clone().text()
  const tags = html.match(/<(?:script|link)\b[^>]*>/gi) || []
  const paths = new Set(tags.flatMap(tag => {
    if (/\snomodule\b/i.test(tag)) return []
    const path = tag.match(/\s(?:src|href)=["'](\/_next\/static\/[^"'<>\s]+?\.(?:js|css))["']/i)?.[1]
    return path ? [path] : []
  }))
  return [...paths].map(path => new URL(path, self.location.origin).href)
}

async function stageShell(cache, response) {
  if (!response.headers.get('content-type')?.includes('text/html')) throw new Error('Reader document unavailable')
  if (!cache) return
  const assets = await shellAssets(response)
  await Promise.all(assets.map(async asset => {
    if (await cache.match(asset)) return
    const result = await fetchWithDeadline(asset)
    if (!result.ok || result.headers.get('content-type')?.includes('text/html')) throw new Error('Reader asset unavailable')
    await cache.put(asset, result)
  }))
}

// Separate offline documents must advance together after a manual update.
// Mark the other document for a network attempt, keeping its working fallback.
async function markStale(cache, key) {
  if (await cache.match(key)) await cache.put(key + '-stale', new Response('1'))
}

async function savedDocument(cache, url) {
  const key = shellFor(url)
  if (key !== STUDY && key !== SHELL) return
  await cache.delete(key + '-stale')
  if (url.searchParams.has('_refresh')) {
    const other = key === STUDY ? SHELL : STUDY
    await markStale(cache, other)
  }
}

async function saveShell(cache, url, response) {
  if (!cache || !response.ok) return
  await stageShell(cache, response)
  await cache.put(shellFor(url), response)
  await savedDocument(cache, url)
}

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  const navigation = request.mode === 'navigate'
  const staticAsset = url.pathname.startsWith('/_next/static/')
  const font = /^\/(?:data\/)?fonts\//.test(url.pathname)
  const asset = url.pathname === '/offline-manifest.json' || staticAsset || font || ['/data/', '/icons/', '/images/', '/about/'].some(prefix => url.pathname.startsWith(prefix))
  if (navigation) {
    const alias = url.pathname.match(/^\/s=(\d+)\/?$/)
    if (alias) {
      const destination = new URL('/', url)
      destination.searchParams.set('s', alias[1])
      event.respondWith(Response.redirect(destination.href))
      return
    }
    if (!shellFor(url)) return
  } else if (!asset) return

  event.respondWith((async () => {
    const cache = await caches.open(CACHE).catch(() => null)
    const packs = navigation ? null : await caches.open(PACKS).catch(() => null)
    let saved = await cache?.match(navigation ? shellFor(url) : request).catch(() => null)
    const hasPriorShell = navigation && !!saved
    if (navigation && saved) {
      const assets = await shellAssets(saved).catch(() => null)
      const cachedAssets = assets && await Promise.all(assets.map(asset => cache.match(asset).catch(() => null)))
      if (!cachedAssets || cachedAssets.some(response => !response)) saved = null
    }
    const explicitUpdate = url.searchParams.has('_refresh') || url.searchParams.has('_startupRetry') ||
      (hasPriorShell && !!await cache.match(shellFor(url) + '-stale').catch(() => null))
    const layoutData = url.pathname === '/data/meta.json' || /^\/data\/surah\/\d+\.json$/.test(url.pathname)
    const revision = (layoutData || font) && url.searchParams.get('sha256')
    const logo = url.pathname === '/icons/app-logo-v3-maskable-512.png'
    if (saved && (navigation ? !explicitUpdate : staticAsset || font || layoutData || logo)) return saved
    const packed = await packs?.match(revision ? url.pathname : request).catch(() => null)
    if (packed && !revision) return packed
    if (revision) {
      // Legacy packs and visited files are usable when their bytes match this build.
      for (const candidate of [packed, await cache?.match(url.pathname).catch(() => null)]) {
        if (candidate && (candidate.headers.get('x-content-sha256') === revision ||
          await candidate.clone().arrayBuffer().then(digest).catch(() => null) === revision)) {
          await cache?.put(request, candidate.clone()).catch(() => {})
          return candidate
        }
      }
    }

    try {
      const response = await fetchWithDeadline(request, navigation ? { cache: 'no-store' } : undefined)
      if (response.type === 'opaqueredirect') return response
      if (!response.ok) return (!revision && packed) || saved || (navigation ? unavailable() : response)
      if (revision && await digest(await response.clone().arrayBuffer()) !== revision) throw new Error('Reader data version')
      if (navigation) {
        if (explicitUpdate && hasPriorShell && shellFor(url) === SHELL) {
          // The working shell stays active until the candidate has loaded its own fonts and data.
          await stageShell(cache, response)
          await cache.put(CANDIDATE, response.clone())
          // Navigation to study can precede the reader-ready message.
          if (url.searchParams.has('_refresh')) await markStale(cache, STUDY)
        } else {
          event.waitUntil(saveShell(cache, url, response.clone()).catch(() => {}))
        }
      } else if (cache) {
        try { await cache.put(request, response.clone()) } catch { /* Quota must not interrupt reading. */ }
      }
      return response
    } catch (error) {
      if (!revision && packed) return packed
      if (saved) return saved
      if (navigation) return unavailable()
      throw error
    }
  })())
})

// Keep the Quran readable before larger search indexes and books finish.
// "reading" is a subset of core, stored under the same verified cache keys.
const isReadingFile = file => /^\/data\/(?:meta\.json|surah\/\d+\.json|fonts\/[^/]+\.woff2)$/.test(file.url)

// Each verified file is committed independently, so interrupted downloads resume.
let syncing = Promise.resolve()
self.addEventListener('message', event => {
  if (event.data?.type !== 'DOWNLOAD_PACKS') return
  const port = event.ports[0]
  let paused = false
  if (port) port.onmessage = ({ data }) => { if (data?.pause) paused = true }
  const task = syncing.then(async () => {
    if (paused) throw new Error('paused')
    const response = await fetch('/offline-manifest.json', { cache: 'no-store', signal: AbortSignal.timeout(30000) })
    if (!response.ok) throw new Error('manifest')
    const manifest = await response.json()
    const cache = await caches.open(PACKS)
    const visited = await caches.open(CACHE)
    // The automatic first sync may precede the first visit to Downloads.
    await visited.put('/offline-manifest.json', Response.json(manifest)).catch(() => {})
    const files = event.data.groups.flatMap(group => {
      if (group === 'reading') return manifest.groups.core.filter(isReadingFile)
      return manifest.groups[group] || []
    })
    files.sort((a, b) => Number(isReadingFile(b)) - Number(isReadingFile(a)))
    let done = 0, cursor = 0
    const results = await Promise.allSettled(Array.from({ length: 6 }, async () => {
      while (!paused && cursor < files.length) {
        const file = files[cursor++]
        const url = new URL(file.url, self.location.origin).href
        const saved = await cache.match(url)
        if (saved?.headers.get('x-content-sha256') !== file.sha256) {
          const local = saved || await visited.match(url)
          const result = local?.ok && await digest(await local.clone().arrayBuffer()) === file.sha256
            ? local : await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(60000) })
          if (!result.ok) throw new Error('download')
          const bytes = await result.arrayBuffer()
          const hash = await digest(bytes)
          if (hash !== file.sha256) throw new Error('integrity')
          const headers = new Headers(result.headers)
          headers.delete('content-encoding'); headers.delete('content-length')
          headers.set('x-content-sha256', hash)
          await cache.put(url, new Response(bytes, { headers }))
        }
        port?.postMessage({ done: ++done, total: files.length })
      }
    }))
    if (paused) throw new Error('paused')
    const failure = results.find(result => result.status === 'rejected')
    if (failure) throw failure.reason
    port?.postMessage({ complete: true, total: files.length })
  }).catch(error => port?.postMessage({ error: error?.name === 'QuotaExceededError' ? 'quota' : 'download' }))
  syncing = task
  event.waitUntil(task)
})

// First visits may finish loading before this worker controls the document.
self.addEventListener('message', event => {
  if (event.data?.type !== 'CACHE_READER') return
  event.waitUntil((async () => {
    const url = new URL(event.data.document, self.location.origin)
    if (url.origin !== self.location.origin || !shellFor(url)) return
    const cache = await caches.open(CACHE)
    const assets = [...new Set(Array.isArray(event.data.assets) ? event.data.assets : [])].slice(0, 150)
    await Promise.allSettled(assets.map(async value => {
      const asset = new URL(value, self.location.origin)
      if (asset.origin !== self.location.origin || !/^\/(?:_next\/static|data\/(?:fonts|surah)|icons)\//.test(asset.pathname) && asset.pathname !== '/data/meta.json') return
      if (await cache.match(asset.href)) return
      const response = await fetchWithDeadline(asset.href)
      if (!response.ok) return
      const revision = asset.searchParams.get('sha256')
      if (revision && await digest(await response.clone().arrayBuffer()) !== revision) return
      await cache.put(asset.href, response)
    }))
    if (event.data.ready && shellFor(url) === SHELL) {
      const candidate = await cache.match(CANDIDATE)
      if (candidate?.url && candidate.url === event.data.navigation) {
        await cache.put(SHELL, candidate)
        await cache.delete(SHELL + '-stale')
        await cache.delete(CANDIDATE)
        return
      }
    }
    if (await cache.match(shellFor(url))) return
    const response = await fetchWithDeadline(url.href, { cache: 'no-store' })
    await saveShell(cache, url, response)
  })().catch(() => {}))
})
