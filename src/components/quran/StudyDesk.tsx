"use client";
import { useEffect, useRef, useState } from "react";
import { loadMeta, loadSurah, type Meta, type SurahData } from "@/lib/quran";
import { useUiLanguage } from "@/lib/i18n";
import {
  studyDigits,
  studyT as st,
  studyDirection,
} from "@/lib/study-messages";
import { studyUrl, useStudyWorkspace } from "@/lib/study-store";
import {sendPosition, takePosition, type StudyPosition} from "@/lib/study-position";
import StudyNotebook from "./StudyNotebook";
import {openProblemReport} from "./ProblemReport";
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

import { studyChanges, type AdditionalEntry } from "@/lib/study-index";
import { studyKey as key, modifiedKey } from "@/lib/study-transfer";
function readCount(n: number) {
  const raw = localStorage.getItem(key(n));
  if (!raw) return 0;
  try {
    return studyChanges(JSON.parse(raw));
  } catch {
    return 0;
  }
}

function visiblePosition(s:number,preferred?:StudyPosition):StudyPosition|undefined {
  const top=document.querySelector(".study-navigation")?.getBoundingClientRect().bottom??0;
  const bottom=document.querySelector(".paper-tools")?.getBoundingClientRect().top??innerHeight;
  // Line wrapping can put another word before the one we came from.
  // Keep the original anchor until the user actually moves away.
  if(preferred && preferred.s===s){
    const first=document.querySelector('.study-paper [data-ayah="'+preferred.a+'"][data-word="'+preferred.pos+'"]');
    const box=first?.getBoundingClientRect();
    if(box?.height && Math.abs(box.top-top-preferred.offset)<3)return preferred;
  }
  for(const node of document.querySelectorAll<HTMLElement>('.study-paper .verse-word[data-word]:not([data-word="0"])')){
    const rect=node.getBoundingClientRect();
    if(rect.height && rect.bottom>top+2 && rect.top<bottom)
      return {s,a:Number(node.dataset.ayah),pos:Number(node.dataset.word),offset:rect.top-top};
  }
}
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
  const [destination, setDestination] = useState<{ ayah?: number; heading?: number; position?:StudyPosition }>({});
  const quickOrigin = useRef<StudyPosition | undefined>(undefined);
  function openQuick() {
    quickOrigin.current = visiblePosition(number, destination.position) ?? {s:number,a:1,pos:1,offset:0};
    search.openQuick();
  }
  function pin(n: number) {
    const next = togglePinnedSurah(pinned, n);
    setPinned(next);
    writeStored("mushaf.pinned-surahs", next);
  }
  function go(n: number, ayah?: number, heading?: number, position?: StudyPosition) {
    search.setSearchAndGoOpen(false);
    if (n !== number) history.replaceState(history.state, "", "?s=" + n);
    select(n);
    setDestination({ ayah, heading, position });
    fail(false);
  }
  const [number, select] = useState(0);
  const [data, setData] = useState<SurahData>();
  const [legacy, open] = useState<"notes" | "reader" | "editor" | null>(null);
  const [legacyTarget, setLegacyTarget] = useState<string>();
  const [counts, setCounts] = useState<Record<number, number>>({});
  function updateCount(n: number, count: number) {
    setCounts(old => old[n] === count ? old : {...old, [n]: count});
  }
  const [focusHost,setFocusHost] = useState<HTMLSpanElement|null>(null);
  const [statusHost,setStatusHost] = useState<HTMLSpanElement|null>(null);
  useEffect(()=>{
    // System Back can leave the notebook without clicking its header link.
    const source=destination.position;
    if(!source || !document.referrer || data?.n!==source.s)return;
    const url=new URL(document.referrer);
    if(url.origin!==location.origin || url.pathname!=="/s/"+source.s || url.search)return;
    const remember=()=>{
      const point=visiblePosition(source.s,source);
      if(point)sendPosition(url.pathname,point);
    };
    window.addEventListener("pagehide",remember);
    return ()=>window.removeEventListener("pagehide",remember);
  },[destination.position,data]);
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
      // Both URLs share one offline document. Canonicalize without a second navigation.
      if (/^\/study\/taha(?:\.html)?\/?$/.test(location.pathname))
        history.replaceState(history.state, "", studyUrl(location.search + location.hash));
      const query = new URLSearchParams(location.search);
      const n = query.has("kind")
        ? 20
        : Number(
            query.get("s") ??
              readStored("mushaf.study.last.v1", query.get("fallback")),
          );
      const position=takePosition();
      if(position?.s===n)setDestination({position});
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
          const saved: Record<number, number> = {};
          for (const s of surahs) saved[s.n] = readCount(s.n);
          setCounts(saved);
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
    return <StudyNotebook initialTab={legacy} target={legacyTarget}
      close={() => {setLegacyTarget(undefined);open(null)}} />;
  const taha: AdditionalEntry[] = [];
  function openLegacy(tab:"editor"|"notes", target:string) {
    setLegacyTarget(target);
    open(tab);
  }
  if (work) {
    if (work.overview.trim()) taha.push({label:st("overview"),text:work.overview,
      open:()=>openLegacy("editor","overview")});
    work.contexts.forEach((c,i)=>{
      if (c.body.trim() || c.title.trim()) taha.push({label:st("context",{n:i+1}),
        text:[c.title,c.body].filter(Boolean).join(" · "),open:()=>openLegacy("editor","context-"+c.id)});
    });
    for(const note of work.notes) taha.push({label:st("entryNote")+" · "+note.anchor.label,
      text:note.text,open:()=>openLegacy("notes","note-"+note.id)});
  }
  const countFor = (n: number) => (counts[n] || 0) + (n === 20 ? taha.length : 0);
  return (
    <main className="study-desk" dir={studyDirection()}>
      <div className="study-navigation">
        <header dir="rtl" className="study-header reader-toolbar relative z-10">
          {(!search.quickOpen || desktop) && (
            <>
              <a
                className="icon-btn"
                aria-label={st("back")}
                onClick={event=>{
                  if(!data || data.n!==number || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
                  const position=visiblePosition(number,destination.position)??destination.position??{s:number,a:1,pos:1,offset:0};
                  const page=destination.position?.page ? data.v[position.a-1]?.p : undefined;
                  const native=process.env.NEXT_PUBLIC_DESKTOP==="1";
                  const href=page ? (native ? "/?p="+page : "/p/"+page) :
                    (native ? "/?s="+number : "/s/"+number);
                  event.currentTarget.href=href;
                  sendPosition(href,{...position,page});
                  if(destination.position && document.referrer===new URL(href,location.href).href && history.length>1){
                    event.preventDefault();
                    history.back();
                  }
                }}
                href={
                  process.env.NEXT_PUBLIC_DESKTOP === "1"
                    ? `/?s=${number}`
                    : `/s/${number}`
                }
              >
                <ArrowRight />
              </a>
              <div>
                <h1 aria-label={st("entry")}>
                  <span className="study-title-full">{st("entry")}</span>
                  <span className="study-title-short">{st("entryShort")}</span>
                </h1>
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
                  <span className="study-surah-name">
                    <span>{meta.surahs[number - 1].fa}</span>
                  </span>
                  <ChevronDown size={16} />
                </button>
              )}
              <span className="study-status-host" ref={setStatusHost}/>
              <StudyGuide/>

            </>
          )}
          {meta &&
            (search.quickOpen || desktop ? (
              <QuickSurahSearch
                active={search.quickOpen}
                onActivate={openQuick}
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
                onResetVisit={() => {
                  const position = quickOrigin.current;
                  if (!position) return;
                  go(position.s, undefined, undefined, position);
                }}
                onAdvanced={search.advance}
              />
            ) : (
              <button
                className="icon-btn reader-quick-search-trigger"
                aria-label={t("ui.cd32ebbeba")}
                title={t("quickSearch.tooltip")}
                onClick={openQuick}
              >
                <QuickSearchIcon />
              </button>
            ))}
          <span className="study-focus-slot" ref={setFocusHost} hidden={search.quickOpen && !desktop}/>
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
            badge: (n) => {
              const count = countFor(n);
              if (!count) return null;
              const label = st("changes", {count});
              return (
                <span className="study-surah-badge" title={label} role="img" aria-label={label}>
                  <NotebookPen size={19} strokeWidth={1.75} aria-hidden="true" />
                  <bdi dir="ltr">{studyDigits(count)}</bdi>
                </span>
              );
            },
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
        <p role="alert">{st("failed")} <button className="chip" onClick={openProblemReport}>{t("report.title")}</button></p>
      ) : data?.n === number ? (
        <StudyPaper
          key={number + "-" + revision}
          meta={meta}
          go={go}
          statusHost={statusHost}
          focusHost={focusHost}
          additional={number===20 ? taha : []}
          entryCount={countFor(number)}
          onImported={(target) => {
            writeStored(modifiedKey(target.n),Date.now());
            updateCount(target.n, readCount(target.n));
            setReceipt(st("importedStudy", {name: target.fa}));
            setRevision(v => v + 1);
            setData(target);
            go(target.n);
          }}
          data={data}
          destination={destination}
          highlights={search.quickOpen ? search.quickHighlights : null}
          storageKey={key(number)}
          onChange={(count) => updateCount(number, count)}
        />
      ) : (
        st("loading")
      )}
    </main>
  );
}
