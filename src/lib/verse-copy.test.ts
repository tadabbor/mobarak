import { quranDisplayText, quranDisplayVerse } from './quran-display'
import { splitWord } from './word-parts'
import type { SurahData } from './quran'
import { BISMILLAH } from './branding'
import { beforeEach, describe, expect, test } from 'bun:test'
import { verseClipboard, verseLinks, quranCopyText, formatVerseCopy, mergeSelectionRects, type CopiedVerse } from './verse-copy'
import { DEFAULT_COPY_SETTINGS } from './copy-settings'

import { setUiLanguage } from './i18n'
beforeEach(async () => { await setUiLanguage('fa', false) })

const compact = {format:'compact'} as const
const verse = (ayah: number, text = `نص ${ayah}`): CopiedVerse => ({ surah: 2, name: 'بقره', ayah, text })
describe('copied Quran references', () => {
  test('compact uses a paragraph-safe reference with no leading line break', () => {
    expect(formatVerseCopy([verse(5, 'بخشی از آیه')], undefined, compact)).toBe('بخشی از آیه (۵) [بقره ۵]')
    expect(formatVerseCopy([verse(2), verse(3)], undefined, compact)).toBe('نص 2 (۲) نص 3 (۳) [بقره ۲-۳]')
  })
  test('the complete preset leads with one reference and keeps each verse number', () => {
    expect(formatVerseCopy([verse(2), verse(3)], undefined, { ...DEFAULT_COPY_SETTINGS, format: 'full' })).toBe('سوره بقره آیات ۲-۳: نص 2 (۲) نص 3 (۳)')
  })
  test('gaps stay explicit in the heading and different surahs have separate sections', () => {
    expect(formatVerseCopy([verse(2), verse(3), verse(215), { surah: 3, name: 'آل عمران', ayah: 1, text: 'الم' }], undefined, { ...DEFAULT_COPY_SETTINGS, format: 'full' }))
      .toBe('سوره بقره آیات ۲-۳، ۲۱۵: نص 2 (۲) نص 3 (۳) ... نص 215 (۲۱۵) سوره آل عمران آیه ۱: الم (۱)')
  })
  test('copy omits hidden recitation annotations but retains letters and pronunciation', () => {
    expect(formatVerseCopy([verse(5, 'ٱتَّقُوا۟ رَبَّكُمْ ۚ عَظِيمٌۭ')], undefined, compact)).toBe('اتَّقُوا رَبَّكُمْ عَظِيمٌ (۵) [بقره ۵]')
    expect(formatVerseCopy([verse(5, 'ْكِتَـٰبُ')], undefined, compact)).toBe('كِتَابُ (۵) [بقره ۵]')
    expect(formatVerseCopy([verse(5, 'نَادَىٰ وَأَهْلَهُۥ')], undefined, compact)).toBe('نَادَى وَأَهْلَهُ (۵) [بقره ۵]')
  })
  test('optional translations and bismillah remain in the body below the heading', () => {
    expect(formatVerseCopy([{ ...verse(5, 'عَرَبِيّ'), translation: 'ترجمه' }], undefined, compact)).toBe('عَرَبِيّ (۵) — ترجمه [بقره ۵]')
    expect(formatVerseCopy([verse(5, 'نص')], 'بسم الله',compact)).toBe('بسم الله نص (۵) [بقره ۵]')
    expect(formatVerseCopy([])).toBe('')
  })
  test('custom formatting uses the saved share template', () => {
    const settings = { format: 'custom' as const, shareTemplate: '{surah} {verses}\n{inline}' }
    expect(formatVerseCopy([{ ...verse(2), translation: 'دو' }, { ...verse(3), translation: 'سه' }], undefined, settings)).toBe('بقره ۲-۳\nنص 2 (۲) — دو نص 3 (۳) — سه')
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
  const copied = formatVerseCopy(source.map((text, i) => ({ surah: 20, name: 'طه', ayah: i + 1, text })),undefined,compact)
  expect(copied).toBe('طه (۱) مَا أَنزَلْنَا عَلَيْكَ الْقُرْءَانَ لِتَشْقَى (۲) إِلَّا تَذْكِرَةً لِّمَن يَخْشَى (۳) [طه ۱-۳]')
  expect(copied).not.toMatch(/[\u0653\u06D6-\u06ED]/u)
  expect(quranCopyText('آمَنَ أَحَدٌ إِلَّا سُـِٔلَ الرَّحْمَـٰنُ')).toBe('آمَنَ أَحَدٌ إِلَّا سُئِلَ الرَّحْمَنُ')
})

test('share variables preserve user whitespace and never reinterpret substituted text', () => {
  const verses = [{...verse(2), translation:'{text}'}, {...verse(4), translation:'دو'}]
  const output = formatVerseCopy(verses, undefined, DEFAULT_COPY_SETTINGS,
    '  {surah} ({verses})\n{text}\n{translation}\n{link} {unknown}  ')
  expect(output).toBe('  بقره (۲، ۴)\nنص 2 (۲) ... نص 4 (۴)\n{text} (۲) ... دو (۴)\n {unknown}  ')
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

test('Hajj copy expands missing letters without leaving unsupported marks', () => {
  expect(quranCopyText('يُجَـٰدِلُ شَيْطَـٰنٍۢ خَلَقْنَـٰكُم شَيْـًۭٔا')).toBe('يُجَادِلُ شَيْطَانٍ خَلَقْنَاكُم شَيْئًا')
  expect(quranCopyText('لَهُۥ ٱلسَّمَـٰوَٰتِ ٱلصَّـٰلِحَـٰتِ لِإِبْرَٰهِيمَ')).toBe('لَهُ السَّمَاوَاتِ الصَّالِحَاتِ لِإِبْرَاهِيمَ')
  expect(quranCopyText('عَلَىٰٓ هَـٰذَا ذَٰلِكَ ٱلصَّلَوٰةِ أَتَىٰهَا')).toBe('عَلَى هَذَا ذَلِكَ الصَّلَاةِ أَتَاهَا')
})

test('the template opening and first verse use the same conventional spelling', () => {
  expect(quranCopyText(BISMILLAH).normalize()).toBe(quranCopyText('بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ').normalize())
})

test('preview links each run once and keeps plain text URL-free', () => {
  const numbers = [2,3,5,6,7,8]
  const urls = ['https://mobarak.app/s/2/a/2','https://mobarak.app/s/2/a/5']
  expect(verseLinks(2,numbers)).toBe(urls.join('\n'))
  const {text,parts} = verseClipboard(numbers.map(n => verse(n)), undefined,
    {format:'custom',shareTemplate:'<tag> [{surah}، {verses}] {link}'})
  expect(text).toBe('<tag> [بقره ۲-۳، ۵-۸]')
  expect(parts).toEqual(['<tag> [بقره ', {label:'۲-۳', href:urls[0]}, '، ', {label:'۵-۸', href:urls[1]}, ']'])
})

test('unnumbered verses separate adjacent verses and gaps without trailing punctuation', () => {
  const render = (numbers:number[]) => formatVerseCopy(numbers.map(n => verse(n)), undefined, DEFAULT_COPY_SETTINGS, '{unnumbered}')
  expect(render([2])).toBe('نص 2')
  expect(render([2,3,5,6])).toBe('نص 2، نص 3 ... نص 5، نص 6')
})

test('body numbers link even without a citation', () => {
  const {text,parts} = verseClipboard([verse(2),verse(3)],undefined,{format:'custom',shareTemplate:'{text}'})
  expect(text).toBe('نص 2 (۲) نص 3 (۳)')
  expect(parts).toEqual(['نص 2 (', {label:'۲',href:'https://mobarak.app/s/2/a/2'}, ') نص 3 (', {label:'۳',href:'https://mobarak.app/s/2/a/3'}, ')'])
})

test('localized preset references retain clickable ranges and the exact plain-text preview', () => {
  for (const format of ['full','compact'] as const) {
    const {text,parts}=verseClipboard([verse(2),verse(3),verse(5)],undefined,{format})
    expect(parts.map(part=>typeof part==='string'?part:part.label).join('')).toBe(text)
    const range = parts.findIndex(part => typeof part !== 'string' && part.label === '۲-۳')
    expect(parts.slice(range, range+3)).toEqual([
      {label:'۲-۳',href:'https://mobarak.app/s/2/a/2'}, '، ', {label:'۵',href:'https://mobarak.app/s/2/a/5'},
    ])
    expect(text).not.toContain('\uE000')
  }
})

test('plain text resolves long hamza before choosing a seat, including after a prefix', () => {
  expect(quranCopyText('لَـَٔايَةًۭ لَـَٔاتٍۢ بِـَٔايَـٰتِ فَـَٔامَنَ'))
    .toBe('لَآيَةً لَآتٍ بِآيَاتِ فَآمَنَ')
  expect(quranCopyText('ءَامَنُوا۟ ٱلْـَٔاخِرَةِ ٱلْـَٔـٰنَ لِـَٔادَمَ'))
    .toBe('آمَنُوا الْآخِرَةِ الْآنَ لِآدَمَ')
  expect(quranCopyText('سَيِّـَٔاتِهِمْ خَطِيٓـَٔـٰتِكُمْ شَيْـًٔا رَءَا تَبَوَّءَا'))
    .toBe('سَيِّئَاتِهِمْ خَطِيئَاتِكُمْ شَيْئًا رَءَا تَبَوَّءَا')
})

test('all verses keep the reader’s word boundaries, including only independent waws', async () => {
  let verses = 0, prefixes = 0, longHamzas = 0
  for (let s = 1; s <= 114; s++) {
    const surah: SurahData = await Bun.file(`public/data/surah/${s}.json`).json()
    for (const verse of surah.v) {
      // SelectableWord renders each nonempty part as a separate .quran-word.
      const parts = verse.w.flatMap(word => {
        const { prefix, stem } = splitWord(word)
        if (prefix) prefixes++
        return [prefix, stem].map(quranDisplayText).filter(Boolean)
      })
      const display = quranDisplayVerse(verse)
      expect(display).toBe(parts.join(' '))
      const copy = quranCopyText(display)
      const words = display.split(/\s+/u)
      const copiedWords = copy.split(' ')
      expect(copiedWords).toEqual(words.map(quranCopyText))
      for (const [index, word] of words.entries()) {
        if (!/ـَٔ(?:ا|ـٰ)\p{L}/u.test(word)) continue
        longHamzas++
        // The two plural families retain a medial hamza on yeh.
        if (/سّ?َيِّـٔ|خَطِيٓـٔ/u.test(word)) expect(copiedWords[index]).toContain('ئَات')
        else expect(copiedWords[index]).toContain('آ')
      }
      expect(copy).not.toMatch(/[ـ\u0653\u0654\u0670\u06D6-\u06ED]|(?:^|\s)\p{M}/u)
      verses++
    }
  }
  expect(verses).toBe(6236)
  expect(prefixes).toBe(9535)
  expect(longHamzas).toBe(487)
})
