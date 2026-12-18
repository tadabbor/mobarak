import { test, expect } from "bun:test";
import { studyDocument } from "./study-document";
import { getSourceSurahContexts } from "./contexts";
import type { SurahData } from "./quran";

test("all surahs keep every word in order with breaks only at context starts", async () => {
  for (let n = 1; n <= 114; n++) {
    const s: SurahData = await Bun.file(
      "public/data/surah/" + n + ".json",
    ).json();
    const { words, doc } = studyDocument(s);
    const paragraphs = doc.content;
    expect(paragraphs.length).toBe(
      getSourceSurahContexts(n)?.ranges.length || 1,
    );
    expect(
      paragraphs
        .flatMap((p) => p.content.map((w) => words[w.attrs.index]))
        .join(" "),
    ).toBe(
      s.v
        .map(
          (v) =>
            v.w.map((w) => w.t).join(" ") +
            " ﴿" +
            String(v.n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]) +
            "﴾",
        )
        .join(" "),
    );
  }
});
