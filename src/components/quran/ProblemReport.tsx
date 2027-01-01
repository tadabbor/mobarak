"use client"

import {useEffect, useState} from "react"
import {ChevronRight, ExternalLink, MessageCircle, ShieldCheck, Send, Bug, Copy, Download, Share2, Trash2, X} from "lucide-react"
import {Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle} from "@/components/ui/dialog"
import {useUiLanguage} from "@/lib/i18n"
import {logText, reportChoices, shakeDetector, snapshot, type ProblemKind, type Report} from "@/lib/diagnostics"
import {clearErrors, currentArea, monitorErrors, recentErrors} from "@/lib/diagnostic-store"
import {motionAvailable, ShakeSetting, useShakeEnabled} from "./ShakeSetting"
import {copyText} from "./VerseActions"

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

export default function ProblemReport(){
  const {t,dir}=useUiLanguage()
  const [report,setReport]=useState<Report|null>(null)
  const [step,setStep]=useState<"options"|"preview"|"direct">("direct")
  const [sending,setSending]=useState(false)
  const [issue,setIssue]=useState<number|null>(null)
  const [failure,setFailure]=useState("")
  const [status,setStatus]=useState("")
  const shake=useShakeEnabled()
  const [detect]=useState(shakeDetector)

  useEffect(monitorErrors,[])
  // A recovered stall or worker marker can arrive after the options opened.
  // Keep the snapshot fixed once the user starts reviewing it.
  useEffect(()=>{
    if(!report || (step!=="options" && report.events.length))return
    function refresh(){
      setReport(snapshot(recentErrors(),currentArea()))
      setStep("options")
    }
    window.addEventListener("mobarak:diagnostics-changed",refresh)
    return ()=>window.removeEventListener("mobarak:diagnostics-changed",refresh)
  },[report,step])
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
      if(a?.x!=null || g?.x!=null)motionAvailable()
      const old=previous
      previous=g
      const magnitude=a?.x!=null && a.y!=null && a.z!=null ? Math.hypot(a.x,a.y,a.z) :
        g && old ? Math.hypot((g.x??0)-(old.x??0),(g.y??0)-(old.y??0),(g.z??0)-(old.z??0)) : 0
      if(detect(performance.now(),magnitude))openProblemReport()
    }
    window.addEventListener("devicemotion",sample)
    return ()=>window.removeEventListener("devicemotion",sample)
  },[shake,report,detect])

  if(report===null)return null
  const text=logText(report)
  const empty=!report.events.length
  async function submit(){
    if(sending || issue || empty)return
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
        {step==="preview" && !empty && !issue ?
          <button type="button" className="icon-btn" disabled={sending} aria-label={t("report.back")} onClick={()=>setStep("options")}>
            <ChevronRight size={20} className="ltr:rotate-180" aria-hidden />
          </button> : <Bug size={21} aria-hidden/>}
        <DialogTitle className="flex-1">{t("report.title")}</DialogTitle>
        <DialogClose disabled={sending} className="icon-btn" aria-label={t("ui.313cbecb4d")}><X size={19}/></DialogClose>
      </div>
      {step==="options" || empty ? <>
        <DialogDescription className="sr-only">{t("report.title")}</DialogDescription>
        <button type="button" className="report-option" disabled={empty} onClick={()=>setStep("preview")}>
          <ShieldCheck size={24} aria-hidden />
          <span><strong>{t("report.app")}</strong><small>{t(empty?"report.choose":"report.appHint")}</small></span>
          {!empty && <ChevronRight className="report-next" size={18} aria-hidden />}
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
        <select className="min-h-11 min-w-0 flex-1 rounded-lg border px-2" disabled={sending || !!issue}
          value={report.kind} onChange={event=>{
            setReport({...report,kind:event.target.value as ProblemKind})
            setFailure("")
          }}>
          {reportChoices.map(kind=><option key={kind} value={kind}>{t("report.kind."+kind)}</option>)}
        </select>
      </label>
      <details className="report-details">
        <summary>{t("report.view")}</summary>
        <p className="report-hint">{t("report.privacy")}</p>
      <pre dir="ltr" tabIndex={0}>{text}</pre>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="chip" onClick={()=>download(file())}>
          <Download size={14}/>{t("settings.download")} TXT
        </button>
        {typeof navigator.share==="function" && <button type="button" className="chip" onClick={share}>
          <Share2 size={14}/>{t("ui.f910f3eee6")}
        </button>}
        <button type="button" className="chip" onClick={async()=>{
          try{await copyText(text);setStatus("ui.2d3a29b875")}catch{setStatus("ui.7087c79136")}
        }}><Copy size={14}/>{t("ui.5573893bf6")}</button>
        <button type="button" className="chip" disabled={sending} onClick={()=>{
          clearErrors();setReport(snapshot([],currentArea()));setIssue(null);setFailure("");setStatus("report.cleared")
        }}><Trash2 size={14}/>{t("report.clear")}</button>
      </div>
      </details>
      <div className="report-notice">
        {issue ? <p role="status">
          <a href={"https://github.com/tadabbor/mobarak/issues/"+issue} target="_blank" rel="noreferrer">
            {t("report.sent",{number:issue})}
          </a>
        </p> : <>
          <button type="button" disabled={sending || empty} onClick={submit}>
            <Send size={17}/>{t(sending?"report.sending":"report.send")}
          </button>
          {failure && <p role="alert">{t(failure)}</p>}
        </>}
      </div>
      </>}
      <ShakeSetting />
      {status && <p role="status">{t(status)}</p>}
    </DialogContent>
  </Dialog>
}
