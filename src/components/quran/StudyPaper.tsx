"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import StudyTransfer from "./StudyTransfer";
import { Editor, Extension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import {
  CircleAlert, Ellipsis, Maximize, Minimize, ListRestart, ListEnd,
  Heading1,
  Heading2,
  StickyNote, NotebookText,
  Eye,
  EyeOff,
  Bold,
  List,
  ListOrdered,
  IndentIncrease,
  IndentDecrease,
  Undo2,
  Redo2,
} from "lucide-react";
import { studyT as st, studyDigits } from "@/lib/study-messages";
import { studyDocument } from "@/lib/study-document";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import {studyChanges} from "@/lib/study-index";
import {StudyBrowse, jumpToHeading} from "./StudyBrowse";
import {modifiedKey} from "@/lib/study-transfer";
import type { Meta, SurahData } from "@/lib/quran";
import "./study-paper.css";
import StudyOverlay from "./StudyOverlay";
import type { ReaderSearchState } from "./ReaderSearchHighlights";
import { readStored, writeStored } from "@/lib/reader-storage";
import {
  clampScale,
  initialReaderScales,
  readerFontSize,
} from "@/lib/reader-settings";
import { changeNumbering, structure, intact, insertBlock } from "./study-structure";

function indent(editor: Editor, step: number) {
  if (editor.isActive("listItem")) {
    const changed =
      step > 0
        ? editor.commands.sinkListItem("listItem")
        : editor.commands.liftListItem("listItem");
    if (changed) return true;
  }
  return editor.commands.command(({ tr, state }) => {
    const { from, to } = state.selection;
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (node.type.name === "paragraph") {
        const level = Math.min(8, Math.max(0, node.attrs.level + step));
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, level });
      }
    });
    return true;
  });
}
const indentation = Extension.create({
  name: "indentation",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          level: {
            default: 0,
            renderHTML: ({ level }) => ({
              style: "padding-inline-start:" + level * 1.25 + "em",
            }),
          },
        },
      },
    ];
  },
  addKeyboardShortcuts() {
    return {
      Tab: () => !this.editor.isActive("table") && indent(this.editor, 1),
      "Shift-Tab": () =>
        !this.editor.isActive("table") && indent(this.editor, -1),
    };
  },
});
const controls = [
  ["chapter", Heading1, (e: Editor) => insertBlock(e, 1)],
  ["section", Heading2, (e: Editor) => insertBlock(e, 2)],
  ["addNote", StickyNote, () => false],
  ["undo", Undo2, (e: Editor) => e.commands.undo()],
  ["redo", Redo2, (e: Editor) => e.commands.redo()],
  ["bold", Bold, (e: Editor) => e.commands.toggleBold()],
  ["bullet", List, (e: Editor) => e.commands.toggleBulletList()],
  ["ordered", ListOrdered, (e: Editor) => e.commands.toggleOrderedList()],
  ["deeper", IndentIncrease, (e: Editor) => indent(e, 1)],
  ["shallower", IndentDecrease, (e: Editor) => indent(e, -1)],
] as const;
export default function StudyPaper({
  data,
  destination,
  highlights,
  storageKey,
  transferHost, statusHost, meta, go,
  onImported,
  onChange,
}: {
  data: SurahData;
  destination: { ayah?: number; heading?: number };
  highlights: ReaderSearchState | null;
  storageKey: string;
  transferHost: HTMLElement | null;
  statusHost: HTMLElement | null;
  meta?:Meta;
  go:(n:number, ayah?:number, heading?:number)=>void;
  onImported: (target: SurahData) => void;
  onChange: (count: number) => void;
}) {
  const [activeEditor,setActiveEditor] = useState<Editor|null>(null);
  const [request,setRequest] = useState(0);
  const [hide, setHide] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const scale = useRef(1);
  const pinch = useRef<{
    distance: number;
    start: number;
    anchor: Element | null;
    y: number;
  } | null>(null);
  const distance = (t: React.TouchList) =>
    Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  useEffect(() => {
    const viewport = window.visualViewport;
    const bar = toolbar.current;
    if (!viewport || !bar) return;
    const move = () => {
      const bottom =
        viewport.scale === 1
          ? Math.max(0, innerHeight - viewport.height - viewport.offsetTop)
          : 0;
      bar.style.bottom = bottom + "px";
    };
    move();
    viewport.addEventListener("resize", move);
    viewport.addEventListener("scroll", move);
    return () => {
      viewport.removeEventListener("resize", move);
      viewport.removeEventListener("scroll", move);
    };
  }, []);
  const instance = useRef<Editor | null>(null);
  const [status, setStatus] = useState<
    "saved" | "storageError" | "studyChanged" | "failed" | "unchanged"
  >("unchanged");
  const [focus,setFocus] = useState(false);
  const [more,setMore]=useState(false);
  const [slots,setSlots]=useState(7);
  const [tools,setTools]=useState({undo:false,redo:false,ordered:false,notes:0,bold:false,bullet:false});
  useEffect(()=>{
    if(!activeEditor || activeEditor.isDestroyed)return;
    const update=()=>{
      let notes=0;
      activeEditor.state.doc.descendants(node=>{
        if(node.type.name==="studyNote" || node.attrs.note)notes++;
      });
      const next={undo:activeEditor.can().undo(),redo:activeEditor.can().redo(),
        ordered:activeEditor.isActive("orderedList"),bullet:activeEditor.isActive("bulletList"),
        bold:activeEditor.isActive("bold"),notes};
      setTools(old=>old.undo===next.undo && old.redo===next.redo && old.ordered===next.ordered &&
        old.bold===next.bold && old.bullet===next.bullet && old.notes===next.notes?old:next);
    };
    update();
    activeEditor.on("transaction",update);
    return ()=>{activeEditor.off("transaction",update)};
  },[activeEditor]);
  useEffect(()=>{
    if(!activeEditor || activeEditor.isDestroyed)return;
    activeEditor.setEditable(!focus,false);
    const exit=(e:KeyboardEvent)=>{if(e.key==="Escape")setFocus(false)};
    if(focus)window.addEventListener("keydown",exit);
    return ()=>window.removeEventListener("keydown",exit);
  },[focus,activeEditor]);
  const notify = useEffectEvent(onChange);
  useEffect(() => {
    const scales = initialReaderScales(
      readStored("mushaf.scale", 1),
      readStored("mushaf.scales.v1", null),
    );
    const stored = readStored("mushaf.study.scale.v1", scales.flow);
    scale.current =
      typeof stored === "number" ? clampScale(stored) : scales.flow;
    host.current?.style.setProperty(
      "--study-font",
      readerFontSize(scale.current) + "px",
    );
    const { doc: original, words } = studyDocument(data);
    try {
      const saved = localStorage.getItem(storageKey);
      let persisted = saved;
      const editor = new Editor({
        element: host.current!,
        extensions: [
          StarterKit.configure({ link: false }),
          TableKit, // Keep existing notebooks with tables readable.
          indentation,
          ...structure(words),
        ],
        content: saved ? JSON.parse(saved) : original,
        enableContentCheck: true,
        onContentError: () => {
          throw new Error("Invalid document");
        },
        editorProps: {
          attributes: {
            dir: "rtl",
            spellcheck: "false",
            "aria-label": st("free"),
          },
        },
        onUpdate: ({ editor }) => {
          const doc = editor.getJSON();
          const value = JSON.stringify(doc);
          const done = value !== baseline;
          try {
            if (localStorage.getItem(storageKey) !== persisted) {
              setStatus("studyChanged");
              return;
            }
            if (done) localStorage.setItem(storageKey, value);
            else localStorage.removeItem(storageKey);
            persisted = done ? value : null;
            writeStored(modifiedKey(data.n),done?Date.now():0);
            setStatus(done ? "saved" : "unchanged");
            notify(done ? studyChanges(doc) : 0);
          } catch {
            setStatus("storageError");
          }
        },
      });
      if (!intact(editor.state.doc, words.length)) {
        editor.destroy();
        throw new Error("Invalid verse order");
      }
      const baseline = JSON.stringify(
        editor.schema.nodeFromJSON(original).toJSON(),
      );
      instance.current = editor;
      setActiveEditor(editor);
      queueMicrotask(() => {
        if (!editor.isDestroyed) setStatus(saved ? "saved" : "unchanged");
      });
      return () => {
        editor.destroy();
        instance.current = null;
      };
    } catch {
      queueMicrotask(() => setStatus("failed"));
    }
  }, [data, storageKey]);
  const pendingJump = useRef<number | undefined>(undefined);
  function jump(ayah?: number) {
    pendingJump.current = ayah;
    const editor = instance.current;
    if (!editor) return;
    const root = editor.view.dom;
    root
      .querySelectorAll("[data-found]")
      .forEach((el) => el.removeAttribute("data-found"));
    if (!ayah) return;
    const selector = '[data-ayah="' + ayah + '"]';
    const target = root.querySelector(selector);
    if (target?.closest(".folded-section")) {
      const stack = new Map<number, number>();
      const tr = editor.state.tr;
      const limit = editor.view.posAtDOM(target, 0);
      tr.doc.forEach((node, pos) => {
        if (pos >= limit || node.type.name !== "heading") return;
        for (const level of stack.keys())
          if (level >= node.attrs.level) stack.delete(level);
        if (node.attrs.folded) stack.set(node.attrs.level, pos);
      });
      for (const pos of stack.values())
        tr.setNodeAttribute(pos, "folded", false);
      editor.view.dispatch(tr);
    }
    root
      .querySelectorAll(selector)
      .forEach((el) => el.setAttribute("data-found", ""));
    root.querySelector(selector)?.scrollIntoView({ block: "center" });
  }
  useEffect(() => {
    const root = instance.current?.view.dom;
    if (!root) return;
    const key = "mushaf.study.position.v1." + data.n;
    pendingJump.current = destination.ayah;
    if (destination.ayah) jump(destination.ayah);
    let ready = false,
      active = true,
      frame = 0;
    const remember = () => {
      if ((!ready && !pendingJump.current) || !root.isConnected) return;
      const center = window.innerHeight / 2;
      const word = document
        .elementFromPoint(window.innerWidth / 2, center)
        ?.closest<HTMLElement>(".verse-word");
      writeStored(key, {
        y: window.scrollY,
        index: word?.dataset.index,
        top: word?.getBoundingClientRect().top,
      });
    };
    const scroll = () => {
      if (frame || !ready) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        remember();
      });
    };
    document.fonts.ready.then(() => {
      if (!active) return;
      const position = readStored<{ y: number; index?: string; top?: number }>(
        key,
        { y: 0 },
      );
      if (pendingJump.current) jump(pendingJump.current);
      else if (destination.heading !== undefined && instance.current) {
        jumpToHeading(instance.current, destination.heading);
      } else {
        const word =
          position?.index && /^\d+$/.test(position.index)
            ? root.querySelector('[data-index="' + position.index + '"]')
            : null;
        const y =
          word &&
          word.getClientRects().length &&
          typeof position.top === "number"
            ? window.scrollY + word.getBoundingClientRect().top - position.top
            : position?.y;
        window.scrollTo(0, Number.isFinite(y) ? y : 0);
      }
      ready = true;
      remember();
    });
    window.addEventListener("scroll", scroll);
    window.addEventListener("pagehide", remember);
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("pagehide", remember);
    };
  }, [data.n, destination]);
  useEffect(() => {
    const root = instance.current?.view.dom;
    if (!root) return;
    root
      .querySelectorAll("[data-quick-search-match]")
      .forEach((el) => el.removeAttribute("data-quick-search-match"));
    if (!highlights) return;
    const offsets = new Map<number, number>();
    let offset = 0;
    for (const v of data.v) {
      offsets.set(v.n, offset);
      offset += v.w.length + 1;
    }
    highlights.results.forEach((item, i) => {
      if (item.s !== data.n) return;
      for (const pos of item.positions) {
        root
          .querySelector(
            '[data-index="' + ((offsets.get(item.a) ?? 0) + pos - 1) + '"]',
          )
          ?.setAttribute(
            "data-quick-search-match",
            i === highlights.index ? "active" : "match",
          );
      }
    });
  }, [data, highlights]);
  function showNotes() {
    setHide(false);
    setRequest(n=>-Math.abs(n)-1);
  }
  const actions=[
    ...controls.slice(0,3),
    ["notes",NotebookText,showNotes],
    ...controls.slice(3),
    ["restartList",ListRestart,(editor:Editor)=>changeNumbering(editor,"restart")],
    ["continueList",ListEnd,(editor:Editor)=>changeNumbering(editor,"continue")],
    [hide?"showNotes":"hideNotes",hide?Eye:EyeOff,()=>setHide(!hide)],
    ["focus",Maximize,()=>setFocus(true)],
  ] as const;
  const actionCount=actions.length;
  useEffect(()=>{
    const bar=toolbar.current;
    if(!bar)return;
    const measure=()=>{
      const css=getComputedStyle(bar);
      const available=bar.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight);
      const gap=parseFloat(css.getPropertyValue("--tool-gap"));
      const min=parseFloat(css.getPropertyValue("--tool-min"));
      const capacity=Math.max(1,Math.floor((available+gap)/(min+gap)));
      const count=Math.min(capacity,actionCount);
      bar.style.setProperty("--tool-size",Math.min(44,Math.floor((available+gap)/count)-gap)+"px");
      setSlots(capacity);
      if(capacity>=actionCount)setMore(false);
    };
    const observer=new ResizeObserver(measure);
    observer.observe(bar);
    measure();
    return ()=>observer.disconnect();
  },[actionCount]);
  const visible=slots>=actions.length?actions.length:slots-1;
  function actionButton([name,Icon,act]:typeof actions[number],menu:boolean){
    const rtl=["bullet","ordered","deeper","shallower","restartList","continueList"].includes(name);
    return <button key={name} type="button"
      title={st(name)} aria-label={st(name)}
      aria-pressed={name==="bold"||name==="ordered"||name==="bullet"?tools[name]:undefined}
      disabled={name==="undo"||name==="redo"?!tools[name]:
        (name==="restartList"||name==="continueList")&&!tools.ordered}
      onMouseDown={event=>event.preventDefault()}
      onClick={()=>{
        const editor=instance.current;
        if(!editor)return;
        setMore(false);
        if(name==="addNote"){setHide(false);setRequest(n=>Math.abs(n)+1);return}
        if(!["notes","hideNotes","showNotes","focus"].includes(name))editor.commands.focus();
        act(editor);
      }}>
      <Icon size={18} className={rtl?"rtl-list":""}/>
      {menu && st(name)}
    </button>;
  }
  return (
    <>
      {statusHost && createPortal(<>
        {tools.notes>0 && !focus && <button type="button" className="study-notes-trigger"
          aria-haspopup="dialog" aria-label={st("noteCount",{count:tools.notes})}
          title={st("notesOf",{name:data.fa})} onClick={showNotes}>
          <span>
            <NotebookText size={16} aria-hidden="true"/>
            <span className="study-notes-label">{st("noteCount",{count:tools.notes})}</span>
            <bdi>{studyDigits(tools.notes)}</bdi>
          </span>
        </button>}
        <span className="study-save" role="status" title={st(status)} aria-label={st(status)}>
          {status!=="saved" && status!=="unchanged" && <CircleAlert size={18}/>}
          <span className="sr-only">{st(status)}</span>
        </span>
      </>,statusHost)}
      {activeEditor && !activeEditor.isDestroyed && <>
        {!focus && <StudyOverlay editor={activeEditor} data={data} hide={hide} request={request} jump={jump}/>}
        {transferHost && createPortal(<>
          {meta && <StudyBrowse editor={activeEditor} meta={meta} n={data.n} go={go}/>}
          <StudyTransfer editor={activeEditor} data={data} onImported={onImported}
            unsafe={status === "storageError" || status === "studyChanged"}/>
        </>,transferHost)}
      </>}
      <div className={"paper-tools"+(focus?" study-focus":"")} ref={toolbar}>
        {focus ? <button className="icon-btn study-exit" onClick={()=>setFocus(false)} title={st("exitFocus")} aria-label={st("exitFocus")}><Minimize size={20}/></button> :
        <div className="study-actions-row" dir="rtl">
          {actions.slice(0,visible).map(action=>actionButton(action,false))}
          {visible<actions.length && <Popover open={more} onOpenChange={setMore}>
            <PopoverTrigger asChild><button className="study-more" title={st("more")} aria-label={st("more")}><Ellipsis size={19}/></button></PopoverTrigger>
            <PopoverContent className="study-menu" dir="rtl" side="top" align="end"
              onCloseAutoFocus={e=>e.preventDefault()}>
              {actions.slice(visible).map(action=>actionButton(action,true))}
            </PopoverContent>
          </Popover>}
        </div>}
        {status!=="unchanged" && status!=="saved" && <span role="alert">{st(status)}</span>}
      </div>
      <div
        ref={host}
        onTouchStart={(event) => {
          const t = event.touches;
          if (t.length !== 2) return;
          const anchor =
            document
              .elementFromPoint(
                (t[0].clientX + t[1].clientX) / 2,
                (t[0].clientY + t[1].clientY) / 2,
              )
              ?.closest(".verse-word") ?? null;
          pinch.current = {
            distance: Math.max(distance(t), 1),
            start: scale.current,
            anchor,
            y: anchor?.getBoundingClientRect().top ?? 0,
          };
        }}
        onTouchMove={(event) => {
          const gesture = pinch.current;
          if (!gesture || event.touches.length !== 2) return;
          const next = clampScale(
            (gesture.start * distance(event.touches)) / gesture.distance,
          );
          if (next === scale.current) return;
          scale.current = next;
          event.currentTarget.style.setProperty(
            "--study-font",
            readerFontSize(next) + "px",
          );
          if (gesture.anchor)
            window.scrollBy(
              0,
              gesture.anchor.getBoundingClientRect().top - gesture.y,
            );
        }}
        onTouchEnd={() => {
          if (pinch.current)
            writeStored("mushaf.study.scale.v1", scale.current);
          pinch.current = null;
        }}
        onTouchCancel={() => {
          pinch.current = null;
        }}
        className={"study-paper font-quran" + (hide ? " hide-notes" : "")}
        dir="rtl"
      />
    </>
  );
}
