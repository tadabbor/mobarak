import {expect,test} from "bun:test"
import {cleanEvents, parseReport, snapshot, logText, problemCode, shakeDetector, stallCode, MAX_EVENTS} from "./diagnostics"

test("free text, custom error fields and corrupt storage never reach the support log",()=>{
  const secret="note@private.test?s=42"
  const error=Object.assign(new TypeError(secret),{name:secret,stack:secret})
  expect(problemCode(error)).toBe("type-error")
  expect(problemCode({name:secret,message:secret})).toBe("exception")
  const events=cleanEvents([
    {code:"type-error",area:"study",day:99,details:secret},
    {code:secret,area:"reader",day:99},
    {code:"audio",area:secret,day:99},
    {code:"script",area:"reader",day:93},
    {code:"script",area:"reader",day:101},
    null
  ],100)
  expect(events).toEqual([{code:"type-error",area:"study",day:99}])
  const text=logText(snapshot(events,"study",100))
  expect(text).not.toContain(secret)
  expect(text).not.toContain("99\n")
  expect(cleanEvents({},100)).toEqual([])
})

test("the public snapshot contains only allowlisted data even with a full buffer",()=>{
  const entries=cleanEvents(Array(100).fill({code:"possible-freeze",area:"reader",day:9}),9)
  const report=snapshot(entries,"reader",9)
  expect(report.events).toHaveLength(MAX_EVENTS)
  expect(report.kind).toBe("freeze")
  expect(parseReport(JSON.parse(JSON.stringify(report)))).toEqual(report)
  expect(JSON.stringify(report)).not.toContain("day")
  for(const invalid of [{area:"note"},{kind:"@someone"},{title:"secret"},{release:"unknown"},
    {build:"79bcdfea\n"},{events:["reader audio\n@user"]},{events:[{}]},
    {events:[...report.events,"study render"]},{events:[],kind:""}]){
    expect(parseReport({...report,...invalid})).toBeNull()
  }
  expect(parseReport({...report,events:[]})).toBeNull()
  for(const kind of ["other","crash","content","search","download","sync","navigation"]){
    expect(parseReport({...report,events:[],kind})).toBeNull()
    expect(parseReport({...report,kind})?.kind).toBe(kind)
  }
})

test("stalls use duration bands, and a shake requires separate impulses and a cooldown",()=>{
  expect(stallCode(3999)).toBeNull()
  expect(stallCode(5000)).toBe("stall-4s")
  expect(stallCode(15000)).toBe("stall-10s")
  expect(stallCode(60000)).toBe("stall-30s")
  const shake=shakeDetector()
  expect(shake(0,20)).toBe(false)
  expect(shake(20,20)).toBe(false)
  expect(shake(40,20)).toBe(false)
  expect(shake(2000,20)).toBe(false)
  expect(shake(2300,20)).toBe(false)
  expect(shake(2600,20)).toBe(true)
  for(const time of [2900,3200,3500])expect(shake(time,20)).toBe(false)
})
