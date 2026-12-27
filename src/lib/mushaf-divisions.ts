import quarters from './hizb-quarters.json'
import { unitAt } from './practice-range'
import type { PageSeg } from './quran'

// Each row starts a hizb. Non-initial ayahs follow the corpus's ۞ marks.
// Surah openings have no inline symbol in the source.
const marks = new Map(quarters.flatMap((row, i) => row.map(([s, a], quarter) =>
  [`${s}:${a}`, { hizb: i + 1, quarter }] as const
)))

export function divisionStart(s: number, a: number) {
  return marks.get(`${s}:${a}`)
}

export function pageDivisions(segments: PageSeg[]) {
  const first = segments[0], last = segments[segments.length - 1]
  const range = (unit: 'juz' | 'hizb') => ({
    from: unitAt(unit, first.s, first.f),
    to: unitAt(unit, last.s, last.t),
  })
  return { juz: range('juz'), hizb: range('hizb') }
}
