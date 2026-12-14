import type { SearchVerse } from './quran-search'
import type { SearchCorpus } from './quran-search-session'
import { splitWord } from './word-parts'

export type CorpusToken = { text: string; pos: number; part: 1 | 2 }
export type SearchIndex = Map<SearchVerse, CorpusToken[]>

// v3 stores individual lexical tokens. Only the reader and morphology lookups
// use the original one-based word positions. Local surahs and v2 caches still
// arrive as reader words and enter the same index here.
export function indexVerses(verses: SearchVerse[], waw: Record<string, number[]> = {}, separated = false) {
  const index: SearchIndex = new Map()
  for (const row of verses) {
    const [s, a, words] = row
    const prefixes = new Set(waw[`${s}:${a}`])
    const tokens: CorpusToken[] = []
    const original: string[] = []
    for (let i = 0, pos = 1; i < words.length; i++, pos++) {
      let stem = words[i]
      let prefix = ''
      if (prefixes.has(pos)) {
        if (separated) {
          prefix = stem
          stem = words[++i]
          if (!stem) throw new Error('Missing stem in search corpus')
        } else {
          const parts = splitWord({ t: stem, wa: true })
          prefix = parts.prefix
          stem = parts.stem
        }
        if (prefix) tokens.push({ text: prefix, pos, part: 1 })
      }
      if (stem) tokens.push({ text: stem, pos, part: 2 })
      if (separated) original.push(prefix + stem)
    }
    index.set(separated ? [s, a, original] : row, tokens)
  }
  return index
}

export function decodeSearchCorpus(value: unknown): SearchCorpus {
  const data = value as SearchCorpus & { version: number }
  if (!Array.isArray(data?.verses) || !data.waw || !data.morphology) throw new Error('Invalid search corpus')
  if (data.version !== 2 && data.version !== 3) throw new Error('Unsupported search corpus')
  const index = indexVerses(data.verses, data.waw, data.version === 3)
  return { verses: [...index.keys()], morphology: data.morphology, waw: data.waw, index }
}
