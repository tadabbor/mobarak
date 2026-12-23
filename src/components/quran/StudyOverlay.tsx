"use client";
import {useEffect, useRef, useState} from "react"
import type {Editor} from "@tiptap/core"
import {GripVertical, X} from "lucide-react"
import {displayWordText} from "@/lib/word-parts"
import {studyDigits, studyT} from "@/lib/study-messages"
import type {SurahData} from "@/lib/quran"
import type {AnalysisLocation} from "@/lib/analysis"
import {studyDocument} from "@/lib/study-document"
import OccurrenceStepper from "./OccurrenceStepper"
import OccurrencePicker from "./OccurrencePicker"
import {normalizeWord,phraseStarts} from "./study-runs"

type Hit = {index:number; location:AnalysisLocation}
type Match = {hits:Hit[]; current:number; length:number}
type Entry = {index:number; text:string; legacy?:number}
type Point = {left:number;top:number}
function clamp(x:number,y:number,width:number,height:number) {
  return {left:Math.max(6,Math.min(x,innerWidth-width-6)),top:Math.max(6,Math.min(y,innerHeight-height-70))}
}
function beside(rect:DOMRect,width:number,height:number) {
  return clamp(rect.right-width,rect.bottom+height+80<innerHeight?rect.bottom+8:rect.top-height-8,width,height)
}

export default function StudyOverlay({editor,data,hide,request,jump,onEditing}:{
  onEditing:(active:boolean)=>void
  editor:Editor;data:SurahData;hide:boolean;request:number;jump:(ayah:number)=>void
}) {
  const [{words,tokens,positions}] = useState(()=>{
    const {words}=studyDocument(data)
    let pos=0
    return {words,tokens:words.map(w=>w.word?normalizeWord(displayWordText(w.word)):""),
      positions:words.map(w=>w.word?++pos:(pos=0))}
  })
  const [match,setMatch]=useState<Match|null>(null)
  const [point,setPoint]=useState<Point>({top:80,left:10})
  const [open,setOpen]=useState(false)
  const [entries,setEntries]=useState<Entry[]|null>(null)
  const [tip,setTip]=useState<(Point & {text:string})|null>(null)
  const [draft,setDraft]=useState<(Entry & Point & {existing:boolean})|null>(null)
  const editing = draft !== null
  useEffect(()=>onEditing(editing),[editing,onEditing])
  const drag=useRef<Point|null>(null)
  const seen=useRef(0)
  function element(i:number) {
    return editor.view.dom.querySelector<HTMLElement>('[data-index="'+i+'"]')
  }
  function notes() {
    const list:Entry[]=[]
    let cursor=0
    editor.state.doc.descendants((node,pos)=>{
      if(node.type.name==="studyNote") {
        list.push({index:Math.min(cursor,words.length-1),text:node.textContent,legacy:pos})
        return false
      }
      if(node.type.name==="verseWord"){
        cursor=node.attrs.index+1
        if(node.attrs.note) list.push({index:node.attrs.index,text:node.attrs.note})
      }
    })
    return list
  }
  function edit(index:number) {
    const el=element(index)
    if(!el)return
    setEntries(null)
    setTip(null)
    setDraft({index,existing:!!el.dataset.annotation,text:el.dataset.annotation??"",...beside(el.getBoundingClientRect(),238,124)})
  }
  useEffect(()=>{
    if(request===seen.current || editor.isDestroyed)return
    seen.current=request
    if(request<0){setDraft(null);setEntries(notes());return}
    const {from}=editor.state.selection
    let index=-1
    editor.state.doc.descendants((node,pos)=>{
      if(index<0 && pos>=from && node.type.name==="verseWord")index=node.attrs.index
    })
    edit(index<0?words.length-1:index)
  },[request,editor])
  useEffect(()=>{
    const root=editor.view.dom
    function click(event:MouseEvent){
      const target=(event.target as Element).closest<HTMLElement>("[data-annotation]")
      if(!hide && target && editor.state.selection.empty)edit(Number(target.dataset.index))
    }
    function selection(){
      const {from,to,empty}=editor.state.selection
      setOpen(false)
      if(empty){setMatch(null);return}
      const selected:number[]=[]
      editor.state.doc.nodesBetween(from,to,node=>{
        if(node.type.name==="verseWord" && words[node.attrs.index]?.word)selected.push(node.attrs.index)
      })
      const first=selected[0]
      if(!selected.length || selected.at(-1)!==first+selected.length-1){setMatch(null);return}
      const hits=phraseStarts(tokens,first,selected.length).map((index):Hit=>({
        index,location:[words[index].ayah,positions[index]]
      }))
      const anchor=element(first)
      if(!anchor || hits.length<2){setMatch(null);return}
      setPoint(beside(anchor.getBoundingClientRect(),168,34))
      setMatch({hits,current:hits.findIndex(h=>h.index===first),length:selected.length})
    }
    function hover(event:MouseEvent){
      const target=(event.target as Element).closest<HTMLElement>("[data-annotation]")
      if(!hide && target?.dataset.annotation)
        setTip({text:target.dataset.annotation,...beside(target.getBoundingClientRect(),280,120)})
      else setTip(null)
    }
    function clear(){setTip(null)}
    root.addEventListener("mouseover",hover)
    root.addEventListener("mouseleave",clear)
    window.addEventListener("scroll",clear)
    root.addEventListener("click",click)
    editor.on("selectionUpdate",selection)
    return ()=>{
      root.removeEventListener("mouseover",hover)
      root.removeEventListener("mouseleave",clear)
      window.removeEventListener("scroll",clear)
      root.removeEventListener("click",click)
      editor.off("selectionUpdate",selection)
    }
  },[editor,hide])
  useEffect(()=>{
    if(!match || editor.isDestroyed)return
    const marked:HTMLElement[]=[]
    const nodes=editor.view.dom.querySelectorAll<HTMLElement>(".verse-word")
    match.hits.forEach(({index},i)=>{
      for(let j=0;j<match.length;j++){
        const el=nodes[index+j]
        if(!el)continue
        if(el.dataset.repeat!=="active")el.dataset.repeat=i===match.current?"active":"other"
        marked.push(el)
      }
    })
    return ()=>marked.forEach(el=>delete el.dataset.repeat)
  },[match,editor])
  function move(current:number) {
    if(!match || !match.hits[current])return
    const hit=match.hits[current]
    if(element(hit.index)?.closest(".folded-section"))jump(hit.location[0])
    element(hit.index)?.scrollIntoView({block:"center"})
    setMatch({...match,current})
  }
  function save(text:string){
    if(!draft)return
    const tr=editor.state.tr
    tr.doc.descendants((node,pos)=>{
      if(node.type.name==="verseWord" && node.attrs.index===draft.index)
        tr.setNodeAttribute(pos,"note",text.trim()||null)
    })
    editor.view.dispatch(tr)
    setDraft(null)
  }
  const current=match?.current??0
  return <>
    {tip && !draft && !entries && !hide && <aside role="tooltip" className="study-float study-tip" dir="auto" style={{left:tip.left,top:tip.top}}>{tip.text}</aside>}
    {entries && <section className="study-float study-index" dir="rtl" role="dialog" aria-label={studyT("notes")}>
      <button onClick={()=>setEntries(null)} aria-label="بستن"><X size={18}/></button>
      <strong>{studyT("notes")} ({studyDigits(entries.length)})</strong>
      {entries.map((entry,i)=><button className="study-entry" key={i} onClick={()=>{
        setEntries(null)
        jump(words[entry.index].ayah)
        if(entry.legacy!==undefined){
          const node=editor.state.doc.nodeAt(entry.legacy)
          if(node?.attrs.folded)editor.view.dispatch(editor.state.tr.setNodeAttribute(entry.legacy,"folded",false))
          const dom=editor.view.nodeDOM(entry.legacy)
          if(dom instanceof HTMLElement)dom.scrollIntoView({block:"center"})
        }else edit(entry.index)
      }}>آیهٔ {studyDigits(words[entry.index].ayah)} · {entry.text}</button>)}
    </section>}
    {draft && !hide && <form className="study-float study-draft" dir="rtl" role="dialog" style={{left:draft.left,top:draft.top}}
      onKeyDown={e=>{if(e.key==="Escape")setDraft(null)}} onSubmit={e=>{e.preventDefault();save(draft.text)}}>
      <strong>آیهٔ {studyDigits(words[draft.index].ayah)}</strong>
      <textarea rows={2} autoFocus aria-label={studyT("notes")} value={draft.text} onChange={e=>setDraft({...draft,text:e.target.value})}/>
      <button disabled={!draft.text.trim()}>ذخیره</button>
      <button type="button" onClick={()=>setDraft(null)}>انصراف</button>
      {draft.existing && <button type="button" onClick={()=>save("")}>حذف</button>}
    </form>}
    {match && !draft && !entries && <nav dir="rtl" className="study-float study-repeat" style={point} aria-label="تکرارهای عبارت">
      <button aria-label="جابه‌جایی" style={{touchAction:"none",cursor:"grab"}}
        onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={left:e.clientX-point.left,top:e.clientY-point.top}}}
        onLostPointerCapture={()=>drag.current=null}
        onPointerMove={e=>{if(drag.current)setPoint(clamp(e.clientX-drag.current.left,e.clientY-drag.current.top,168,34))}}><GripVertical size={14}/></button>
      <OccurrenceStepper previous={{label:"قبلی",disabled:!current,onClick:()=>move(current-1)}}
        next={{label:"بعدی",disabled:current===match.hits.length-1,onClick:()=>move(current+1)}}
        center={<OccurrencePicker open={open} onOpenChange={setOpen} items={match.hits.map(h=>h.location)} index={current}
          surah={data} groupKey={match.hits[0].index+"-"+match.length} title={null} phraseLength={match.length}
          count={studyDigits(current+1)+" از "+studyDigits(match.hits.length)} label="همهٔ تکرارها"
          onSelect={loc=>move(match.hits.findIndex(h=>h.location[0]===loc[0] && h.location[1]===loc[1]))}/>}
      />
      <button aria-label="بستن" onClick={()=>setMatch(null)}><X size={14}/></button>
    </nav>}
  </>
}
