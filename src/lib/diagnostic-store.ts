import { cleanEvents, problemCode, stallCode, today, type Diagnostic, type Problem } from "./diagnostics"
import { readStored } from "./reader-storage"

const key="mushaf.support.errors.v1"
let memory:Diagnostic[]=[]
let persistent=true
let worker:Worker|undefined
let last="",lastTime=-Infinity

export function recentErrors(){
  return cleanEvents(persistent ? readStored<unknown>(key,[]) : memory)
}
function save(rows:Diagnostic[]){
  memory=cleanEvents(rows)
  try{
    if(memory.length)localStorage.setItem(key,JSON.stringify(memory))
    else localStorage.removeItem(key)
    persistent=true
  }catch{persistent=false}
  window.dispatchEvent(new Event("mobarak:diagnostics-changed"))
}

export function clearErrors(){
  save([])
  last=""
  worker?.postMessage("clear")
}

export const currentArea=()=>location.pathname.startsWith("/study")?"study":"reader"

export function recordProblem(code:Problem){
  if(typeof window==="undefined")return
  const area=currentArea()
  const now=performance.now()
  if(last===area+code&&now-lastTime<5000)return
  lastTime=now
  last=area+code
  save([...recentErrors(),{day:today(),area,code}])
}

export function monitorErrors(){
  save(recentErrors())
  const error=(event:Event)=>{
    if(event instanceof ErrorEvent)recordProblem(problemCode(event.error))
    else if(event.target instanceof HTMLScriptElement)recordProblem("script")
    else if(event.target instanceof HTMLLinkElement && event.target.rel==="stylesheet")recordProblem("style")
    else if(event.target instanceof HTMLAudioElement)recordProblem("audio")
  }
  const rejected=()=>recordProblem("rejection")
  window.addEventListener("error",error,true)
  window.addEventListener("unhandledrejection",rejected)
  try{
    worker=new Worker(new URL("./diagnostics.worker.ts",import.meta.url),{type:"module"})
    worker.onmessage=e=>{
      if(e.data?.code==="possible-freeze")save([...recentErrors(),...cleanEvents([e.data])])
    }
    worker.onerror=e=>{e.preventDefault();worker?.terminate();worker=undefined}
  }catch{ /* The main-thread timer still detects recovered stalls. */ }
  let timer:number|undefined
  function stop(){
    window.clearInterval(timer)
    worker?.postMessage("pause")
  }
  function resume(){
    stop()
    if(document.visibilityState!=="visible")return
    let lastTick=performance.now()
    worker?.postMessage(currentArea())
    timer=window.setInterval(()=>{
      if(document.visibilityState!=="visible")return
      const now=performance.now()
      const code=stallCode(now-lastTick-2000)
      lastTick=now
      if(code)recordProblem(code)
      worker?.postMessage(currentArea())
    },2000)
  }
  resume()
  document.addEventListener("visibilitychange",resume)
  window.addEventListener("pagehide",stop)
  window.addEventListener("pageshow",resume)
  return ()=>{
    stop()
    worker?.terminate()
    worker=undefined
    document.removeEventListener("visibilitychange",resume)
    window.removeEventListener("pagehide",stop)
    window.removeEventListener("pageshow",resume)
    window.removeEventListener("error",error,true)
    window.removeEventListener("unhandledrejection",rejected)
  }
}
