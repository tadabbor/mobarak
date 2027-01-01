import {logText,parseReport,type Report} from "./diagnostics"

const issues="https://api.github.com/repos/tadabbor/mobarak/issues"
const nativeOrigins=["https://tauri.localhost","http://tauri.localhost","tauri://localhost"]
const maxBytes=2048
type Send=(url:string,init:RequestInit)=>Promise<Response>
type Result={status:number,number?:number}

async function readReport(request:Request){
  if(!request.body || Number(request.headers.get("content-length"))>maxBytes)return null
  const reader=request.body.getReader()
  const buffer=new Uint8Array(maxBytes)
  let size=0
  try{
    while(true){
      const {done,value}=await reader.read()
      if(done)break
      if(size+value.length>maxBytes){
        await reader.cancel()
        return null
      }
      buffer.set(value,size)
      size+=value.length
    }
    return parseReport(JSON.parse(new TextDecoder().decode(buffer.subarray(0,size))))
  }catch{return null}
  finally{reader.releaseLock()}
}

async function createIssue(report:Report,token:string,send:Send):Promise<Result>{
  try{
    const response=await send(issues,{
      method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(9000),
      headers:{"Content-Type":"application/json","Accept":"application/vnd.github+json",
        "User-Agent":"Mobarak-Reports","Authorization":"Bearer "+token},
      body:JSON.stringify({
        title:"[Mobarak] "+report.area+" / "+report.kind,
        body:"~~~text\n"+logText(report)+"\n~~~"
      })
    })
    if(response.status===429 || (response.status===403 && response.headers.get("x-ratelimit-remaining")==="0"))return {status:429}
    if(response.status!==201)return {status:502}
    const {number}=await response.json()
    if(Number.isSafeInteger(number) && number>0)return {status:201,number}
  }catch{ /* Never relay upstream error text, request headers or credentials. */ }
  return {status:502}
}

// The standalone Next server reconstructs request.url with localhost.
// Compare against the actual HTTP host and permit cleartext only on loopback.
function sameOrigin(request:Request,origin:string){
  const host=request.headers.get("host") ?? new URL(request.url).host
  if(origin==="https://"+host)return true
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) && origin==="http://"+host
}

// Per warm instance. Coalesce identical submissions without tracking people.
// An edge quota is still needed across replicas and cold starts.
export function reportHandler(send:Send=fetch,now=Date.now){
  const recent=new Map<string,{until:number,result:Promise<Result>}>()
  let attempts:number[]=[]
  return async function handle(request:Request,token?:string){
    const origin=request.headers.get("origin") || ""
    const headers=new Headers({"Cache-Control":"no-store","Vary":"Origin"})
    const reply=({status,number}:Result)=>Response.json(number?{number}:{},{status,headers})
    if(nativeOrigins.includes(origin)){
      headers.set("Access-Control-Allow-Origin",origin)
      headers.set("Access-Control-Allow-Methods","POST")
      headers.set("Access-Control-Allow-Headers","Content-Type")
    }else if(!sameOrigin(request,origin))return reply({status:403})
    if(request.method==="OPTIONS")return new Response(null,{status:204,headers})
    if(request.method!=="POST")return reply({status:405})
    if(request.headers.get("content-type")?.split(";")[0].trim()!=="application/json")return reply({status:415})
    if(!token?.trim())return reply({status:503})
    const report=await readReport(request)
    if(!report)return reply({status:400})

    const time=now()
    for(const [key,item] of recent)if(item.until<=time)recent.delete(key)
    const key=logText(report)
    const match=recent.get(key)
    if(match)return reply(await match.result)
    attempts=attempts.filter(t=>time-t<3600000)
    if(attempts.length>=30 || (attempts.length>=5 && time-attempts[attempts.length-5]<60000))return reply({status:429})
    attempts.push(time)
    const result=createIssue(report,token,send)
    recent.set(key,{until:time+120000,result})
    const outcome=await result
    if(!outcome.number)recent.delete(key)
    return reply(outcome)
  }
}
