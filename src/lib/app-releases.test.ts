import {describe,expect,test} from 'bun:test'
import {APP_RELEASES,CURRENT_RELEASE,hasNewReleaseNotes,shouldShowUpdateBanner,appUpdateStatus,nativeReleaseStatus,compareRelease,missedReleases,parseAppUpdate} from './app-releases'
describe('release history',()=>{
 test('every skipped release is retained, newest first, with numeric semver order',()=>{
  const releases=Array.from({length:6},(_,i)=>({version:`0.3.${i+1}`,date:'2026-10-25',title:`test ${i}`,changes:[`change ${i}`]}))
  expect(missedReleases(releases,'0.3.0').map(r=>r.version)).toEqual(['0.3.6','0.3.5','0.3.4','0.3.3','0.3.2','0.3.1'])
  expect(missedReleases(releases,'0.3.3')).toHaveLength(3);expect(compareRelease('0.3.10','0.3.9')).toBe(1)
 })
 test('web hotfixes sort numerically between patch releases',()=>{
  expect(compareRelease('0.9.1.1','0.9.1')).toBe(1)
  expect(compareRelease('0.9.1.10','0.9.1.9')).toBe(1)
  expect(compareRelease('0.9.1.10','0.9.2')).toBe(-1)
  expect(compareRelease('0.9.1.0','0.9.1')).toBe(0)
  expect(parseAppUpdate({version:'new',releases:APP_RELEASES}).latest?.version).toBe(CURRENT_RELEASE)
 })
 test('0.9.2.7 announces per-surah GitHub storage and error reporting after 0.9.2.5',()=>{
  const {releases}=parseAppUpdate({version:'web',releases:APP_RELEASES})
  const notes=missedReleases(releases,'0.9.2.5').find(r=>r.version==='0.9.2.7')
  expect(notes?.title).toContain('دفتر ابری')
  expect(notes?.changes[0]).toContain('مخزن گیت‌هاب')
  expect(notes?.changes.join(' ')).toContain('گزارش مشکل')
 })
 test('readers upgrading from 0.9.2 see the punctuation announcement in 0.9.2.5',()=>{
  const {releases}=parseAppUpdate({version:'web',releases:APP_RELEASES})
  const notes=missedReleases(releases,'0.9.2').find(r=>r.version==='0.9.2.5')
  expect(notes?.title).toContain('علائم نگارشی')
  expect(notes?.changes.join(' ')).toContain('دفتر مطالعه')
  expect(notes?.changes.join(' ')).toContain('نمایش ترجمه')
 })
 test('parses legacy build-only responses and rejects malformed history',()=>{
  expect(parseAppUpdate({version:'legacy'}).releases).toEqual([])
  expect(parseAppUpdate({version:'new',releases:[{version:'bad'},...APP_RELEASES,...APP_RELEASES]}).releases).toHaveLength(APP_RELEASES.length)
  expect(()=>parseAppUpdate({version:3})).toThrow()
 })
 test('typed icons preserve old text-only release payloads',()=>{
  const parsed=parseAppUpdate({version:'new',releases:[{version:'0.1.0',title:'test',date:'2026-10-26',changes:['a','b'],changeKinds:['feature','unknown']}]})
  expect(parsed.releases[0].changeKinds).toEqual(['feature','improvement'])
  expect(parsed.releases[0].changes).toEqual(['a','b'])
 })
 test('published versions are unique and newest first with nonempty change notes',()=>{
  expect(CURRENT_RELEASE).toBe(APP_RELEASES[0].version)
  expect(new Set(APP_RELEASES.map(r=>r.version)).size).toBe(APP_RELEASES.length)
  for(const [i,r] of APP_RELEASES.entries()){expect(r.version).toMatch(/^\d+\.\d+\.\d+(?:\.\d+)?$/);expect(r.changes.length).toBeGreaterThan(0);if(i>0)expect(compareRelease(APP_RELEASES[i-1].version,r.version)).toBe(1)}
 })
})

test('update status requires a known installed build and rejects an older release', () => {
  expect(appUpdateStatus({ build: 'same', releases: [] }, 'same')).toBe('latest')
  expect(appUpdateStatus({ build: 'new', releases: [] }, 'same')).toBe('available')
  expect(appUpdateStatus({ build: 'new', releases: [] })).toBe('unknown')
  expect(appUpdateStatus({ build: 'older', releases: [], latest: APP_RELEASES[1] }, 'same')).toBe('unknown')
})

test('installer checks compare actual installer assets and handle an unknown release', () => {
  const assets = ['app-arm64-release.apk', 'Quran.Mubarak_0.2.75_x64_en-US.msi']
  expect(nativeReleaseStatus('0.2.74', assets)).toBe('available')
  expect(nativeReleaseStatus('0.2.75', assets)).toBe('latest')
  expect(nativeReleaseStatus('0.2.76', assets)).toBe('unknown')
  expect(nativeReleaseStatus('', assets)).toBe('unknown')
  expect(nativeReleaseStatus('0.2.74', [])).toBe('unknown')
})

test('automatic banner skips same-release rebuilds but keeps beta and newer releases', () => {
  const update = { build: 'new', releases: APP_RELEASES, latest: APP_RELEASES[0] }
  expect(shouldShowUpdateBanner(update, 'old')).toBe(false)
  expect(appUpdateStatus(update, 'old')).toBe('available')
  expect(shouldShowUpdateBanner({...update, latest: {...update.latest, version: '99.0.0'}}, 'old')).toBe(true)
  expect(shouldShowUpdateBanner({build: 'new', channel: 'beta', releases: []}, 'old')).toBe(true)
})

test('the menu previews only upcoming notes, including a beta note when supplied', () => {
  const update = { build: 'new', releases: APP_RELEASES, latest: APP_RELEASES[0] }
  expect(hasNewReleaseNotes(update)).toBe(false)
  expect(hasNewReleaseNotes({ ...update, latest: APP_RELEASES[1] })).toBe(false)
  expect(hasNewReleaseNotes({ ...update, latest: { ...update.latest, version: '99.0.0' } })).toBe(true)
  expect(hasNewReleaseNotes(parseAppUpdate({ version: 'new' }))).toBe(false)
  expect(hasNewReleaseNotes(parseAppUpdate({ version: 'new', channel: 'beta', betaNote: ' ' }))).toBe(false)
  expect(hasNewReleaseNotes(parseAppUpdate({ version: 'new', channel: 'beta', betaNote: 'test' }))).toBe(true)
})
