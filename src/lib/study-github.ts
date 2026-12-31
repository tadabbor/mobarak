import type { JSONContent } from "@tiptap/core";
import { notesOn, writeRangeNote } from "./study-notes";
import { maxStudyBytes } from "./study-transfer";

export function repository(input:string) {
  const name=input.trim().replace(/^https:\/\/github\.com\//i,"").replace(/\/$/,"").replace(/\.git$/,"");
  if(!/^[\w-]+\/[\w.-]+$/.test(name) || /^\.+$/.test(name.split("/")[1]))throw Error("gitName");
  return name;
}

function encode(text:string){
  const bytes=new TextEncoder().encode(text);
  if(bytes.length>maxStudyBytes)throw Error("studyTooLarge");
  let binary="";
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary);
}

export function gitStudy(name:string,token:string,n:number){
  const repo=repository(name);
  const path="mobarak/"+String(n).padStart(3,"0")+".json";
  async function request(route:string,body?:object,optional=false){
    const res=await fetch("https://api.github.com/repos/"+repo+route,{
      method:body?"PUT":"GET",credentials:"omit",redirect:"error",cache:"no-store",
      referrerPolicy:"no-referrer",
      headers:{Accept:"application/vnd.github+json",Authorization:"Bearer "+token,
        ...(body?{"Content-Type":"application/json"}:{})},
      body:body?JSON.stringify(body):undefined
    });
    if(optional && res.status===404)return null;
    if(!res.ok)throw Error([409,422].includes(res.status)?"gitRace":
      [401,403,404].includes(res.status)?"gitAccess":"gitFail");
    return res.json();
  }
  async function blob(sha:string){
    if(!/^[a-f0-9]{40}$/.test(sha))throw Error("importError");
    const file=await request("/git/blobs/"+sha);
    if(file.size>maxStudyBytes)throw Error("studyTooLarge");
    if(file.encoding!=="base64" || file.sha!==sha)throw Error("importError");
    return new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(file.content),c=>c.charCodeAt(0)));
  }
  return {
    path,blob,
    async history(branch:string){
      const rows=await request("/commits?path="+encodeURIComponent(path)+"&per_page=10&sha="+encodeURIComponent(branch));
      return rows.map((row:{sha:string;commit:{author:{date:string}}})=>({
        id:row.sha,date:row.commit.author.date
      })) as {id:string;date:string}[];
    },
    async revision(id:string){
      const file=await request("/contents/"+path+"?ref="+encodeURIComponent(id));
      return blob(file.sha);
    },
    async inspect(){
      const meta=await request("");
      const branch:string=meta.default_branch;
      const file=await request("/contents/"+path+"?ref="+encodeURIComponent(branch),undefined,true);
      if(file && (file.type!=="file" || !file.sha))throw Error("importError");
      return {branch,private:meta.private===true,sha:(file?.sha??"") as string};
    },
    async push(branch:string,sha:string,raw:string){
      const result=await request("/contents/"+path,{branch,message:"Mobarak · "+n,
        content:encode(raw),...(sha?{sha}:{})});
      return result.content.sha as string;
    }
  };
}

const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);

// Compare layout separately from word annotations. A changed list structure
// must never move a note to a different word. Concurrent edits require review.
export function mergeStudy(base:JSONContent,local:JSONContent,remote:JSONContent){
  function split(doc:JSONContent){
    const words:JSONContent[]=[];
    function visit(node:JSONContent):JSONContent{
      if(node.type==="verseWord"){
        const index=node.attrs!.index;
        words[index]=node;
        return {type:node.type,attrs:{index}};
      }
      return node.content?{...node,content:node.content.map(visit)}:node;
    }
    return {layout:visit(doc),words};
  }
  const b=split(base),l=split(local),r=split(remote);
  function choose<T>(old:T,left:T,right:T):T{
    if(equal(left,right)||equal(old,right))return left;
    if(equal(old,left))return right;
    throw Error("gitConflict");
  }
  function layout(old:JSONContent,left:JSONContent,right:JSONContent):JSONContent{
    if(equal(old,left)||equal(old,right)||equal(left,right))return choose(old,left,right);
    if(!old.content || !left.content || !right.content ||
      old.content.length!==left.content.length || old.content.length!==right.content.length)
      throw Error("gitConflict");
    const shell=(node:JSONContent)=>({...node,content:undefined});
    return {...choose(shell(old),shell(left),shell(right)),
      content:old.content.map((node,i)=>layout(node,left.content![i],right.content![i]))};
  }
  function restore(node:JSONContent):JSONContent{
    if(node.type!=="verseWord")return node.content?{...node,content:node.content.map(restore)}:node;
    const i=node.attrs!.index;
    const [old,left,right]=[b.words[i],l.words[i],r.words[i]];
    const notes=(word:JSONContent)=>new Map(notesOn(word.attrs).map(note=>[note.last,note.text]));
    const [before,a,c]=[notes(old),notes(left),notes(right)];
    let attrs:Record<string,unknown>={index:i,note:null,noteEnd:null,moreNotes:null};
    for(const end of new Set([...before.keys(),...a.keys(),...c.keys()])){
      const value=choose(before.get(end),a.get(end),c.get(end));
      if(value)attrs={...attrs,...writeRangeNote(attrs,end,value)};
    }
    const marks=choose(old.marks,left.marks,right.marks);
    return {type:"verseWord",attrs,...(marks?{marks}:{})};
  }
  return restore(layout(b.layout,l.layout,r.layout));
}

// User tokens can also read public repositories. Check installation membership
// on the server for every operation, including reads and historical revisions.
export async function studyRepositories(token:string,userId:number):Promise<{installation:number|null;repos:string[];all:boolean}>{
  async function pages<T>(path:string,key:string){
    const rows:T[]=[];
    for(let page=1;;page++){
      const response=await fetch("https://api.github.com/user/"+path+"?per_page=100&page="+page,{
        cache:"no-store",credentials:"omit",redirect:"error",
        headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json"}
      });
      if(!response.ok)throw Error(response.status===401?"gitLogin":"gitAccess");
      const result=await response.json();
      if(!Array.isArray(result[key]))throw Error("gitAccess");
      rows.push(...result[key]);
      if(result[key].length<100 || rows.length>=result.total_count)return rows;
    }
  }
  const installations=await pages<{
    id:number;account:{id:number;type:string};repository_selection:string;suspended_at:string|null
  }>("installations","installations");
  const app=installations.find(i=>i.account?.type==="User" && i.account.id===userId);
  if(!app || app.suspended_at)return {installation:null,repos:[],all:false};
  const installation=app.id;
  if(app.repository_selection!=="selected")return {installation,repos:[],all:true};
  const rows=await pages<{owner:{id:number};full_name:string}>(
    "installations/"+installation+"/repositories","repositories");
  return {installation,all:false,repos:rows.filter(row=>row.owner.id===userId)
    .map(row=>repository(row.full_name))};
}
