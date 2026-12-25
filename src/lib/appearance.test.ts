import { expect, test } from 'bun:test'
import { DEFAULT_PALETTES, lowContrast } from './appearance'

test('warn about illegible text on either theme including selected words', () => {
  for (const palette of Object.values(DEFAULT_PALETTES)) {
    expect(lowContrast(palette)).toBe(false)
    expect(lowContrast({ ...palette, selected: palette.text })).toBe(true)
  }
})
