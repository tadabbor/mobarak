import {test, expect} from "bun:test";
import {readerMarks, studyLayout} from "./study-layout";
import type {SurahData} from "./quran";

test("the notebook overlay aligns with every source word and leaves markers alone", async () => {
  let symbols = 0, paragraphs = 0, inside = 0, verses = 0;
  for (let n = 1; n <= 114; n++) {
    const data: SurahData = await Bun.file(`public/data/surah/${n}.json`).json();
    const original = JSON.stringify(data);
    const layout = studyLayout(data);
    let offset = 0;
    for (const verse of data.v) {
      verses++;
      for (const [i,word] of verse.w.entries()) {
        const part = layout.get(offset++);
        expect(readerMarks(n,verse.n,i+1)).toEqual(part);
        if (!part) continue;
        if (part.level !== undefined) {
          expect(i).toBe(0);
          paragraphs++;
        }
        if(part.inside) {
          expect(word.wa).toBe(true);
          inside++;
        }
        symbols += [part.before, part.after, part.inside].join("").replaceAll(" ", "").length;
      }
      expect(layout.has(offset++)).toBe(false);
    }
    expect(JSON.stringify(data)).toEqual(original);
  }
  expect({verses, paragraphs, symbols, inside}).toEqual({verses:6236, paragraphs:1159, symbols:20239, inside:5});
});

test("split speech punctuation across adjacent atoms without drifting after a mismatch", async () => {
  const data: SurahData = await Bun.file("public/data/surah/2.json").json();
  const verse = data.v[7];
  const layout = studyLayout({...data, v:[verse]});
  expect(layout.get(3)?.after).toBe(":");
  expect(layout.get(4)?.before).toBe("«");
  expect(studyLayout({...data,v:[{...verse,w:verse.w.slice(1)}]}).size).toBe(0);
});
