import { listStart, itemNumber, studyColors } from "./study-runs";
import { formatDigits } from "@/lib/locale-numbers";
import { quranDisplayText } from "@/lib/quran-display";
import { displayWordText } from "@/lib/word-parts";

import type { studyDocument } from "@/lib/study-document";
import { Extension, Mark, Node, type Editor } from "@tiptap/core";
import { Plugin, TextSelection } from "@tiptap/pm/state";
import type { Node as DocNode } from "@tiptap/pm/model";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { studyDigits, studyT as st } from "@/lib/study-messages";

export function intact(doc: DocNode, count: number) {
  let index = 0,
    valid = true;
  doc.descendants((node) => {
    if (node.type.name === "verseWord" && node.attrs.index !== index++)
      valid = false;
    if (node.isTextblock) {
      let words = false;
      node.forEach((child) => {
        if (child.type.name === "verseWord") words = true;
      });
      if (words && (node.textContent || node.type.name !== "paragraph"))
        valid = false;
    }
    return valid;
  });
  return valid && index === count;
}

// Compute each displayed value independently of the underlying list splits.
// A manual continuation may also bridge intervening prose at the same depth.
export function numberedItems(doc: DocNode) {
  const values = new Map<number, number>();
  const sequence = new Map<DocNode, number>();
  const last = new Map<DocNode, number>();
  doc.descendants((node,pos,parent)=>{
    if (!parent || !node.isBlock) return false;
    let next = listStart(sequence.get(parent) ?? 0,node.type.name,!node.content.size,node.attrs.start);
    if(node.type.name === "orderedList") {
      node.forEach((item,offset)=>{
        const value = itemNumber(next,last.get(parent) ?? 0,item.attrs.sequence);
        values.set(pos+1+offset,value);
        last.set(parent,value);
        next = value+1;
      });
    }
    sequence.set(parent,next);
    return !node.isTextblock;
  });
  return values;
}

export function structure(words: ReturnType<typeof studyDocument>["words"]) {
  const word = Node.create({
    name: "verseWord",
    inline: true,
    group: "inline",
    atom: true,
    selectable: false,
    addAttributes: () => ({ index: { default: null }, note: { default: null, rendered: false } }),
    renderHTML: ({ node }) => {
      const { word, ayah } = words[node.attrs.index];
      const attrs = {
        class: "verse-word",
        ...(node.attrs.note ? { "data-annotation": String(node.attrs.note) } : {}),
        contenteditable: "false",
        lang: "ar",
        "data-ayah": ayah,
        "data-index": node.attrs.index,
      };
      return word
        ? [
            "span",
            attrs,
            [
              "span",
              { class: "quran-word" },
              quranDisplayText(displayWordText(word)),
            ],
            " ",
          ]
        : [
            "span",
            attrs,
            ["span", { class: "ayah-marker", role:"button", tabindex:0, "aria-label":st("pickVerse",{n:ayah}),title:st("pickVerse",{n:ayah}) }, ["span", {}, studyDigits(ayah)]],
            " ",
          ];
    },
    renderText: ({ node }) => {
      const { word, ayah } = words[node.attrs.index];
      return (
        (word ? quranDisplayText(displayWordText(word)) : studyDigits(ayah)) +
        " "
      );
    },
  });
  const note = Node.create({
    name: "studyNote",
    group: "block",
    content: "block+",
    isolating: true,
    renderHTML: () => ["aside", { class: "personal-note" }, 0],
  });
  const tint = Mark.create({
    name: "studyTint",
    inclusive: false,
    addAttributes: () => ({ color: {default:"gold"} }),
    renderHTML: ({mark}) => ["span", {
      "data-tint": studyColors.includes(mark.attrs.color) ? mark.attrs.color : "gold",
    }, 0],
  });
  const layout = Extension.create({
    name: "studyLayout",
    addGlobalAttributes: () => [
      { types:["listItem"], attributes:{
        sequence: { default:null, rendered:false, keepOnSplit:false }
      }},
      {
        types: ["heading", "studyNote"],
        attributes: { folded: { default: false, rendered: false } },
      },
    ],
    addProseMirrorPlugins: () => [
      new Plugin({
        filterTransaction: (tr) =>
          !tr.docChanged || intact(tr.doc, words.length),
        props: {
          handleClickOn(view, _pos, node, nodePos, event) {
            if (node.type.name !== "verseWord") return false;
            const box = (event.target as HTMLElement).getBoundingClientRect();
            const cursor =
              nodePos + (event.clientX < box.left + box.width / 2 ? 1 : 0);
            view.dispatch(
              view.state.tr.setSelection(
                TextSelection.create(view.state.doc, cursor),
              ),
            );
            view.focus();
            return true;
          },
          decorations(state) {
            const decorations: Decoration[] = [];
            const counters: number[] = [];
            const numbers = numberedItems(state.doc);
            for (const [pos,value] of numbers) {
              const item = state.doc.nodeAt(pos)!;
              decorations.push(Decoration.node(pos,pos+item.nodeSize,{value:String(value)}));
              if(item.firstChild?.type.name==="paragraph") {
                decorations.push(Decoration.widget(pos+2,()=>{
                  const number=document.createElement("button");
                  number.className="study-number";
                  number.type="button";
                  number.textContent=studyDigits(value)+".";
                  number.title=st("listOptions");
                  number.setAttribute("aria-label",st("listOptions")+" "+studyDigits(value));
                  number.setAttribute("aria-haspopup","dialog");
                  number.onmousedown=e=>e.preventDefault();
                  return number;
                },{key:"study-number-"+value,side:-1,stopEvent:()=>true}));
              }
            }
            let section = 0;
            // Each nested container folds independently of the outer document.
            const hidden = new Map<DocNode, number>();
            state.doc.descendants((node, pos, parent) => {
              if (!parent || !node.isBlock) return false;
              const top = parent === state.doc;
              if (top && node.type.name === "paragraph" && !node.content.size) {
                const active = state.selection.$from.parent === node;
                decorations.push(Decoration.node(pos,pos+node.nodeSize,{class:active?"study-space at-caret":"study-space"}));
              }
              if (top && node.type.name === "heading") section = node.attrs.level;
              else if (top && node.type.name !== "paragraph") section = 0;
              let hiddenLevel = hidden.get(parent) ?? 0;
              const heading = node.type.name === "heading";
              const note = node.type.name === "studyNote";
              if (heading && node.attrs.level <= hiddenLevel) {
                hiddenLevel = 0;
                hidden.delete(parent);
              }
              const end = pos + node.nodeSize;
              // Count folded headings too. Only decorate the view, never saved text.
              if (heading) {
                const level = node.attrs.level;
                counters.length = level;
                counters[level - 1] = (counters[level - 1] ?? 0) + 1;
                const number = counters
                  .filter(Boolean)
                  .map((n) => formatDigits(n, "fa"))
                  .join("-");
                decorations.push(
                  Decoration.node(pos, end, { "data-heading-number": number }),
                );
              }
              if (hiddenLevel) {
                decorations.push(
                  Decoration.node(pos, end, { class: "folded-section" }),
                );
                return;
              }
              if (!heading && !note) {
                if (!top) return;
                let hasWord = false;
                node.descendants((child) => {
                  if (child.type.name === "verseWord") hasWord = true;
                  return !hasWord;
                });
                if (hasWord) section = 0;
                if (!hasWord && (node.textContent || section))
                  decorations.push(
                    Decoration.node(pos, end, { class: section ? "personal-note heading-body depth-" + section : "personal-note" }),
                  );
                return;
              }
              const folded = node.attrs.folded;
              if (heading && folded) hidden.set(parent, node.attrs.level);
              if (note && folded)
                decorations.push(
                  Decoration.node(pos, end, { class: "folded-section" }),
                );
              decorations.push(
                Decoration.widget(
                  pos,
                  (view) => {
                    const button = document.createElement("button");
                    button.className =
                      "icon-btn fold-toggle" + (note ? " note-toggle" : "");
                    button.type = "button";
                    button.title = st(folded ? "unfold" : "fold");
                    button.setAttribute("aria-expanded", String(!folded));
                    if (note) button.append(st("notes"));
                    const arrow = document.createElement("span");
                    arrow.textContent = folded ? "◂" : "▾";
                    button.append(arrow);
                    button.onmousedown = (e) => e.preventDefault();
                    button.onclick = () => {
                      const tr = view.state.tr.setNodeMarkup(pos, undefined, {
                        ...node.attrs,
                        folded: !folded,
                      });
                      view.dispatch(tr);
                    };
                    return button;
                  },
                  { side: -1 },
                ),
              );
            });
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ],
  });
  return [word, note, tint, layout];
}

export function insertBlock(editor: Editor, level: number): boolean {
  const { state, view } = editor;
  const { $from } = state.selection;
  if (!$from.parent.isTextblock) return false;
  if (
    level &&
    !$from.parent.content.content.some(
      (child) => child.type.name === "verseWord",
    )
  ) {
    const type = state.schema.nodes.heading;
    const container = $from.node(-1);
    const index = $from.index(-1);
    if (!container.canReplaceWith(index, index + 1, type)) {
      if (
        editor.isActive("listItem") &&
        editor.commands.liftListItem("listItem")
      )
        return insertBlock(editor, level);
      return false;
    }
    const tr = state.tr.setNodeMarkup($from.before(), type, {
      level,
      folded: $from.parent.attrs.folded ?? false,
    });
    view.dispatch(tr.scrollIntoView());
    view.focus();
    return true;
  }
  if ($from.depth !== 1) return false;
  const block = level
    ? state.schema.nodes.heading.create({ level })
    : state.schema.nodes.studyNote.createAndFill()!;
  const tr = state.tr;
  let pos = $from.before();
  if ($from.parentOffset === $from.parent.content.size) pos = $from.after();
  else if ($from.parentOffset) {
    tr.split($from.pos);
    pos = $from.pos + 1;
  }
  tr.insert(pos, block);
  tr.setSelection(TextSelection.create(tr.doc, pos + (level ? 1 : 2)));
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}
