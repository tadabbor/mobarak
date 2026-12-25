"use client";
import {useRef, useState, type ReactNode} from "react";
import type {Editor} from "@tiptap/core";
import {AlignRight, Bold, ChevronLeft, Heading1, Heading2, Highlighter,
  IndentIncrease, List, NotebookPen, StickyNote, X} from "lucide-react";
import {Dialog, DialogContent, DialogTitle, DialogDescription, DialogClose} from "@/components/ui/dialog";
import {studyEntries, type StudyEntry, type AdditionalEntry} from "@/lib/study-index";
import {studyDigits, studyDirection, studyT as st} from "@/lib/study-messages";
import type {studyDocument} from "@/lib/study-document";
import {displayWordText} from "@/lib/word-parts";
import {StudyGrip} from "./StudyBrowse";

type Words = ReturnType<typeof studyDocument>["words"];
const labels = {
  heading:["entryHeading",Heading1], writing:["entryWriting",AlignRight],
  list:["entryList",List], note:["entryNote",StickyNote], blockNote:["entryNote",StickyNote],
  highlight:["entryHighlight",Highlighter], bold:["bold",Bold], indent:["entryIndent",IndentIncrease],
} as const;

// Reveal the containing sections at each level, including headings inside lists.
function reveal(editor:Editor, entry:StudyEntry) {
  const tr=editor.state.tr;
  let parent=tr.doc, start=0, pos=0;
  for (const index of entry.path) {
    if (index>=parent.childCount) return;
    const folded=new Map<number,number>();
    parent.forEach((node, offset, i)=>{
      if(i>index)return;
      if(i===index)pos=start+offset;
      if(node.type.name!=="heading")return;
      for(const level of folded.keys())if(level>=node.attrs.level)folded.delete(level);
      if(node.attrs.folded)folded.set(node.attrs.level,start+offset);
    });
    for(const at of folded.values())tr.setNodeAttribute(at,"folded",false);
    parent=parent.child(index);
    start=pos+1;
    if(parent.type.name==="studyNote" && parent.attrs.folded)tr.setNodeAttribute(pos,"folded",false);
  }
  if(tr.docChanged)editor.view.dispatch(tr);
  const target=entry.index===undefined ? editor.view.nodeDOM(pos)
    : editor.view.dom.querySelector('[data-index="'+entry.index+'"]');
  if(!(target instanceof HTMLElement))return;
  target.scrollIntoView({block:"center"});
  if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    target.animate([{backgroundColor:"rgba(233,196,106,.45)"},{backgroundColor:getComputedStyle(target).backgroundColor}],{duration:1150});
}

function excerpt(row:StudyEntry, words:Words) {
  if(row.text)return row.text;
  if(row.index===undefined)return st("untitled");
  const parts:string[]=[];
  const end=row.last ?? row.index+7;
  for(let i=row.index;i<=end && i<words.length;i++){
    const word=words[i].word;
    if(!word)break;
    parts.push(displayWordText(word));
  }
  return parts.join(" ");
}

export default function StudyIndex({editor, words, name, additional, close, edit, actions}:{
  actions:ReactNode;
  editor:Editor; words:Words; name:string; additional:AdditionalEntry[];
  close:()=>void; edit:(index:number,last?:number)=>void;
}) {
  const [rows]=useState(()=>studyEntries(editor.getJSON()));
  const [opener]=useState(()=>document.activeElement);
  const picked=useRef(false);
  const count=rows.length+additional.length;
  function select(action:()=>void) {
    picked.current=true;
    close();
    requestAnimationFrame(()=>{if(!editor.isDestroyed)action()});
  }
  return <Dialog open onOpenChange={next=>{if(!next)close()}}>
    <DialogContent dir={studyDirection()} className="study-transfer study-browse study-index" showCloseButton={false}
      onCloseAutoFocus={e=>{
        e.preventDefault();
        if(!picked.current && opener instanceof HTMLElement)opener.focus({preventScroll:true});
      }}>
      <StudyGrip onDismiss={close}/>
      <div className="transfer-title">
        <DialogTitle>{st("indexOf",{name})} <span>({studyDigits(count)})</span></DialogTitle>
        {actions}
        <DialogClose aria-label={st("close")} className="icon-btn"><X size={18}/></DialogClose>
      </div>
      <DialogDescription className="sr-only">{st("changes",{count})}</DialogDescription>
      <div className="study-browse-list">
        {!count && <p>{st("emptyIndex")}</p>}
        {rows.map((entry,i)=>{
          const [label,Symbol]=labels[entry.kind];
          const Icon=entry.kind==="heading" && entry.level===2 ? Heading2 : Symbol;
          const ref=entry.index===undefined ? undefined : words[entry.index];
          const text=excerpt(entry,words);
          return <button type="button" className="study-entry" data-kind={entry.kind} data-tint={entry.color}
            key={i} onClick={()=>select(()=>{
              reveal(editor,entry);
              if(entry.kind==="note" && entry.index!==undefined)edit(entry.index,entry.last);
            })}>
            <span>
              <small>
                <Icon size={16} aria-hidden="true"/>
                {st(label)}
                {ref && <span>{st("verse")} {studyDigits(ref.ayah)}</span>}
                {entry.kind==="note" && entry.index!==undefined && <bdi className="font-quran" lang="ar">
                  {words.slice(entry.index,(entry.last??entry.index)+1).map(w=>w.word?displayWordText(w.word):"﴿"+studyDigits(w.ayah)+"﴾").join(" ")}
                </bdi>}
              </small>
              {text && <span dir="auto" className={ref && !entry.text?"font-quran":undefined}>{text}</span>}
            </span>
            <ChevronLeft size={17} aria-hidden="true"/>
          </button>;
        })}
        {additional.map((entry,i)=><button type="button" className="study-entry" key={"extra-"+i}
          onClick={()=>select(entry.open)}>
          <span>
            <small><NotebookPen size={16} aria-hidden="true"/>{entry.label}</small>
            <span dir="auto">{entry.text}</span>
          </span>
          <ChevronLeft size={17} aria-hidden="true"/>
        </button>)}
      </div>
    </DialogContent>
  </Dialog>;
}
