import type {VerseAddress} from "./verse-link"

export type StudyPosition=VerseAddress & {offset:number;page?:number}
const key="mushaf.study.transition"
export function readTransition(raw:string|null,href:string,now:number):StudyPosition|null {
  try {
    const data=JSON.parse(raw??"null")
    const p=data?.position
    if(!p || data.href!==href || !Number.isFinite(data.time) || now<data.time || now-data.time>60000 ||
      !Number.isFinite(p.offset) || ![p.s,p.a,p.pos].every(n=>Number.isInteger(n) && n>0) ||
      p.s>114 || p.a>286 || p.pos>500 ||
      (p.page!==undefined && (!Number.isInteger(p.page) || p.page<1 || p.page>604)))return null
    return p
  }catch{return null}
}

export function sendPosition(href:string,position:StudyPosition){
  try{sessionStorage.setItem(key,JSON.stringify({position,href,time:Date.now()}))}catch{}
}

export function takePosition(){
  try{
    const raw=sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    return readTransition(raw,location.pathname+location.search,Date.now())
  }catch{return null}
}

// Hide the server-rendered splash before first paint only on a same-tab
// notebook return. Keep startup and its retry UI for all cold launches.
export const studyReturnScript=`try{
  const hop=JSON.parse(sessionStorage.getItem("${key}"));
  if(hop && hop.href===location.pathname+location.search && !location.pathname.startsWith("/study")
    && Date.now()-hop.time<60000){
    document.documentElement.dataset.studyReturn="true";
    setTimeout(()=>delete document.documentElement.dataset.studyReturn,8000);
  }
}catch{}`
