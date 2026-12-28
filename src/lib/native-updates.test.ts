import { expect, test } from 'bun:test'
import { browserGuide, embeddedBrowser, nativeUpdate, storeListing } from './native-updates'

test('browser installation guidance distinguishes iPad desktop mode from desktop Safari', () => {
  expect(browserGuide('Macintosh Safari', 5)).toBe('ios')
  expect(browserGuide('Macintosh Safari', 0)).toBe('safari')
  expect(browserGuide('Android Chrome Mobile Safari', 1)).toBe('android')
  expect(browserGuide('Linux Firefox', 0)).toBe('firefox')
  expect(browserGuide('Windows Chrome Safari', 0)).toBe('desktop')
  expect(browserGuide('Windows Chrome Safari Edg/137', 0)).toBe('edge')
})
test('installation help directs embedded readers to the system browser', () => {
  expect(embeddedBrowser('Linux; Android; wv) Chrome/131 Mobile Safari')).toBe(true)
  expect(embeddedBrowser('iPhone AppleWebKit Mobile')).toBe(true)
  expect(embeddedBrowser('iPhone AppleWebKit Safari Instagram')).toBe(true)
  expect(embeddedBrowser('iPhone AppleWebKit Safari')).toBe(false)
  expect(embeddedBrowser('Linux Android Chrome/131 Mobile Safari')).toBe(false)
})
test('only published store IDs create public listing links', () => {
  expect(storeListing('microsoft', '')).toBeUndefined()
  expect(storeListing('play', '../evil')).toBeUndefined()
  expect(storeListing('bazaar', 'app.quranmubarak.reader')).toBe('https://cafebazaar.ir/app/app.quranmubarak.reader')
})
test('store-owned builds never check the GitHub version, even if a store is unreachable', async () => {
  for (const source of ['play','bazaar','microsoft'] as const) {
    for (const status of ['latest','available','unknown'] as const) {
      expect(await nativeUpdate('0.2.1', new AbortController().signal, async () => ({source,status})))
        .toEqual({source,status})
    }
  }
})
