import {expect, test} from 'bun:test'
import {groupSearchResults, searchExcerpts} from './search-excerpts'
import type {QuranSearchResult} from './quran-search'

function row(a:number, length:number, first:number[], second:number[]): QuranSearchResult {
  const positions = [...first,...second].sort((a,b) => a-b)
  return {s:3,a,words:Array(length).fill('لفظ'),positions,parts:Object.fromEntries(positions.map(i=>[i,2])),
    waw:[],kind:'exact',score:0,facetPositions:[first,second],cooccurrenceGroup:{unit:'context',from:7,to:18}}
}
test('interleaved results group by surah and range and keep short verses intact', () => {
  const first=row(13,29,[],[21]), second=row(17,6,[1],[])
  const other={...first,s:4}
  const cards=groupSearchResults([second,other,first])
  expect(cards).toEqual([[first,second],[other]])
  expect(searchExcerpts(cards[0]).map(x=>x.ranges)).toEqual([[[0,29]],[[0,6]]])
  expect(groupSearchResults([first,second].map(r=>({...r,cooccurrenceGroup:undefined})))).toHaveLength(2)
})
test('many early repeats cannot crowd out a late unique term', () => {
  const rows=[row(7,150,[1,5,8,22,47,83],[]),row(15,100,[],[90])]
  const excerpts=searchExcerpts(rows)
  expect(excerpts.map(x=>x.result.a)).toEqual([7,15])
  expect(excerpts[1].ranges.some(([from,to])=>from<89 && to>90)).toBe(true)
  expect(excerpts.flatMap(x=>x.ranges).reduce((n,[a,b])=>n+b-a,0)).toBeLessThanOrEqual(44)
})
test('distant terms in a single long verse use separate windows', () => {
  const [{ranges}]=searchExcerpts([row(10,120,[1],[120])])
  expect(ranges).toEqual([[0,22],[98,120]])
})
