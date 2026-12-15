# Changelog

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
