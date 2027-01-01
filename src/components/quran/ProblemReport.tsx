"use client"

import {useEffect, useState} from "react"
import {Send, Bug, Copy, Download, Share2, Smartphone, Trash2, X} from "lucide-react"
import {Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle} from "@/components/ui/dialog"
import {useUiLanguage} from "@/lib/i18n"
import {logText, problemKinds, shakeDetector, snapshot, type ProblemKind, type Report} from "@/lib/diagnostics"
import {clearErrors, currentArea, monitorErrors, recentErrors} from "@/lib/diagnostic-store"
import {readStored, writeStored} from "@/lib/reader-storage"
import {copyText} from "./VerseActions"

const shakeKey="mushaf.support.shake.v1"
const eventName="mobarak:report"
export function openProblemReport(){
  window.dispatchEvent(new Event(eventName))
}

function download(file:File){
  const link=document.createElement("a")
  link.href=URL.createObjectURL(file)
  link.download=file.name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}

function motionPermission(){
  return (window.DeviceMotionEvent as (typeof DeviceMotionEvent & {
    requestPermission?:()=>Promise<PermissionState>
  })|undefined)?.requestPermission
}

export default function ProblemReport(){
  const {t,dir}=useUiLanguage()
  const [report,setReport]=useState<Report|null>(null)
  const [sending,setSending]=useState(false)
  const [issue,setIssue]=useState<number|null>(null)
  const [failure,setFailure]=useState("")
  const [status,setStatus]=useState("")
  const [shake,setShake]=useState(()=>readStored<boolean>(shakeKey,false)===true)
  const [detect]=useState(shakeDetector)
  const [asking,setAsking]=useState(false)

  useEffect(monitorErrors,[])
  useEffect(()=>{
    function open(){
      setReport(old=>old??snapshot(recentErrors(),currentArea()))
      setStatus("")
    }
    window.addEventListener(eventName,open)
    return ()=>window.removeEventListener(eventName,open)
  },[])
  useEffect(()=>{
    if(!shake||report!==null)return
    let previous:DeviceMotionEventAcceleration|null=null
    function sample(event:DeviceMotionEvent){
      if(document.visibilityState!=="visible"){previous=null;return}
      const a=event.acceleration
      const g=event.accelerationIncludingGravity
      const old=previous
      previous=g
      const magnitude=a?.x!=null && a.y!=null && a.z!=null ? Math.hypot(a.x,a.y,a.z) :
        g && old ? Math.hypot((g.x??0)-(old.x??0),(g.y??0)-(old.y??0),(g.z??0)-(old.z??0)) : 0
      if(detect(performance.now(),magnitude))openProblemReport()
    }
    window.addEventListener("devicemotion",sample)
    return ()=>window.removeEventListener("devicemotion",sample)
  },[shake,report,detect])

  async function toggleMotion(){
    setStatus("")
    if(!shake){
      if(!window.DeviceMotionEvent || !window.isSecureContext){setStatus("report.motionFailed");return}
      setAsking(true)
      try{
        const request=motionPermission()
        if(request && await request.call(window.DeviceMotionEvent)!=="granted"){
          setStatus("report.motionFailed")
          return
        }
      }catch{setStatus("report.motionFailed");return}
      finally{setAsking(false)}
    }
    writeStored(shakeKey,!shake)
    setShake(!shake)
  }

  if(report===null)return null
  const text=logText(report)
  const needsKind=!report.events.length && report.kind==="other"
  async function submit(){
    if(sending || issue || needsKind)return
    setSending(true)
    setFailure("")
    try{
      const path="/api/problem-reports"
      const endpoint=process.env.NEXT_PUBLIC_DESKTOP==="1"?"https://mobarak.app"+path:path
      const response=await fetch(endpoint,{
        method:"POST",credentials:"omit",referrerPolicy:"origin",redirect:"error",
        cache:"no-store",signal:AbortSignal.timeout(15000),
        headers:{"Content-Type":"application/json"},body:JSON.stringify(report)
      })
      if(response.status===503){setFailure("report.unavailable");return}
      if(response.status===429){setFailure("report.limited");return}
      if(response.status!==201)throw Error()
      const {number}=await response.json()
      if(!Number.isSafeInteger(number) || number<=0)throw Error()
      setIssue(number)
    }catch{setFailure("report.failed")}
    finally{setSending(false)}
  }
  const file=()=>new File([text],"mobarak-log.txt",{type:"text/plain"})
  async function share(){
    try{
      const files=[file()]
      if(navigator.canShare?.({files}))await navigator.share({files})
      else await navigator.share({text})
    }catch(error){
      if(!(error instanceof DOMException && error.name==="AbortError"))setStatus("report.shareFailed")
    }
  }
  return <Dialog open onOpenChange={open=>{if(!open && !sending){setReport(null);setIssue(null);setFailure("")}}}>
    <DialogContent dir={dir} showCloseButton={false} className="report-dialog">
      <div className="flex items-center gap-2">
        <Bug size={21} aria-hidden/>
        <DialogTitle className="flex-1">{t("report.title")}</DialogTitle>
        <DialogClose disabled={sending} className="icon-btn" aria-label={t("ui.313cbecb4d")}><X size={19}/></DialogClose>
      </div>
      <DialogDescription className="report-hint">{t("report.privacy")}</DialogDescription>
      <label className="flex items-center gap-3">
        {t("report.kind")}
        <select className="min-h-11 flex-1 rounded-lg border px-2" disabled={sending || !!issue}
          value={report.kind} onChange={event=>{
            setReport({...report,kind:event.target.value as ProblemKind})
            setFailure("")
          }}>
          {problemKinds.map(kind=><option key={kind} value={kind}>{t("report.kind."+kind)}</option>)}
        </select>
      </label>
      <pre dir="ltr" tabIndex={0}>{text}</pre>
      <div className="report-notice">
        {issue ? <p role="status">
          <a href={"https://github.com/tadabbor/mobarak/issues/"+issue} target="_blank" rel="noreferrer">
            {t("report.sent",{number:issue})}
          </a>
        </p> : <>
          <p>{t("report.public")}</p>
          {needsKind && <p>{t("report.choose")}</p>}
          <button type="button" disabled={sending || needsKind} onClick={submit}>
            <Send size={17}/>{t(sending?"report.sending":"report.send")}
          </button>
          {failure && <p role="alert">{t(failure)}</p>}
        </>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="chip min-h-11" onClick={()=>download(file())}>
          <Download size={16}/>{t("settings.download")} TXT
        </button>
        {typeof navigator.share==="function" && <button type="button" className="chip min-h-11" onClick={share}>
          <Share2 size={16}/>{t("ui.f910f3eee6")}
        </button>}
        <button type="button" className="chip min-h-11" onClick={async()=>{
          try{await copyText(text);setStatus("ui.2d3a29b875")}catch{setStatus("ui.7087c79136")}
        }}><Copy size={16}/>{t("ui.5573893bf6")}</button>
        <button type="button" className="chip min-h-11" disabled={sending} onClick={()=>{
          clearErrors();setReport(snapshot([],currentArea()));setIssue(null);setFailure("");setStatus("report.cleared")
        }}><Trash2 size={16}/>{t("report.clear")}</button>
      </div>
      <div className="report-hint">{t("report.support")} <a href="https://ble.ir/mobarak_bot" target="_blank" rel="noreferrer">{t("about.help")}</a></div>
      <div className="reader-display-translation">
        <span><Smartphone size={18}/>{t("report.shake")}</span>
        <button type="button" className="reader-display-switch" role="switch" disabled={asking}
          aria-label={t("report.shake")} aria-checked={shake} onClick={toggleMotion}><span/></button>
      </div>
      {status && <p role="status">{t(status)}</p>}
    </DialogContent>
  </Dialog>
}
