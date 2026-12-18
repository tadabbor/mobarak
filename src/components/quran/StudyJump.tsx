import { useMemo, useState } from "react";
import { ChevronUp, ChevronDown } from "lucide-react";
import { studyDigits, studyT as st } from "@/lib/study-messages";
import { normalizeDigits } from "@/lib/locale-numbers";
import { quranSearchKeys } from "@/lib/quran-search";
import { type SurahData } from "@/lib/quran";

export default function StudyJump({
  data,
  jump,
}: {
  data: SurahData;
  jump: (ayah?: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const rows = useMemo(
    () =>
      data.v.map((v) => ({
        ayah: v.n,
        keys: quranSearchKeys(v.w.map((w) => w.t).join(" "), false).map((k) =>
          k.replaceAll(" ", ""),
        ),
      })),
    [data],
  );
  const matches = (value: string) => {
    const q = normalizeDigits(value.trim());
    const keys = quranSearchKeys(q, false).map((k) => k.replaceAll(" ", ""));
    return rows.filter((r) =>
      /^\d+$/.test(q)
        ? r.ayah === Number(q)
        : keys.some((k) => r.keys.some((text) => text.includes(k))),
    );
  };
  const hits = matches(query);
  function move(step: number) {
    if (!hits.length) return;
    const next = (index + step + hits.length) % hits.length;
    setIndex(next);
    jump(hits[next].ayah);
  }
  return (
    <div className="study-jump">
      <input
        type="search"
        aria-label={st("jump")}
        placeholder={st("jump")}
        value={query}
        onChange={(event) => {
          const value = event.target.value;
          setQuery(value);
          setIndex(0);
          jump(matches(value)[0]?.ayah);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            move(event.shiftKey ? -1 : 1);
          }
          if (event.key === "Escape") {
            setQuery("");
            jump();
          }
        }}
      />
      {query && (
        <>
          <output dir="ltr">
            {hits.length
              ? studyDigits(index + 1) + "/" + studyDigits(hits.length)
              : st("noHit")}
          </output>
          {hits.length > 1 && (
            <>
              <button aria-label={st("previousHit")} onClick={() => move(-1)}>
                <ChevronUp size={16} />
              </button>
              <button aria-label={st("nextHit")} onClick={() => move(1)}>
                <ChevronDown size={16} />
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}
