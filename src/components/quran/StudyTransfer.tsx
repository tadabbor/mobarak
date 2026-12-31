"use client";
import { useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import StudyGitHub from "./StudyGitHub";
import StudyFileIcon from "./StudyFileIcon";
import { Download, Upload, History, Share2, X, FileText, Printer, CircleCheck } from "lucide-react";
import {
  Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription, DialogClose,
} from "@/components/ui/dialog";
import { loadSurah, type SurahData } from "@/lib/quran";
import { studyDirection, studyT as st } from "@/lib/study-messages";
import {
  checkStudyFile, installStudy, maxStudyBytes, previousKey, readStudyFile,
  studyFile, studyKey, studySummary,
} from "@/lib/study-transfer";
import { wordReport, printReport } from "@/lib/study-report";
import { studyOutput } from "./study-output";
import { intact } from "./study-structure";

type Summary = ReturnType<typeof studySummary>;
type Preview = {
  source: SurahData;
  summary: Summary;
  date: string;
  previous: string | null;
  incoming: string;
  restore: boolean;
  same: boolean;
};

function SummaryCard({ source, summary, date }: {
  source: SurahData; summary: Summary; date?: string;
}) {
  return (
    <div className="transfer-card">
      <div>
        <strong>{st("studyOf", { name: source.fa })}</strong>
        {date && <time dateTime={date}>{new Date(date).toLocaleDateString(
          studyDirection() === "rtl" ? "fa-IR" : "en", {dateStyle:"medium"})}</time>}
      </div>
      <p>{st("studyCounts", { headings: summary.headings, notes: summary.notes })}</p>
      {summary.first && <p className="transfer-heading" dir="auto">{summary.first}</p>}
    </div>
  );
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export default function StudyTransfer({ editor, data, onImported, unsafe }: {
  editor: Editor;
  data: SurahData;
  onImported: (target: SurahData) => void;
  unsafe: boolean;
}) {
  const [git,setGit]=useState(false);
  const [open, setOpen] = useState(false);
  const [outgoing, setOutgoing] = useState<{ file: File; summary: Summary; share: boolean }>();
  const [preview, setPreview] = useState<Preview>();
  const [backup, setBackup] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const request = useRef(0);

  function toggle(next: boolean) {
    request.current++;
    setPreview(undefined);
    setOutgoing(undefined);
    setBusy(false);
    setError("");
    setNotice("");
    setGit(false);
    setOpen(next);
    if (!next) return;
    try {
      setBackup(localStorage.getItem(previousKey(data.n)));
    } catch { setBackup(null); }
    try {
      const fileData = studyFile(data, editor.getJSON());
      const name = `mobarak-${data.n}-${data.fa}-${fileData.exportedAt.slice(0, 10)}.json`;
      const file = new File([JSON.stringify(fileData)], name, {type:"application/json"});
      let share = false;
      try { share = !!navigator.canShare?.({files:[file]}); } catch { /* download is still available */ }
      setOutgoing({file, summary:studySummary(fileData.document), share});
    } catch { setError(st("exportFailed")); }
  }

  async function send(file: File, share: boolean) {
    setError("");
    setNotice("");
    try {
      if (share) await navigator.share({files:[file]});
      else {
        download(file);
        setNotice(st("downloadStarted"));
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError")
        setError(st(share ? "shareFailed" : "exportFailed"));
    }
  }

  async function inspect(input: File | string) {
    const id = ++request.current;
    setError("");
    setNotice("");
    setBusy(true);
    let issue = st("importError");
    try {
      const restore = typeof input === "string";
      if (!restore && input.size > maxStudyBytes) {
        setError(st("studyTooLarge"));
        return;
      }
      const file = restore ? studyFile(data, JSON.parse(input)) : readStudyFile(await input.text());
      issue = st("loadStudyFailed");
      const source = file.surah === data.n ? data : await loadSurah(file.surah);
      if (id !== request.current || editor.isDestroyed) return;
      issue = st("importError");
      checkStudyFile(file, source);
      const doc = editor.schema.nodeFromJSON(file.document);
      doc.check();
      const count = source.v.reduce((total, verse) => total + verse.w.length + 1, 0);
      if (doc.type !== editor.schema.topNodeType || !intact(doc, count)) throw new Error();
      const incoming = JSON.stringify(doc.toJSON());
      const summary = studySummary(file.document);
      issue = st("transferStorageError");
      const previous = localStorage.getItem(studyKey(source.n));
      const same = previous === incoming ||
        (source.n === data.n && incoming === JSON.stringify(editor.getJSON()));
      setPreview({source, incoming, previous, same, summary, restore,
        date: restore ? "" : file.exportedAt});
    } catch {
      if (id === request.current) setError(issue);
    } finally {
      if (id === request.current) setBusy(false);
    }
  }

  async function report(print:boolean){
    setError("");
    setNotice("");
    try {
      const lines=studyOutput(editor,data);
      if(print){
        await printReport(lines, st("printPdf"), st("pdfHint"));
      }else{
        const blob=wordReport(lines);
        download(new File([blob],"mobarak-"+data.n+"-"+data.fa+".docx",{type:blob.type}));
        setNotice(st("wordReady"));
      }
    } catch { setError(st("exportFailed")); }
  }

  function apply() {
    if (!preview || unsafe || preview.same) return;
    try {
      if (!installStudy(localStorage, preview.source.n, preview.previous, preview.incoming)) {
        setPreview(undefined);
        setError(st("studyChanged"));
        return;
      }
    } catch {
      setError(st("transferStorageError"));
      return;
    }
    toggle(false);
    onImported(preview.source);
  }

  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger asChild>
        <button type="button" className="icon-btn transfer-trigger" title={st("transfer")} aria-label={st("transfer")}>
          <StudyFileIcon size={19}/>
        </button>
      </DialogTrigger>
      <DialogContent dir={studyDirection()} className="study-transfer" showCloseButton={false}>
        <div className="transfer-title">
          <DialogTitle>{st(git ? "gitTitle" : preview ? "reviewStudy" : "transfer")}</DialogTitle>
          <DialogClose aria-label={st("close")} className="icon-btn"><X size={18}/></DialogClose>
        </div>
        <DialogDescription className={preview?"transfer-help":"sr-only"}>
          {st(preview ? "checkStudy" : "transferHint")}
        </DialogDescription>
        {git ? <StudyGitHub editor={editor} data={data} unsafe={unsafe} back={()=>setGit(false)} done={()=>{toggle(false);onImported(data)}}/> : preview ? <>
            <SummaryCard source={preview.source} summary={preview.summary} date={preview.date}/>
            <p className="transfer-warning">{st(preview.same ? "sameStudy" : preview.previous !== null
              ? "replaceStudyHint" : "newStudyHint", {name:preview.source.fa})}</p>
            <div className="transfer-row">
              {!preview.same && <button className="transfer-action primary" onClick={apply}>
                {st(preview.restore ? "restoreStudy" : preview.previous !== null ? "replaceStudy" : "importStudy")}
              </button>}
              <button className="transfer-action" onClick={()=>{setPreview(undefined);setError("");}}>
                {st(preview.same ? "returnTransfer" : "cancel")}
              </button>
            </div>
          </> : <>
            {outgoing && <div className="study-file-summary">
              <strong>{data.fa}</strong>
              <span>{st("studyCounts",outgoing.summary)}</span>
            </div>}
            <input ref={input} hidden type="file" accept=".json,application/json"
              onChange={event=>{
                const file=event.currentTarget.files?.[0];
                event.currentTarget.value="";
                if(file)void inspect(file);
              }}/>
            <button type="button" className="transfer-action" disabled={busy||unsafe} onClick={()=>{setError("");setNotice("");setGit(true)}}>{st("gitTitle")}</button>
            <div className="study-file-actions">
              {outgoing && <button onClick={()=>send(outgoing.file,false)}>
                <Upload/>{st("exportStudy")}</button>}
              <button disabled={busy || unsafe} onClick={()=>input.current?.click()}>
                <Download/>{st(busy?"checkingStudy":"pickStudy")}</button>
              {outgoing?.share && <button onClick={()=>send(outgoing.file,true)}><Share2/>{st("shareStudy")}</button>}
            </div>
            <div className="transfer-row">
              <button className="transfer-action" onClick={()=>report(false)}><FileText size={17}/>{st("wordFile")}</button>
              <button className="transfer-action" title={st("pdfHint")} onClick={()=>report(true)}><Printer size={17}/>{st("printPdf")}</button>
            </div>
            {data.n===20 && <small>{st("studyTahaHint")}</small>}
            {backup!==null && <button className="transfer-recover" disabled={busy || unsafe} onClick={()=>inspect(backup)}>
              <History size={16}/>{st("previousStudy",{name:data.fa})}
            </button>}
          </>}
        {unsafe && <p role="alert">{st("unsafeStudy")}</p>}
        {error && <p role="alert">{error}</p>}
        {notice && <p className="transfer-success" role="status"><CircleCheck size={18}/>{notice}</p>}
      </DialogContent>
    </Dialog>
  );
}
