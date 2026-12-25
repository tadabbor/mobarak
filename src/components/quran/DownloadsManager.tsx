'use client'

import { useRef, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Download, RefreshCw, Trash2 } from 'lucide-react'
import { currentLanguage, languageName, t } from '@/lib/i18n'
import { toFa, type Meta } from '@/lib/quran'
import { AUDIO_SOURCES } from '@/lib/recitation'
import { downloadManifest, listDownloadedPacks } from '@/lib/downloads'
import { listDownloadedRecitations } from '@/lib/recitation-storage'
import { categories, libraryItems, matchesDownload, type LibraryItem } from '@/lib/download-library'
import { pauseQueue, pendingDownloads, runQueue, useDownloadQueue } from './useDownloadQueue'

const pageSize = 24
const size = (bytes?: number) => bytes === undefined ? t('settings.unknown') :
  toFa((bytes / 1048576).toFixed(2)) + ' ' + t('ui.9a29784b98')
const categoryName = (id: string) => t(id === 'tafsir' ? 'resource.tafsir' : 'settings.' + id)
const selectable = (row: LibraryItem) => row.status !== 'included' && !!(row.bytes || row.total)
const downloadable = (row: LibraryItem) => selectable(row) && row.status !== 'saved' && !!row.total && (!row.surah || !!row.source)
const fullSize = (row: LibraryItem) => row.remaining === undefined && row.status !== 'saved' ? undefined : row.bytes + (row.remaining ?? 0)

function confirmRemoval(items: LibraryItem[]) {
  const bytes = items.reduce((n,r) => n + r.bytes,0)
  if (window.confirm(toFa(items.length) + ' ' + t('settings.remove') + ' ' + size(bytes))) void runQueue(items,true)
}

export default function DownloadsManager({ meta }: { meta: Meta }) {
  const queue = useDownloadQueue()
  const library = useRef<HTMLElement>(null)
  function changePage(next: number) {
    setPage(next)
    library.current?.scrollIntoView({ block:'start' })
    library.current?.querySelector<HTMLInputElement>('input[type=search]')?.focus({ preventScroll:true })
  }
  const [rows,setRows] = useState<LibraryItem[]>([])
  const [revision,refresh] = useState(0)
  const [loaded,setLoaded] = useState('')
  const inventory = revision + ':' + queue.revision
  const loading = inventory !== loaded
  const [error,setError] = useState(false)
  const [online,setOnline] = useState(true)
  const [selection,setSelection] = useState(() => new Set(pendingDownloads()))
  const [filters,setFilters] = useState({ query:'', category:'', language:'', voice:'', surah:'', status:'', sort:'default' })
  const [page,setPage] = useState(0)
  const language = currentLanguage()
  useEffect(() => {
    const sync = () => {
      setOnline(navigator.onLine)
      if (!document.hidden) refresh(n => n+1)
    }
    window.addEventListener('online',sync)
    window.addEventListener('offline',sync)
    document.addEventListener('visibilitychange',sync)
    return () => {
      window.removeEventListener('online',sync)
      window.removeEventListener('offline',sync)
      document.removeEventListener('visibilitychange',sync)
    }
  },[])
  useEffect(() => {
    let live = true
    async function read() {
      const [packs,audio] = await Promise.allSettled([
        downloadManifest().then(async manifest => ({ manifest, stored:await listDownloadedPacks(manifest) })),
        listDownloadedRecitations(),
      ])
      if (!live) return
      const data = packs.status === 'fulfilled' ? packs.value : { manifest:{ groups:{} }, stored:[] }
      setRows(libraryItems(meta,data.manifest,data.stored,audio.status === 'fulfilled' ? audio.value : []))
      setError(packs.status === 'rejected' || audio.status === 'rejected')
      setLoaded(inventory)
      setOnline(navigator.onLine)
    }
    void read().catch(() => { if (live) { setError(true); setLoaded(inventory) } })
    return () => { live = false }
  },[meta,language,revision,queue.revision])

  const deferred = useDeferredValue(filters)
  const results = useMemo(() => {
    const { category,language,voice,surah,status,query,sort } = deferred
    const list = rows.filter(r => (!category || category === r.category) && (!language || language === r.language) &&
      (!voice || voice === r.source?.id) && (!surah || +surah === r.surah) && (!status || status === r.status) &&
      (!query || matchesDownload(r,query)))
    if (sort === 'name') {
      const collator = new Intl.Collator(currentLanguage())
      list.sort((a,b) => collator.compare(a.title,b.title))
    }
    if (sort === 'size') list.sort((a,b) => (fullSize(b) ?? -1) - (fullSize(a) ?? -1))
    return list
  },[rows,deferred])
  const filter = (key: keyof typeof filters,value: string) => {
    setFilters(old => ({ ...old, [key]:value }))
    setPage(0)
  }
  const selected = rows.filter(r => selection.has(r.id) && selectable(r))
  const downloads = selected.filter(downloadable)
  const removable = selected.filter(r => r.bytes > 0)
  const known = downloads.reduce((n,r) => n + (r.remaining ?? 0),0)
  const unknown = downloads.some(r => r.remaining === undefined)
  const pages = Math.ceil(results.length / pageSize)
  const index = Math.max(0, Math.min(page,pages-1))
  const languages = useMemo(() => [...new Set(rows.map(r => r.language))], [rows])
  const busy = loading || queue.busy || deferred !== filters
  const pending = useMemo(() => new Set(pendingDownloads()), [queue.revision,queue.busy])
  const unfinished = rows.filter(r => pending.has(r.id) && downloadable(r))
  const totals = useMemo(() => categories.map(category => ({
    category, bytes:rows.reduce((n,r) => r.category === category ? n+r.bytes : n,0)
  })).filter(group => group.bytes > 0), [rows])
  return <section ref={library} className="download-library" aria-label={t('downloads.manage')}>
    <header className="flex items-center justify-between">
      <h3>{t('downloads.manage')}</h3>

      <button type="button" className="icon-btn" disabled={busy} aria-label={t('ui.be9b8b4f2b')} onClick={() => { refresh(n=>n+1) }}><RefreshCw size={18}/></button>
    </header>
    <div className="library-overview">
      <div className="flex flex-wrap gap-3 items-center">
        <strong className="text-lg">{size(totals.reduce((n,r) => n+r.bytes,0))}</strong>
        {(['saved','partial'] as const).map(status => <small key={status}>{t('settings.'+status)} {toFa(rows.filter(r=>r.status===status).length)}</small>)}
      </div>
      <p className="text-xs leading-6">{t('downloads.bundled')}</p>
      {totals.length > 0 && <>
        <div className="flex h-2 gap-0.5 my-2" aria-hidden="true">{totals.map(r=><span key={r.category} data-category={r.category} style={{flex:r.bytes}} />)}</div>
        <div className="flex flex-wrap gap-3">{totals.map(r=><small key={r.category}><i className="inline-block size-2 me-1 rounded-full" data-category={r.category}/>{categoryName(r.category)} {size(r.bytes)}</small>)}</div>
      </>}
    </div>
    <input type="search" aria-label={t('settings.search')} placeholder={t('settings.search')} value={filters.query} onChange={e=>filter('query',e.target.value)} />
    <div className="library-filters">
      <select aria-label={t('settings.category')} value={filters.category} onChange={e=>filter('category',e.target.value)}>
        {['all',...categories].map(id=><option key={id} value={id==='all'?'':id}>{categoryName(id)}</option>)}
      </select>
      <select aria-label={t('settings.languages')} value={filters.language} onChange={e=>filter('language',e.target.value)}>
        <option value="">{t('settings.languages')}</option>
        {languages.map(id=><option key={id} value={id}>{languageName(id,language)}</option>)}
      </select>
      <select aria-label={t('settings.voices')} value={filters.voice} onChange={e=>filter('voice',e.target.value)}>
        <option value="">{t('settings.voices')}</option>
        {AUDIO_SOURCES.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
      </select>
      <select aria-label={t('searchP3.scopeAllSurahs')} value={filters.surah} onChange={e=>filter('surah',e.target.value)}>
        <option value="">{t('searchP3.scopeAllSurahs')}</option>
        {meta.surahs.map(s=><option key={s.n} value={s.n}>{toFa(s.n)} {s.ar}</option>)}
      </select>
      <select aria-label={t('settings.status')} value={filters.status} onChange={e=>filter('status',e.target.value)}>
        <option value="">{t('settings.status')}</option>
        {['available','partial','saved','included'].map(id=><option key={id} value={id}>{t('settings.'+id)}</option>)}
      </select>
      <select aria-label={t('settings.sort')} value={filters.sort} onChange={e=>filter('sort',e.target.value)}>
        {['default','name','size'].map(id=><option key={id} value={id}>{t('settings.'+(id==='default'?'sort':id))}</option>)}
      </select>
    </div>
    <div className="library-actions">
      <button className="chip" disabled={busy || !results.some(selectable)} onClick={()=>setSelection(new Set([...selection,...results.filter(selectable).map(r=>r.id)]))}>{t('settings.select')} ({toFa(results.length)})</button>
      <button className="chip" disabled={!selection.size || busy} onClick={()=>setSelection(new Set())}>{t('settings.clear')}</button>
      {downloads.length > 0 && <p className="w-full">{t('settings.remaining')} {toFa(downloads.length)} ۔ {known > 0 && size(known)} {unknown && t('settings.unknown')}</p>}
      {downloads.length > 0 && <button className="chip" disabled={busy || !online} onClick={()=>void runQueue(downloads)}><Download size={16}/>{t('settings.download')}</button>}
      {unfinished.length > 0 && !busy && <button className="chip" disabled={!online} onClick={()=>void runQueue(unfinished)}>{t('settings.resume')} ({toFa(unfinished.length)})</button>}
      {removable.length > 0 && <button className="chip" disabled={busy} onClick={()=>confirmRemoval(removable)}><Trash2 size={16}/>{t('auto.remove')} ({toFa(removable.length)}) {size(removable.reduce((n,r)=>n+r.bytes,0))}</button>}
      {queue.busy && <>
        <progress value={queue.progress} max={queue.total} aria-label={queue.title}/>
        <span>{queue.title} {toFa(queue.progress)} / {toFa(queue.total)}</span>
        {!queue.removing && <button className="chip" onClick={pauseQueue}>{t('ui.f8960d4ff6')}</button>}
      </>}
      <p role="status">{loading ? t('ui.069a6fab08') : !online ? t('settings.offline') : queue.message && t(queue.message)}</p>
      {error && <p role="alert">{t('downloads.failed')}</p>}
    </div>
    <div className="library-items">
    {results.slice(index*pageSize,(index+1)*pageSize).map(row=>{
      const name = row.surah ? row.title+' ۔ '+toFa(row.surah)+' '+meta.surahs[row.surah-1]?.ar : row.title
      return <div key={row.id} className="library-row" data-resource={row.id}>
        <label>
          <input type="checkbox" checked={selection.has(row.id)} disabled={busy || !selectable(row)} onChange={e=>{
            const next=new Set(selection)
            if(e.target.checked) next.add(row.id)
            else next.delete(row.id)
            setSelection(next)
          }}/>
          <span><b dir="auto">{name}</b>
            <small>{categoryName(row.category)} ۔ {languageName(row.language,language)} ۔ {t('settings.'+row.status)}</small>
            {row.status !== 'included' && <small>{row.total > 0 && t('downloads.files',{count:toFa(row.count),total:toFa(row.total)})} {row.bytes > 0 && size(row.bytes)} {downloadable(row) && <>{t('settings.remaining')} {size(row.remaining)}</>}</small>}
          </span>
        </label>
        {downloadable(row) && <button className="icon-btn" aria-label={t('settings.download')+' '+name} disabled={busy || !online} onClick={()=>{setSelection(new Set([...selection,row.id]));void runQueue([row])}}><Download size={18}/></button>}
        {row.bytes > 0 && <button className="icon-btn" aria-label={t('auto.remove')+' '+name} disabled={busy} onClick={()=>confirmRemoval([row])}><Trash2 size={18}/></button>}
      </div>
    })}
    </div>
    {pages>1 && <nav className="flex items-center justify-center gap-3">
      <button className="chip" disabled={!index} onClick={()=>changePage(index-1)}>{t('settings.previous')}</button>
      {toFa(index+1)} / {toFa(pages)}
      <button className="chip" disabled={index+1>=pages} onClick={()=>changePage(index+1)}>{t('settings.next')}</button>
    </nav>}
  </section>
}
