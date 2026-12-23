import type { JSONContent } from "@tiptap/core";

export type StudyHeading = {
  block: number;
  level: number;
  title: string;
  parents: number[];
};

// Block indexes survive reloading a serialized notebook. Resolve editor positions
// from the live document only when navigating.
export function studyHeadings(doc: JSONContent) {
  const rows: StudyHeading[] = [];
  const path: StudyHeading[] = [];
  doc.content?.forEach((node, block) => {
    if (node.type !== "heading") return;
    const level = Number(node.attrs?.level ?? 1);
    while (path.length && path[path.length - 1].level >= level) path.pop();
    const title = node.content?.map(c => c.text ?? "").join("").trim() ?? "";
    const row = { block, level, title, parents: path.map(h => h.block) };
    rows.push(row);
    path.push(row);
  });
  return rows;
}

// Count contributions still present, so typing, undo, reload and file imports
// have the same semantics. A highlighted passage counts once across its words.
export function studyChanges(doc: JSONContent) {
  let total = 0;
  function visit(node: JSONContent, inItem = false) {
    if (node.type === "heading" || node.type === "studyNote") {
      total++;
      return;
    }
    const item = node.type === "listItem";
    if (item) total++;
    if (node.type === "paragraph") {
      let previous = "";
      let written = false;
      for (const child of node.content ?? []) {
        if (child.type === "text" && child.text?.trim()) written = true;
        if (child.type !== "verseWord") {
          previous = "";
          continue;
        }
        if (child.attrs?.note?.trim()) total++;
        const style = child.marks?.map(m => m.attrs?.color ?? m.type).join("/") ?? "";
        if (style && style !== previous) total++;
        previous = style;
      }
      if (!inItem && (written || node.attrs?.level)) total++;
      return;
    }
    node.content?.forEach(child => visit(child, inItem || item));
  }
  visit(doc);
  return total;
}
