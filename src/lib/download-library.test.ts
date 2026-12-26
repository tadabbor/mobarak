import { expect, test } from 'bun:test'
import { libraryItems, matchesDownload } from './download-library'
import { AUDIO_SOURCES } from './recitation'
import meta from '../../public/data/meta.json'

test('all voices offer every surah and normalized combined searches keep exact numbers', () => {
  const rows = libraryItems(meta, {groups:{}}, [], [])
  expect(rows.filter(row => row.source)).toHaveLength(AUDIO_SOURCES.length * 114)
  const hits = rows.filter(row => matchesDownload(row,'مِنشاوي ١۱۴ نَاس'))
  expect(hits.length).toBeGreaterThan(0)
  expect(hits.every(row => row.surah === 114)).toBe(true)
  expect(rows.some(row => matchesDownload(row,'فولاد‌وند'))).toBe(true)
  expect(rows.some(row => matchesDownload(row,'طباطبايي'))).toBe(true)
  expect(rows.find(row => row.id === 'translation:ar.muyassar')?.category).toBe('tafsir')
  for (const id of ['tahqiq','translation:s','translation:f']) expect(rows.find(row=>row.id===id)?.status).toBe('included')
})

test('incomplete packs and audio distinguish remaining bytes from stored bytes', () => {
  const groups = { mizan:[{url:'/a',bytes:12},{url:'/b',bytes:83}] }
  const rows = libraryItems(meta,{groups},[{id:'mizan',files:[],count:1,total:2,bytes:12,remaining:83}],
    [{reciterId:AUDIO_SOURCES[0].id,surah:1,count:1,bytes:928}])
  expect(rows.find(row => row.id==='mizan')).toMatchObject({status:'partial',remaining:83})
  expect(rows[0].status).toBe('partial')
  expect(rows[0].remaining).toBeUndefined()
})

test('the offline library requires a current separate opening only for recordings that use one',()=>{
  const reciterId=AUDIO_SOURCES[0].id
  const saved={reciterId,surah:112,count:4,bytes:1024}
  const item=(opening:boolean)=>libraryItems(meta,{groups:{}},[],[{...saved,opening}]).find(row=>row.id===reciterId+':112')
  expect(item(false)).toMatchObject({status:'partial',count:4,total:5})
  expect(item(true)).toMatchObject({status:'saved',count:5,total:5})
  const embedded=libraryItems(meta,{groups:{}},[],[{...saved,reciterId:'parhizgar'}])
  expect(embedded.find(row=>row.id==='parhizgar:112')).toMatchObject({status:'saved',count:4,total:4})
})
