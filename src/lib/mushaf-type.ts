/** Scalable advances are in em. Verse ornaments occupy fixed CSS pixels. */
export type LineMeasure = { units: number; gaps: number; fixed?: number; extensions?: {extra: number; rank?: number}[]; ending?: boolean }
export const MIN_WORD_GAP = .12
export const MAX_WORD_GAP = .34
const target = .18

/** Prefer a single join, keeping additional distinct sites for sparse lines. */
export function kashidaSites(word: string) {
  if (word.replace(/\p{M}/gu,'').includes('لله')) return []
  const sites = [...word.matchAll(/([كشسصضظبتثنيجحخعغفقلهم])([\u064b-\u0652]*)(?=[ابتثجحخدذرزسشصضطظعغفقكلمنهويىة])/gu)]
  return sites.map(m => {
    const index = m.index! + m[0].length
    const pair = m[1]+word[index]
    // Avoid disrupting an existing carrier, a small letter or lam-alef.
    if (/[ـٰۥۦ]/u.test(word) && pair !== 'كم') return { index, score: 0 }
    const score = pair === 'لا' ? 0 : /^(كم|كل|كت|كذ|كن|كب|كي|لك|شى|شي|ظي)$/.test(pair) ? 5 :
      /[سشصض]/.test(m[1]) ? 4 : /[بتثني]/.test(m[1]) ? 3 : 1
    return { index, score }
  }).filter(site=>site.score).sort((a,b)=>b.score-a.score || b.index-a.index)
}

export function naturalEnding(surah: number, ayah: number, verseCount: number) {
  return surah >= 106 && (ayah === verseCount || (surah === 114 && ayah === 5))
}

export function mushafType(width: number, lines: LineMeasure[], opening: boolean, strokeWidth = 0, punctuation = false) {
  // The same frame width must give the same reading size on consecutive
  // pages. Only the opening spread has a deliberately different scale.
  const base = opening
    ? Math.min(width/12, ...lines.map(({units,gaps,fixed=0}) => (width-fixed)/(units+.2*gaps)))
    // Reserve half an em for editorial marks across the entire spread.
    // Per-line fitting still handles denser rows and fixed verse markers.
    : width / (punctuation ? 18 : 17.5)
  const sizes = lines.map(({ units, gaps, fixed=0, extensions=[], ending=false }) => {
    const room = width-fixed
    const natural = (units + target*gaps) * base
    const trailing = ending && natural < room * .70
    // Only the short closing lines at the very end of the Quran may float.
    const chosen: number[] = []
    if (gaps && !trailing) {
      const spare = room/base - target*gaps
      for (const [i,{extra, rank = 0}] of extensions.entries()) {
        // Use the preferred join on each word before adding secondary ones.
        if (rank && units + MAX_WORD_GAP*gaps >= room/base) break
        if (units + extra/2 > spare || units+extra+MIN_WORD_GAP*gaps > room/base) continue
        units += extra
        chosen.push(i)
      }
      // A few very short lines (especially on the opening spread) run out
      // of distinct joins. Extend those evenly before widening the gaps.
      if (strokeWidth > 0 && chosen.length) {
        const needed = Math.ceil((room/base - units - MAX_WORD_GAP*gaps) / strokeWidth)
        const sites = chosen.length
        const repeats = Math.min(needed, sites * (opening ? 5 : 1))
        for (let i = 0; i < repeats && units + strokeWidth <= spare; i++) {
          chosen.push(chosen[i % sites])
          units += strokeWidth
        }
      }
    }
    const largest = room / (units + (MIN_WORD_GAP + .015) * gaps)
    const short = !gaps || trailing
    const size = Math.min(base, largest)
    const gap = short ? .2 : Math.min(MAX_WORD_GAP, (room / size - units) / gaps)
    return { size, short, gap, justify: !short, chosen }
  })
  return { base, sizes }
}
