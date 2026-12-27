import { expect, test } from 'bun:test'
import { createSearchSession } from './quran-search-session'
import { countQuranSearchResults } from './quran-search'
import { unrecordedSearchForm } from './search-query'
import { decodeSearchCorpus } from './search-corpus'
import raw from '../../public/data/quran-search.v3.json'
const corpus = decodeSearchCorpus(raw)
const search = createSearchSession(corpus)

test('multiple surahs constrain textual results together', () => {
  const hits = search('رحمة', { surahs: [19, 20] })
  expect(hits.length).toBeGreaterThan(0)
  expect(hits.every(r => r.s === 19 || r.s === 20)).toBe(true)
  expect(search('رحمة').length).toBeGreaterThan(hits.length)
})
test('same-root expansion uses attested roots and can find a different form within the scope', () => {
  const literal = search('اذهب', { surahs: [20] })
  const expanded = search('اذهب', { surahs: [20], includeRoots: true })
  expect(expanded.some(r => r.a === 63 && r.positions.includes(11))).toBe(true) // يذهبا
  expect(expanded.length).toBeGreaterThan(literal.length)
  expect(expanded.every(r => r.s === 20)).toBe(true)
})
test('occurrence filter supports changing scope and toggling root vs lemma', () => {
  const filter = { s: 20, a: 24, pos: 1, text: 'ٱذْهَبْ', root: 'ذهب', tab: 'root' as const }
  const local = search('', { surahs: [20], includeRoots: true }, filter)
  expect(local.map(r => r.a)).toEqual([24, 42, 43, 63, 97])
  const all = search('', { includeRoots: true }, filter)
  expect(all.length).toBeGreaterThan(local.length)
  const knowledge = { ...filter, a: 114, pos: 17, text: 'عِلْمًۭا', root: 'علم' }
  const rootHits = search('', { surahs: [20], includeRoots: true }, knowledge)
  const lemma = search('', { surahs: [20], includeRoots: false }, knowledge)
  expect(rootHits.length).toBeGreaterThan(lemma.length)
  expect(lemma.some(r => r.a === 114)).toBe(true)
})
test('attached pronouns match one lemma while independent waw remains separate', () => {
  const filter = { s: 20, a: 80, pos: 12, text: 'عَلَيْكُمُ', root: null, tab: 'word' as const }
  const hits = search('', { surahs: [20] }, filter)
  expect(hits.some(r => r.a === 5 && r.positions.includes(2))).toBe(true)
  expect(hits.some(r => r.a === 73 && r.positions.includes(9))).toBe(true)
})

test('a directly typed root works without a seed verse, including spaced letters', () => {
  const direct = search('علم', { mode: 'root', surahs: [2, 3, 20] })
  expect(direct.length).toBeGreaterThan(0)
  expect(direct.every(r => [2, 3, 20].includes(r.s) && r.positions.every(pos => r.morphology?.[pos - 1]?.[0] === 'علم'))).toBe(true)
  expect(search('ع ل م', { mode: 'root', surahs: [2, 3, 20] })).toEqual(direct)
})
test('direct lemma search groups inflections while keeping different lemmas separate', () => {
  const hits = search('عَلَىٰ', { mode: 'lemma', surahs: [20] })
  expect(hits.some(r => r.a === 5)).toBe(true)
  expect(hits.some(r => r.a === 80 && r.positions.includes(12))).toBe(true)
})

test('رحم does not invent a word from الجوارح مكلبين or other adjacent word edges', () => {
  for (const includeRoots of [false, true]) {
    const hits = search('رحم', { includeNear: false, includeRoots })
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.some(r => r.s === 5 && r.a === 4)).toBe(false)
    expect(hits.every(r => r.positions.every(pos => r.morphology?.[pos - 1]?.[0] === 'رحم'))).toBe(true)
  }
})

test('real Quran counts distinguish repeated matches, highlighted words and verses', () => {
  const repeated = search('زَبَد', { surahs: [13] })
  expect(repeated.map(r => [r.a, r.occurrences])).toEqual([[17, [[10], [21], [29]]]])
  expect(countQuranSearchResults(repeated)).toEqual({ occurrences: 3, words: 3, verses: 1 })

  for (const query of ['لَا تَخَفْ', 'لاتخف']) {
    const phrase = search(query, { surahs: [20] })
    const expected = [[21, [[3, 4]]], [68, [[2, 3]]], ...(query === 'لاتخف' ? [[77, [[14, 15]]]] : [])]
    expect(phrase.map(r => [r.a, r.occurrences])).toEqual(expected)
    expect(phrase[0].parts).toEqual({ 3: 2, 4: 2 })
    expect(countQuranSearchResults(phrase)).toEqual({ occurrences: expected.length, words: expected.length * 2, verses: expected.length })
  }
})

test('expanding a literal match counts each new root occurrence once', () => {
  const expanded = search('اذهب', { surahs: [20], includeRoots: true })
  expect(expanded.find(r => r.a === 24)?.occurrences).toEqual([[1]])
  expect(expanded.find(r => r.a === 63)?.occurrences).toEqual([[11]])
})

const phase3 = { relation: 'all' as const, sorts: ['mushaf' as const], roots: [], lemmas: [], forms: [] }

test('final ة and ت share relaxed search results without conflating ه and ت', () => {
  for (const relation of ['all', 'any', 'phrase'] as const) {
    const options = { phase3: { ...phase3, relation } }
    const matches = search('حاجة', options)
    expect(matches.map(({ s, a }) => [s, a])).toContainEqual([12, 68])
    expect(search('حاجت', options)).toEqual(matches)
  }
  const local = createSearchSession({ verses: [[1, 1, ['حَاجَةً', 'له']], [1, 2, ['حاجت', 'لت']]], morphology: {} })
  expect(local('حاجة له', { phase3 }).map(({ a }) => a)).toEqual([1])
  expect(local('حاجت له', { phase3 }).map(({ a }) => a)).toEqual([1])
  expect(local('له', { phase3 }).map(({ a }) => a)).toEqual([1])
  expect(local('حاجه', { phase3 }).map(({ a }) => a)).toEqual([1])
  const strict = { phase3: { ...phase3, spellingSensitive: true } }
  expect(local('حاجة', strict).map(({ a }) => a)).toEqual([1])
  expect(local('حاجت', strict).map(({ a }) => a)).toEqual([2])
})

test('unattested hollow form X verbal nouns expand through attested Quran roots', () => {
  for (const [noun, root] of [['استجابت', 'جوب'], ['استجابة', 'جوب'], ['استقامت', 'قوم'], ['استعانة', 'عون']]) {
    expect(search(noun, { phase3 })).toEqual([])
    const hits = search(noun, { phase3, includeRoots: true, includePartial: false })
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.every(hit => hit.positions.every(pos => hit.morphology?.[pos - 1]?.[0] === root))).toBe(true)
  }
  expect(search('استجابت', { phase3, includeRoots: true, surahs: [40] }).some(({ s, a }) => s === 40 && a === 60)).toBe(true)
  expect(search('استجابت', { phase3: { ...phase3, relation: 'phrase' }, includeRoots: true })).toEqual([])
})

test('a conjunction cannot supply the first letter of a partial or fuzzy word match', () => {
  const options = { phase3, includePartial: true, includeRoots: true }
  for (const includeNear of [false, true]) {
    const hits = search('سلم وجه', { ...options, includeNear })
    expect(hits.some(({ s, a }) => s === 22 && a === 78)).toBe(false)
    expect(hits.some(({ s, a }) => s === 2 && a === 112)).toBe(true)
  }
  const local = createSearchSession({ verses: [[1, 1, ['وَجَهْدٌ', 'وَجْهٌ']]], waw: { '1:1': [1] }, morphology: {} })
  expect(local('وجه', { phase3, includeNear: true })[0].parts).toEqual({ 2: 2 })
  expect(local('وجهد', { phase3 })[0].parts).toEqual({ 1: 3 })
  expect(local('«وجهد»', { phase3 })[0].parts).toEqual({ 1: 3 })
  expect(local('«و جهد»', { phase3 })[0].parts).toEqual({ 1: 3 })
})

test('the word count includes a separately matched conjunction', () => {
  const local = createSearchSession({ verses: [[1, 1, ['وَلَا', 'تَخَفْ']]], waw: { '1:1': [1] }, morphology: {} })
  const phrase = { ...phase3, relation: 'phrase' as const }
  expect(countQuranSearchResults(local('و لا تخف', { phase3: phrase }))).toEqual({ occurrences: 1, words: 3, verses: 1 })
})

test('multiword lemma and root searches find both stems in Yusuf 76', () => {
  for (const mode of ['lemma', 'root'] as const) {
    const options = { mode, phase3, surahs: [12] }
    expect(search('دین ملک', options).map(r => [r.a, r.positions])).toEqual([[76, [19, 20]]])
    expect(search('«دین ملک»', options).map(r => [r.a, r.occurrences])).toEqual([[76, [[19, 20]]]])
    expect(search('«ملک دین»', options)).toEqual([])
    expect(search('دین ملک', { ...options, phase3: { ...phase3, relation: 'any' } }).length).toBeGreaterThan(1)
  }
})

test('all and any run independent clauses in the same verse, across real Quran data', () => {
  const options = { surahs: [20], phase3 }
  const all = search('تخف موسى', options)
  const any = search('تخف موسى', { ...options, phase3: { ...phase3, relation: 'any' } })
  expect(all.map(r => r.a)).toEqual([77])
  expect(any.map(r => r.a)).toContain(9)
  expect(any.length).toBeGreaterThan(all.length)
})

test('exact phrase boundaries respect the independent waw and canonical positions', () => {
  const options = { surahs: [20], phase3 }
  const hits = search('«لا تخف»', options)
  expect(hits.map(r => r.a)).toEqual([21, 68, 77])
  expect(hits[0]).toMatchObject({ occurrences: [[3, 4]], parts: { 3: 2, 4: 2 } })
  expect(search('“و لا تخف”', options)[0]).toMatchObject({ a: 21, parts: { 3: 3, 4: 2 } })
  expect(search('لاتخف', { ...options, phase3: { ...phase3, relation: 'phrase' } })).toEqual([])
  const local = createSearchSession({ verses: [[1, 1, ['قال', 'ولا', 'تخف']]], waw: { '1:1': [2] }, morphology: {} })
  expect(local('"قال لا"', { phase3 })).toEqual([])
  expect(local('"قال و لا"', { phase3 })[0].occurrences).toEqual([[1, 2]])
})

test('morphology groups must share one matched stem and values within a group are alternatives', () => {
  const local = createSearchSession({
    verses: [[1, 1, ['قال', 'كتب']], [1, 2, ['قال', 'كتب']]],
    morphology: { '1:1': [['قول', 'say', 'I'], ['كتب', 'write', 'II']], '1:2': [['قول', 'say', 'II'], ['كتب', 'write', 'I']] },
  })
  const options = { phase3: { ...phase3, roots: ['قول', 'علم'], lemmas: ['say'], forms: ['II'] } }
  expect(local('قال كتب', options).map(r => [r.a, r.positions, r.occurrences])).toEqual([[2, [1, 2], [[1], [2]]]])
  expect(local('"قال كتب"', options).map(r => [r.a, r.occurrences])).toEqual([[2, [[1, 2]]]])
})

test('relevance uses frequency, proximity and stable verse ordering', () => {
  const local = createSearchSession({
    verses: [[1, 1, ['قال', 'من', 'ثم', 'كتب']], [1, 2, ['قال', 'كتب', 'من', 'ثم']], [1, 3, ['قال', 'قال', 'كتب', 'ثم']], [1, 4, ['قال', 'كتب', 'من', 'ثم']]],
    morphology: {},
  })
  expect(local('قال كتب', { phase3 }).map(r => r.a)).toEqual([1, 2, 3, 4])
  expect(local('قال كتب', { phase3: { ...phase3, reverseSort: true } }).map(r => r.a)).toEqual([4, 3, 2, 1])
  const relevance = { ...phase3, sorts: ['relevance', 'mushaf'] as ('relevance' | 'mushaf')[] }
  expect(local('قال كتب', { phase3: relevance }).map(r => r.a)).toEqual([3, 2, 4, 1])
  expect(local('قال كتب', { phase3: { ...relevance, reverseSort: true } }).map(r => r.a)).toEqual([1, 2, 4, 3])
})

test('broader all-word search keeps real verses, uses source context ranges and never crosses surahs', () => {
  const options = { surahs: [20], includePartial: false, phase3 }
  expect(search('تخف نارا', options)).toEqual([])
  const contexts = search('تخف نارا', { ...options, phase3: { ...phase3, cooccurrence: 'context' } })
  expect(contexts.map(r => [r.a, r.occurrences, r.cooccurrenceGroup])).toEqual([
    [10, [[3], [9]], { unit: 'context', from: 9, to: 23 }],
    [21, [[4]], { unit: 'context', from: 9, to: 23 }],
  ])
  expect(countQuranSearchResults(contexts)).toEqual({ occurrences: 3, words: 3, verses: 2 })
  const surah = search('تخف نارا', { ...options, phase3: { ...phase3, cooccurrence: 'surah' } })
  expect(surah.map(r => r.a)).toEqual([10, 21, 68, 77])
  expect(surah[0].cooccurrenceGroup).toEqual({ unit: 'surah', from: 1, to: 135 })
  expect(search('"تخف نارا"', { ...options, phase3: { ...phase3, cooccurrence: 'surah' } })).toEqual([])
  const local = createSearchSession({ verses: [[115, 1, ['تخف']], [115, 2, ['نارا']], [116, 1, ['موسى']]], morphology: {} })
  expect(local('تخف نارا', { phase3: { ...phase3, cooccurrence: 'context' } })).toEqual([])
  expect(local('تخف موسى', { phase3: { ...phase3, cooccurrence: 'surah' } })).toEqual([])
})

test('explicit relaxed spellings use attested verses, while sensitive mode keeps the written distinctions', () => {
  const relaxed = { phase3, surahs: [12, 24] }
  const sensitive = { ...relaxed, phase3: { ...phase3, spellingSensitive: true } }
  for (const spelling of ['رویا', 'رؤیا']) {
    expect(search(spelling, relaxed).map(r => [r.s, r.a])).toEqual([[12, 5], [12, 43], [12, 100]])
    expect(search(spelling, { ...sensitive, includeNear: true })).toEqual([])
  }
  expect(search('رُءْيَاكَ', sensitive).map(r => [r.s, r.a])).toEqual([[12, 5]])
  for (const spelling of ['صلاة', 'صلات']) expect(search(spelling, relaxed).some(r => r.s === 24 && r.a === 58)).toBe(true)
  expect(search('صلاة صلات', relaxed).find(r => r.s === 24 && r.a === 58)?.occurrences).toEqual([[17], [26]])
  expect(search('صلات', sensitive).some(r => r.s === 24 && r.a === 58)).toBe(false)
  expect(search('صلاة', sensitive).some(r => r.s === 24 && r.a === 58)).toBe(false)
  expect(search('"صَلَوٰة"', sensitive).map(r => [r.s, r.a])).toEqual([[24, 58]])
  expect(search('«لا تخف»', { ...sensitive, surahs: [20] })[0]).toMatchObject({ a: 21, parts: { 3: 2, 4: 2 } })
  const local = createSearchSession({ verses: [[1, 1, ['رُويَا']], [1, 2, ['رُؤيَا']], [1, 3, ['صَلاة']], [1, 4, ['صَلات']]], morphology: {} })
  for (const [index, word] of ['رویا', 'رؤیا', 'صلاة', 'صلات'].entries()) {
    expect(local(word, { phase3: sensitive.phase3 }).map(r => r.a)).toEqual([index + 1])
  }
})

test('prayer spelling variants do not seed the unrelated فصل root, and facets retain word order', () => {
  for (const spelling of ['صلاه', 'صلات']) {
    const results = search(`صابر ${spelling}`, { includeRoots: true, includePartial: true, phase3 })
    expect(results.some(result => result.s === 2 && result.a === 249)).toBe(false)
    const verse = results.find(result => result.s === 2 && result.a === 153)!
    expect(verse.facetPositions?.map(group => [...new Set(group.map(pos => verse.morphology?.[pos - 1]?.[0]))])).toEqual([['صبر'], ['صلو']])
  }
})

test('a lemma filter preserves the other query term and excludes nonmatching verses', () => {
  const options = { includeRoots: true, includePartial: true, phase3 }
  const hits = search('صبر صلاه', options)
  const verse = hits.find(hit => hit.s === 2 && hit.a === 153)!
  const lemma = verse.morphology![verse.facetPositions![0].at(-1)! - 1][1]!
  const filtered = search('صبر صلاه', { ...options, phase3: { ...phase3, lemmas: [lemma] } })
  expect(filtered.length).toBeLessThan(hits.length)
  expect(filtered.length).toBeGreaterThan(0)
  for (const hit of filtered) {
    expect(hit.facetPositions![0].map(pos => hit.morphology![pos - 1][1])).toContain(lemma)
    expect(hit.facetPositions![1].map(pos => hit.morphology![pos - 1][0])).toContain('صلو')
    expect(hit.positions).toEqual(expect.arrayContaining(hit.facetPositions!.flat()))
  }
})

test('exact phrases retain separate facet positions in query order', () => {
  const results = search('دين الملك', { phase3: { ...phase3, relation: 'phrase' } })
  const verse = results.find(result => result.s === 12 && result.a === 76)!
  expect(verse.facetPositions?.map(group => group.map(pos => verse.morphology?.[pos - 1]?.[0]))).toEqual([['دين'], ['ملك']])
})

test('unrecorded form keeps the seven prayer matches countable and filterable', () => {
  const hits = search('صابر صلاه', { includeRoots: true, phase3 })
  const forms = hits.flatMap(result => result.facetPositions?.[1].map(pos => result.morphology?.[pos - 1]?.[2]) ?? [])
  expect(forms).toEqual(Array(7).fill(null))
  const filtered = search('صابر صلاه', { includeRoots: true, phase3: { ...phase3, forms: [unrecordedSearchForm] } })
  expect(filtered.map(result => [result.s, result.a])).toEqual(hits.map(result => [result.s, result.a]))
  expect(filtered.map(hit => hit.positions)).toEqual(hits.map(hit => hit.positions))
})

test('an attested typed root expands without a literal token spelling', () => {
  const options = { includeRoots: true, phase3, surahs: [79] }
  expect(search('برز جحم', options).map(r => [r.a, r.positions])).toEqual(
    search('برز جحیم', options).map(r => [r.a, r.positions]),
  )
  expect(search('برز جحم', options).some(r => r.a === 36)).toBe(true)
  expect(search('برز جحم', { ...options, includeRoots: false })).toEqual([])
})

test('word order is optional, allows intervening words, and requires repeated words to use distinct hits', () => {
  const local = createSearchSession({
    verses: [[1, 1, ['قال', 'ثم', 'كتب']], [1, 2, ['كتب', 'قال']], [1, 3, ['قال', 'ثم', 'قال']]],
    morphology: {},
  })
  const ordered = { ...phase3, orderedWords: true }
  expect(local('قال كتب', { phase3 }).map(r => r.a)).toEqual([1, 2])
  expect(local('قال كتب', { phase3: ordered }).map(r => r.a)).toEqual([1])
  expect(local('كتب قال', { phase3: ordered }).map(r => r.a)).toEqual([2])
  expect(local('قال قال', { phase3: ordered }).map(r => r.a)).toEqual([3])
  expect(local('قال كتب', { phase3: { ...ordered, relation: 'phrase' } })).toEqual([])
  expect(local('قال غفر', { phase3: { ...ordered, relation: 'any' } }).map(r => r.a)).toEqual([1, 2, 3])
})

test('word order across a surah retains only verses participating in an ordered sequence', () => {
  const local = createSearchSession({
    verses: [[1, 1, ['كتب']], [1, 2, ['قال']], [1, 3, ['كتب']], [1, 4, ['قال']], [2, 1, ['كتب']]],
    morphology: {},
  })
  expect(local('قال كتب', { phase3: { ...phase3, orderedWords: true, cooccurrence: 'surah' } }).map(r => [r.s,r.a]))
    .toEqual([[1,2], [1,3]])
})

test('partial highlights in a verse with a whole-word hit do not seed unrelated roots', () => {
  const hits = search('لکم دینکم', { includeRoots: true, includePartial: true, phase3 })
  expect(hits.some(hit => hit.s === 109 && hit.a === 6)).toBe(true)
  for (const [s, a] of [[9, 33], [48, 28], [61, 9]]) {
    expect(hits.some(hit => hit.s === s && hit.a === a)).toBe(false)
  }
})

test('rootless whole words remain required and extended lexical forms keep their lemma', () => {
  const local = createSearchSession({
    verses: [
      [1, 1, ['بِكُمْ', 'قَوْلُكُمْ']],
      [1, 2, ['يُسَبِّبُكُمْ', 'قَوْل']],
      [1, 3, ['بِكُمْ', 'يَقُولُ']],
      [1, 4, ['بِكُمْ', 'قَوْل', 'يَقُولُ']],
    ],
    morphology: {
      '1:1': [[null, null, null], ['قول', 'قَوْل', null]],
      '1:2': [['سبب', 'سَبَّبَ', null], ['قول', 'قَوْل', null]],
      '1:3': [[null, null, null], ['قول', 'قَالَ', null]],
      '1:4': [[null, null, null], ['قول', 'قَوْل', null], ['قول', 'قَالَ', null]],
    },
  })
  const options = { phase3, includeRoots: true, includePartial: true }
  expect(local('بكم قولكم', options).map(hit => [hit.a, hit.positions])).toEqual([[1, [1, 2]], [4, [1, 2]]])
  expect(local('قول', options).some(hit => hit.a === 3)).toBe(true)

  const hits = search('لکم دینکم', options)
  expect(hits.find(hit => hit.s === 109 && hit.a === 6)?.positions).toEqual([1, 2, 4])
  expect(hits.some(hit => hit.s === 14 && hit.a === 21)).toBe(false)
  expect(hits.some(hit => hit.s === 4 && hit.a === 11)).toBe(false)
  expect(hits.every(hit => hit.positions.some(pos => /ل[َّ]*َ|لَ/u.test(hit.words[pos - 1])))).toBe(true)
})

test('quick matching combines word order, intervening words, partials and spelling', () => {
  const local = createSearchSession({ verses: [
    [12, 1, ['دِينِ', 'ٱلْمَلِكِ']],
    [12, 2, ['دِينِ', 'ٱلَّذِينَ', 'ٱلْمَلِكِ']],
    [12, 3, ['ٱلْمَلِكِ', 'دِينِ']],
    [12, 4, ['ٱلْمَلِكِ', 'ٱلَّذِينَ', 'دِينِ']],
    [12, 5, ['مَدِين', 'ٱلْمَلِكِ']],
    [12, 6, ['هُدَىٰ', 'دِينِ']],
    [12, 7, ['دِينِ', 'دِينِ']],
  ], morphology: {} })
  const hits = (query: string, orderedWords: boolean, allowWordGaps: boolean, includePartial = false, spellingSensitive = false) =>
    local(query, { includePartial, allowWordGaps, phase3: { relation: 'all', sorts: ['mushaf'], roots: [], lemmas: [], forms: [], orderedWords, spellingSensitive } })
  expect(hits('دين الملك', true, false).map(r => r.a)).toEqual([1])
  expect(hits('دين الملك', true, true).map(r => r.a)).toEqual([1, 2])
  expect(hits('دين الملك', true, true)[1].positions).toEqual([1, 3])
  expect(hits('دين الملك', false, false).map(r => r.a)).toEqual([1, 3])
  expect(hits('دين الملك', false, true).map(r => r.a)).toEqual([1, 2, 3, 4])
  expect(hits('دين الملك', true, false, true).map(r => r.a)).toEqual([1, 5])
  expect(hits('هدي دين', true, false).map(r => r.a)).toEqual([6])
  expect(hits('هدي دين', true, false, false, true)).toEqual([])
  expect(hits('دين دين', false, false).map(r => r.a)).toEqual([7])
})

test('derived nouns expand only through Quran roots, including local and multiword searches', () => {
  const options = { phase3, includePartial: false, includeRoots: true, allowWordGaps: true }
  expect(search('تواصی', { ...options, includeRoots: false })).toEqual([])
  for (const [noun, root] of [['تواصی', 'وصي'], ['انفاق', 'نفق'], ['استغفار', 'غفر']]) {
    const hits = search(noun, options)
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.every(hit => hit.positions.every(pos => hit.morphology?.[pos - 1]?.[0] === root))).toBe(true)
  }
  expect(search('تواصی', { ...options, surahs: [103] })[0].positions).toEqual([6, 8])
  expect(search('انفاق رزق', { ...options, includePartial: true })).toHaveLength(16)
  expect(search('نصر و فتح', { ...options, includeRoots: false, includePartial: true }).some(hit => hit.s === 110 && hit.a === 1)).toBe(true)
  expect(search('انفاق رزق', options).find(hit => hit.s === 2 && hit.a === 3)?.positions).toEqual([7, 8])
  expect(search('انفاق رزق', { ...options, phase3: { ...phase3, orderedWords: true } }).some(hit => hit.s === 2 && hit.a === 3)).toBe(false)
  expect(search('«تواصی»', options)).toEqual([])
  expect(search('تواصی | «موسى»', options).some(hit => hit.s === 103)).toBe(true)
  expect(search('تواص?', options).some(hit => hit.s === 103)).toBe(false)
  const marked = search('هدی لِ', { ...options, includePartial: true })
  expect(marked.some(hit => hit.s === 2 && hit.a === 2)).toBe(true)
  expect(marked.every(hit => hit.positions.some(pos => hit.words[pos - 1].normalize('NFC').includes('لِ')))).toBe(true)
  const pronouns = search('لکم دینکم', { ...options, includePartial: true })
  expect(pronouns.some(hit => hit.s === 109 && hit.a === 6)).toBe(true)
  expect(pronouns.some(hit => hit.s === 14 && hit.a === 21)).toBe(false)
})

test('a lemma selects whole Boolean matches including every repeated peer', () => {
  const query = '(صبر | نصر) الله'
  const options = { includePartial: true, includeRoots: false, phase3 }
  const expected = search(query, options).filter(hit =>
    hit.positions.some(pos => hit.morphology?.[pos - 1]?.[1] === 'Sabara'))
  const filtered = search(query, { ...options, phase3: { ...phase3, lemmas: ['Sabara'] } })
  expect(filtered).toHaveLength(19)
  expect(filtered[0]).toMatchObject({ s: 2, a: 61, positions: [5, 44, 50] })
  expect(filtered).toEqual(expected)
})

test('filters qualify only participating stems and preserve matching verses across a search unit', () => {
  const local = createSearchSession({
    verses: [[1, 1, ['قال']], [1, 2, ['كتب']], [2, 1, ['قال', 'كتب', 'علم']]],
    morphology: { '1:1': [['قول', 'say', 'I']], '1:2': [['كتب', 'write', 'I']],
      '2:1': [['قول', 'other', 'I'], ['كتب', 'write', 'I'], ['علم', 'say', 'I']] },
  })
  for (const allowWordGaps of [undefined, true]) {
    const options = { allowWordGaps, phase3: { ...phase3, cooccurrence: 'surah' as const, lemmas: ['say'] } }
    expect(local('قال كتب', options).map(hit => [hit.s, hit.a, hit.positions])).toEqual([[1, 1, [1]], [1, 2, [1]]])
  }
})

test('a tagged waw is an intervening word in both orders and in explicit gaps', () => {
  for (const orderedWords of [true, false]) {
    const options = { phase3: { ...phase3, orderedWords }, includePartial: true, surahs: [2, 47] }
    const adjacent = search('هدی لِ', { ...options, allowWordGaps: false })
    expect(adjacent.some(hit => hit.s === 47 && hit.a === 5)).toBe(false)
    expect(adjacent.some(hit => hit.s === 2 && hit.a === 2)).toBe(true)
    expect(search('هدی لِ', { ...options, allowWordGaps: true }).some(hit => hit.s === 47 && hit.a === 5)).toBe(true)
    const local = createSearchSession({ verses: [[1, 1, ['قال', 'وكتب', 'علم']], [1, 2, ['قال', 'وجه']]], waw: { '1:1': [2] }, morphology: {} })
    const strict = { phase3: options.phase3, allowWordGaps: false }
    expect(local('قال كتب', strict)).toHaveLength(0)
    expect(local('قال و كتب', strict)).toHaveLength(1)
    expect(local('كتب علم', strict)).toHaveLength(1)
    expect(local('قال وجه', strict)).toHaveLength(1)
    expect(local('قال ...{1} كتب', strict)).toHaveLength(1)
    expect(local('قال ...{0} كتب', strict)).toHaveLength(0)
  }
})

test('lexical waw in الوسيلة survives partial matching across an intervening word', () => {
  for (const orderedWords of [true, false]) for (const includeRoots of [true, false]) {
    const options = { phase3: { ...phase3, orderedWords }, includeRoots, includePartial: true, allowWordGaps: true }
    const hit = search('ابتغوا وسیله', options).find(r => r.s === 5 && r.a === 35)
    expect(hit?.positions).toEqual([6, 8])
    expect(search('ابتغوا وسیله', { ...options, allowWordGaps: false }).some(r => r.s === 5 && r.a === 35)).toBe(false)
  }
  expect(search('بغي وسل', { phase3, includeRoots: true, allowWordGaps: true }).some(r => r.s === 5 && r.a === 35)).toBe(true)
})

function addressesOf(hits: ReturnType<typeof search>) {
  return hits.flatMap(hit => hit.positions.map(pos => [hit.s, hit.a, pos].join(':'))).sort()
}

// Independent of search normalization, derivation and ranking. Check every
// returned word, including repeated hits in one verse and attached waw.
function tagged(column: 0 | 1, tag: string, scope?: number[]) {
  return Object.entries(corpus.morphology).flatMap(([id, stems]) =>
    scope && !scope.includes(Number(id.split(':')[0])) ? [] :
      stems.flatMap((stem, i) => stem[column] === tag ? [id + ':' + (i + 1)] : [])).sort()
}

for (const root of ['امن', 'يمن', 'كتب', 'علم', 'رحم', 'غفر', 'صبر', 'نصر']) {
  test('all root positions agree with the tagged Quran: ' + root, () => {
    for (const surahs of [undefined, [2, 20, 58]]) {
      const expected = tagged(0, root, surahs)
      expect(addressesOf(search(root, { mode: 'root', phase3, surahs }))).toEqual(expected)
    }
  })
}

test('faith and oaths have distinct root expansions even with relaxed spelling', () => {
  for (const query of ['ایمان', 'إيمان', 'ايمان', 'أيمان']) {
    const expected = tagged(0, query.startsWith('أ') ? 'يمن' : 'امن')
    for (const includePartial of [false, true]) {
      const hits = search(query, { includePartial, includeRoots: true, phase3, allowWordGaps: true })
      expect(addressesOf(hits)).toEqual(expected)
    }
  }
  expect(addressesOf(search('ایمان', { includeRoots: true, surahs: [58] }))).toEqual(tagged(0, 'امن', [58]))
})

test('explicit vowels constrain the surface even when expansion is enabled', () => {
  const options = { phase3, includeRoots: true, surahs: [58], allowWordGaps: true }
  expect(addressesOf(search('إِيمَان', { ...options, includePartial: true }))).toContain('58:22:26')
  expect(addressesOf(search('أَيْمَان', { ...options, includePartial: true }))).not.toContain('58:22:26')
  expect(addressesOf(search('إِيمَان', { ...options, includePartial: false }))).not.toContain('58:22:26')
})

test('faith as a verbal noun matches the attested lemma, including dagger alif', () => {
  const expected = tagged(1, '<iyma`n')
  expect(expected).toHaveLength(45)
  for (const query of ['ایمان', 'إِيمَان', 'إِيمَٰن']) {
    const hits = search(query, { mode: 'lemma', phase3 })
    expect(hits).toHaveLength(41)
    expect(addressesOf(hits)).toEqual(expected)
  }
})

test('check the actual noun at 58:22, not just يؤمنون earlier in the verse', () => {
  const target = '58:22:26'
  const options = { phase3, includePartial: true, includeRoots: false }
  expect(addressesOf(search('ایمان', options))).toContain(target)
  expect(addressesOf(search('ایمان', { ...options, includePartial: false }))).not.toContain(target)
  expect(addressesOf(search('الایمان', { ...options, includePartial: false }))).toContain(target)
  expect(addressesOf(search('ایمان', { ...options, phase3: { ...phase3, spellingSensitive: true } }))).not.toContain(target)
  for (const query of ['قلوبهم الایمان', 'کتب فی قلوبهم الایمان']) {
    const phrase = { ...options, phase3: { ...phase3, relation: 'phrase' as const } }
    expect(addressesOf(search(query, phrase))).toContain(target)
    expect(search(query, { ...phrase, surahs: [20, 24] })).toEqual([])
    expect(search(query.split(' ').reverse().join(' '), phrase)).toEqual([])
  }
})

test('unattested input cannot silently produce results through corrections', () => {
  for (const mode of ['text', 'lemma', 'root'] as const) {
    for (const includeRoots of [true, false]) {
      expect(search('ژژژپپپژژژ', { mode, includeRoots, includeNear: false, phase3 })).toEqual([])
    }
  }
})
