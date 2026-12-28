import {expect,test} from 'bun:test'
import {bounds,unitCount,unitAt,chapters,nextPractice} from './practice-range'

for(const [unit,count] of [['page',604],['hizb',60],['juz',30],['surah',114]] as const){
  test(unit+' ranges cover all verses exactly once',()=>{
    expect(unitCount(unit)).toBe(count)
    const offset=(s:number,a:number)=>chapters.slice(0,s-1).reduce((sum,c)=>sum+c.vc,0)+a
    let end=0
    for(let i=1;i<=count;i++){
      const {fromS,from,toS,to}=bounds(unit,i,i)
      expect(offset(fromS,from)).toBe(end+1)
      expect(unitAt(unit,fromS,from)).toBe(i)
      expect(unitAt(unit,toS,to)).toBe(i)
      end=offset(toS,to)
    }
    expect(end).toBe(6236)
  })
}
test('crossing chapters preserves range rounds, repeating and then finishing at the chosen verse',()=>{
  const r={unit:'verse' as const,fromS:1,from:7,toS:2,to:1,verse:2,rounds:2,pause:0}
  const p={ayah:7,verseRound:2,surahRound:1}
  expect(nextPractice(1,p,r)).toEqual({s:2,ayah:1,verseRound:1,surahRound:1})
  expect(nextPractice(2,{...p,ayah:1},r)).toEqual({s:1,ayah:7,verseRound:1,surahRound:2})
  expect(nextPractice(2,{...p,ayah:1,surahRound:2},r)).toBeNull()
})

test('an opening-only range repeats and stops before the first numbered verse',()=>{
  const range={unit:'verse' as const,fromS:2,toS:2,from:0,to:0,verse:2,rounds:1,pause:0}
  const first={ayah:0,verseRound:1,surahRound:1}
  expect(nextPractice(2,first,range)).toEqual({...first,s:2,verseRound:2})
  expect(nextPractice(2,{...first,verseRound:2},range)).toBeNull()
})
