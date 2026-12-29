// node scripts/import-study-layout.mjs path/to/quran-punctuation.json
// Only the two display layers and their alignment checks ship with the notebook.
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const read = file => JSON.parse(readFileSync(file, "utf8"));
const { surahs, version } = read(process.argv[2]);
assert.equal(version, 1);
const result = [];
for (let s = 1; s <= 114; s++) {
  const { paragraphs, ayahs } = surahs[s];
  const { v } = read(`public/data/surah/${s}.json`);
  assert.equal(v.length, Object.keys(ayahs).length);
  let next = 1;
  const levels = new Map();
  for (const { fromAyah, toAyah, level } of paragraphs) {
    assert.equal(fromAyah, next);
    assert.ok(toAyah >= fromAyah && [null, 0, 1, 2].includes(level));
    levels.set(fromAyah, level);
    next = toAyah + 1;
  }
  assert.equal(next, v.length + 1);
  result.push(v.map(({ n, w }) => {
    const { wordCount, marks } = ayahs[n];
    assert.equal(w.length, wordCount, `Word count at ${s}/${n}`);
    const row = { wordCount, level: levels.get(n), marks: [] };
    for (const { afterWord, insideWord, afterLetter, insert } of marks) {
      assert.match(insert, /^[.،؛:«»؟! '"‹›-]+$/u);
      if (insideWord !== undefined) {
        assert.ok(afterLetter === 1 && w[insideWord - 1].wa);
        (row.inside ??= []).push([insideWord, insert]);
      } else {
        assert.ok(Number.isInteger(afterWord) && afterWord >= 0 && afterWord <= wordCount);
        row.marks.push([afterWord, insert]);
      }
    }
    return row;
  }));
}
writeFileSync("src/lib/study-layout.json", "[\n" + result.map(s =>
  "[\n" + s.map(v => JSON.stringify(v)).join(",\n") + "\n]"
).join(",\n") + "\n]\n");
