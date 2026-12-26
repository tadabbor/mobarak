import { currentLanguage, languageName } from './i18n'
import { getResource, normalizeResourceText, RESOURCES } from './resources'
import { EXTRA_TRANSLATIONS, TRANSLATION_IDS } from './translations'
import { hasOpening, AUDIO_SOURCES, AUDIO_TRANSLATIONS, type Reciter } from './recitation'
import type { Meta } from './quran'
import type { DownloadedPack, Manifest } from './downloads'
import type { DownloadedRecitation } from './recitation-storage'

export const categories = ['audio','spoken','text','tafsir','dictionary'] as const
export type LibraryItem = {
  id: string; title: string; language: string; category: typeof categories[number]
  search: string; status: 'included' | 'saved' | 'partial' | 'available'
  total: number; count: number; bytes: number; remaining?: number
  source?: Reciter; surah?: number; pack?: DownloadedPack
}
export function normalizeDownload(value: string) {
  return normalizeResourceText(value).replace(/[۰-۹٠-٩]/g, c => String(c.charCodeAt(0) & 15))
    .replace(/[\p{M}ـ\u200d]/gu,'').replace(/ى/g,'ی')
}
export function matchesDownload(item: LibraryItem, query: string) {
  return normalizeDownload(query).split(/\s+/).every(word =>
    /^\d+$/.test(word) ? Number(word) === item.surah : item.search.includes(word))
}

export function libraryItems(meta: Pick<Meta,'surahs'>, manifest: Manifest, packs: DownloadedPack[], audio: DownloadedRecitation[]) {
  const rows: LibraryItem[] = []
  const languages = new Map<string,string>()
  function add(row: Omit<LibraryItem,'status'>, included = false) {
    const { language, total, count } = row
    if (!languages.has(language)) languages.set(language, [language, languageName(language), languageName(language,currentLanguage()),languageName(language,'en')].join(' '))
    rows.push({ ...row, search: normalizeDownload([row.title,row.search,languages.get(language)].join(' ')).replace(/\s/g,''),
      status: included ? 'included' : count === total && total > 0 ? 'saved' : count || row.bytes ? 'partial' : 'available' })
  }
  const recorded = new Map(audio.map(r => [r.reciterId + ':' + r.surah,r]))
  for (const source of AUDIO_SOURCES) {
    const spoken = AUDIO_TRANSLATIONS.find(r => r.id === source.id)
    const resource = getResource('reciter:' + source.id)
    for (const s of meta.surahs) {
      const id = source.id + ':' + s.n
      const saved = recorded.get(id)
      const opening=hasOpening(s.n,source)
      add({ id, source, surah: s.n, title: source.name, category: spoken ? 'spoken' : 'audio',
        language: spoken?.language ?? 'ar', search: [s.ar,s.fa,spoken?.narrator,resource?.creator,resource?.title,resource?.keywords?.join(' ')].join(' '),
        total: s.vc + Number(opening), count: (saved?.count ?? 0) + Number(opening && !!saved?.opening), bytes: saved?.bytes ?? 0 })
      recorded.delete(id)
    }
  }
  for (const [id, saved] of recorded) {
    add({ id, title: saved.reciterId, surah: saved.surah, language:'ar', category:'audio', search:'',
      total: meta.surahs[saved.surah-1]?.vc ?? saved.count, count:saved.count, bytes:saved.bytes })
  }
  const defaults = new Set(TRANSLATION_IDS.filter(id => !EXTRA_TRANSLATIONS.some(r => r.id === id)).map(id => 'translation:' + id))
  const groups = new Set(Object.keys(manifest.groups))
  for (const resource of RESOURCES) {
    if (resource.kind === 'translation' || resource.kind === 'tafsir' || resource.kind === 'lexicon')
      groups.add(resource.id.replace(/^book:/,''))
  }
  for (const id of groups) {
    if (id === 'core') continue
    const resource = getResource(id) ?? getResource('book:' + id)
    const files = manifest.groups[id]
    const included = id === 'tahqiq' || defaults.has(id)
    const pack = packs.find(p => p.id === id)
    const category = resource?.kind === 'tafsir' ? 'tafsir' : id.startsWith('translation:') ? 'text' : 'dictionary'
    add({ id, title: resource?.title ?? id, language: resource?.language ?? 'ar', category,
      search: [resource?.name, resource?.creator,resource?.keywords?.join(' ')].join(' '), pack,
      total: files?.length ?? 0, count: pack?.count ?? 0, bytes: pack?.bytes ?? 0,
      remaining: pack?.remaining ?? files?.reduce((n,f) => n + f.bytes,0) }, included)
  }
  return rows
}
