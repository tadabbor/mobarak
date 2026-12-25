/** Intrinsic widths include all glyphs, markers and inline padding, in em. */
export type LineMeasure = { units: number; gaps: number }
export const MIN_WORD_GAP = .11
export const MAX_WORD_GAP = .34

// Prefer one optical size. Only vary the type when the spaces would become
// too narrow or too wide. The opening spread has deliberately tapered lines.
export function mushafType(width: number, lines: LineMeasure[], opening: boolean) {
  const ideal = lines.map(({ units, gaps }) => width / (units + .2 * gaps))
  const sorted = [...ideal].sort((a,b) => a-b)
  const base = opening ? Math.min(width / 12, sorted[0]) : Math.min(width / 13, sorted[Math.floor(sorted.length / 2)])
  const sizes = lines.map(({ units, gaps }) => {
    const smallest = width / (units + MAX_WORD_GAP * gaps)
    const largest = width / (units + (MIN_WORD_GAP + .015) * gaps)
    const short = opening || smallest > base * 1.12 || !gaps
    return { size: short ? Math.min(base, largest) : Math.min(largest, Math.max(smallest, base)), short }
  })
  return { base, sizes }
}
