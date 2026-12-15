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
screenshot plus console, error, overflow, broken-resource and accessibility
checks).

v0.6 adds a full **Tweak studio** (undo/redo, compare/defaults, JSON and URL
sharing, capture into comments), **design depth** (multi-screen designs with
click-through prototypes, component states and design tokens), a **workspace
review mirror** so browser state reads no longer log `design-preview` command
rows in the chat, WCAG-oriented accessibility checks in QA, and a
**screenshot regression gate** for the key UI states.

The bundled example is the **Aurora 星图 operations dashboard** — navigation, KPI
cards, a revenue chart, channel breakdown, orders and an activity feed, with 21
live Tweak controls, three screens (总览 / 订单 / 分析), four component states
(default / loading / empty / error) and CSS/attribute design tokens. Write a
self-contained `*.design.html`, ask the agent to show it, and review the design
in the reply the way you would review a screenshot: pick elements or draw on the
preview, try states and screens, discuss in threads, resolve what was fixed,
and send the open review into the chat as one instruction.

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
  --spec "git+https://github.com/eudjdh/dsh-plugin-design-preview.git#v0.6.0"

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
      view (viewport, theme, variant, screen, component state, Tweak values and
      interactions, so locating restores them), drawn evidence and a thread.
      Reply, resolve with an optional note, or reopen; filters narrow the list
      to All / Open / Resolved. If an element cannot be uniquely located,
      **Pick a new element** keeps the note. `Copy Markdown` and the
      storage-failure recovery remain.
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
      `S` screenshot · `Esc` cancels or closes. Ignored while typing. In the
      Tweak studio: Ctrl/⌘+Z undo, Shift+Ctrl/⌘+Z or Ctrl+Y redo, Esc closes,
      Tab stays inside the dialog. The evidence dialog is modal, focuses its
      close control and restores focus to the thumbnail on Escape.
    - **Device** — fill, 390×844, 768×1024, 1280×800; zoom and fit-to-width.
    - **Screens and prototypes** — designs that declare screens get a bar under
      the toolbar listing them (Aurora: 总览 / 订单 / 分析) with previous/next, a
      `1 / 3` count and history **back**. In-frame `data-dp-goto` links or
      `a[href="#screen"]` click through and push history; Review mode consumes
      those clicks as annotation picks instead of navigating. Comments record
      the active screen, and locating or returning to the preview view restores
      it. See [Design depth](#design-depth-screens-prototypes-states-and-tokens).
    - **Component states** — designs declaring `data-dp-states` get a state
      selector (Aurora: default / loading / empty / error). Selecting a state
      re-renders the frame, persists across screens and exposes an error-state
      retry; comments record the active state and locate restores it.
    - **Design tokens** — the **设计令牌** button opens the tokens panel: CSS
      `--dp-token-*` properties, `data-dp-tokens` attribute tokens and live
      read-only Tweak values. Edit values (color swatches for `#rrggbb`),
      copy/export the JSON document, apply a pasted JSON document or reset to
      the authored tokens; invalid JSON is rejected without touching the frame.
    - **Tweak studio** — the **设计控件** button opens the full studio. It keeps
      the 21 Aurora controls in three groups:
      - **页面外观** — accent, radius, density, font scale, card style, sidebar,
        activity feed, hero gradient and sparklines.
      - **收入趋势** — chart type (area/bar/line), time range (7/30/90 days),
        height, goal line, grid, chart color and legend.
      - **最近订单** — row count, row density, avatars, source column and status
        filter.
      Sliders pair a range with a number field; colors pair a picker with a hex
      field; every change joins an undo history (buttons + Ctrl/⌘+Z /
      Shift+Ctrl/⌘+Z or Ctrl+Y), rapid slider/typing changes coalesce into one
      step, and **全部复位** / per-group **复位** restore defaults. The **JSON**
      section exports/imports/downloads the control state, the **链接** section
      encodes changed controls in the URL hash, and the **对比** section diffs
      current values against authored defaults, previews defaults, and captures
      A/B snapshots (restoring the variant too). **存入批注** captures the
      current Tweak/widget state into the active comment or draft for locate to
      restore. See [Tweak studio](#tweak-studio).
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

### Tweak studio

**设计控件** opens a dialog (`role="dialog"`, focus moved into it, Tab trapped,
Esc closes and returns focus to the trigger). It keeps the legacy
Codex-compatible surface (`.dp-tweaks`, `.dp-tweak-group`, the same control
order: first range = 圆角, first color = 主题色, first checkbox = 团队动态,
`select` index 3 = 图表类型, last `select` = 订单状态, per-group **复位**, close
button **关闭**) and adds:

- **Undo / redo** — toolbar buttons and Ctrl/⌘+Z / Shift+Ctrl/⌘+Z (Ctrl+Y also
  redoes). Rapid slider, number and hex edits within 600 ms coalesce into one
  step; shortcuts are ignored in text fields, textareas and selects.
- **Reset** — **全部复位** resets every control; each group keeps its own
  **复位** button. Reset pushes an undo step.
- **Dual inputs** — range + number for sliders and color picker + hex field for
  colors stay in sync; sliders clamp to their authored min/max.
- **Compare** (`对比`) — lists changed controls against authored defaults,
  previews defaults without editing (controls pause, exiting restores current
  values), and captures snapshot A (current values + variant) to compare or
  restore later.
- **JSON** (`JSON`) — exports the readable document
  `{"v":1,"design":"<basename>","tokens"?:{...},"tweaks":{"<controlId>":value,...},"screen"?:...,"state"?:...}`
  (pretty-printed; `<stem>-tweaks.json` for download), copies it, imports a
  file, and applies pasted text. Legacy/compact shapes
  (`{version:1,design?,controls:{...}}`, `{v:1,d,c}`) are accepted; unknown
  controls are ignored, sliders clamp, selects are validated and colors
  normalize to lowercase `#rrggbb`. Status messages report
  `已应用 N 项，忽略 M 项。`, `JSON 格式无效。`, `JSON 中没有匹配的控件。`
  and `已复制 JSON`.
- **Link** (`链接`) — encodes changed controls in the URL hash
  `#dp-tweak=<base64url(UTF-8 JSON {v:1,d,c})>`, preserving the query and other
  hash parameters. The payload carries the design basename and is applied only
  when it matches the current design; `?dp-tweak=` and raw/percent-encoded JSON
  are also decoded. While the section is open the address bar follows the
  current state; **复制链接** copies the URL and **从 URL 移除** clears it.
  Opening or pasting a matching link restores the controls and toasts
  `已从链接恢复 N 项设计控件`; states above 4096 encoded characters offer JSON
  export instead. The hash never leaves the browser.
- **Capture** — with an active draft or selected comment, **存入批注** stores
  the current Tweak and widget state in the comment's `interaction` (toast
  `已把当前设计控件捕获到批注 N` / `草稿`); locating the comment restores it.
  With no target the button is disabled and the target label reads `未选中目标`.

The studio is 360px wide with a sticky header and a scrollable body; on narrow
panes it becomes a bottom sheet. Opening it with a draft in progress returns to
that draft/comments panel on close.

### Design depth: screens, prototypes, states and tokens

When the frame bridge exposes depth data, a compact bar appears under the toolbar
and the host renders the matching controls. Designs opt in with declarative
attributes; nothing is required for simple single-screen designs.

**Screens and prototypes**

- Root `data-dp-screens="switch"` and `data-dp-screens-layout` (e.g. `switch`);
  each artboard is `[data-dp-screen="<id>"][data-dp-screen-label="<label>"]`.
  Exactly one is visible at a time; the root carries `data-dp-screen-active` and
  each artboard `data-dp-screen-active="true|false"`.
- Host bar: `[data-dp-screens]` with named items
  `[data-dp-screen-item="id"]` (`aria-pressed`), previous/next
  (`[data-dp-screen-prev|next]`), a `1 / 3` count (`[data-dp-screen-count]`)
  and history back (`[data-dp-screen-back]`, disabled at the start of history).
- In-frame prototype links use `data-dp-goto="<id>"` or `a[href="#<id>"]` and
  push history; the host's screen item/next/prev buttons push history too, and
  a content edit/reload resets history. In **Review** mode those clicks are
  consumed as annotation picks — the screen stays put and a draft comment is
  created on the element.
- Comments record `view.screen` and `view.state`; `locate` switches the frame to
  the recorded screen/state, and **返回预览视图** restores the screen/state that
  was active before locating. Pins also carry the depth fields for agent reads.

**Component states**

- Declare `data-dp-states="default,loading,empty,error"` and expose the current
  state as `data-dp-state` on the design root. The host shows a
  `[data-dp-states-selector]` with `<select data-dp-state-select>`; selecting a
  state sends `state-set` and updates `data-dp-state` and the selector's
  `data-dp-state-active`.
- State is global across screens; Aurora renders an `#au-state-banner` with
  deterministic copy and an `#au-state-retry` button in the error state, and
  replaces the orders rows with loading/empty/error copy.

**Design tokens**

- CSS custom properties `--dp-token-*` on `:root` (Aurora uses `light-dark()`
  values) and/or an attribute JSON map
  `data-dp-tokens='{"color-chart":"#16b8a6","shadow-card":"...","motion-fast":"0.15s"}'`
  become editable tokens; the design reads them as usual (`var(--accent)`,
  `var(--dp-token-color-ok, fallback)`). Tweak controls are listed read-only as
  `tweak.<group>.<control>` under **Tweak 当前值**.
- **设计令牌** opens `.dp-tokens[data-dp-tokens-panel][role="dialog"]` with
  grouped rows (`[data-dp-token="<id>"]`, `data-dp-token-source="css|attribute|tweak"`),
  swatches, text inputs (`[data-dp-token-input]`, plus color inputs for simple
  `#rrggbb` values), and a JSON document
  `{"v":1,"tokens":{"--dp-token-...":"..."}}` with export/复制/应用/重置 and
  refresh actions. Editing updates the frame's `:root` property immediately
  (and derived colors such as status/delta inks); invalid JSON reports
  `JSON 无效：...` and leaves the frame unchanged; reset restores authored
  values. Values containing `;`, `{`, `}` or newlines are rejected. Token edits
  stay in the preview and are never written back to the design file.

**Aurora demo**

`designs/aurora-dashboard.design.html` now ships `总览` (dashboard), `订单`
(orders) and `分析` (analytics) screens, all four states, prototype links
(dashboard → orders → analytics → back), a working orders status filter on the
full orders screen, 20 editable tokens (17 CSS + 3 attribute) plus the 21
existing Tweak controls. The default render passes the structural and
accessibility QA checks at desktop/tablet/mobile; the orders/analytics screens
are exercised by the e2e interaction checks and the `screens-prototype`
screenshot baseline.

### Accessibility

- **Keyboard and focus** — review shortcuts (`R C V N P B A F S Esc`) are ignored
  while typing; `Esc` steps back through tool → reselect → tokens → Review mode →
  open surface. The Tweak studio traps Tab, closes on Esc and returns focus to
  its trigger. Evidence previews are modal (`role="dialog"`, `aria-modal="true"`),
  focus their close button, close on Esc and restore focus to the evidence
  thumbnail. Header, dock, screens, state, tokens and studio controls expose
  `aria-label`, `aria-pressed`/`aria-expanded`/`aria-keyshortcuts` and visible
  focus rings.
- **Mobile / narrow panes** — review surfaces use container queries: a bottom
  comments sheet, compact dock, hidden toolbar labels and bottom-sheet Tweak/
  tokens panels; the inline card at a 390×844 viewport is covered by the `mobile`
  e2e checks (no horizontal overflow, labelled toolbar, 24px minimum targets,
  Escape layering) and the `mobile` screenshot baseline.
- **Automated checks** — `design_preview_qa` reports WCAG AA contrast, 24px
  minimum target sizes (with 44px touch guidance), image alt issues and loaded
  fonts; see [Visual QA tool](#visual-qa-tool). Automated results are a
  regression guard, not a full WCAG audit: dynamic/hover states and non-active
  screens are not scanned, so review the design manually as well.

### Review loop with the agent

The browser UI reads host state/versions through the **workspace review mirror**
first (see [Storage and sync](#storage-and-sync)) and sends writes through the
`design-preview` session command (`ctx.remote.commands.execute`); the agent
calls the `design_preview` tool. Both land in one host review store, so there is
no second operation path. `wait` remains on the command because it is a
long-poll, and a missing/malformed mirror transparently falls back to the command.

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
- Browser reads (mount, focus/visibility, polling while a surface or draft is
  open, version detail, sync pre-reads) use the mirror path over DSH's
  workspace-files Remote, so they add **no** `design-preview` command rows to
  the chat. Writes (`sync`, `thread`, `resolve`, debounced `presence`) and
  `wait` still go through the command and appear as command rows.
- `DSH_DESIGN_PREVIEW_MIRROR=0` disables mirror writes on the host for fallback
  testing; deleting or corrupting the mirror also exercises the command
  fallback, and a later write recreates it.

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
  (with offending elements), load timeout, and the accessibility checks below.
  The result includes `ok` plus the raw lists and counts.
- **Accessibility** (`value.accessibility`, required):
  - **Contrast** — WCAG AA for visible text: 4.5:1 normal, 3.0:1 large
    (≥24px, or ≥18.66px bold). Entries carry selector, text, fg/bg, rounded
    ratio, size, required ratio, large flag and weight; listed up to 12, with
    true totals in `counts.contrastFailures`.
  - **Target sizes** — visible interactive elements must be at least 24×24 CSS
    px (inline text links are skipped); entries carry selector, label when
    present, rect and `threshold: 24`. `touchGuidance` reports
    `{ minimum: 24, recommended: 44, underRecommended }`, where
    `underRecommended` counts controls smaller than the 44px touch
    recommendation; it is informational and never fails the run. Listed up to
    10, with true totals in `counts.smallTargets`.
  - **Image alt** — flags missing `alt`, empty `alt` on linked images and
    `role="img"` images without a name; decorative `alt=""` outside links is
    accepted. `counts.imageAltIssues`, listed up to 10.
  - **Fonts** — flags `@font-face` load failures and declared families whose
    computed text fell back (`document.fonts.check`); generic/system stacks are
    not flagged. `counts.fontIssues`, listed up to 10.
  - `checks` and the tool parameters are unchanged; **`ok` is true only when all
    structural checks pass and all four accessibility counts are 0**. The text
    report adds `Contrast failures`, `Small targets`, `Touch guidance:`,
    `Image alt issues` and `Font issues` sections when applicable, names them in
    the `FAILED — ...` headline, and clean runs include
    `Accessibility: contrast, target sizes, image alt, and fonts passed.`
- **Image**: the report is a text block followed by an `ImageBlock` whose
  attachment comes from DSH's `attachments` service. If the attachment service
  is unavailable or rejects the image, the checks still return and the PNG is
  saved under `$DSH_HOME/cache/design-preview/qa`.
- **Chromium**: set `DSH_DESIGN_PREVIEW_CHROMIUM` to an explicit Chrome/Chromium
  executable, or rely on discovery (Playwright cache, the browser used by
  Playwright, then system Chrome/Chromium/Edge).
- **Scope**: QA scans the **rendered** page at the requested viewport/theme. Hidden
  content — including inactive screens (`[hidden]`) in a multi-screen design — is
  skipped, as are hover/dynamic states; to audit another screen, make it the
  active rendered screen first (or cover it with interaction/screenshot checks,
  as the e2e does for Aurora's orders/analytics).

Use it to verify a design before claiming a visual fix — including the demo —
and inspect the failing lists when `ok` is false. The bundled Aurora demo is
clean at desktop/light, desktop/dark, tablet/light and mobile/light (0
accessibility findings; 16–17 controls under the 44px touch recommendation are
reported as guidance only).

### Storage and sync

- **Workspace review mirror**: every host write for a design (`sync`, thread,
  resolve, note, presence) atomically mirrors that design's entry next to the
  design file at `<designDir>/.design-preview/<basename>.review.json`, shaped as
  `{v:1, designPath, versions, states}` (states keyed by content revision). The
  browser reads state and version detail from this file through the Session's
  workspace-files Remote, so mount/focus/poll/version reads add no
  `design-preview` command rows. A missing, unreadable or malformed mirror falls
  back to the command; the next write recreates it. The mirror is best-effort
  (an unwritable directory never breaks the command/tool path) and contains
  comments, threads, resolutions, agent notes and presence counts — never draft
  text or annotated evidence. `DSH_DESIGN_PREVIEW_MIRROR=0` disables mirror
  writes on the host for fallback tests.
- **Host review store**: `$DSH_HOME/cache/design-preview/reviews.json`. It is
  keyed by the design's absolute path, then by content revision. Per revision
  it stores the comments (note, element snapshot, captured view, shapes, thread,
  resolution), agent notes, presence and `listening`; a per-design version
  ledger (newest 40) records version number, counts and timestamp. The store is
  authoritative, written atomically, and survives a browser refresh and a Host
  restart. The workspace mirror is derived from it.
- **Browser copy**: the preview keeps its own comment list in `localStorage`,
  keyed by file **and content revision** (`dsh.designPreview.comments:<key>`),
  so edits stay instant and offline. The browser merges host-managed fields
  (threads, resolutions, agent notes, versions) on open, focus, panel opens and
  while a revision is actively being reviewed. When the host command is
  unavailable, the header shows **Local only** with a retry; changes apply
  locally and are pushed when the service returns. Review reads are mirror-first
  (see above); writes and `wait` remain command-backed.
- **Revisions**: a content edit starts a new revision (`v1` → `v2` → …) with a
  fresh comment list; earlier comments stay in **Versions** and can be reopened
  or restored into the current revision. Both the browser UI and the agent tool
  work on the same revision.
- **Captured view**: comments keep viewport, theme, variant, screen, component
  state, Tweak values and widget state; locating restores them. Capturing Tweak
  state into a comment stores the control values in the comment's `interaction`
  (including binding keys for locate). Captured Tweak/link state itself is not
  stored on the host; link state lives only in the browser URL hash until it is
  captured into a comment.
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
  The studio's JSON/link state, compare, undo/redo and capture work with any
  Tweak declaration; no design change is required for Codex-compatible designs.
- **Screens/artboards** — root `data-dp-screens="switch"` and
  `[data-dp-screen="<id>"][data-dp-screen-label="<label>"]` artboards (one
  visible); links/buttons with `data-dp-goto="<id>"` or `a[href="#<id>"]`
  click through and push history. In Review mode the host consumes those clicks
  for annotation. Prototype history is in-session; it is not URL routing and is
  not persisted across reloads.
- **Component states** — `data-dp-states="default,loading,empty,error"` on the
  design root and `data-dp-state` reflecting the active state; the host renders
  the selector and persists the choice across screens. Design copy for each
  state is up to the design (Aurora shows a banner and replaces orders rows).
- **Design tokens** — CSS custom properties `--dp-token-*` on `:root` (use
  `light-dark()` for theme-aware values) and/or
  `data-dp-tokens='{"color-chart":"#16b8a6",...}'`; consume them via `var(...)`.
  Tweak controls are listed read-only in the tokens panel. Editing a token
  updates `:root` in the preview; it does not rewrite the design file.
- **Shared settings JSON** — the tokens panel and Tweak studio accept the
  combined `{v:1, tokens?, tweaks?, screen?, state?}` document; importing it
  applies tokens, Tweak values, screen and state together where available.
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
- Prototype navigation is in-frame artboard switching with in-session history;
  it is not browser routing, does not change the URL, and resets on reload.
  Tweak values, component state and tokens are preview state and are not written
  back to the design file (capture them into a comment or share via the URL/JSON
  to carry them across reloads).
- Automated accessibility checks cover the active rendered screen and static
  styles at the requested viewport/theme; hidden screens, hover/focus states and
  full WCAG conformance still need manual review.
- The workspace review mirror is a plain workspace file; anyone who can read the
  design file can read its comments/agent notes. Do not put secrets in review
  comments.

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

The v0.6 **workspace review mirror** is written next to the design at
`<designDir>/.design-preview/<basename>.review.json` through the same workspace
filesystem; it contains that design's comments, threads, agent notes and
presence counts (never drafts or evidence) and is as readable as the design file
itself. It is best-effort and disabled by `DSH_DESIGN_PREVIEW_MIRROR=0`.

Tweak JSON/link state and token edits are treated as data: JSON import
validates/clamps values, token values reject unsafe CSS text, the URL payload is
size-limited and never sent to a server, and prototype `data-dp-goto` /
`a[href="#id"]` handling only switches declared screens. Design documents still
run with the same sandbox/CSP described above.

## Development

```bash
npm install
npm run build        # lib/index.js + lib/client.js
npm run watch        # rebuild on change; client-HMR picks it up
npm run typecheck
npm test
npm run e2e          # headless end-to-end against a throwaway profile
```

Direct e2e invocations:

```bash
node scripts/e2e.mjs --port 3097                      # compare the screenshot baselines
node scripts/e2e.mjs --port 3097 --update-baselines   # regenerate the baselines (intended UI changes only)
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
inline card) and the 0.5.0 review loop, the v0.6 e2e runs **189 checks** and
adds:

- **Tweak studio** (Aurora): structure/disabled states, focus on open + Escape +
  focus return + Tab trap, number↔range and hex↔color sync, coalesced rapid
  range changes, undo/redo buttons and Ctrl/Shift+Ctrl shortcuts, reset-all and
  per-group reset, compare diff, show-defaults preview, A/B capture/apply/clear,
  JSON export/download/copy/invalid/unknown/clamp/refresh, URL encode/copy/clear
  and hashchange round-trip (`keep=1` preserved) plus invalid-payload fallback,
  capture into an active comment + locate restore, and capture disabled without
  a target.
- **Design depth** (Aurora): screens navigator list/labels/count/prev/next/back,
  in-frame prototype click-through and history back, host item navigation,
  orders-screen filter, Review-mode prototype click-as-annotation guard,
  component states (default/loading/empty/error, retry, cross-screen
  persistence), tokens panel (CSS/attribute/Tweak rows, edit → root variable and
  derived color, export/copy/apply/invalid/reset) and screen+state comment
  capture, locate restore and return-to-preview restore.
- **Mirror / non-logging reads**: stable `design-preview` command counts come
  from the live Session event log through the probe's `session-stats` action
  (state/versions rows only; debounced presence writes are allowed). Mount,
  focus refresh, polling an open review surface and loading an older revision
  add zero state/versions rows; writes still add rows; a malformed or absent
  mirror falls back to the command, and a later write restores the mirror.
- **Accessibility QA**: clean Aurora desktop (`ok:true`, a11y counts all 0,
  report line, attached PNG) and mobile (390×844, clean, PNG) runs; a failing
  fixture asserting contrast (`p#low-contrast` 4.48), target size
  (`button#tiny-btn` 20×20), image alt (`img#missing-alt`) and fonts
  (`QA Missing` load-failure + fallback), true counts, touch guidance and every
  failure section/headline fragment.
- **Keyboard/focus/mobile a11y**: evidence dialog is modal, focuses its close
  control, closes on Escape and returns focus to the thumbnail; `C`/Escape and
  `R` review shortcuts; shortcuts ignored while typing in a note; the inline
  card at 390×844 has no horizontal overflow, labelled dock tools, 24px minimum
  targets, a bottom-sheet comments surface, layered Escape, and the `mobile`
  screenshot baseline.
- **Screenshot regression**: element screenshots of four stable states are
  compared against `scripts/e2e-baselines/`; failures write actual/baseline/diff
  PNGs and a diff JSON under `.test-artifacts/screenshots/`.

The 0.5.0 review-loop coverage on the fixture remains:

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
  its screenshot (now also asserting the accessibility section; see above).
- **Host state**: the review store file is checked for the browser's absolute
  design key, real revision keys (no placeholder), versions, threads,
  resolutions and notes.

#### Screenshot baselines

`scripts/e2e-baselines/` contains the committed baseline PNGs and `manifest.json`:

| Baseline | Captured state | Size |
| --- | --- | --- |
| `review-first.png` | Fresh review fixture in Review mode with the annotation dock | 647×862 |
| `tweak-studio.png` | Aurora tab with the Tweak studio open at authored defaults (history 1/1) | 647×862 |
| `screens-prototype.png` | Aurora analytics screen reached through prototype click-through (back enabled) | 647×862 |
| `mobile.png` | Inline Aurora card at a 390×844 viewport in Review mode with the compact dock | 319×442 |

Each PNG is an element screenshot of the preview root (or inline card for
`mobile`), taken after the UI settles. Comparison is deterministic and
host-side: dimensions must match exactly, and each pixel's RGB channels are
compared with `channelTolerance` (default **12**); a state fails when more than
`maxDiffRatio` (default **0.003**, i.e. 0.3%) of pixels differ beyond tolerance.
The manifest records width, height, bytes, SHA-256 and the tolerances used.
Failures write `<name>-actual.png`, `<name>-baseline.png`, `<name>-diff.png` and
`<name>-diff.json` to `.test-artifacts/screenshots/`. Regenerate baselines only
for intended UI changes with `--update-baselines` (or
`E2E_UPDATE_BASELINES=1`), inspect the new PNGs, and commit them with the change.
Because rasterization depends on Chromium, fonts and OS, treat a baseline diff
as a signal to inspect actual vs baseline before updating; do not refresh
baselines merely to silence a diff. The baseline manifest is rewritten at the
end of each run.

#### DSH 0.3 adaptations

- Existing: chat import through **Settings → General → Data management**
  (dismissing the "Done" result and tolerating a stale session list by
  reloading), composer agent-preset notice dismissal, tolerating
  `command/run` + `command/done` rows from review sync and probe commands.
- New: the test-only `e2e-tool` probe's `session-stats` action reads the live
  Session event log (`command/run` rows with args) instead of DOM rows, which
  virtualize in long chats; `commandRows` makes the mirror assertion independent
  of the chat view.
- New: workspace-relative design paths are derived from the `useSessions` slot
  prop (working directory stripped from the absolute file path) so mirror reads
  resolve; `reviewMirrorPath` also tolerates absolute paths as a safety net.
- New: Playwright clipboard permissions are granted for the copy JSON/link
  checks (the storage-failure test still overrides `navigator.clipboard` to
  force its fallback).
- New: `submitComposerLine` sends Escape to the composer rather than the window
  so closing the slash menu cannot trigger the review Escape shortcut and close
  an open versions/comments surface.

#### Release checklist

```bash
npm run check                                        # typecheck + unit tests
node scripts/check-dsh.mjs --version 0.3.0-rc.2      # compatibility suite
node scripts/e2e.mjs --port 3097 --update-baselines  # only for intended UI changes
node scripts/e2e.mjs --port 3097                     # normal baseline-compare pass
```

The release tag is published from the release commit (`v0.6.0`); the install
command in [Install](#install) pins that tag. The test suite does not create or
push tags. Final v0.6 verification: typecheck clean, **370 unit tests across 21
files**, DSH `0.3.0-rc.2` compatibility suite clean, **189 e2e checks / 0
failures** with four screenshot baselines (`review-first`, `tweak-studio`,
`screens-prototype`, `mobile`). The workspace mirror e2e confirms zero
`design-preview` state/versions command rows on focus/poll/version reads, and
Aurora is QA-clean at desktop/light, desktop/dark, tablet/light and mobile/light.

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
10. start a new session and confirm the `dsh-design-mockup` skill is listed;
11. open the Tweak studio: undo/redo (buttons + shortcuts), reset-all/per-group,
    range↔number, color↔hex, JSON export/download/copy/import, link copy/clear/
    restore, compare/show-defaults/A-B, capture into a comment and locate;
12. open the multi-screen Aurora demo: screens list/prev/next/back, in-frame
    prototype click-through and history, Review-mode guard, orders filter;
13. switch component states (loading/empty/error + retry, across screens) and
    capture/locate/return a comment with screen+state;
14. edit a design token, check a derived color, export/copy/apply invalid and
    reset tokens; copy a Tweak link and reopen it;
15. delete/rename/corrupt the workspace mirror and confirm command fallback and
    that focus/poll/version reads add no state command rows while intact;
16. run `design_preview_qa` on clean Aurora (desktop + mobile) and the failure
    fixture; confirm counts, report sections, touch guidance and screenshot;
17. run the normal e2e baseline compare; confirm an intentional UI change fails
    with diff artifacts and `--update-baselines` refreshes the manifest;
18. check keyboard/focus/mobile: evidence dialog Escape/focus return, shortcuts
    ignored while typing, studio focus trap, inline card at 390×844.

If a contract changed, the fix belongs in `src/client/platform.ts`,
`src/client/bridge/` or the structural adapters in `src/host/`.

## License

MIT
