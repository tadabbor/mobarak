"use client";
import {useEffect, useRef, useState} from "react"
import type {Editor} from "@tiptap/core"
import {ChevronLeft, GripVertical, X, Trash2, StickyNote, Bold, Copy, Check, Highlighter, Eraser} from "lucide-react"
import {displayWordText} from "@/lib/word-parts"
import {StudyGrip} from "./StudyBrowse"
import {Dialog, DialogContent, DialogTitle, DialogDescription, DialogClose} from "@/components/ui/dialog"
import {studyDigits, studyDirection, studyT} from "@/lib/study-messages"
import type {SurahData} from "@/lib/quran"
import type {AnalysisLocation} from "@/lib/analysis"
import {studyDocument} from "@/lib/study-document"
import OccurrenceStepper from "./OccurrenceStepper"
import OccurrencePicker from "./OccurrencePicker"
import {normalizeWord,phraseStarts,studyColors,type Shade} from "./study-runs"

type Hit = {index:number; location:AnalysisLocation}
type Match = {hits:Hit[]; current:number; length:number; from:number;to:number; plain?:boolean}
type Entry = {index:number; text:string; legacy?:number;color?:Shade}
type Point = {left:number;top:number}
function clamp(x:number,y:number,width:number,height:number) {
  return {left:Math.max(6,Math.min(x,innerWidth-width-6)),top:Math.max(6,Math.min(y,innerHeight-height-70))}
}
function beside(rect:DOMRect,width:number,height:number) {
  return clamp(rect.right-width,rect.bottom+height+80<innerHeight?rect.bottom+8:rect.top-height-8,width,height)
}

export default function StudyOverlay({editor,data,hide,request,jump}:{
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
  const [palette,setPalette]=useState(false)
  const [copy,setCopy]=useState<"ok"|"failed"|null>(null)
  const notesOpener=useRef<HTMLElement|null>(null)
  const box=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(!draft)return
    function outside(e:PointerEvent){
      if(!box.current?.contains(e.target as Node)){setDraft(null);setPalette(false)}
    }
    function close(e:KeyboardEvent){if(e.key==="Escape"){setDraft(null);setPalette(false)}}
    document.addEventListener("pointerdown",outside,true)
    document.addEventListener("keydown",close)
    return ()=>{document.removeEventListener("pointerdown",outside,true);document.removeEventListener("keydown",close)}
  },[!!draft])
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
        if(node.attrs.note) list.push({index:node.attrs.index,text:node.attrs.note,color:node.marks.find(m=>m.type.name==="studyTint")?.attrs.color})
      }
    })
    return list
  }
  function edit(index:number) {
    const el=element(index)
    if(!el)return
    setEntries(null)
    setTip(null)
    setPalette(false)
    setMatch(null)
    setDraft({index,existing:!!el.dataset.annotation,text:el.dataset.annotation??"",...beside(el.getBoundingClientRect(),240,84)})
  }
  useEffect(()=>{
    if(request===seen.current || editor.isDestroyed)return
    seen.current=request
    if(request<0){
      notesOpener.current=document.activeElement instanceof HTMLElement ? document.activeElement : null
      setDraft(null)
      setMatch(null)
      setTip(null)
      setEntries(notes())
      return
    }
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
      setOpen(false);setPalette(false);setCopy(null)
      if(empty){setMatch(null);return}
      const selected:number[]=[]
      editor.state.doc.nodesBetween(from,to,node=>{
        if(node.type.name==="verseWord" && words[node.attrs.index]?.word)selected.push(node.attrs.index)
      })
      if(!selected.length){
        const rect=editor.view.coordsAtPos(from)
        setPoint(beside(new DOMRect(rect.left,rect.top,1,rect.bottom-rect.top),160,40))
        setMatch({hits:[],current:0,length:0,plain:true,from,to})
        return
      }
      const first=selected[0],length=selected[selected.length-1]-first+1
      const starts=length===selected.length?phraseStarts(tokens,first,length):[]
      const hits=(starts.length?starts:[first]).map((index):Hit=>({
        index,location:[words[index].ayah,positions[index]]
      }))
      const anchor=element(first)
      if(!anchor){setMatch(null);return}
      const rect=anchor.getBoundingClientRect()
      setPoint(beside(rect,hits.length>1?294:202,40))
      setMatch({hits,current:Math.max(0,hits.findIndex(h=>h.index===first)),length,from,to})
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
    if(tr.docChanged)editor.view.dispatch(tr)
    setDraft({...draft,text,existing:!!text.trim()})
  }
  function mark(kind:"bold"|"studyTint",color?:Shade){
    const tr=editor.state.tr
    const type=editor.schema.marks[kind]
    const first=draft?.index??match?.hits[match.current]?.index
    const ranges:{from:number;to:number}[]=[]
    if(first!==undefined){
      const size=draft?1:match?.length??1
      tr.doc.descendants((node,pos)=>{
        if(node.type.name==="verseWord" && node.attrs.index>=first && node.attrs.index<first+size)
          ranges.push({from:pos,to:pos+node.nodeSize})
      })
    }else if(match)ranges.push(match)
    const remove=kind==="bold"?ranges.every(r=>tr.doc.rangeHasMark(r.from,r.to,type)):!color
    for(const {from,to} of ranges){
      tr.removeMark(from,to,type)
      if(!remove)tr.addMark(from,to,type.create(color?{color}:undefined))
    }
    if(tr.docChanged)editor.view.dispatch(tr)
    setPalette(false)
    if(match)setMatch(null)
  }
  async function copySelection(){
    if(!match)return
    const start=match.hits[match.current]?.index
    const text=match.plain?editor.state.doc.textBetween(match.from,match.to," "):
      words.slice(start,start+match.length).map(w=>w.word?displayWordText(w.word):"("+studyDigits(w.ayah)+")").join(" ")
    try{await navigator.clipboard.writeText(text);setCopy("ok")}catch{setCopy("failed")}
  }
  const swatches=palette && <div className="study-swatches">
    {studyColors.map(c=><button key={c} title={studyT(c)} aria-label={studyT(c)} onClick={()=>mark("studyTint",c)}><i data-tint={c}/></button>)}
    <button title={studyT("clearTint")} aria-label={studyT("clearTint")} onClick={()=>mark("studyTint")}><Eraser size={16}/></button>
  </div>
  const marker=<button aria-label={studyT("color")} title={studyT("color")} aria-expanded={palette} onClick={()=>setPalette(!palette)}><Highlighter size={16}/></button>
  const current=match?.current??0
  return <>
    {tip && !draft && !entries && !hide && <aside role="tooltip" className="study-float study-tip" dir="auto" style={{left:tip.left,top:tip.top}}>{tip.text}</aside>}
    {entries && <Dialog open onOpenChange={next=>{if(!next)setEntries(null)}}>
      <DialogContent dir={studyDirection()} className="study-transfer study-browse study-index" showCloseButton={false}
        onCloseAutoFocus={e=>{
          e.preventDefault()
          notesOpener.current?.focus({preventScroll:true})
        }}>
        <StudyGrip onDismiss={()=>setEntries(null)}/>
        <div className="transfer-title">
          <DialogTitle>{studyT("notesOf",{name:data.fa})}</DialogTitle>
          <DialogClose aria-label={studyT("close")} className="icon-btn"><X size={18}/></DialogClose>
        </div>
        <DialogDescription className="sr-only">{studyT("noteCount",{count:entries.length})}</DialogDescription>
        <div className="study-browse-list">
          {!entries.length && <p>{studyT("emptyNotes")}</p>}
          {entries.map((entry,i)=>{
            const {ayah,word}=words[entry.index]
            return <button type="button" className="study-entry" data-tint={entry.color} key={i} onClick={()=>{
              notesOpener.current=null
              setEntries(null)
              requestAnimationFrame(()=>{
                if(editor.isDestroyed)return
                jump(ayah)
                if(entry.legacy!==undefined){
                  const node=editor.state.doc.nodeAt(entry.legacy)
                  if(node?.attrs.folded)editor.view.dispatch(editor.state.tr.setNodeAttribute(entry.legacy,"folded",false))
                  const dom=editor.view.nodeDOM(entry.legacy)
                  if(dom instanceof HTMLElement)dom.scrollIntoView({block:"center"})
                } else {
                  element(entry.index)?.scrollIntoView({block:"center"})
                  edit(entry.index)
                }
              })
            }}>
              <span>
                <small>{studyT("verse")} {studyDigits(ayah)}
                  {word && entry.legacy===undefined && <bdi className="font-quran" lang="ar">{displayWordText(word)}</bdi>}
                </small>
                <span dir="auto">{entry.text}</span>
              </span>
              <ChevronLeft size={17} aria-hidden="true"/>
            </button>
          })}
        </div>
      </DialogContent>
    </Dialog>}
    {draft && <div ref={box} className="study-float study-draft" dir="rtl" role="dialog" aria-label={studyT("notes")} style={{left:draft.left,top:draft.top}}>
      <textarea key={draft.index} rows={2} autoFocus placeholder={studyT("noteText")} aria-label={studyT("noteText")}
        value={draft.text} onChange={e=>save(e.target.value)}/>
      <div className="draft-controls">
        <button aria-label={studyT("close")} title={studyT("close")} onClick={()=>setDraft(null)}><X size={15}/></button>
        {marker}
        {draft.existing && <button aria-label={studyT("deleteNote")} title={studyT("deleteNote")}
          onClick={()=>{save("");setDraft(null)}}><Trash2 size={15}/></button>}
      </div>
      {swatches}
    </div>}
    {match && !draft && !entries && <nav dir="rtl" className="study-float study-repeat" style={point}
      onMouseDown={e=>e.preventDefault()} aria-label={studyT("selectionTools")}>
      <button aria-label="جابه‌جایی" style={{touchAction:"none",cursor:"grab"}}
        onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={left:e.clientX-point.left,top:e.clientY-point.top}}}
        onLostPointerCapture={()=>drag.current=null}
        onPointerMove={e=>{if(drag.current)setPoint(clamp(e.clientX-drag.current.left,e.clientY-drag.current.top,match.hits.length>1?294:202,42))}}><GripVertical size={14}/></button>
      {!match.plain && <button title={studyT("addNote")} aria-label={studyT("addNote")} onClick={()=>edit(match.hits[current].index)}><StickyNote size={16}/></button>}
      <button title={studyT("bold")} aria-label={studyT("bold")} onClick={()=>mark("bold")}><Bold size={16}/></button>
      {marker}
      <button title={studyT("copySelection")} aria-label={studyT("copySelection")} onClick={copySelection}>{copy==="ok"?<Check size={16}/>:<Copy size={16}/>}</button>
      {copy==="failed" && <span role="alert">{studyT("copyFailed")}</span>}
      {swatches}
      {match.hits.length>1 && <OccurrenceStepper previous={{label:"قبلی",disabled:!current,onClick:()=>move(current-1)}}
        next={{label:"بعدی",disabled:current===match.hits.length-1,onClick:()=>move(current+1)}}
        center={<OccurrencePicker open={open} onOpenChange={setOpen} items={match.hits.map(h=>h.location)} index={current}
          surah={data} groupKey={match.hits[0].index+"-"+match.length} title={null} phraseLength={match.length}
          count={studyDigits(current+1)+" از "+studyDigits(match.hits.length)} label="همهٔ تکرارها"
          onSelect={loc=>move(match.hits.findIndex(h=>h.location[0]===loc[0] && h.location[1]===loc[1]))}/>}
      />}
      <button aria-label="بستن" onClick={()=>setMatch(null)}><X size={14}/></button>
    </nav>}
  </>
}
