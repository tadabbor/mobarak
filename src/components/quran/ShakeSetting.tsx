"use client"

import {useState, useSyncExternalStore} from "react"
import {isMobileDevice} from "@/lib/mobile-share"
import {Smartphone} from "lucide-react"
import {useUiLanguage} from "@/lib/i18n"
import {readStored, writeStored} from "@/lib/reader-storage"

const key="mushaf.support.shake.v1"
const change="mobarak:shake-setting"
let sessionChoice:boolean|undefined
let granted=false
export function motionAvailable(){
  if(granted)return
  granted=true
  window.dispatchEvent(new Event(change))
}

function motionPermission(){
  return (window.DeviceMotionEvent as (typeof DeviceMotionEvent & {
    requestPermission?:()=>Promise<PermissionState>
  })|undefined)?.requestPermission
}

function subscribe(update:()=>void){
  function refresh(event:StorageEvent){
    if(event.key===key || event.key===null){sessionChoice=undefined;update()}
  }
  window.addEventListener(change,update)
  window.addEventListener("storage",refresh)
  return ()=>{
    window.removeEventListener(change,update)
    window.removeEventListener("storage",refresh)
  }
}

function supported(){
  return window.isSecureContext && !!window.DeviceMotionEvent && isMobileDevice()
}

function enabled(){
  if(!supported())return false
  return sessionChoice ?? (readStored<boolean>(key,true)!==false)
}

export function useShakeEnabled(){
  return useSyncExternalStore(subscribe,enabled,()=>false)
}

export function ShakeSetting(){
  const {t}=useUiLanguage()
  const available=useSyncExternalStore(subscribe,supported,()=>false)
  const shake=useShakeEnabled()
  const needsPermission=useSyncExternalStore(subscribe,()=>!!motionPermission() && !granted,()=>false)
  const [asking,setAsking]=useState(false)
  const [failed,setFailed]=useState(false)
  async function setEnabled(next:boolean){
    setFailed(false)
    if(next){
      if(!window.DeviceMotionEvent || !window.isSecureContext){setFailed(true);return}
      setAsking(true)
      try{
        const request=motionPermission()
        if(request && await request.call(window.DeviceMotionEvent)!=="granted"){
          setFailed(true)
          return
        }
        motionAvailable()
      }catch{setFailed(true);return}
      finally{setAsking(false)}
    }
    sessionChoice=next
    writeStored(key,next)
    window.dispatchEvent(new Event(change))
  }
  if(!available)return null
  return <section>
    <div className="reader-display-translation min-h-11">
      <span><Smartphone size={18} aria-hidden/>{t("report.shake")}</span>
      <button type="button" className="reader-display-switch" role="switch" disabled={asking}
        aria-label={t("report.shake")} aria-checked={shake} onClick={()=>setEnabled(!shake)}><span/></button>
    </div>
    {shake && needsPermission && <button type="button" className="min-h-9 text-sm underline underline-offset-4" disabled={asking}
      onClick={()=>setEnabled(true)}>{t("report.permission")}</button>}
    {failed && <p role="status">{t("report.motionFailed")}</p>}
  </section>
}
