"use client";
import { useEffect, useState, useRef } from "react";
import { loadMeta, loadSurah, type Meta, type SurahData } from "@/lib/quran";
import { useUiLanguage } from "@/lib/i18n";
import {
  studyDigits,
  studyT as st,
  studyDirection,
} from "@/lib/study-messages";
import { useStudyWorkspace } from "@/lib/study-store";
import StudyNotebook from "./StudyNotebook";
import StudyPaper from "./StudyPaper";
import SearchAndGo from "./SearchAndGo";
import SurahShortcuts from "./SurahShortcuts";
import { readStored, writeStored } from "@/lib/reader-storage";
import {
  rememberSurah,
  togglePinnedSurah,
  resolveInitialTranslator,
} from "@/lib/reader-settings";
import { t } from "@/lib/i18n";
import { ArrowRight, Pin, PinOff } from "lucide-react";

const key = (n: number) => "mushaf.study.document.v1." + n;
export default function StudyDesk() {
  useUiLanguage();
  const { work } = useStudyWorkspace();
  const [meta, setMeta] = useState<Meta>();
  const [pinned, setPinned] = useState<number[]>(() =>
    readStored("mushaf.pinned-surahs", []),
  );
  const [recent, setRecent] = useState<number[]>(() =>
    readStored("mushaf.recent-surahs", []),
  );
  const [browse, setBrowse] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const [destination, setDestination] = useState<{ ayah?: number }>({});
  function pin(n: number) {
    const next = togglePinnedSurah(pinned, n);
    setPinned(next);
    writeStored("mushaf.pinned-surahs", next);
  }
  function go(n: number, ayah?: number) {
    setBrowse(false);
    history.replaceState(history.state, "", "?s=" + n);
    select(n);
    setDestination({ ayah });
    fail(false);
  }
  const [number, select] = useState(0);
  const [data, setData] = useState<SurahData>();
  const [legacy, open] = useState<"notes" | "reader" | null>(null);
  const [filled, mark] = useState(new Set<number>());
  const [failed, fail] = useState(false);
  useEffect(() => {
    queueMicrotask(() => {
      const query = new URLSearchParams(location.search);
      const n = query.has("kind")
        ? 20
        : Number(
            query.get("s") ??
              readStored("mushaf.study.last.v1", query.get("fallback")),
          );
      select(Number.isInteger(n) && n >= 1 && n <= 114 ? n : 20);
      if (query.has("kind")) open("notes");
    });
    try {
      document.documentElement.dataset.theme = JSON.parse(
        localStorage.getItem("mushaf.theme") ?? '"paper"',
      );
    } catch {}
    loadMeta()
      .then((meta) => {
        setMeta(meta);
        const { surahs } = meta;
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
        if (active) {
          setData(s);
          writeStored("mushaf.study.last.v1", number);
          const next = rememberSurah(
            readStored("mushaf.recent-surahs", []),
            number,
          );
          writeStored("mushaf.recent-surahs", next);
          setRecent(next);
        }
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
      <div className="study-navigation">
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
          {meta && (
            <>
              <button
                type="button"
                data-study-go
                aria-haspopup="dialog"
                aria-expanded={browse}
                onClick={() => setBrowse(true)}
              >
                {t("ui.f06ccf3d9b")} ۔ {studyDigits(number)}{" "}
                {meta.surahs[number - 1].fa}
              </button>
              <button
                className="icon-btn"
                type="button"
                aria-label={st(pinned.includes(number) ? "unpin" : "pin")}
                aria-pressed={pinned.includes(number)}
                onClick={() => pin(number)}
              >
                {pinned.includes(number) ? (
                  <PinOff size={18} />
                ) : (
                  <Pin size={18} />
                )}
              </button>
            </>
          )}
        </header>
        {meta && pinned.length > 0 && (
          <div className="study-pins">
            <SurahShortcuts
              meta={meta}
              pinned={pinned}
              recent={[]}
              onTogglePin={pin}
              onGo={(n) => go(n)}
            />
          </div>
        )}
      </div>
      {meta && browse && (
        <SearchAndGo
          meta={meta}
          currentSurah={number}
          field={field}
          desktopPaneWidth={420}
          pinned={pinned}
          recent={recent}
          onTogglePin={pin}
          onRecentSurah={(n) => go(n)}
          onClose={() => setBrowse(false)}
          start={null}
          translator={resolveInitialTranslator(
            readStored("mushaf.tr", "s"),
            readStored("mushaf.safavi-default.v1", false),
          )}
          surahListProps={{
            digits: studyDigits,
            badge: (n) =>
              filled.has(n) || (n === 20 && !!taha) ? (
                <span aria-label={st("filled")}>✅</span>
              ) : null,
          }}
          onPick={(s, a) => go(s, a)}
          onDestination={(d) => {
            if (d.kind === "page") {
              const first = meta.pages[d.p - 1]?.[0];
              if (first) go(first.s, first.f);
            } else
              go(
                d.s,
                d.kind === "verse"
                  ? d.a
                  : d.kind === "context"
                    ? d.from
                    : undefined,
              );
          }}
        />
      )}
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
          destination={destination}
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
