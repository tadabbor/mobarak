import { quranCopyText } from './verse-copy'

/** Scalable advances are in em. Verse ornaments occupy fixed CSS pixels. */
export type LineMeasure = { units: number; gaps: number; fixed?: number; extensions?: {extra: number; score: number}[]; ending?: boolean }
export const MIN_WORD_GAP = .12
export const MAX_WORD_GAP = .25
const target = .18

/** One join per word, adjacent to a letter the reader prefers. Keep the
 * base letter with its marks, and never bridge a non-joining letter. */
export function kashidaSite(word: string) {
  const sites = word.matchAll(/([بتثجحخسشصضطظعغفقكلمنهي])[\u064b-\u0652]*(?=[ابتثجحخدذرزسشصضطظعغفقكلمنهويىة])/gu)
  let best: {index:number; score:number} | undefined
  for (const match of sites) {
    const index = match.index! + match[0].length
    const right = match[1]
    const final = /^[ىيكن]\p{M}*$/u.test(word.slice(index))
    // Preserve alif carriers and conventional spellings in copied text.
    if (!final && /[ـٰۥۦ]/u.test(word)) continue
    const score = final ? 4 : right === 'ك' ? 3 : right === 'ن' || right === 'ي' ? 2 : 0
    if (!score) continue
    if (/[ـٰۥۦ]/u.test(word) && quranCopyText(word) !== quranCopyText(word.slice(0,index)+'ـ'+word.slice(index))) continue
    if (!best || score > best.score) best = {index,score}
  }
  return best
}

export function mushafType(width: number, lines: LineMeasure[], opening: boolean) {
  const ideal = lines.map(({ units, gaps, fixed=0 }) => (width-fixed) / (units + target * gaps))
  const sorted = [...ideal].sort((a,b) => a-b)
  // Start close to the denser lines, filling spare space with shaped joins first.
  const base = opening ? Math.min(width / 12, sorted[0]) : Math.min(width / 13, sorted[Math.floor(sorted.length * .3)])
  const sizes = lines.map(({ units, gaps, fixed=0, extensions=[], ending=true }) => {
    const room = width-fixed
    const natural = (units + target*gaps) * base
    const trailing = ending && room/(units+.34*gaps) > base * 1.16
    // A moderately short last line may have room for a few preferred
    // joins. Leave genuinely short endings and the opening spread alone.
    const chosen: number[] = []
    if (!opening && gaps && (!trailing || natural >= room*.65)) {
      const spare = room/base - target*gaps
      for (const [i,{extra,score}] of extensions.entries()) {
        if (trailing && score < 3) continue
        if (units + extra/2 > spare || units+extra+MIN_WORD_GAP*gaps > room/base) continue
        units += extra
        chosen.push(i)
      }
    }
    const short = opening || !gaps || (trailing && (units+MAX_WORD_GAP*gaps)*base < room*.93)
    const smallest = room / (units + MAX_WORD_GAP * gaps)
    const largest = room / (units + (MIN_WORD_GAP + .015) * gaps)
    return { size: short ? Math.min(base, largest) : Math.min(largest, Math.max(smallest, base)), short, chosen }
  })
  return { base, sizes }
}
