# Changelog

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
