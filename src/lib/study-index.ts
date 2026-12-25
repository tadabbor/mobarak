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

export type StudyEntry = {
  kind: "heading" | "writing" | "list" | "note" | "highlight" | "bold" | "indent" | "blockNote";
  path: number[];
  text: string;
  index?: number;
  last?: number;
  color?: string;
  level?: number;
};

export type AdditionalEntry = {
  label: string;
  text: string;
  open: () => void;
};

function plainText(node: JSONContent): string {
  return node.text ?? node.content?.map(plainText).join("") ?? "";
}

// The badge and the index use the same traversal. A path identifies the exact
// block even when several headings or list items have the same text.
export function studyEntries(doc: JSONContent) {
  const rows: StudyEntry[] = [];
  function visit(node: JSONContent, path: number[], inItem: boolean) {
    if (node.type === "heading" || node.type === "studyNote") {
      rows.push({kind:node.type === "heading" ? "heading" : "blockNote",
        path, text:plainText(node).trim(), level:node.attrs?.level});
      return;
    }
    const item = node.type === "listItem";
    if (item) {
      const first = node.content?.[0];
      const index = first?.content?.find(c => c.type === "verseWord")?.attrs?.index;
      rows.push({kind:"list", path, index, text:first ? plainText(first).trim() : ""});
    }
    if (node.type === "paragraph") {
      const text = plainText(node).trim();
      if (!inItem && (text || node.attrs?.level)) {
        rows.push({kind:text ? "writing" : "indent", path, text,
          index:node.content?.find(c=>c.type==="verseWord")?.attrs?.index});
      }
      let previous = "";
      let run: StudyEntry | undefined;
      for (const child of node.content ?? []) {
        if (child.type !== "verseWord") {
          previous = "";
          continue;
        }
        const index = child.attrs?.index;
        const color = child.marks?.find(m => m.type === "studyTint")?.attrs?.color;
        const style = child.marks?.map(m => m.attrs?.color ?? m.type).join("/") ?? "";
        if (style) {
          if (!run || style !== previous) {
            run = {kind:color ? "highlight" : "bold", path, index, color, text:""};
            rows.push(run);
          }
          run.last = index;
        }
        previous = style;
        if (child.attrs?.note?.trim())
          rows.push({kind:"note", path, index, last:child.attrs.noteEnd ?? index, color, text:child.attrs.note});
      }
      return;
    }
    node.content?.forEach((child,i)=>visit(child,[...path,i],inItem || item));
  }
  visit(doc, [], false);
  return rows;
}

export function studyChanges(doc: JSONContent) {
  return studyEntries(doc).length;
}
