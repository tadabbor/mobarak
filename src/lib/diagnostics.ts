import {CURRENT_RELEASE} from "./app-releases"

export const MAX_EVENTS=24
export const today=()=>Math.floor(Date.now()/86_400_000)
const codes=[
  "exception","type-error","range-error","reference-error","syntax-error","rejection",
  "script","style","audio","reading-data","storage","render",
  "stall-4s","stall-10s","stall-30s","possible-freeze"
] as const
export type Problem=typeof codes[number]
export type Diagnostic={area:"study"|"reader",code:Problem,day:number}

// No exception messages, stack frames, user strings, timestamps or location in exports.
// Rebuild each row from the allowlist even when local storage was edited externally.
export function cleanEvents(input:unknown, day=today()):Diagnostic[]{
  if(!Array.isArray(input))return []
  const safe:Diagnostic[]=[]
  for(const row of input.slice(-MAX_EVENTS)){
    if(!row || !codes.includes(row.code) || !["reader","study"].includes(row.area))continue
    if(!Number.isInteger(row.day) || row.day>day || row.day<=day-7)continue
    safe.push({day:row.day,area:row.area,code:row.code})
  }
  return safe
}

export function problemCode(error:unknown):Problem{
  try{
    if(error instanceof TypeError)return "type-error"
    if(error instanceof RangeError)return "range-error"
    if(error instanceof ReferenceError)return "reference-error"
    if(error instanceof SyntaxError)return "syntax-error"
  }catch{ /* An error can be a revoked proxy. */ }
  return "exception"
}

export function logText(entries:Diagnostic[], day=today()){
  const build=process.env.NEXT_PUBLIC_APP_VERSION ?? ""
  const version=/^[a-f0-9]{40}$/i.test(build) ? " "+build.slice(0,8) : ""
  const lines=cleanEvents(entries,day).map(event=>event.area+" "+event.code)
  return ["Mobarak / diagnostics v1","Current release: "+CURRENT_RELEASE+version,
    "Events (oldest first):",...(lines.length ? lines : ["none"])].join("\n")
}

// Do not use a prefetching link. Only call this from the explicit draft action.
export function issueUrl(text:string){
  const url=new URL("https://github.com/tadabbor/mobarak/issues/new")
  url.searchParams.set("title","[Mobarak] "+(text.includes("stall-")||text.includes("possible-freeze")?"App stopped responding":"Bug report"))
  url.searchParams.set("body","لطفاً مشکل و مراحل تکرار آن را بدون اطلاعات شخصی بنویسید.\nDescribe the problem and steps to reproduce without personal details.\n\n~~~text\n"+text+"\n~~~")
  return url.href
}

export function stallCode(ms:number):Problem|null{
  return ms>=30000?"stall-30s":ms>=10000?"stall-10s":ms>=4000?"stall-4s":null
}

// Only transient sample timing is kept. The acceleration itself never enters a log.
export function shakeDetector(){
  let first=-Infinity, last=-Infinity, count=0, cooldown=-Infinity
  return (now:number, magnitude:number)=>{
    if(!Number.isFinite(magnitude)||magnitude<14||now<cooldown||now-last<180)return false
    if(now-first>1400){count=0;first=now}
    last=now
    if(++count<3)return false
    cooldown=now+12000
    return true
  }
}
