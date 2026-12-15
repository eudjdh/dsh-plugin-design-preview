---
name: dsh-design-mockup
description: Author self-contained HTML design mockups (with variant carousels, multi-screen click-through prototypes, design tokens, component states and live design controls) and show them inline in the chat via a design-preview fence, or in the DSH Design Preview tab.
---

# Design mockups for DSH Design Preview

Use this skill when the user asks for a UI mockup, a design draft, a landing-page concept, a component exploration, a multi-screen flow, or several design variants to compare. The result is one self-contained HTML file that opens in DSH's right-side Design Preview tab with device frames, annotation, optional live controls, screen navigation, prototype links, design tokens and component states.

Do not use it for production UI code, for pages that need a build step, or for previewing a running dev server.

## File rules

1. Write the file as `<name>.design.html` in the workspace. The `.design.html` suffix is what routes the file to the Design Preview tab; a plain `.html` file opens in the built-in HTML preview.
2. Make it self-contained: inline `<style>` and `<script>`. The preview does not load sibling `.css` or `.js` files, CSS `url()` assets, ES-module relative imports, or runtime `fetch`.
3. External resources are limited to the preview's allowlist:
   - scripts: `https://cdn.tailwindcss.com`, `https://cdn.jsdelivr.net`, `https://unpkg.com`, `https://esm.sh`
   - styles: `https://fonts.googleapis.com`, `https://cdn.jsdelivr.net`, `https://unpkg.com`
   - fonts: `https://fonts.gstatic.com`
   - images: any `https:` URL, `data:` or `blob:`
   Network requests (`fetch`, XHR, WebSocket) are blocked. Use inline SVG, CSS gradients, or `data:` images instead of remote API data.
4. Keep the file under 8 MB. UTF-8 only.
5. A fragment is preferred: start with a single root element and no `<!doctype>`, `<html>`, `<head>`, or `<body>`. A complete document also works; the preview injects its own metadata and scripts into the head.
6. Give the root a stable id (for example `id="login-mockup"`) and an `aria-label` describing the screen.

## What to make

- Design the full screen, not a wireframe: real copy, sensible spacing, a clear type scale, and at least the default/hover/active states of primary controls.
- Use semantic elements (`header`, `nav`, `main`, `section`, `button`) and `aria-label` on icon-only controls.
- Use realistic placeholder data; never leave `Lorem ipsum` unless the user asks for it.
- **Implement the primary interactions in the HTML.** Tabs switch visible
  panels, filters change the displayed results, and toggles change state.
  Use native controls such as `<details>` when they fit. Bind local click and
  change handlers after the markup, before optional CDN or `Tweak` setup, so
  the page's core interactions work without those dependencies.
- Before returning the file, use an available browser tool to click through
  the primary flow and check a visible state change. For example, choose a
  filter and verify that the rows change. When no browser tool is available,
  check every primary control's handler and tell the user which interactions
  still need a browser check.
- Design for the DSH preview's device presets: 390×844 (mobile), 768×1024 (tablet), 1280×800 (desktop). Avoid horizontal overflow at 390 px.
- Keep the page background intentional; the preview frames the document with a neutral canvas.
- When the design is a multi-screen flow, declare screens and prototype links (see below); otherwise keep one screen. States and tokens are optional but expected for a design-system or component exploration.

## Themes

The preview forces the used `color-scheme` from the DSH theme and exposes it as `data-dsh-theme="light|dark"` on `<html>`. Prefer one of:

```css
.card { background: light-dark(#ffffff, #17181c); color: light-dark(#181a20, #f2f3f5); }
```

```css
[data-dsh-theme="dark"] .card { background: #17181c; }
```

Do not set `color-scheme: light dark` on a container to opt into both modes: the preview already forces the scheme, and an authored `light dark` would make the design follow the operating system instead. Do not rely on `@media (prefers-color-scheme)` either; the preview cannot override that media query.

## Variant carousel

When the user asks for several designs or directions, put them in one carousel instead of several files.

```html
<div class="viz-carousel" aria-label="Checkout designs">
  <section data-variant="Compact" aria-label="Compact checkout">
    <!-- one complete design -->
  </section>
  <section data-variant="Editorial" aria-label="Editorial checkout" hidden>
    <!-- a meaningfully different design -->
  </section>
</div>
```

Rules:

- One `.viz-carousel` root, one direct child per design, each with a unique short `data-variant` name.
- Only the first child is visible; mark the others `hidden`. The preview supplies previous/next buttons, a counter, and a named picker at the bottom center. Do not write carousel JavaScript or navigation markup.
- Make variants differ in layout and interaction, not only in color. Use stable names (`Compact`, `Editorial`), never numeric prefixes.
- Give every variant the same stage height so switching does not move the controls.
- Optional `data-previous-label` and `data-next-label` on the root localize the buttons.

## Screens and artboards

When the mockup has more than one page (for example dashboard → orders →
analytics), declare each page as a screen instead of creating several files.
The preview adds a screen navigator and keeps rails/headers that live outside
the screens visible across pages.

```html
<div id="app" data-dp-screens="switch">
  <aside class="rail">…</aside>
  <main data-dp-screen="dashboard" data-dp-screen-label="Overview" data-dp-screen-active="true">
    <!-- default screen; visible in a plain browser -->
  </main>
  <main data-dp-screen="orders" data-dp-screen-label="Orders" hidden>
    <!-- hidden in markup so a plain browser also starts on the default screen -->
  </main>
  <main data-dp-screen="analytics" data-dp-screen-label="Analytics" hidden>…</main>
</div>
```

Rules:

- One element per screen with a unique short `data-dp-screen="<id>"`; give a
  human label with `data-dp-screen-label` (or `aria-label` / a heading).
  `data-dp-screen-active="true"` marks the default screen; mark the other
  screens `hidden` in the markup so the file still works without the preview.
- Put `data-dp-screens="switch"` on the common root for the default one-screen-
  at-a-time behavior, or `data-dp-screens="scroll"` for a stacked artboard
  canvas where the active screen is scrolled into view. The preview manages the
  `hidden` attribute and `data-dp-screen-active` on each screen.
- Keep shared chrome (sidebar, top bar, dialogs) outside the screen elements;
  keep per-page content inside them.
- Listen for the preview's `dsh-design-screen` window event (`detail.screen`)
  to update your own nav highlight, breadcrumb and page title. You can also
  request a screen from your code by dispatching `dsh-design-screen-request`
  (`detail: "orders"` or `{ screen: "orders" }`; `{ action: "back" }` goes back).
- Screens work with the device presets, light/dark theme, Tweak controls,
  carousel variants and review comments. A screen declared inside a
  `[data-variant]` block switches the carousel to that variant when shown.

## Click-through prototypes

Make the flow clickable so a reviewer can walk through it:

```html
<button type="button" data-dp-goto="orders">Open orders</button>
<a href="#analytics" data-dp-goto="analytics">View analytics</a>
```

- Any element with `data-dp-goto="<screenId>"` navigates on click, and so does
  `a[href="#<screenId>"]` when the hash names a declared screen. Use
  `data-dp-goto="__back"` on an in-page back button.
- Navigation only happens in Interaction/Browse mode. In Review/annotate mode
  the click is consumed by the annotation tool, so clicking a prototype link
  pins that link as a comment instead of navigating.
- The preview pushes prototype history on each hop; its back button returns to
  the previous screen. The design's own click listeners keep running, so nav
  highlight, dialogs and other local actions are not broken.
- In a plain browser the preview is absent, so handle the navigation yourself
  and keep it in sync with the preview event:

  ```html
  <script>
    const screens = Array.from(document.querySelectorAll('[data-dp-screen]'));
    function showScreen(id) {
      const target = screens.find((el) => el.dataset.dpScreen === id);
      if (!target) return false;
      for (const el of screens) {
        el.hidden = el !== target;
        el.setAttribute('data-dp-screen-active', String(el === target));
      }
      /* update nav highlight / breadcrumb here */
      return true;
    }
    for (const trigger of document.querySelectorAll('[data-dp-goto]')) {
      trigger.addEventListener('click', (event) => {
        if (trigger.dataset.dpGoto === '__back') return;
        event.preventDefault();
        showScreen(trigger.dataset.dpGoto);
      });
    }
    window.addEventListener('dsh-design-screen', (event) => showScreen(event.detail.screen));
  </script>
  ```

## Component states

Declare the states the design can render on its root, and the preview supplies
a compact state selector that toggles `data-dp-state` on that element:

```html
<div id="app" data-dp-states="default,loading,empty,error">
  <div class="banner" id="banner" hidden></div>
  <table><tbody id="orders"></tbody></table>
</div>
```

```css
#app[data-dp-state="loading"] #banner { display: flex; }
#app[data-dp-state="empty"] #banner::after { content: "No orders yet"; }
```

```js
const app = document.getElementById('app');
window.addEventListener('dsh-design-state', () => render(app.dataset.dpState));
```

- The attribute lives on the same element that declares `data-dp-states`;
  `default` (or the first listed state, or an authored `data-dp-state`) is the
  initial value. Style each state from `#app[data-dp-state="…"]`.
- Render real, deterministic state content: a loading skeleton/spinner, an
  empty message and an error message with a working retry. The retry can ask
  the preview to return to `default` by dispatching `dsh-design-state-request`
  (`detail: "default"` or `{ state: "default" }`), falling back to setting
  `data-dp-state` yourself in a plain browser.
- States are global to the design and persist while moving between screens;
  combine them with screens if a state should apply to a particular page.
- States are not a substitute for responsive design: still verify 390 × 844,
  768 × 1024 and 1280 × 800 with the device presets and visual QA.

## Design tokens and the design system

Expose the design-system values as CSS custom properties named
`--dp-token-<id>` on `:root`. The preview lists them in its Design Tokens panel
where they can be inspected, edited live, exported and re-imported as JSON.

```css
:root {
  --dp-token-color-surface: light-dark(#ffffff, #141821);
  --dp-token-color-ok: light-dark(#096b4b, #4bd6a4);
  --dp-token-radius-control: 10px;
  --dp-token-space-gutter: 22px;
  --dp-token-font-sans: -apple-system, "Segoe UI", "PingFang SC", sans-serif;
  --dp-token-shadow-card: 0 24px 50px -34px rgba(15, 20, 35, 0.5);
}
.card {
  background: var(--dp-token-color-surface, #ffffff);
  border-radius: var(--dp-token-radius-control, 10px);
  box-shadow: var(--dp-token-shadow-card, 0 24px 50px -34px rgba(15, 20, 35, 0.5));
}
```

- Always keep a literal fallback in every `var(--dp-token-…, fallback)` so the
  file renders correctly in a plain browser and before the preview connects.
- Name tokens by role with a group prefix: `color-*`, `radius-*`, `space-*`,
  `font-*`, `shadow-*`, `motion-*`. The prefix drives the design-system view's
  grouping and default kind (swatch vs value), and the suffix becomes the label.
- Alternatively declare extra tokens in `data-dp-tokens` on the root, either as
  JSON (`data-dp-tokens='{"color-chart":"#16b8a6","motion-fast":"0.15s"}'`) or
  as `key=value; key2: value2` pairs. Keys normalize to `--dp-token-<kebab>`
  and are mirrored onto `:root` by the preview; prefer `:root` CSS for tokens
  that must paint before the preview connects.
- Token values are single CSS values: no `;`, `{`, `}` or newlines.
- Live `Tweak` controls also appear read-only in the Design Tokens panel under
  "Tweak values"; they are exported by the Tweak studio, not the tokens JSON.
- Tokens JSON is `{"v":1,"tokens":{"--dp-token-color-ok":"#096b4b"}}`. A token
  import also accepts a bare token map, `{tokens:[{id,value}]}` and a shared
  settings object that carries `tokens`/`tweaks`/`screen`/`state`; a `tweaks`
  block is applied together with the Tweak studio's JSON import.
- An import/override sets the custom property on `:root`; resetting restores
  the authored values. The preview also dispatches `dsh-design-tokens` on
  `window` when tokens change, if the design needs to react in JS.
- Use tokens for shared design-system decisions (surfaces, semantic colors,
  radii, spacing, elevation, type) and `Tweak` for values a reviewer should
  play with per component. Avoid binding the same visual property to both.

## Design controls

The preview supplies a `Tweak` helper that binds controls to the properties of your own state object. It renders nothing itself; the preview draws the control panel. Always guard it so the file still works in a plain browser:

```html
<script>
  const state = { radius: 18, accent: '#7c3aed', playing: true };
  const player = document.getElementById('player');
  function render() {
    player.style.borderRadius = `${state.radius}px`;
    player.style.setProperty('--accent', state.accent);
    player.querySelector('button').textContent = state.playing ? 'Pause' : 'Play';
  }
  player.querySelector('button').addEventListener('click', () => {
    state.playing = !state.playing;
    render();
  });
  render();

  if (globalThis.Tweak) {
    const tweak = new Tweak({ container: player, onChange: render });
    tweak.addSlider(state, 'radius', { label: 'Corner radius', min: 0, max: 40, unit: 'px' });
    tweak.addColorPicker(state, 'accent', { label: 'Accent', reference: '--accent' });
    tweak.addToggle(state, 'playing', { label: 'Playing' });
  }
</script>
```

- `new Tweak({ container, onChange })`: one instance per independently editable component. Group headings come from the container's `aria-label`.
- Write the container `aria-label`, every control `label`, and every select option label in the language the user is speaking; they are shown verbatim in the preview's control panel.
- `addSlider(object, property, { min, max, step = 1, unit?, label?, reference? })`
- `addColorPicker(object, property, { label?, reference? })`
- `addToggle(object, property, { label?, reference? })`
- `addSelect(object, property, { options, label?, reference? })` — options are strings or `{ label, value }`.
- The helper writes the property, then calls `onChange`; keep `onChange` a pure local render function.
- Keep `onChange` defensive: a thrown error is shown in the preview as a Tweak
  render error, so fix it rather than shipping a control with no effect.
- Use at most 12 controls per component and 12 options per select.
- Never build your own controls panel or wire host callbacks; that is the preview's job.

## Host globals

Optional, for artifacts that already target Codex's widget host:

- `window.openai.theme` / `visualizationTheme`: `"light"` or `"dark"`.
- `window.openai.widgetState` and `setWidgetState(next)`: small per-preview state for user-selected filters, tabs or other local view settings. Keep it under 16 KiB. Read the initial state and apply incoming `openai:set_globals` events that include `detail.globals.widgetState` so locating a comment can restore that view. Publish changes from user actions and render restored state in the event handler.
- `window.openai.sendFollowUpMessage({ prompt })`: asks the preview to put a message into the chat composer. Use it only from a deliberate user gesture.
- `dsh-design-screen`, `dsh-design-screen-request`, `dsh-design-state`,
  `dsh-design-state-request`, `dsh-design-tokens`: design-depth events and
  requests described above. They are plain `CustomEvent`s on `window` (state
  switches bubble from the state root), so guard for their absence in a plain
  browser.

## Show it in the reply

The design can appear inside your answer as a card. After writing the file, append a `design-preview` fence naming its workspace-relative path:

````
```design-preview
path: design/login.design.html
```
````

- The fence body is the path; optional `title: ...` and `height: 360-900` lines are allowed, or a JSON object with `path`, `title`, `height`.
- Use the path relative to the workspace root (the same path you wrote), not an absolute path and not the HTML.
- When an iteration should be compared with a design already shown in chat,
  save it as a new file such as `design/login-v2.design.html` and point the new
  reply at that file. Keep the previous file available for its original card.
  When the user explicitly wants an in-place edit, reuse the existing path.
- Keep the fence on its own block; the rest of the reply is normal Markdown.
- The card renders the same device frame, annotation, comments, design controls and Send to chat as the Design Preview tab. The tab remains available when the user opens the file directly.
- An invalid fence body renders as a plain code block; a valid path to a missing file renders an error card with Retry. Verify the path before answering.

## Handing the file back

After writing the file, append the `design-preview` fence above so the design appears in the reply, and tell the user the path. Do not paste the whole HTML into the conversation.

## Review loop

The plugin exposes the user's design review annotations to you through two
host tools. Do not ask the user to copy-paste feedback; read it.

### `design_preview`

`design_preview({ action, designPath, ... })` — `designPath` is the design's
workspace path (for example `designs/aurora-dashboard.design.html`).

- `read`: open comments, threads, resolutions, agent notes and versions; each
  comment carries its element, viewport, theme, variant, Tweak, screen and
  state snapshot plus any drawn shapes.
- `wait`: block until the user sends new feedback (`timeoutMs`, default 120 s).
  The result says whether the user is viewing or still drafting. If nobody is
  looking, ask in the chat instead of waiting forever.
- `note`: write the agent's note for this revision (what changed), optionally
  resolving the addressed `commentIds`. The user sees it in the review panel;
  use it after every fix.
- `resolve` / `reply`: resolve or reopen comments (`reopen: true`) or answer a
  thread (`commentId` + `text`).
- `versions`: list the revision history.

Workflow: after publishing a design, `read`; while the user reviews, `wait`;
apply the feedback; edit the file; then `note` with what changed and the
addressed ids. Never invent comments. Re-read the design after editing to
confirm the revision.

### `design_preview_qa`

`design_preview_qa({ path, viewport, theme, fullPage })` renders the HTML in
headless Chromium at desktop/tablet/mobile and light/dark, returns a
screenshot and checks console errors, uncaught errors, horizontal overflow,
broken resources and image load failures. Use it before claiming a visual
fix: build is not verification. A code-only answer is acceptable only when the
tool reports it cannot render.

## Checklist before finishing

- [ ] File name ends with `.design.html`.
- [ ] No relative assets, no runtime network calls.
- [ ] Renders at 390 px without horizontal scrolling.
- [ ] Dark and light both readable (`light-dark()` or `[data-dsh-theme]`).
- [ ] Variants (if any) use `data-variant`, first visible, others `hidden`.
- [ ] Screens (if any) use `data-dp-screen` + labels; default screen is visible in markup and `data-dp-screens` layout is set (`switch` or `scroll`); rail/nav/breadcrumb stay in sync via `dsh-design-screen`.
- [ ] Prototype links use `data-dp-goto` or `a[href="#screen"]`; `__back` works if present; clicking a link in Review mode pins it instead of navigating; the flow works without the preview too.
- [ ] Component states (`data-dp-states`) implement every listed state with deterministic copy (loading/empty/error with retry); `data-dp-state` is styled on the state root; retry returns to `default`.
- [ ] Design tokens use `--dp-token-*` (with literal fallbacks) or `data-dp-tokens`; the tokens panel shows grouped swatches/values, exports/imports JSON, and reset restores authored values.
- [ ] Screens, states and tokens survive device presets, light/dark, carousel variants and Tweak changes; comments record the active screen/state and locate restores them.
- [ ] Primary interactions (tabs, filters, toggles) work in browse mode; no dead primary controls.
- [ ] Inline scripts are defensive; the Tweak `onChange` does not throw.
- [ ] Tweak use is guarded by `if (globalThis.Tweak)`.
- [ ] No carousel or control-panel JavaScript.
- [ ] The reply includes a `design-preview` fence with the file path.
- [ ] Review loop: `design_preview read` after publishing, `wait` while the user reviews, and `note`/`resolve` after fixes.
- [ ] Visual QA: `design_preview_qa` at mobile and desktop, light and dark, before claiming a visual fix.
