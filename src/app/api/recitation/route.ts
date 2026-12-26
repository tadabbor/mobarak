import meta from '../../../../public/data/meta.json'
import openings from '@/lib/opening-recordings.json'
import { AUDIO_SOURCES, hasOpening, openingCorrection, openingSourceUrl, recitationSourceUrl } from '@/lib/recitation'

const cors = { 'Access-Control-Allow-Origin':'*', 'X-Content-Type-Options':'nosniff' }
const fail=(status:number)=>Response.json({error:'audio-unavailable'},{status,headers:cors})
/** Fixed catalogue sources only: never accept a caller-supplied URL or directory. */
export async function GET(request:Request) {
  const params=new URL(request.url).searchParams
  const s=Number(params.get('s')), a=Number(params.get('a'))
  const id=params.get('r') ?? ''
  const correction=a===0 ? openingCorrection(id,s) : undefined
  const reciter=AUDIO_SOURCES.find(item=>item.id===id&&(item.tanzilDirectory||item.everyAyahDirectory||correction))
  if(!reciter||!Number.isInteger(s)||s<1||s>114||!Number.isInteger(a)||a<0||a>meta.surahs[s-1].vc)return fail(400)
  if(a===0 && (params.get('a')!=='0'||!hasOpening(s,reciter)))return fail(400)
  const chapter=a===0 ? openings[reciter.id as keyof typeof openings] : undefined
  const range=correction?.range ?? chapter?.ranges[s]
  const base=correction?.base ?? chapter?.base
  const url=base && range ? base+String(s).padStart(3,'0')+'.mp3'
    : a===0 ? openingSourceUrl(s,reciter) : recitationSourceUrl(s,a,reciter)
  try {
    const upstream=await fetch(url,{
      signal:AbortSignal.timeout(20000),redirect:'error',
      cache:range?'no-store':'force-cache',
      headers:range?{Range:`bytes=${range[0]}-${range[1]}`}:undefined,
    })
    // Reject ignored or shifted byte ranges before reading a full chapter.
    if(range && (upstream.status!==206 || !upstream.headers.get('content-range')?.startsWith(`bytes ${range[0]}-${range[1]}/`)))return fail(502)
    if(!upstream.ok||!upstream.headers.get('content-type')?.includes('audio/'))return fail(502)
    const reader=upstream.body?.getReader();if(!reader)return fail(502)
    const chunks:Uint8Array<ArrayBuffer>[]=[];let length=0
    try {
      while(true){const item=await reader.read();if(item.done)break;length+=item.value.byteLength;if(length>4*1024*1024){await reader.cancel();return fail(502)};chunks.push(new Uint8Array(item.value))}
    } finally {reader.releaseLock()}
    if(!length)return fail(502)
    if(range && (length!==range[1]-range[0]+1 || chunks[0][0]!==0xff))return fail(502)
    return new Response(new Blob(chunks,{type:'audio/mpeg'}),{headers:{...cors,'Content-Type':'audio/mpeg','Content-Length':String(length),'Cache-Control':'public, max-age=86400, s-maxage=2592000','X-Audio-Source':new URL(url).hostname}})
  } catch {return fail(502)}
}
