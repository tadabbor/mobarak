import { expect, test } from 'bun:test'
import { webAppName } from './web-branding'

test('only the alpha install gets the alpha name', () => {
  expect(webAppName('alpha')).toBe('قرآن مبارک آلفا')
  expect(webAppName('beta')).toBe('قرآن مبارک بتا')
  expect(webAppName('main')).toBe('قرآن مبارک')
})
