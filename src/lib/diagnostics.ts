import {APP_RELEASES, CURRENT_RELEASE} from "./app-releases"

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

export const reportChoices=["freeze","display","audio","search","save","other"] as const
// Older installations may still send the original, more specific categories.
export const problemKinds=["crash","freeze","slow","display","content","audio","search","download","save","sync","navigation","other"] as const
export type ProblemKind=typeof problemKinds[number]
export type Report={
  area:Diagnostic["area"]
  kind:ProblemKind
  release:string
  build:string
  events:string[]
}

export function snapshot(entries:Diagnostic[],area:Report["area"],day=today()):Report{
  const sha=process.env.NEXT_PUBLIC_APP_VERSION ?? ""
  const events=cleanEvents(entries,day).map(event=>event.area+" "+event.code)
  const kind=events.some(line=>line.includes("stall-")||line.endsWith("possible-freeze"))?"freeze":"other"
  return {area,kind,release:CURRENT_RELEASE,build:/^[a-f0-9]{40}$/i.test(sha)?sha.slice(0,8):"",events}
}

const allowedEvents=new Set(codes.flatMap(code=>["reader "+code,"study "+code]))

// Rebuild a public record independently of the client. Reject unknown fields,
// nested objects, free text, and anything outside the diagnostic vocabulary.
export function parseReport(input:unknown):Report|null{
  if(!input || typeof input!=="object" || Object.keys(input).sort().join(" ")!=="area build events kind release")return null
  const {area,kind,release,build,events}=input as Report
  if((area!=="study" && area!=="reader") || !problemKinds.includes(kind))return null
  if(!APP_RELEASES.some(r=>r.version===release))return null
  if(typeof build!=="string" || (build!=="" && !/^[a-f0-9]{8}$/i.test(build)))return null
  if(!Array.isArray(events) || !events.length || events.length>MAX_EVENTS || !events.every(line=>allowedEvents.has(line)))return null
  return {area,kind,release,build,events}
}

export function logText({area,kind,release,build,events}:Report){
  return ["Mobarak / diagnostics v2","Current release: "+release+(build?" "+build:""),
    "Report: "+area+" "+kind,"Events (oldest first):",...(events.length ? events : ["none"])].join("\n")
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
