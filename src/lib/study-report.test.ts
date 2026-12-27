import { expect, test } from "bun:test";
import { wordReport } from "./study-report";

test("Word uses the RTL start edge for headings, verses and indented notes", async () => {
  const file = wordReport([
    { level: 1, runs: [{ text: "فاتحه" }] },
    { quran: true, runs: [{ text: "الحمد" }] },
    { note: true, indent: 1, runs: [{ text: "یادداشت" }] },
  ]);
  // The DOCX writer stores XML parts uncompressed.
  const xml = await file.text();
  const paragraphs = xml.match(/<w:p>.*?<\/w:p>/g) ?? [];
  expect(paragraphs).toHaveLength(3);
  for (const paragraph of paragraphs) {
    expect(paragraph).toContain("<w:bidi/>");
    expect(paragraph).toContain('<w:jc w:val="start"/>');
    expect(paragraph).toContain("<w:rtl/>");
  }
  expect(paragraphs[1]).toContain('w:bidi="ar-SA"');
  expect(paragraphs[2]).toContain('w:bidi="fa-IR"');
  expect(paragraphs[2]).toContain('<w:ind w:right="300"/>');
});
