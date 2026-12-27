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
  expect(await entries.get('/offline-manifest.json')?.clone().json()).toEqual({groups:{core}})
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

test('updating the reader refreshes the notebook on next online visit and vice versa', async () => {
  const origin='https://mobarak.app'
  for(const [a,b,ready] of [['/s/22','/study/taha?s=22',false],['/s/22','/study/taha?s=22',true],['/study/taha?s=22','/s/22',true]] as const){
    const entries=new Map<string, Response>()
    let online=true, version='old'
    const cache={
      match:async (key:string)=>entries.get(key),
      put:async (key:string,value:Response)=>{entries.set(key,value)},
      delete:async (key:string)=>entries.delete(key),
    }
    const handlers:Record<string,((e:unknown)=>void)[]>={}
    runInNewContext(readFileSync('public/sw.js','utf8'),{
      self:{location:{origin},addEventListener:(type:string,handler:(e:unknown)=>void)=>{
        (handlers[type]??=[]).push(handler)
      }},
      caches:{open:async()=>cache},URL,Response,Headers,Uint8Array,crypto,AbortSignal,
      fetch:async (input:{url:string})=>{
        if(!online)throw Error('offline')
        const response=new Response(version,{headers:{'content-type':'text/html'}})
        const clone=response.clone.bind(response)
        response.clone=()=>Object.defineProperty(clone(),'url',{value:input.url})
        return response
      }
    })
    async function visit(path:string, ready=true){
      const tasks:Promise<void>[]=[]
      const url=origin+path
      const waitUntil=(task:Promise<void>)=>tasks.push(task)
      let result:Promise<Response>=Promise.resolve(new Response('unhandled'))
      handlers.fetch.forEach(fn=>fn({request:{method:'GET',mode:'navigate',url},waitUntil,
        respondWith:(value:Promise<Response>)=>{result=value}}))
      const page=await result
      await Promise.all(tasks)
      handlers.message.forEach(fn=>fn({data:{type:'CACHE_READER',document:url,navigation:url,ready},waitUntil}))
      await Promise.all(tasks)
      return page.clone().text()
    }
    expect(await visit(b)).toBe('old')
    expect(await visit(a)).toBe('old')
    version='new'
    expect(await visit(a+(a.includes('?')?'&':'?')+'_refresh=1',ready)).toBe('new')
    online=false
    expect(await visit(b)).toBe('old')
    online=true
    expect(await visit(b)).toBe('new')
    version='later'
    expect(await visit(b)).toBe('new')
  }
})
