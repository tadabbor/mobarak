"use client";
import {Cloud,CloudUpload,CloudDownload,GitMerge,History,LogOut,Share2} from "lucide-react";
import {studyCloud,syncCall} from "@/lib/study-sync";
import {useState,useEffect} from "react";
import type {Editor,JSONContent} from "@tiptap/core";
import type {SurahData} from "@/lib/quran";
import {studyT as st} from "@/lib/study-messages";
import {mergeStudy,repository} from "@/lib/study-github";
import {studyDocument} from "@/lib/study-document";
import {checkStudyFile,readStudyFile,studyFile,studyKey,studySummary,installStudy} from "@/lib/study-transfer";
import {intact} from "./study-structure";

const pref="mushaf.study.github.v1";
type Review={
  repo:string;branch:string;sha:string;private:boolean;expected:string|null;
  local:JSONContent;remote?:JSONContent;merged?:JSONContent;date?:string;conflict:boolean;
};
type Action="push"|"pull"|"combine";
function counts(doc:JSONContent){
  const {headings,notes}=studySummary(doc);
  return st("studyCounts",{headings,notes});
}

function SetupSteps({manage,refresh,busy}:{manage?:string;refresh?:()=>void;busy?:boolean}){
  return <ol className="sync-steps">
    <li><b>{st("gitFolder")}</b><p>{st("gitFolderHelp")}</p>
      {manage && <a href="https://github.com/new?name=mobarak-study&visibility=private" target="_blank" rel="noreferrer">{st("gitNew")} ↗</a>}</li>
    <li><b>{st("gitPermit")}</b><p>{st("gitPermitHelp")}</p>
      {manage && <a className="transfer-action primary" href={manage} target="_blank" rel="noreferrer">{st("gitManage")} ↗</a>}</li>
    <li><b>{st("gitReturn")}</b><p>{st("gitHow")}</p>
      {refresh && <button type="button" className="transfer-action" disabled={busy} onClick={refresh}>{st("gitRefresh")}</button>}</li>
  </ol>;
}

export default function StudyGitHub({data,editor,done,failed,unsafe}:{
  data:SurahData;editor:Editor;done:()=>void;failed:boolean;unsafe:boolean;
}){
  const [login,setLogin]=useState<string>();
  const [manage,setManage]=useState("");
  const [all,setAll]=useState(false);
  const [repos,setRepos]=useState<string[]>([]);
  const [review,setReview]=useState<Review>();
  const [confirm,setConfirm]=useState<Action>();
  const [history,setHistory]=useState<{id:string;date:string}[]>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [available,setAvailable]=useState(true);
  useEffect(()=>{
    let alive=true;
    void run(async()=>{
      const status=await syncCall<{login:string}>("status");
      if(!alive)return;
      setLogin(status.login);
      if(!status.login)return;
      const saved=localStorage.getItem(pref+":"+status.login);
      const rows=await choose();
      if(saved && rows.includes(saved))await compare(saved,status.login);
    });
    return ()=>{alive=false};
  },[]);
  async function choose(){
    setReview(undefined);setHistory(undefined);setConfirm(undefined);
    const result=await syncCall<{repos:string[];manage:string;all:boolean}>("list");
    setRepos(result.repos);setManage(result.manage);setAll(result.all);
    return result.repos;
  }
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
      if(message==="gitUnavailable")setAvailable(false);
      if(message==="gitLogin"){setLogin("");setReview(undefined);setRepos([]);setManage("")}
      const known=["gitUnavailable","gitLogin","gitFail","gitProjectName","gitAccess","gitName","gitRace","studyChanged","importError","studyTooLarge","transferStorageError"] as const;
      setError(st(known.find(k=>k===message)??"gitFail"));
      setConfirm(undefined);
      if(message==="gitRace"||message==="studyChanged")setReview(undefined);
    }finally{setBusy(false)}
  }
  async function compare(input:string,user=login){
    setHistory(undefined);
    const repo=repository(input);
    const api=studyCloud(repo,data.n);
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
    localStorage.setItem(pref+":"+user,repo);
    if(remote && JSON.stringify(local)===JSON.stringify(remote.doc))localStorage.setItem(key(repo,meta.branch),meta.sha);
    setReview(result);

  }
  async function apply(r:Review,action:Action){
    if(unsafe || editor.isDestroyed || localStorage.getItem(studyKey(data.n))!==r.expected ||
      JSON.stringify(editor.getJSON())!==JSON.stringify(r.local))throw Error("studyChanged");
    const api=studyCloud(r.repo,data.n);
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
  const path=r?studyCloud(r.repo,data.n).path:"";
  const canMerge=r?.merged && JSON.stringify(r.merged)!==JSON.stringify(r.local) && JSON.stringify(r.merged)!==JSON.stringify(r.remote);
  const incoming=r?.remote && !same && JSON.stringify(r.merged)===JSON.stringify(r.remote);
  return <section className="study-git">
    {!login ? <div className="sync-connect">
      <Cloud size={40} aria-hidden="true"/>
      <strong>{st("gitWelcome")}</strong>
      <p className="transfer-help">{st("gitIntro")}</p>
      {failed&&<p role="alert">{st("gitDenied")}</p>}
      {available && <button className="transfer-action primary" disabled={busy||unsafe}
        onClick={()=>location.assign("/api/study/github?start="+data.n)}>{st("gitAuthorize")}</button>}
      <details className="sync-guide"><summary>{st("gitGuide")}</summary>
        <a href="https://github.com/signup" target="_blank" rel="noreferrer">{st("gitSignup")} ↗</a>
        <p>{st("gitAccountHelp")}</p>
        <SetupSteps/>
      </details>
      <small>{st("gitScope")}</small>
    </div> : <>
    <div className="sync-account">
      <bdi dir="ltr">@{login}</bdi>
      <button type="button" disabled={busy} onClick={()=>run(async()=>{
        await syncCall("logout");setLogin("");setRepos([]);setReview(undefined);
        localStorage.removeItem(pref+":"+login);
      })}><LogOut size={15}/>{st("gitDisconnect")}</button>
    </div>
    {!r?<div className="sync-connect">
      {repos.length>0 && <><strong>{st("gitRepo")}</strong>
        <div className="sync-list">{repos.map(repo=>
          <button type="button" disabled={busy||unsafe} key={repo} dir="ltr"
            onClick={()=>run(()=>compare(repo))}>{repo}</button>)}</div></>}
      {all && <p role="alert" className="transfer-warning">{st("gitAllAccess")}</p>}
      <details className="sync-guide" open={!repos.length}>
        <summary>{st("gitSteps")}</summary>
        <SetupSteps manage={manage} busy={busy} refresh={()=>run(async()=>{await choose()})}/>
      </details>
    </div>:<>
      <div className="sync-account">
        <strong dir="ltr">{r.repo}</strong>
        <button disabled={busy} onClick={()=>{void run(async()=>{await choose()})}}>{st("gitChange")}</button>
      </div>
      <details className="sync-guide"><summary>{st("gitSteps")}</summary><p>{st("gitHow")}</p></details>
      <small className={r.private?"transfer-help":"transfer-warning"}>{st(r.private?"gitPrivate":"gitPublic")}</small>
      <div className="study-git-pair">
        <div><b>{st("gitLocal")}</b><p>{counts(r.local)}</p></div>
        <div><b dir="ltr">GitHub</b><p>{r.remote?counts(r.remote):st("gitEmpty")}</p>
          {r.date&&<time>{new Date(r.date).toLocaleString()}</time>}</div>
      </div>
      {same && !confirm?<p className="sync-status" role="status">{st("gitSame")}</p>:confirm?<div className="transfer-card">
        <p className="transfer-warning">{st(confirm==="push"?"gitSendHint":confirm==="combine"?"gitMergeHint":"gitPullHint")}</p>
        {confirm==="combine" && r.merged && <p>{counts(r.merged)}</p>}
        <div className="transfer-row">
          <button className="transfer-action primary" disabled={busy||unsafe} onClick={()=>run(()=>apply(r,confirm))}>{st(confirm==="push"?"gitPush":confirm==="combine"?"gitMerge":"gitPull")}</button>
          <button className="transfer-action" disabled={busy} onClick={()=>{setConfirm(undefined);void run(()=>compare(r.repo))}}>{st("cancel")}</button>
        </div>
      </div>:<>
        <p className="sync-status">{st(r.conflict?"gitConflict":canMerge?"gitBoth":incoming?"gitIncoming":"gitOutgoing")}</p>
        {canMerge&&<button className="transfer-action primary" disabled={busy||unsafe} onClick={()=>setConfirm("combine")}><GitMerge size={18}/>{st("gitMerge")}</button>}
        <div className="transfer-row">
          <button className={"transfer-action"+(!incoming&&!canMerge&&!r.conflict?" primary":"")} disabled={busy||unsafe}
            onClick={()=>r.private && !r.remote?run(()=>apply(r,"push")):setConfirm("push")}><CloudUpload size={18}/>{st("gitPush")}</button>
          {r.remote&&<button className={"transfer-action"+(incoming?" primary":"")} disabled={busy||unsafe} onClick={()=>setConfirm("pull")}><CloudDownload size={18}/>{st("gitPull")}</button>}
        </div>
      </>}
      {r.sha && !confirm && <div className="sync-links">
        <button type="button" disabled={busy} onClick={()=>run(async()=>{
          setHistory(history?undefined:await studyCloud(r.repo,data.n).history(r.branch));
        })}><History size={15}/>{st("gitHistory")}</button>
        <button disabled={busy} onClick={()=>run(async()=>{
        const link=url+"/blob/"+r.branch+"/"+path;
        if(navigator.share){
          try{await navigator.share({title:st("studyOf",{name:data.fa}),url:link});return}
          catch(e){if(e instanceof Error && e.name==="AbortError")return}
        }
        await navigator.clipboard.writeText(link);
        setNotice(st("gitCopied"));

        })}><Share2 size={15}/>{st("gitSendLink")}</button>
        <a target="_blank" rel="noreferrer" href={url+"/settings/access"}>{st("gitShare")} ↗</a>
      </div>}
      {history && !confirm && <div className="transfer-card">
        {history.map(item=><div key={item.id}>
          <time>{new Date(item.date).toLocaleString()}</time>
          <button className="transfer-recover" disabled={busy} onClick={()=>run(async()=>{
            const file=readStudyFile(await studyCloud(r.repo,data.n).revision(item.id));
            checkStudyFile(file,data);
            setReview({...r,remote:validate(file.document),date:item.date,merged:undefined,conflict:false});
            setHistory(undefined);
            setConfirm("pull");
          })}>{st("gitReview")}</button>
        </div>)}
        <a target="_blank" rel="noreferrer" href={url+"/commits/"+r.branch+"/"+path}>{st("gitAll")} ↗</a>
      </div>}

    </>}
    </>}
    {busy&&<p role="status">{st("checkingStudy")}</p>}
    {error&&<p role="alert">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
  </section>;
}
