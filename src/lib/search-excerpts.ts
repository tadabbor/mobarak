import type { QuranSearchResult } from './quran-search'

export type Excerpt = { result: QuranSearchResult; ranges: [number, number][] }
const budget = 44

// Preserve the ranking of the first hit in each unit. Read its verses in Quran order.
export function groupSearchResults(results: QuranSearchResult[]) {
  const groups = new Map<string, QuranSearchResult[]>()
  for (const result of results) {
    const group = result.cooccurrenceGroup
    const key = group && (result.facetPositions?.length ?? 0) > 1
      ? [result.s, group.unit, group.from, group.to].join(':') : result.s + ':' + result.a
    const rows = groups.get(key)
    if (rows) rows.push(result)
    else groups.set(key, [result])
  }
  return Array.from(groups.values(), rows => rows.sort((a,b) => a.a - b.a))
}

export function fullExcerpts(rows: QuranSearchResult[]): Excerpt[] {
  return rows.map(result => ({result, ranges:[[0, result.words.length]]}))
}

// Windows use zero-based, end-exclusive word offsets. Never slice a Quran word.
export function searchExcerpts(rows: QuranSearchResult[]): Excerpt[] {
  if (!rows[0]?.cooccurrenceGroup || (rows[0].facetPositions?.length ?? 0) < 2 ||
      rows.reduce((n, row) => n + row.words.length, 0) <= budget) return fullExcerpts(rows)

  const hits = rows.flatMap(row => row.positions.map(pos => ({
    row, index:pos - 1, terms:row.facetPositions!.flatMap((positions, term) => positions.includes(pos) ? [term] : []),
  })))
  if (!hits.length) return fullExcerpts(rows.slice(0, 1))
  const chosen = new Set<typeof hits[number]>()
  const terms = new Map<number, typeof hits>()
  for (const hit of hits) for (const term of hit.terms) {
    if (!terms.has(term)) terms.set(term, [])
    terms.get(term)!.push(hit)
  }
  // Start with rare terms, preferring nearby occurrences for the remaining terms.
  const covered = new Set<number>()
  for (const [term, candidates] of [...terms].sort((a,b) => a[1].length - b[1].length)) {
    if (covered.has(term) || chosen.size >= budget) continue
    const distance = (hit: typeof hits[number]) => Math.min(...Array.from(chosen, other =>
      hit.row === other.row ? Math.abs(hit.index - other.index) : 1000 + Math.abs(hit.row.a - other.row.a)))
    const best = candidates.reduce((a,b) => distance(b) < distance(a) ? b : a)
    chosen.add(best)
    best.terms.forEach(value => covered.add(value))
  }
  // Leave room for surrounding words before spending space on repeated hits.
  for (const hit of hits) {
    if (chosen.size >= 5) break
    chosen.add(hit)
  }
  const visible = new Map<QuranSearchResult, Set<number>>()
  let remaining = budget
  for (const hit of chosen) visible.set(hit.row, new Set())
  for (let radius = 0; remaining; radius++) {
    let grew = false
    for (const {row, index} of chosen) {
      const positions = visible.get(row)!
      for (const i of [index - radius, index + radius]) {
        if (!remaining || i < 0 || i >= row.words.length || positions.has(i)) continue
        positions.add(i)
        remaining--
        grew = true
      }
    }
    if (!grew) break
  }
  const excerpts: Excerpt[] = []
  for (const result of rows) {
    const positions = visible.get(result)
    if (!positions) continue
    const ranges: [number, number][] = []
    for (const i of [...positions].sort((a,b) => a-b)) {
      const previous = ranges.at(-1)
      if (previous?.[1] === i) previous[1]++
      else ranges.push([i,i+1])
    }
    excerpts.push({ result, ranges })
  }
  return excerpts
}
