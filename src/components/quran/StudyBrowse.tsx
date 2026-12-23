"use client";
import {useState} from "react";
import type {Editor} from "@tiptap/core";
import {Library, ListTree, ChevronDown, ChevronLeft, BookOpen, X, Info, StickyNote, TextSelect, ArrowLeftRight, Maximize, Heading1} from "lucide-react";
import {Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription, DialogClose} from "@/components/ui/dialog";
import {studyDirection,studyDigits,studyT as st} from "@/lib/study-messages";
import {studySummary,studyKey,modifiedKey} from "@/lib/study-transfer";
import type {Meta} from "@/lib/quran";

type Study = {n:number; name:string; when:number; headings:number; notes:number; first:string};
function studies(meta:Meta) {
  const result:Study[]=[];
  for(const s of meta.surahs){
    try {
      const raw=localStorage.getItem(studyKey(s.n));
      if(!raw)continue;
      result.push({n:s.n,name:s.fa,when:Number(localStorage.getItem(modifiedKey(s.n)))||0,...studySummary(JSON.parse(raw))});
    } catch { /* An unreadable entry must not hide the rest of the library. */ }
  }
  return result.sort((a,b)=>b.when-a.when || a.n-b.n);
}

function outline(editor:Editor){
  const rows:{pos:number; title:string; level:number; folded:boolean; parents:number[]}[]=[];
  const path:{pos:number;level:number}[]=[];
  editor.state.doc.forEach((node,pos)=>{
    if(node.type.name!=="heading")return;
    const level=node.attrs.level;
    while(path.length && path[path.length-1].level>=level)path.pop();
    rows.push({pos,title:node.textContent.trim() || st("untitled"),level,folded:node.attrs.folded,parents:path.map(p=>p.pos)});
    path.push({pos,level});
  });
  return rows;
}

export function StudyBrowse({editor,meta,n,go}:{editor:Editor;meta:Meta;n:number;go:(n:number)=>void}) {
  const [open,setOpen]=useState(false);
  const [tree,setTree]=useState(false);
  const [list,setList]=useState<Study[]>([]);
  const [rows,setRows]=useState<ReturnType<typeof outline>>([]);
  const [collapsed,setCollapsed]=useState<Set<number>>(new Set());
  function jump(row:typeof rows[number]){
    const tr=editor.state.tr;
    for(const pos of [...row.parents,row.pos])
      if(tr.doc.nodeAt(pos)?.attrs.folded)tr.setNodeAttribute(pos,"folded",false);
    if(tr.docChanged)editor.view.dispatch(tr);
    setOpen(false);
    requestAnimationFrame(()=>{
      if(editor.isDestroyed)return;
      const el=editor.view.nodeDOM(row.pos);
      if(el instanceof HTMLElement)el.scrollIntoView({block:"center"});
    });
  }
  function foldAll(folded:boolean){
    const tr=editor.state.tr;
    for(const row of rows)if(row.folded!==folded)tr.setNodeAttribute(row.pos,"folded",folded);
    if(tr.docChanged)editor.view.dispatch(tr);
    setRows(outline(editor));
    setCollapsed(folded?new Set(rows.map(r=>r.pos)):new Set());
  }
  return <Dialog open={open} onOpenChange={next=>{
    if(next){
      setList(studies(meta));setRows(outline(editor));setCollapsed(new Set());
    }
    setOpen(next);
  }}>
    <DialogTrigger asChild>
      <button className="icon-btn" title={st("myStudies")} aria-label={st("myStudies")}><Library size={19}/></button>
    </DialogTrigger>
    <DialogContent dir={studyDirection()} className="study-transfer study-browse" showCloseButton={false}>
      <div className="transfer-title">
        <DialogTitle className="sr-only">{st("myStudies")}</DialogTitle>
        <div className="study-tabs">
          <button aria-pressed={!tree} onClick={()=>setTree(false)}><BookOpen size={16}/>{st("myStudies")}</button>
          <button aria-pressed={tree} onClick={()=>setTree(true)}><ListTree size={16}/>{st("outline")}</button>
        </div>
        <DialogClose aria-label={st("close")} className="icon-btn"><X size={17}/></DialogClose>
      </div>
      <DialogDescription className="transfer-help">{tree ? st("studyOf",{name:meta.surahs[n-1].fa}) : st("localStudies")}</DialogDescription>
      {!tree ? <div className="study-browse-list">
        {!list.length && <p>{st("emptyLibrary")}</p>}
        {list.map(s=><button key={s.n} aria-current={s.n===n} onClick={()=>{setOpen(false);if(s.n!==n)go(s.n)}}>
          <span><strong>{s.name}</strong> · {st("studyCounts",s)}</span>
          {s.when>0 && <time>{new Date(s.when).toLocaleDateString(studyDirection()==="rtl"?"fa-IR":"en")}</time>}
          {s.first && <small>{s.first}</small>}
        </button>)}
      </div> : !rows.length ? <p>{st("noOutline")}</p> : <>
        <div className="transfer-row">
          <button onClick={()=>foldAll(true)}>{st("foldAll")}</button>
          <button onClick={()=>foldAll(false)}>{st("unfoldAll")}</button>
        </div>
        <div className="study-browse-list">
          {rows.map((row,i)=>row.parents.some(p=>collapsed.has(p))?null:
            <div className="study-tree-row" key={row.pos} style={{paddingInlineStart:row.parents.length*16}}>
              {rows[i+1]?.level>row.level ? <button aria-expanded={!collapsed.has(row.pos)}
                aria-label={st(collapsed.has(row.pos)?"unfold":"fold")+" "+row.title}
                onClick={()=>setCollapsed(old=>{const next=new Set(old);if(!next.delete(row.pos))next.add(row.pos);return next})}>
                {collapsed.has(row.pos)?<ChevronLeft size={16}/>:<ChevronDown size={16}/>}
              </button>:<span>·</span>}
              <button onClick={()=>jump(row)}>{row.title}</button>
            </div>)}
        </div>
      </>}
    </DialogContent>
  </Dialog>;
}

export function StudyGuide() {
  const steps=[
    [Heading1,"helpHeading"],[TextSelect,"helpSelect"],[StickyNote,"helpNote"],
    [Library,"helpLibrary"],[Maximize,"helpFocus"],[ArrowLeftRight,"helpTransfer"]
  ] as const;
  return <Dialog>
    <DialogTrigger asChild><button className="icon-btn" title={st("help")} aria-label={st("help")}><Info size={18}/></button></DialogTrigger>
    <DialogContent dir={studyDirection()} className="study-transfer study-guide" showCloseButton={false}>
      <div className="transfer-title"><DialogTitle>{st("help")}</DialogTitle>
        <DialogClose className="icon-btn" aria-label={st("close")}><X size={18}/></DialogClose></div>
      <DialogDescription className="transfer-help">{st("hint")}</DialogDescription>
      <div className="study-example" dir="rtl">
        <b>{st("exampleTitle")}</b>
        <div className="font-quran"><span data-tint="gold">وَمِنَ النَّاسِ</span> مَنْ يُجَادِلُ فِي اللَّهِ</div>
        <span>‹　{studyDigits(1)} {st("of")} {studyDigits(4)}　›</span>
      </div>
      {steps.map(([Icon,label])=><div key={label} className="study-guide-step"><Icon size={18}/><span>{st(label)}</span></div>)}
    </DialogContent>
  </Dialog>
}
