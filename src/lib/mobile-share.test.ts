import { expect, test } from 'bun:test'
import { canShareOnMobile } from './mobile-share'

test('native sharing requires a mobile OS and a share implementation', () => {
  const share = async () => {}
  for (const userAgent of ['Windows NT 10.0', 'Linux x86_64', 'Macintosh', 'CrOS', '']) {
    expect(canShareOnMobile({userAgent, maxTouchPoints: 0, share})).toBe(false)
  }
  expect(canShareOnMobile({userAgent:'Windows NT 10.0', maxTouchPoints:10, share})).toBe(false)
  for (const userAgent of ['Linux; Android 15', 'iPhone', 'iPad', 'Macintosh']) {
    expect(canShareOnMobile({userAgent, maxTouchPoints:5, share})).toBe(true)
  }
  expect(canShareOnMobile({userAgent:'Android', maxTouchPoints:5, share:undefined})).toBe(false)
})
