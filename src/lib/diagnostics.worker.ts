// A blocked UI cannot write its own log. Save one coarse marker after six
// unanswered checks. A normal recovery removes it and the page logs duration.
// Never put a URL, text, sensor sample, unique ID or exact time in this store.
export {}
let area:"reader"|"study"|null=null
let missed=0, marked=false, last=performance.now()
const open=indexedDB.open("mobarak-responsiveness",1)
open.onupgradeneeded=()=>open.result.createObjectStore("signals")
let db:IDBDatabase|undefined
function store(){
  return db?.transaction("signals","readwrite").objectStore("signals")
}
const day=()=>Math.floor(Date.now()/86_400_000)
open.onsuccess=()=>{
  db=open.result
  const entries=store()!
  const old=entries.get("pending")
  old.onsuccess=()=>{
    const value=old.result
    if(Number.isInteger(value?.day)&&value.day<=day()&&value.day>day()-7&&
      (value.area==="reader"||value.area==="study")){
      self.postMessage({code:"possible-freeze",area:value.area,day:value.day})
    }
  }
  entries.delete("pending")
}
self.onmessage=({data})=>{
  area=data==="reader"||data==="study"?data:null
  missed=0
  last=performance.now()
  if(marked||data==="clear")store()?.delete("pending")
  marked=false
}
setInterval(()=>{
  const now=performance.now()
  // If the worker was suspended too, the OS may simply have gone to sleep.
  if(now-last>4000)missed=0
  last=now
  if(area&&db&&!marked&&++missed>=6){
    store()?.put({area,day:day()},"pending")
    marked=true
  }
},2000)
