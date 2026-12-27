import meta from '../../public/data/meta.json'
import quarters from './hizb-quarters.json'
import { nextRecitation, type PlaybackPosition, type PracticeRange } from './recitation'

export const units=['verse','surah','juz','hizb','page'] as const
export type Unit=typeof units[number]
export const chapters=meta.surahs
// Madani hizb boundaries: every fourth quarter from https://api.alquran.cloud/v1/meta
const starts={
  surah:chapters.map(s=>[s.n,1]),
  juz:Object.values(meta.juz),
  hizb:quarters.map(row=>row[0]),
  page:meta.pages.map(([first])=>[first.s,first.f])
}
export const unitCount=(unit:Exclude<Unit,'verse'>)=>starts[unit].length
export function unitAt(unit:Exclude<Unit,'verse'>,s:number,a:number){
  const next=starts[unit].findIndex(([n,v])=>n>s || (n===s && v>a))
  return next<0 ? unitCount(unit) : next
}
export function bounds(unit:Exclude<Unit,'verse'>,first:number,last:number){
  const [fromS,from]=starts[unit][first-1]
  const [s,a]=starts[unit][last] ?? [115,1]
  const toS=a===1?s-1:s
  return {fromS,from,toS,to:a===1?chapters[toS-1].vc:a-1}
}
export function nextPractice(s:number,p:PlaybackPosition,r:PracticeRange){
  const next=nextRecitation(p,s===r.toS?r.to:chapters[s-1].vc,r.verse,1)
  if(next) return {...next,s}
  if(s<r.toS) return {s:s+1,ayah:1,verseRound:1,surahRound:p.surahRound}
  if(!r.rounds || p.surahRound<r.rounds) return {s:r.fromS,ayah:r.from,verseRound:1,surahRound:p.surahRound+1}
  return null
}
