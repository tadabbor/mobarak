"use client"
import {useEffect,useRef,useState} from "react"
import type {Editor} from "@tiptap/core"
import {ListEnd,ListRestart} from "lucide-react"
import {studyT as st} from "@/lib/study-messages"

export default function StudyNumbering({editor}:{editor:Editor}){
  const [target,setTarget]=useState<{button:HTMLElement;left:number;top:number}|null>(null)
  const menu=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const root=editor.view.dom
    const signal=new AbortController()
    const options={signal:signal.signal,capture:true}
    function close(){setTarget(null)}
    function open(event:MouseEvent){
      const button=(event.target as Element).closest<HTMLElement>(".study-number")
      if(!button)return
      event.preventDefault()
      event.stopPropagation()
      const box=button.getBoundingClientRect()
      setTarget({button,left:Math.max(6,Math.min(innerWidth-200,box.right-188)),
        top:box.bottom+175<innerHeight?box.bottom:Math.max(6,box.top-108)})
    }
    root.addEventListener("click",open,options)
    root.addEventListener("contextmenu",open,options)
    document.addEventListener("pointerdown",e=>{
      if(!menu.current?.contains(e.target as Node))close()
    },options)
    window.addEventListener("scroll",close,options)
    editor.on("update",close)
    return ()=>{signal.abort();editor.off("update",close)}
  },[editor])
  if(!target)return null
  function apply(mode:"restart"|"continue"){
    const li=target?.button.closest("li")
    if(li?.isConnected){
      const pos=editor.view.posAtDOM(li,0)-1
      if(pos>=0 && editor.state.doc.nodeAt(pos)?.type.name==="listItem")
        editor.view.dispatch(editor.state.tr.setNodeAttribute(pos,"sequence",mode))
      target?.button.focus({preventScroll:true})
    }
    setTarget(null)
  }
  return <div dir="rtl" ref={menu} className="study-float study-number-menu" role="dialog"
    aria-label={st("listOptions")} style={{left:target.left,top:target.top}}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setTarget(null)}}
    onKeyDown={e=>{if(e.key==="Escape"){target.button.focus({preventScroll:true});setTarget(null)}}}>
    <button autoFocus onClick={()=>apply("continue")}><ListEnd size={17}/>{st("continueList")}</button>
    <button onClick={()=>apply("restart")}><ListRestart size={17}/>{st("restartList")}</button>
  </div>
}
