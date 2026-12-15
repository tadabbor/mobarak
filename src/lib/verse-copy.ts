import { BISMILLAH } from './branding'
import { versePath } from './verse-link'
import { t, currentLanguage } from './i18n'
import { formatDigits } from './locale-numbers'
import { quranDisplayText } from './quran-display'
import { DEFAULT_COPY_SETTINGS, type CopySettings } from './copy-settings'

export function quranCopyText(text: string): string {
  return quranDisplayText(text)
    // Lengthening annotations can render as boxes or dotted circles in Word.
    // Keep real hamza letters (آ/أ/إ) and combining hamza; only omit the
    // recitation maddah and the redundant dagger alef on alef maksura.
    .replace(/\u0653/g, '')
    .replace(/ى\u0670/g, 'ى')
    .replace(/^\p{M}+/u, '').replace(/\s+/g, ' ').trim()
}

/** Source text and references for one copied verse (including partial verses). */
export interface CopiedVerse {
  surah: number
  name: string
  ayah: number
  text: string
  translation?: string
}

export const shareVariables = ['surah', 'verses', 'text', 'translation', 'inline', 'basmala', 'link'] as const
type ShareVariable = typeof shareVariables[number]

export function verseRanges(verses: number[]) {
  const digits = (number: number) => formatDigits(number, currentLanguage())
  const ranges: number[][] = []
  for (const verse of verses) {
    const previous = ranges[ranges.length - 1]
    if (previous && verse === previous[1] + 1) previous[1] = verse
    else ranges.push([verse, verse])
  }
  return ranges.map(([from, to]) => from === to ? digits(from) : `${digits(from)}-${digits(to)}`).join('، ')
}

function verseBody(group: CopiedVerse[], translationOnly=false, separator=' ', withTranslation=false) {
  return group.map((v,i)=>{
    const value = translationOnly ? v.translation : quranCopyText(v.text)
    if (!value) return ''
    const gap = i && v.ayah !== group[i-1].ayah+1 ? ' ... ' : i ? separator : ''
    const translation = withTranslation && v.translation?.trim() ? ' — '+v.translation.trim() : ''
    return gap + value + ' (' + formatDigits(v.ayah,currentLanguage()) + ')' + translation
  }).join('')
}

function renderTemplate(template: string, group: CopiedVerse[], address: string, includesOpening: boolean) {
  // The inline token modifies the verse block. It can also stand alone.
  const inline = template.includes('{inline}')
  if (inline && template.includes('{text}')) {
    template = template.replace(/\{text\}\s*\{inline\}/g, '{text}').replaceAll('{inline}', '')
  }
  const body = verseBody(group,false,' ',inline)
  const values: Record<ShareVariable, string> = {
    surah: group[0].name,
    verses: address,
    text: body,
    inline: body,
    translation: verseBody(group,true),
    basmala: includesOpening ? '' : quranCopyText(BISMILLAH),
    link: group.map(v => 'https://mobarak.app' + versePath({s:v.surah, a:v.ayah, pos:1})).join('\n'),
  }
  return template.replace(/\{([a-z]+)\}/g, (literal, key: string) =>
    Object.hasOwn(values, key) ? values[key as ShareVariable] : literal)
}

/** Formats both clipboard and native-share text without an accidental leading line break. */
export function formatVerseCopy(verses: CopiedVerse[], intro?: string, settings: CopySettings = DEFAULT_COPY_SETTINGS, template?: string): string {
  const groups: CopiedVerse[][] = []
  for (const verse of verses) {
    if (!quranCopyText(verse.text)) continue
    const group = groups[groups.length - 1]
    if (group?.[0].surah === verse.surah) group.push(verse)
    else groups.push([verse])
  }
  const custom = settings.custom
  const heading = settings.format === 'full' ? 'start' : settings.format === 'compact' ? 'end' : custom.heading
  const lineBreaks = settings.format === 'custom' && custom.lineBreaks
  return groups.map((group, index) => {
    const address = verseRanges(group.map(v => v.ayah))
    const includesOpening = group[0].surah === 1 && group.some(v => v.ayah === 1)
    const prefix = index === 0 && intro && !includesOpening ? quranCopyText(intro) : ''
    if (template !== undefined) {
      const rendered = renderTemplate(template, group, address, includesOpening && (template.includes('{text}') || template.includes('{inline}')))
      return prefix && !template.includes('{basmala}') ? prefix + '\n' + rendered : rendered
    }
    const fullReference = t(group.length === 1 ? 'copy.verseHeading' : 'copy.versesHeading', { surah: group[0].name, verses: address })
    const shortReference = t('copy.shortReference', { surah: group[0].name, verses: address })
    const text = verseBody(group,false,lineBreaks ? '\n' : ' ',true)
    const body = [prefix, text].filter(Boolean).join(' ')
    if (heading === 'start') return `${fullReference} ${body}`
    if (settings.format === 'compact') return `${body} [${shortReference}]`
    if (heading === 'end') return `${body} {${shortReference}}`
    return body
  }).join(lineBreaks ? '\n' : ' ')
}

export interface SelectionRect { left: number; top: number; right: number; bottom: number }
/** Fill the spaces between selected inline words and flex items on each reading line. */
export function mergeSelectionRects(rects: SelectionRect[]): SelectionRect[] {
  const rows: SelectionRect[] = []
  for (const rect of [...rects].sort((a, b) => a.top - b.top || a.left - b.left)) {
    if (rect.right <= rect.left || rect.bottom <= rect.top) continue
    const row = rows.find(row => Math.min(row.bottom, rect.bottom) - Math.max(row.top, rect.top) >= Math.min(row.bottom - row.top, rect.bottom - rect.top) * 0.5)
    if (row) {
      row.left = Math.min(row.left, rect.left); row.right = Math.max(row.right, rect.right)
      row.top = Math.min(row.top, rect.top); row.bottom = Math.max(row.bottom, rect.bottom)
    } else rows.push({ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom })
  }
  return rows
}
