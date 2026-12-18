"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Editor, Extension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import {
  Heading1,
  Heading2,
  StickyNote,
  Eye,
  EyeOff,
  Bold,
  List,
  ListOrdered,
  IndentIncrease,
  IndentDecrease,
  Undo2,
  Redo2,
  Table2,
  Rows3,
  TableProperties,
} from "lucide-react";
import { studyT as st } from "@/lib/study-messages";
import { studyDocument } from "@/lib/study-document";
import type { SurahData } from "@/lib/quran";
import "./study-paper.css";
import StudyJump from "./StudyJump";
import { readStored } from "@/lib/reader-storage";
import { initialReaderScales, readerFontSize } from "@/lib/reader-settings";
import { structure, intact, insertBlock } from "./study-structure";

function indent(editor: Editor, step: number) {
  if (editor.isActive("listItem")) {
    const changed =
      step > 0
        ? editor.commands.sinkListItem("listItem")
        : editor.commands.liftListItem("listItem");
    if (changed) return true;
  }
  return editor.commands.command(({ tr, state }) => {
    const { from, to } = state.selection;
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (node.type.name === "paragraph") {
        const level = Math.min(8, Math.max(0, node.attrs.level + step));
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, level });
      }
    });
    return true;
  });
}
const indentation = Extension.create({
  name: "indentation",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          level: {
            default: 0,
            renderHTML: ({ level }) => ({
              style: "padding-inline-start:" + level * 1.25 + "em",
            }),
          },
        },
      },
    ];
  },
  addKeyboardShortcuts() {
    return {
      Tab: () => !this.editor.isActive("table") && indent(this.editor, 1),
      "Shift-Tab": () =>
        !this.editor.isActive("table") && indent(this.editor, -1),
    };
  },
});
const controls = [
  ["chapter", Heading1, (e: Editor) => insertBlock(e, 1)],
  ["section", Heading2, (e: Editor) => insertBlock(e, 2)],
  ["addNote", StickyNote, (e: Editor) => insertBlock(e, 0)],
  ["undo", Undo2, (e: Editor) => e.commands.undo()],
  ["redo", Redo2, (e: Editor) => e.commands.redo()],
  ["bold", Bold, (e: Editor) => e.commands.toggleBold()],
  ["bullet", List, (e: Editor) => e.commands.toggleBulletList()],
  ["ordered", ListOrdered, (e: Editor) => e.commands.toggleOrderedList()],
  ["deeper", IndentIncrease, (e: Editor) => indent(e, 1)],
  ["shallower", IndentDecrease, (e: Editor) => indent(e, -1)],
  [
    "grid",
    Table2,
    (e: Editor) =>
      e.commands.insertTable({ rows: 3, cols: 2, withHeaderRow: false }),
  ],
  ["row", Rows3, (e: Editor) => e.commands.addRowAfter()],
  ["removeGrid", TableProperties, (e: Editor) => e.commands.deleteTable()],
] as const;
export default function StudyPaper({
  data,
  storageKey,
  onChange,
}: {
  data: SurahData;
  storageKey: string;
  onChange: (done: boolean) => void;
}) {
  const [hide, setHide] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<Editor | null>(null);
  const [status, setStatus] = useState<
    "saved" | "storageError" | "failed" | "unchanged"
  >("unchanged");
  const [table, setTable] = useState(false);
  const notify = useEffectEvent(onChange);
  useEffect(() => {
    const scales = initialReaderScales(
      readStored("mushaf.scale", 1),
      readStored("mushaf.scales.v1", null),
    );
    host.current?.style.setProperty(
      "--study-font",
      readerFontSize(scales.flow) + "px",
    );
    const { doc: original, words } = studyDocument(data);
    try {
      const saved = localStorage.getItem(storageKey);
      const editor = new Editor({
        element: host.current!,
        extensions: [
          StarterKit.configure({ link: false }),
          TableKit,
          indentation,
          ...structure(words),
        ],
        content: saved ? JSON.parse(saved) : original,
        enableContentCheck: true,
        onContentError: () => {
          throw new Error("Invalid document");
        },
        editorProps: {
          attributes: {
            dir: "rtl",
            spellcheck: "false",
            "aria-label": st("free"),
          },
        },
        onTransaction: ({ editor }) => setTable(editor.isActive("table")),
        onUpdate: ({ editor }) => {
          const value = JSON.stringify(editor.getJSON());
          const done = value !== baseline;
          try {
            if (done) localStorage.setItem(storageKey, value);
            else localStorage.removeItem(storageKey);
            setStatus(done ? "saved" : "unchanged");
            notify(done);
          } catch {
            setStatus("storageError");
          }
        },
      });
      if (!intact(editor.state.doc, words.length)) {
        editor.destroy();
        throw new Error("Invalid verse order");
      }
      const baseline = JSON.stringify(
        editor.schema.nodeFromJSON(original).toJSON(),
      );
      instance.current = editor;
      queueMicrotask(() => {
        if (!editor.isDestroyed) setStatus(saved ? "saved" : "unchanged");
      });
      return () => {
        editor.destroy();
        instance.current = null;
      };
    } catch {
      queueMicrotask(() => setStatus("failed"));
    }
  }, [data, storageKey]);
  return (
    <>
      <p>{st("hint")}</p>
      <div className="paper-tools">
        <StudyJump
          data={data}
          jump={(ayah) => {
            const editor = instance.current;
            if (!editor) return;
            const root = editor.view.dom;
            root
              .querySelectorAll("[data-found]")
              .forEach((el) => el.removeAttribute("data-found"));
            if (!ayah) return;
            const selector = '[data-ayah="' + ayah + '"]';
            const target = root.querySelector(selector);
            if (target?.closest(".folded-section")) {
              const stack = new Map<number, number>();
              const tr = editor.state.tr;
              const limit = editor.view.posAtDOM(target, 0);
              tr.doc.forEach((node, pos) => {
                if (pos >= limit || node.type.name !== "heading") return;
                for (const level of stack.keys())
                  if (level >= node.attrs.level) stack.delete(level);
                if (node.attrs.folded) stack.set(node.attrs.level, pos);
              });
              for (const pos of stack.values())
                tr.setNodeAttribute(pos, "folded", false);
              editor.view.dispatch(tr);
            }
            root
              .querySelectorAll(selector)
              .forEach((el) => el.setAttribute("data-found", ""));
            root.querySelector(selector)?.scrollIntoView({ block: "center" });
          }}
        />

        {controls.map(([name, Icon, act]) => (
          <button
            key={name}
            type="button"
            title={st(name)}
            aria-label={st(name)}
            disabled={
              table ? name === "grid" : name === "row" || name === "removeGrid"
            }
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              const editor = instance.current;
              if (editor) {
                editor.commands.focus();
                act(editor);
              }
            }}
          >
            <Icon size={18} />
          </button>
        ))}
        <button
          title={st(hide ? "showNotes" : "hideNotes")}
          aria-label={st(hide ? "showNotes" : "hideNotes")}
          onClick={() => setHide(!hide)}
        >
          {hide ? <Eye /> : <EyeOff />}
        </button>
        <span role="status">{st(status)}</span>
      </div>
      <div
        ref={host}
        className={"study-paper font-quran" + (hide ? " hide-notes" : "")}
        dir="rtl"
      />
    </>
  );
}
