import {expect,test} from "bun:test"
import {logText,snapshot,type Report} from "./diagnostics"
import {reportHandler} from "./problem-report-server"

const url="https://beta.mobarak.app/api/problem-reports"
const origin=new URL(url).origin
const report:Report={...snapshot([],"study"),kind:"save",events:["study storage","reader audio"]}
const request=(input:unknown=report,source=origin,type="application/json")=>new Request(url,{
  method:"POST",headers:{origin:source,"content-type":type,"cookie":"session=private",
    "user-agent":"private","x-forwarded-for":"192.0.2.1","authorization":"private"},
  body:JSON.stringify(input)
})
const receipt=()=>Response.json({number:72,user:"private",html_url:"https://private.test"},{status:201})

test("only the reviewed snapshot and a fixed title reach GitHub, once across concurrent taps",async()=>{
  let calls=0
  let time=1000
  const handle=reportHandler(async(target,init)=>{
    calls++
    expect(target).toBe("https://api.github.com/repos/tadabbor/mobarak/issues")
    expect(init.method).toBe("POST")
    expect(init.redirect).toBe("error")
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer bot")
    expect(JSON.stringify(init)).not.toMatch(/private|192\.0\.2\.1|cookie/i)
    expect(JSON.parse(String(init.body))).toEqual({
      title:"[Mobarak] study / save",body:"~~~text\n"+logText(report)+"\n~~~"
    })
    return receipt()
  },()=>time)
  const results=await Promise.all([handle(request(),"bot"),handle(request(),"bot")])
  for(const res of results){
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({number:72})
    expect(res.headers.get("cache-control")).toBe("no-store")
  }
  expect(calls).toBe(1)
  time+=120001
  expect((await handle(request(),"bot")).status).toBe(201)
  expect(calls).toBe(2)
})

test("reject cross-site, oversize, invalid and unconfigured requests without any outbound call",async()=>{
  let calls=0
  const handle=reportHandler(async()=>{calls++;return receipt()})
  expect((await handle(request())).status).toBe(503)
  expect((await handle(request(report,"https://evil.example"),"bot")).status).toBe(403)
  expect((await handle(request(report,origin,"text/plain"),"bot")).status).toBe(415)
  expect((await handle(request({...report,note:"someone"}),"bot")).status).toBe(400)
  expect((await handle(request({...report,events:["reader audio\n# @someone"]}),"bot")).status).toBe(400)
  const large=new Request(url,{method:"POST",headers:{origin,"content-type":"application/json"},
    body:" ".repeat(2100)+JSON.stringify(report)})
  expect((await handle(large,"bot")).status).toBe(400)
  const native="https://tauri.localhost"
  const options=await handle(new Request(url,{method:"OPTIONS",headers:{origin:native}}))
  expect(options.status).toBe(204)
  expect(options.headers.get("access-control-allow-origin")).toBe(native)
  expect(calls).toBe(0)
})

test("GitHub errors and malformed receipts never expose upstream details or retry automatically",async()=>{
  let count=0
  const handle=reportHandler(async()=>{
    count++
    if(count===1)throw Error("private")
    if(count===2)return Response.json({number:"private"},{status:201})
    return new Response("secret",{status:429})
  })
  for(const status of [502,502,429]){
    const res=await handle(request(),"bot")
    expect(res.status).toBe(status)
    expect(await res.json()).toEqual({})
  }
  expect(count).toBe(3)
})

test("bound the number of different submissions without retaining identity",async()=>{
  let time=0
  const handle=reportHandler(async()=>receipt(),()=>time)
  for(let i=0;i<30;i++){
    time=Math.floor(i/5)*60001
    const events=Array(i%20+1).fill(i<20?"reader audio":"study storage")
    expect((await handle(request({...report,events}),"bot")).status).toBe(201)
    if(i===4)expect((await handle(request(),"bot")).status).toBe(429)
  }
  time+=61000
  expect((await handle(request(),"bot")).status).toBe(429)
  time+=3600000
  expect((await handle(request(),"bot")).status).toBe(201)
})

test("the public origin must match the HTTP host even when Next rewrites request.url",async()=>{
  const handle=reportHandler(async()=>receipt())
  const local="http://localhost:3000/api/problem-reports"
  const from=(origin:string,host:string)=>new Request(local,{method:"POST",
    headers:{origin,host,"content-type":"application/json"},body:JSON.stringify(report)})
  expect((await handle(from(origin,"beta.mobarak.app"),"bot")).status).toBe(201)
  expect((await handle(from("http://127.0.0.1:3000","127.0.0.1:3000"))).status).toBe(503)
  expect((await handle(from("http://localhost:3000","beta.mobarak.app"))).status).toBe(403)
  expect((await handle(from("http://beta.mobarak.app","beta.mobarak.app"))).status).toBe(403)
})

test("an empty event list never reaches GitHub even with a valid category",async()=>{
  let calls=0
  const handle=reportHandler(async()=>{calls++;return receipt()})
  expect((await handle(request({...report,kind:"crash",events:[]}),"bot")).status).toBe(400)
  expect(calls).toBe(0)
})
