"use client";
import {useState} from "react";
import type {Editor,JSONContent} from "@tiptap/core";
import type {SurahData} from "@/lib/quran";
import {studyT as st} from "@/lib/study-messages";
import {gitStudy,mergeStudy,repository,studyRepositories} from "@/lib/study-github";
import {studyDocument} from "@/lib/study-document";
import {checkStudyFile,readStudyFile,studyFile,studyKey,studySummary,installStudy} from "@/lib/study-transfer";
import {intact} from "./study-structure";

const pref="mushaf.study.github.v1";
let session:{repo:string;token:string}|undefined;
type Review={
  repo:string;branch:string;sha:string;private:boolean;expected:string|null;
  local:JSONContent;remote?:JSONContent;merged?:JSONContent;date?:string;conflict:boolean;
};
type Action="push"|"pull"|"combine";
function counts(doc:JSONContent){
  const {headings,notes}=studySummary(doc);
  return st("studyCounts",{headings,notes});
}

export default function StudyGitHub({data,editor,done,back,unsafe}:{
  data:SurahData;editor:Editor;done:()=>void;back:()=>void;unsafe:boolean;
}){
  const [name,setName]=useState(()=>{
    try{return session?.repo??localStorage.getItem(pref)??""}catch{return ""}
  });
  const [token,setToken]=useState(()=>session?.token??"");
  const [creating,setCreating]=useState(false);
  const [project,setProject]=useState("mobarak-study");
  const [repos,setRepos]=useState<string[]>([]);
  const [review,setReview]=useState<Review>();
  const [confirm,setConfirm]=useState<Action>();
  const [history,setHistory]=useState<{id:string;date:string}[]>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const key=(repo:string,branch:string)=>[pref,repo,branch,data.n].join(":");
  function validate(doc:JSONContent){
    checkStudyFile(studyFile(data,doc),data);
    const parsed=editor.schema.nodeFromJSON(doc);
    parsed.check();
    if(parsed.type!==editor.schema.topNodeType || !intact(parsed,data.v.reduce((n,v)=>n+v.w.length+1,0)))throw Error("importError");
    return parsed.toJSON() as JSONContent;
  }
  async function run(work:()=>Promise<void>){
    setBusy(true);setError("");setNotice("");
    try{await work()}catch(e){
      const message=e instanceof Error?e.message:"";
      const known=["gitFail","gitProjectName","gitAccess","gitName","gitRace","studyChanged","importError","studyTooLarge","transferStorageError"] as const;
      setError(st(known.find(k=>k===message)??"gitFail"));
      setConfirm(undefined);
      if(message==="gitRace"||message==="studyChanged")setReview(undefined);
    }finally{setBusy(false)}
  }
  async function create(){
    const [repo]=await studyRepositories(token,project);
    setCreating(false);setName(repo);setToken("");setRepos([]);
    setNotice(st("gitCreated",{repo}));
  }
  async function compare(){
    setHistory(undefined);
    const repo=repository(name);
    const api=gitStudy(repo,token.trim(),data.n);
    const expected=localStorage.getItem(studyKey(data.n));
    const local=validate(editor.getJSON());
    const meta=await api.inspect();
    async function read(sha:string){
      const raw=await api.blob(sha);
      try{
        const file=readStudyFile(raw);
        checkStudyFile(file,data);
        return {doc:validate(file.document),date:file.exportedAt};
      }catch{throw Error("importError")}
    }
    const remote=meta.sha?await read(meta.sha):undefined;
    const result:Review={...meta,repo,expected,local,remote:remote?.doc,date:remote?.date,conflict:false};
    if(remote){
      const saved=localStorage.getItem(key(repo,meta.branch));
      try{
        const base=saved?(saved===meta.sha?remote.doc:(await read(saved)).doc):
          validate(studyDocument(data).doc);
        result.merged=validate(mergeStudy(base,local,remote.doc));
      }catch{result.conflict=true}
    }
    if(editor.isDestroyed)return;
    session={repo,token:token.trim()};
    localStorage.setItem(pref,repo);
    if(remote && JSON.stringify(local)===JSON.stringify(remote.doc))localStorage.setItem(key(repo,meta.branch),meta.sha);
    setReview(result);
    setName(repo);
  }
  async function apply(r:Review,action:Action){
    if(unsafe || editor.isDestroyed || localStorage.getItem(studyKey(data.n))!==r.expected ||
      JSON.stringify(editor.getJSON())!==JSON.stringify(r.local))throw Error("studyChanged");
    const api=gitStudy(r.repo,token.trim(),data.n);
    const baseKey=key(r.repo,r.branch);
    if(action==="push"){
      const now=await api.inspect();
      if(now.sha!==r.sha || now.branch!==r.branch || now.private!==r.private)throw Error("gitRace");
      const sha=await api.push(r.branch,r.sha,JSON.stringify(studyFile(data,r.local)));
      localStorage.setItem(baseKey,sha);
      setHistory(undefined);
      setReview({...r,sha,remote:r.local,conflict:false,date:new Date().toISOString()});
      setNotice(st("gitSaved"));setConfirm(undefined);
      return;
    }
    const incoming=action==="combine"?r.merged:r.remote;
    if(!incoming)return;
    try{
      if(!installStudy(localStorage,data.n,r.expected,JSON.stringify(incoming)))throw Error("studyChanged");
    }catch(e){if(e instanceof Error && e.message==="studyChanged")throw e;throw Error("transferStorageError")}
    try{localStorage.setItem(baseKey,r.sha)}catch{/* local copy is already installed */}
    done();
  }
  const r=review;
  const same=r && JSON.stringify(r.local)===JSON.stringify(r.remote);
  const url=r?"https://github.com/"+r.repo:"";
  const path=r?gitStudy(r.repo,"",data.n).path:"";
  return <section className="study-git">
    <div className="transfer-row">
      <strong>{st("studyOf",{name:data.fa})}</strong>
      <button className="transfer-action" disabled={busy} onClick={back}>{st("returnTransfer")}</button>
    </div>
    {!r?<form onSubmit={e=>{e.preventDefault();void run(creating?create:compare)}}>
      <div className="transfer-row">
        {([false,true] as const).map(mode=><button type="button" key={String(mode)} aria-pressed={mode===creating}
          className={mode===creating?"transfer-action primary":"transfer-action"} disabled={busy}
          onClick={()=>{if(mode!==creating){setCreating(mode);setToken("");setRepos([]);setNotice("");setError("")}}}>
          {st(mode?"gitNewInside":"gitExisting")}</button>)}
      </div>
      {creating?<label>{st("gitProject")}<input dir="ltr" required disabled={busy} value={project}
        onChange={e=>setProject(e.target.value)} maxLength={100} autoCapitalize="none" spellCheck={false}/></label>:<>
      <label>{st("gitRepo")}<input dir="ltr" required disabled={busy} value={name} placeholder="owner/repo"
        autoCapitalize="none" spellCheck={false} onChange={e=>setName(e.target.value)}/></label>
      <a href="https://github.com/new?name=mobarak-study&visibility=private" target="_blank" rel="noreferrer">{st("gitNew")} ↗</a></>}
      <label>{st("gitToken")}<input type="password" autoComplete="off" dir="ltr" required disabled={busy}
        value={token} onChange={e=>{setToken(e.target.value);setRepos([])}}/></label>
      {!creating && token.trim() && <button type="button" className="transfer-recover" disabled={busy}
        onClick={()=>run(async()=>{
          const rows=await studyRepositories(token);
          setRepos(rows);
          if(!rows.length)setNotice(st("gitNone"));
        })}>{st("gitList")}</button>}
      {!creating && repos.length>0 && <select dir="ltr" aria-label={st("gitList")} value={name}
        onChange={e=>setName(e.target.value)} disabled={busy}>
        <option value="">{st("gitExisting")}</option>
        {repos.map(repo=><option key={repo} value={repo}>{repo}</option>)}
      </select>}
      <a href={creating?"https://github.com/settings/personal-access-tokens/new?name=Mobarak-create&administration=write":"https://github.com/settings/personal-access-tokens/new?name=Mobarak&contents=write"} target="_blank" rel="noreferrer">{st("gitMakeToken")} ↗</a>
      <p className="transfer-help">{st(creating?"gitCreateHint":"gitHint")}</p>
      <button className="transfer-action primary" disabled={busy||unsafe||!token.trim()}>{st(creating?"gitCreatePrivate":"gitCompare")}</button>
    </form>:<>
      <div className="transfer-card">
        <strong dir="ltr">{r.repo}</strong>
        <p dir="ltr">{r.branch} / {path}</p>
        <p className={r.private?"transfer-help":"transfer-warning"}>{st(r.private?"gitPrivate":"gitPublic")}</p>
      </div>
      <div className="study-git-pair">
        <div><b>{st("gitLocal")}</b><p>{counts(r.local)}</p></div>
        <div><b dir="ltr">GitHub</b><p>{r.remote?counts(r.remote):st("gitEmpty")}</p>
          {r.date&&<time>{new Date(r.date).toLocaleString()}</time>}</div>
      </div>
      {r.sha && <div className="transfer-row">
        <button type="button" disabled={busy} className="transfer-recover" onClick={()=>run(async()=>{
          setHistory(history?undefined:await gitStudy(r.repo,token.trim(),data.n).history(r.branch));
        })}>{st("gitHistory")}</button>
        <a target="_blank" rel="noreferrer" href={url+"/blob/"+r.branch+"/"+path}>{st("gitFile")} ↗</a>
        <a target="_blank" rel="noreferrer" href={url+"/settings/access"}>{st("gitShare")} ↗</a>
      </div>}
      {r.sha && !confirm && <button className="transfer-recover" disabled={busy} onClick={()=>run(async()=>{
        const link=url+"/blob/"+r.branch+"/"+path;
        if(navigator.share){
          try{await navigator.share({title:st("studyOf",{name:data.fa}),url:link});return}
          catch(e){if(e instanceof Error && e.name==="AbortError")return}
        }
        await navigator.clipboard.writeText(link);
        setNotice(st("gitCopied"));
      })}>{st("gitSendLink")}</button>}
      {history && !confirm && <div className="transfer-card">
        {history.map(item=><div key={item.id}>
          <time>{new Date(item.date).toLocaleString()}</time>
          <button className="transfer-recover" disabled={busy} onClick={()=>run(async()=>{
            const file=readStudyFile(await gitStudy(r.repo,token.trim(),data.n).revision(item.id));
            checkStudyFile(file,data);
            setReview({...r,remote:validate(file.document),date:item.date,merged:undefined,conflict:false});
            setHistory(undefined);
            setConfirm("pull");
          })}>{st("gitReview")}</button>
        </div>)}
        <a target="_blank" rel="noreferrer" href={url+"/commits/"+r.branch+"/"+path}>{st("gitAll")} ↗</a>
      </div>}
      {same && !confirm?<p role="status">{st("gitSame")}</p>:confirm?<div className="transfer-card">
        <p className="transfer-warning">{st(confirm==="push"?"gitSendHint":confirm==="combine"?"gitMergeHint":"gitPullHint")}</p>
        {confirm==="combine" && r.merged && <p>{counts(r.merged)}</p>}
        <div className="transfer-row">
          <button className="transfer-action primary" disabled={busy||unsafe} onClick={()=>run(()=>apply(r,confirm))}>{st(confirm==="push"?"gitPush":confirm==="combine"?"gitMerge":"gitPull")}</button>
          <button className="transfer-action" disabled={busy} onClick={()=>{setConfirm(undefined);void run(compare)}}>{st("cancel")}</button>
        </div>
      </div>:<>
        {r.conflict&&<p role="alert">{st("gitConflict")}</p>}
        <button className="transfer-action primary" disabled={busy||unsafe} onClick={()=>setConfirm("push")}>{st("gitPush")}</button>
        {r.remote&&<div className="transfer-row">
          {r.merged&&JSON.stringify(r.merged)!==JSON.stringify(r.local)&&<button className="transfer-action" onClick={()=>setConfirm("combine")}>{st("gitMerge")}</button>}
          <button className="transfer-action" onClick={()=>setConfirm("pull")}>{st("gitPull")}</button>
        </div>}
      </>}
      <button className="transfer-recover" disabled={busy} onClick={()=>{setReview(undefined);setConfirm(undefined);setNotice("");setError("")}}>{st("gitChange")}</button>
    </>}
    {busy&&<p role="status">{st("checkingStudy")}</p>}
    {error&&<p role="alert">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
    <button type="button" className="transfer-recover" disabled={busy} onClick={()=>{
      session=undefined;setRepos([]);setToken("");setName("");setReview(undefined);setConfirm(undefined);
      setError("");setNotice("");localStorage.removeItem(pref);
    }}>{st("gitDisconnect")}</button>
  </section>;
}
