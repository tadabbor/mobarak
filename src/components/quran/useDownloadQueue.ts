'use client'

import { useSyncExternalStore } from 'react'
import { deleteDownloadedPack } from '@/lib/downloads'
import { cacheNativeVerse, nativeCommand, nativeRecitationAvailable } from '@/lib/native-recitation'
import { hasOpening } from '@/lib/recitation'
import { deleteRecitation, getVerseAudio } from '@/lib/recitation-storage'
import { readStored, writeStored } from '@/lib/reader-storage'
import type { LibraryItem } from '@/lib/download-library'
import { downloadOffline } from './OfflineSettings'

// Keep an active transfer alive across drawer/tab changes. Only pending IDs
// survive reload. A fresh inventory supplies the remaining work on resume.
const pendingKey = 'mushaf.download-queue.v1'
export function pendingDownloads(): string[] {
  const values = readStored<unknown>(pendingKey, [])
  return Array.isArray(values) ? values.filter(v => typeof v === 'string') : []
}
type State = { busy: boolean; removing: boolean; progress: number; total: number; title: string; message: string; revision: number }
let state: State = { busy:false, removing:false, progress:0, total:0, title:'', message:'', revision:0 }
let controller: AbortController | undefined
const listeners = new Set<() => void>()
function publish(change: Partial<State>) {
  state = { ...state, ...change }
  listeners.forEach(fn => fn())
}
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
const snapshot = () => state
export const useDownloadQueue = () => useSyncExternalStore(subscribe, snapshot, snapshot)
export function pauseQueue() { controller?.abort() }

function remember(id: string, remove: boolean) {
  const key = id.startsWith('translation:') ? 'offline-optional-translations' : 'offline-optional-books'
  const value = readStored<string[]>(key, [])
  const ids = new Set(Array.isArray(value) ? value : [])
  if (remove) ids.delete(id)
  else ids.add(id)
  writeStored(key, [...ids])
}

async function transfer(item: LibraryItem, signal: AbortSignal, done: (n: number) => void) {
  if (item.source && item.surah) {
    const first = hasOpening(item.surah, item.source) ? 0 : 1
    for (let a = first; a < first + item.total; a++) {
      signal.throwIfAborted()
      const { blob } = await getVerseAudio(item.surah, a, signal, true, item.source)
      if (nativeRecitationAvailable()) await cacheNativeVerse(blob, { r:item.source.id, s:item.surah, a }, true)
      done(a - first + 1)
    }
  } else {
    await downloadOffline([item.id], done, signal)
    remember(item.id, false)
  }
}

async function remove(item: LibraryItem) {
  if (item.surah) {
    const id = item.source?.id ?? item.title
    if (nativeRecitationAvailable()) await nativeCommand({ op:'deleteCache', r:id, s:item.surah })
    await deleteRecitation(item.surah, { id })
  } else if (item.pack) {
    await deleteDownloadedPack(item.pack)
    remember(item.id, true)
  }
}

export async function runQueue(items: LibraryItem[], removing = false) {
  if (state.busy || !items.length) return
  const queue = items.filter(item => item.status !== 'included' && (removing ? item.bytes > 0 : item.status !== 'saved' && item.total && (!item.surah || item.source)))
  if (!queue.length) return
  const pending = new Set([...pendingDownloads(), ...(removing ? [] : queue.map(item => item.id))])
  const save = () => writeStored(pendingKey,[...pending])
  if (!removing) save()
  controller = new AbortController()
  const { signal } = controller
  publish({ busy:true, removing, message:'', progress:0, total:queue.reduce((n,r) => n + (removing ? 1 : r.total),0) })
  const offline = () => { if (!removing) pauseQueue() }
  window.addEventListener('offline', offline)
  try {
    if (!removing) {
      if (!navigator.onLine) throw Error('offline')
      const estimate = await navigator.storage?.estimate?.().catch(() => undefined)
      if (estimate?.quota && estimate.quota - (estimate.usage ?? 0) < queue.reduce((n,r) => n + (r.remaining ?? 0),0)) throw Error('quota')
      void navigator.storage?.persist?.().catch(() => false)
    }
    // One active resource. Pack workers already bound their file concurrency.
    let completed = 0
    for (const item of queue) {
      signal.throwIfAborted()
      publish({ title:item.title })
      if (removing) await remove(item)
      else await transfer(item, signal, n => publish({ progress:completed+n }))
      completed += removing ? 1 : item.total
      pending.delete(item.id)
      publish({ progress:completed })
    }
    publish({ message:removing ? '' : 'ui.026091c23f' })
  } catch (error) {
    const quota = error instanceof Error && (error.message === 'quota' || error.name === 'QuotaExceededError')
    publish({ message:removing ? 'downloads.failed' : quota ? 'settings.quota' : !navigator.onLine ? 'settings.offline' : signal.aborted ? 'ui.f8960d4ff6' : 'ui.3d82b884ee' })
  } finally {
    save()
    controller = undefined
    window.removeEventListener('offline', offline)
    publish({ busy:false, revision:state.revision+1 })
  }
}
