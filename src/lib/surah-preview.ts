import type { SurahData } from './quran'

// Aim for one screen of text. Include the whole boundary verse, even if
// unusually long. The reader still navigates using the full cached surah.
export function previewSurah(data: SurahData, previous: boolean): SurahData {
  const verses = data.v
  let count = 0
  let words = 0
  while (count < verses.length && words < 160) {
    words += verses[previous ? verses.length - 1 - count : count].w.length
    count++
  }
  if (count === verses.length) return data
  return { ...data, v: previous ? verses.slice(-count) : verses.slice(0, count) }
}
