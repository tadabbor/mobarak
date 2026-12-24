import { BISMILLAH } from './branding'
import { versePath } from './verse-link'
import { t, currentLanguage } from './i18n'
import { formatDigits, normalizeDigits } from './locale-numbers'
import { quranDisplayText } from './quran-display'
import { DEFAULT_COPY_SETTINGS, DEFAULT_SHARE_TEMPLATE, type CopySettings } from './copy-settings'

export function quranCopyText(text: string): string {
  return quranDisplayText(text)
    // Plain text travels without the Hafs font. Expand small letters before
    // discarding recitation marks, keeping the real final alif maqsurah.
    .replace(/ٱ/g, 'ا')
    .replace(/\u0653/g, '')
    .replace(/(هُ)ۥ|(هِ)ۦ/g, '$1$2')
    .replace(/ۥ/g, 'و').replace(/[ۦۧ]/g, 'ي').replace(/ۨ/g, 'ن')
    .replace(/[\u06D6-\u06ED]/g, '')
    .replace(/ىٰ(?=\p{L})/gu, 'ا').replace(/ىٰ/g, 'ى')
    .replace(/وٰا?/g, 'ا')
    .replace(/يَـٰ(?=أَيُّهَا)/g, 'يَا ')
    // Conventional spellings without a full alif, e.g. هذا and الرحمن.
    .replace(/(هَ)ـٰ(?=ذ|ؤ)/g, '$1')
    .replace(/(ذَ)ٰ(?=لِ)/g, '$1')
    .replace(/(ر[َّ]{2}حْمَ)ـ?ٰن/g, '$1ن').replace(/إِلَـٰه/g, 'إِلَه')
    .replace(/أُولَـٰئِكَ/g, 'أُولَئِكَ')
    .replace(/(لَّ|لَ)ـٰ(?=كِن)/g, '$1')
    .replace(/ـ?ٰ/g, 'ا')
    // Seat combining hamza before removing its stretching carrier.
    .replace(/أ/g, 'أ').replace(/َـْٔ/g, 'َأْ').replace(/ُـْٔ/g, 'ُؤْ')
    .replace(/يْـٔ/g, 'يْئ').replace(/ِـٔ/g, 'ِئ').replace(/ـِٔ/g, 'ئِ')
    .replace(/ـٔ/g, 'ء')
    .replace(/ـ/g, '')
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

export const shareVariables = ['surah', 'verses', 'text', 'translation', 'inline', 'basmala', 'unnumbered'] as const
type ShareVariable = typeof shareVariables[number]

function groupedRanges(verses: number[]) {
  const digits = (number: number) => formatDigits(number, currentLanguage())
  const ranges: number[][] = []
  for (const verse of verses) {
    const previous = ranges[ranges.length - 1]
    if (previous && verse === previous[1] + 1) previous[1] = verse
    else ranges.push([verse, verse])
  }
  return ranges.map(([from,to]) => ({
    from, label: from === to ? digits(from) : `${digits(from)}-${digits(to)}`,
  }))
}

export function verseRanges(verses: number[]) {
  return groupedRanges(verses).map(r => r.label).join('، ')
}

type AddressFormatter = (s: number, verses: number[]) => string

function unnumberedBody(group: CopiedVerse[]) {
  return group.map((v,i) => {
    const separator = !i ? '' : v.ayah === group[i-1].ayah + 1 ? '، ' : ' ... '
    return separator + quranCopyText(v.text)
  }).join('')
}

function verseBody(group: CopiedVerse[], translationOnly=false, withTranslation=false, addressFor?: AddressFormatter) {
  return group.map((v,i)=>{
    const value = translationOnly ? v.translation : quranCopyText(v.text)
    if (!value) return ''
    const gap = i && v.ayah !== group[i-1].ayah+1 ? ' ... ' : i ? ' ' : ''
    const translation = withTranslation && v.translation?.trim() ? ' — '+v.translation.trim() : ''
    const number = addressFor ? addressFor(v.surah, [v.ayah]) : formatDigits(v.ayah,currentLanguage())
    return gap + value + ' (' + number + ')' + translation
  }).join('')
}

function rangeUrl(s: number, a: number) {
  return 'https://mobarak.app' + versePath({s, a, pos:1})
}

export function verseLinks(surah: number, verses: number[]) {
  return groupedRanges(verses).map(r => rangeUrl(surah, r.from)).join('\n')
}

function renderTemplate(template: string, group: CopiedVerse[], address: string, includesOpening: boolean, addressFor?: AddressFormatter) {
  // The inline token modifies the verse block. It can also stand alone.
  const inline = template.includes('{inline}')
  if (inline && template.includes('{text}')) {
    template = template.replace(/\{text\}\s*\{inline\}/g, '{text}').replaceAll('{inline}', '')
  }
  const body = verseBody(group,false,inline,addressFor)
  const values: Record<ShareVariable, string> = {
    surah: group[0].name,
    verses: address,
    text: body,
    inline: body,
    translation: verseBody(group,true,false,addressFor),
    basmala: includesOpening ? '' : quranCopyText(BISMILLAH),
    unnumbered: template.includes('{unnumbered}') ? unnumberedBody(group) : '',
  }
  return template.replace(/\{([a-z]+)\}/g, (literal, key: string) =>
    Object.hasOwn(values, key) ? values[key as ShareVariable] : literal)
}

/** Formats both clipboard and native-share text without an accidental leading line break. */
function renderCopy(verses: CopiedVerse[], intro?: string, settings: CopySettings = DEFAULT_COPY_SETTINGS, template?: string, addressFor?: AddressFormatter): string {
  const groups: CopiedVerse[][] = []
  for (const verse of verses) {
    if (!quranCopyText(verse.text)) continue
    const group = groups[groups.length - 1]
    if (group?.[0].surah === verse.surah) group.push(verse)
    else groups.push([verse])
  }
  if (settings.format === 'custom') template ??= settings.shareTemplate ?? DEFAULT_SHARE_TEMPLATE
  template = template?.replace(/[ \t]*\{link\}/g, '').replace(/\{surah\}،\s*\{verses\}/g, '{surah} {verses}')
  return groups.map((group, index) => {
    const numbers = group.map(v => v.ayah)
    const address = addressFor ? addressFor(group[0].surah, numbers) : verseRanges(numbers)
    const includesOpening = group[0].surah === 1 && group.some(v => v.ayah === 1)
    const prefix = index === 0 && intro && !includesOpening ? quranCopyText(intro) : ''
    if (template !== undefined) {
      const rendered = renderTemplate(template, group, address, includesOpening && (template.includes('{text}') || template.includes('{inline}') || template.includes('{unnumbered}')), addressFor)
      return prefix && !template.includes('{basmala}') ? prefix + '\n' + rendered : rendered
    }
    const fullReference = t(group.length === 1 ? 'copy.verseHeading' : 'copy.versesHeading', { surah: group[0].name, verses: address }).replace(group[0].name + '،', group[0].name)
    const shortReference = t('copy.shortReference', { surah: group[0].name, verses: address }).replace(group[0].name + '،', group[0].name)
    const text = verseBody(group,false,true,addressFor)
    const body = [prefix, text].filter(Boolean).join(' ')
    if (settings.format === 'full') return `${fullReference} ${body}`
    return `${body} [${shortReference}]`
  }).join(' ')
}

export function formatVerseCopy(...args: Parameters<typeof renderCopy>) {
  return renderCopy(...args)
}

function escapeHtml(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

export function verseClipboard(verses: CopiedVerse[], intro?: string, settings: CopySettings = DEFAULT_COPY_SETTINGS) {
  const pattern = settings.format === 'custom'
    ? (settings.shareTemplate ?? DEFAULT_SHARE_TEMPLATE).replace(/[ \t]*\{link\}/g, '').trimEnd()
    : undefined
  const text = renderCopy(verses, intro, settings, pattern)
  // Keep markers distinct from all literal text, including user templates.
  let marker = '\uE000'
  while (text.includes(marker)) marker += '\uE000'
  const links: {label:string; href:string}[] = []
  const marked = renderCopy(verses, intro, settings, pattern, (s, numbers) =>
    groupedRanges(numbers).map(({from,label}) => {
      const index = links.push({label, href:rangeUrl(s, from)}) - 1
      return marker + index + marker
    }).join('، '))
  // Localized heading templates also format the digits inside the link markers.
  const parts = marked.split(new RegExp(marker + '(\\p{Nd}+)' + marker, 'gu'))
    .map((value,i) => i % 2 ? links[Number(normalizeDigits(value))] : value)
  const html = parts.map(part => typeof part === 'string' ? escapeHtml(part)
    : `<a href="${part.href}">${escapeHtml(part.label)}</a>`).join('').replace(/\r?\n/g, '<br>')
  return {text, parts, html: `<div dir="auto" style="white-space:pre-wrap">${html}</div>`}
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
