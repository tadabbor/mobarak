import {notesOn} from "./study-notes";
import type { JSONContent } from "@tiptap/core";
import type { SurahData } from "./quran";

// The file refers to the locked words by index. The receiver supplies the
// Quran text and checks both the verse boundaries and the editor schema.
const format = "mobarak.study";
const version = 1;
export const maxStudyBytes = 10_000_000;
export const studyKey = (n: number) => "mushaf.study.document.v1." + n;
export const modifiedKey = (n: number) => studyKey(n) + ".modified";
export const previousKey = (n: number) => studyKey(n) + ".previous";

type Source = Pick<SurahData, "n" | "v">;
type StudyFile = {
  format: typeof format;
  version: typeof version;
  surah: number;
  wordsPerVerse: number[];
  exportedAt: string;
  document: JSONContent;
};

export function studyFile(source: Source, document: JSONContent): StudyFile {
  return {
    format, version, surah: source.n,
    wordsPerVerse: source.v.map(v => v.w.length),
    exportedAt: new Date().toISOString(),
    document,
  };
}

function requireValid(value: unknown): asserts value {
  if (!value) throw new Error("Invalid study file");
}

export function readStudyFile(raw: string): StudyFile {
  const file = JSON.parse(raw);
  requireValid(file?.format === format && file.version === version);
  requireValid(Number.isInteger(file.surah) && file.surah >= 1 && file.surah <= 114);
  requireValid(typeof file.exportedAt === "string" && Number.isFinite(Date.parse(file.exportedAt)));
  requireValid(Array.isArray(file.wordsPerVerse) && file.wordsPerVerse.length <= 286);
  requireValid(file.document?.type === "doc");
  return file;
}

export function studySummary(doc: JSONContent) {
  let headings = 0, notes = 0;
  let first = "";
  function visit(node: JSONContent) {
    if (node.type === "heading") headings++;
    if (node.type === "studyNote") notes++;
    if (node.type === "verseWord") notes+=notesOn(node.attrs).length;
    if (!first && node.type === "heading")
      first = node.content?.map(c => c.text ?? "").join("").trim().slice(0, 80) ?? "";
    node.content?.forEach(visit);
  }
  visit(doc);
  return {headings, notes, first};
}

function smallInteger(value: unknown, min: number, max: number) {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

// Reject unsafe or malformed attributes before giving external JSON to the
// editor. ProseMirror checks structure but permits arbitrary attribute values.
export function checkStudyFile(file: StudyFile, source: Source) {
  requireValid(file.surah === source.n && file.wordsPerVerse.length === source.v.length);
  requireValid(source.v.every((v, i) => file.wordsPerVerse[i] === v.w.length));
  const total = source.v.reduce((n, v) => n + v.w.length + 1, 0);
  let index = 0, count = 0;
  function visit(node: JSONContent, depth: number) {
    requireValid(depth <= 64 && ++count <= 100_000 && node && typeof node.type === "string");
    requireValid(node.content === undefined || Array.isArray(node.content));
    requireValid(!node.marks || (Array.isArray(node.marks) && node.marks.every(mark =>
      typeof mark?.type === "string" && (mark.type === "studyTint"
        ? ["gold","mint","blue","rose"].includes(mark.attrs?.color) : !mark.attrs))));
    if (node.type === "text") requireValid(typeof node.text === "string" && !node.content);
    else requireValid(node.text === undefined);
    const attrs = node.attrs ?? {};
    requireValid(typeof attrs === "object" && !Array.isArray(attrs));
    for (const [key, value] of Object.entries(attrs)) {
      switch (key) {
        case "level": requireValid(smallInteger(value, node.type === "heading" ? 1 : 0, node.type === "heading" ? 6 : 8)); break;
        case "folded": requireValid(typeof value === "boolean"); break;
        case "start": requireValid(smallInteger(value, 0, 1_000_000)); break;
        case "rowspan": case "colspan": requireValid(smallInteger(value, 1, 1000)); break;
        case "colwidth": requireValid(value === null || (Array.isArray(value) && value.length <= 1000 && value.every(n => smallInteger(n, 0, 10000)))); break;
        case "sequence": requireValid(value === null || value === "restart" || value === "continue"); break;
        case "index": requireValid(node.type === "verseWord"); break;
        case "verseInsertion":
          requireValid(node.type === "heading" && (value === null || value === "before" || value === "after" || value === "split"));
          break;
        case "moreNotes": {
          requireValid(node.type==="verseWord");
          if(value===null)break;
          requireValid(typeof attrs.note==="string" && attrs.note.trim().length>0 && Array.isArray(value));
          const ends=new Set([attrs.noteEnd??index]);
          for(const other of value){
            requireValid(other && typeof other.text==="string" && other.text.trim().length>0 &&
              smallInteger(other.last,index,total-1) && !ends.has(other.last));
            ends.add(other.last);
          }
          break;
        }
        case "noteEnd":
          requireValid(node.type === "verseWord" && (value === null ||
            (typeof attrs.note === "string" && attrs.note.trim().length > 0 && smallInteger(value, index, total - 1))));
          break;
        case "note": requireValid(node.type === "verseWord" && (value === null || typeof value === "string")); break;
        default: requireValid(value === null || typeof value === "string" || typeof value === "boolean");
      }
    }
    if (node.type === "verseWord") requireValid(attrs.index === index++ && !node.content);
    node.content?.forEach(child => visit(child, depth + 1));
  }
  visit(file.document, 0);
  requireValid(index === total);
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export function installStudy(store: Store, n: number, expected: string | null, incoming: string) {
  const key = studyKey(n), backup = previousKey(n);
  if (store.getItem(key) !== expected) return false;
  // Do not touch the live copy unless its recovery copy fits on the device.
  const previous = store.getItem(backup);
  if (expected !== null) store.setItem(backup, expected);
  try {
    store.setItem(key, incoming);
  } catch (error) {
    if (expected !== null) {
      if (previous === null) store.removeItem(backup);
      else store.setItem(backup, previous);
    }
    throw error;
  }
  return true;
}
