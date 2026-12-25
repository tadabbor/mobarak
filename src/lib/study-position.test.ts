import {test,expect} from "bun:test"
import {readTransition} from "./study-position"

test("a study transition is local to this destination and expires",()=>{
  const position={s:22,a:58,pos:3,offset:-6}
  const raw=JSON.stringify({position,href:"/study?s=22",time:1000})
  expect(readTransition(raw,"/study?s=22",1200)).toEqual(position)
  expect(readTransition(raw,"/study?s=23",1200)).toBeNull()
  expect(readTransition(raw,"/study?s=22",90000)).toBeNull()
  expect(readTransition("bad data","/study?s=22",1200)).toBeNull()
})
