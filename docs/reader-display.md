# Reader display quick access

The toolbar eye opens `ReaderDisplayMenu`, a non-modal Radix popover with
collision handling, Escape/outside dismissal, and focus restoration. It uses
the application's existing theme tokens in both paper and night themes.

`ReaderDisplayControls` shares the mode and font controls with `SettingsScreen`.
Mode changes still call `page.tsx`'s `switchMode` and `useReadingRoute`; translation
visibility and font scale still belong to `useReaderPresentation`. No new storage
keys or parallel navigation state are introduced. The quick translation switch
uses the existing Arabic ayn/Latin A icon; the toolbar trigger uses an eye.

The native range input supports keyboard and touch and uses the existing
`reader-settings` limits. Browser coverage in `reader-display.spec.cjs` checks
viewport bounds, preferences after reload, shared settings, route preservation,
and Escape/focus behavior. Existing reading-mode and scale tests cover the
settings placement.

## Font calibration and mode memory

Both surfaces use `readerFontSize` (22px at 100%). Mushaf never silently fits
the font downward: fixed source lines expand their page's width and the local
RTL horizontal scroll container exposes the full line. Vertical virtualization
and source line grouping remain unchanged; the application itself does not
overflow horizontally.

`useReaderPresentation` owns independent scales under the append-only
`mushaf.scales.v1` key (`{mushaf, flow}`). Missing values migrate from the existing
`mushaf.scale`; that legacy key retains the last edited value for compatibility.
Changing mode selects its remembered value without overwriting the other one.
Slider, settings buttons, pinch and Ctrl/wheel all update the active mode.
Persistence happens after the edit, without a delayed write that could outlive
a quick mode change. `reader-font-memory.spec.cjs` checks rendered pixel sizes,
mode round trips, reload, and local horizontal overflow at large font sizes.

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
