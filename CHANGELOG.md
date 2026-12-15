# Changelog

## 0.6.0 — 2026-12-15

The v0.6 iteration on the 0.5.0 review loop, built on DSH 0.3.0-rc.2:
Tweak studio, design depth (screens/prototypes, component states, design
tokens), mirror-first review reads, accessibility QA and a screenshot
regression gate.

### Tweak studio

- The design-controls panel is now a full studio (`.dp-tweaks.dp-tweak-studio`,
  `role="dialog"`): undo/redo history with 600 ms coalescing for slider/number/
  hex edits (buttons plus Ctrl/⌘+Z, Shift+Ctrl/⌘+Z and Ctrl+Y; ignored in text
  fields/selects), reset-all and per-group reset, range + number dual inputs,
  color picker + hex input, sticky header and scrollable body, and a bottom-sheet
  layout on narrow panes.
- Compare section: diff against authored defaults, show-defaults preview with
  editing paused (restored on exit/unmount), and A/B snapshots that capture and
  restore values and the current variant.
- JSON round-trip: exports `{v:1, design, tokens?, tweaks:{...}, screen?, state?}`
  (pretty 2-space, download as `<stem>-tweaks.json`, copy, import file, apply
  pasted text); accepts legacy `{version:1, design?, controls}` and compact
  `{v:1,d,c}` payloads; unknown controls ignored, sliders clamped, selects
  validated, colors normalized; status messages report applied/ignored counts and
  invalid/empty JSON.
- URL sharing: `#dp-tweak=<base64url(JSON)>` carrying only changed controls and
  the design basename, preserving the query and other hash parameters; live
  address-bar sync while the Link section is open; copy/clear/restore, hashchange
  restore, `?dp-tweak=` and raw/percent-encoded fallbacks, 4096-character limit,
  and invalid payloads ignored. The hash never leaves the browser.
- Capture to comment: with an active draft or selected comment, the studio stores
  current Tweak + widget state into the comment's `interaction`; locate restores
  it; the button is disabled without a target.
- Focus/keyboard accessibility: focus moves into the dialog, Tab is trapped, Esc
  closes and returns focus to the trigger. The legacy `.dp-tweaks` selectors,
  control order (first range/color/checkbox, select index 3 and last), per-group
  `复位`, close label and inline-card compatibility are preserved.

### Design depth

- Screens/artboards: `data-dp-screens="switch"` plus
  `[data-dp-screen][data-dp-screen-label]` artboards; host `ScreensNavigator`
  (`[data-dp-screens]`, items, prev/next, `1 / 3` count, history back) is shown
  when screens are declared. In-frame `data-dp-goto` / `a[href="#id"]` links
  click through and push history; Review mode consumes the click as an
  annotation pick instead of navigating.
- Component states: `data-dp-states` + `data-dp-state` root attribute, host
  state selector, state persistence across screens, error-state retry, and
  captured `view.state` on comments.
- Design tokens: CSS `--dp-token-*` and `data-dp-tokens` attribute maps plus
  read-only Tweak-derived tokens; tokens panel (CSS/attribute/Tweak rows,
  swatches, edit, JSON export/copy/apply/invalid/reset/refresh) updates the
  frame's `:root` property and derived colors live; unsafe CSS values rejected;
  edits are preview-only and never rewrite the design file.
- Comment/pin views now carry `screen` and `state`; locate restores them and
  returning to the preview view restores the pre-locate screen/state.
- Aurora demo upgraded to three screens (总览 / 订单 / 分析), four states
  (default / loading / empty / error), prototype links and history, orders-screen
  filter, 20 editable tokens (17 CSS + 3 attribute), and the existing 21 Tweak
  controls; the default render is QA-clean at desktop light/dark, tablet and
  mobile. It also defers ResizeObserver chart renders to `requestAnimationFrame`
  so narrow inline cards do not raise `ResizeObserver loop` errors.
- Embedded `dsh-design-mockup` skill updated with the screen/state/token
  conventions and review workflow.

### Non-logging review reads (workspace mirror)

- The host mirrors each design's review entry next to the design file at
  `<designDir>/.design-preview/<basename>.review.json`
  (`{v:1, designPath, versions, states}`) on every write (sync, thread, resolve,
  note, presence). Writes are atomic and best-effort; the canonical store remains
  `$DSH_HOME/cache/design-preview/reviews.json`. `DSH_DESIGN_PREVIEW_MIRROR=0`
  disables mirror writes for fallback tests.
- The browser reads state/version detail from the mirror through DSH's
  workspace-files Remote (workspace-relative path resolved from the Session
  working directory), so mount, focus/visibility, polling while a surface/draft
  is open, version detail and sync pre-reads add **no** `design-preview` command
  rows to the chat. Writes and `wait` remain command-backed and still append rows.
- A missing, unreadable or malformed mirror transparently falls back to the
  command; a later write recreates the mirror. Review comments, threads, notes
  and presence are mirrored (no draft text or evidence).

### Visual QA: accessibility

- `design_preview_qa` now returns a required `value.accessibility` section:
  WCAG AA text contrast (4.5 normal / 3.0 large; large = ≥24px or ≥18.66px
  bold), 24×24 minimum target sizes with `touchGuidance`
  `{minimum:24, recommended:44, underRecommended}` (informational), image alt
  issues (missing/empty/linked-image), and font load/fallback issues. Lists are
  capped (12/10/10/10) while `counts` holds true totals.
- `ok` is true only when the existing structural checks pass **and** all four
  accessibility counts are 0; tool parameters and existing checks are unchanged.
  The text report gains Contrast/Small targets/Touch guidance/Image alt/Font
  sections, names them in the `FAILED — ...` headline, and clean runs include
  `Accessibility: contrast, target sizes, image alt, and fonts passed.`
- Aurora was fixed at the source for its reported issues (faint/status/accent
  inks, primary-button text cascade, search input height) and now passes clean
  at desktop light/dark, tablet light and mobile light. The QA fixture trips one
  contrast failure (`p#low-contrast` 4.48), one 20×20 target (`button#tiny-btn`),
  one missing alt (`img#missing-alt`) and two font issues (`QA Missing`
  load-failure + fallback).
- Scope limit: QA scans the active rendered page only; hidden screens and
  hover/dynamic states are skipped (covered for Aurora by interaction checks and
  the `screens-prototype` baseline, not by contrast/target scans).

### Keyboard, focus and mobile accessibility

- Evidence preview is modal (`role="dialog"`, `aria-modal="true"`), focuses its
  close control, closes on Escape and returns focus to the evidence thumbnail.
- Review shortcuts (`C`/Escape open/close comments, `R` toggles Review) are
  covered; single-key shortcuts are ignored while typing in a note field.
- The inline card at 390×844 is verified for no horizontal overflow, labelled
  dock tools, 24px minimum targets, a bottom-sheet comments surface, layered
  Escape (exit Review, then close sheet), and a clean script-error state.

### E2E, screenshot regression gate and docs

- `scripts/e2e.mjs` now runs **189 checks** (0 failures), keeping the 0.4/0.5
  coverage (the early "read logs a row" check is now the mirror-first
  zero-state-rows assertion, with writes still verified to log rows) and adding
  Tweak studio, design depth, mirror/non-logging reads, QA accessibility (clean
  Aurora desktop + mobile, failing fixture), keyboard/focus/mobile a11y, and
  screenshot regression.
- New screenshot baselines in `scripts/e2e-baselines/` with `manifest.json`:
  `review-first.png` (647×862), `tweak-studio.png` (647×862),
  `screens-prototype.png` (647×862), `mobile.png` (319×442). Comparison requires
  exact dimensions, per-channel tolerance 12 and ≤0.3% differing pixels; failures
  write actual/baseline/diff PNGs + diff JSON under `.test-artifacts/screenshots/`.
  `--update-baselines` (or `E2E_UPDATE_BASELINES=1`) regenerates them.
- The test-only `e2e-tool` probe gained a `session-stats` action that reads the
  live Session event log (`command/run` rows and args), so mirror assertions do
  not depend on virtualized chat DOM rows. Mirror checks allow debounced
  `presence` writes while requiring zero `state`/`versions` rows.
- DSH 0.3 adaptations kept (import dialog/stale session reload, composer notice,
  command rows) and added: workspace-relative path via `useSessions` working
  directory (absolute mirror-path tolerance as safety net), clipboard permissions
  for copy tests, and composer-targeted Escape so closing the slash menu cannot
  close review surfaces. Existing import/QA/review fixtures remain unchanged
  apart from the added QA a11y fixture image and assertions.
- README.md and README.zh.md rewritten for v0.6.0: Tweak studio, design depth,
  accessibility, workspace mirror/storage, QA accessibility and scope, screenshot
  baselines/tolerances, keyboard/focus/mobile, DSH 0.3 adaptations, release
  checklist and compatibility checklist; install pins `v0.6.0`.

### Verification

- `npx tsc --noEmit`: clean.
- Unit suite: **370 tests across 21 files** (including Tweak studio 35, QA 67,
  design-depth screens/prototypes/tokens/Aurora suites, design-path, review
  mirror/sync, and the existing 0.4/0.5 suites).
- `node scripts/check-dsh.mjs --version 0.3.0-rc.2`: compatible (typecheck +
  370/370 tests).
- `node scripts/e2e.mjs --port 3097 --update-baselines` then a normal compare
  run: **189 checks, 0 failures**, four baselines matching; Aurora QA clean on
  desktop/mobile; mirror focus/poll/older-version reads add zero state/versions
  rows.
- Review-sync deletion race hardened: accepted syncs keep tombstones/pending
  overrides for ids the host still reports, so a poll racing a debounced push
  cannot resurrect a deleted comment (regression test in review-mirror).
- Remaining limits: QA a11y covers the active rendered screen only; screenshot
  baselines are sensitive to Chromium/font/OS changes; prototype history and
  screen/state/token/Tweak edits are session/preview state (not persisted or
  written back); the workspace mirror is workspace-readable; automated a11y is a
  regression guard rather than a full WCAG audit.

## 0.5.0 — 2026-12-15

The P0/P1 review-loop iteration, built on the 0.4.0 + DSH 0.3.0-rc.2 baseline.

### Host review loop

- Persistent review store at `$DSH_HOME/cache/design-preview/reviews.json`,
  keyed by design path and content revision, with atomic writes and a per-design
  version ledger (newest 40). It survives a browser refresh and a Host restart.
- One shared operation set with two callers: the browser-callable
  `design-preview` session command (via `ctx.remote.commands.execute`) and the
  agent-callable `design_preview` tool (`read`, `wait`, `resolve`, `reply`,
  `note`, `versions`). Both write the same store.
- Threaded replies with author, resolve/reopen with a note, agent notes that can
  resolve the comments they address, presence counts, `listening`, and the
  `wait` long poll woken by the user's next feedback (a comment, reply, resolve
  or note).
- Workspace-relative and absolute design paths resolve to one store key, and an
  omitted/`"current"` revision resolves to the latest real revision instead of
  creating a placeholder state.
- The embedded `dsh-design-mockup` skill now teaches the review loop
  (`design_preview`) and visual QA (`design_preview_qa`) workflow.

### Client review UI

- Review-first surface: compact header (title, version chip, device · theme,
  review state, sync state, latest agent note), Review vs Interaction modes, a
  floating annotation dock (Point at element, Box, Arrow, Freehand,
  Screenshot / annotated image, undo), keyboard shortcuts, and a bottom sheet on
  narrow panes.
- Comments: user/agent reply threads, resolve/reopen with a note, All/Open/
  Resolved filters, drafts with **Add** / **Discard** separate from **Send
  feedback**, evidence thumbnails and an annotated SVG/PNG/copy dialog, and an
  attachment chip for host-supplied images. The 0.4.0 locate, reselect,
  archived-comment import, storage-recovery and Markdown export flows remain.
- Agent-notes surface with revision/latest/resolved context; versions surface
  with the revision list, read-only detail, diff groups (added, removed,
  resolved, reopened, replied, edited, notes), reopen-in-version, restore of
  open comments into the current revision, and a read-only current view.
- Browser ↔ host sync through the `design-preview` command: reads on open and
  focus, debounced pushes for local edits, awaited reply/resolve actions,
  polling only while a review surface, draft, agent-waiting state or the 90s
  post-Send watch is active, and a local-only fallback with retry when the host
  command is unavailable.
- Existing 0.4.0 first-class selectors/classes and the inline card/sidebar
  comment sharing are preserved.

### Visual QA tool

- `design_preview_qa({ path, viewport, theme, fullPage })` renders a design in
  headless Chromium via `playwright-core` at desktop 1280×800, tablet 768×1024
  or mobile 390×844, in light or dark scheme, viewport or full page.
- Structural checks: console errors, uncaught page errors, broken/failed
  subresources, image load failures, horizontal overflow at the requested width
  with offending elements, and load timeout; returned as raw lists plus counts
  and an overall `ok`.
- Output renders a text report followed by a PNG `ImageBlock` attached through
  DSH's `attachments` service; when attachments are unavailable the checks still
  return and the PNG is saved under `$DSH_HOME/cache/design-preview/qa`.
  `DSH_DESIGN_PREVIEW_CHROMIUM` selects an explicit Chromium executable.

### Verification and demo

- Unit suite: 220 tests covering the host store/command/tool (18), the review
  UI/sync/annotations/evidence/versions (69), the QA renderer/tool (55), and the
  existing 0.4.0 suites. The DSH 0.3.0-rc.2 compat check passes on the final
  tree: type check ok, 220/220 tests, `check-dsh: DSH 0.3.0-rc.2 is compatible`.
- The e2e keeps the 0.4.0 flow on DSH 0.3.0-rc.2 and adds the review loop:
  review-first UI, box/arrow/freehand drafts vs Send feedback, threads, user and
  agent resolve/reopen, agent notes, `wait`/listening woken by a user reply,
  real second revision, version list/diff/reopen/restore, host store checks, and
  the `design_preview_qa` clean and failing runs with image attachments. Agent
  tools are executed through a test-only `e2e-tool` session command inserted by
  a `--patch` overlay in the throwaway profile, so no model call is needed.
- The e2e imports a generated second chat export (built in-memory as a
  store-only ZIP; no checked-in fixture change) whose assistant reply shows the
  review fixture, opens that card in the sidebar, and runs the tools/QA commands
  from that real chat session.
- DSH 0.3 UI adaptations in the e2e: dismiss the chat-import result ("Done"
  before the imported session is listed), dismiss the composer agent-preset
  notice before typing slash commands, tolerate the `command/run` +
  `command/done` rows that UI review sync and probe commands add to the chat,
  and reload the app once when DSH hasn't refreshed the session list after an
  import.
- The Aurora demo remains usable and passes the QA checks at desktop 1280×800.
- Final run: `node scripts/e2e.mjs --port 3138` — 97 checks, 0 failures, all
  passed on DSH 0.3.0-rc.2 with the final `lib/`.

## 0.4.0 — 2026-12-15

- DSH 0.3 support: `engines.dsh` is now `^0.3.0-rc.2`; the devDependencies track
  DSH 0.3.0-rc.2 and Cordis 4.2; Node.js follows DSH (`^24.22.3 || >=26.13.1`).
- Client plugins run on React 19: `react`/`react-dom` and the type packages moved
  to 19.3.
- The preview reads the slot's standard `useTheme` prop (the DSH 0.3 theme
  change) and injects `theme`; the body-attribute hook remains as a fallback.
- The e2e follows the DSH 0.3 UI: the DeepSeek chat import lives under
  Settings → General → Data management (Account menu → Settings → General →
  Import → Upload ZIP file); the retired chat-import row is no longer inserted;
  the onboarding close is handled.
- Review and recovery (the unreleased work after 0.3.1): comments capture
  viewport, theme, variant and Tweak values and locating restores them; archived
  comments can be imported; Copy Markdown; storage-failure recovery; Pick a new
  element; the inline card shares comments with the sidebar and restores normal
  clicks; the design's own actions (Aurora report/export) are covered.
- Verification: 78 unit tests, the DSH 0.3.0-rc.2 compat check, and the full e2e
  pass.

## 0.3.1 — 2026-12-10

- Comments are keyed by file **and content revision**: editing a design starts a
  fresh review instead of carrying stale pins into the new layout.
- Sending feedback leaves annotation mode, so the next click on the design
  interacts with the page instead of opening another pin.
- A `Tweak` control whose `onChange` throws now surfaces a preview error instead
  of silently appearing to do nothing.
- The bundled skill now requires real primary interactions (tabs, filters,
  toggles) and a defensive `onChange`; its checklist covers both.

## 0.3.0 — 2026-12-03

- The design preview now renders **inside the assistant's chat reply** as an
  inline card, driven by a `design-preview` Markdown fence that names the
  workspace HTML file. The card is part of the message, so reload, resume and
  fork restore it from the Session log.
- The card reuses the same preview surface as the tab: device frame, zoom,
  annotation, per-file comments, design controls, Send to chat and the zh/en
  switch. It expands to 75% of the viewport.
- The embedded `dsh-design-mockup` skill now appends the `design-preview` fence
  after writing the file, so the model shows the design in its reply.
- The right-sidebar **Design preview** tab is kept as a fallback for direct file
  opens; `.design.html` still claims the extension band.
- DSH 0.2.2+ (the card uses `conversation.chat.markdown.fence`); the
  devDependencies and `engines.dsh` moved to `0.2.2-rc.5`, and
  `@deepseek-ai/cordis` to `~4.1.0`.
- Fence bodies accept a bare workspace path, `path:`/`title:`/`height:` lines, or
  the same keys as JSON; an invalid body falls back to the plain code block.
- The bundled example is the **Aurora 星图 operations dashboard**
  (`designs/aurora-dashboard.design.html`): navigation, KPI cards, a live
  revenue chart, channel breakdown, orders and an activity feed, with 21 Tweak
  controls across page chrome, the chart and the orders table. The three
  previous demo designs are removed, and the README tutorial and screenshot
  follow the new example.
- The e2e copies the example into its throwaway workspace and generates a small
  carousel fixture, then removes both temporary files. It also covers the
  boundary fixtures: invalid UTF-8 (decode error), a complete HTML document
  (inline script and theme) and relative assets (banner plus the built-in
  preview fallback).

## 0.2.0 — 2026-12-01

- The plugin's own UI now defaults to **Chinese** and has a persisted 中文/English
  selector in the toolbar, independent of the DSH locale.
- Carousel chrome and the Tweak panel's fallback group name follow that
  language; design-supplied `Tweak` labels remain design content.
- **Send to chat** moved from the toolbar to the bottom of the comments panel,
  with a count hint; the toolbar gained the language selector in its place.
- Demo fixtures and the mockup skill now use Chinese labels for design controls.

## 0.1.0 — 2026-12-01

First usable version.

- A dedicated right-sidebar tab claims `*.design.html` at the extension band;
  every other HTML file keeps the built-in preview.
- Tab context menu entry **Open as design preview** opens any `.html` file in
  this tab through `openResource(address, { kind })`.
- Sandboxed Blob frame (`allow-scripts`, no `allow-same-origin`) with a CSP that
  allowlists CDN assets and blocks all network connections.
- Frame bridge installs `Tweak`, `window.openai`, a `matchMedia` patch and the
  `color-scheme` override before the design's own scripts run.
- Device presets (fill, 390×844, 768×1024, 1280×800), zoom and fit-to-width.
- Element annotation with pins, comment sheet, per-file comment storage and
  stale-comment detection after edits.
- Codex-compatible `.viz-carousel` with previous/next, counter and named picker.
- Design controls for slider, color, toggle and select, with reset.
- **Send to chat** builds a Markdown review and inserts it into the composer via
  `requestDraftInitialization`, with `setDraft` and clipboard fallbacks.
- English and Chinese copy, following the DSH locale.
- One embedded Host skill (`dsh-design-mockup`) teaching the model the format.
- Compatibility tooling: `scripts/check-dsh.mjs` type-checks against another DSH
  version, and `scripts/e2e.mjs` drives a throwaway profile end to end.

### Known limitations

- Self-contained documents only: sibling CSS/JS, CSS `url()` assets and runtime
  `fetch` are not supported (reported, with a switch to the built-in preview).
- CSS `@media (prefers-color-scheme)` cannot follow the app theme; use
  `light-dark()` or `[data-dsh-theme]`.
- Area selection, comment threads and cross-device comment sync are not in this
  version.
