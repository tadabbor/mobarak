"use client";
import {ExternalLink,BookOpen,LockKeyhole,CloudUpload,CloudDownload,GitMerge,History,LogOut,Share2} from "lucide-react";
import {plan,configure,cancelAccount} from "@/lib/study-auto";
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

const newRepo="https://github.com/new?name=mobarak-study";

export default function StudyGitHub({data,editor,done,failed,unsafe}:{
  data:SurahData;editor:Editor;done:()=>void;failed:boolean;unsafe:boolean;
}){
  const [auto,setAuto]=useState(()=>plan(data.n));
  useEffect(()=>{
    const refresh=()=>setAuto(plan(data.n));
    refresh();
    window.addEventListener("mobarak-sync-setting",refresh);
    window.addEventListener("storage",refresh);
    return ()=>{window.removeEventListener("mobarak-sync-setting",refresh);window.removeEventListener("storage",refresh)};
  },[data.n]);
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
  const [available,setAvailable]=useState<boolean>();
  const [signup,setSignup]=useState(false);
  const [setup,setSetup]=useState<"new"|"check">("new");

  useEffect(()=>{
    let alive=true;
    void run(async()=>{
      const status=await syncCall<{login:string}>("status");
      if(!alive)return;
      setAvailable(true);setLogin(status.login);
      if(!status.login)return;
      await connect(status.login);
    });
    return ()=>{alive=false};
  },[]);
  async function connect(user:string){
    let rows=await choose();
    if(!rows.length && setup==="check"){
      const result=await syncCall<{created:boolean}>("prepare");
      if(result.created)rows=await choose();
    }
    const saved=localStorage.getItem(pref+":"+user);
    const target=saved && rows.includes(saved)?saved:
      rows.find(name=>name.toLowerCase()===user.toLowerCase()+"/mobarak-study") ??
      (rows.length===1?rows[0]:undefined);
    if(target)await compare(target,user);
    else if(!rows.length && setup==="check")setNotice(st("gitRetrySetup"));
  }
  async function choose(){
    setReview(undefined);setHistory(undefined);setConfirm(undefined);
    const result=await syncCall<{repos:string[];manage:string;all:boolean}>("list");
    setRepos(result.repos);setManage(result.manage);setAll(result.all);
    return result.repos;
  }
  // GitHub opens separately. Recheck access when the user returns.
  useEffect(()=>{
    if(!login || setup!=="check" || busy || review)return;
    const refresh=()=>{if(!document.hidden)void run(()=>connect(login))};
    window.addEventListener("focus",refresh);
    return ()=>window.removeEventListener("focus",refresh);
  },[login,setup,busy,review]);
  function download(){
    const file=studyFile(data,editor.getJSON());
    checkStudyFile(file,data);
    const href=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:"application/json"}));
    const link=document.createElement("a");
    link.href=href;link.download="mobarak-"+String(data.n).padStart(3,"0")+".json";
    document.body.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(href),60000);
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
      if(message==="gitUnavailable"){setLogin("");setAvailable(false);return}
      if(message==="gitLogin"){setAvailable(true);setLogin("");setReview(undefined);setRepos([]);setManage("")}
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
    const previous=plan(data.n);
    if(previous && (previous.repo!==repo || previous.branch!==meta.branch || previous.private!==meta.private))configure(data.n);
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
      const sha=await api.push(r.branch,r.sha,JSON.stringify(studyFile(data,r.local)),r.private);
      localStorage.setItem(baseKey,sha);
      const pending=plan(data.n);
      if(pending && localStorage.getItem(studyKey(data.n))===r.expected)configure(data.n,{...pending,edited:0,blocked:false});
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
    const pending=plan(data.n);
    if(pending)configure(data.n,{...pending,edited:action==="combine"?Date.now():0,blocked:false});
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
      {available!==true ? !busy && <>
        <BookOpen size={30}/>
        <strong>{st("gitOffline")}</strong>
        <p>{st("gitLocalOnly")}</p>
        <button type="button" className="book-go" disabled={unsafe} onClick={()=>run(async()=>download())}>
          <CloudDownload size={18}/>{st("gitBackup")} · {data.fa}
        </button>
        <button type="button" className="book-alt" onClick={()=>run(async()=>{
          const status=await syncCall<{login:string}>("status");
          setAvailable(true);setLogin(status.login);
          if(status.login)await connect(status.login);
        })}>{st("gitRetry")}</button>
      </>:<>
        <strong>{st("gitWelcome")}</strong>
        <p>{st(signup?"gitAccountHelp":"gitIntro")}</p>
        {failed&&<p role="alert">{st("gitDenied")}</p>}
        {signup?<><a className="book-go" target="_blank" rel="noreferrer" href="https://github.com/signup">{st("gitSignup")} <ExternalLink size={16}/></a>
          <button type="button" className="book-alt" onClick={()=>setSignup(false)}>{st("gitReady")}</button></>
        :<>
          <button type="button" className="book-go" disabled={busy||unsafe}
            onClick={()=>location.assign("/api/study/github?start="+data.n)}>{st("gitAuthorize")}</button>
          <button type="button" className="book-alt" onClick={()=>setSignup(true)}>{st("gitNoAccount")}</button>
        </>}
        <details className="sync-guide"><summary>{st("gitPrivacy")}</summary><p>{st("gitScope")}</p></details>
      </>}
    </div> : <>
    <div className="sync-account">
      <bdi dir="ltr">@{login}</bdi>
      <button type="button" disabled={busy} onClick={()=>run(async()=>{
        cancelAccount(login);await syncCall("logout");setLogin("");setSetup("new");setRepos([]);setReview(undefined);
        localStorage.removeItem(pref+":"+login);
      })}><LogOut size={15}/>{st("gitDisconnect")}</button>
    </div>
    {!r?<div className="sync-connect">
      {repos.length>0 ? <>
        <strong>{st("gitRepo")}</strong>
        <div className="sync-list">{repos.map(repo=>
          <button type="button" className="book-go" disabled={busy||unsafe} key={repo} dir="ltr"
            onClick={()=>run(()=>compare(repo))}>{repo}</button>)}</div>
        <a className="book-alt" href={manage} target="_blank" rel="noreferrer" onClick={()=>setSetup("check")}>{st("gitManage")} ↗</a>
      </>:!manage?<button type="button" className="book-alt" disabled={busy} onClick={()=>run(async()=>{await choose()})}>{st("gitRetry")}</button>:<>
          <LockKeyhole size={26}/>
          <strong>{st("gitOnly")}</strong>
          <p>{st(all?"gitAllAccess":"gitPermitHelp")}</p>
          <a className={setup==="check"?"book-alt":"book-go"} href={manage} target="_blank" rel="noreferrer"
            onClick={()=>setSetup("check")}>{st("gitManage")} <ExternalLink size={16}/></a>
          {setup==="check" && <button type="button" className="book-go" disabled={busy}
            onClick={()=>run(async()=>{await connect(login)})}>{st("gitFresh")}</button>}
          {!all && <button className="book-alt" type="button" disabled={busy} onClick={()=>run(async()=>{
            const result=await syncCall<{created:boolean}>("prepare");
            if(result.created){setNotice(st("gitCreated"));await choose();}
            else setNotice(st("gitCreateManual"));
          })}>{st("gitCreateAuto")}</button>}
          {!all && <details className="sync-guide"><summary>{st("gitNeedRepo")}</summary>
            <p>{st("gitFolderHelp")}</p>
            <a className="book-alt" href={newRepo} target="_blank" rel="noreferrer">{st("gitMake")} ↗</a>
          </details>}
      </>}
    </div>:<>
      <div className="sync-account">
        <strong dir="ltr">{r.repo}</strong>
        <button disabled={busy} onClick={()=>{void run(async()=>{await choose()})}}>{st("gitChange")}</button>
      </div>
      <details className="sync-guide"><summary>{st("gitSteps")}</summary><p>{st("gitHow")}</p></details>
      <small className={r.private?"transfer-help":"transfer-warning"}>{st(r.private?"gitPrivate":"gitPublic")}</small>
      <label>{st("gitSchedule")}
        <select disabled={busy||unsafe} value={auto?.minutes??0} onChange={event=>{
          const minutes=Number(event.target.value);
          if(minutes && !r.private && !window.confirm(st("gitPublicAuto")))return;
          void run(async()=>configure(data.n,minutes?{repo:r.repo,branch:r.branch,private:r.private,minutes,
            edited:same||!r.expected?0:Date.now()}:undefined));
        }}>
          <option value={0}>{st("gitManualMode")}</option>
          <option value={10}>{st("gitDelay10")}</option>
          <option value={30}>{st("gitDelay30")}</option>
          <option value={60}>{st("gitDelay60")}</option>
        </select>
      </label>
      {auto && <small role="status">{st(auto.blocked?"gitAutoBlocked":"gitAutoHint")}</small>}
      <div className="study-git-pair">
        <div><b>{st("gitLocal")}</b><p>{counts(r.local)}</p></div>
        <div><b dir="ltr">GitHub</b><p>{r.remote?counts(r.remote):st("gitEmpty")}</p>
          {r.date&&<time>{new Date(r.date).toLocaleString()}</time>}</div>
      </div>
      {same && !confirm?<p className="sync-status" role="status">{st("gitSame")}</p>:confirm?<div className="transfer-card">
        <p className="transfer-warning">{st(confirm==="push"?!r.private?"gitPublishWarning":"gitSendHint":confirm==="combine"?"gitMergeHint":"gitPullHint")}</p>
        {confirm==="combine" && r.merged && <p>{counts(r.merged)}</p>}
        <div className="transfer-row">
          <button className="transfer-action primary" disabled={busy||unsafe} onClick={()=>run(()=>apply(r,confirm))}>{st(confirm==="push"?!r.private?"gitPublish":"gitPush":confirm==="combine"?"gitMerge":"gitPull")}</button>
          <button className="transfer-action" disabled={busy} onClick={()=>{setConfirm(undefined);void run(()=>compare(r.repo))}}>{st("cancel")}</button>
        </div>
      </div>:<>
        <p className="sync-status">{st(r.conflict?"gitConflict":canMerge?"gitBoth":incoming?"gitIncoming":"gitOutgoing")}</p>
        {canMerge&&<button className="transfer-action primary" disabled={busy||unsafe} onClick={()=>setConfirm("combine")}><GitMerge size={18}/>{st("gitMerge")}</button>}
        <div className="transfer-row">
          <button className={"transfer-action"+(!incoming&&!canMerge&&!r.conflict?" primary":"")} disabled={busy||unsafe}
            onClick={()=>r.private && !r.remote?run(()=>apply(r,"push")):setConfirm("push")}><CloudUpload size={18}/>{st(!r.private?"gitPublish":r.remote?"gitPush":"gitFirst")}</button>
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
        <a target="_blank" rel="noreferrer" href={url+"/settings/access"}>{st("gitShare")} <ExternalLink size={16} aria-hidden="true"/></a>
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
        <a target="_blank" rel="noreferrer" href={url+"/commits/"+r.branch+"/"+path}>{st("gitAll")} <ExternalLink size={16} aria-hidden="true"/></a>
      </div>}

    </>}
    </>}
    {!r && auto && <button className="book-alt" onClick={()=>configure(data.n)}>{st("gitStopAuto")}</button>}
    {busy&&<p role="status">{st("checkingStudy")}</p>}
    {error&&<p role="alert">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
  </section>;
}
