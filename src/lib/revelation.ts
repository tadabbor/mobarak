// The reader follows the seven Madinan groups in the supplied surah chart.
// Keep the original catalogue intact for data integrity and offline checks.
const madinan = new Set([2,3,4,5, 8,9, 24, 33, 47,48,49, 57,58,59,60,61,62,63,64,65,66, 110])

export function revelation(surah: number) {
  return madinan.has(surah) ? 'madinah' : 'makkah'
}
