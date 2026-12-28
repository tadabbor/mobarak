import { expect, test } from 'bun:test'
import { installerCatalogue, rankInstallers } from './native-installers'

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

const sample = installerCatalogue({
  tag_name: 'device-test',
  assets: [
    'app-arm-release.apk', 'app-arm64-release.apk', 'app-x86-release.apk', 'app-x86_64-release.apk',
    'app_x64_en-US.msi', 'app_x64-setup.exe', 'app_x64.dmg', 'app_amd64.deb',
    'app.x86_64.rpm', 'app_amd64.AppImage',
  ].map(name => ({ name })),
})

test('the first choice uses system, CPU and package manager without duplicating any download', () => {
  for (const [userAgent, expected] of [
    ['Linux; Android 14; K', 'app-arm64-release.apk'],
    ['Linux armv7l; Android 8', 'app-arm-release.apk'],
    ['Android x86', 'app-x86-release.apk'],
    ['Android x86_64', 'app-x86_64-release.apk'],
    ['Windows NT 10.0; Win64; x64', 'app_x64-setup.exe'],
    ['Macintosh; Intel Mac OS X', 'app_x64.dmg'],
    ['X11; Ubuntu; Linux x86_64', 'app_amd64.deb'],
    ['X11; Fedora; Linux x86_64', 'app.x86_64.rpm'],
    ['X11; Linux x86_64', 'app_amd64.AppImage'],
  ]) {
    const { recommended, groups } = rankInstallers(sample, { userAgent })
    expect(recommended?.name).toBe(expected)
    const files = groups.flatMap(group => group.files)
    expect(files).toHaveLength(9)
    expect(files).not.toContain(recommended)
    expect(new Set([recommended, ...files]).size).toBe(10)
    expect(groups.every(group => group.files.length > 0)).toBe(true)
  }
  expect(sample.groups.flatMap(group => group.files)).toHaveLength(10)
})

test('client hints win over generic CPU strings, with no cross-platform fallback', () => {
  expect(rankInstallers(sample, {userAgent:'Android', architecture:'arm', bitness:'32'}).recommended?.arch).toBe('arm')
  expect(rankInstallers(sample, {userAgent:'Android', architecture:'x86', bitness:'64'}).recommended?.arch).toBe('x86_64')
  expect(rankInstallers(sample, {userAgent:'Windows', architecture:'x86', bitness:'32', wow64:true}).recommended?.format).toBe('exe')
  for (const device of [
    {userAgent:'iPhone like Mac OS X'}, {userAgent:'Macintosh', maxTouchPoints:5},
    {userAgent:'X11; CrOS x86_64'}, {userAgent:'Linux aarch64'}, {userAgent:'Linux riscv64'},
    {userAgent:'Windows', architecture:'x86', bitness:'32'},
    {userAgent:'Macintosh; Intel Mac OS X', architecture:'arm', bitness:'64'}, {userAgent:''},
  ]) {
    const result = rankInstallers(sample, device)
    expect(result.recommended).toBeUndefined()
    expect(result.groups.flatMap(group => group.files)).toHaveLength(10)
  }
})
