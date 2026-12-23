"use client";
import { useEffect, useState } from "react";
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
import { StudyGuide } from "./StudyBrowse";
import QuickSurahSearch from "./QuickSurahSearch";
import QuranSearch from "./QuranSearch";
import { QuickSearchIcon } from "./ReaderSearchIcon";
import { useReaderDesktop } from "./useReaderDesktop";
import { useSearchNavigation } from "./useSearchNavigation";
import type { Destination } from "@/lib/navigation";
import { readStored, writeStored } from "@/lib/reader-storage";
import {
  rememberSurah,
  togglePinnedSurah,
  resolveInitialTranslator,
} from "@/lib/reader-settings";
import { t } from "@/lib/i18n";
import { ArrowRight, ChevronDown, NotebookPen } from "lucide-react";

import { studyKey as key, modifiedKey } from "@/lib/study-transfer";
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
  const [translator, setTranslator] = useState(() =>
    resolveInitialTranslator(
      readStored("mushaf.tr", "s"),
      readStored("mushaf.safavi-default.v1", false),
    ),
  );
  const desktop = useReaderDesktop();
  const search = useSearchNavigation({
    onReveal: go,
    onTranslator: setTranslator,
    operationMeta: meta ?? null,
  });
  const [results, setResults] = useState<HTMLDivElement | null>(null);
  const [options, setOptions] = useState<HTMLDivElement | null>(null);
  function navigate(d: Destination) {
    search.setQuickOpen(false);
    search.close();
    if (d.kind === "page") {
      const first = meta?.pages[d.p - 1]?.[0];
      if (first) go(first.s, first.f);
    } else
      go(
        d.s,
        d.kind === "verse" ? d.a : d.kind === "context" ? d.from : undefined,
      );
  }
  const [destination, setDestination] = useState<{ ayah?: number }>({});
  function pin(n: number) {
    const next = togglePinnedSurah(pinned, n);
    setPinned(next);
    writeStored("mushaf.pinned-surahs", next);
  }
  function go(n: number, ayah?: number) {
    search.setSearchAndGoOpen(false);
    if (n !== number) history.replaceState(history.state, "", "?s=" + n);
    select(n);
    setDestination({ ayah });
    fail(false);
  }
  const [number, select] = useState(0);
  const [data, setData] = useState<SurahData>();
  const [legacy, open] = useState<"notes" | "reader" | null>(null);
  const [filled, mark] = useState(new Set<number>());
  const [statusHost,setStatusHost] = useState<HTMLSpanElement|null>(null);
  const [transferHost, setTransferHost] = useState<HTMLSpanElement | null>(null);
  const [revision, setRevision] = useState(0);
  const [receipt, setReceipt] = useState("");
  useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => setReceipt(""), 6000);
    return () => clearTimeout(timer);
  }, [receipt]);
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
    <main className="study-desk" dir={studyDirection()}>
      <div className="study-navigation">
        <header dir="rtl" className="study-header reader-toolbar relative z-10">
          {(!search.quickOpen || desktop) && (
            <>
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
                <button
                  type="button"
                  data-study-go
                  className="reader-surah-link"
                  aria-haspopup="dialog"
                  aria-expanded={search.searchAndGoOpen}
                  onClick={() => search.showUnified(null)}
                >
                  {meta.surahs[number - 1].fa}
                  <ChevronDown size={16} />
                </button>
              )}
              <span className="study-status-host" ref={setStatusHost}/>
              <span className="study-transfer-host" ref={setTransferHost} />
              <StudyGuide/>

            </>
          )}
          {meta &&
            (search.quickOpen || desktop ? (
              <QuickSurahSearch
                active={search.quickOpen}
                onActivate={search.openQuick}
                meta={meta}
                optionsBar={options}
                resultsBar={results}
                onNavigate={navigate}
                surah={meta.surahs[number - 1]}
                onClose={() => search.setQuickOpen(false)}
                scope={search.quickScope}
                onScopeChange={search.changeQuickScope}
                onHighlights={search.setQuickHighlights}
                onPick={(s, a) => go(s, a)}
                onAdvanced={search.advance}
              />
            ) : (
              <button
                className="icon-btn reader-quick-search-trigger"
                aria-label={t("ui.cd32ebbeba")}
                title={t("quickSearch.tooltip")}
                onClick={search.openQuick}
              >
                <QuickSearchIcon />
              </button>
            ))}
        </header>
        {desktop && (
          <div dir="rtl" className="reader-quick-options" ref={setOptions} />
        )}
        {search.quickOpen && (
          <div
            className="reader-search-band reader-search-width quick-search-return"
            dir="rtl"
          >
            <div className="quick-search-results-slot" ref={setResults} />
          </div>
        )}
      </div>
      {meta && search.advancedOpen && (
        <QuranSearch
          onNavigate={navigate}
          initialSearch={search.start}
          translator={translator}
          open
          onOpenChange={search.setAdvancedOpen}
          meta={meta}
          currentSurah={number}
          onPick={(s, a) => {
            search.close();
            search.setQuickOpen(false);
            go(s, a);
          }}
        />
      )}
      {meta && search.searchAndGoOpen && (
        <SearchAndGo
          meta={meta}
          currentSurah={number}
          field={search.searchAndGoInput}
          desktopPaneWidth={420}
          pinned={pinned}
          recent={recent}
          onTogglePin={pin}
          onRecentSurah={(n) => go(n)}
          onClose={() => search.setSearchAndGoOpen(false)}
          key={search.unifiedRevision}
          start={search.unifiedStart}
          translator={translator}
          history={search.operations}
          onToggleHistoryPin={search.toggleHistoryPin}
          onRecordSearch={search.recordOperation}
          onReplay={(state) =>
            search.showUnified({
              state,
              query: state.query,
              position: { scrollTop: 0, visible: 20 },
            })
          }
          surahListProps={{
            digits: studyDigits,
            badge: (n) =>
              filled.has(n) || (n === 20 && !!taha) ? (
                <span
                  className="study-surah-badge"
                  role="img"
                  aria-label={st("filled")}
                  title={st("filled")}
                >
                  <NotebookPen size={17} strokeWidth={1.8} aria-hidden="true" />
                </span>
              ) : null,
          }}
          onPick={(s, a) => go(s, a)}
          onDestination={navigate}
        />
      )}
      {number === 20 && (
        <nav className="study-tabs">
          <button aria-pressed>{st("free")}</button>
          <button onClick={() => open("notes")}>{st("notes")}</button>
          <button onClick={() => open("reader")}>{st("reader")}</button>
        </nav>
      )}
      {receipt && <div className="study-receipt" role="status">{receipt}</div>}
      {failed ? (
        <p role="alert">{st("failed")}</p>
      ) : data?.n === number ? (
        <StudyPaper
          key={number + "-" + revision}
          meta={meta}
          go={go}
          statusHost={statusHost}
          transferHost={transferHost}
          onImported={(target) => {
            writeStored(modifiedKey(target.n),Date.now());
            mark(old => new Set(old).add(target.n));
            setReceipt(st("importedStudy", {name: target.fa}));
            setRevision(v => v + 1);
            setData(target);
            go(target.n);
          }}
          data={data}
          destination={destination}
          highlights={search.quickOpen ? search.quickHighlights : null}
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
