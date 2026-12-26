/** Scalable advances are in em. Verse ornaments occupy fixed CSS pixels. */
export type LineMeasure = { units: number; gaps: number; fixed?: number; extensions?: number[]; ending?: boolean }
export const MIN_WORD_GAP = .12
export const MAX_WORD_GAP = .25
const target = .18

/** One safe joining point per word. Leave Quranic carriers and ligatures intact. */
export function kashidaSite(word: string) {
  if (word.replace(/\p{M}/gu,'').includes('لله')) return
  const sites = [...word.matchAll(/([كشسصضظبتثنيجحخعغفقلهم])([\u064b-\u0652]*)(?=[ابتثجحخدذرزسشصضطظعغفقكلمنهويىة])/gu)]
  return sites.map(m => {
    const index = m.index! + m[0].length
    const pair = m[1]+word[index]
    // Avoid disrupting an existing carrier, a small letter or lam-alef.
    if (/[ـٰۥۦ]/u.test(word) && pair !== 'كم') return { index, score: 0 }
    const score = pair === 'لا' ? 0 : /^(كم|كل|كت|كذ|كن|كب|كي|لك|شى|شي|ظي)$/.test(pair) ? 5 :
      /[سشصض]/.test(m[1]) ? 4 : /[بتثني]/.test(m[1]) ? 3 : 1
    return { index, score }
  }).filter(site=>site.score).sort((a,b)=>b.score-a.score || b.index-a.index)[0]
}

export function mushafType(width: number, lines: LineMeasure[], opening: boolean) {
  const ideal = lines.map(({ units, gaps, fixed=0 }) => (width-fixed) / (units + target * gaps))
  const sorted = [...ideal].sort((a,b) => a-b)
  // Start close to the denser lines, filling spare space with shaped joins first.
  const base = opening ? Math.min(width / 12, sorted[0]) : Math.min(width / 13, sorted[Math.floor(sorted.length * .3)])
  const sizes = lines.map(({ units, gaps, fixed=0, extensions=[], ending=true }) => {
    const room = width-fixed
    const short = opening || (ending && room/(units+.34*gaps) > base * 1.16) || !gaps
    let count = 0
    if (!short) {
      const spare = room/base - target*gaps
      for (const extra of extensions) {
        if (units + extra/2 > spare || units+extra+MIN_WORD_GAP*gaps > room/base) break
        units += extra
        count++
      }
    }
    const smallest = room / (units + MAX_WORD_GAP * gaps)
    const largest = room / (units + (MIN_WORD_GAP + .015) * gaps)
    return { size: short ? Math.min(base, largest) : Math.min(largest, Math.max(smallest, base)), short, count }
  })
  return { base, sizes }
}
