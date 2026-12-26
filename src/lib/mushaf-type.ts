/** Scalable advances are in em. Verse ornaments occupy fixed CSS pixels. */
export type LineMeasure = { units: number; gaps: number; fixed?: number; ending?: boolean }
export const MIN_WORD_GAP = .12
export const MAX_WORD_GAP = .25
const target = .18

// Display-only joins identified in the supplied page 332 reference.
// Match both the corpus coordinate and the spelling. Identical words on
// other lines must not inherit these strokes when the viewport changes.
export function mushafSpelling({s,a,pos,t}: {s:number; a:number; pos:number; t:string}) {
  if (s === 22 && a === 1) {
    if (pos === 8) return t.replace(/^شَىْءٌ$/u, 'شَـىْءٌ')
    if (pos === 9) return t.replace(/^عَظِيمٌ/u, 'عَظِيـمٌ')
  }
  return t
}

export function mushafType(width: number, lines: LineMeasure[], opening: boolean) {
  const ideal = lines.map(({ units, gaps, fixed=0 }) => (width-fixed) / (units + target * gaps))
  const sorted = [...ideal].sort((a,b) => a-b)
  // Measure the reference spelling before fitting the line.
  const base = opening ? Math.min(width / 12, sorted[0]) : Math.min(width / 13, sorted[Math.floor(sorted.length * .3)])
  const sizes = lines.map(({ units, gaps, fixed=0, ending=true }) => {
    const room = width-fixed
    const short = opening || (ending && room/(units+.34*gaps) > base * 1.16) || !gaps
    const smallest = room / (units + MAX_WORD_GAP * gaps)
    const largest = room / (units + (MIN_WORD_GAP + .015) * gaps)
    return { size: short ? Math.min(base, largest) : Math.min(largest, Math.max(smallest, base)), short }
  })
  return { base, sizes }
}
