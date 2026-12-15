import { beforeEach, describe, expect, test } from 'bun:test'
import { quranCopyText, formatVerseCopy, mergeSelectionRects, type CopiedVerse } from './verse-copy'
import { DEFAULT_COPY_SETTINGS } from './copy-settings'

import { setUiLanguage } from './i18n'
beforeEach(async () => { await setUiLanguage('fa', false) })

const verse = (ayah: number, text = `نص ${ayah}`): CopiedVerse => ({ surah: 2, name: 'بقره', ayah, text })
describe('copied Quran references', () => {
  test('the default is a paragraph-safe compact reference with no leading line break', () => {
    expect(formatVerseCopy([verse(5, 'بخشی از آیه')])).toBe('بخشی از آیه (۵) [بقره، ۵]')
    expect(formatVerseCopy([verse(2), verse(3)])).toBe('نص 2 (۲) نص 3 (۳) [بقره، ۲-۳]')
  })
  test('the complete preset leads with one reference and keeps each verse number', () => {
    expect(formatVerseCopy([verse(2), verse(3)], undefined, { ...DEFAULT_COPY_SETTINGS, format: 'full' })).toBe('سوره بقره، آیات ۲-۳: نص 2 (۲) نص 3 (۳)')
  })
  test('gaps stay explicit in the heading and different surahs have separate sections', () => {
    expect(formatVerseCopy([verse(2), verse(3), verse(215), { surah: 3, name: 'آل عمران', ayah: 1, text: 'الم' }], undefined, { ...DEFAULT_COPY_SETTINGS, format: 'full' }))
      .toBe('سوره بقره، آیات ۲-۳، ۲۱۵: نص 2 (۲) نص 3 (۳) ... نص 215 (۲۱۵) سوره آل عمران، آیه ۱: الم (۱)')
  })
  test('copy omits hidden recitation annotations but retains letters and pronunciation', () => {
    expect(formatVerseCopy([verse(5, 'ٱتَّقُوا۟ رَبَّكُمْ ۚ عَظِيمٌۭ')])).toBe('ٱتَّقُوا رَبَّكُمْ عَظِيمٌ (۵) [بقره، ۵]')
    expect(formatVerseCopy([verse(5, 'ْكِتَـٰبُ')])).toBe('كِتَـٰبُ (۵) [بقره، ۵]')
    expect(formatVerseCopy([verse(5, 'نَادَىٰ وَأَهْلَهُۥ')])).toBe('نَادَى وَأَهْلَهُۥ (۵) [بقره، ۵]')
  })
  test('optional translations and bismillah remain in the body below the heading', () => {
    expect(formatVerseCopy([{ ...verse(5, 'عَرَبِيّ'), translation: 'ترجمه' }])).toBe('عَرَبِيّ (۵) — ترجمه [بقره، ۵]')
    expect(formatVerseCopy([verse(5, 'نص')], 'بسم الله')).toBe('بسم الله نص (۵) [بقره، ۵]')
    expect(formatVerseCopy([])).toBe('')
  })
  test('custom formatting keeps verse numbers with translation and line breaks', () => {
    const settings = { format: 'custom' as const, custom: { heading: 'end' as const, translation: true, lineBreaks: true } }
    expect(formatVerseCopy([{ ...verse(2), translation: 'دو' }, { ...verse(3), translation: 'سه' }], undefined, settings)).toBe('نص 2 (۲) — دو\nنص 3 (۳) — سه {بقره، ۲-۳}')
  })
})
test('selection bands bridge word gaps on the same line without joining separate lines', () => {
  expect(mergeSelectionRects([
    { left: 100, right: 140, top: 0, bottom: 30 },
    { left: 150, right: 190, top: 0, bottom: 30 },
    { left: 120, right: 130, top: 8, bottom: 24 },
    { left: 100, right: 140, top: 50, bottom: 80 },
  ])).toEqual([{ left: 100, right: 190, top: 0, bottom: 30 }, { left: 100, right: 140, top: 50, bottom: 80 }])
})

test('browser DOMRect getters are copied into each selection band', () => {
  const rect = Object.create({ get left() { return 10 }, get top() { return 20 }, get right() { return 40 }, get bottom() { return 60 } })
  expect(mergeSelectionRects([rect])).toEqual([{ left: 10, top: 20, right: 40, bottom: 60 }])
})

test('Taha copy omits Word-incompatible lengthening annotations without removing hamza or vowels', () => {
  const source = ['طه', 'مَآ أَنزَلْنَا عَلَيْكَ ٱلْقُرْءَانَ لِتَشْقَىٰٓ', 'إِلَّا تَذْكِرَةًۭ لِّمَن يَخْشَىٰ']
  const copied = formatVerseCopy(source.map((text, i) => ({ surah: 20, name: 'طه', ayah: i + 1, text })))
  expect(copied).toBe('طه (۱) مَا أَنزَلْنَا عَلَيْكَ ٱلْقُرْءَانَ لِتَشْقَى (۲) إِلَّا تَذْكِرَةً لِّمَن يَخْشَى (۳) [طه، ۱-۳]')
  expect(copied).not.toMatch(/[\u0653\u06D6-\u06ED]/u)
  expect(quranCopyText('آمَنَ أَحَدٌ إِلَّا سُـِٔلَ الرَّحْمَـٰنُ')).toBe('آمَنَ أَحَدٌ إِلَّا سُـِٔلَ الرَّحْمَـٰنُ')
})

test('share variables preserve user whitespace and never reinterpret substituted text', () => {
  const verses = [{...verse(2), translation:'{text}'}, {...verse(4), translation:'دو'}]
  const output = formatVerseCopy(verses, undefined, DEFAULT_COPY_SETTINGS,
    '  {surah} ({verses})\n{text}\n{translation}\n{link} {unknown}  ')
  expect(output).toBe('  بقره (۲، ۴)\nنص 2 (۲) ... نص 4 (۴)\n{text} (۲) ... دو (۴)\nhttps://mobarak.app/s/2/a/2\nhttps://mobarak.app/s/2/a/4 {unknown}  ')
  expect(formatVerseCopy(verses, undefined, DEFAULT_COPY_SETTINGS, '{basmala}')).toContain('بِ')
})

test('selecting the opening and inserting its variable includes it once', () => {
  const opening = formatVerseCopy([verse(1)], undefined, DEFAULT_COPY_SETTINGS, '{basmala}')
  expect(formatVerseCopy([verse(1)], opening, DEFAULT_COPY_SETTINGS, '{basmala}\n{text}')).toBe(opening+'\nنص 1 (۱)')
  expect(formatVerseCopy([verse(1)], opening, DEFAULT_COPY_SETTINGS, '{text}')).toBe(opening+'\nنص 1 (۱)')
  expect(formatVerseCopy([{...verse(1, opening),surah:1}], opening, DEFAULT_COPY_SETTINGS, '{basmala}{text}')).toBe(opening+' (۱)')
})

test('custom translation placement preserves verse order and gaps', () => {
  const verses = [{...verse(2), translation:'دو'}, {...verse(4), translation:'چهار'}]
  const output = (pattern:string) => formatVerseCopy(verses, undefined, DEFAULT_COPY_SETTINGS, pattern)
  expect(output('{text}\n{translation}')).toBe('نص 2 (۲) ... نص 4 (۴)\nدو (۲) ... چهار (۴)')
  expect(output('{text} {inline}')).toBe('نص 2 (۲) — دو ... نص 4 (۴) — چهار')
  expect(output('{inline}')).toBe(output('{text}{inline}'))
})
