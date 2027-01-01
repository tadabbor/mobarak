import type {SurahData} from "./quran";
import {studyCloud} from "./study-sync";
import {studyFile,studyKey,checkStudyFile,readStudyFile} from "./study-transfer";

const prefix="mushaf.study.github.v1";
const signal="mobarak-sync-setting";
const slot=(n:number)=>prefix+".delay."+n;
type Plan={repo:string;branch:string;private:boolean;minutes:number;edited:number;blocked?:boolean};
export function plan(n:number):Plan|undefined{
  try{
    const p=JSON.parse(localStorage.getItem(slot(n))||"null");
    if(p && [10,30,60].includes(p.minutes) && typeof p.private==="boolean")return p;
  }catch{}
}
export function configure(n:number,p?:Plan){
  if(p && [10,30,60].includes(p.minutes)){
    const {repo,branch,minutes,edited}=p;
    localStorage.setItem(slot(n),JSON.stringify({repo,branch,minutes,edited,private:p.private,blocked:p.blocked}));
  }else localStorage.removeItem(slot(n));
  window.dispatchEvent(new Event(signal));
}
export function edited(n:number){
  const p=plan(n);
  if(p)configure(n,{...p,edited:Date.now(),blocked:false});
}
export function cancelAccount(login:string){
  for(let n=1;n<=114;n++)if(plan(n)?.repo.split("/")[0].toLowerCase()===login.toLowerCase())configure(n);
}
export function listen(data:SurahData){
  const n=data.n;
  let timer:number|undefined,disposed=false,running=false;
  function schedule(){
    window.clearTimeout(timer);
    const p=plan(n);
    if(disposed||running||!p?.edited||p.blocked||!navigator.onLine)return;
    timer=window.setTimeout(()=>void send(p),Math.max(0,p.edited+p.minutes*60000-Date.now()));
  }
  async function send(p:Plan){
    running=true;
    const current=()=>!disposed && JSON.stringify(plan(n))===JSON.stringify(p);
    try{
      if(!current())return;
      const snapshot=localStorage.getItem(studyKey(n));
      if(!snapshot){configure(n,{...p,edited:0});return}
      const doc=JSON.parse(snapshot);
      const file=studyFile(data,doc);
      checkStudyFile(file,data);
      const api=studyCloud(p.repo,n);
      const key=[prefix,p.repo,p.branch,n].join(":");
      const meta=await api.inspect();
      if(meta.private!==p.private || meta.branch!==p.branch)throw Error("gitRace");
      let sha=meta.sha;
      const remote=sha?readStudyFile(await api.blob(sha)):null;
      if(remote)checkStudyFile(remote,data);
      if(!current())return;
      if(localStorage.getItem(studyKey(n))!==snapshot){edited(n);return}
      if(!remote || JSON.stringify(remote.document)!==JSON.stringify(doc)){
        if((localStorage.getItem(key)??"")!==sha)throw Error("gitRace");
        sha=await api.push(p.branch,sha,JSON.stringify(file),p.private);
      }
      localStorage.setItem(key,sha);
      if(current())configure(n,{...p,edited:0});
    }catch{
      if(current()&&navigator.onLine)configure(n,{...p,blocked:true});
    }finally{running=false;schedule()}
  }
  function changed(e:StorageEvent){if(e.key===slot(n)||!e.key)schedule()}
  window.addEventListener("storage",changed);
  window.addEventListener(signal,schedule);
  window.addEventListener("online",schedule);
  schedule();
  return ()=>{
    disposed=true;window.clearTimeout(timer);
    window.removeEventListener("storage",changed);
    window.removeEventListener(signal,schedule);
    window.removeEventListener("online",schedule);
  };
}
