# dsh-plugin-design-preview

A design-mockup preview for the DSH Web UI: the design appears inside the
assistant's reply as an inline card, with device frames, element annotations, and
Codex-compatible variant carousels and design controls. The right-sidebar tab
remains a fallback when a file is opened directly.

The bundled example is the **Aurora 星图 operations dashboard** — navigation, KPI
cards, a revenue chart, channel breakdown, orders and an activity feed, with 21
live Tweak controls. Write a self-contained `*.design.html`, ask the agent to
show it, and review the design in the reply the way you would review a
screenshot — pick an element, leave a comment, and send the whole review into the
chat composer as one instruction.

![Aurora operations dashboard](docs/images/design-preview.png)

## Requirements

- DSH Web `0.3.0-rc.2` or newer within the 0.3.x line (the plugin declares `engines.dsh: "^0.3.0-rc.2"`).
  The client preview runs on React 19, reads the standard `useTheme` slot prop, and follows the DSH Node.js requirement (`^24.22.3 || >=26.13.1`).
- `pnpm` for the profile install (`corepack enable pnpm`).
- A Chromium-based browser for the DSH Web UI.

## Install

The repository is public. Install the tagged release from GitHub; `dsh plugin
add` installs the package and selects its bundle, and this wrapper also verifies
the selection:

```bash
corepack enable pnpm

# From the release tag
node scripts/install.mjs --profile web \
  --spec "git+https://github.com/eudjdh/dsh-plugin-design-preview.git#v0.4.0"

# Or from a local checkout while developing
node scripts/install.mjs --profile web \
  --spec "link:/absolute/path/to/this/repo"
```

The script runs `dsh plugin --profile web add <spec>` and ensures the package is
listed in `dsh.profile.bundles` in `$DSH_HOME/profiles/web/package.json`.
Restart `dsh web` once; later changes hot-reload.

Git-based installs must run from the CLI: the Web install dialog runs the
package manager in a scrubbed environment.

## Use

The example is [`designs/aurora-dashboard.design.html`](designs/aurora-dashboard.design.html).
Ask the agent to show that file, or ask for a new design in the same style.

1. Ask the agent for a design; it writes the file and appends a `design-preview`
   fence, so the card appears in its reply (the bundled skill teaches it the
   format).
2. Review the card in the reply:
   - **Device** — fill, 390×844, 768×1024, 1280×800; zoom and fit-to-width.
   - **Annotate** — click an element to pin a comment. Select **Return to interaction** or press Esc to use the design's controls again.
   - **Comments** — new comments capture the viewport, theme, variant and design control values for locating later. If an element cannot be uniquely located, **Pick a new element** keeps the existing note. Each file version has its own comments. The **Archived comments** section lets you import comments saved before version tracking.
   - **Copy Markdown** — export feedback from the comments panel. If browser storage fails, the preview reports that the edits are held in this tab and offers to retry or copy them.
   - **Design controls** — the Tweak panel. The Aurora example declares 21
     controls in three groups:
     - **页面外观** — accent, radius, density, font scale, card style, sidebar,
       activity feed, hero gradient and sparklines.
     - **收入趋势** — chart type (area/bar/line), time range (7/30/90 days),
       height, goal line, grid, chart color and legend.
     - **最近订单** — row count, row density, avatars, source column and status
       filter.
   - **Send to chat** — the button at the bottom of the comments panel inserts a Markdown review into the composer.
   - **Expand** — grow the card to 75% of the viewport; collapse it back.
3. The same file also opens in **Design preview** in the right sidebar, a
   fallback when a file is opened directly. Any other `.html` file keeps the
   built-in preview; use that tab's context menu → **Open as design preview** to
   view it here instead.

### Inline card

The card is rendered by a `design-preview` Markdown fence in the assistant's
reply. The bundled example uses:

````
```design-preview
path: designs/aurora-dashboard.design.html
title: Aurora 星图 · 运营看板
```
````

The body is the workspace-relative path. Optional `title: ...` and
`height: 360-900` lines are allowed, or a JSON object with `path`, `title` and
`height`. A body that is not a workspace `.html` path falls back to a plain code
block; a valid path to a missing file renders an error card with Retry. The card
is part of the reply, so reload, resume and fork restore it from the Session log.
It re-reads the file when the window regains focus and has a Reload button.

The card is as wide as the conversation column. Expanding adds height, not width;
close the right sidebar to widen the chat, or use the header's open-in-sidebar
action to view the same file in the full Design Preview tab.

### What a design may use

- Self-contained HTML, CSS and JS; fragments (no `<html>` wrapper) or complete
  documents.
- CDN assets from the allowlist: `cdn.tailwindcss.com`, `cdn.jsdelivr.net`,
  `unpkg.com`, `esm.sh`, `fonts.googleapis.com`, `fonts.gstatic.com`.
- `.viz-carousel` with `data-variant` children — the preview supplies the
  previous/next controls, counter and named picker. (The Aurora example does not
  use a carousel; the feature is still available.)
- `new Tweak({ container, onChange })` — the preview renders the panel; the
  design only declares controls. The Aurora example uses three groups and 21
  controls, including a live revenue chart, table filters and the page chrome.
- `window.openai` — `theme`, `widgetState`/`setWidgetState`,
  `sendFollowUpMessage`, `openExternal`.

### What it does not do

- No sibling `.css`/`.js`, CSS `url()` assets, ES-module relative imports or
  runtime `fetch`. Relative references are detected and reported, with a
  one-click switch to the built-in HTML preview.
- No dev-server or localhost preview, no browser automation, no screenshots.
- Files above 32 MiB are refused; invalid UTF-8 is reported.
- The inline card reads an existing workspace HTML file named by the fence; it
  does not paste the design into the message or execute any other fence body.

### Theme

The preview forces the used `color-scheme` from the DSH theme, so `light-dark()`
and the `data-dsh-theme` attribute follow the application. CSS
`@media (prefers-color-scheme)` cannot be overridden by any host — it still
follows the operating system — so designs should use `light-dark()` or
`[data-dsh-theme="dark"]`.

### Language

The preview's own chrome — toolbar, panels, banners, toasts, the inline card's
header and the feedback template — defaults to **Chinese** and can be switched to
English with the language selector at the right edge of the toolbar. The choice is stored per
browser. Labels a design supplies through `Tweak` (`aria-label`, control labels,
select options) are design content and stay as authored; write them in the
user's language.

## Security

Design documents are untrusted content. A `design-preview` fence only names a
workspace path; the file is read through the Session's authorized workspace-files
Remote. The document runs in an iframe with `sandbox="allow-scripts"` (no
`allow-same-origin`), so it cannot reach the application DOM, cookies, storage or
DSH APIs. A CSP restricts them to the CDN
allowlist and sets `connect-src 'none'`, so no `fetch`, XHR or WebSocket leaves
the frame. The plugin itself sends nothing anywhere.

Scripted previews follow the DSH **Developer tools** setting; when it is off the
tab explains why instead of running scripts.

## Development

```bash
npm install
npm run build        # lib/index.js + lib/client.js
npm run watch        # rebuild on change; client-HMR picks it up
npm run typecheck
npm test
npm run e2e          # headless end-to-end against a throwaway profile
```

The e2e creates an isolated DSH profile and workspace, then copies in the Aurora
example and boundary fixtures. Pass `--home <directory>` to choose the parent
directory or `--keep` to retain the temporary directory. The script imports a
fixed assistant reply to verify inline-card interactions and shared sidebar
comments without calling a model. On DSH 0.3 that import opens from
**Settings → General → Data management** (Account menu → Settings → General →
Import → Upload ZIP file); the e2e follows that path. The tests also cover
comment versions, the tab-menu entry, invalid UTF-8, full documents and the
built-in-preview fallback for relative assets.

`lib/` is committed on purpose: a Git dependency is installed with pnpm, which
blocks dependency build scripts, so the repository must ship its build output.
Never add a `prepare` script.

### Compatibility with a new DSH

```bash
node scripts/check-dsh.mjs --version 0.3.0-rc.2
```

The script installs that version's published type packages into `.compat/` and
runs the type check and unit tests against them. It catches renamed services,
slots and signatures; then run the runtime checklist from the plan:

1. ask for a design and confirm the `design-preview` card appears in the reply;
2. open a `*.design.html` directly and check the sidebar tab fallback;
3. open a plain `.html` and use **Open as design preview**;
4. annotate one element in both surfaces and send feedback;
5. toggle the app theme and check a `light-dark()` design;
6. start a new session and confirm the `dsh-design-mockup` skill is listed.

If a contract changed, the fix belongs in `src/client/platform.ts` or
`src/client/bridge/`.

## License

MIT
