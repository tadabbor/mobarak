import { expect, test } from 'bun:test'
import { createCorrections, searchRecoveries, wholeQuranAlternatives, wholeQuranRecovery, withWholeQuran } from './search-recovery'
import { createSearchSession, type SearchCorpus } from './quran-search-session'
import { defaultPhase3SearchOptions } from './search-query'

const corpus: SearchCorpus = {
  verses: [[1,1,['صبر','على','نصر']], [1,2,['الرحمن']], [2,1,['نصر','صبر']]],
  morphology: { '1:1': [['صبر',null,null], [null,null,null], ['نصر',null,null]] },
}
const search = createSearchSession(corpus)
const correct = createCorrections(corpus)
const options = { surahs:[1], allowWordGaps:false, includeRoots:false, phase3:{...defaultPhase3SearchOptions(), orderedWords:true} }
const recover = (query: string) => searchRecoveries(query, options, search, correct, () => true)

test('a joint change is offered only if both switches are necessary in the chosen scope', async () => {
  expect(await recover('نصر صبر')).toEqual([{change:{allowWordGaps:true, orderedWords:false},count:1}])
  expect(await recover('صبر نصر')).toEqual([{change:{allowWordGaps:true},count:1}])
})
test('unproductive roots and corrections never become chips', async () => {
  expect(await recover('زززززز')).toEqual([])
  expect(await recover('الرحمنن')).toEqual([{change:{},query:'الرحمن',count:1}])
  expect(await searchRecoveries('الرحمنن', {...options,surahs:[2]}, search, correct, () => true)).toEqual([])
})
test('a superseded request stops before doing more work', async () => {
  expect(await searchRecoveries('نصر صبر', options, () => { throw Error('stale') }, correct, () => false)).toEqual([])
})

test('root expansion is offered when it recovers a different form', async () => {
  const local = createSearchSession({verses:[[1,1,['اذهب']]], morphology:{'1:1':[['ذهب',null,null]]}})
  const strict = {...options, includePartial:false}
  expect(await searchRecoveries('ذهب', strict, local, () => [], () => true))
    .toEqual([{change:{includeRoots:true}, count:1}])
})

test('whole Quran preserves order and adjacency and leads local alternatives', async () => {
  const local = await recover('نصر صبر')
  const global = wholeQuranRecovery('نصر صبر', options, search)
  expect(global).toEqual({wholeQuran:true, change:{}, count:1})
  expect(withWholeQuran(local, global)).toEqual([global!, ...local])
  expect(withWholeQuran([...local,...local,...local], global)).toHaveLength(3)
  expect(wholeQuranRecovery('صبر نصر', options, search)).toBeUndefined()
  expect(wholeQuranRecovery('نصر صبر', {...options,surahs:[]}, search)).toBeUndefined()
  expect(options.surahs).toEqual([1])
})

test('multiword recovery checks context first and only then surah', async () => {
  const local = createSearchSession({verses:[[1,1,['الحمد']], [1,7,['الضالين']], [2,31,['آدم']], [2,185,['رمضان']]], morphology:{}})
  const settings = {...options,allowWordGaps:true}
  const suggest = (query:string,s:number,cooccurrence:'verse'|'context'|'surah'='verse') =>
    searchRecoveries(query,{...settings,surahs:[s],phase3:{...settings.phase3,cooccurrence}},local,()=>[],()=>true)
  expect(await suggest('الحمد الضالين',1)).toEqual([{change:{cooccurrence:'context'},count:1}])
  expect(await suggest('آدم رمضان',2)).toEqual([{change:{cooccurrence:'surah'},count:1}])
  expect(await suggest('آدم رمضان',2,'context')).toEqual([{change:{cooccurrence:'surah'},count:1}])
  expect(await suggest('يوسف موسى',2,'surah')).toEqual([])
})

test('one word never triggers a broader unit probe', async () => {
  const units: unknown[] = []
  await searchRecoveries('يوسف  ',options,(_,settings)=>{units.push(settings?.phase3?.cooccurrence); return []},()=>[],()=>true)
  expect(units.length).toBeGreaterThan(0)
  expect(units.every(unit => !unit)).toBe(true)
})

test('a verified spelling correction survives the three-chip limit and duplicate verse matches', async () => {
  const match = (a: number) => ({s:1,a,words:['الرحمن'],waw:[],positions:[1],occurrences:[[1]],morphology:[],parts:{1:2},kind:'exact' as const,score:0})
  const offers = await searchRecoveries('الرحمنن الرحيم',options,(q,o) => {
    if (q === 'الرحمن الرحيم' || o?.includeRoots) return [match(1)]
    if (o?.allowWordGaps) return [match(2)]
    if (!o?.phase3?.orderedWords) return [match(3)]
    return []
  },()=>['الرحمن الرحيم'],()=>true)
  const ranked = withWholeQuran(offers,{wholeQuran:true,change:{},count:5})
  expect(ranked).toHaveLength(3)
  expect(ranked[0].query).toBe('الرحمن الرحيم')
  expect(ranked.map(item => item.count)).toEqual([1,1,1])
})

test('a scope change can be combined with roots, with no duplicate spelling offer', async () => {
  const engine = createSearchSession({verses:[[2,1,['اذهب']]], morphology:{'2:1':[['ذهب',null,null]]}})
  const strict = {...options,includePartial:false}
  const combined = await wholeQuranAlternatives('ذهب', strict, engine, () => ['اذهب'], () => true)
  expect(combined).toEqual([{wholeQuran:true,change:{includeRoots:true},count:1}])
  expect(withWholeQuran([],undefined,combined)).toEqual(combined)
  expect(await wholeQuranAlternatives('ذهب',strict,engine,()=>[],()=>false)).toEqual([])
})

test('a verified spelling fix expands by roots and scope, ordered by actual counts', async () => {
  const verses: SearchCorpus['verses'] = [[1,1,['رحمة']], [1,2,['رحيم']], [2,1,['رحمة']], [2,2,['رحمة']]]
  const engine = createSearchSession({verses, morphology:Object.fromEntries(verses.map(([s,a])=>[s+':'+a,[['رحم',null,null]]]))})
  const strict = {...options,includePartial:false,phase3:{...options.phase3,spellingSensitive:true}}
  const fixes = () => ['رحمة']
  const local = await searchRecoveries('رحمةة',strict,engine,fixes,()=>true)
  const expanded = await wholeQuranAlternatives('رحمةة',strict,engine,fixes,()=>true,local)
  expect(withWholeQuran(local,undefined,expanded)).toEqual([
    {query:'رحمة',change:{},count:1},
    {query:'رحمة',change:{includeRoots:true},count:2},
    {query:'رحمة',change:{},wholeQuran:true,count:3},
  ])
  expect(strict.surahs).toEqual([1])
})

test('scope plus roots fills the last slot only if it adds results to the corrected search', async () => {
  const verses: SearchCorpus['verses'] = [[1,1,['رحمة']], [2,1,['رحمة']], [2,2,['رحيم']]]
  const engine = createSearchSession({verses, morphology:Object.fromEntries(verses.map(([s,a])=>[s+':'+a,[['رحم',null,null]]]))})
  const strict = {...options,includePartial:false,phase3:{...options.phase3,spellingSensitive:true}}
  const local = await searchRecoveries('رحمت',strict,engine,()=>[],()=>true)
  const expanded = await wholeQuranAlternatives('رحمت',strict,engine,()=>[],()=>true,local)
  expect(withWholeQuran(local,undefined,expanded)).toEqual([
    {query:'رحمة',change:{},count:1},
    {query:'رحمة',change:{},wholeQuran:true,count:2},
    {query:'رحمة',change:{includeRoots:true},wholeQuran:true,count:3},
  ])
})
