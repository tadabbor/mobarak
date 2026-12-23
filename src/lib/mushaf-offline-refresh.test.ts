import {expect, test} from 'bun:test'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

async function request(path: string, online: boolean) {
  let handler: (event: unknown) => void = () => {}
  const packed = new Map<string, Response>([[path, new Response('old')]])
  let fetched = false
  const cache = {match: async () => undefined, put: async () => {}}
  const packs = {match: async () => packed.get(path)?.clone(), put: async (_: unknown, response: Response) => {packed.set(path, response)}}
  runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    self: {location:{origin:'https://mobarak.app'},addEventListener:(kind:string, fn:typeof handler) => {if(kind === 'fetch') handler = fn}},
    caches: {open:async (name:string) => name.includes('packs') ? packs : cache},
    URL, Response, Headers, Uint8Array, crypto, AbortSignal,
    fetch: async () => {fetched=true;if(!online) throw Error('offline');return new Response('new')},
  })
  let result: Promise<Response> = Promise.resolve(new Response('missing'))
  handler({request:{method:'GET',url:`https://mobarak.app${path}`,mode:'cors'},respondWith:(value:Promise<Response>) => {result=value}})
  const text = await (await result).text()
  return {text,fetched,stored:await packed.get(path)!.clone().text(),hash:packed.get(path)!.headers.get('x-content-sha256')}
}
test('a legacy shell keeps its packed layout during a deployment', async () => {
  for (const path of ['/data/meta.json', '/data/surah/100.json']) {
    const result = await request(path, true)
    expect(result.text).toBe('old')
    expect(result.fetched).toBe(false)
    expect(result.stored).toBe('old')
  }
})
test('offline reader keeps packed Quran available and other packs remain cache first',async()=>{
  expect((await request('/data/surah/100.json',false)).text).toBe('old')
  const other=await request('/data/trans/100.json',true)
  expect(other.text).toBe('old');expect(other.fetched).toBe(false)
})

test('reading prefetch verifies Quran files first and reuses them during the full download', async () => {
  const origin = 'https://beta.mobarak.app'
  const reading = ['/data/meta.json', '/data/surah/81.json', '/data/fonts/hafs.woff2']
  const extra = '/data/quran-search.v3.json'
  const core = [extra, ...reading].map(url => ({
    url, sha256: new Bun.CryptoHasher('sha256').update(url).digest('hex'),
  }))
  const entries = new Map<string, Response>()
  const requests: string[] = []
  const listeners: ((event: unknown) => void)[] = []
  runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    self: { location: { origin }, addEventListener(kind: string, handler: (event: unknown) => void) {
      if (kind === 'message') listeners.push(handler)
    } },
    caches: { open: async () => ({
      match: async (url: string) => entries.get(url),
      put: async (url: string, response: Response) => { entries.set(url, response) },
    }) },
    URL, Response, Headers, Uint8Array, crypto, AbortSignal,
    fetch: async (url: string) => {
      if (url === '/offline-manifest.json') return Response.json({ groups: { core } })
      const path = new URL(url).pathname
      requests.push(path)
      return new Response(path)
    },
  })
  async function download(group: string) {
    const tasks: Promise<void>[] = []
    const event = { data: { type: 'DOWNLOAD_PACKS', groups: [group] }, ports: [],
      waitUntil: (task: Promise<void>) => tasks.push(task) }
    listeners.forEach(handle => handle(event))
    await Promise.all(tasks)
  }
  await download('reading')
  expect(requests).toEqual(reading)
  for (const file of core.slice(1)) {
    expect(entries.get(origin + file.url)?.headers.get('x-content-sha256')).toBe(file.sha256)
  }
  await download('core')
  expect(requests).toEqual([...reading, extra])
  entries.clear()
  requests.length = 0
  await download('core')
  expect(requests).toEqual([...reading, extra])
})
