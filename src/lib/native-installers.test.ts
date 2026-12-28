import { expect, test } from 'bun:test'
import { installerCatalogue } from './native-installers'

test('official installer names keep the native version, package, CPU, bytes and exact download path', () => {
  const tag_name = 'offline-2026-12-27-214'
  const assets = [
    'app-arm-release.apk', 'app-arm64-release.apk', 'app-x86-release.apk', 'app-x86_64-release.apk',
    'Quran.Mubarak-0.2.214-1.x86_64.rpm', 'Quran.Mubarak_0.2.214_amd64.AppImage',
    'Quran.Mubarak_0.2.214_amd64.deb', 'Quran.Mubarak_0.2.214_x64-setup.exe',
    'Quran.Mubarak_0.2.214_x64.dmg', 'Quran.Mubarak_0.2.214_x64_en-US.msi', 'SHA256SUMS.txt',
  ].map(name => ({ name, size: 16673604 }))
  const result = installerCatalogue({ tag_name, assets })
  expect(result.version).toBe('0.2.214')
  expect(result.groups.map(g => [g.platform, g.files.length])).toEqual([
    ['Android', 4], ['Windows', 2], ['macOS', 1], ['Linux', 3],
  ])
  expect(result.groups[0].files.map(file => file.arch)).toEqual(['arm','arm64','x86','x86_64'])
  expect(result.groups[0].files.map(file => file.bits)).toEqual([32, 64, 32, 64])
  expect(result.groups[3].files[2]).toMatchObject({
    format: 'deb', arch: 'amd64', size: 16673604,
    url: 'https://github.com/tadabbor/mobarak/releases/download/offline-2026-12-27-214/Quran.Mubarak_0.2.214_amd64.deb',
  })
})

test('incomplete releases only offer published files and cannot redirect to another host', () => {
  const assets = [{name:'test.deb'}, {name:'../evil.apk'}, {name:'x.zip'}, {name:'https://example.com/evil.deb'}]
  expect(installerCatalogue({tag_name:'v2', assets}).groups[0].files.map(file => file.name)).toEqual(['test.deb'])
  expect(() => installerCatalogue({tag_name:'../x', assets})).toThrow()
  expect(() => installerCatalogue({tag_name:'v2', assets:[]})).toThrow()
})

test('the installer picker never invents a bit width for an unmarked build', () => {
  const { groups } = installerCatalogue({tag_name:'v2', assets:[{name:'universal.apk'}, {name:'app-aarch64-release.apk'}]})
  expect(groups[0].files.map(file => file.bits)).toEqual([undefined, 64])
})
