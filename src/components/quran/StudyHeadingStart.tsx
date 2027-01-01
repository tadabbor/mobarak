import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { Editor } from "@tiptap/core";
import { TextSelection, type EditorState } from "@tiptap/pm/state";
import { closeHistory } from "@tiptap/pm/history";
import type { SurahData } from "@/lib/quran";
import { studyT as st } from "@/lib/study-messages";

type Start = { ayah: number; pos: number };

function headingStarts(state: EditorState, firstWords: Map<number, number>) {
  const { $from, $to } = state.selection;
  if (!$from.sameParent($to) || $from.depth !== 1 || $from.parent.type.name !== "heading") return null;
  const at = $from.before();
  const starts: Start[] = [];
  let current = -1;
  // Only move between adjacent sections. A nested list/table cannot be
  // split like a top-level paragraph without changing its structure.
  let stopped = false;
  state.doc.forEach((block, offset) => {
    if (stopped || offset === at) return;
    if (block.type.name === "heading") {
      if (offset < at) starts.length = 0;
      else stopped = true;
      return;
    }
    if (block.type.name !== "paragraph") {
      let containsVerse = false;
      block.descendants(node => {
        if (node.type.name === "verseWord") containsVerse = true;
        return !containsVerse;
      });
      if (containsVerse) {
        if (offset < at) starts.length = 0;
        else stopped = true;
      }
      return;
    }
    block.forEach((word, inner) => {
      if (word.type.name !== "verseWord") return;
      const ayah = firstWords.get(word.attrs.index);
      if (ayah === undefined) return;
      if (offset > at && current < 0) current = starts.length;
      starts.push({ ayah, pos: offset + 1 + inner });
    });
  });
  return current < 0 || starts.length < 2 ? null : { starts, current, at };
}

function moveHeading(editor: Editor, at: number, target: Start) {
  const { state, view } = editor;
  const heading = state.doc.nodeAt(at);
  if (heading?.type.name !== "heading") return;
  const tr = closeHistory(state.tr).delete(at, at + heading.nodeSize);
  const { nodeBefore: left, nodeAfter: right } = tr.doc.resolve(at);
  // Restore only a paragraph split made by this heading.
  if (heading.attrs.verseInsertion === "split" && left && right && left.sameMarkup(right)
    && left.lastChild?.type.name === "verseWord" && right.firstChild?.type.name === "verseWord") {
    tr.join(at);
  }
  const dest = tr.doc.resolve(tr.mapping.map(target.pos));
  const split = dest.parentOffset > 0;
  if (split) tr.split(dest.pos);
  const pos = split ? dest.pos + 1 : dest.before();
  tr.insert(pos, heading.type.create({
    ...heading.attrs, verseInsertion: split ? "split" : "before",
  }, heading.content, heading.marks));
  tr.setSelection(TextSelection.create(tr.doc, pos + 1 + state.selection.$from.parentOffset));
  view.dispatch(tr.scrollIntoView());
  // ProseMirror scrolls to the window edge, which the fixed toolbar covers.
  const moved = view.nodeDOM(pos);
  if (moved instanceof HTMLElement) {
    const rect = moved.getBoundingClientRect();
    const bottom = document.querySelector(".paper-tools")?.getBoundingClientRect().top ?? window.innerHeight;
    const top = document.querySelector(".study-navigation")?.getBoundingClientRect().bottom ?? 0;
    if (rect.bottom > bottom - 6 || rect.top < top + 6) moved.scrollIntoView({block:"center",behavior:"instant"});
  }
}

export function useHeadingStart(editor: Editor, data: SurahData) {
  const firstWords = useMemo(() => {
    const starts = new Map<number, number>();
    let index = 0;
    for (const verse of data.v) {
      starts.set(index, verse.n);
      index += verse.w.length + 1; // includes the ayah marker
    }
    return starts;
  }, [data]);
  const [range, setRange] = useState<ReturnType<typeof headingStarts>>(null);
  useEffect(() => {
    const update = () => setRange(headingStarts(editor.state, firstWords));
    update();
    editor.on("transaction", update);
    const root = editor.view.dom;
    root.addEventListener("click", update);
    return () => {
      root.removeEventListener("click", update);
      editor.off("transaction", update);
    };
  }, [editor, firstWords]);
  if (!range) return null;
  const { current, starts, at } = range;
  function move(index: number) {
    if (index !== current && starts[index]) moveHeading(editor, at, starts[index]);
  }
  return { at, dismiss: () => setRange(null), buttons: <>
    <button type="button" disabled={!current}
      aria-label={st("headingEarlier")} title={st("headingEarlier")}
      onMouseDown={event => event.preventDefault()} onClick={() => move(current - 1)}>
      <ArrowUp size={18}/>
    </button>
    <button type="button" disabled={current === starts.length - 1}
      aria-label={st("headingLater")} title={st("headingLater")}
      onMouseDown={event => event.preventDefault()} onClick={() => move(current + 1)}>
      <ArrowDown size={18}/>
    </button>
  </> };
}
