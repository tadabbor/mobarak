import {NextRequest,NextResponse} from "next/server";
import {randomBytes,createHash,createCipheriv,createDecipheriv} from "node:crypto";
import {gitStudy,studyRepositories} from "@/lib/study-github";
import {readStudyFile} from "@/lib/study-transfer";

const path="/api/study/github";
const flow="__Host-mobarak-flow",session="__Host-mobarak-study";
const options={secure:true,httpOnly:true,sameSite:"lax" as const,path:"/"};
const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers});
const id=process.env.MOBARAK_GITHUB_APP_CLIENT_ID;
const secret=process.env.MOBARAK_GITHUB_APP_CLIENT_SECRET;
const origin=process.env.MOBARAK_GITHUB_ORIGIN || "https://beta.mobarak.app";
const slug=process.env.MOBARAK_GITHUB_APP_SLUG;
const configured=slug && /^[a-z0-9-]+$/.test(slug);
const callback=origin+path;
const random=()=>randomBytes(32).toString("base64url");
function key(){
  return createHash("sha256").update("mobarak-study-app-v2:"+secret).digest();
}
function seal(value:object,purpose:string){
  const iv=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",key(),iv);
  cipher.setAAD(Buffer.from(purpose));
  const data=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]).toString("base64url");
}
function open(req:NextRequest,purpose:string){
  try{
    const bytes=Buffer.from(req.cookies.get(purpose)?.value||"","base64url");
    const cipher=createDecipheriv("aes-256-gcm",key(),bytes.subarray(0,12));
    cipher.setAAD(Buffer.from(purpose));
    cipher.setAuthTag(bytes.subarray(12,28));
    const data=JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString());
    return data.expires>Date.now()?data:null;
  }catch{return null}
}
const valid=(n:number)=>Number.isInteger(n)&&n>=1&&n<=114;
const redirect=(url:string)=>NextResponse.redirect(url,{status:303,headers});

export async function GET(req:NextRequest){
  if(!configured || !id || !secret || req.nextUrl.origin!==origin)return json({error:"gitUnavailable"},503);
  const query=req.nextUrl.searchParams;
  if(query.has("start")){
    const n=Number(query.get("start"));
    if(!valid(n))return json({},400);
    const state=random(),verifier=random();
    const args=new URLSearchParams({client_id:id,redirect_uri:callback,state,
      code_challenge_method:"S256",code_challenge:createHash("sha256").update(verifier).digest("base64url")});
    const response=redirect("https://github.com/login/oauth/authorize?"+args);
    response.cookies.set(flow,seal({n,state,verifier,expires:Date.now()+600000},flow),{...options,maxAge:600});
    return response;
  }
  const auth=open(req,flow);
  const back=(ok:boolean)=>{
    const res=redirect(origin+"/study?s="+(auth?.n||1)+(ok?"#github":"#github-error"));
    res.cookies.set(flow,"",{...options,maxAge:0});
    return res;
  };
  const code=query.get("code");
  if(!auth || !code || query.get("state")!==auth.state)return back(false);
  try{
    const exchange=await fetch("https://github.com/login/oauth/access_token",{
      method:"POST",cache:"no-store",redirect:"error",headers:{Accept:"application/json"},
      body:new URLSearchParams({client_id:id,client_secret:secret,code,redirect_uri:callback,code_verifier:auth.verifier})
    });
    const {access_token:token,expires_in}=await exchange.json();
    const maxAge=Math.min(28800,Number(expires_in??28800))-60;
    if(!exchange.ok || !token || !Number.isInteger(maxAge) || maxAge<=0)return back(false);
    const user=await fetch("https://api.github.com/user",{cache:"no-store",redirect:"error",headers:{Authorization:"Bearer "+token}});
    if(!user.ok)return back(false);
    const {login,id:userId}=await user.json();
    if(!login || !Number.isSafeInteger(userId))return back(false);
    const response=back(true);
    response.cookies.set(session,seal({login,userId,token,expires:Date.now()+maxAge*1000},session),{...options,maxAge});
    return response;
  }catch{return back(false)}
}

export async function POST(req:NextRequest){
  if(req.headers.get("origin")!==origin || req.nextUrl.origin!==origin || req.headers.get("content-type")!=="application/json")
    return json({},403);
  if(!configured || !id || !secret)return json({error:"gitUnavailable"},503);
  const auth=open(req,session);
  try{
    const {action,n,repo,branch,sha,raw,isPrivate}=await req.json();
    if(action==="status")return json({login:auth?.login||""});
    if(action==="logout"){
      const res=json({});
      res.cookies.set(session,"",{...options,maxAge:0});
      return res;
    }
    if(!auth)return json({error:"gitLogin"},401);
    const access=await studyRepositories(auth.token,auth.userId);
    if(action==="prepare"){
      if(access.all || access.repos.length)return json({created:false});
      const result=await fetch("https://api.github.com/user/repos",{
        method:"POST",cache:"no-store",redirect:"error",
        headers:{Authorization:"Bearer "+auth.token,Accept:"application/vnd.github+json","Content-Type":"application/json"},
        body:JSON.stringify({name:"mobarak-study",private:true,auto_init:true})
      });
      if(!result.ok)return json({created:false});
      const created=await result.json();
      return json({created:created.private===true && created.owner?.id===auth.userId});
    }
    if(action==="list")return json({repos:access.repos,all:access.all,
      manage:access.installation?"https://github.com/settings/installations/"+access.installation:
        "https://github.com/apps/"+slug+"/installations/new"});
    if(!access.repos.includes(repo))return json({error:"gitAccess"},403);
    if(!valid(n))return json({},400);
    const api=gitStudy(repo,auth.token,n);
    if(action==="inspect")return json(await api.inspect());
    if(action==="history")return json(await api.history(branch));
    if(action==="revision")return json(await api.revision(sha));
    if(action==="blob")return json(await api.blob(sha));
    if(action==="push" && readStudyFile(raw).surah===n){
      const current=await api.inspect();
      if(current.private!==isPrivate || current.branch!==branch || current.sha!==sha)return json({error:"gitRace"},409);
      return json(await api.push(branch,sha,raw));
    }
    return json({},400);
  }catch(e){
    const message=e instanceof Error?e.message:"";
    return json({error:/^(git\w+|importError|studyTooLarge)$/.test(message)?message:"gitFail"},400);
  }
}
