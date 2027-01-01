import {expect,test} from "bun:test"
import {cleanEvents, issueUrl, logText, problemCode, shakeDetector, stallCode, MAX_EVENTS} from "./diagnostics"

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
  const text=logText(events,100)
  expect(text).not.toContain(secret)
  expect(text).not.toContain("99\n")
  expect(cleanEvents({},100)).toEqual([])
})

test("one GitHub draft includes the exact bounded text even with a full buffer",()=>{
  const entries=cleanEvents(Array(100).fill({code:"possible-freeze",area:"reader",day:9}),9)
  expect(entries).toHaveLength(MAX_EVENTS)
  const text=logText(entries,9)
  const draft=new URL(issueUrl(text))
  expect(draft.pathname).toBe("/tadabbor/mobarak/issues/new")
  expect(draft.searchParams.get("body")).toContain(text)
  expect(draft.href.length).toBeLessThan(2000)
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
