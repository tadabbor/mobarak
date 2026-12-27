import { expect, test } from "bun:test";
import type { JSONContent } from "@tiptap/core";
import {
  checkStudyFile, installStudy, previousKey, readStudyFile, studyFile, studyKey, studySummary,
} from "./study-transfer";
import source from "../../public/data/surah/112.json";
import type { SurahData } from "./quran";

const surah: SurahData = { ...source, ri: source.ri as unknown as SurahData["ri"] };
const words = surah.v.reduce((total, verse) => total + verse.w.length + 1, 0);
const text = (value:string) => ({type:"text", text:value});
const sample:JSONContent = {
  type:"doc", content:[
    {type:"heading", attrs:{level:1,folded:false},content:[text("توحید")]},
    {type:"paragraph",attrs:{level:0},content:[text("توضیح")]},
    {type:"orderedList",attrs:{start:1,type:null},content:[{type:"listItem",content:[
      {type:"paragraph",content:Array.from({length:words},(_,index)=>({
        type:"verseWord",attrs:{index,note:index===2?"یادداشت روی واژه":null}
      }))},
    ]}]},
    {type:"studyNote",attrs:{folded:true},content:[{type:"paragraph",content:[text("یادداشت قبلی")]}]},
  ]
};

function memory() {
  const values = new Map<string,string>();
  return {
    getItem:(k:string)=>values.get(k)??null,
    setItem:(k:string,v:string)=>{values.set(k,v)},
    removeItem:(k:string)=>{values.delete(k)},
  };
}

test("single-surah export preserves ordered lists, writing, headings and both note formats",()=>{
  const file=readStudyFile(JSON.stringify(studyFile(surah,sample)));
  checkStudyFile(file,surah);
  expect(file.document).toEqual(sample);
  expect(studySummary(file.document)).toEqual({headings:1,notes:2,first:"توحید"});
  expect(JSON.stringify(file)).not.toContain(surah.v[0].w[0].t);
});

test("reject unrelated files, unsupported versions and incompatible verse boundaries",()=>{
  const file=studyFile(surah,sample);
  for(const raw of ["{","null","{}",JSON.stringify({...file,version:2}),JSON.stringify({...file,surah:115})])
    expect(()=>readStudyFile(raw)).toThrow();
  expect(()=>checkStudyFile(file,{...surah,n:1})).toThrow();
  expect(()=>checkStudyFile({...file,wordsPerVerse:[3,3,4,5]},surah)).toThrow();
});

test("no missing, duplicated or rearranged words and no non-text notes",()=>{
  for(const change of ["remove","duplicate","reverse","badNote"]){
    const file=studyFile(surah,structuredClone(sample));
    const tokens=file.document.content![2].content![0].content![0].content!;
    if(change==="remove")tokens.pop();
    if(change==="duplicate")tokens.push(tokens[0]);
    if(change==="reverse")tokens.reverse();
    if(change==="badNote")tokens[0].attrs!.note=["invalid"];
    expect(()=>checkStudyFile(file,surah)).toThrow();
  }
});

test("import only changes the target, supports recovery and detects stale previews",()=>{
  const store=memory();
  store.setItem(studyKey(22),"untouched");
  expect(installStudy(store,112,null,"one")).toBe(true);
  expect(installStudy(store,112,null,"stale")).toBe(false);
  expect(installStudy(store,112,"one","two")).toBe(true);
  expect(store.getItem(previousKey(112))).toBe("one");
  expect(installStudy(store,112,"two",store.getItem(previousKey(112))!)).toBe(true);
  expect(store.getItem(studyKey(112))).toBe("one");
  expect(store.getItem(previousKey(112))).toBe("two");
  expect(store.getItem(studyKey(22))).toBe("untouched");
});

test("quota failure preserves the original and the prior recovery copy",()=>{
  for(const failure of [previousKey(112),studyKey(112)]) {
    const store=memory();
    store.setItem(studyKey(112),"now");
    store.setItem(previousKey(112),"then");
    const limited={...store,setItem(k:string,v:string){
      if(k===failure)throw new Error("quota");
      store.setItem(k,v);
    }};
    expect(()=>installStudy(limited,112,"now","new")).toThrow();
    expect(store.getItem(studyKey(112))).toBe("now");
    expect(store.getItem(previousKey(112))).toBe("then");
  }
});

test("study tints and explicit list restarts survive transfer",()=>{
  const file=studyFile(surah,structuredClone(sample));
  const item=file.document.content![2].content![0];
  item.attrs={sequence:"restart"};
  const first=item.content![0].content![0];
  first.marks=[{type:"studyTint",attrs:{color:"mint"}}];
  checkStudyFile(readStudyFile(JSON.stringify(file)),surah);
  first.marks[0].attrs={color:"bad"};
  expect(()=>checkStudyFile(file,surah)).toThrow();
});

test("range notes round trip and their endpoints must belong to this surah",()=>{
  const file=studyFile(surah,structuredClone(sample));
  const tokens=file.document.content![2].content![0].content![0].content!;
  const attrs=tokens[2].attrs!;
  attrs.noteEnd=words-2;
  const restored=readStudyFile(JSON.stringify(file));
  checkStudyFile(restored,surah);
  expect(restored.document).toEqual(file.document);
  expect(studySummary(restored.document).notes).toBe(2);
  for(const end of [1,words,3.5,"4",true]){
    attrs.noteEnd=end;
    expect(()=>checkStudyFile(file,surah)).toThrow();
  }
  attrs.noteEnd=5;
  attrs.note=null;
  expect(()=>checkStudyFile(file,surah)).toThrow();
});

test("preserve overlapping notes and reject invalid or duplicate anchors",()=>{
  const file=studyFile(surah,structuredClone(sample));
  const attrs=file.document.content![2].content![0].content![0].content![2].attrs!;
  attrs.noteEnd=5;
  attrs.moreNotes=[{last:3,text:"شرح کوتاه"},{last:7,text:"شرح بلند"}];
  const restored=readStudyFile(JSON.stringify(file));
  checkStudyFile(restored,surah);
  expect(studySummary(restored.document).notes).toBe(4);
  for(const item of [{last:5,text:"other"},{last:1,text:"other"},{last:words,text:"other"},{last:3,text:[]}]) {
    attrs.moreNotes=[item];
    expect(()=>checkStudyFile(file,surah)).toThrow();
  }
});
