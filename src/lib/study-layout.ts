import rows from "./study-layout.json";
import type { SurahData } from "./quran";

type VerseLayout = {
  wordCount: number;
  level?: number | null;
  marks: [number, string][];
  inside?: [number, string][];
};
type WordLayout = {
  level?: number | null;
  before?: string;
  after?: string;
  inside?: string;
};

// Same zero-based sequence as studyDocument, including one marker per ayah.
// A gap such as ': «' belongs on opposite sides of the existing word space.
export function studyLayout(data: SurahData) {
  const verses = rows[data.n - 1] as VerseLayout[] | undefined;
  const layout = new Map<number, WordLayout>();
  let start = 0;
  function at(position: number) {
    const index = start + position - 1;
    const value = layout.get(index) ?? {};
    layout.set(index, value);
    return value;
  }
  for (const verse of data.v) {
    const row = verses?.[verse.n - 1];
    if (row && row.wordCount === verse.w.length) {
      applyRow(row, at);
    }
    start += verse.w.length + 1;
  }
  return layout;
}

function applyRow(row: VerseLayout, at: (position: number) => WordLayout) {
  if (row.level !== undefined) at(1).level = row.level;
  for (const [pos, text] of row.marks) {
    const opening = text.match(/[«‹"']$/u)?.[0];
    if (pos === 0) at(1).before = text;
    else if (pos === row.wordCount) at(pos).after = text;
    else {
      const prefix = opening && text.endsWith(" " + opening) ? opening : "";
      const suffix = text.slice(0, text.length - prefix.length).trimEnd();
      if (suffix) at(pos).after = suffix;
      if (prefix) at(pos + 1).before = prefix;
    }
  }
  for (const [pos, text] of row.inside ?? []) at(pos).inside = text;
}

// Both reader modes use one-based coordinates, even on partial pages.
const readerRows = new WeakMap<VerseLayout, Map<number, WordLayout>>();
export function readerMarks(s: number, a: number, pos: number) {
  const row = rows[s - 1]?.[a - 1] as VerseLayout | undefined;
  if (!row) return;
  let marks = readerRows.get(row);
  if (!marks) {
    const words = new Map<number, WordLayout>();
    applyRow(row, position => {
      const word = words.get(position) ?? {};
      words.set(position, word);
      return word;
    });
    readerRows.set(row, words);
    marks = words;
  }
  return marks.get(pos);
}
