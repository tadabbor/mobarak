/** Scalable advances are in em. Verse ornaments occupy fixed CSS pixels. */
export type LineMeasure = { units: number; gaps: number; fixed?: number; extensions?: {extra: number; score: number}[]; ending?: boolean }
export const MIN_WORD_GAP = .12
export const MAX_WORD_GAP = .34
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
  // The same frame width must give the same reading size on consecutive
  // pages. Only the opening spread has a deliberately different scale.
  const base = opening
    ? Math.min(width/12, ...lines.map(({units,gaps,fixed=0}) => (width-fixed)/(units+.2*gaps)))
    : width/17.5
  const sizes = lines.map(({ units, gaps, fixed=0, extensions=[], ending=true }) => {
    const room = width-fixed
    const natural = (units + target*gaps) * base
    const trailing = ending && natural < room * .78
    // A moderately short last line may have room for a few preferred
    // joins. Leave genuinely short endings and the opening spread alone.
    const chosen: number[] = []
    if (!opening && gaps && (!trailing || natural >= room*.70)) {
      const spare = room/base - target*gaps
      for (const [i,{extra}] of extensions.entries()) {
        if (units + extra/2 > spare || units+extra+MIN_WORD_GAP*gaps > room/base) continue
        units += extra
        chosen.push(i)
      }
    }
    const largest = room / (units + (MIN_WORD_GAP + .015) * gaps)
    const minimumFit = room / (units + MAX_WORD_GAP * gaps)
    // Never enlarge a sparse line beyond the shared optical size to
    // justify it. Center leftover space once the gap budget is exhausted.
    const short = opening || !gaps || trailing
    const size = Math.min(base, largest)
    const gap = short ? .2 : Math.min(MAX_WORD_GAP, (room / size - units) / gaps)
    return { size, short, gap, justify: !short && minimumFit <= size, chosen }
  })
  return { base, sizes }
}
