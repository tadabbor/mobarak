import { expect, test } from "bun:test";
import { studyChanges, studyHeadings, studyEntries } from "./study-index";
import type { JSONContent } from "@tiptap/core";

const text = (value:string) => ({type:"text", text:value});
const heading = (level:number, value:string) => ({type:"heading",attrs:{level},content:[text(value)]});
const word = (note="",color="") => ({type:"verseWord",attrs:{note},
  marks:color?[{type:"studyTint",attrs:{color}}]:[]});
const p = (...content:JSONContent[]) => ({type:"paragraph",content});

test("badges count stored contributions, ignoring empty lines, repeats of typing and folding",()=>{
  expect(studyChanges({content:[p(),p(word(),word())]})).toBe(0);
  const doc = {content:[heading(1,"فصل"),p(text("شرح")),p(word("اول"),word())]};
  expect(studyChanges(doc)).toBe(3);
  doc.content[2]=p(word("ویرایش یادداشت"),word());
  expect(studyChanges(JSON.parse(JSON.stringify(doc)))).toBe(3);
  doc.content[2]=p(word(),word());
  expect(studyChanges(doc)).toBe(2);
});
test("a run, list item or legacy note counts once, including after import",()=>{
  const marked = word("","mint");
  expect(studyChanges({content:[p(marked,marked,word(),marked,word("یادداشت","mint"))]})).toBe(3);
  expect(studyChanges({content:[{type:"studyNote",content:[p(text("الف"))]},
    {type:"listItem",content:[p(text("ب"))]}]})).toBe(2);
});
test("nested heading navigation preserves block indexes and closes the previous branch",()=>{
  const rows = studyHeadings({content:[p(),heading(1,"یک"),p(),heading(2,"دو"),
    heading(3,"سه"),heading(2,"دو"),heading(1,"بعدی")]});
  expect(rows.map(r=>[r.block,r.parents])).toEqual([[1,[]],[3,[1]],[4,[1,3]],[5,[1]],[6,[]]]);
});

test("the total matches the ordered index even when a note overlaps a marked phrase",()=>{
  const marked=(index:number,note:string)=>({...word(note,"mint"),attrs:{index,note}});
  const doc={content:[heading(1,"عنوان"),p(text("شرح")),
    {type:"orderedList",content:[{type:"listItem",content:[p(marked(0,""),marked(1,"یادداشت"))]}]},
    heading(2,"عنوان")]};
  const rows=studyEntries(doc);
  expect(studyChanges(doc)).toBe(6);
  expect(rows.map(r=>r.kind)).toEqual(["heading","writing","list","highlight","note","heading"]);
  expect(rows[3]).toMatchObject({index:0,last:1,path:[2,0,0]});
  expect(rows[4]).toMatchObject({text:"یادداشت",index:1});
  expect(rows[5].path).toEqual([3]);
});

test("indentation, bold runs and old block notes all have a destination",()=>{
  const bold={type:"verseWord",attrs:{index:0},marks:[{type:"bold"}]};
  const rows=studyEntries({content:[{...p(bold),attrs:{level:1}},
    {type:"studyNote",content:[p(text("قدیمی"))]}]});
  expect(rows.map(r=>[r.kind,r.path])).toEqual([["indent",[0]],["bold",[0]],["blockNote",[1]]]);
});

test("a note stays one entry across a paragraph break and keeps both endpoints",()=>{
  const token=(index:number)=>({...word(),attrs:{index}});
  const doc={content:[p({...token(0),attrs:{index:0,note:"شرح",noteEnd:2}}),p(token(1),token(2))]};
  const entries=studyEntries(doc);
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({kind:"note",index:0,last:2,text:"شرح"});
});
