export async function syncCall<T>(action:string,params:object={}):Promise<T>{
  const response=await fetch("/api/study/github",{method:"POST",cache:"no-store",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...params})});
  const value=await response.json();
  if(!response.ok)throw Error(value.error||"gitFail");
  return value;
}
export function studyCloud(repo:string,n:number){
  const call=<T>(action:string,args:object={})=>syncCall<T>(action,{repo,n,...args});
  return {
    path:"mobarak/"+String(n).padStart(3,"0")+".json",
    inspect:()=>call<{branch:string;private:boolean;sha:string}>("inspect"),
    history:(branch:string)=>call<{id:string;date:string}[]>("history",{branch}),
    revision:(sha:string)=>call<string>("revision",{sha}),
    blob:(sha:string)=>call<string>("blob",{sha}),
    push:(branch:string,sha:string,raw:string,isPrivate:boolean)=>call<string>("push",{branch,sha,raw,isPrivate}),
  };
}
