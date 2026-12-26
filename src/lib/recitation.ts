import translationAudio from '../../public/data/translation-audio-sources.json'
import corrections from './opening-corrections.json'
import sources from '../../public/data/recitation-sources.json'
/** Verified ayah sources; each recording keeps its own cache identity. */
export const RECITERS=sources as {id:string;name:string;source:string;sourcePage:string;tanzilDirectory?:string;everyAyahDirectory?:string}[]
export type Reciter = typeof RECITERS[number]
export const AUDIO_TRANSLATIONS=translationAudio as (Reciter&{language:string;narrator?:string})[]
export const AUDIO_SOURCES=[...RECITERS,...AUDIO_TRANSLATIONS]
export const RECITER: Reciter = RECITERS[0]
export const AUDIO_ORIGIN = 'https://verses.quran.com'
/** Fatiha already contains it as ayah 1; Tawbah has no opening basmalah. */
export function needsOpeningBasmalah(surah:number,ayah:number){return ayah===1&&surah!==1&&surah!==9}
export function hasOpening(surah:number,reciter:Reciter) {
  // Tanzil's bismIncluded catalogue: Parhizgar, Ajami and both translations
  // have their own opening inside the first verse file.
  return needsOpeningBasmalah(surah,1) && !['parhizgar','tanzil-ajamy'].includes(reciter.id)
    && RECITERS.some(r=>r.id===reciter.id)
}
export function recitationSourceUrl(surah:number,ayah:number,reciter:Reciter=RECITER) {
  if(!Number.isInteger(surah)||surah<1||surah>114||!Number.isInteger(ayah)||ayah<1||ayah>286)throw new Error('invalid-location')
  return trackSourceUrl(surah,ayah,reciter)
}
// Index zero is a recording, never a verse or translation.
export function openingSourceUrl(surah:number,reciter:Reciter) {
  if(!Number.isInteger(surah)||surah<2||surah>114||!hasOpening(surah,reciter))throw new Error('invalid-opening')
  return trackSourceUrl(surah,0,reciter)
}
function trackSourceUrl(surah:number,ayah:number,reciter:Reciter) {
  const file=`${String(surah).padStart(3,'0')}${String(ayah).padStart(3,'0')}.mp3`
  return reciter.everyAyahDirectory?`https://everyayah.com/data/${encodeURIComponent(reciter.everyAyahDirectory)}/${file}`:reciter.tanzilDirectory?`https://tanzil.net/res/audio/${encodeURIComponent(reciter.tanzilDirectory)}/${file}`:`${AUDIO_ORIGIN}/Minshawi/Murattal/mp3/${file}`
}
export function recitationUrl(surah:number,ayah:number,reciter:Reciter=RECITER) {
  return trackUrl(surah,ayah,reciter,recitationSourceUrl(surah,ayah,reciter))
}
// A few providers have truncated or reused splits. Only these recordings need
// a replacement from the matching full chapter and a fresh offline copy.
export function openingCorrection(id:string, surah:number) {
  const entry = corrections[id as keyof typeof corrections]
  const range = (entry?.ranges as Record<number,number[]> | undefined)?.[surah]
  return range ? {base:entry.base,range} : undefined
}

export function openingUrl(surah:number,reciter:Reciter) {
  const source=openingSourceUrl(surah,reciter)
  if (openingCorrection(reciter.id,surah)) return proxyUrl(surah,0,reciter)+'&opening=2'
  return trackUrl(surah,0,reciter,source)
}
function trackUrl(surah:number,ayah:number,reciter:Reciter,source:string) {
  // Tanzil serves playable audio without fetch CORS. Our fixed-source endpoint
  // makes explicit downloads and IndexedDB caching work in browsers and native clients.
  if(reciter.tanzilDirectory||reciter.everyAyahDirectory)return proxyUrl(surah,ayah,reciter)
  return source
}
function proxyUrl(surah:number,ayah:number,reciter:Reciter) {
  return `${process.env.NEXT_PUBLIC_DESKTOP==='1'?'https://quran-vajeh.vercel.app':''}/api/recitation?r=${encodeURIComponent(reciter.id)}&s=${surah}&a=${ayah}`
}
export const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 2]
export const REPEAT_OPTIONS = [1, 2, 3, 5, 10, 0]
export interface PracticeRange { unit:import('./practice-range').Unit; fromS:number; toS:number; from: number; to: number; verse: number; rounds: number; pause: number }

export function playbackClock(seconds: number): string {
  const time = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  return `${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}`
}

export interface PlaybackPosition { ayah: number; verseRound: number; surahRound: number }
/** A repeat count of zero means repeat until stopped. */
export function nextRecitation(p: PlaybackPosition, total: number, verseRepeats: number, surahRepeats: number, first = 1): PlaybackPosition | null {
  if (verseRepeats === 0 || p.verseRound < verseRepeats) return { ...p, verseRound: p.verseRound + 1 }
  if (p.ayah < total) return { ...p, ayah: p.ayah + 1, verseRound: 1 }
  if (surahRepeats === 0 || p.surahRound < surahRepeats) return { ayah: first, verseRound: 1, surahRound: p.surahRound + 1 }
  return null
}
