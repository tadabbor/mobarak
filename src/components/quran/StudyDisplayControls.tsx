"use client";
import { useState } from "react";
import { NotebookPen } from "lucide-react";
import { readStored, writeStored } from "@/lib/reader-storage";
import { studyT as st, studyDirection } from "@/lib/study-messages";

const key = "mushaf.study.display.v1";
const choices = ["punctuation", "paragraphs"] as const;
export function useStudyDisplay() {
  const [values, setValues] = useState(() => {
    const saved = readStored<Record<string, unknown> | null>(key, null);
    return { punctuation: saved?.punctuation !== false, paragraphs: saved?.paragraphs === true };
  });
  function toggle(name: typeof choices[number]) {
    const next = { ...values, [name]: !values[name] };
    setValues(next);
    writeStored(key, next);
  }
  return { values, toggle };
}

export function StudyDisplayControls({ values, toggle }: ReturnType<typeof useStudyDisplay>) {
  return <div dir={studyDirection()}>
    {choices.map(name => <div key={name} className="reader-display-translation min-h-11">
      <span>{st(name)}</span>
      <button type="button" className="reader-display-switch" role="switch"
        aria-label={st(name)} aria-checked={values[name]} onClick={() => toggle(name)}>
        <span />
      </button>
    </div>)}
  </div>;
}

export function StudyDisplaySection() {
  const display = useStudyDisplay();
  return <section dir={studyDirection()}>
    <h3><NotebookPen size={20} aria-hidden />{st("entry")}</h3>
    <StudyDisplayControls {...display} />
  </section>;
}
