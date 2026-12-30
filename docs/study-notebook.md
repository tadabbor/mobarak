# Study notebook

## Optional verse display

In Settings → Reading → Study notebook or the notebook toolbar's display
settings (under More on small screens), readers can toggle punctuation and
paragraphs independently. Punctuation defaults to on and paragraphs default to off. The local preference
`mushaf.study.display.v1` stores two booleans, `punctuation` and `paragraphs`.
It applies across all surahs in the free notebook, including focus mode.
The main reader has an independent punctuation preference. The legacy Taha context editor, notes, exports and backups keep
their existing text and structure.

The notebook bundle includes a compact projection of the editorial JSON.
Regenerate it from version 1 with
`node scripts/import-study-layout.mjs path/to/quran-punctuation.json`.
Each surah contains one row per ayah in order. A row stores the expected
word count, optional starting list level (null for an unbulleted opening),
gap inserts and any internal waw marks. Positions refer to the project's
one-based word sequence. The adapter skips a mismatched verse.
CSS displays punctuation and paragraph starts on immutable word atoms.
Unedited context blocks can flow together. Personal breaks, lists and
headings retain their own boundaries. Switching views never dispatches a
document edit or changes a word index.

## Taha study notebook preview

The tools drawer and Taha context panel open `/study/taha`. This guest-only preview uses its own IndexedDB database, without login or synchronization. Context boundaries, titles, explanations and the overall surah flow share one workspace. The source partition remains immutable; selecting the personal version updates reader context navigation and statistics.

Notes are independent and each has exactly one anchor: verse, root, lemma, root/form or source/personal context. Source context IDs and stable personal IDs prevent switching views from changing a note target. Merging personal contexts preserves text and retargets attached notes.

Boundary editing is explicit and previews affected ranges before applying. All 135 verses must remain covered with no gaps, overlaps or empty contexts. Undo is available during the session. Titles and context explanations save automatically; independent note drafts require the Save action. A Markdown report and validated JSON backup can be downloaded; backup import replaces the local workspace and can be undone.

The preview has Persian and English catalogues in `src/messages/study`; other interface languages currently use Persian for this preview. Dictation uses the shared browser capability check. There is no native speech service, cloud contribution submission or account synchronization in this version. Local browser data may be removed by clearing storage; export a backup for retention.

Validation: model tests cover boundaries, immutable source, split/merge note preservation and malformed backups. Browser checks exercise editing, persistence after reload, boundary confirmation, independent notes and report/backup exports. Web and static/native-interface builds are separate checks; they do not establish physical Android support.
