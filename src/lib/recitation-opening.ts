import { getVerseAudio } from './recitation-storage'
import { openingCorrection, type Reciter } from './recitation'

// Some providers split one MP3 between the basmalah and ayah 1. Decoding the
// halves separately loses the decoder's bit reservoir and interrupts the tail.
// Keep the original cache entries so verse repeats can still omit the opening.
export async function joinOpening(opening:Blob, verse:Blob):Promise<Blob|null> {
  const [head, next, tail] = await Promise.all([
    opening.slice(0,4).arrayBuffer(), verse.slice(0,418).arrayBuffer(), opening.slice(-546).arrayBuffer()
  ]).then(parts=>parts.map(part=>new Uint8Array(part)))
  // Only raw Layer III frames with matching MPEG version, sample rate and
  // channel count. Independently encoded tracks retain their own decoder.
  if (head.length<4 || next.length<4 || head[0]!==255 || next[0]!==255 ||
      ![0xfb,0xf3].includes(head[1]) || head[1]!==next[1] ||
      (head[2]&12)!==(next[2]&12) || (head[3]>=192)!==(next[3]>=192)) return null
  let end=opening.size
  if (tail.length>=128 && tail.at(-128)===84 && tail.at(-127)===65 && tail.at(-126)===71) {
    end-=128 // ID3v1 TAG
    // Minshawi 128 kbps / 44.1 kHz includes one frame in both adjacent files.
    const size=417+((next[2]>>1)&1)
    if (next[1]===0xfb && (next[2]&0xfc)===0x90 && tail.length>=size+128 &&
        tail.subarray(-128-size,-128).every((byte,i)=>byte===next[i])) end-=size
  }
  return new Blob([opening.slice(0,end),verse],{type:'audio/mpeg'})
}

export async function getOpeningAudio(surah:number,signal:AbortSignal,track:Reciter) {
  const opening=await getVerseAudio(surah,0,signal,false,track)
  const correction=openingCorrection(track.id,surah)
  // These are the contiguous split streams in the catalogue. Full-chapter
  // replacements are separate, except the aligned Minshawi frames.
  const continuous=track.id==='minshawi-murattal' ? surah!==53 :
    !correction && ['tanzil-shuraim','tanzil-sudais','tanzil-tablawi','tanzil-muaiqly',
      'tanzil-ayyub','tanzil-jibreel','tanzil-bukhatir','tanzil-qasim','tanzil-juhany',
      'tanzil-matrood','everyayah-minshawi-mujawwad'].includes(track.id)
  if (continuous && opening.blob.type.startsWith('audio/mpeg')) {
    const verse=await getVerseAudio(surah,1,signal,false,track)
    // These two splits re-encode the tail in the first 10 and 1 frames
    // of verse one. Keep the master until the streams match byte for byte.
    const skip=track.id==='minshawi-murattal' ? (surah===56 ? 4180 : surah===57 ? 418 : 0) : 0
    const blob=await joinOpening(opening.blob,verse.blob.slice(skip))
    if (blob) return {blob,saved:opening.saved && verse.saved,includesVerse:true}
  }
  return {...opening,includesVerse:false}
}
