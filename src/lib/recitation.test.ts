import { describe, expect, test } from 'bun:test'
import { playbackClock, nextRecitation, recitationUrl, recitationSourceUrl, RECITERS, needsOpeningBasmalah } from './recitation'
test('opening basmalah belongs only before verse one outside Fatiha and Tawbah',()=>{
 for(let s=1;s<=114;s++){
  expect(needsOpeningBasmalah(s,1)).toBe(s!==1&&s!==9)
  expect(needsOpeningBasmalah(s,2)).toBe(false)
 }
})
describe('recitation playback',()=>{
  test('uses Minshawi verse URLs supplied by provider',()=>{
    expect(recitationUrl(20,72)).toBe('https://verses.quran.com/Minshawi/Murattal/mp3/020072.mp3')
    expect(()=>recitationUrl(0,1)).toThrow();expect(()=>recitationUrl(20,0)).toThrow()
  })
  test('Parhizgar uses Tanzil source and the download-safe endpoint',()=>{
    expect(recitationSourceUrl(20,72,RECITERS[1])).toBe('https://tanzil.net/res/audio/parhizgar/020072.mp3')
    expect(recitationUrl(20,72,RECITERS[1])).toBe('/api/recitation?r=parhizgar&s=20&a=72')
  })
  test('repeats each verse three times and the whole surah twice, then stops',()=>{
    let p={ayah:1,verseRound:1,surahRound:1};const played:number[]=[]
    for(let i=0;i<20;i++){played.push(p.ayah);const next=nextRecitation(p,2,3,2);if(!next)break;p=next}
    expect(played).toEqual([1,1,1,2,2,2,1,1,1,2,2,2])
  })
  test('infinite verse repeat stays on that verse',()=>expect(nextRecitation({ayah:72,verseRound:99,surahRound:1},135,0,1)).toEqual({ayah:72,verseRound:100,surahRound:1}))
  test('infinite surah repeat wraps to first verse',()=>expect(nextRecitation({ayah:135,verseRound:1,surahRound:99},135,1,0)).toEqual({ayah:1,verseRound:1,surahRound:100}))
  test('ordinary playback stops at end',()=>expect(nextRecitation({ayah:7,verseRound:1,surahRound:1},7,1,1)).toBeNull())
})

test('each additional Tanzil reciter has a separate proxy and cache identity',()=>{
 const supported=RECITERS.filter(r=>r.tanzilDirectory)
 expect(supported.length).toBeGreaterThan(2)
 expect(new Set(supported.map(r=>recitationUrl(20,72,r))).size).toBe(supported.length)
 expect(RECITERS.some(r=>/afasy|alafasy/i.test(r.id))).toBe(false)
})

test('playback clock handles missing metadata and pads seconds before digit localization', () => {
  expect(playbackClock(NaN)).toBe('0:00')
  expect(playbackClock(Infinity)).toBe('0:00')
  expect(playbackClock(-1)).toBe('0:00')
  expect(playbackClock(9.9)).toBe('0:09')
  expect(playbackClock(61.5)).toBe('1:01')
})

test('practice repeats the selected verses after each complete recitation and translation pair', () => {
  let position = {ayah:4, verseRound:1, surahRound:1}
  const played: number[] = []
  for (let i=0; i<10; i++) {
    played.push(position.ayah)
    const next = nextRecitation(position, 5, 2, 2, 4)
    if (!next) break
    position = next
  }
  expect(played).toEqual([4,4,5,5,4,4,5,5])
  expect(nextRecitation({ayah:4,verseRound:1,surahRound:3}, 4, 1, 0, 4)).toEqual({ayah:4,verseRound:1,surahRound:4})
})

test('opening ranges are scoped to a recording and never applied to a translation or regular verse',async()=>{
 const {hasOpening,openingUrl,openingCorrection,AUDIO_TRANSLATIONS}=await import('./recitation')
 const {default:clips}=await import('./opening-recordings.json')
 for(const source of [...RECITERS,...AUDIO_TRANSLATIONS]){
   const embedded=['parhizgar','tanzil-ajamy'].includes(source.id)||source.id.startsWith('translation-')
   for(let s=1;s<=114;s++){
     expect(hasOpening(s,source)).toBe(s!==1&&s!==9&&!embedded)
     if(!hasOpening(s,source))expect(()=>openingUrl(s,source)).toThrow()
     else if(openingCorrection(source.id,s))expect(openingUrl(s,source)).toEndWith(`r=${source.id}&s=${s}&a=0&opening=2`)
     else expect(openingUrl(s,source)).toEndWith(source===RECITERS[0]?`/${String(s).padStart(3,'0')}000.mp3`:`&s=${s}&a=0`)
   }
 }
 for(const [id,clip] of Object.entries(clips)){
   expect(RECITERS.some(r=>r.id===id)).toBe(true)
   expect(clip.ranges).toHaveLength(115)
   clip.ranges.forEach((range,s)=>{
     if(s<2||s===9)expect(range).toBeNull()
     else if(range){
       expect(range[0]).toBeGreaterThanOrEqual(0)
       expect(range[1]-range[0]).toBeGreaterThan(1000)
       expect(range[1]-range[0]).toBeLessThan(400000)
     } else expect(id).toBe('tanzil-basfar')
   })
 }
})

test('Minshawi opening and verse one share exactly one frame, never a second TAG',async()=>{
 const {joinOpening}=await import('./recitation-opening')
 for(const size of [417,418]){
   const frame=new Uint8Array(size)
   frame.set([255,251,size===418?146:144,96])
   const tag=new Uint8Array(128)
   tag.set([84,65,71])
   const first=frame.slice()
   first[10]=123
   const verse=new Blob([frame,first])
   const result=await joinOpening(new Blob([first,frame,tag]),verse)
   expect(await result?.arrayBuffer()).toEqual(await new Blob([first,verse]).arrayBuffer())
   expect((await joinOpening(new Blob([first,tag]),verse))?.size).toBe(size*3)
   expect(await joinOpening(new Blob(['RIFF']),verse)).toBeNull()
 }
})

test('a separate opening repeats as its own track before verse one and on chapter restart',()=>{
  let position = {ayah:0,verseRound:1,surahRound:1}
  const played:number[]=[]
  for(let i=0;i<8;i++){
    played.push(position.ayah)
    const next=nextRecitation(position,1,2,2,0)
    if(!next)break
    position=next
  }
  expect(played).toEqual([0,0,1,1,0,0,1,1])
})
