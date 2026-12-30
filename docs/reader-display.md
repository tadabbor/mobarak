# Reader display quick access

The toolbar eye opens `ReaderDisplayMenu`, a non-modal Radix popover with
collision handling, Escape/outside dismissal, and focus restoration. It uses
the application's existing theme tokens in both paper and night themes.

`ReaderDisplayControls` shares the mode and font controls with `SettingsScreen`.
Mode changes still call `page.tsx`'s `switchMode` and `useReadingRoute`; translation
visibility and font scale still belong to `useReaderPresentation`. Reader punctuation defaults to on and is stored separately in `mushaf.punctuation`. The eye menu places it below translation.
The quick translation switch
uses the existing Arabic ayn/Latin A icon; the toolbar trigger uses an eye.

The native range input supports keyboard and touch and uses the existing
`reader-settings` limits. Browser coverage in `reader-display.spec.cjs` checks
viewport bounds, preferences after reload, shared settings, route preservation,
and Escape/focus behavior. Existing reading-mode and scale tests cover the
settings placement.

## Font calibration and mode memory

Continuous reading uses `readerFontSize` (22px at 100%). The range, buttons,
pinch and Ctrl/wheel adjust flow only. `useReaderPresentation` preserves
`mushaf.scales.v1` and the legacy `mushaf.scale` fallback. The old mushaf
scale remains stored but does not control fixed lines. Both settings and
the toolbar display the same automatic sizing notice in mushaf mode.

`MushafPage` keeps source lines and measures unshrinkable runs in the DOM,
subtracting the measured width of fixed verse ornaments before sizing
the words. After the opening spread, the reference size is the usable
width divided by 17.5, independent of page density. Measure eligible Hafs
joining strokes, preferring one per word before using additional sites
on sparse rows. Protect ligatures and Quranic carriers. Redistribute
strokes from the original spelling on resize. The target space is 0.18 em.
After 0.34 em, try additional joins before distributing remaining space
between words. Keep both margins aligned, including on the opening spread.
Only short final lines from Quraysh onward and the penultimate line of
An-Nas may stay centered. Source words, search coordinates and clipboard
formatting stay unchanged. Equal-height rows distribute spare vertical
space within the frame.

The localized page number sits between the juz and hizb on the bottom
border above any translation. Show ranges on pages that cross boundaries.
The section provides the accessible page name. The eight-pointed mark
precedes the first word of each quarter. Its center shows the fraction,
with a full accent at a new hizb. `hizb-quarters.json` groups the Madani
starts by hizb for both reading and practice. It follows the 199 inline
۞ marks (including Al-Hijr 49) plus 41 surah openings, cross-checked
against the Hafs list in quran-meta 7.1.0. The source takes precedence
where the latter lists Al-Hijr 50.

`AyahMarker` and the shared `.ayah-marker` theme styles control verse
numbers across reading modes. The drawer and surah titles share
`SurahRevelation`. Details and search scopes follow the same seven
Madinan groups in `revelation.ts` as the icons.

The fit runs again on width
and font changes before calculating comparison and analysis rectangles.
Height can grow. With translation enabled, translations follow each page
so the Arabic line map stays intact. The virtual reader records the visible
line during scrolling for restoration when the window changes size.
`mushaf-render.spec.cjs` compares the actual reading viewport with content
bounds, including rotation. `reader-font-memory.spec.cjs` checks flow recall.

The Reading tab uses `ReadingPreview` with 94:6 or lines 13–15 of page 596.
`ReaderDisplayControls` shares mode, size, theme and translation with the eye
menu. Only settings adds the wake-lock control and expandable color editor.
The editor starts on the active palette. Its own paper/night switch previews,
edits and resets either palette independently of the reading preference.
The collapsed strip always reflects the active theme. The editor warns below
4.5:1 contrast for body text on the page, sheet or highlights. Language
and calendar settings retain their existing preference owners.

## Responsive reader layout

Use `useReaderDesktop` for behavior and the matching 1024 CSS pixel breakpoint
for layout. A resized browser and the desktop shell follow the same rules.
Keep the query, selected word, active range and history in their existing
owners. A layout change alone must never add a history entry.

- Put navigation and discovery tools in the right slot. Use `showSide` in
  `page.tsx` to switch tools. The menu button always goes to the tools root.
  Switching away from comparison keeps its range and highlights until dismissed.
- Put analysis on the left. Keep the same `RootPanel` mounted when switching
  right-hand tools. Its width and the navigation width have separate storage
  keys. The reader reserves 380 pixels for text when both panes are open.
  On narrow screens the drawer and bottom sheet take turns. Height and
  minimization only apply to the sheet.
- Keep the toolbar and reading surface interactive while a tool is docked.
  Apply comparison changes live and show the gesture hint immediately.
  Use a modal for tasks requiring an exclusive decision.
- Start from one mobile control tree and shared interaction state. Express
  wide layout transformations in CSS and reader slots. Keep the back action
  available at both widths. Only input content swaps the microphone for clear.
- Show the quick field in the desktop toolbar. Activate its existing search
  session on focus. Use the left pane for advanced filters and keep the result
  list independently scrollable. Preserve the same filter state on resize.

- Keep secondary controls and return bands inside the reading column. Opening
  them must leave the toolbar and the tops of both side panels in place.
  A direct destination uses ordinary history. Only a text match starts a
  quick-search journey with an origin chip and a dismiss action.
- In the desktop filter pane, render choice groups inline under headings.
  Use the same values and callbacks for compact mobile popovers. Keep the
  mobile expansion preference separate. Put search examples in Settings.

- Fit the toolbar field to the intersection of its free slot and the Quran
  text column. Measure both edges again after resizing or docking a pane.
  Reserve intrinsic width for repetition counts and give the rest to words.
- On desktop keep advanced settings and filters in the full-height aside.
  Use FilterGroup for titled sections with an icon and a collapsed summary.
  Do not mount a second settings trigger in the field or the browse dock.
- Use the comparison side color tokens for interval links and occurrence
  highlights. Moving to a range must keep the relation URL intact.

Exercise both sides of the breakpoint in `tests/e2e/desktop-workspace.spec.cjs`.

## Inline verse numbers

`AyahMarker` shapes a single Arabic-Indic digit run with the bundled Hafs
font. The notebook editor and image export use the same `ayahMarker`
descriptor. The ornament uses a fixed 30 CSS pixel font size across both
readers, the preview and the notebook, independent of line fitting and the
flow slider. The minimum hit area is 24 CSS pixels per side. In both readers,
activating a number opens the verse tab. The notebook keeps its own selection
gestures. Folios, translation labels and clipboard references still use the
interface locale.

## Language and calendar

The settings screen groups the interface locale, translator and calendar
in three rows. Changing the interface locale keeps the selected translator.
The initial onboarding suggestion can still select both together. The
translation picker uses compact native filters so its results stay reachable
on narrow screens. Bundled translations are identified as included. Optional
translations use the download library's inventory and queue. The calendar
shows the current local date using the selected calendar.

The reading screen switch omits explanatory text when off. The unsupported,
waiting, active, failure and retry states remain available.

Changing the reader punctuation preference invalidates the measured flow
edges, translation fragments and Mushaf lines even when the frame stays
the same size. A closing mark supplies the optical edge in flow mode.
The regular Mushaf spread reserves half an em for marks when enabled.
The opening spread continues to use its own fitted size.
