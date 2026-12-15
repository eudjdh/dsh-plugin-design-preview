# dsh-plugin-design-preview

A design-mockup preview and review loop for the DSH Web UI: the design appears
inside the assistant's reply as an inline card, with device frames, element
annotations and Codex-compatible variant carousels and design controls. The
right-sidebar tab remains a fallback when a file is opened directly.

The preview is review-first. A compact header shows the version, device/theme,
review state and the latest agent note; a floating dock draws boxes, arrows and
freehand marks; comments support threads, resolve/reopen, agent notes and
per-revision history with diff and restore. The agent reads and answers the
same review state through the `design_preview` tool, and verifies rendered
designs with the `design_preview_qa` visual QA tool (headless Chromium
screenshot plus console, error, overflow and broken-resource checks).

The bundled example is the **Aurora 星图 operations dashboard** — navigation, KPI
cards, a revenue chart, channel breakdown, orders and an activity feed, with 21
live Tweak controls. Write a self-contained `*.design.html`, ask the agent to
show it, and review the design in the reply the way you would review a
screenshot: pick elements or draw on the preview, discuss in threads, resolve
what was fixed, and send the open review into the chat as one instruction.

![Aurora operations dashboard](docs/images/design-preview.png)

## Requirements

- DSH Web `0.3.0-rc.2` or newer within the 0.3.x line (the plugin declares `engines.dsh: "^0.3.0-rc.2"`).
  The client preview runs on React 19, reads the standard `useTheme` slot prop, and follows the DSH Node.js requirement (`^24.22.3 || >=26.13.1`).
- `pnpm` for the profile install (`corepack enable pnpm`).
- A Chromium-based browser for the DSH Web UI. The visual QA tool also needs a
  Chromium executable on the host that runs `dsh web`: it discovers Playwright's
  Chromium cache and common Chrome/Chromium/Edge installs, and accepts an
  explicit path in `DSH_DESIGN_PREVIEW_CHROMIUM` (or
  `npx playwright-core install chromium`).

## Install

The repository is public. Install the tagged release from GitHub; `dsh plugin
add` installs the package and selects its bundle, and this wrapper also verifies
the selection:

```bash
corepack enable pnpm

# From the release tag
node scripts/install.mjs --profile web \
  --spec "git+https://github.com/eudjdh/dsh-plugin-design-preview.git#v0.5.0"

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
2. Review the card in the reply (or the same file in the right sidebar):
   - **Review-first header** — title, version chip (`v1`, `v2`, …), device ·
     theme, review state (empty / drafting / in review / all resolved / agent
     waiting), sync state (Synced / Connecting / Local only), the latest agent
     note and the comments/versions/agent-notes surface buttons.
   - **Review vs Interaction** — **Review** (标注) picks elements and draws
     annotations; **Interaction** (返回交互) uses the design's own controls.
     `R` toggles, `Esc` steps back.
   - **Annotation dock** — Point at element, Box, Arrow, Freehand and
     Screenshot / annotated image, plus Undo. Drag in the preview area to draw;
     shapes are stored in the captured viewport's CSS pixels. The dock appears
     in Review mode while the frame bridge is connected.
   - **Drafts vs Send feedback** — an element pick or drawn shape becomes a
     draft. **Add** commits it to the review (it syncs to the host and shows in
     the list/evidence); **Send feedback** adds a meaningful draft, then sends
     all open comments into the chat composer. Resolved comments are not sent.
     **Copy Markdown** exports the current review without sending.
   - **Comments** — each comment keeps its marker, element snapshot, captured
     view (viewport, theme, variant, Tweak values and interactions, so locating
     restores them), drawn evidence and a thread. Reply, resolve with an
     optional note, or reopen; filters narrow the list to All / Open / Resolved.
     If an element cannot be uniquely located, **Pick a new element** keeps the
     note. `Copy Markdown` and the storage-failure recovery remain.
   - **Annotated evidence** — comments with a drawn shape or element box show an
     evidence thumbnail. The dialog renders an annotated SVG of the captured
     viewport (element box and shapes), downloads SVG/PNG and copies the image.
     The preview runs in a sandbox, so it cannot capture design pixels; the
     rendered screenshot comes from the agent's QA tool.
   - **Agent notes** — notes the agent attaches to a revision, newest first,
     with revision and resolved-comment context; the latest note also appears
     in the header.
   - **Versions** — revision history newest first, each with version, comment
     and resolved counts. Open one read-only to see its comments, agent notes
     and a diff against the current review (added, removed, resolved, reopened,
     replies, edited comments, notes). Reopen a resolved comment in that
     revision, or bring its open comments into the current revision.
   - **Keyboard** — `R` review/interaction · `C` comments · `V` versions ·
     `N` agent notes · `P` point · `B` box · `A` arrow · `F` freehand ·
     `S` screenshot · `Esc` cancels or closes. Ignored while typing.
   - **Device** — fill, 390×844, 768×1024, 1280×800; zoom and fit-to-width.
     The Tweak panel keeps its 21 Aurora controls in three groups:
     - **页面外观** — accent, radius, density, font scale, card style, sidebar,
       activity feed, hero gradient and sparklines.
     - **收入趋势** — chart type (area/bar/line), time range (7/30/90 days),
       height, goal line, grid, chart color and legend.
     - **最近订单** — row count, row density, avatars, source column and status
       filter.
   - **Send to chat** — the button at the bottom of the comments panel inserts a
     Markdown review into the composer.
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
action to view the same file in the full Design Preview tab. The card and the
tab share comments and review state for the same workspace file.

### Review loop with the agent

The browser UI calls the host through the `design-preview` session command
(`ctx.remote.commands.execute`); the agent calls the `design_preview` tool.
Both land in one host review store, so there is no second operation path.

`design_preview({ action, designPath, ... })`:

| Action | What it does |
| --- | --- |
| `read` | Return comments, threads, resolutions, shapes, agent notes, versions and presence for a revision (the latest real revision when `revision` is omitted). |
| `wait` | Block until the user's next feedback changes the review (new/edited comment, reply, resolve/reopen, note, or revision), or until `timeoutMs` (1–600 s, default 120 s). Marks the design as `listening` while waiting and returns `waiting: false` with the new state. A **Send feedback**, reply or resolve wakes it. |
| `reply` | Append an agent reply to a comment thread (`commentId`, `text`). |
| `resolve` | Resolve or reopen comments (`commentIds`, optional `note`, `reopen: true`); records `resolvedBy: "agent"` and the resolution note. |
| `note` | Write an agent note for the revision (what changed), optionally resolving the addressed `commentIds`. The note appears in the header and the agent-notes surface. |
| `versions` | List the design's revision history. |

- `designPath` may be the workspace-relative path the agent wrote (for example
  `designs/aurora-dashboard.design.html`) or the absolute path the browser
  syncs under; both resolve to one store key.
- Omitting `revision` (or passing `"current"`) targets the latest real revision,
  never a placeholder state. Pass an explicit revision for an older one.
- A typical turn: publish the design → `read` → `wait` while the user reviews →
  apply the feedback, edit the file → `note` with what changed and the resolved
  ids → `read` again to confirm the new revision and keep `wait`ing. The bundled
  `dsh-design-mockup` skill teaches this workflow.
- Presence is counts only: `viewers`, `visible` and the number of uncommitted
  drafts, never draft text. `listening` is true while a `wait` is outstanding.

### Visual QA tool

`design_preview_qa({ path, viewport, theme, fullPage })` renders one workspace
HTML file in headless Chromium and returns a text report plus a PNG screenshot.

- **Viewports**: `desktop` 1280×800, `tablet` 768×1024, `mobile` 390×844.
- **Theme**: `light` or `dark` (emulates `prefers-color-scheme`, forces
  `color-scheme`, and matches the preview's `light-dark()` behavior).
- **Capture**: the viewport by default, or the whole scrollable page with
  `fullPage: true`.
- **Checks**: console errors, uncaught page errors, broken/failed subresources,
  images that failed or never loaded, horizontal overflow at the requested width
  (with offending elements), and load timeout. The result includes `ok` plus
  the raw lists and counts.
- **Image**: the report is a text block followed by an `ImageBlock` whose
  attachment comes from DSH's `attachments` service. If the attachment service
  is unavailable or rejects the image, the checks still return and the PNG is
  saved under `$DSH_HOME/cache/design-preview/qa`.
- **Chromium**: set `DSH_DESIGN_PREVIEW_CHROMIUM` to an explicit Chrome/Chromium
  executable, or rely on discovery (Playwright cache, the browser used by
  Playwright, then system Chrome/Chromium/Edge).

Use it to verify a design before claiming a visual fix — including the demo —
and inspect the failing lists when `ok` is false.

### Storage and sync

- **Host review store**: `$DSH_HOME/cache/design-preview/reviews.json`. It is
  keyed by the design's absolute path, then by content revision. Per revision
  it stores the comments (note, element snapshot, captured view, shapes, thread,
  resolution), agent notes, presence and `listening`; a per-design version
  ledger (newest 40) records version number, counts and timestamp. The store is
  written atomically and survives a browser refresh and a Host restart.
- **Browser copy**: the preview keeps its own comment list in `localStorage`,
  keyed by file **and content revision** (`dsh.designPreview.comments:<key>`),
  so edits stay instant and offline. The browser merges host-managed fields
  (threads, resolutions, agent notes, versions) on open, focus, panel opens and
  while a revision is actively being reviewed. When the host command is
  unavailable, the header shows **Local only** with a retry; changes apply
  locally and are pushed when the service returns.
- **Revisions**: a content edit starts a new revision (`v1` → `v2` → …) with a
  fresh comment list; earlier comments stay in **Versions** and can be reopened
  or restored into the current revision. Both the browser UI and the agent tool
  work on the same revision.
- **Annotated evidence** stays client-side (SVG/PNG generated from geometry).
  The QA screenshot lives in DSH's attachment store (or the QA cache above).
- Draft content is never stored on the host; only the draft count is reported as
  presence.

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
- No dev-server or localhost preview.
- The preview frame does not capture design pixels; annotated evidence is
  generated from the element box and drawn shape geometry. Rendered screenshots
  come from `design_preview_qa`.
- Files above 32 MiB are refused; invalid UTF-8 is reported.
- The inline card reads an existing workspace HTML file named by the fence; it
  does not paste the design into the message or execute any other fence body.
- Review presence is counts only (viewers, visible, draft count); there is no
  multi-user editing or shared cursor.

### Theme

The preview forces the used `color-scheme` from the DSH theme, so `light-dark()`
and the `data-dsh-theme` attribute follow the application. CSS
`@media (prefers-color-scheme)` cannot be overridden by any host — it still
follows the operating system — so designs should use `light-dark()` or
`[data-dsh-theme="dark"]`.

### Language

The preview's own chrome — header, dock, surfaces, banners, toasts, the inline
card's header and the feedback template — defaults to **Chinese** and can be
switched to English with the language selector at the right edge of the toolbar.
The choice is stored per browser. Labels a design supplies through `Tweak`
(`aria-label`, control labels, select options) are design content and stay as
authored; write them in the user's language.

## Security

Design documents are untrusted content. A `design-preview` fence only names a
workspace path; the file is read through the Session's authorized workspace-files
Remote. The document runs in an iframe with `sandbox="allow-scripts"` (no
`allow-same-origin`), so it cannot reach the application DOM, cookies, storage or
DSH APIs. A CSP restricts them to the CDN allowlist and sets `connect-src 'none'`,
so no `fetch`, XHR or WebSocket leaves the frame. The plugin itself sends nothing
anywhere.

Scripted previews follow the DSH **Developer tools** setting; when it is off the
tab explains why instead of running scripts.

The visual QA tool opens the design in a separate headless Chromium page with no
DSH session or API access; it can load whatever the design references, so treat
designs from untrusted sources with the same care as opening them in a browser.
Review comments, threads, notes and QA screenshots stay on the DSH host
(`$DSH_HOME`); QA screenshots attached to a tool result are stored by DSH's
attachment service.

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
example, review-loop and QA fixtures, and boundary fixtures. Pass `--home <directory>`
to choose the parent directory or `--keep` to retain the temporary directory.
The script imports a fixed assistant reply to verify inline-card interactions and
shared sidebar comments, plus a generated review-loop chat whose card is opened
in the sidebar, without calling a model. On DSH 0.3 that import opens
from **Settings → General → Data management** (Account menu → Settings → General
→ Import → Upload ZIP file); the e2e follows that path, dismisses the onboarding
and composer mode notice, and tolerates the `command/run` + `command/done` rows
the review UI and probe add to the chat. DSH 0.3 sometimes lists the imported
session only after a reload, so the e2e refreshes the app when needed.

Alongside the 0.4.0 coverage (Aurora rendering/interactions, Tweak controls,
carousel, version-aware comments, storage recovery, boundary fixtures, tab menu,
inline card), the e2e runs the review loop on its fixture:

- **Review-first UI**: header, review state, sync state, mode switch and dock,
  comments/versions/agent-notes surfaces, filters and evidence dialog.
- **Annotations and drafts**: box, arrow and freehand on one draft, host
  presence, **Add** vs **Send feedback**, and the resulting Markdown in the
  composer.
- **Threads and resolution**: user and agent replies, resolve with a note,
  reopen with a note, and the host store checks for each.
- **Agent tools**: the test-only `e2e-tool` session command (inserted through a
  `--patch` overlay in the throwaway profile) executes the real registered
  `design_preview` and `design_preview_qa` tools through `ctx.tools.execute`
  without a model call. It exercises `read`, `versions`, `reply`, `resolve`,
  `reopen`, `note`, `wait`/`listening` (woken by a user reply), workspace-relative
  paths and omitted revisions.
- **Versions**: a real content edit creates `v2` with its own comments; the
  fixture then syncs an older revision through the `design-preview` command to
  exercise the version list, all diff groups, reopen-in-version, restore into
  the current revision, and the read-only current-version view.
- **Visual QA**: a clean Aurora run (checks + attached PNG in the DSH attachment
  store) and a failure fixture that trips console errors, uncaught errors,
  broken resources, image failures and horizontal overflow while still attaching
  its screenshot.
- **Host state**: the review store file is checked for the browser's absolute
  design key, real revision keys (no placeholder), versions, threads,
  resolutions and notes.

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
5. draw a box/arrow/freehand, add it, reply in a thread, resolve/reopen it and
   check the agent note;
6. let the agent `read`/`wait`/`note`/`resolve` the review and confirm the UI
   updates;
7. check **Versions** diff, reopen and restore;
8. run `design_preview_qa` on a clean and a broken design and inspect the image;
9. toggle the app theme and check a `light-dark()` design;
10. start a new session and confirm the `dsh-design-mockup` skill is listed.

If a contract changed, the fix belongs in `src/client/platform.ts`,
`src/client/bridge/` or the structural adapters in `src/host/`.

## License

MIT
