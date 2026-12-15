# Changelog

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
