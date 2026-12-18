"use client";
import { useEffect, useState } from "react";
import {
  loadMeta,
  loadSurah,
  toFa,
  type SurahMeta,
  type SurahData,
} from "@/lib/quran";
import { useUiLanguage } from "@/lib/i18n";
import { studyT as st, studyDirection } from "@/lib/study-messages";
import { useStudyWorkspace } from "@/lib/study-store";
import StudyNotebook from "./StudyNotebook";
import StudyPaper from "./StudyPaper";
import { ArrowRight } from "lucide-react";

const key = (n: number) => "mushaf.study.document.v1." + n;
export default function StudyDesk() {
  useUiLanguage();
  const { work } = useStudyWorkspace();
  const [items, setItems] = useState<SurahMeta[]>([]);
  const [number, select] = useState(0);
  const [data, setData] = useState<SurahData>();
  const [legacy, open] = useState<"notes" | "reader" | null>(null);
  const [filled, mark] = useState(new Set<number>());
  const [failed, fail] = useState(false);
  useEffect(() => {
    queueMicrotask(() => {
      const query = new URLSearchParams(location.search);
      const n = Number(query.get("s"));
      select(Number.isInteger(n) && n >= 1 && n <= 114 ? n : 20);
      if (query.has("kind")) open("notes");
    });
    try {
      document.documentElement.dataset.theme = JSON.parse(
        localStorage.getItem("mushaf.theme") ?? '"paper"',
      );
    } catch {}
    loadMeta()
      .then(({ surahs }) => {
        setItems(surahs);
        try {
          mark(
            new Set(
              surahs
                .filter((s) => localStorage.getItem(key(s.n)) !== null)
                .map((s) => s.n),
            ),
          );
        } catch {
          fail(true);
        }
      })
      .catch(() => fail(true));
  }, []);
  useEffect(() => {
    if (!number) return;
    let active = true;
    loadSurah(number)
      .then((s) => {
        if (active) setData(s);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [number]);
  if (!number) return <main className="study-page">{st("loading")}</main>;
  if (legacy)
    return <StudyNotebook initialTab={legacy} close={() => open(null)} />;
  const taha =
    work &&
    (work.notes.length ||
      work.overview.trim() ||
      work.contexts.some((c) => c.body.trim() || c.title.trim()));
  return (
    <main className="study-page" dir={studyDirection()}>
      <header className="study-header">
        <a
          className="icon-btn"
          aria-label={st("back")}
          href={
            process.env.NEXT_PUBLIC_DESKTOP === "1"
              ? `/?s=${number}`
              : `/s/${number}`
          }
        >
          <ArrowRight />
        </a>
        <div>
          <h1>{st("entry")}</h1>
        </div>
        <select
          aria-label={st("choose")}
          value={number}
          onChange={(e) => {
            const n = Number(e.target.value);
            history.replaceState(null, "", "?s=" + n);
            select(n);
            fail(false);
          }}
        >
          {items.map((s) => {
            const done = filled.has(s.n) || (s.n === 20 && taha);
            return (
              <option
                key={s.n}
                value={s.n}
                style={{ fontWeight: done ? 800 : 400 }}
              >
                {done ? "✅" : "○"} {toFa(s.n)} {s.fa} —{" "}
                {st(done ? "filled" : "unchanged")}
              </option>
            );
          })}
        </select>
      </header>
      {number === 20 && (
        <nav className="study-tabs">
          <button aria-pressed>{st("free")}</button>
          <button onClick={() => open("notes")}>{st("notes")}</button>
          <button onClick={() => open("reader")}>{st("reader")}</button>
        </nav>
      )}
      {failed ? (
        <p role="alert">{st("failed")}</p>
      ) : data?.n === number ? (
        <StudyPaper
          key={number}
          data={data}
          storageKey={key(number)}
          onChange={(done) =>
            mark((old) => {
              if (old.has(number) === done) return old;
              const next = new Set(old);
              if (done) next.add(number);
              else next.delete(number);
              return next;
            })
          }
        />
      ) : (
        st("loading")
      )}
    </main>
  );
}
