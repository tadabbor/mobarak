import {test,expect} from "bun:test";
import {studyRepositories,mergeStudy,gitStudy,repository} from "./study-github";
import {studyKeyAction} from "./study-shortcuts";

const doc=(first:string|null=null,second:string|null=null)=>({
  type:"doc",content:[{type:"paragraph",content:[first,second].map((note,index)=>({
    type:"verseWord",attrs:{index,note,noteEnd:null,moreNotes:null}
  }))}]
});
test("merge independent anchored notes and honor intentional deletions",()=>{
  expect(mergeStudy(doc(),doc("الف"),doc(null,"ب"))).toEqual(doc("الف","ب"));
  expect(mergeStudy(doc("الف"),doc(),doc("الف","ب"))).toEqual(doc(null,"ب"));
  expect(()=>mergeStudy(doc(),doc("الف"),doc("ب"))).toThrow("gitConflict");
});
test("separate files per surah, GitHub only",()=>{
  expect(repository("https://github.com/test/my-study.git")).toBe("test/my-study");
  expect(gitStudy("test/my-study","",22).path).toBe("mobarak/022.json");
  for(const bad of ["https://other.example/u/p","u/..","u/r?token","u/r/extra"])
    expect(()=>repository(bad)).toThrow();
});
test("Persian keyboard and Word shortcuts use physical keys",()=>{
  const action=(code:string,shiftKey=false)=>studyKeyAction({code,ctrlKey:true,shiftKey,getModifierState:()=>false} as unknown as KeyboardEvent);
  expect(action("KeyL",true)).toBe("bullet");
  expect(action("Digit7",true)).toBe("ordered");
  expect(action("KeyM",true)).toBe("shallower");
  expect(action("KeyM")).toBe("deeper");
});

test("only selected repositories on the signed-in personal account",async()=>{
  const original=globalThis.fetch;
  const app={id:42,account:{id:7,type:"User"},repository_selection:"selected",suspended_at:null as string|null};
  try{
    globalThis.fetch=(async (url:RequestInfo|URL)=>{
      if(String(url).includes("/installations?"))return Response.json({installations:[app]});
      expect(String(url)).toContain("/user/installations/42/repositories?");
      return Response.json({repositories:[{owner:{id:7},full_name:"me/notes"},{owner:{id:9},full_name:"other/notes"}]});
    }) as typeof fetch;
    expect((await studyRepositories("mock",7)).repos).toEqual(["me/notes"]);
    expect((await studyRepositories("mock",9)).repos).toEqual([]);
    app.repository_selection="all";
    expect((await studyRepositories("mock",7)).repos).toEqual([]);
    app.suspended_at="today";
    expect((await studyRepositories("mock",7)).installation).toBeNull();
  }finally{globalThis.fetch=original}
});
