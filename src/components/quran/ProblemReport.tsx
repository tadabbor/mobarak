"use client"

import {useEffect, useState} from "react"
import {ChevronRight, ExternalLink, MessageCircle, ShieldCheck, Send, Bug, Copy, Download, Share2, Smartphone, Trash2, X} from "lucide-react"
import {Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle} from "@/components/ui/dialog"
import {useUiLanguage} from "@/lib/i18n"
import {logText, problemKinds, shakeDetector, snapshot, type ProblemKind, type Report} from "@/lib/diagnostics"
import {clearErrors, currentArea, monitorErrors, recentErrors} from "@/lib/diagnostic-store"
import {readStored, writeStored} from "@/lib/reader-storage"
import {copyText} from "./VerseActions"

const shakeKey="mushaf.support.shake.v1"
const eventName="mobarak:report"
export function openReportOptions(){
  window.dispatchEvent(new CustomEvent(eventName,{detail:"options"}))
}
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
  const [step,setStep]=useState<"options"|"preview"|"direct">("direct")
  const [sending,setSending]=useState(false)
  const [issue,setIssue]=useState<number|null>(null)
  const [failure,setFailure]=useState("")
  const [status,setStatus]=useState("")
  const [shake,setShake]=useState(()=>readStored<boolean>(shakeKey,false)===true)
  const [detect]=useState(shakeDetector)
  const [asking,setAsking]=useState(false)

  useEffect(monitorErrors,[])
  useEffect(()=>{
    function open(event:Event){
      setStep(event instanceof CustomEvent && event.detail==="options"?"options":"direct")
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
        {step==="preview" && !issue ?
          <button type="button" className="icon-btn" disabled={sending} aria-label={t("report.back")} onClick={()=>setStep("options")}>
            <ChevronRight size={20} className="ltr:rotate-180" aria-hidden />
          </button> : <Bug size={21} aria-hidden/>}
        <DialogTitle className="flex-1">{t("report.title")}</DialogTitle>
        <DialogClose disabled={sending} className="icon-btn" aria-label={t("ui.313cbecb4d")}><X size={19}/></DialogClose>
      </div>
      {step==="options" ? <>
        <DialogDescription className="sr-only">{t("report.title")}</DialogDescription>
        <button type="button" className="report-option" onClick={()=>setStep("preview")}>
          <ShieldCheck size={24} aria-hidden />
          <span><strong>{t("report.app")}</strong><small>{t("report.appHint")}</small></span>
          <ChevronRight className="report-next" size={18} aria-hidden />
        </button>
        <a className="report-option" href="https://ble.ir/mobarak_bot" target="_blank" rel="noopener noreferrer">
          <MessageCircle size={24} aria-hidden />
          <span><strong>{t("report.bale")}</strong><small>{t("report.baleHint")}</small></span>
          <ExternalLink size={17} aria-hidden />
        </a>
      </> : <>
      <DialogDescription className="sr-only">{t("report.appHint")}</DialogDescription>
      <label className="flex items-center gap-3">
        {t("report.kind")}
        <select className="min-h-11 flex-1 rounded-lg border px-2" disabled={sending || !!issue}
          value={needsKind?"":report.kind} onChange={event=>{
            setReport({...report,kind:event.target.value as ProblemKind})
            setFailure("")
          }}>
          {!report.events.length && <option value="" disabled>{t("report.select")}</option>}
          {problemKinds.filter(kind=>report.events.length || kind!=="other").map(kind=><option key={kind} value={kind}>{t("report.kind."+kind)}</option>)}
        </select>
      </label>
      <details className="report-details">
        <summary>{t("report.view")}</summary>
        <p className="report-hint">{t("report.privacy")}</p>
      <pre dir="ltr" tabIndex={0}>{text}</pre>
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
      </details>
      <div className="report-notice">
        {issue ? <p role="status">
          <a href={"https://github.com/tadabbor/mobarak/issues/"+issue} target="_blank" rel="noreferrer">
            {t("report.sent",{number:issue})}
          </a>
        </p> : <>
          <p>{t("report.public")}</p>
          <button type="button" disabled={sending || needsKind} onClick={submit}>
            <Send size={17}/>{t(sending?"report.sending":"report.send")}
          </button>
          {failure && <p role="alert">{t(failure)}</p>}
        </>}
      </div>
      <div className="reader-display-translation">
        <span><Smartphone size={18}/>{t("report.shake")}</span>
        <button type="button" className="reader-display-switch" role="switch" disabled={asking}
          aria-label={t("report.shake")} aria-checked={shake} onClick={toggleMotion}><span/></button>
      </div>
      {status && <p role="status">{t(status)}</p>}
      </>}
    </DialogContent>
  </Dialog>
}
