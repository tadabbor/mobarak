import type { SurahData, Word } from "./quran";
import { getSourceSurahContexts } from "./contexts";

export function studyDocument(s: SurahData) {
  const starts = new Set(
    getSourceSurahContexts(s.n)?.ranges.map((r) => r.from),
  );
  const lines: number[][] = [];
  const words: { ayah: number; word?: Word }[] = [];
  for (const verse of s.v) {
    if (!lines.length || starts.has(verse.n)) lines.push([]);
    const line = lines[lines.length - 1];
    for (const word of verse.w)
      line.push(words.push({ ayah: verse.n, word }) - 1);
    line.push(words.push({ ayah: verse.n }) - 1);
  }
  return {
    words,
    doc: {
      type: "doc",
      content: lines.map((line) => ({
        type: "paragraph",
        content: line.map((index) => ({ type: "verseWord", attrs: { index } })),
      })),
    },
  };
}
