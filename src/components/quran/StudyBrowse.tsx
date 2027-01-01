"use client";
import {openProblemReport} from "./ProblemReport"
import {t} from "@/lib/i18n"
import QuranText from './QuranText'
import {useRef, useState} from "react";
import type {Editor} from "@tiptap/core";
import {Library, ChevronDown, ChevronLeft, ChevronsDownUp, ChevronsUpDown,
  X, Info, StickyNote, TextSelect, Maximize, Heading1, ListPlus} from "lucide-react";
import {Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription, DialogClose} from "@/components/ui/dialog";
import {studyDirection,studyDigits,studyT as st} from "@/lib/study-messages";
import {studySummary,studyKey,modifiedKey} from "@/lib/study-transfer";
import {studyHeadings, type StudyHeading} from "@/lib/study-index";
import type {Meta} from "@/lib/quran";
import StudyFileIcon from "./StudyFileIcon";

type Study = {
  n:number; name:string; when:number; headings:number; notes:number; rows:StudyHeading[];
};

function studies(meta:Meta, editor:Editor, current:number) {
  const result:Study[]=[];
  for(const s of meta.surahs){
    try {
      const raw=localStorage.getItem(studyKey(s.n));
      if(!raw && s.n!==current)continue;
      const doc=s.n===current ? editor.getJSON() : JSON.parse(raw!);
      const summary=studySummary(doc);
      if(!raw && !summary.headings && !summary.notes)continue;
      result.push({n:s.n,name:s.fa,when:Number(localStorage.getItem(modifiedKey(s.n)))||0,
        ...summary, rows:studyHeadings(doc)});
    } catch { /* An unreadable entry must not hide the rest of the library. */ }
  }
  return result.sort((a,b)=>Number(b.n===current)-Number(a.n===current)||b.when-a.when||a.n-b.n);
}

export function jumpToHeading(editor:Editor, block:number) {
  if(editor.isDestroyed)return;
  const row=studyHeadings(editor.getJSON()).find(h=>h.block===block);
  if(!row)return;
  const tr=editor.state.tr;
  let target=0;
  editor.state.doc.forEach((node,pos,i)=>{
    if(i===block)target=pos;
    if((i===block || row.parents.includes(i)) && node.attrs.folded)
      tr.setNodeAttribute(pos,"folded",false);
  });
  if(tr.docChanged)editor.view.dispatch(tr);
  const el=editor.view.nodeDOM(target);
  if(el instanceof HTMLElement)el.scrollIntoView({block:"center"});
}

type BrowseProps = {
  onPick:()=>void;
  editor:Editor; meta:Meta; n:number;
  go:(n:number,ayah?:number,heading?:number)=>void;
};

function NotebookRow({study, current, onPick, foldAll}: {
  study:Study; current:boolean; onPick:(block?:number)=>void; foldAll:(folded:boolean)=>void;
}) {
  const [expanded,setExpanded]=useState(current);
  const [collapsed,setCollapsed]=useState(new Set<number>());
  const {name, rows}=study;
  const toggleLabel=st(expanded?"fold":"unfold")+" "+st("outline")+" "+name;
  function fold(folded:boolean) {
    foldAll(folded);
    setCollapsed(new Set(folded?rows.map(r=>r.block):[]));
  }
  return <section className="study-book" data-current={current}>
    <div className="study-book-header">
      {rows.length>0 && <button className="study-disclosure" aria-expanded={expanded}
        aria-label={toggleLabel} title={toggleLabel} onClick={()=>setExpanded(!expanded)}>
        {expanded?<ChevronDown size={17}/>:<ChevronLeft size={17}/>}
      </button>}
      <button className="study-book-name" aria-current={current} onClick={()=>{
        if(current && rows.length)setExpanded(!expanded);
        else onPick();
      }}>
        <strong>{name}</strong>
        <span>{st("studyCounts",{headings:study.headings,notes:study.notes})}</span>
        {!current && study.when>0 && <time>{new Date(study.when).toLocaleDateString(studyDirection()==="rtl"?"fa-IR":"en")}</time>}
      </button>
      {current && expanded && rows.length>0 && <>
        <button title={st("foldAll")} aria-label={st("foldAll")} onClick={()=>fold(true)}><ChevronsDownUp size={17}/></button>
        <button title={st("unfoldAll")} aria-label={st("unfoldAll")} onClick={()=>fold(false)}><ChevronsUpDown size={17}/></button>
      </>}
    </div>
    {expanded && rows.length>0 && <div className="study-outline">
      {rows.map((row,i)=>{
        if(row.parents.some(p=>collapsed.has(p)))return null;
        const title=row.title || st("untitled");
        const closed=collapsed.has(row.block);
        return <div className="study-tree-row" key={row.block} style={{paddingInlineStart:row.parents.length*16}}>
          {rows[i+1]?.level>row.level ? <button aria-expanded={!closed}
            aria-label={st(closed?"unfold":"fold")+" "+title}
            onClick={()=>setCollapsed(old=>{
              const next=new Set(old);
              if(!next.delete(row.block))next.add(row.block);
              return next;
            })}>
            {closed?<ChevronLeft size={16}/>:<ChevronDown size={16}/>}
          </button>:<span aria-hidden="true">·</span>}
          <button onClick={()=>onPick(row.block)}>{title}</button>
        </div>;
      })}
    </div>}
  </section>;
}

export function StudyGrip({onDismiss}:{onDismiss:()=>void}) {
  const start=useRef<number|null>(null);
  return <div className="study-grip" aria-hidden="true"
        onPointerDown={e=>{
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current=e.clientY;
        }}
        onPointerMove={e=>{
          if(start.current===null)return;
          const dy=Math.max(0,e.clientY-start.current);
          e.currentTarget.parentElement?.style.setProperty("--pull",dy+"px");
        }}
        onLostPointerCapture={e=>{
          start.current=null;
          e.currentTarget.parentElement?.style.removeProperty("--pull");
        }}
        onPointerUp={e=>{
          if(start.current!==null && e.clientY-start.current>65)onDismiss();
        }}/>;
}

export function StudyBrowse({editor,meta,n,go,onPick}:BrowseProps) {
  const [open,setOpen]=useState(false);
  const [list,setList]=useState<Study[]>([]);

  function foldAll(folded:boolean){
    const tr=editor.state.tr;
    editor.state.doc.forEach((node,pos)=>{
      if(node.type.name==="heading" && node.attrs.folded!==folded)
        tr.setNodeAttribute(pos,"folded",folded);
    });
    if(tr.docChanged)editor.view.dispatch(tr);
  }
  function pick(book:number, block?:number) {
    setOpen(false);
    onPick();
    if(book!==n)go(book,undefined,block);
    else if(block!==undefined)requestAnimationFrame(()=>jumpToHeading(editor,block));
  }
  return <Dialog open={open} onOpenChange={next=>{
    if(next)setList(studies(meta,editor,n));
    setOpen(next);
  }}>
    <DialogTrigger asChild>
      <button className="icon-btn" title={st("myStudies")} aria-label={st("myStudies")}><Library size={19}/></button>
    </DialogTrigger>
    <DialogContent dir={studyDirection()} className="study-transfer study-browse" showCloseButton={false}>
      <StudyGrip onDismiss={()=>setOpen(false)}/>
      <div className="transfer-title">
        <DialogTitle>{st("myStudies")}</DialogTitle>
        <DialogClose aria-label={st("close")} className="icon-btn"><X size={18}/></DialogClose>
      </div>
      <DialogDescription className="sr-only">{st("outline")}</DialogDescription>
      <div className="study-browse-list">
        {!list.length && <p>{st("emptyLibrary")}</p>}
        {list.map(s=><NotebookRow key={s.n} study={s} current={s.n===n}
          onPick={block=>pick(s.n,block)} foldAll={foldAll}/>)}
      </div>
    </DialogContent>
  </Dialog>;
}

export function StudyGuide() {
  const steps=[
    [Heading1,"helpHeading"],[TextSelect,"helpSelect"],[ListPlus,"helpMulti"],[StickyNote,"helpNote"],
    [Library,"helpLibrary"],[Maximize,"helpFocus"],[StudyFileIcon,"helpTransfer"]
  ] as const;
  return <Dialog>
    <DialogTrigger asChild><button className="icon-btn" title={st("help")} aria-label={st("help")}><Info size={18}/></button></DialogTrigger>
    <DialogContent dir={studyDirection()} className="study-transfer study-guide" showCloseButton={false}>
      <div className="transfer-title"><DialogTitle>{st("help")}</DialogTitle>
        <DialogClose className="icon-btn" aria-label={st("close")}><X size={18}/></DialogClose></div>
      <DialogDescription className="transfer-help">{st("hint")}</DialogDescription>
      <div className="study-example" dir="rtl">
        <b>{st("exampleTitle")}</b>
        <div className="font-quran"><span data-tint="gold"><QuranText text={"وَمِنَ النَّاسِ"} /></span>{" "}<QuranText text={"مَنْ يُجَادِلُ فِي اللَّهِ"} /></div>
        <span>‹　{studyDigits(1)} {st("of")} {studyDigits(4)}　›</span>
      </div>
      <DialogClose asChild><button type="button" className="chip min-h-11" onClick={openProblemReport}>{t("report.title")}</button></DialogClose>
      {steps.map(([Icon,label])=><div key={label} className="study-guide-step"><Icon size={18}/><span>{st(label)}</span></div>)}
    </DialogContent>
  </Dialog>
}
