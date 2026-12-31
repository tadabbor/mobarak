import {notesOn} from "@/lib/study-notes";
import { listStart, itemNumber, studyColors } from "./study-runs";
import { formatDigits } from "@/lib/locale-numbers";
import { quranDisplayText } from "@/lib/quran-display";
import { displayWordText } from "@/lib/word-parts";

import type { studyLayout } from "@/lib/study-layout";
import type { studyDocument } from "@/lib/study-document";
import { Extension, Mark, Node, type Editor } from "@tiptap/core";
import { Plugin, PluginKey, TextSelection, type EditorState } from "@tiptap/pm/state";
import type { Node as DocNode } from "@tiptap/pm/model";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { ayahMarker } from "@/lib/ayah-marker";
import { studyDigits, studyT as st } from "@/lib/study-messages";

export function intact(doc: DocNode, count: number) {
  let index = 0,
    valid = true;
  doc.descendants((node,_pos,parent,childIndex) => {
    if (node.type.name === "verseWord" && node.attrs.index !== index++)
      valid = false;
    if (node.isTextblock) {
      let words = false, mixed = false;
      node.forEach((child) => {
        if (child.type.name === "verseWord") words = true;
        else if(words || !child.isText)mixed=true;
      });
      // Only a list item's first paragraph can have a personal text prefix.
      // Neither arbitrary inserts between words nor changes to their order pass.
      if (words && (mixed || node.type.name!=="paragraph" ||
        (node.textContent && (parent?.type.name!=="listItem" || childIndex!==0)))) valid=false;
    }
    return valid;
  });
  return valid && index === count;
}

// Compute each displayed value independently of the underlying list splits.
// A manual continuation may also bridge intervening prose at the same depth.
export function numberedItems(doc: DocNode) {
  const values = new Map<number, number>();
  const sequence = new Map<DocNode, number>();
  const last = new Map<DocNode, number>();
  doc.descendants((node,pos,parent)=>{
    if (!parent || !node.isBlock) return false;
    let next = listStart(sequence.get(parent) ?? 0,node.type.name,!node.content.size,node.attrs.start);
    if(node.type.name === "orderedList") {
      node.forEach((item,offset)=>{
        const value = itemNumber(next,last.get(parent) ?? 0,item.attrs.sequence);
        values.set(pos+1+offset,value);
        last.set(parent,value);
        next = value+1;
      });
    }
    sequence.set(parent,next);
    return !node.isTextblock;
  });
  return values;
}

const headingBoundary=new PluginKey<boolean>("studyHeadingBoundary");
export const canPlaceHeading=(state:EditorState)=>headingBoundary.getState(state)===true;

type Notebook = ReturnType<typeof studyDocument>;
export function structure(words: Notebook["words"], display: ReturnType<typeof studyLayout>, original: Notebook["doc"]["content"]) {
  const contexts = new Map(original.map(p => [p.content[0].attrs.index, p.content.length]));
  // Enter and list commands can split a verse across blocks. Use the
  // immutable word sequence rather than paragraph starts for headings.
  function boundary(state:EditorState){
    const {$from}=state.selection;
    if($from.parent.type.name==="heading")return true;
    const previous=$from.nodeBefore, next=$from.nodeAfter;
    if(previous?.type.name==="verseWord")return !words[previous.attrs.index]?.word;
    if(next?.type.name==="verseWord")return !words[next.attrs.index-1]?.word;
    let allowed=true;
    state.doc.nodesBetween(0,$from.pos,node=>{
      if(node.type.name==="verseWord")allowed=!words[node.attrs.index]?.word;
    });
    return allowed;
  }
  let ordinal=0;
  const wordPositions=words.map(item=>item.word ? ++ordinal : (ordinal=0));
  const word = Node.create({
    name: "verseWord",
    inline: true,
    group: "inline",
    atom: true,
    selectable: false,
    addAttributes: () => ({ index: { default: null }, note: { default: null, rendered: false }, noteEnd: { default: null, rendered: false }, moreNotes: {default:null,rendered:false} }),
    renderHTML: ({ node }) => {
      const { word, ayah } = words[node.attrs.index];
      const attrs = {
        class: "verse-word",
        ...(node.attrs.note ? {
          "data-annotation": String(node.attrs.note),
          "data-annotation-end": node.attrs.noteEnd ?? node.attrs.index,
        } : {}),
        contenteditable: "false",
        lang: "ar",
        "data-ayah": ayah,
        "data-word": wordPositions[node.attrs.index],
        "data-index": node.attrs.index,
      };
      if (!word) {
        const { className, text, ...attrsForMarker } = ayahMarker(ayah);
        const label = st("pickVerse", { n: ayah });
        return ["span", attrs, ["span", {
          ...attrsForMarker, class: className, role: "button", tabindex: 0,
          "aria-label": label, title: label,
        }, text], " "];
      }
      const part = display.get(node.attrs.index);
      const text = quranDisplayText(displayWordText(word));
      // The five internal marks follow a waw already separated by displayWordText.
      // Keep both pieces in one selectable atom and retain the original textContent.
      const space = text.indexOf(" ");
      const content = part?.inside && space > 0
        ? [["span", { "data-inside": part.inside }, text.slice(0, space)],
           ["span", { class: "study-wa-space" }, " "], text.slice(space + 1)]
        : [text];
      return [
        "span",
        { ...attrs, "data-paragraph": part?.level === undefined ? undefined : part.level ?? "plain" },
        ["span", { class: "quran-word", "data-before": part?.before, "data-after": part?.after }, ...content],
        " ",
      ];
    },
    renderText: ({ node }) => {
      const { word, ayah } = words[node.attrs.index];
      return (
        (word ? quranDisplayText(displayWordText(word)) : studyDigits(ayah)) +
        " "
      );
    },
  });
  const note = Node.create({
    name: "studyNote",
    group: "block",
    content: "block+",
    isolating: true,
    renderHTML: () => ["aside", { class: "personal-note" }, 0],
  });
  const tint = Mark.create({
    name: "studyTint",
    inclusive: false,
    addAttributes: () => ({ color: {default:"gold"} }),
    renderHTML: ({mark}) => ["span", {
      "data-tint": studyColors.includes(mark.attrs.color) ? mark.attrs.color : "gold",
    }, 0],
  });
  // Selection and focus changes share the same document. Only a caret
  // inside an empty paragraph changes the spacing decorations.
  let cache: {doc:DocNode; space:DocNode|null; set:DecorationSet} | undefined;
  const layout = Extension.create({
    name: "studyLayout",
    addGlobalAttributes: () => [
      { types:["heading"], attributes:{
        verseInsertion: { default:null, rendered:false, keepOnSplit:false }
      }},
      { types:["listItem"], attributes:{
        sequence: { default:null, rendered:false, keepOnSplit:false }
      }},
      {
        types: ["heading", "studyNote"],
        attributes: { folded: { default: false, rendered: false } },
      },
    ],
    addProseMirrorPlugins: () => [
      new Plugin<boolean>({
        key:headingBoundary,
        state:{
          init:(_,state)=>boundary(state),
          apply:(tr,value,_,state)=>tr.docChanged || tr.selectionSet ? boundary(state) : value,
        },
        filterTransaction: (tr,state) => {
          if(!tr.docChanged)return true;
          if(!canPlaceHeading(state) && state.selection.$from.depth){
            // Also cover native heading shortcuts on a personal paragraph
            // placed inside a verse. Keep existing legacy headings editable.
            const pos=state.selection.$from.before(1);
            if(pos<tr.doc.content.size && tr.doc.nodeAt(pos)?.type.name==="heading" && state.doc.nodeAt(pos)?.type.name!=="heading")
              return false;
          }
          return intact(tr.doc, words.length);
        },
        props: {
          decorations(state) {
            const parentBlock=state.selection.$from.parent;
            const space=parentBlock.content.size ? null : parentBlock;
            if(cache && cache.doc===state.doc && cache.space===space)return cache.set;
            const decorations: Decoration[] = [];
            // Only the first atom stores the note. Resolve the rest by stable
            // word index, including across paragraph breaks and nested lists.
            const ranges:{start:number;end:number}[]=[];
            state.doc.descendants((node,pos)=>{
              if(node.type.name!=="verseWord")return;
              const {index,note}=node.attrs;
              // A block pseudo-element on the atom would extend its selection
              // rectangle over the previous line. Keep the break outside it.
              if (index > 0 && display.get(index)?.level !== undefined) {
                decorations.push(Decoration.widget(pos, () => {
                  const gap = document.createElement("span");
                  gap.className = "study-paragraph-break";
                  gap.setAttribute("aria-hidden", "true");
                  return gap;
                }, { key: "study-break-" + index, side: -1, marks: [] }));
              }
              while(ranges.length && ranges[ranges.length-1].end<index)ranges.pop();
              if(note)for(const anchor of notesOn(node.attrs)){
                if(anchor.last>index)ranges.push({start:index,end:anchor.last});
              }
              const range=ranges[ranges.length-1];
              if(range && !note)decorations.push(Decoration.node(pos,pos+node.nodeSize,
                {"data-annotation-start":String(range.start)}));
            });
            const counters: number[] = [];
            const numbers = numberedItems(state.doc);
            for (const [pos,value] of numbers) {
              const item = state.doc.nodeAt(pos)!;
              decorations.push(Decoration.node(pos,pos+item.nodeSize,{value:String(value)}));
              if(item.firstChild?.type.name==="paragraph") {
                decorations.push(Decoration.widget(pos+2,()=>{
                  const number=document.createElement("button");
                  number.className="study-number";
                  number.type="button";
                  number.textContent=studyDigits(value)+".";
                  number.title=st("listOptions");
                  number.setAttribute("aria-label",st("listOptions")+" "+studyDigits(value));
                  number.setAttribute("aria-haspopup","dialog");
                  number.onmousedown=e=>e.preventDefault();
                  return number;
                },{key:"study-number-"+value,side:-1,stopEvent:()=>true}));
              }
            }
            let section = 0;
            // Each nested container folds independently of the outer document.
            const hidden = new Map<DocNode, number>();
            state.doc.descendants((node, pos, parent) => {
              if (!parent || !node.isBlock) return false;
              if(node.type.name==="listItem" && node.firstChild?.type.name==="paragraph"){
                const p=node.firstChild;
                if(p.attrs.level)decorations.push(Decoration.node(pos,pos+node.nodeSize,{
                  "data-item-indent":String(p.attrs.level),style:"margin-inline-start:"+p.attrs.level*1.25+"em"
                }));
                if(p.textContent && p.lastChild?.type.name==="verseWord"){
                  const end=pos+2+p.textContent.length;
                  decorations.push(Decoration.inline(pos+2,end,{class:"study-item-label"}));
                  decorations.push(Decoration.widget(end,()=>{
                    const colon=document.createElement("span");
                    colon.className="study-label-colon";
                    colon.textContent=/[:：]\s*$/.test(p.textContent)?" ":": ";
                    return colon;
                  },{side:1}));
                }
              }
              const top = parent === state.doc;
              // Only flow together untouched context boundaries. Keep user splits,
              // lists, indentation and headings as real blocks in both views.
              if (top && node.type.name === "paragraph" && !node.attrs.level &&
                  node.firstChild?.type.name === "verseWord" &&
                  contexts.get(node.firstChild.attrs.index) === node.childCount) {
                decorations.push(Decoration.node(pos, pos + node.nodeSize, { class: "study-context-line" }));
              }
              if (top && node.type.name === "paragraph" && !node.content.size) {
                const active = state.selection.$from.parent === node;
                decorations.push(Decoration.node(pos,pos+node.nodeSize,{class:active?"study-space at-caret":"study-space"}));
              }
              if (top && node.type.name === "heading") section = node.attrs.level;
              else if (top && node.type.name !== "paragraph") section = 0;
              let hiddenLevel = hidden.get(parent) ?? 0;
              const heading = node.type.name === "heading";
              const note = node.type.name === "studyNote";
              if (heading && node.attrs.level <= hiddenLevel) {
                hiddenLevel = 0;
                hidden.delete(parent);
              }
              const end = pos + node.nodeSize;
              // Count folded headings too. Only decorate the view, never saved text.
              if (heading) {
                const level = node.attrs.level;
                counters.length = level;
                counters[level - 1] = (counters[level - 1] ?? 0) + 1;
                const number = counters
                  .filter(Boolean)
                  .map((n) => formatDigits(n, "fa"))
                  .join("-");
                decorations.push(
                  Decoration.node(pos, end, { "data-heading-number": number }),
                );
              }
              if (hiddenLevel) {
                decorations.push(
                  Decoration.node(pos, end, { class: "folded-section" }),
                );
                return;
              }
              if (!heading && !note) {
                if (!top) return;
                let hasWord = false;
                node.descendants((child) => {
                  if (child.type.name === "verseWord") hasWord = true;
                  return !hasWord;
                });
                if (hasWord) section = 0;
                if (!hasWord && (node.textContent || section))
                  decorations.push(
                    Decoration.node(pos, end, { class: section ? "personal-note heading-body depth-" + section : "personal-note" }),
                  );
                return;
              }
              const folded = node.attrs.folded;
              if (heading && folded) hidden.set(parent, node.attrs.level);
              if (note && folded)
                decorations.push(
                  Decoration.node(pos, end, { class: "folded-section" }),
                );
              decorations.push(
                Decoration.widget(
                  // Keep a heading's control inside its own line box. Legacy
                  // note controls stay outside so folded notes can reopen.
                  heading ? pos + 1 : pos,
                  (view) => {
                    const button = document.createElement("button");
                    button.className =
                      "icon-btn fold-toggle" + (note ? " note-toggle" : "");
                    button.type = "button";
                    button.title = st(folded ? "unfold" : "fold");
                    button.setAttribute("aria-expanded", String(!folded));
                    if (note) button.append(st("notes"));
                    button.setAttribute("aria-label",button.title);
                    const svg="http://www.w3.org/2000/svg";
                    const arrow=document.createElementNS(svg,"svg");
                    arrow.setAttribute("viewBox","0 0 24 24");
                    arrow.setAttribute("width","20");
                    arrow.setAttribute("height","20");
                    arrow.setAttribute("aria-hidden","true");
                    const path=document.createElementNS(svg,"path");
                    path.setAttribute("d",folded?"M6 9l6 6 6-6":"M6 15l6-6 6 6");
                    path.setAttribute("stroke","currentColor");
                    path.setAttribute("fill","none");
                    path.setAttribute("stroke-width","2");
                    path.setAttribute("stroke-linecap","round");
                    path.setAttribute("stroke-linejoin","round");
                    arrow.append(path);
                    button.append(arrow);
                    button.onmousedown = (e) => e.preventDefault();
                    button.onclick = () => {
                      const tr = view.state.tr.setNodeMarkup(pos, undefined, {
                        ...node.attrs,
                        folded: !folded,
                      });
                      view.dispatch(tr);
                    };
                    return button;
                  },
                  { side: -1 },
                ),
              );
            });
            cache={doc:state.doc,space,set:DecorationSet.create(state.doc,decorations)};
            return cache.set;
          },
        },
      }),
    ],
  });
  return [word, note, tint, layout];
}

// A native drag can land at offset zero of the next paragraph, or at
// the previous line's end when selecting backwards. Neither contains a
// selected character. Normalize the endpoints before wrapping the blocks.
export function toggleStudyList(editor:Editor,ordered:boolean) {
  const {doc,selection}=editor.state;
  const {$from,$to}=selection;
  const chain=editor.chain();
  if(!$from.sameParent($to) && $from.parent.isTextblock && $to.parent.isTextblock){
    let from=selection.from,to=selection.to;
    if($from.parentOffset===$from.parent.content.size)
      from=TextSelection.findFrom(doc.resolve($from.after()),1,true)?.from??from;
    if($to.parentOffset===0)
      to=TextSelection.findFrom(doc.resolve($to.before()),-1,true)?.to??to;
    if(from>to)return false;
    chain.setTextSelection({from,to});
  }
  if(ordered)chain.toggleOrderedList();
  else chain.toggleBulletList();
  // On removing a list, preserve any personal labels as separate paragraphs.
  return chain.command(({tr})=>{
    const cuts:number[]=[];
    tr.doc.descendants((node,pos,parent)=>{
      if(node.type.name==="paragraph" && parent?.type.name!=="listItem" &&
        node.textContent && node.lastChild?.type.name==="verseWord")
        cuts.push(pos+1+node.textContent.length);
    });
    for(const cut of cuts.reverse())tr.split(cut);
    return true;
  }).run();
}

export function insertBlock(editor: Editor, level: number): boolean {
  const { state, view } = editor;
  const { $from } = state.selection;
  if (!$from.parent.isTextblock || (level && !canPlaceHeading(state))) return false;
  if (
    level &&
    !$from.parent.content.content.some(
      (child) => child.type.name === "verseWord",
    )
  ) {
    if ($from.parent.type.name==="heading" && $from.parent.attrs.level===level) {
      const at=$from.before();
      const origin=$from.parent.attrs.verseInsertion;
      const tr=state.tr;
      if(origin && !$from.parent.content.size && $from.depth===1){
        tr.delete(at,$from.after());
        const {nodeBefore:left,nodeAfter:right}=tr.doc.resolve(at);
        const before=left?.lastChild?.type.name==="verseWord";
        const after=right?.firstChild?.type.name==="verseWord";
        // Reverse only the break this button introduced. Adjacent original
        // paragraphs, user writing and separately formatted blocks stay intact.
        if(origin==="split" && before && after && left && right && left.sameMarkup(right)){
          tr.join(at);
          tr.setSelection(TextSelection.create(tr.doc,at-1));
        }else if(origin==="before" && after){
          tr.setSelection(TextSelection.create(tr.doc,at+1));
        }else if(before){
          tr.setSelection(TextSelection.create(tr.doc,at-1));
        }
      }else{
        tr.setNodeMarkup(at,state.schema.nodes.paragraph);
      }
      view.dispatch(tr.scrollIntoView());
      view.focus();
      return true;
    }
    const type = state.schema.nodes.heading;
    const container = $from.node(-1);
    const index = $from.index(-1);
    if (!container.canReplaceWith(index, index + 1, type)) {
      if (
        editor.isActive("listItem") &&
        editor.commands.liftListItem("listItem")
      )
        return insertBlock(editor, level);
      return false;
    }
    const tr = state.tr.setNodeMarkup($from.before(), type, {
      level,
      folded: $from.parent.attrs.folded ?? false,
      verseInsertion: $from.parent.attrs.verseInsertion ?? null,
    });
    view.dispatch(tr.scrollIntoView());
    view.focus();
    return true;
  }
  if ($from.depth !== 1) return false;
  const block = level
    ? state.schema.nodes.heading.create({
        level,
        verseInsertion: !$from.parentOffset ? "before" :
          $from.parentOffset===$from.parent.content.size ? "after" : "split",
      })
    : state.schema.nodes.studyNote.createAndFill()!;
  const tr = state.tr;
  let pos = $from.before();
  if ($from.parentOffset === $from.parent.content.size) pos = $from.after();
  else if ($from.parentOffset) {
    tr.split($from.pos);
    pos = $from.pos + 1;
  }
  tr.insert(pos, block);
  tr.setSelection(TextSelection.create(tr.doc, pos + (level ? 1 : 2)));
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

// A repeated phrase is a set of independent insertion points, never a
// selection spanning the intervening verses. Split the relevant paragraphs
// from right to left in one transaction so Undo restores all of them.
export type RepeatBlock="paragraph"|"ordered"|"bullet"|"deeper"|"shallower";
export function formatOccurrences(editor:Editor,starts:Set<number>,command:RepeatBlock,next:number,anchor:{index:number;last:number}){
  const {state,view}=editor;
  const tr=state.tr;
  const list=command==="ordered" || command==="bullet";
  const type=state.schema.nodes[command==="ordered"?"orderedList":"bulletList"];
  const steps:{pos:number;inside:boolean;offset:number;selected:boolean}[]=[];
  state.doc.descendants((node,pos,parent)=>{
    if(node.type.name!=="paragraph")return;
    let first=true,formatting=false;
    node.forEach((word,offset)=>{
      if(word.type.name!=="verseWord")return;
      const selected=starts.has(word.attrs.index);
      // A removed occurrence may share the same paragraph as the last selected one.
      if(selected || (command!=="paragraph" && formatting && word.attrs.index===next)){
        steps.push({pos:pos+1+(first?0:offset),inside:parent?.type.name==="listItem",offset:first?0:offset,selected});
        formatting=selected;
      }
      first=false;
    });
    return false;
  });
  const targets=new Set<number>();
  for(const step of steps.reverse()){
    if(step.offset)tr.split(step.pos,step.inside?2:1);
    if(!step.selected || command==="paragraph")continue;
    const pos=step.pos+(step.offset?(step.inside?4:2):0);
    const $pos=tr.doc.resolve(pos);
    if(!list){
      const level=Math.min(8,Math.max(0,$pos.parent.attrs.level+(command==="deeper"?1:-1)));
      tr.setNodeAttribute(pos-1,"level",level);
    }else if(!step.inside){
      const paragraph=$pos.parent;
      const item=state.schema.nodes.listItem.create(null,paragraph);
      tr.replaceWith(pos-1,pos-1+paragraph.nodeSize,type.create(null,item));
    }else if($pos.depth>=3 && $pos.node(-2).type!==type){
      targets.add($pos.parent.firstChild?.attrs.index ?? $pos.parent.content.content.find(c=>c.type.name==="verseWord")?.attrs.index);
    }
  }
  // Convert existing items individually, preserving unselected siblings.
  if(targets.size){
    const changes:{pos:number;node:DocNode}[]=[];
    tr.doc.descendants((node,pos)=>{
      if(node.type.name!=="orderedList" && node.type.name!=="bulletList")return;
      if(node.type!==type)changes.push({node,pos});
    });
    const mapFrom=tr.steps.length;
    for(const change of changes.reverse()){
      const pos=tr.mapping.slice(mapFrom).map(change.pos);
      const wrapper=tr.doc.nodeAt(pos)!;
      const parts:DocNode[]=[];
      let items:DocNode[]=[],convert=false;
      const flush=()=>parts.push((convert?type:wrapper.type).create(convert?null:wrapper.attrs,items));
      wrapper.forEach(item=>{
        const index=item.firstChild?.content.content.find(c=>c.type.name==="verseWord")?.attrs.index;
        const selected=targets.has(index);
        if(items.length && selected!==convert){flush();items=[];}
        convert=selected;
        items.push(item);
      });
      if(!parts.length && !convert)continue;
      flush();
      tr.replaceWith(pos,pos+wrapper.nodeSize,parts);
    }
  }
  // Adjacent chosen paragraphs belong to a single flat list.
  if(command==="bullet"){
    const joins:number[]=[];
    let previous=false;
    tr.doc.forEach((node,pos)=>{
      const chosen=node.type===type && node.childCount===1 &&
        starts.has(node.firstChild?.firstChild?.firstChild?.attrs.index);
      if(previous && chosen)joins.push(pos);
      previous=chosen;
    });
    for(const pos of joins.reverse())tr.join(pos);
  }
  if(!tr.docChanged)return;
  // List replacements can map the selection to the edge of the new list.
  // Restore the original occurrence using immutable word ids after all splits.
  let from=-1,to=-1;
  tr.doc.descendants((node,pos)=>{
    if(to>=0)return false;
    if(node.type.name!=="verseWord")return;
    if(node.attrs.index===anchor.index)from=pos;
    if(node.attrs.index===anchor.last)to=pos+node.nodeSize;
  });
  if(from>=0 && to>from)tr.setSelection(TextSelection.create(tr.doc,from,to));
  view.dispatch(tr.setMeta("studyMulti",true));
}

// Insert personal prose outside the protected paragraph, including at doc start.
export function typeAboveVerse(editor:Editor,text:string){
  const {selection,schema,tr}=editor.state;
  const {$from}=selection;
  if(!selection.empty || $from.depth!==1 || $from.parentOffset ||
    $from.parent.type.name!=="paragraph" || $from.nodeAfter?.type.name!=="verseWord")return false;
  const pos=$from.before();
  tr.insert(pos,schema.nodes.paragraph.create(null,text?schema.text(text):null));
  tr.setSelection(TextSelection.create(tr.doc,pos+1+text.length));
  editor.view.dispatch(tr.scrollIntoView());
  return true;
}

export function backspaceStudy(editor:Editor){
  const {selection,doc,tr}=editor.state;
  const {$from}=selection;
  if(!selection.empty || $from.parentOffset || $from.parent.type.name!=="paragraph")return false;
  const level=$from.parent.attrs.level??0;
  if($from.depth===1 && level){
    editor.view.dispatch(tr.setNodeAttribute($from.before(),"level",level-1).scrollIntoView());
    return true;
  }
  if($from.depth!==3 || $from.node(2).type.name!=="listItem" || $from.index(2)!==0)return false;
  const list=$from.node(1),item=$from.node(2),index=$from.index(1);
  const ordered=list.type.name==="orderedList";
  if(!ordered && list.type.name!=="bulletList")return false;
  const start=$from.before(1),end=$from.after(1);
  const before=list.content.cut(0,$from.before(2)-start-1);
  const after=list.content.cut($from.after(2)-start-1);
  const blocks:DocNode[]=[];
  if(before.size)blocks.push(list.copy(before));
  const caret=start+(blocks[0]?.nodeSize??0)+1;
  item.forEach((child,_,i)=>{
    if(i){blocks.push(child);return;}
    // A personal list label may not share a plain paragraph with verse atoms.
    const split=child.textContent && child.lastChild?.type.name==="verseWord" ? child.textContent.length : 0;
    const attrs={...child.attrs,level:Math.min(8,level+1)};
    if(split)blocks.push(child.type.create(attrs,child.content.cut(0,split)));
    blocks.push(child.type.create(attrs,child.content.cut(split)));
  });
  if(after.size)blocks.push(list.copy(after));
  tr.replaceWith(start,end,blocks);
  if(ordered){
    // A nonempty paragraph normally resets numbering. Bridge this removal
    // only when it interrupted a running sequence, respecting explicit restarts.
    const value=numberedItems(doc).get($from.before(2))??1;
    let pos=start+blocks.reduce((sum,node)=>sum+node.nodeSize,0)-(after.size?blocks[blocks.length-1].nodeSize:0);
    while(pos<tr.doc.content.size){
      const next=tr.doc.nodeAt(pos)!;
      if(next.type===list.type && next.firstChild?.attrs.sequence!=="restart"){
        tr.setNodeAttribute(pos+1,"sequence",value>1?"continue":null);
        break;
      }
      if(next.type.name!=="paragraph" || next.content.size)break;
      pos+=next.nodeSize;
    }
  }
  tr.setSelection(TextSelection.create(tr.doc,caret));
  editor.view.dispatch(tr.scrollIntoView());
  return true;
}
