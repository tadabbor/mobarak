import {test,expect} from "bun:test";
import {privateProject,mergeStudy,gitStudy,repository} from "./study-github";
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

test("creation initializes a private repository without notebook data",()=>{
  expect(privateProject(" my-study ")).toEqual({name:"my-study",private:true,auto_init:true});
  for(const name of ["", "..", "owner/name","a?b"])expect(()=>privateProject(name)).toThrow();
});
