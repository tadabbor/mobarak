"use client";
import {useEffect, useLayoutEffect, useRef, useState, type ReactNode,type RefObject} from "react"
import type {Editor} from "@tiptap/core"
import type {Transaction} from "@tiptap/pm/state"
import {CornerDownLeft, ListMinus, ListPlus, GripVertical, X, Trash2, Pencil, StickyNote, Bold, Copy, Check, Highlighter, Eraser} from "lucide-react"
import {displayWordText} from "@/lib/word-parts"
import {writeRangeNote,type RangeNote} from "@/lib/study-notes"
import {StudyMatchBands,StudyNoteLines,editorNotes,useVerseSelection} from "./StudySelection"
import {useHeadingStart} from "./StudyHeadingStart"
import StudyNumbering from "./StudyNumbering"
import StudyIndex from "./StudyIndex"
import type {AdditionalEntry} from "@/lib/study-index"
import {studyDigits, studyT} from "@/lib/study-messages"
import type {SurahData} from "@/lib/quran"
import type {AnalysisLocation} from "@/lib/analysis"
import {studyDocument} from "@/lib/study-document"
import OccurrenceStepper from "./OccurrenceStepper"
import QuranText, { QuranRange } from "./QuranText"
import OccurrencePicker from "./OccurrencePicker"
import {quranDisplayText} from "@/lib/quran-display"
import {studyPhrases,type WordSlice} from "./study-phrases"
import {studyTitle} from "@/lib/study-shortcuts"
import {formatOccurrences} from "./study-structure"
import {studyColors,type Shade} from "./study-runs"

type Hit = WordSlice & {location:AnalysisLocation}
export type SelectionCommand=(name:string)=>boolean
type Match = {hits:Hit[];count?:number; current:number; length:number;phrase?:string; from:number;to:number; plain?:boolean;native?:boolean}
type Notes = ReturnType<typeof editorNotes>
type Point = {left:number;top:number}
function viewport(){
  const view=window.visualViewport
  const top=view?.offsetTop??0,left=view?.offsetLeft??0
  const bottom=top+(view?.height??innerHeight)
  const toolbar=document.querySelector(".paper-tools")?.getBoundingClientRect()
  const header=document.querySelector(".study-navigation")?.getBoundingClientRect()
  return {left:left+6,right:left+(view?.width??innerWidth)-6,
    top:Math.max(top,header?.bottom??0)+6,bottom:Math.min(bottom,toolbar?.top??bottom)-6}
}
function clamp(x:number,y:number,width:number,height:number,view=viewport()) {
  return {left:Math.max(view.left,Math.min(x,view.right-width)),
    top:Math.max(view.top,Math.min(y,view.bottom-height))}
}
function beside(rect:DOMRect,width:number,height:number) {
  const view=viewport()
  const below=view.bottom-rect.bottom-8,above=rect.top-view.top-8
  const top=below>=height || below>=above?rect.bottom+8:rect.top-height-8
  return clamp(rect.right-width,top,width,height,view)
}

export default function StudyOverlay({editor,data,hide,request,jump,additional,indexActions,selectionCommand}:{
  selectionCommand:RefObject<SelectionCommand|null>;
  indexActions:(close:()=>void)=>ReactNode;
  additional:AdditionalEntry[];
  editor:Editor;data:SurahData;hide:boolean;request:number;jump:(ayah:number)=>void
}) {
  const [{words,phrases}] = useState(()=>{
    const {words}=studyDocument(data)
    const phrases=studyPhrases(words.map(({ayah,word})=>({
      ayah,text:word?quranDisplayText(displayWordText(word)):""
    })),data.n)
    return {words,phrases}
  })
  const [match,setMatch]=useState<Match|null>(null)
  const [point,setPoint]=useState<Point>({top:80,left:10})
  const [open,setOpen]=useState(false)
  const [indexOpen,setIndexOpen]=useState(false)
  const [tip,setTip]=useState<(Point & {notes:Notes})|null>(null)
  const [draft,setDraft]=useState<(Point & {anchor:number;notes:Notes;editing?:number})|null>(null)
  const editing=draft?.editing===undefined?undefined:draft.notes[draft.editing]
  const [preview,setPreview]=useState<RangeNote|null>(null)
  const [palette,setPalette]=useState(false)
  const [copy,setCopy]=useState<"ok"|"failed"|null>(null)
  const selection=useVerseSelection(editor,originalText,pick=>{
    if(!pick){setMatch(null);return}
    setTip(null);setDraft(null)
    showWords(pick)
  })
  const heading=useHeadingStart(editor,data)
  const headingAt=(!match || match.plain) && !selection.dragging && !draft && !indexOpen ? heading?.at : undefined
  const bar=useRef<HTMLElement>(null)
  useLayoutEffect(()=>{
    const nav=bar.current
    if(!nav || headingAt===undefined || editor.isDestroyed)return
    const position=()=>{
      if(editor.isDestroyed)return
      const line=editor.view.nodeDOM(headingAt)
      if(!(line instanceof HTMLElement))return
      const rect=line.getBoundingClientRect()
      const view=viewport()
      nav.hidden=rect.bottom<view.top || rect.top>view.bottom
      if(!nav.hidden)setPoint(beside(rect,nav.offsetWidth,nav.offsetHeight))
    }
    position()
    const controller=new AbortController()
    const options={signal:controller.signal,passive:true}
    for(const target of [window,window.visualViewport]){
      target?.addEventListener("scroll",position,options)
      target?.addEventListener("resize",position,options)
    }
    return ()=>{controller.abort();nav.hidden=false}
  },[editor,headingAt,!!match])
  const box=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(!draft)return
    function dismiss(){
      setDraft(null);setTip(null);setPreview(null);setPalette(false)
    }
    function outside(e:PointerEvent){
      if(!box.current?.contains(e.target as Node))dismiss()
    }
    function close(e:KeyboardEvent){if(e.key==="Escape")dismiss()}
    document.addEventListener("pointerdown",outside,true)
    document.addEventListener("keydown",close)
    return ()=>{document.removeEventListener("pointerdown",outside,true);document.removeEventListener("keydown",close)}
  },[!!draft])
  useLayoutEffect(()=>{
    const panel=box.current
    const index=draft?.anchor
    if(!panel || index===undefined)return
    function position(){
      if(editor.isDestroyed || !panel || index===undefined)return
      const el=element(index)
      if(!el)return
      const view=viewport()
      const room=view.bottom-view.top
      panel.style.setProperty("--note-room",Math.max(78,room-14-(palette?44:0))+"px")
      panel.style.setProperty("--panel-room",Math.max(78,room)+"px")
      const word=el.querySelector(".quran-word,.ayah-marker")??el
      const pt=beside(word.getBoundingClientRect(),panel.offsetWidth,panel.offsetHeight)
      panel.style.left=pt.left+"px"
      panel.style.top=pt.top+"px"
    }
    const observer=new ResizeObserver(position)
    observer.observe(panel)
    position()
    panel.querySelector("textarea")?.scrollIntoView({block:"nearest"})
    const controller=new AbortController()
    const options={signal:controller.signal,passive:true}
    for(const target of [window,window.visualViewport]){
      target?.addEventListener("resize",position,options)
      target?.addEventListener("scroll",position,options)
    }
    return ()=>{observer.disconnect();controller.abort()}
  },[draft?.anchor,draft?.editing,editor,palette])
  useLayoutEffect(()=>{
    const nav=bar.current
    if(!nav)return
    const colors=nav.querySelector<HTMLElement>(".study-swatches")
    const rect=nav.getBoundingClientRect()
    nav.toggleAttribute("data-palette-above",!!colors && rect.bottom+colors.offsetHeight+4>viewport().bottom)
  },[palette,point])
  const drag=useRef<Point|null>(null)
  const seen=useRef(0)
  function element(i:number) {
    return editor.view.dom.querySelector<HTMLElement>('[data-index="'+i+'"]')
  }
  function originalText(first:number,last:number){
    return words.slice(first,last+1).map(w=>w.word?displayWordText(w.word):"("+studyDigits(w.ayah)+")").join(" ")
  }
  useEffect(()=>{
    const nav=bar.current
    if(!nav)return
    const resize=new ResizeObserver(()=>{
      setPoint(p=>clamp(p.left,p.top,nav.offsetWidth,nav.offsetHeight))
    })
    resize.observe(nav)
    return ()=>resize.disconnect()
  },[match,selection.dragging])
  function showWords({index:first,last,skip,trim}:WordSlice,native=false){
    const results=phrases.find(first,last,skip,trim)
    const hits:Hit[]=results?.hits??[{index:first,last,skip,trim,location:[words[first].ayah,1]}]
    const anchor=element(first)
    if(!anchor){setMatch(null);return}
    const rect=anchor.querySelector(".quran-word")?.getBoundingClientRect()??anchor.getBoundingClientRect()
    const width=hits.length>1?340:202
    const top=rect.top>125?rect.top-62:rect.bottom+28
    setOpen(false);setPalette(false);setCopy(null)
    setPoint(clamp(rect.right-width,top,width,42))
    const {from,to}=editor.state.selection
    setMatch({hits,native,current:results?.current??0,length:results?.length??0,phrase:results?.phrase,from,to})
  }
  function selectedHits(){
    if(!match || !match.hits.length)return []
    return Array.from({length:match.count??1},(_,i)=>match.hits[(match.current+i)%match.hits.length])
  }
  // Pin the add button while the surrounding selection tools change width.
  const addAnchor=useRef<DOMRect|null>(null)
  useLayoutEffect(()=>{
    const before=addAnchor.current
    addAnchor.current=null
    const nav=bar.current
    const after=nav?.querySelector(".study-add-match")?.getBoundingClientRect()
    if(!before || !nav || !after)return
    setPoint(clamp(point.left+before.right-after.right,point.top+before.top-after.top,nav.offsetWidth,nav.offsetHeight))
  },[match?.count])
  function changeMatchCount(step:1|-1){
    if(!match)return
    const count=(match.count??1)+step
    if(count<1 || count>match.hits.length)return
    addAnchor.current=bar.current?.querySelector(".study-add-match")?.getBoundingClientRect()??null
    const hit=match.hits[(match.current+count-1)%match.hits.length]
    const el=element(hit.index)
    if(el?.closest(".folded-section"))jump(hit.location[0])
    const rect=el?.getBoundingClientRect(),view=viewport()
    if(rect && (rect.top<view.top || rect.bottom>view.bottom))el?.scrollIntoView({block:"center",behavior:"instant"})
    setMatch({...match,count:count===1?undefined:count})
    setPalette(false);setOpen(false);setCopy(null)
  }
  function finishSelection(){
    selection.api.current?.clear()
    if(!editor.state.selection.empty)editor.commands.setTextSelection(editor.state.selection.to)
    setMatch(null)
  }
  useLayoutEffect(()=>{
    if(!match || draft || indexOpen || selection.dragging)return
    const {hits,current,count=1}=match
    const multiple=count>1
    selectionCommand.current=name=>{
      if(name==="bold"){mark("bold");return true}
      if(!multiple || (name!=="paragraph" && name!=="ordered" && name!=="bullet" && name!=="deeper" && name!=="shallower"))return false
      const starts=new Set(selectedHits().map(hit=>hit.index))
      const next=hits[(current+count)%hits.length]
      formatOccurrences(editor,starts,name,next.index,hits[current])
      return true
    }
    function key(e:KeyboardEvent){
      if(e.isComposing || e.altKey || e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement || (e.target as Element)?.closest?.("[role=dialog]"))return
      if(multiple && e.key==="Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey){
        e.preventDefault();e.stopPropagation()
        if(!e.repeat)selectionCommand.current?.("paragraph")
        return
      }
      if((e.metaKey || e.ctrlKey) && e.code==="KeyC" && multiple && !e.altKey && !e.shiftKey){
        e.preventDefault();e.stopPropagation();void copySelection();return
      }
      if(e.key==="Escape" && multiple){finishSelection();return}
      if((e.ctrlKey || e.metaKey) && (e.code==="KeyD" || e.code==="KeyW") && hits.length>1){
        e.preventDefault();e.stopPropagation()
        if(!e.repeat)changeMatchCount(e.shiftKey?-1:1)
      }else if(e.key==="Backspace" && !e.ctrlKey && !e.metaKey && !e.shiftKey && (multiple || (e.repeat && hits.length>1))){
        e.preventDefault();e.stopPropagation()
        if(!e.repeat)changeMatchCount(-1)
      }else if((e.ctrlKey || e.metaKey) && !e.shiftKey && e.code==="KeyB"){
        e.preventDefault();e.stopPropagation();mark("bold")
      }else if(multiple && e.key==="Tab"){
        e.preventDefault();e.stopPropagation();selectionCommand.current?.(e.shiftKey?"shallower":"deeper")
      }
    }
    function input(e:InputEvent){
      if(!multiple || e.isComposing || e.inputType!=="insertParagraph" || !editor.view.dom.contains(e.target as Node))return
      e.preventDefault();e.stopPropagation()
      selectionCommand.current?.("paragraph")
    }
    window.addEventListener("beforeinput",input,true)
    window.addEventListener("keydown",key,true)
    return ()=>{window.removeEventListener("beforeinput",input,true);window.removeEventListener("keydown",key,true);selectionCommand.current=null}
  })
  function showNotes(anchor:number,notes:Notes,editing?:number) {
    selection.api.current?.clear()
    const el=element(anchor)
    if(!el)return
    setIndexOpen(false)
    setTip(null)
    setPalette(false)
    setMatch(null)
    setPreview(null)
    setDraft({anchor,notes,editing,...beside(el.getBoundingClientRect(),240,84)})
  }
  function edit(index:number,last=index,anchor=index) {
    const note=editorNotes(editor.state.doc).find(n=>n.index===index && n.last===last)
    showNotes(anchor,[note??{index,last,text:"",track:0}],note?undefined:0)
  }
  useEffect(()=>{
    if(request===seen.current || editor.isDestroyed)return
    seen.current=request
    if(request<0){
      selection.api.current?.clear()
      setDraft(null)
      setMatch(null)
      setTip(null)
      setIndexOpen(true)
      return
    }
    const {from,to,empty}=editor.state.selection
    let index:number|undefined,last:number|undefined
    editor.state.doc.nodesBetween(from,empty?editor.state.doc.content.size:to,node=>{
      if(empty && index!==undefined)return false
      if(node.type.name==="verseWord"){
        index??=node.attrs.index
        if(!empty)last=node.attrs.index
      }
    })
    edit(index??words.length-1,last)
  },[request,editor])
  useEffect(()=>{
    const root=editor.view.dom
    let timer=0
    function annotation(event:MouseEvent){
      const token=(event.target as Element).closest<HTMLElement>("[data-annotation],[data-annotation-start]")
      if(!token || hide)return
      const anchor=Number(token.dataset.index)
      const notes=editorNotes(editor.state.doc).filter(n=>n.index<=anchor && n.last>=anchor)
      if(notes.length)return {anchor,notes,token}
    }
    function click(event:MouseEvent){
      clearTimeout(timer)
      const target=annotation(event)
      if(!target || !editor.state.selection.empty)return
      timer=window.setTimeout(()=>{
        if(editor.isDestroyed || selection.active.current || !editor.state.selection.empty)return
        const {notes,anchor,token}=target
        if(!token.isConnected)return
        showNotes(anchor,notes)
      },350)
    }
    function nativeSelection({transaction}:{transaction:Transaction}){
      if(selection.active.current || transaction.getMeta("studyMulti"))return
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
      showWords({index:selected[0],last:selected[selected.length-1],skip:0,trim:0},true)
    }
    function hover(event:MouseEvent){
      const target=annotation(event)
      if(target)
        setTip({notes:target.notes,...beside((event.target as Element).getBoundingClientRect(),280,120)})
      else setTip(null)
    }
    function clear(){setTip(null)}
    root.addEventListener("mouseover",hover)
    root.addEventListener("mouseleave",clear)
    window.addEventListener("scroll",clear)
    root.addEventListener("click",click)
    editor.on("selectionUpdate",nativeSelection)
    return ()=>{
      root.removeEventListener("mouseover",hover)
      root.removeEventListener("mouseleave",clear)
      window.removeEventListener("scroll",clear)
      root.removeEventListener("click",click)
      clearTimeout(timer)
      editor.off("selectionUpdate",nativeSelection)
    }
  },[editor,hide])
  function move(current:number) {
    if(!match || !match.hits[current])return
    const hit=match.hits[current]
    if(element(hit.index)?.closest(".folded-section"))jump(hit.location[0])
    element(hit.index)?.scrollIntoView({block:"center"})
    selection.api.current?.move(hit)
  }
  function save(text:string){
    if(!draft || !editing)return
    const tr=editor.state.tr
    tr.doc.descendants((node,pos)=>{
      if(node.type.name!=="verseWord" || node.attrs.index!==editing.index)return
      const attrs=writeRangeNote(node.attrs,editing.last,text)
      for(const [key,value] of Object.entries(attrs)){
        if(node.attrs[key]!==value)tr.setNodeAttribute(pos,key,value)
      }
    })
    if(tr.docChanged)editor.view.dispatch(tr)
    const saved=editorNotes(editor.state.doc)
    const notes=draft.notes.map(note=>{
      const current=saved.find(n=>n.index===note.index && n.last===note.last)
      return {...note,track:current?.track??note.track,text:note===editing?text:note.text}
    })
    setDraft({...draft,notes})
  }
  function mark(kind:"bold"|"studyTint",color?:Shade){
    const tr=editor.state.tr
    const type=editor.schema.marks[kind]
    const selected=new Set<number>()
    for(const hit of editing?[editing]:selectedHits())
      for(let index=hit.index;index<=hit.last;index++)selected.add(index)
    const ranges:{from:number;to:number}[]=[]
    if(selected.size){
      tr.doc.descendants((node,pos)=>{
        if(node.type.name==="verseWord" && selected.has(node.attrs.index))
        {
          const previous=ranges[ranges.length-1]
          if(previous?.to===pos)previous.to+=node.nodeSize
          else ranges.push({from:pos,to:pos+node.nodeSize})
        }
      })
    }else if(match)ranges.push(match)
    const remove=kind==="bold"?ranges.every(r=>tr.doc.rangeHasMark(r.from,r.to,type)):!color
    for(const {from,to} of ranges){
      tr.removeMark(from,to,type)
      if(!remove)tr.addMark(from,to,type.create(color?{color}:undefined))
    }
    if(match?.count)tr.setMeta("studyMulti",true)
    if(tr.docChanged)editor.view.dispatch(tr)
    setPalette(false)
    if(match && !match.count)finishSelection()
  }
  async function copySelection(){
    if(!match)return
    const start=match.hits[match.current]?.index
    const text=match.count ? selectedHits().map(hit=>originalText(hit.index,hit.last)).join("\n") : selection.active.current?.text??(match.plain?editor.state.doc.textBetween(match.from,match.to," "):
      originalText(start,match.hits[match.current].last))
    try{await navigator.clipboard.writeText(text);setCopy("ok")}catch{setCopy("failed")}
  }
  const swatches=palette && <div className="study-swatches">
    {studyColors.map(c=><button key={c} title={studyT(c)} aria-label={studyT(c)} onClick={()=>mark("studyTint",c)}><i data-tint={c}/></button>)}
    <button title={studyT("clearTint")} aria-label={studyT("clearTint")} onClick={()=>mark("studyTint")}><Eraser size={16}/></button>
  </div>
  const marker=<button aria-label={studyT("color")} title={studyT("color")} aria-expanded={palette} onClick={()=>setPalette(!palette)}><Highlighter size={16}/></button>
  function startEditing(row:number){
    setPalette(false)
    setPreview(null)
    if(!draft)return
    const target=draft.notes[row]
    const notes=draft.notes.filter(n=>n.text.trim())
    setDraft({...draft,notes,editing:notes.indexOf(target)})
  }
  const current=match?.current??0
  return <>
    {selection.layer}
    {match && !selection.dragging && (match.native || match.hits.length>1) &&
      <StudyMatchBands editor={editor} match={match}/>}
    <StudyNumbering editor={editor}/>
    {!hide && <StudyNoteLines editor={editor} active={editing??preview??(draft?.notes.length===1?draft.notes[0]:null)} onPick={edit}/>}
    {tip && !match && !selection.dragging && !draft && !indexOpen && !hide &&
      <aside role="tooltip" className="study-float study-tip" dir="rtl" style={{left:tip.left,top:tip.top}}>
        {tip.notes.map(n=><div key={n.index+"-"+n.last} data-track={n.track} className="study-note-row"><bdi>{n.text}</bdi></div>)}
      </aside>}
    {indexOpen && <StudyIndex actions={indexActions(()=>setIndexOpen(false))} editor={editor} words={words} additional={additional} name={data.fa}
      close={()=>setIndexOpen(false)} edit={edit}/>}
    {draft && <div ref={box} className="study-float study-draft" dir="rtl" role="dialog" aria-label={studyT("notes")} style={{left:draft.left,top:draft.top}}>
      {draft.notes.map((note,row)=>
        <div className="study-note-row" key={note.index+"-"+note.last} data-track={note.track}
          onMouseEnter={()=>setPreview(note)} onMouseLeave={()=>setPreview(null)}>
          {editing===note ?
            <textarea rows={2} autoFocus placeholder={studyT("noteText")} aria-label={studyT("noteText")}
              value={note.text} onChange={e=>save(e.target.value)}/> :
            <button type="button" className="study-note-read" onClick={()=>startEditing(row)}
              onFocus={()=>setPreview(note)} onBlur={()=>setPreview(null)}>
              {draft.notes.length>1 && <QuranRange tokens={words.slice(note.index,note.last+1)} />}
              <span dir="auto">{note.text}</span>
            </button>}
          <div className="draft-controls">
            {editing===note ? marker :
              <button type="button" aria-label={studyT("editNote")} title={studyT("editNote")} onClick={()=>startEditing(row)}><Pencil size={15}/></button>}
            {editing===note && note.text.trim() && <button aria-label={studyT("deleteNote")} title={studyT("deleteNote")}
              onClick={()=>{save("");setDraft(null);setPalette(false);setPreview(null)}}><Trash2 size={15}/></button>}
          </div>
          {editing===note && swatches}
        </div>)}
    </div>}
    {(match || heading) && !selection.dragging && !draft && !indexOpen && <nav ref={bar} dir="rtl" className="study-float study-repeat" data-multiple={match?.count||undefined} style={point}
      onMouseDown={e=>e.preventDefault()} aria-label={studyT("selectionTools")}>
      <button aria-label={studyT("moveTools")} style={{touchAction:"none",cursor:"grab"}}
        onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={left:e.clientX-point.left,top:e.clientY-point.top}}}
        onLostPointerCapture={()=>drag.current=null}
        onPointerMove={e=>{if(drag.current)setPoint(clamp(e.clientX-drag.current.left,e.clientY-drag.current.top,e.currentTarget.parentElement?.offsetWidth??304,42))}}><GripVertical size={14}/></button>
      {headingAt!==undefined && heading?.buttons}
      {match && <>
      {match.hits.length>1 && <button type="button" className="study-add-match" data-selected={match.count??1}
        title={studyT("selectNext")} aria-label={studyT("selectNext")} aria-keyshortcuts="Control+D Meta+D"
        disabled={match.count===match.hits.length} onClick={()=>changeMatchCount(1)}>
        <ListPlus size={16}/>{match.count && <bdi aria-live="polite">{studyDigits(match.count)}</bdi>}
      </button>}
      {match.count && <button type="button" className="study-remove-match"
        title={studyT("unselectLast")} aria-label={studyT("unselectLast")} aria-keyshortcuts="Backspace"
        onClick={()=>changeMatchCount(-1)}><ListMinus size={16}/></button>}
      {match.count && <button type="button" title={studyTitle(studyT("breakSelected"),"breakSelected")} aria-label={studyT("breakSelected")}
        aria-keyshortcuts="Enter" onClick={()=>selectionCommand.current?.("paragraph")}><CornerDownLeft size={16}/></button>}
      {!match.plain && !match.count && <button title={studyTitle(studyT("addNote"),"addNote")} aria-label={studyT("addNote")} onClick={()=>edit(match.hits[current].index,match.hits[current].last)}><StickyNote size={16}/></button>}
      <button title={studyTitle(studyT("bold"),"bold")} aria-label={studyT("bold")} onClick={()=>mark("bold")}><Bold size={16}/></button>
      {marker}
      <button title={studyTitle(studyT("copySelection"),"copySelection")} aria-label={studyT("copySelection")} onClick={copySelection}>{copy==="ok"?<Check size={16}/>:<Copy size={16}/>}</button>
      {copy==="failed" && <span role="alert">{studyT("copyFailed")}</span>}
      {swatches}
      {match.hits.length>1 && !match.count && <OccurrenceStepper previous={{label:"قبلی",disabled:!current,onClick:()=>move(current-1)}}
        next={{label:"بعدی",disabled:current===match.hits.length-1,onClick:()=>move(current+1)}}
        center={<span className="analysis-navigation study-position"><OccurrencePicker open={open} onOpenChange={setOpen} items={match.hits.map(h=>h.location)} index={current}
          surah={data} tokens={phrases.context} groupKey={match.hits[0].index+"-"+match.hits[0].skip+"-"+match.length} title={<span className="analysis-position-title font-quran"><QuranText text={match.phrase??""}/></span>} phraseLength={match.length}
          count={studyDigits(current+1)+" از "+studyDigits(match.hits.length)} label="همهٔ تکرارها"
          onSelect={loc=>move(match.hits.findIndex(h=>h.location[0]===loc[0] && h.location[1]===loc[1]))}/></span>}
      />}
      </>}
      <button aria-label={studyT("close")} onClick={()=>{finishSelection();heading?.dismiss()}}><X size={14}/></button>
    </nav>}
  </>
}
