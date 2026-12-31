"use client"
import {backspaceStudy,typeAboveVerse} from "./study-structure"
import {useEffect,useLayoutEffect,useEffectEvent,useRef,useState} from "react"
import {createPortal} from "react-dom"
import type {WordSlice} from "./study-phrases"
import {notesOn,noteTracks,type RangeNote} from "@/lib/study-notes"
import type {Node as DocNode} from "@tiptap/pm/model"
import type {Editor} from "@tiptap/core"
import {Selection, type Transaction} from "@tiptap/pm/state"
import {bounds,lineBands,matchBands,passage,type Edge,type Span,type Line} from "./study-selection"

type Pick=WordSlice & {text:string}
type API={clear:()=>void;move:(hit:WordSlice)=>void}
type Gesture={
  id:number;x:number;y:number;touch:boolean;index:number;word:Span
  mode:"pending"|"word"|"handle";fixed?:number
}

function wordRects(el:Element,skip:number,trim:number){
  const node=el.firstChild
  if(!node || node.nodeType!==Node.TEXT_NODE || (!skip && !trim))return Array.from(el.getClientRects())
  const range=document.createRange()
  const size=node.textContent?.length??0
  range.setStart(node,Math.min(size,skip))
  range.setEnd(node,Math.max(0,size-trim))
  return Array.from(range.getClientRects())
}

export function useVerseSelection(editor:Editor,original:(first:number,last:number)=>string,changed:(pick:Pick|null)=>void){
  const [lines,setLines]=useState<Line[]>([])
  const [dragging,setDragging]=useState(false)
  const [handles,setHandles]=useState(false)
  const active=useRef<Pick|null>(null)
  const api=useRef<API|null>(null)
  const notify=useEffectEvent(changed)
  const source=useEffectEvent(original)
  useEffect(()=>{
    const {view}=editor,root=view.dom
    const controller=new AbortController()
    const capture={capture:true,signal:controller.signal}
    let nodes:HTMLElement[]=[],positions:number[]=[],dirty=false
    function refresh(){
      dirty=false
      nodes=Array.from(root.querySelectorAll<HTMLElement>(".verse-word"))
      positions=[]
      editor.state.doc.descendants((node,pos)=>{
        if(node.type.name==="verseWord")positions[node.attrs.index]=pos
      })
    }
    refresh()
    const model=passage(nodes.map(el=>({
      text:el.querySelector(".quran-word")?.textContent??"("+el.textContent!.trim()+")",
      marker:!!el.querySelector(".ayah-marker"),ayah:Number(el.dataset.ayah)
    })))
    let edge:Edge|null=null,gesture:Gesture|null=null
    let outsideTap:{id:number;x:number;y:number}|null=null
    let hold=0,frame=0,skipClick=false,lastTap=-1,tapTime=0
    let syncing=false,touchMode=false
    const token=(i:number)=>nodes[i]?.querySelector<HTMLElement>(".quran-word,.ayah-marker")
    function paint(){
      if(!edge)return
      const span=bounds(edge)
      const {first,last}=model.covered(span)
      const rects:DOMRect[]=[]
      for(let i=first;i<=last;i++){
        const el=token(i)
        if(!el)continue
        const part=model.spans[i]
        rects.push(...wordRects(el,Math.max(0,span.start-part.start),Math.max(0,part.end-span.end)))
      }
      setLines(lineBands(rects))
    }
    function clear(){
      edge=null
      active.current=null
      root.classList.remove("study-selecting")
      setLines([])
      setHandles(false)
      setDragging(false)
    }
    function sync(from:number,to:number){
      syncing=true
      try{editor.commands.setTextSelection({from,to})}finally{syncing=false}
    }
    function dismiss(){
      if(!edge)return
      const pos=editor.state.selection.to
      clear()
      sync(pos,pos)
      notify(null)
    }
    function select(next:Edge,touch:boolean,finish=true){
      const {start,end}=bounds(next)
      if(start===end){
        if(finish)dismiss()
        return
      }
      if(dirty)refresh()
      if(!edge)window.getSelection()?.removeAllRanges()
      edge=next
      root.classList.add("study-selecting")
      touchMode=touch
      setHandles(touch)
      const {first,last}=model.covered({start,end})
      const whole=start===model.spans[first].start && end===model.spans[last].end
      active.current={index:first,last,skip:start-model.spans[first].start,trim:model.spans[last].end-end,
        text:whole?source(first,last):model.text.slice(start,end)}
      paint()
      if(!finish){setDragging(true);return}
      setDragging(false)
      sync(positions[first],positions[last]+1)
      if(!touch)view.focus()
      notify(active.current)
    }
    function pick(span:Span,touch:boolean,finish=true){
      select({anchor:span.start,head:span.end,initial:true},touch,finish)
    }
    api.current={clear:dismiss,move({index,last,skip,trim}){
      pick({start:model.spans[index].start+skip,end:model.spans[last].end-trim},touchMode)
    }}
    // A protected node can display two words ("وَ ٱلَّذِينَ"). Only the
    // whitespace boundary is selectable, never individual glyphs or marks.
    function wordAt(i:number,x:number){
      const part=model.spans[i]
      const el=token(i)
      if(!el || !/\s/u.test(model.text.slice(part.start,part.end)))return part
      let nearest=part,distance=Infinity
      for(const m of model.text.slice(part.start,part.end).matchAll(/\S+/gu)){
        const skip=m.index!,trim=part.end-part.start-skip-m[0].length
        for(const box of wordRects(el,skip,trim)){
          const d=Math.max(0,box.left-x,x-box.right)
          if(d<distance){nearest={start:part.start+skip,end:part.end-trim};distance=d}
        }
      }
      return nearest
    }
    function verse(i:number){
      return model.verses.get(Number(nodes[i].dataset.ayah))
    }
    function at(x:number,y:number){
      const el=document.elementFromPoint(x,y)?.closest<HTMLElement>(".verse-word")
      if(el && root.contains(el))return Number(el.dataset.index)
      const pos=view.posAtCoords({left:x,top:y})?.pos
      if(pos==null)return -1
      const n=editor.state.doc.resolve(pos)
      return n.nodeAfter?.attrs.index??n.nodeBefore?.attrs.index??-1
    }
    function moveTo(g:Gesture,x:number,y:number){
      const index=at(x,y)
      if(index<0)return
      const word=wordAt(index,x)
      const anchor=g.fixed??(word.start<g.word.start?g.word.end:g.word.start)
      select({anchor,head:word.start<anchor?word.start:word.end},g.touch,false)
    }
    function startWord(g:Gesture){
      g.mode="word"
      if(nodes[g.index].querySelector(".ayah-marker"))g.word=verse(g.index)??g.word
      skipClick=true
      if(g.touch)root.blur()
      pick(g.word,g.touch,false)
    }
    function down(e:PointerEvent){
      if(dirty)refresh()
      outsideTap=null
      if(!e.isPrimary){stop();return}
      if(e.button!==0)return
      const target=e.target as Element
      const grip=target.closest<HTMLElement>("[data-study-edge]")
      if(!grip && target.closest(".study-float,.study-note-lines,.paper-tools,.study-menu,[data-radix-popper-content-wrapper],[role=dialog]"))return
      skipClick=false
      const el=target.closest<HTMLElement>(".verse-word")
      if(grip && edge){
        e.preventDefault()
        const {start,end}=bounds(edge)
        const first=grip.dataset.studyEdge==="start"
        grip.setPointerCapture(e.pointerId)
        const line=grip.getBoundingClientRect()
        gesture={id:e.pointerId,x:e.clientX-line.left-line.width/2,y:e.clientY-line.top-line.height/2+(first?-21:21),
          touch:true,mode:"handle",fixed:first?end:start,index:-1,word:{start,end}}
        setDragging(true)
        return
      }
      const touch=e.pointerType!=="mouse"
      // Touch starts both taps and native scrolling. Only a completed tap
      // should dismiss the selection, including in gaps around the text.
      if(!el || !root.contains(el)){
        if(touch && edge)outsideTap={id:e.pointerId,x:e.clientX,y:e.clientY}
        else dismiss()
        return
      }
      const index=Number(el.dataset.index)
      const word=wordAt(index,e.clientX)
      // We set the caret on pointerup. Suppress the compatibility mouse
      // focus on the adjacent marker without cancelling native pan gestures.
      e.preventDefault()
      if(e.shiftKey && edge){
        const {start,end}=bounds(edge)
        const anchor=word.end<=start?end:word.start>=end?start:edge.anchor
        select({anchor,head:word.start<anchor?word.start:word.end},touch)
        skipClick=true
        return
      }
      if(!touch)dismiss()
      const g:Gesture={id:e.pointerId,x:e.clientX,y:e.clientY,touch,index,word,mode:"pending"}
      gesture=g
      const now=performance.now()
      if(lastTap===index && now-tapTime<(touch?340:500) && Math.hypot(g.x-lastX,g.y-lastY)<(touch?22:6)){
        startWord(g)
        lastTap=-1
      }else if(touch) hold=window.setTimeout(()=>startWord(g),420)
    }
    let lastX=0,lastY=0
    function move(e:PointerEvent){
      if(outsideTap && Math.hypot(e.clientX-outsideTap.x,e.clientY-outsideTap.y)>=9)outsideTap=null
      const g=gesture
      if(!g || g.id!==e.pointerId)return
      if(g.mode==="pending"){
        if(Math.hypot(e.clientX-g.x,e.clientY-g.y)<(g.touch?9:3))return
        clearTimeout(hold)
        if(g.touch){gesture=null;lastTap=-1;return}
        g.mode="word"
        skipClick=true
      }
      if(e.cancelable)e.preventDefault()
      const x=e.clientX-(g.mode==="handle"?g.x:0)
      const y=e.clientY-(g.mode==="handle"?g.y:0)
      cancelAnimationFrame(frame)
      function track(){
        const dy=y<80?-Math.min(16,(80-y)/3):y>innerHeight-90?Math.min(16,(y-innerHeight+90)/3):0
        if(dy)window.scrollBy(0,dy)
        moveTo(g!,Math.max(4,Math.min(innerWidth-4,x)),Math.max(60,Math.min(innerHeight-70,y)))
        if(dy)frame=requestAnimationFrame(track)
      }
      track()
    }
    function stop(e?:PointerEvent){
      if(outsideTap && outsideTap.id===e?.pointerId){
        outsideTap=null
        if(e.type==="pointerup")dismiss()
        return
      }
      const g=gesture
      if(!g || (e && g.id!==e.pointerId))return
      gesture=null
      cancelAnimationFrame(frame)
      clearTimeout(hold)
      setDragging(false)
      if(g.mode==="pending"){
        if(e?.type!=="pointerup")return
        if(g.touch)dismiss()
        lastTap=g.index;tapTime=performance.now();lastX=g.x;lastY=g.y
        const box=token(g.index)?.getBoundingClientRect()
        // Focus synchronously on tap so the mobile keyboard opens for Enter.
        const node=nodes[g.index]
        const firstInVerse=!!node.closest("li") && node.parentElement?.closest("p")?.querySelector(".verse-word")===node || g.index===0 || nodes[g.index-1].dataset.ayah!==node.dataset.ayah
        // Tapping anywhere on the opening word targets the verse boundary.
        // The justified gap after it still targets the next word.
        const after=node.querySelector(".ayah-marker") ||
          (box && g.x<(firstInVerse?box.left:(box.left+box.right)/2))
        const pos=positions[g.index]+(after?1:0)
        sync(pos,pos)
        // A tap on a visible note opens its reader. Focusing ProseMirror
        // here would bring up the phone keyboard before the preview appears.
        if(g.touch && node.matches("[data-annotation],[data-annotation-start]") &&
          !root.closest(".hide-notes")) {
          root.blur()
          return
        }
        if(document.activeElement!==root)root.focus({preventScroll:true})
        view.focus()
      }else if(edge)select(edge,g.touch)
    }
    function key(e:KeyboardEvent){
      if(e.isComposing || (e.target!==document.body && !root.contains(e.target as Node)))return
      const marker=(e.target as Element).closest<HTMLElement>(".ayah-marker")
      if(marker && (e.key==="Enter" || e.key===" ")){
        const verse=model.verses.get(Number(marker.parentElement?.dataset.ayah))
        if(verse){e.preventDefault();e.stopPropagation();pick(verse,false)}
        return
      }
      if(edge && e.key==="Escape"){e.preventDefault();dismiss();return}
      // Keep the editor position synchronous with document navigation.
      // Enter can arrive before the browser's selectionchange reaches ProseMirror.
      if(e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && e.target===root &&
        (e.key==="Home" || e.key==="End")){
        e.preventDefault()
        e.stopPropagation()
        if(edge){clear();notify(null)}
        const {doc,tr}=editor.state
        const destination=e.key==="Home"?Selection.atStart(doc):Selection.atEnd(doc)
        view.dispatch(tr.setSelection(destination).scrollIntoView())
        return
      }
      if(e.key!=="ArrowLeft" && e.key!=="ArrowRight")return
      const forward=e.key==="ArrowLeft"
      if(!e.shiftKey){
        if(edge){clear();notify(null)}
        return
      }
      if(dirty)refresh()
      let origin=edge
      if(!origin){
        const {empty,$from}=editor.state.selection
        if(!empty || !root.contains(e.target as Node))return
        const node=forward?$from.nodeAfter:$from.nodeBefore
        if(node?.type.name!=="verseWord")return
        const part=model.spans[node.attrs.index]
        const pos=forward?part.start:part.end
        origin={anchor:pos,head:pos}
      }
      e.preventDefault()
      e.stopPropagation()
      const next=model.extend(origin,forward)
      select(next,false)
      const i=model.covered(bounds(next))
      const el=token(next.head<next.anchor?i.first:i.last)
      const rect=el?.getBoundingClientRect()
      if(rect && (rect.top<60 || rect.bottom>innerHeight-70))el?.scrollIntoView({block:"center"})
    }
    // Some mobile keyboards send only beforeinput. Split the protected
    // paragraph in the model before the browser moves locked DOM nodes.
    function splitVerse(event:Event){
      if(edge || !event.cancelable || event.target!==root)return
      const {empty,$from}=editor.state.selection
      if(!empty || $from.depth!==1 || $from.parent.type.name!=="paragraph" ||
        $from.parent.firstChild?.type.name!=="verseWord")return
      if(editor.commands.splitBlock()){
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    }
    // Give composing keyboards an editable paragraph before the IME writes.
    root.addEventListener("compositionstart",e=>{
      if(!edge && e.target===root)typeAboveVerse(editor,"")
    },capture)
    root.addEventListener("beforeinput",e=>{
      if(!edge && !e.isComposing && e.cancelable && e.target===root &&
        ((e.inputType==="insertText" && e.data && typeAboveVerse(editor,e.data)) ||
         (e.inputType==="deleteContentBackward" && backspaceStudy(editor)))){
        e.preventDefault()
        e.stopImmediatePropagation()
        return
      }
      if(!e.isComposing && e.inputType==="insertParagraph")splitVerse(e)
    },capture)
    root.addEventListener("keydown",e=>{
      if(!edge && e.key==="Backspace" && !e.isComposing && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && backspaceStudy(editor)){
        e.preventDefault()
        e.stopImmediatePropagation()
        return
      }
      if(e.key==="Enter" && !e.isComposing && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey)splitVerse(e)
    },capture)
    document.addEventListener("pointerdown",down,capture)
    document.addEventListener("pointermove",move,capture)
    document.addEventListener("pointerup",stop,capture)
    document.addEventListener("pointercancel",stop,capture)
    document.addEventListener("keydown",key,capture)
    document.addEventListener("copy",e=>{
      if(!active.current || !e.clipboardData || (e.target!==document.body && !root.contains(e.target as Node)))return
      e.preventDefault()
      e.stopPropagation()
      e.clipboardData.setData("text/plain",active.current.text)
    },capture)
    root.addEventListener("touchmove",e=>{
      if(gesture?.mode==="word" && e.cancelable)e.preventDefault()
    },{...capture,passive:false})
    root.addEventListener("click",e=>{
      if(skipClick && (e.target as Element).closest(".verse-word")){
        e.preventDefault();e.stopImmediatePropagation()
      }
    },capture)
    root.addEventListener("dblclick",e=>{
      const el=(e.target as Element).closest<HTMLElement>(".verse-word")
      if(!el)return
      e.preventDefault()
      if(skipClick)return
      const index=Number(el.dataset.index)
      const span=el.querySelector(".ayah-marker")?verse(index):wordAt(index,e.clientX)
      if(span)pick(span,false)
    },capture)
    for(const name of ["contextmenu","mousedown","selectstart"]){
      root.addEventListener(name,e=>{
        if((e.target as Element).closest?.(".verse-word")){e.preventDefault();e.stopPropagation()}
      },capture)
    }
    const selection=({transaction}:{transaction:Transaction})=>{
      if(!syncing && edge && !transaction.getMeta("studyMulti"))clear()
    }
    const update=()=>{if(edge){refresh();paint()}else dirty=true}
    editor.on("selectionUpdate",selection)
    editor.on("update",update)
    const resize=new ResizeObserver(paint)
    resize.observe(root)
    window.addEventListener("scroll",paint,{signal:controller.signal,passive:true})
    return ()=>{
      controller.abort()
      resize.disconnect()
      clearTimeout(hold)
      cancelAnimationFrame(frame)
      root.classList.remove("study-selecting")
      editor.off("selectionUpdate",selection)
      editor.off("update",update)
      api.current=null
    }
  },[editor])
  const first=lines[0],last=lines[lines.length-1]
  const layer=<div className="study-bands" aria-hidden="true">
    {lines.map(({left,right,top,bottom},i)=><i key={i} style={{left,top,width:right-left,height:bottom-top}}/>)}
    {handles && first && <>
      <span data-study-edge="start" style={{left:first.right,top:first.top}}/>
      <span data-study-edge="end" style={{left:last.left,top:last.bottom}}/>
    </>}
  </div>
  return {active,api,layer,dragging}
}

const noteCache=new WeakMap<DocNode,ReturnType<typeof noteTracks>>()
export function editorNotes(doc:DocNode){
  const cached=noteCache.get(doc)
  if(cached)return cached
  const notes:RangeNote[]=[]
  doc.descendants(node=>{
    if(node.type.name==="verseWord" && node.attrs.note)notes.push(...notesOn(node.attrs))
  })
  const result=noteTracks(notes)
  noteCache.set(doc,result)
  return result
}

type NoteLine=Line & {note:ReturnType<typeof noteTracks>[number]; anchor:number}
// Notes belong to a range, not to each atom. Measure the visible tokens
// and paint once per line, outside ProseMirror so marks and text stay intact.
export function StudyNoteLines({editor,active,onPick}:{
  editor:Editor; active?:RangeNote|null; onPick?:(index:number,last:number,anchor:number)=>void
}){
  const [lines,setLines]=useState<NoteLine[]>([])
  const layer=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const root=editor.view.dom
    let frame=0
    function measure(){
      if(!layer.current || editor.isDestroyed)return
      const notes=editorNotes(editor.state.doc)
      if(!notes.length){
        setLines(old=>old.length?[]:old)
        return
      }
      const origin=layer.current.getBoundingClientRect()
      const parts=root.querySelectorAll<HTMLElement>(".verse-word")
      const boxes=new Map<number,Line[]>()
      function wordBoxes(index:number){
        const saved=boxes.get(index)
        if(saved)return saved
        const token=parts[index]?.querySelector(".quran-word,.ayah-marker")
        const rects=Array.from(token?.getClientRects()??[]).map(box=>({
          left:box.left-origin.left,right:box.right-origin.left,
          top:box.top-origin.top,bottom:box.bottom-origin.top,
        }))
        boxes.set(index,rects)
        return rects
      }
      const rows:NoteLine[]=[]
      for(const note of notes){
        const rects:Line[]=[]
        for(let i=note.index;i<=Math.min(parts.length-1,note.last);i++)rects.push(...wordBoxes(i))
        let anchor=note.index
        for(const band of lineBands(rects)){
          while(anchor<note.last && !wordBoxes(anchor).some(r=>r.bottom>band.top && r.top<band.bottom))anchor++
          rows.push({...band,note,anchor})
        }
      }
      setLines(rows)
    }
    function schedule(){
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(measure)
    }
    const observer=new ResizeObserver(schedule)
    observer.observe(root)
    editor.on("update",schedule)
    document.fonts.addEventListener("loadingdone",schedule)
    measure()
    return ()=>{
      observer.disconnect()
      editor.off("update",schedule)
      document.fonts.removeEventListener("loadingdone",schedule)
      cancelAnimationFrame(frame)
    }
  },[editor])
  return createPortal(<div className="study-note-lines" ref={layer}>
    {lines.map(({left,right,top,bottom,note,anchor},i)=>{
      const selected=active?.index===note.index && active.last===note.last
      return <button key={i} type="button" tabIndex={-1} disabled={!onPick}
        aria-label={note.text} data-track={note.track} data-current={selected||undefined}
        style={{left,top:bottom-3+note.track*5,width:right-left}}
        onPointerDown={e=>e.preventDefault()} onClick={()=>onPick?.(note.index,note.last,anchor)}>
        <i/>{selected && <span style={{height:bottom-top,bottom:2+note.track*5}}/>}
      </button>
    })}
  </div>,editor.view.dom.parentElement!)
}

// The editor can take over a selection (e.g. Shift+Up). Use the same
// line geometry as the pointer layer, without replacing native editing.
export function StudyMatchBands({editor,match}:{
  editor:Editor
  match:{hits:WordSlice[];current:number;native?:boolean;count?:number}
}){
  const [lines,setLines]=useState<{active:Line[];other:Line[]}>({active:[],other:[]})
  const layer=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const root=editor.view.dom
    const host=layer.current!
    let left=0,top=0
    function scroll(){
      host.style.transform="translate("+(left-window.scrollX)+"px,"+(top-window.scrollY)+"px)"
    }
    function measure(){
      const nodes=root.querySelectorAll<HTMLElement>(".verse-word")
      left=window.scrollX
      top=window.scrollY
      scroll()
      setLines(matchBands(match.hits,match.current,!!match.native,(i,skip,trim)=>{
        const el=nodes[i]?.querySelector(".quran-word,.ayah-marker")
        return el?wordRects(el,skip,trim):[]
      },match.count))
    }
    measure()
    const observer=new ResizeObserver(measure)
    observer.observe(root)
    window.addEventListener("scroll",scroll,{passive:true})
    editor.on("update",measure)
    return ()=>{
      observer.disconnect()
      window.removeEventListener("scroll",scroll)
      editor.off("update",measure)
    }
  },[editor,match])
  return <div className="study-bands" aria-hidden="true">
    <div ref={layer}>
      {(["active","other"] as const).map(kind=>lines[kind].map(({left,right,top,bottom},i)=>
        <i key={kind+i} data-band={kind} style={{left,top,width:right-left,height:bottom-top}}/>))}
    </div>
  </div>
}
