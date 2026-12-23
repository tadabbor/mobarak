import { expect, test } from "bun:test";
import { studyChanges, studyHeadings } from "./study-index";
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
