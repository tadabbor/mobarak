import type { SurahData } from "./quran";
import { getSourceSurahContexts } from "./contexts";

export function studyDocument(s: SurahData) {
  const starts = new Set(
    getSourceSurahContexts(s.n)?.ranges.map((r) => r.from),
  );
  const lines: number[][] = [];
  const words: string[] = [];
  for (const verse of s.v) {
    const number = String(verse.n).replace(
      /\d/g,
      (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)],
    );
    if (!lines.length || starts.has(verse.n)) lines.push([]);
    const line = lines[lines.length - 1];
    for (const word of [...verse.w.map((w) => w.t), "﴿" + number + "﴾"])
      line.push(words.push(word) - 1);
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
