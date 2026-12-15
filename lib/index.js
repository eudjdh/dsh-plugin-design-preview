// dsh-plugin-design-preview: Host half. Built from src/host; do not edit.

// skill/SKILL.md
var SKILL_default = '---\nname: dsh-design-mockup\ndescription: Author self-contained HTML design mockups (with variant carousels, multi-screen click-through prototypes, design tokens, component states and live design controls) and show them inline in the chat via a design-preview fence, or in the DSH Design Preview tab.\n---\n\n# Design mockups for DSH Design Preview\n\nUse this skill when the user asks for a UI mockup, a design draft, a landing-page concept, a component exploration, a multi-screen flow, or several design variants to compare. The result is one self-contained HTML file that opens in DSH\'s right-side Design Preview tab with device frames, annotation, optional live controls, screen navigation, prototype links, design tokens and component states.\n\nDo not use it for production UI code, for pages that need a build step, or for previewing a running dev server.\n\n## File rules\n\n1. Write the file as `<name>.design.html` in the workspace. The `.design.html` suffix is what routes the file to the Design Preview tab; a plain `.html` file opens in the built-in HTML preview.\n2. Make it self-contained: inline `<style>` and `<script>`. The preview does not load sibling `.css` or `.js` files, CSS `url()` assets, ES-module relative imports, or runtime `fetch`.\n3. External resources are limited to the preview\'s allowlist:\n   - scripts: `https://cdn.tailwindcss.com`, `https://cdn.jsdelivr.net`, `https://unpkg.com`, `https://esm.sh`\n   - styles: `https://fonts.googleapis.com`, `https://cdn.jsdelivr.net`, `https://unpkg.com`\n   - fonts: `https://fonts.gstatic.com`\n   - images: any `https:` URL, `data:` or `blob:`\n   Network requests (`fetch`, XHR, WebSocket) are blocked. Use inline SVG, CSS gradients, or `data:` images instead of remote API data.\n4. Keep the file under 8 MB. UTF-8 only.\n5. A fragment is preferred: start with a single root element and no `<!doctype>`, `<html>`, `<head>`, or `<body>`. A complete document also works; the preview injects its own metadata and scripts into the head.\n6. Give the root a stable id (for example `id="login-mockup"`) and an `aria-label` describing the screen.\n\n## What to make\n\n- Design the full screen, not a wireframe: real copy, sensible spacing, a clear type scale, and at least the default/hover/active states of primary controls.\n- Use semantic elements (`header`, `nav`, `main`, `section`, `button`) and `aria-label` on icon-only controls.\n- Use realistic placeholder data; never leave `Lorem ipsum` unless the user asks for it.\n- **Implement the primary interactions in the HTML.** Tabs switch visible\n  panels, filters change the displayed results, and toggles change state.\n  Use native controls such as `<details>` when they fit. Bind local click and\n  change handlers after the markup, before optional CDN or `Tweak` setup, so\n  the page\'s core interactions work without those dependencies.\n- Before returning the file, use an available browser tool to click through\n  the primary flow and check a visible state change. For example, choose a\n  filter and verify that the rows change. When no browser tool is available,\n  check every primary control\'s handler and tell the user which interactions\n  still need a browser check.\n- Design for the DSH preview\'s device presets: 390\xD7844 (mobile), 768\xD71024 (tablet), 1280\xD7800 (desktop). Avoid horizontal overflow at 390 px.\n- Keep the page background intentional; the preview frames the document with a neutral canvas.\n- When the design is a multi-screen flow, declare screens and prototype links (see below); otherwise keep one screen. States and tokens are optional but expected for a design-system or component exploration.\n\n## Themes\n\nThe preview forces the used `color-scheme` from the DSH theme and exposes it as `data-dsh-theme="light|dark"` on `<html>`. Prefer one of:\n\n```css\n.card { background: light-dark(#ffffff, #17181c); color: light-dark(#181a20, #f2f3f5); }\n```\n\n```css\n[data-dsh-theme="dark"] .card { background: #17181c; }\n```\n\nDo not set `color-scheme: light dark` on a container to opt into both modes: the preview already forces the scheme, and an authored `light dark` would make the design follow the operating system instead. Do not rely on `@media (prefers-color-scheme)` either; the preview cannot override that media query.\n\n## Variant carousel\n\nWhen the user asks for several designs or directions, put them in one carousel instead of several files.\n\n```html\n<div class="viz-carousel" aria-label="Checkout designs">\n  <section data-variant="Compact" aria-label="Compact checkout">\n    <!-- one complete design -->\n  </section>\n  <section data-variant="Editorial" aria-label="Editorial checkout" hidden>\n    <!-- a meaningfully different design -->\n  </section>\n</div>\n```\n\nRules:\n\n- One `.viz-carousel` root, one direct child per design, each with a unique short `data-variant` name.\n- Only the first child is visible; mark the others `hidden`. The preview supplies previous/next buttons, a counter, and a named picker at the bottom center. Do not write carousel JavaScript or navigation markup.\n- Make variants differ in layout and interaction, not only in color. Use stable names (`Compact`, `Editorial`), never numeric prefixes.\n- Give every variant the same stage height so switching does not move the controls.\n- Optional `data-previous-label` and `data-next-label` on the root localize the buttons.\n\n## Screens and artboards\n\nWhen the mockup has more than one page (for example dashboard \u2192 orders \u2192\nanalytics), declare each page as a screen instead of creating several files.\nThe preview adds a screen navigator and keeps rails/headers that live outside\nthe screens visible across pages.\n\n```html\n<div id="app" data-dp-screens="switch">\n  <aside class="rail">\u2026</aside>\n  <main data-dp-screen="dashboard" data-dp-screen-label="Overview" data-dp-screen-active="true">\n    <!-- default screen; visible in a plain browser -->\n  </main>\n  <main data-dp-screen="orders" data-dp-screen-label="Orders" hidden>\n    <!-- hidden in markup so a plain browser also starts on the default screen -->\n  </main>\n  <main data-dp-screen="analytics" data-dp-screen-label="Analytics" hidden>\u2026</main>\n</div>\n```\n\nRules:\n\n- One element per screen with a unique short `data-dp-screen="<id>"`; give a\n  human label with `data-dp-screen-label` (or `aria-label` / a heading).\n  `data-dp-screen-active="true"` marks the default screen; mark the other\n  screens `hidden` in the markup so the file still works without the preview.\n- Put `data-dp-screens="switch"` on the common root for the default one-screen-\n  at-a-time behavior, or `data-dp-screens="scroll"` for a stacked artboard\n  canvas where the active screen is scrolled into view. The preview manages the\n  `hidden` attribute and `data-dp-screen-active` on each screen.\n- Keep shared chrome (sidebar, top bar, dialogs) outside the screen elements;\n  keep per-page content inside them.\n- Listen for the preview\'s `dsh-design-screen` window event (`detail.screen`)\n  to update your own nav highlight, breadcrumb and page title. You can also\n  request a screen from your code by dispatching `dsh-design-screen-request`\n  (`detail: "orders"` or `{ screen: "orders" }`; `{ action: "back" }` goes back).\n- Screens work with the device presets, light/dark theme, Tweak controls,\n  carousel variants and review comments. A screen declared inside a\n  `[data-variant]` block switches the carousel to that variant when shown.\n\n## Click-through prototypes\n\nMake the flow clickable so a reviewer can walk through it:\n\n```html\n<button type="button" data-dp-goto="orders">Open orders</button>\n<a href="#analytics" data-dp-goto="analytics">View analytics</a>\n```\n\n- Any element with `data-dp-goto="<screenId>"` navigates on click, and so does\n  `a[href="#<screenId>"]` when the hash names a declared screen. Use\n  `data-dp-goto="__back"` on an in-page back button.\n- Navigation only happens in Interaction/Browse mode. In Review/annotate mode\n  the click is consumed by the annotation tool, so clicking a prototype link\n  pins that link as a comment instead of navigating.\n- The preview pushes prototype history on each hop; its back button returns to\n  the previous screen. The design\'s own click listeners keep running, so nav\n  highlight, dialogs and other local actions are not broken.\n- In a plain browser the preview is absent, so handle the navigation yourself\n  and keep it in sync with the preview event:\n\n  ```html\n  <script>\n    const screens = Array.from(document.querySelectorAll(\'[data-dp-screen]\'));\n    function showScreen(id) {\n      const target = screens.find((el) => el.dataset.dpScreen === id);\n      if (!target) return false;\n      for (const el of screens) {\n        el.hidden = el !== target;\n        el.setAttribute(\'data-dp-screen-active\', String(el === target));\n      }\n      /* update nav highlight / breadcrumb here */\n      return true;\n    }\n    for (const trigger of document.querySelectorAll(\'[data-dp-goto]\')) {\n      trigger.addEventListener(\'click\', (event) => {\n        if (trigger.dataset.dpGoto === \'__back\') return;\n        event.preventDefault();\n        showScreen(trigger.dataset.dpGoto);\n      });\n    }\n    window.addEventListener(\'dsh-design-screen\', (event) => showScreen(event.detail.screen));\n  </script>\n  ```\n\n## Component states\n\nDeclare the states the design can render on its root, and the preview supplies\na compact state selector that toggles `data-dp-state` on that element:\n\n```html\n<div id="app" data-dp-states="default,loading,empty,error">\n  <div class="banner" id="banner" hidden></div>\n  <table><tbody id="orders"></tbody></table>\n</div>\n```\n\n```css\n#app[data-dp-state="loading"] #banner { display: flex; }\n#app[data-dp-state="empty"] #banner::after { content: "No orders yet"; }\n```\n\n```js\nconst app = document.getElementById(\'app\');\nwindow.addEventListener(\'dsh-design-state\', () => render(app.dataset.dpState));\n```\n\n- The attribute lives on the same element that declares `data-dp-states`;\n  `default` (or the first listed state, or an authored `data-dp-state`) is the\n  initial value. Style each state from `#app[data-dp-state="\u2026"]`.\n- Render real, deterministic state content: a loading skeleton/spinner, an\n  empty message and an error message with a working retry. The retry can ask\n  the preview to return to `default` by dispatching `dsh-design-state-request`\n  (`detail: "default"` or `{ state: "default" }`), falling back to setting\n  `data-dp-state` yourself in a plain browser.\n- States are global to the design and persist while moving between screens;\n  combine them with screens if a state should apply to a particular page.\n- States are not a substitute for responsive design: still verify 390 \xD7 844,\n  768 \xD7 1024 and 1280 \xD7 800 with the device presets and visual QA.\n\n## Design tokens and the design system\n\nExpose the design-system values as CSS custom properties named\n`--dp-token-<id>` on `:root`. The preview lists them in its Design Tokens panel\nwhere they can be inspected, edited live, exported and re-imported as JSON.\n\n```css\n:root {\n  --dp-token-color-surface: light-dark(#ffffff, #141821);\n  --dp-token-color-ok: light-dark(#096b4b, #4bd6a4);\n  --dp-token-radius-control: 10px;\n  --dp-token-space-gutter: 22px;\n  --dp-token-font-sans: -apple-system, "Segoe UI", "PingFang SC", sans-serif;\n  --dp-token-shadow-card: 0 24px 50px -34px rgba(15, 20, 35, 0.5);\n}\n.card {\n  background: var(--dp-token-color-surface, #ffffff);\n  border-radius: var(--dp-token-radius-control, 10px);\n  box-shadow: var(--dp-token-shadow-card, 0 24px 50px -34px rgba(15, 20, 35, 0.5));\n}\n```\n\n- Always keep a literal fallback in every `var(--dp-token-\u2026, fallback)` so the\n  file renders correctly in a plain browser and before the preview connects.\n- Name tokens by role with a group prefix: `color-*`, `radius-*`, `space-*`,\n  `font-*`, `shadow-*`, `motion-*`. The prefix drives the design-system view\'s\n  grouping and default kind (swatch vs value), and the suffix becomes the label.\n- Alternatively declare extra tokens in `data-dp-tokens` on the root, either as\n  JSON (`data-dp-tokens=\'{"color-chart":"#16b8a6","motion-fast":"0.15s"}\'`) or\n  as `key=value; key2: value2` pairs. Keys normalize to `--dp-token-<kebab>`\n  and are mirrored onto `:root` by the preview; prefer `:root` CSS for tokens\n  that must paint before the preview connects.\n- Token values are single CSS values: no `;`, `{`, `}` or newlines.\n- Live `Tweak` controls also appear read-only in the Design Tokens panel under\n  "Tweak values"; they are exported by the Tweak studio, not the tokens JSON.\n- Tokens JSON is `{"v":1,"tokens":{"--dp-token-color-ok":"#096b4b"}}`. A token\n  import also accepts a bare token map, `{tokens:[{id,value}]}` and a shared\n  settings object that carries `tokens`/`tweaks`/`screen`/`state`; a `tweaks`\n  block is applied together with the Tweak studio\'s JSON import.\n- An import/override sets the custom property on `:root`; resetting restores\n  the authored values. The preview also dispatches `dsh-design-tokens` on\n  `window` when tokens change, if the design needs to react in JS.\n- Use tokens for shared design-system decisions (surfaces, semantic colors,\n  radii, spacing, elevation, type) and `Tweak` for values a reviewer should\n  play with per component. Avoid binding the same visual property to both.\n\n## Design controls\n\nThe preview supplies a `Tweak` helper that binds controls to the properties of your own state object. It renders nothing itself; the preview draws the control panel. Always guard it so the file still works in a plain browser:\n\n```html\n<script>\n  const state = { radius: 18, accent: \'#7c3aed\', playing: true };\n  const player = document.getElementById(\'player\');\n  function render() {\n    player.style.borderRadius = `${state.radius}px`;\n    player.style.setProperty(\'--accent\', state.accent);\n    player.querySelector(\'button\').textContent = state.playing ? \'Pause\' : \'Play\';\n  }\n  player.querySelector(\'button\').addEventListener(\'click\', () => {\n    state.playing = !state.playing;\n    render();\n  });\n  render();\n\n  if (globalThis.Tweak) {\n    const tweak = new Tweak({ container: player, onChange: render });\n    tweak.addSlider(state, \'radius\', { label: \'Corner radius\', min: 0, max: 40, unit: \'px\' });\n    tweak.addColorPicker(state, \'accent\', { label: \'Accent\', reference: \'--accent\' });\n    tweak.addToggle(state, \'playing\', { label: \'Playing\' });\n  }\n</script>\n```\n\n- `new Tweak({ container, onChange })`: one instance per independently editable component. Group headings come from the container\'s `aria-label`.\n- Write the container `aria-label`, every control `label`, and every select option label in the language the user is speaking; they are shown verbatim in the preview\'s control panel.\n- `addSlider(object, property, { min, max, step = 1, unit?, label?, reference? })`\n- `addColorPicker(object, property, { label?, reference? })`\n- `addToggle(object, property, { label?, reference? })`\n- `addSelect(object, property, { options, label?, reference? })` \u2014 options are strings or `{ label, value }`.\n- The helper writes the property, then calls `onChange`; keep `onChange` a pure local render function.\n- Keep `onChange` defensive: a thrown error is shown in the preview as a Tweak\n  render error, so fix it rather than shipping a control with no effect.\n- Use at most 12 controls per component and 12 options per select.\n- Never build your own controls panel or wire host callbacks; that is the preview\'s job.\n\n## Host globals\n\nOptional, for artifacts that already target Codex\'s widget host:\n\n- `window.openai.theme` / `visualizationTheme`: `"light"` or `"dark"`.\n- `window.openai.widgetState` and `setWidgetState(next)`: small per-preview state for user-selected filters, tabs or other local view settings. Keep it under 16 KiB. Read the initial state and apply incoming `openai:set_globals` events that include `detail.globals.widgetState` so locating a comment can restore that view. Publish changes from user actions and render restored state in the event handler.\n- `window.openai.sendFollowUpMessage({ prompt })`: asks the preview to put a message into the chat composer. Use it only from a deliberate user gesture.\n- `dsh-design-screen`, `dsh-design-screen-request`, `dsh-design-state`,\n  `dsh-design-state-request`, `dsh-design-tokens`: design-depth events and\n  requests described above. They are plain `CustomEvent`s on `window` (state\n  switches bubble from the state root), so guard for their absence in a plain\n  browser.\n\n## Show it in the reply\n\nThe design can appear inside your answer as a card. After writing the file, append a `design-preview` fence naming its workspace-relative path:\n\n````\n```design-preview\npath: design/login.design.html\n```\n````\n\n- The fence body is the path; optional `title: ...` and `height: 360-900` lines are allowed, or a JSON object with `path`, `title`, `height`.\n- Use the path relative to the workspace root (the same path you wrote), not an absolute path and not the HTML.\n- When an iteration should be compared with a design already shown in chat,\n  save it as a new file such as `design/login-v2.design.html` and point the new\n  reply at that file. Keep the previous file available for its original card.\n  When the user explicitly wants an in-place edit, reuse the existing path.\n- Keep the fence on its own block; the rest of the reply is normal Markdown.\n- The card renders the same device frame, annotation, comments, design controls and Send to chat as the Design Preview tab. The tab remains available when the user opens the file directly.\n- An invalid fence body renders as a plain code block; a valid path to a missing file renders an error card with Retry. Verify the path before answering.\n\n## Handing the file back\n\nAfter writing the file, append the `design-preview` fence above so the design appears in the reply, and tell the user the path. Do not paste the whole HTML into the conversation.\n\n## Review loop\n\nThe plugin exposes the user\'s design review annotations to you through two\nhost tools. Do not ask the user to copy-paste feedback; read it.\n\n### `design_preview`\n\n`design_preview({ action, designPath, ... })` \u2014 `designPath` is the design\'s\nworkspace path (for example `designs/aurora-dashboard.design.html`).\n\n- `read`: open comments, threads, resolutions, agent notes and versions; each\n  comment carries its element, viewport, theme, variant, Tweak, screen and\n  state snapshot plus any drawn shapes.\n- `wait`: block until the user sends new feedback (`timeoutMs`, default 120 s).\n  The result says whether the user is viewing or still drafting. If nobody is\n  looking, ask in the chat instead of waiting forever.\n- `note`: write the agent\'s note for this revision (what changed), optionally\n  resolving the addressed `commentIds`. The user sees it in the review panel;\n  use it after every fix.\n- `resolve` / `reply`: resolve or reopen comments (`reopen: true`) or answer a\n  thread (`commentId` + `text`).\n- `versions`: list the revision history.\n\nWorkflow: after publishing a design, `read`; while the user reviews, `wait`;\napply the feedback; edit the file; then `note` with what changed and the\naddressed ids. Never invent comments. Re-read the design after editing to\nconfirm the revision.\n\n### `design_preview_qa`\n\n`design_preview_qa({ path, viewport, theme, fullPage })` renders the HTML in\nheadless Chromium at desktop/tablet/mobile and light/dark, returns a\nscreenshot and checks console errors, uncaught errors, horizontal overflow,\nbroken resources and image load failures. Use it before claiming a visual\nfix: build is not verification. A code-only answer is acceptable only when the\ntool reports it cannot render.\n\n## Checklist before finishing\n\n- [ ] File name ends with `.design.html`.\n- [ ] No relative assets, no runtime network calls.\n- [ ] Renders at 390 px without horizontal scrolling.\n- [ ] Dark and light both readable (`light-dark()` or `[data-dsh-theme]`).\n- [ ] Variants (if any) use `data-variant`, first visible, others `hidden`.\n- [ ] Screens (if any) use `data-dp-screen` + labels; default screen is visible in markup and `data-dp-screens` layout is set (`switch` or `scroll`); rail/nav/breadcrumb stay in sync via `dsh-design-screen`.\n- [ ] Prototype links use `data-dp-goto` or `a[href="#screen"]`; `__back` works if present; clicking a link in Review mode pins it instead of navigating; the flow works without the preview too.\n- [ ] Component states (`data-dp-states`) implement every listed state with deterministic copy (loading/empty/error with retry); `data-dp-state` is styled on the state root; retry returns to `default`.\n- [ ] Design tokens use `--dp-token-*` (with literal fallbacks) or `data-dp-tokens`; the tokens panel shows grouped swatches/values, exports/imports JSON, and reset restores authored values.\n- [ ] Screens, states and tokens survive device presets, light/dark, carousel variants and Tweak changes; comments record the active screen/state and locate restores them.\n- [ ] Primary interactions (tabs, filters, toggles) work in browse mode; no dead primary controls.\n- [ ] Inline scripts are defensive; the Tweak `onChange` does not throw.\n- [ ] Tweak use is guarded by `if (globalThis.Tweak)`.\n- [ ] No carousel or control-panel JavaScript.\n- [ ] The reply includes a `design-preview` fence with the file path.\n- [ ] Review loop: `design_preview read` after publishing, `wait` while the user reviews, and `note`/`resolve` after fixes.\n- [ ] Visual QA: `design_preview_qa` at mobile and desktop, light and dark, before claiming a visual fix.\n';

// src/host/qa.ts
import { createHash } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { mkdir, realpath, stat, writeFile } from "node:fs/promises";
import { homedir as osHomedir, tmpdir as osTmpdir } from "node:os";
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
var QA_TOOL_NAME = "design_preview_qa";
var QA_CHROMIUM_ENV = "DSH_DESIGN_PREVIEW_CHROMIUM";
var QA_DEFAULT_TIMEOUT_MS = 15e3;
var QA_DEFAULT_SETTLE_MS = 2e3;
var QA_VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 390, height: 844 }
};
var CANNED_VIEWPORT_ERROR = "viewport must be one of desktop (1280x800), tablet (768x1024), or mobile (390x844)";
var CANNED_THEME_ERROR = 'theme must be "light" or "dark"';
function resolveQaViewport(preset) {
  if (preset !== "desktop" && preset !== "tablet" && preset !== "mobile") {
    throw new Error(`${CANNED_VIEWPORT_ERROR}; received ${JSON.stringify(preset)}`);
  }
  const { width, height } = QA_VIEWPORTS[preset];
  return { preset, width, height };
}
function resolveQaScheme(theme) {
  if (theme !== "light" && theme !== "dark") {
    throw new Error(`${CANNED_THEME_ERROR}; received ${JSON.stringify(theme)}`);
  }
  return theme;
}
var QaBrowserUnavailableError = class extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = "QaBrowserUnavailableError";
  }
};
var MAX_CONSOLE_ERRORS = 10;
var MAX_PAGE_ERRORS = 10;
var MAX_BROKEN_RESOURCES = 10;
var MAX_IMAGE_FAILURES = 10;
var MAX_OVERFLOW_OFFENDERS = 8;
var MAX_ERROR_TEXT = 400;
var MAX_URL_TEXT = 300;
var QA_CONTRAST_AA_NORMAL = 4.5;
var QA_CONTRAST_AA_LARGE = 3;
var QA_LARGE_TEXT_PX = 24;
var QA_LARGE_BOLD_PX = 18.66;
var QA_LARGE_BOLD_WEIGHT = 700;
var QA_TARGET_SIZE_MIN = 24;
var QA_TARGET_SIZE_TOUCH = 44;
var MAX_CONTRAST_FAILURES = 12;
var MAX_SMALL_TARGETS = 10;
var MAX_IMAGE_ALT_ISSUES = 10;
var MAX_FONT_ISSUES = 10;
var MAX_A11Y_TEXT = 80;
var IMAGE_MEDIA_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
var QA_CHECKS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "consoleErrors",
    "pageErrors",
    "brokenResources",
    "imageFailures",
    "horizontalOverflow",
    "loadTimedOut",
    "counts"
  ],
  properties: {
    consoleErrors: {
      type: "array",
      description: "Console errors (capped; see counts).",
      items: { type: "string" }
    },
    pageErrors: {
      type: "array",
      description: "Uncaught page errors (capped; see counts).",
      items: { type: "string" }
    },
    brokenResources: {
      type: "array",
      description: "Failed or HTTP-error subresource requests (capped; see counts).",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["url", "reason"],
        properties: {
          url: { type: "string" },
          reason: { type: "string" },
          status: { type: "integer" },
          resourceType: { type: "string" }
        }
      }
    },
    imageFailures: {
      type: "array",
      description: "Images that failed to load or never completed (capped; see counts).",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["src", "reason"],
        properties: {
          src: { type: "string" },
          alt: { type: "string" },
          reason: { type: "string", enum: ["failed", "pending"] }
        }
      }
    },
    horizontalOverflow: {
      type: "object",
      additionalProperties: false,
      required: ["overflow", "scrollWidth", "viewportWidth", "overflowPx", "offenders"],
      properties: {
        overflow: { type: "boolean" },
        scrollWidth: { type: "integer" },
        viewportWidth: { type: "integer" },
        overflowPx: { type: "integer" },
        offenders: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["selector", "right", "width"],
            properties: {
              selector: { type: "string" },
              right: { type: "integer" },
              width: { type: "integer" }
            }
          }
        }
      }
    },
    loadTimedOut: { type: "boolean", description: "The load event did not fire before the timeout." },
    counts: {
      type: "object",
      additionalProperties: false,
      required: ["consoleErrors", "pageErrors", "brokenResources", "imageFailures", "overflowOffenders"],
      properties: {
        consoleErrors: { type: "integer" },
        pageErrors: { type: "integer" },
        brokenResources: { type: "integer" },
        imageFailures: { type: "integer" },
        overflowOffenders: { type: "integer" }
      }
    }
  }
};
var QA_ACCESSIBILITY_SCHEMA = {
  type: "object",
  description: "Accessibility checks: WCAG AA contrast, target sizes, image alt text, and font loading.",
  additionalProperties: false,
  required: ["contrastFailures", "smallTargets", "imageAltIssues", "fontIssues", "touchGuidance", "counts"],
  properties: {
    contrastFailures: {
      type: "array",
      description: "Visible text elements below the AA contrast threshold (capped; see counts).",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["selector", "text", "fg", "bg", "ratio", "size", "required", "large", "fontWeight"],
        properties: {
          selector: { type: "string" },
          text: { type: "string" },
          fg: { type: "string" },
          bg: { type: "string" },
          ratio: { type: "number" },
          size: { type: "number" },
          required: { type: "number" },
          large: { type: "boolean" },
          fontWeight: { type: "number" }
        }
      }
    },
    smallTargets: {
      type: "array",
      description: "Visible interactive targets below 24x24 CSS px (capped; see counts).",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["selector", "rect", "threshold"],
        properties: {
          selector: { type: "string" },
          label: { type: "string" },
          rect: {
            type: "object",
            additionalProperties: false,
            required: ["x", "y", "width", "height"],
            properties: {
              x: { type: "number" },
              y: { type: "number" },
              width: { type: "number" },
              height: { type: "number" }
            }
          },
          threshold: { type: "number" }
        }
      }
    },
    imageAltIssues: {
      type: "array",
      description: "Images with missing or meaningfully-empty alt text (capped; see counts).",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "selector", "src", "reason"],
        properties: {
          kind: { type: "string", enum: ["missing-alt", "empty-alt", "linked-image"] },
          selector: { type: "string" },
          src: { type: "string" },
          alt: { type: "string" },
          reason: { type: "string" }
        }
      }
    },
    fontIssues: {
      type: "array",
      description: "Declared font load failures and elements falling back to another font (capped; see counts).",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "family"],
        properties: {
          kind: { type: "string", enum: ["load-failure", "fallback"] },
          family: { type: "string" },
          selector: { type: "string" },
          text: { type: "string" },
          fontFamily: { type: "string" },
          status: { type: "string", enum: ["error", "loading", "unloaded"] },
          weight: { type: "string" },
          style: { type: "string" }
        }
      }
    },
    touchGuidance: {
      type: "object",
      description: "44px touch-target guidance; informational and never fails ok.",
      additionalProperties: false,
      required: ["minimum", "recommended", "underRecommended"],
      properties: {
        minimum: { type: "integer" },
        recommended: { type: "integer" },
        underRecommended: { type: "integer" }
      }
    },
    counts: {
      type: "object",
      additionalProperties: false,
      required: ["contrastFailures", "smallTargets", "imageAltIssues", "fontIssues"],
      properties: {
        contrastFailures: { type: "integer" },
        smallTargets: { type: "integer" },
        imageAltIssues: { type: "integer" },
        fontIssues: { type: "integer" }
      }
    }
  }
};
var QA_OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "file",
    "viewport",
    "width",
    "height",
    "theme",
    "fullPage",
    "pageHeight",
    "screenshot",
    "ok",
    "checks",
    "accessibility"
  ],
  properties: {
    file: { type: "string", description: "Design path relative to the session workspace." },
    viewport: { type: "string", enum: ["desktop", "tablet", "mobile"] },
    width: { type: "integer", description: "Requested viewport width in CSS pixels." },
    height: { type: "integer", description: "Requested viewport height in CSS pixels." },
    theme: { type: "string", enum: ["light", "dark"] },
    fullPage: { type: "boolean" },
    pageHeight: { type: "integer", description: "Document scroll height in CSS pixels at this viewport." },
    screenshot: {
      type: "object",
      additionalProperties: false,
      required: ["width", "height", "bytes"],
      properties: {
        width: { type: "integer" },
        height: { type: "integer" },
        bytes: { type: "integer" }
      }
    },
    ok: { type: "boolean", description: "True when every check passed." },
    checks: QA_CHECKS_SCHEMA,
    accessibility: QA_ACCESSIBILITY_SCHEMA,
    image: {
      type: "object",
      description: "Durable attachment reference for the screenshot, when attached.",
      additionalProperties: false,
      required: ["attachmentId", "mediaType", "bytes", "width", "height"],
      properties: {
        attachmentId: { type: "string" },
        mediaType: { type: "string", enum: ["image/png", "image/jpeg", "image/webp", "image/gif"] },
        bytes: { type: "integer" },
        width: { type: "integer" },
        height: { type: "integer" },
        name: { type: "string" },
        originalDimensions: {
          type: "object",
          additionalProperties: false,
          required: ["width", "height"],
          properties: {
            width: { type: "integer" },
            height: { type: "integer" }
          }
        }
      }
    },
    imagePath: { type: "string", description: "Absolute host path where the PNG was saved when it could not be attached." },
    note: { type: "string", description: "Why the screenshot was not attached." }
  }
};
var QA_TOOL_PARAMETERS = {
  type: "object",
  additionalProperties: false,
  properties: {
    path: {
      type: "string",
      description: "Workspace-relative or absolute path to an .html design file inside the session workspace."
    },
    viewport: {
      type: "string",
      enum: ["desktop", "tablet", "mobile"],
      default: "desktop",
      description: "Viewport preset: desktop 1280x800, tablet 768x1024, or mobile 390x844. Defaults to desktop."
    },
    theme: {
      type: "string",
      enum: ["light", "dark"],
      default: "light",
      description: "Color scheme emulated for prefers-color-scheme and color-scheme. Defaults to light."
    },
    fullPage: {
      type: "boolean",
      default: false,
      description: "Capture the whole scrollable page instead of only the viewport. Defaults to false."
    }
  },
  required: ["path"]
};
var QA_TOOL_DESCRIPTION = "Render a design HTML file and run visual QA checks on it: console errors, uncaught page errors, horizontal overflow at the viewport width, broken resources, image load failures, and accessibility checks (WCAG AA text contrast, 24x24 target sizes with 44px touch guidance, image alt text, and loaded fonts). Returns a text report with the checks and a screenshot image. Use it to verify a design after editing, including responsive viewports and light/dark color schemes.";
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function errorMessage(error) {
  if (error instanceof Error) return error.message || error.name || "Error";
  if (typeof error === "string") return error;
  try {
    const json = JSON.stringify(error);
    if (typeof json === "string") return json;
  } catch {
  }
  return String(error);
}
function collapseWhitespace(text) {
  return text.replace(/\s+/g, " ").trim();
}
function truncateText(text, max) {
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1))}\u2026`;
}
function compactError(error, max = 600) {
  return truncateText(collapseWhitespace(errorMessage(error)), max);
}
function nonNegativeInteger(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return void 0;
  return Math.max(0, Math.round(value));
}
function isQaImageMediaType(value) {
  return typeof value === "string" && IMAGE_MEDIA_TYPES.includes(value);
}
function isTimeoutError(error) {
  const name = typeof error === "object" && error !== null && "name" in error ? String(error.name) : "";
  if (/timeout/i.test(name)) return true;
  return /timeout\s+\d+\s*ms\s+exceeded/i.test(errorMessage(error)) || /timed?\s*out/i.test(name);
}
function abortError(signal) {
  const reason = signal?.reason;
  if (reason instanceof Error) return reason;
  const error = new Error("design_preview_qa was aborted");
  error.name = "AbortError";
  return error;
}
function throwIfAborted(signal) {
  if (signal?.aborted) throw abortError(signal);
}
function isAbortError(error) {
  return error instanceof Error && error.name === "AbortError";
}
function validateViewport(raw) {
  if (raw === void 0) return "desktop";
  if (raw !== "desktop" && raw !== "tablet" && raw !== "mobile") {
    throw new Error(`${CANNED_VIEWPORT_ERROR}; received ${JSON.stringify(raw)}`);
  }
  return raw;
}
function validateTheme(raw) {
  if (raw === void 0) return "light";
  if (raw !== "light" && raw !== "dark") {
    throw new Error(`${CANNED_THEME_ERROR}; received ${JSON.stringify(raw)}`);
  }
  return raw;
}
function validateQaArgs(raw) {
  if (!isRecord(raw)) {
    throw new Error("design_preview_qa expects an object argument with a `path` field");
  }
  const allowed = /* @__PURE__ */ new Set(["path", "viewport", "theme", "fullPage"]);
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) {
      throw new Error(
        `design_preview_qa does not accept \`${key}\`; accepted parameters: path, viewport, theme, fullPage`
      );
    }
  }
  if (typeof raw.path !== "string" || raw.path.trim().length === 0) {
    throw new Error("design_preview_qa requires `path` as a non-empty workspace path to an HTML file");
  }
  const viewport = validateViewport(raw.viewport);
  const theme = validateTheme(raw.theme);
  let fullPage = false;
  if (raw.fullPage !== void 0) {
    if (typeof raw.fullPage !== "boolean") {
      throw new Error("design_preview_qa: `fullPage` must be a boolean");
    }
    fullPage = raw.fullPage;
  }
  return { path: raw.path.trim(), viewport, theme, fullPage };
}
function isInside(root, candidate) {
  const rel = relative(root, candidate);
  return rel.length > 0 && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}
async function resolveDesignFile(input, workspace) {
  const trimmed = typeof input === "string" ? input.trim() : "";
  if (trimmed.length === 0) throw new Error("design file path is empty");
  const rawWorkspace = resolve(workspace);
  let workspaceReal;
  try {
    workspaceReal = await realpath(rawWorkspace);
  } catch {
    throw new Error(`cannot resolve design "${trimmed}": session workspace ${rawWorkspace} is unavailable`);
  }
  const candidate = isAbsolute(trimmed) ? resolve(trimmed) : resolve(workspaceReal, trimmed);
  if (!isInside(workspaceReal, candidate)) {
    throw new Error(`design file must be inside the session workspace: "${trimmed}" resolves to ${candidate}`);
  }
  let fileReal;
  try {
    fileReal = await realpath(candidate);
  } catch {
    const displayWorkspace = workspaceReal === rawWorkspace ? rawWorkspace : workspaceReal;
    throw new Error(`design file not found: "${trimmed}" (in workspace ${displayWorkspace})`);
  }
  if (!isInside(workspaceReal, fileReal)) {
    throw new Error(`design file resolves outside the session workspace: "${trimmed}"`);
  }
  let info;
  try {
    info = await stat(fileReal);
  } catch (error) {
    throw new Error(`cannot read design file "${trimmed}": ${compactError(error, 200)}`);
  }
  if (!info.isFile()) {
    throw new Error(`design path is not a file: "${trimmed}"`);
  }
  if (!/\.html?$/i.test(fileReal)) {
    throw new Error(`design file must be .html or .htm: "${trimmed}"`);
  }
  const displayPath = relative(workspaceReal, fileReal).split(sep).join("/");
  return { path: fileReal, displayPath, workspace: workspaceReal };
}
function displayResourceUrl(url, workspace) {
  if (typeof url !== "string" || url.length === 0) return "";
  if (workspace !== void 0 && workspace.length > 0) {
    try {
      const rootUrl = pathToFileURL(resolve(workspace)).href;
      const prefix = rootUrl.endsWith("/") ? rootUrl : `${rootUrl}/`;
      if (url.startsWith(prefix)) {
        const encoded = url.slice(prefix.length);
        let decoded = encoded;
        try {
          decoded = decodeURIComponent(encoded);
        } catch {
        }
        if (decoded.length > 0) return truncateText(decoded, MAX_URL_TEXT);
      }
    } catch {
    }
  }
  return truncateText(url, MAX_URL_TEXT);
}
function pngDimensions(png) {
  if (!(png instanceof Uint8Array) || png.byteLength < 24) return void 0;
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let index = 0; index < signature.length; index += 1) {
    if (png[index] !== signature[index]) return void 0;
  }
  if (png[12] !== 73 || png[13] !== 72 || png[14] !== 68 || png[15] !== 82) return void 0;
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}
function safeReaddir(path) {
  try {
    return existsSync(path) ? readdirSync(path) : [];
  } catch {
    return [];
  }
}
function resolveBrowsersRoot(env, platform, home, fromExecutable) {
  const configured = env.PLAYWRIGHT_BROWSERS_PATH?.trim();
  if (configured === "0") return fromExecutable;
  if (configured) return resolve(configured);
  if (fromExecutable) return fromExecutable;
  if (platform === "darwin") return join(home, "Library", "Caches", "ms-playwright");
  if (platform === "win32") {
    const local = env.LOCALAPPDATA?.trim();
    return join(local && local.length > 0 ? local : join(home, "AppData", "Local"), "ms-playwright");
  }
  const xdg = env.XDG_CACHE_HOME?.trim();
  return join(xdg && xdg.length > 0 ? resolve(xdg) : join(home, ".cache"), "ms-playwright");
}
function parsePlaywrightExecutable(executablePath, platform) {
  if (!executablePath) return void 0;
  const parts = executablePath.split(/[\\/]+/).filter((part) => part.length > 0);
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const part = parts[index];
    if (part === void 0) continue;
    const match = /^chromium(?:_headless_shell)?-(\d+)$/.exec(part);
    if (!match) continue;
    const revision = Number(match[1]);
    if (!Number.isSafeInteger(revision) || revision <= 0) continue;
    const rootParts = parts.slice(0, index);
    if (rootParts.length === 0) return void 0;
    const absolute = isAbsolute(executablePath);
    if (platform === "win32") {
      const unc = /^\\\\/.test(executablePath) ? "\\\\" : "";
      return { root: `${unc}${rootParts.join("\\")}`, revision };
    }
    return { root: `${absolute ? "/" : ""}${rootParts.join("/")}`, revision };
  }
  return void 0;
}
function headlessShellBinaryPaths(root, dirName, platform) {
  if (platform === "win32") {
    return [
      join(root, dirName, "chrome-headless-shell-win64", "chrome-headless-shell.exe"),
      join(root, dirName, "chrome-headless-shell-win32", "chrome-headless-shell.exe"),
      join(root, dirName, "chrome-win", "headless_shell.exe")
    ];
  }
  if (platform === "darwin") {
    return [
      join(root, dirName, "chrome-headless-shell-mac-arm64", "chrome-headless-shell"),
      join(root, dirName, "chrome-headless-shell-mac-x64", "chrome-headless-shell"),
      join(root, dirName, "chrome-mac", "headless_shell")
    ];
  }
  return [
    join(root, dirName, "chrome-headless-shell-linux64", "chrome-headless-shell"),
    join(root, dirName, "chrome-linux", "headless_shell")
  ];
}
function chromiumBinaryPaths(root, dirName, platform) {
  if (platform === "win32") {
    return [
      join(root, dirName, "chrome-win64", "chrome.exe"),
      join(root, dirName, "chrome-win", "chrome.exe")
    ];
  }
  if (platform === "darwin") {
    return [
      join(root, dirName, "chrome-mac-arm64", "Chromium.app", "Contents", "MacOS", "Chromium"),
      join(root, dirName, "chrome-mac-x64", "Chromium.app", "Contents", "MacOS", "Chromium"),
      join(root, dirName, "chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium")
    ];
  }
  return [join(root, dirName, "chrome-linux64", "chrome"), join(root, dirName, "chrome-linux", "chrome")];
}
function systemChromePaths(env, platform, home) {
  if (platform === "darwin") {
    return [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
      join(home, "Applications", "Google Chrome.app", "Contents", "MacOS", "Google Chrome"),
      join(home, "Applications", "Chromium.app", "Contents", "MacOS", "Chromium")
    ];
  }
  if (platform === "win32") {
    const roots = [
      env.ProgramFiles?.trim() || "C:\\Program Files",
      env["ProgramFiles(x86)"]?.trim() || "C:\\Program Files (x86)",
      env.LOCALAPPDATA?.trim() || join(home, "AppData", "Local")
    ];
    const paths = [];
    for (const root of roots) {
      paths.push(
        join(root, "Google", "Chrome", "Application", "chrome.exe"),
        join(root, "Chromium", "Application", "chrome.exe"),
        join(root, "Microsoft", "Edge", "Application", "msedge.exe")
      );
    }
    return paths;
  }
  return [
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/opt/google/chrome/chrome",
    "/snap/bin/chromium",
    "/usr/bin/microsoft-edge",
    "/usr/bin/microsoft-edge-stable"
  ];
}
function listPlaywrightBrowserDirs(root, readdir) {
  if (!root) return [];
  const dirs = [];
  for (const name of readdir(root)) {
    const headless = /^chromium_headless_shell-(\d+)$/.exec(name);
    if (headless) {
      const revision = Number(headless[1]);
      if (Number.isSafeInteger(revision) && revision > 0) {
        dirs.push({ name, revision, kind: "headless-shell" });
      }
      continue;
    }
    const chromium = /^chromium-(\d+)$/.exec(name);
    if (chromium) {
      const revision = Number(chromium[1]);
      if (Number.isSafeInteger(revision) && revision > 0) {
        dirs.push({ name, revision, kind: "chromium" });
      }
    }
  }
  return dirs;
}
function resolveChromiumExecutables(options = {}) {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const home = options.homedir ?? osHomedir();
  const exists = options.exists ?? existsSync;
  const readdir = options.readdir ?? safeReaddir;
  const override = env[QA_CHROMIUM_ENV]?.trim();
  if (override) {
    if (!exists(override)) {
      throw new QaBrowserUnavailableError(
        `${QA_CHROMIUM_ENV} is set to ${JSON.stringify(override)}, but no executable exists there.`
      );
    }
    return [{ path: override, source: "env" }];
  }
  const expected = parsePlaywrightExecutable(options.playwrightExecutablePath, platform);
  const browsersRoot = resolveBrowsersRoot(env, platform, home, expected?.root);
  const dirs = listPlaywrightBrowserDirs(browsersRoot, readdir);
  const byRevision = /* @__PURE__ */ new Map();
  for (const dir of dirs) {
    const entry = byRevision.get(dir.revision) ?? { headless: [], chromium: [] };
    if (dir.kind === "headless-shell") entry.headless.push(dir.name);
    else entry.chromium.push(dir.name);
    byRevision.set(dir.revision, entry);
  }
  const revisions = [...byRevision.keys()].sort((a, b) => b - a);
  if (expected !== void 0 && byRevision.has(expected.revision)) {
    const ordered = [expected.revision, ...revisions.filter((revision) => revision !== expected.revision)];
    revisions.splice(0, revisions.length, ...ordered);
  }
  const candidates = [];
  const seen = /* @__PURE__ */ new Set();
  const add = (path, source) => {
    if (!path || seen.has(path) || !exists(path)) return;
    seen.add(path);
    candidates.push({ path, source });
  };
  for (const revision of revisions) {
    const entry = byRevision.get(revision);
    if (!entry || !browsersRoot) continue;
    for (const name of entry.headless) {
      for (const path of headlessShellBinaryPaths(browsersRoot, name, platform)) add(path, "playwright-headless-shell");
    }
    for (const name of entry.chromium) {
      for (const path of chromiumBinaryPaths(browsersRoot, name, platform)) add(path, "playwright-chromium");
    }
  }
  if (options.playwrightExecutablePath) add(options.playwrightExecutablePath, "playwright");
  for (const path of systemChromePaths(env, platform, home)) add(path, "system");
  return candidates;
}
async function launchQaBrowser(options = {}) {
  const env = options.env ?? process.env;
  let chromium;
  try {
    const playwright = await import("playwright-core");
    chromium = playwright.chromium;
  } catch (error) {
    throw new QaBrowserUnavailableError(
      `design_preview_qa needs the playwright-core package to launch Chromium: ${compactError(error, 200)}`,
      { cause: error }
    );
  }
  let playwrightExecutablePath;
  try {
    playwrightExecutablePath = chromium.executablePath();
  } catch {
    playwrightExecutablePath = void 0;
  }
  const explicit = options.executablePath?.trim();
  const envOverride = env[QA_CHROMIUM_ENV]?.trim();
  let candidates;
  if (explicit) {
    if (!existsSync(explicit)) {
      throw new QaBrowserUnavailableError(
        `design_preview_qa executablePath ${JSON.stringify(explicit)} does not exist.`
      );
    }
    candidates = [{ path: explicit, source: "env" }];
  } else {
    candidates = resolveChromiumExecutables({
      env,
      homedir: options.homedir,
      playwrightExecutablePath
    });
  }
  const attempts = candidates.map((candidate) => ({
    path: candidate.path,
    source: candidate.source
  }));
  if (!explicit && !envOverride) attempts.push({ source: "playwright-default" });
  const failures = [];
  for (const attempt of attempts) {
    try {
      const browser = await chromium.launch({
        headless: true,
        timeout: Math.max(5e3, Math.min(options.timeoutMs ?? 2e4, 3e4)),
        ...attempt.path ? { executablePath: attempt.path } : {}
      });
      return browser;
    } catch (error) {
      failures.push(`${attempt.source}${attempt.path ? ` (${attempt.path})` : ""}: ${compactError(error, 400)}`);
    }
  }
  const detail = failures.length > 0 ? ` Attempts: ${failures.join("; ")}.` : "";
  throw new QaBrowserUnavailableError(
    `design_preview_qa could not launch Chromium.${detail} Install a Chromium build (for example \`npx playwright-core install chromium\`) or set ${QA_CHROMIUM_ENV} to a Chrome/Chromium executable.`
  );
}
function qaSchemeCss(theme) {
  return `:root, :root * { color-scheme: ${theme} !important; }`;
}
function qaSchemeInitScript(theme) {
  return `(() => {
  var scheme = ${JSON.stringify(theme)};
  var css = ${JSON.stringify(qaSchemeCss(theme))};
  function apply() {
    var root = document.documentElement;
    if (!root) return false;
    root.style.setProperty('color-scheme', scheme, 'important');
    root.setAttribute('data-dsh-theme', scheme);
    var style = document.querySelector('style[data-dsh-design-qa]');
    if (!style) {
      style = document.createElement('style');
      style.setAttribute('data-dsh-design-qa', '');
      (document.head || root).appendChild(style);
    }
    style.textContent = css;
    return true;
  }
  if (!apply()) {
    var tries = 0;
    var timer = setInterval(function () { tries += 1; if (apply() || tries > 200) clearInterval(timer); }, 0);
    document.addEventListener('readystatechange', apply);
  }
})();`;
}
function qaInspectScript(theme, settleMs) {
  const settle = Math.max(0, Math.round(settleMs));
  return `(async () => {
  var scheme = ${JSON.stringify(theme)};
  var settleMs = ${JSON.stringify(settle)};
  var css = ${JSON.stringify(qaSchemeCss(theme))};
  var docEl = document.documentElement;
  if (docEl) {
    docEl.style.setProperty('color-scheme', scheme, 'important');
    docEl.setAttribute('data-dsh-theme', scheme);
    var schemeStyle = document.querySelector('style[data-dsh-design-qa]');
    if (!schemeStyle) {
      schemeStyle = document.createElement('style');
      schemeStyle.setAttribute('data-dsh-design-qa', '');
      (document.head || docEl).appendChild(schemeStyle);
    }
    schemeStyle.textContent = css;
  }
  var delay = function (ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); };
  var deadline = Date.now() + settleMs;
  var snapshotImages = function () { return Array.prototype.slice.call(document.images || []); };
  var images = snapshotImages();
  for (var i = 0; i < images.length; i += 1) {
    try { if (images[i].loading === 'lazy') images[i].loading = 'eager'; } catch (error) {}
  }
  if (document.fonts && document.fonts.ready) {
    try { await Promise.race([document.fonts.ready.catch(function () {}), delay(settleMs)]); } catch (error) {}
  }
  while (Date.now() < deadline) {
    images = snapshotImages();
    var pending = images.filter(function (img) { return !img.complete; });
    if (pending.length === 0) break;
    await delay(50);
  }
  // Finish CSS transitions/animations so computed colors and layout match the
  // screenshot (which is captured with animations disabled). Without this, a
  // theme-induced background transition can be measured mid-flight.
  try {
    if (typeof document.getAnimations === 'function') {
      var activeAnimations = document.getAnimations();
      for (var ani = 0; ani < activeAnimations.length; ani += 1) {
        try {
          activeAnimations[ani].finish();
        } catch (error) {
          try {
            activeAnimations[ani].cancel();
          } catch (error2) {}
        }
      }
    }
  } catch (error) {}
  await new Promise(function (resolve) {
    var done = false;
    var finish = function () { if (done) return; done = true; resolve(); };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(function () { requestAnimationFrame(finish); });
    }
    setTimeout(finish, 100);
  });
  var viewportWidth = window.innerWidth || (docEl ? docEl.clientWidth : 0) || 0;
  var scrollWidth = Math.max(docEl ? docEl.scrollWidth : 0, document.body ? document.body.scrollWidth : 0);
  var scrollHeight = Math.max(docEl ? docEl.scrollHeight : 0, document.body ? document.body.scrollHeight : 0);
  var overflowPx = Math.max(0, scrollWidth - viewportWidth);
  var offenders = [];
  var offenderCount = 0;
  var selectorOf = function (element) {
    var tag = element.tagName ? element.tagName.toLowerCase() : 'node';
    var out = tag;
    if (element.id) {
      out += '#' + element.id;
    } else {
      var rawClass = '';
      if (typeof element.className === 'string') rawClass = element.className;
      else if (element.className && typeof element.className.baseVal === 'string') rawClass = element.className.baseVal;
      var names = rawClass.trim().split(/\\s+/).filter(Boolean).slice(0, 2);
      if (names.length > 0) out += '.' + names.join('.');
    }
    return out.slice(0, 100);
  };
  if (overflowPx > 1) {
    var clippedByAncestor = function (element) {
      var node = element.parentElement;
      while (node) {
        var style = window.getComputedStyle(node);
        if (style && style.overflowX !== 'visible') return true;
        node = node.parentElement;
      }
      return false;
    };
    var skipTags = { HTML: 1, BODY: 1, HEAD: 1, SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, TITLE: 1, NOSCRIPT: 1, TEMPLATE: 1 };
    var all = document.querySelectorAll('*');
    for (var k = 0; k < all.length; k += 1) {
      var element = all[k];
      if (skipTags[element.tagName]) continue;
      var rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (rect.right <= viewportWidth + 1) continue;
      if (clippedByAncestor(element)) continue;
      offenderCount += 1;
      if (offenders.length < ${MAX_OVERFLOW_OFFENDERS}) {
        offenders.push({
          selector: selectorOf(element),
          right: Math.round(rect.right),
          width: Math.round(rect.width),
        });
      }
    }
    offenders.sort(function (a, b) { return b.right - a.right; });
  }
  var imageFailures = [];
  var imageFailureCount = 0;
  var seenImages = {};
  images = snapshotImages();
  for (var j = 0; j < images.length; j += 1) {
    var img = images[j];
    var authored = img.getAttribute('src') || '';
    var srcset = img.getAttribute('srcset') || '';
    var current = img.currentSrc || '';
    if (!authored.trim() && !srcset.trim() && !current) continue;
    var failed = img.complete && img.naturalWidth === 0;
    var stillPending = !img.complete;
    if (!failed && !stillPending) continue;
    var src = authored || current || srcset;
    if (!src) continue;
    var alt = img.getAttribute('alt') || '';
    var reason = failed ? 'failed' : 'pending';
    var key = src + '|' + alt + '|' + reason;
    if (seenImages[key]) continue;
    seenImages[key] = true;
    imageFailureCount += 1;
    if (imageFailures.length < ${MAX_IMAGE_FAILURES}) {
      imageFailures.push({ src: src, alt: alt, reason: reason });
    }
  }
  // ---- Accessibility: contrast, target sizes, image alt, fonts ----
  var htmlNamespace = 'http://www.w3.org/1999/xhtml';
  var a11yStyleCache = new Map();
  var a11yStyle = function (element) {
    var style = a11yStyleCache.get(element);
    if (!style) {
      style = window.getComputedStyle(element);
      a11yStyleCache.set(element, style);
    }
    return style;
  };
  var colorCache = {};
  var colorCanvas = null;
  var colorContext = null;
  var parseColor = function (css) {
    if (typeof css !== 'string' || !css) return [0, 0, 0, 0];
    if (Object.prototype.hasOwnProperty.call(colorCache, css)) return colorCache[css];
    var out = [0, 0, 0, 0];
    try {
      if (!colorCanvas) {
        colorCanvas = document.createElement('canvas');
        colorCanvas.width = 1;
        colorCanvas.height = 1;
        colorContext = colorCanvas.getContext('2d', { willReadFrequently: true });
      }
      if (colorContext) {
        colorContext.clearRect(0, 0, 1, 1);
        colorContext.fillStyle = 'rgba(0, 0, 0, 0)';
        colorContext.fillStyle = css;
        colorContext.fillRect(0, 0, 1, 1);
        var data = colorContext.getImageData(0, 0, 1, 1).data;
        out = [data[0] / 255, data[1] / 255, data[2] / 255, data[3] / 255];
      }
    } catch (error) {
      out = [0, 0, 0, 0];
    }
    colorCache[css] = out;
    return out;
  };
  var overColor = function (src, dst) {
    var sa = src[3];
    var da = dst[3];
    var oa = sa + da * (1 - sa);
    if (oa <= 0.000001) return [0, 0, 0, 0];
    return [
      (src[0] * sa + dst[0] * da * (1 - sa)) / oa,
      (src[1] * sa + dst[1] * da * (1 - sa)) / oa,
      (src[2] * sa + dst[2] * da * (1 - sa)) / oa,
      oa,
    ];
  };
  var scaleAlpha = function (color, opacity) {
    return [color[0], color[1], color[2], color[3] * opacity];
  };
  var toBytes = function (color) {
    return [
      Math.round(Math.max(0, Math.min(1, color[0])) * 255),
      Math.round(Math.max(0, Math.min(1, color[1])) * 255),
      Math.round(Math.max(0, Math.min(1, color[2])) * 255),
    ];
  };
  var toHex = function (bytes) {
    var out = '#';
    for (var hi = 0; hi < 3; hi += 1) {
      var part = bytes[hi].toString(16);
      out += part.length < 2 ? '0' + part : part;
    }
    return out;
  };
  var linearChannel = function (byte) {
    var c = byte / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  var luminance = function (bytes) {
    return 0.2126 * linearChannel(bytes[0]) + 0.7152 * linearChannel(bytes[1]) + 0.0722 * linearChannel(bytes[2]);
  };
  var contrastRatio = function (a, b) {
    var la = luminance(a);
    var lb = luminance(b);
    var high = Math.max(la, lb);
    var low = Math.min(la, lb);
    return (high + 0.05) / (low + 0.05);
  };
  var round2 = function (value) {
    return Math.round(value * 100) / 100;
  };
  var collapse = function (text) {
    return String(text || '').replace(/\\s+/g, ' ').trim();
  };
  var directTextOf = function (element) {
    var out = '';
    for (var node = element.firstChild; node; node = node.nextSibling) {
      if (node.nodeType === 3) out += node.nodeValue || '';
    }
    return collapse(out);
  };
  var effectiveOpacityOf = function (element) {
    var value = 1;
    var node = element;
    while (node && node.nodeType === 1) {
      var raw = parseFloat(a11yStyle(node).opacity);
      if (!isNaN(raw)) value *= Math.max(0, Math.min(1, raw));
      node = node.parentElement;
    }
    return value;
  };
  var isSrOnly = function (element) {
    var style = a11yStyle(element);
    if (style.clipPath && style.clipPath !== 'none') return true;
    if (style.clip && style.clip !== 'auto' && style.clip !== '') return true;
    return false;
  };
  var isVisuallyRendered = function (element) {
    if (!element || element.nodeType !== 1) return false;
    if (element.namespaceURI && element.namespaceURI !== htmlNamespace) return false;
    if (element.hasAttribute('hidden')) return false;
    var style = a11yStyle(element);
    if (style.display === 'none' || style.visibility !== 'visible' || style.contentVisibility === 'hidden') return false;
    if (isSrOnly(element)) return false;
    if (effectiveOpacityOf(element) <= 0) return false;
    var rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    return true;
  };
  var chainOf = function (element) {
    var chain = [];
    var node = element;
    while (node && node.nodeType === 1) {
      chain.push(node);
      node = node.parentElement;
    }
    return chain;
  };
  var skipTextTags = {
    SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, TITLE: 1, META: 1, LINK: 1, HEAD: 1,
    OPTION: 1, OPTGROUP: 1, DATALIST: 1, CANVAS: 1, VIDEO: 1, AUDIO: 1, IFRAME: 1, OBJECT: 1, EMBED: 1,
    BR: 1, WBR: 1, HR: 1, INPUT: 1, TEXTAREA: 1, SELECT: 1,
  };
  var allForA11y = document.querySelectorAll('*');
  var textElements = [];
  for (var ati = 0; ati < allForA11y.length; ati += 1) {
    var atel = allForA11y[ati];
    if (!atel || atel.namespaceURI !== htmlNamespace) continue;
    if (skipTextTags[atel.tagName]) continue;
    var atext = directTextOf(atel);
    if (!atext) continue;
    if (!isVisuallyRendered(atel)) continue;
    if (atel.closest('[aria-hidden="true"]')) continue;
    textElements.push({ element: atel, text: atext.slice(0, ${MAX_A11Y_TEXT}) });
  }
  var canvasPixel = scheme === 'dark' ? [18 / 255, 18 / 255, 18 / 255, 1] : [1, 1, 1, 1];
  var contrastFailures = [];
  var contrastCount = 0;
  for (var ci = 0; ci < textElements.length; ci += 1) {
    var centry = textElements[ci];
    var cel = centry.element;
    var cstyle = a11yStyle(cel);
    var fontSize = parseFloat(cstyle.fontSize);
    if (!fontSize || fontSize <= 0) continue;
    var weightRaw = parseInt(cstyle.fontWeight, 10);
    var fontWeight = !isNaN(weightRaw) ? weightRaw : (cstyle.fontWeight === 'bold' ? 700 : 400);
    var clipValue = String(cstyle.webkitBackgroundClip || '') + ' ' + String(cstyle.backgroundClip || '');
    if (clipValue.indexOf('text') !== -1) continue;
    var fillCss = cstyle.webkitTextFillColor || cstyle.color;
    var fgColor = parseColor(fillCss);
    if (fgColor[3] <= 0.001) continue;
    var cchain = chainOf(cel);
    var chainBackgrounds = [];
    var chainOpacities = [];
    var aboveAlpha = 0;
    var complexBackground = false;
    for (var cni = 0; cni < cchain.length; cni += 1) {
      var cnode = cchain[cni];
      var cns = a11yStyle(cnode);
      if (cns.mixBlendMode && cns.mixBlendMode !== 'normal') {
        complexBackground = true;
        break;
      }
      if (cns.backgroundImage && cns.backgroundImage !== 'none' && aboveAlpha < 0.999) {
        complexBackground = true;
        break;
      }
      var cbg = parseColor(cns.backgroundColor);
      var copacity = parseFloat(cns.opacity);
      if (isNaN(copacity)) copacity = 1;
      copacity = Math.max(0, Math.min(1, copacity));
      aboveAlpha = (aboveAlpha + cbg[3] * (1 - aboveAlpha)) * copacity;
      chainBackgrounds.push(cbg);
      chainOpacities.push(copacity);
    }
    if (complexBackground) continue;
    var compose = function (foreground) {
      var group = overColor(foreground || [0, 0, 0, 0], chainBackgrounds[0]);
      group = scaleAlpha(group, chainOpacities[0]);
      for (var ck = 1; ck < chainBackgrounds.length; ck += 1) {
        group = overColor(group, chainBackgrounds[ck]);
        group = scaleAlpha(group, chainOpacities[ck]);
      }
      return overColor(group, canvasPixel);
    };
    var fgBytes = toBytes(compose(fgColor));
    var bgBytes = toBytes(compose(null));
    var ratio = round2(contrastRatio(fgBytes, bgBytes));
    var isLarge = fontSize >= ${QA_LARGE_TEXT_PX} || (fontSize >= ${QA_LARGE_BOLD_PX} && fontWeight >= ${QA_LARGE_BOLD_WEIGHT});
    var required = isLarge ? ${QA_CONTRAST_AA_LARGE} : ${QA_CONTRAST_AA_NORMAL};
    if (ratio < required) {
      contrastCount += 1;
      if (contrastFailures.length < ${MAX_CONTRAST_FAILURES}) {
        contrastFailures.push({
          selector: selectorOf(cel),
          text: centry.text,
          fg: toHex(fgBytes),
          bg: toHex(bgBytes),
          ratio: ratio,
          size: round2(fontSize),
          required: required,
          large: isLarge,
          fontWeight: fontWeight,
        });
      }
    }
  }

  var targetCandidates = document.querySelectorAll('button, a[href], input, select, textarea, summary, [role="button"], [role="link"], [role="tab"], [role="checkbox"], [role="switch"], [tabindex]');
  var smallTargets = [];
  var smallTargetCount = 0;
  var touchUnder44 = 0;
  var seenTargets = new Set();
  var targetRectOf = function (element) {
    var rect = element.getBoundingClientRect();
    var box = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
    // An inline box wrapping replaced content (for example an icon-only link)
    // reports only its line box; include rendered descendants so the measured
    // target is the actual clickable region.
    if (a11yStyle(element).display === 'inline') {
      var descendants = element.querySelectorAll('*');
      for (var tdi = 0; tdi < descendants.length; tdi += 1) {
        var descendant = descendants[tdi];
        var dstyle = a11yStyle(descendant);
        if (dstyle.display === 'none' || dstyle.visibility !== 'visible') continue;
        var drect = descendant.getBoundingClientRect();
        if (drect.width <= 0 || drect.height <= 0) continue;
        box.left = Math.min(box.left, drect.left);
        box.top = Math.min(box.top, drect.top);
        box.right = Math.max(box.right, drect.right);
        box.bottom = Math.max(box.bottom, drect.bottom);
      }
    }
    return { x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top };
  };
  for (var tsi = 0; tsi < targetCandidates.length; tsi += 1) {
    var target = targetCandidates[tsi];
    if (!target || seenTargets.has(target)) continue;
    seenTargets.add(target);
    if (target.namespaceURI && target.namespaceURI !== htmlNamespace) continue;
    if (!isVisuallyRendered(target)) continue;
    var tstyle = a11yStyle(target);
    var ttext = collapse(target.textContent || '');
    if (tstyle.display === 'inline' && ttext.length > 0) continue;
    var trect = targetRectOf(target);
    var twidth = round2(trect.width);
    var theight = round2(trect.height);
    if (Math.min(twidth, theight) < ${QA_TARGET_SIZE_TOUCH}) touchUnder44 += 1;
    if (twidth < ${QA_TARGET_SIZE_MIN} || theight < ${QA_TARGET_SIZE_MIN}) {
      smallTargetCount += 1;
      if (smallTargets.length < ${MAX_SMALL_TARGETS}) {
        var tlabel = collapse(target.getAttribute('aria-label') || '');
        if (!tlabel) tlabel = collapse(target.getAttribute('title') || '');
        if (!tlabel && target.tagName === 'INPUT') {
          tlabel = collapse(target.getAttribute('placeholder') || '') || collapse(target.getAttribute('value') || '');
        }
        if (!tlabel) tlabel = ttext;
        if (!tlabel) {
          var timg = target.querySelector('img[alt]');
          if (timg) tlabel = collapse(timg.getAttribute('alt') || '');
        }
        var titem = {
          selector: selectorOf(target),
          rect: { x: round2(trect.x), y: round2(trect.y), width: twidth, height: theight },
          threshold: ${QA_TARGET_SIZE_MIN},
        };
        if (tlabel) titem.label = tlabel.slice(0, ${MAX_A11Y_TEXT});
        smallTargets.push(titem);
      }
    }
  }

  var hasOtherAccessibleName = function (root, targetImage) {
    try {
      if (collapse(root.getAttribute('aria-label') || '')) return true;
      var labelledby = collapse(root.getAttribute('aria-labelledby') || '');
      if (labelledby) {
        var ids = labelledby.split(' ');
        for (var li = 0; li < ids.length; li += 1) {
          var ref = document.getElementById(ids[li]);
          if (ref && collapse(ref.textContent || '')) return true;
        }
      }
      if (collapse(root.getAttribute('title') || '')) return true;
      var descendants = root.querySelectorAll('*');
      for (var di = 0; di < descendants.length; di += 1) {
        var desc = descendants[di];
        if (desc === targetImage) continue;
        if (desc.getAttribute && collapse(desc.getAttribute('aria-label') || '') && !desc.closest('[aria-hidden="true"]')) return true;
        if (desc.tagName === 'IMG') {
          if (collapse(desc.getAttribute('alt') || '')) return true;
          continue;
        }
        if (desc.tagName && desc.tagName.toLowerCase() === 'svg') {
          var svgTitle = desc.querySelector ? desc.querySelector('title') : null;
          if (svgTitle && collapse(svgTitle.textContent || '')) return true;
          continue;
        }
        if (desc.tagName === 'INPUT' && String(desc.getAttribute('type') || '').toLowerCase() === 'image') {
          if (collapse(desc.getAttribute('alt') || '')) return true;
        }
        var dtext = directTextOf(desc);
        if (dtext && !desc.closest('[aria-hidden="true"]')) return true;
      }
      for (var rn = root.firstChild; rn; rn = rn.nextSibling) {
        if (rn.nodeType === 3 && collapse(rn.nodeValue || '')) return true;
      }
    } catch (error) {}
    return false;
  };
  var imageAltIssues = [];
  var imageAltCount = 0;
  var altImages = document.querySelectorAll('img');
  for (var aii = 0; aii < altImages.length; aii += 1) {
    var altImg = altImages[aii];
    if (!isVisuallyRendered(altImg)) continue;
    var hasAlt = altImg.hasAttribute('alt');
    var rawAlt = hasAlt ? (altImg.getAttribute('alt') || '') : '';
    if (hasAlt && collapse(rawAlt)) continue;
    var hiddenFromAT = !!altImg.closest('[aria-hidden="true"]');
    var interactiveAncestor = altImg.closest('a[href], [role="link"], button, [role="button"]');
    var linkHiddenFromAT = interactiveAncestor ? !!interactiveAncestor.closest('[aria-hidden="true"]') : false;
    if (linkHiddenFromAT) continue;
    var explicitDecorative = altImg.getAttribute('role') === 'presentation' || altImg.getAttribute('role') === 'none' || hiddenFromAT;
    var linkedWithoutName = !!interactiveAncestor && !hasOtherAccessibleName(interactiveAncestor, altImg);
    var altKind = '';
    var altReason = '';
    if (linkedWithoutName) {
      altKind = 'linked-image';
      altReason = hasAlt
        ? 'linked image has empty alt text and its link/button has no other accessible name'
        : 'linked image is missing alt text and its link/button has no other accessible name';
    } else if (explicitDecorative) {
      altKind = '';
    } else if (!hasAlt) {
      altKind = 'missing-alt';
      altReason = 'image is missing the alt attribute';
    } else {
      var altRole = altImg.getAttribute('role') || '';
      var altHasAriaName = collapse(altImg.getAttribute('aria-label') || '') || collapse(altImg.getAttribute('aria-labelledby') || '') || collapse(altImg.getAttribute('title') || '');
      if (altRole === 'img' && !altHasAriaName) {
        altKind = 'empty-alt';
        altReason = 'meaningful image (role="img") has empty alt text';
      } else if (altImg.hasAttribute('usemap') && !altHasAriaName) {
        altKind = 'empty-alt';
        altReason = 'image map has empty alt text';
      }
    }
    if (altKind) {
      imageAltCount += 1;
      if (imageAltIssues.length < ${MAX_IMAGE_ALT_ISSUES}) {
        var altSrc = altImg.getAttribute('src') || altImg.currentSrc || altImg.getAttribute('srcset') || '';
        var altIssue = { kind: altKind, selector: selectorOf(altImg), src: altSrc, reason: altReason };
        if (hasAlt) altIssue.alt = rawAlt.slice(0, ${MAX_A11Y_TEXT});
        imageAltIssues.push(altIssue);
      }
    }
  }

  var fontIssues = [];
  var fontIssueCount = 0;
  var reportedLoadKeys = {};
  var reportedFallbackKeys = {};
  var fontsApi = document.fonts;
  var declaredByFamily = {};
  var addFontLoadIssue = function (family, weight, style, status) {
    var key = family.toLowerCase() + '|' + weight + '|' + style + '|' + status;
    if (reportedLoadKeys[key]) return;
    reportedLoadKeys[key] = true;
    fontIssueCount += 1;
    if (fontIssues.length < ${MAX_FONT_ISSUES}) {
      var issue = { kind: 'load-failure', family: family };
      if (weight) issue.weight = weight;
      if (style) issue.style = style;
      if (status) issue.status = status;
      fontIssues.push(issue);
    }
  };
  if (fontsApi && typeof fontsApi.forEach === 'function') {
    fontsApi.forEach(function (face) {
      var family = String(face.family || '').replace(/^["']+|["']+$/g, '').trim();
      if (!family) return;
      var weight = String(face.weight || 'normal');
      var style = String(face.style || 'normal');
      var status = String(face.status || 'unloaded');
      var entry = { family: family, key: family.toLowerCase(), weight: weight, style: style, status: status };
      var list = declaredByFamily[entry.key];
      if (!list) {
        list = [];
        declaredByFamily[entry.key] = list;
      }
      list.push(entry);
      if (status === 'error') addFontLoadIssue(family, weight, style, 'error');
    });
  }
  var parsePrimaryFamily = function (familyList) {
    var text = String(familyList || '');
    var out = '';
    var quote = '';
    for (var fi = 0; fi < text.length; fi += 1) {
      var ch = text.charAt(fi);
      if (quote) {
        if (ch === quote) quote = '';
        else out += ch;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        continue;
      }
      if (ch === ',') break;
      out += ch;
    }
    return out.trim();
  };
  if (fontsApi && typeof fontsApi.check === 'function') {
    for (var fti = 0; fti < textElements.length; fti += 1) {
      var fentry = textElements[fti];
      var fel = fentry.element;
      var fstyle = a11yStyle(fel);
      var computedFamily = String(fstyle.fontFamily || '');
      if (!computedFamily) continue;
      var primary = parsePrimaryFamily(computedFamily);
      if (!primary) continue;
      var fkey = primary.toLowerCase();
      var checkResult = true;
      try {
        var query = (fstyle.fontStyle || 'normal') + ' ' + (fstyle.fontWeight || '400') + ' 16px ' + JSON.stringify(primary);
        checkResult = fontsApi.check(query);
      } catch (error) {
        try {
          checkResult = fontsApi.check('16px ' + JSON.stringify(primary));
        } catch (error2) {
          checkResult = true;
        }
      }
      if (checkResult) continue;
      var matching = declaredByFamily[fkey] || [];
      var displayFamily = matching.length > 0 ? matching[0].family : primary;
      for (var mi = 0; mi < matching.length; mi += 1) {
        if (matching[mi].status !== 'loaded') {
          addFontLoadIssue(matching[mi].family, matching[mi].weight, matching[mi].style, matching[mi].status);
        }
      }
      var fallbackKey = selectorOf(fel) + '|' + fkey + '|' + fentry.text.slice(0, 40);
      if (reportedFallbackKeys[fallbackKey]) continue;
      reportedFallbackKeys[fallbackKey] = true;
      fontIssueCount += 1;
      if (fontIssues.length < ${MAX_FONT_ISSUES}) {
        fontIssues.push({
          kind: 'fallback',
          family: displayFamily,
          selector: selectorOf(fel),
          text: fentry.text,
          fontFamily: computedFamily.slice(0, 160),
        });
      }
    }
  }

  return {
    innerWidth: Math.round(viewportWidth),
    scrollWidth: Math.round(scrollWidth),
    scrollHeight: Math.round(scrollHeight),
    offenderCount: offenderCount,
    offenders: offenders,
    imageFailureCount: imageFailureCount,
    imageFailures: imageFailures,
    accessibility: {
      contrastFailures: contrastFailures,
      contrastCount: contrastCount,
      smallTargets: smallTargets,
      smallTargetCount: smallTargetCount,
      touchGuidance: {
        minimum: ${QA_TARGET_SIZE_MIN},
        recommended: ${QA_TARGET_SIZE_TOUCH},
        underRecommended: touchUnder44,
      },
      imageAltIssues: imageAltIssues,
      imageAltCount: imageAltCount,
      fontIssues: fontIssues,
      fontIssueCount: fontIssueCount,
    },
  };
})()`;
}
function normalizeInspection(raw, viewport, workspace) {
  const record = isRecord(raw) ? raw : {};
  const innerWidth = nonNegativeInteger(record.innerWidth) ?? viewport.width;
  const scrollWidth = Math.max(innerWidth, nonNegativeInteger(record.scrollWidth) ?? innerWidth);
  const scrollHeight = Math.max(viewport.height, nonNegativeInteger(record.scrollHeight) ?? viewport.height);
  const offenders = [];
  if (Array.isArray(record.offenders)) {
    for (const item of record.offenders) {
      if (!isRecord(item)) continue;
      const selector = typeof item.selector === "string" ? truncateText(item.selector, 100) : "";
      const right = nonNegativeInteger(item.right);
      const width = nonNegativeInteger(item.width);
      if (!selector || right === void 0 || width === void 0) continue;
      offenders.push({ selector, right, width });
      if (offenders.length >= MAX_OVERFLOW_OFFENDERS) break;
    }
  }
  const rawOffenderCount = nonNegativeInteger(record.offenderCount) ?? offenders.length;
  const imageFailures = [];
  const seen = /* @__PURE__ */ new Set();
  if (Array.isArray(record.imageFailures)) {
    for (const item of record.imageFailures) {
      if (!isRecord(item)) continue;
      let src = typeof item.src === "string" ? item.src.trim() : "";
      if (!src) continue;
      if (/^file:\/\//i.test(src)) src = displayResourceUrl(src, workspace);
      src = truncateText(src, MAX_URL_TEXT);
      const alt = typeof item.alt === "string" && item.alt.length > 0 ? truncateText(item.alt, 120) : void 0;
      const reason = item.reason === "pending" ? "pending" : "failed";
      const key = `${src}\0${alt ?? ""}\0${reason}`;
      if (seen.has(key)) continue;
      seen.add(key);
      imageFailures.push({ src, ...alt !== void 0 ? { alt } : {}, reason });
      if (imageFailures.length >= MAX_IMAGE_FAILURES) break;
    }
  }
  const rawImageFailureCount = nonNegativeInteger(record.imageFailureCount) ?? imageFailures.length;
  return {
    innerWidth,
    scrollWidth,
    scrollHeight,
    offenderCount: Math.max(offenders.length, rawOffenderCount),
    offenders,
    imageFailureCount: Math.max(imageFailures.length, rawImageFailureCount),
    imageFailures
  };
}
function emptyAccessibilityReport() {
  return {
    contrastFailures: [],
    smallTargets: [],
    imageAltIssues: [],
    fontIssues: [],
    touchGuidance: { minimum: QA_TARGET_SIZE_MIN, recommended: QA_TARGET_SIZE_TOUCH, underRecommended: 0 },
    counts: { contrastFailures: 0, smallTargets: 0, imageAltIssues: 0, fontIssues: 0 }
  };
}
function finiteNumber(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return void 0;
  return Math.round(value * 100) / 100;
}
function normalizeAccessibility(raw, workspace) {
  const record = isRecord(raw) ? raw : {};
  const contrastFailures = [];
  if (Array.isArray(record.contrastFailures)) {
    for (const item of record.contrastFailures) {
      if (!isRecord(item)) continue;
      const selector = typeof item.selector === "string" ? truncateText(item.selector, 100) : "";
      const text = typeof item.text === "string" ? truncateText(collapseWhitespace(item.text), MAX_A11Y_TEXT) : "";
      const fg = typeof item.fg === "string" ? item.fg : "";
      const bg = typeof item.bg === "string" ? item.bg : "";
      const ratio = finiteNumber(item.ratio);
      const size = finiteNumber(item.size);
      const required = finiteNumber(item.required);
      const fontWeight = finiteNumber(item.fontWeight);
      if (!selector || !text || !fg || !bg || ratio === void 0 || size === void 0 || required === void 0 || fontWeight === void 0) {
        continue;
      }
      const large = item.large === true || item.large !== false && required === QA_CONTRAST_AA_LARGE;
      contrastFailures.push({ selector, text, fg, bg, ratio, size, required, large, fontWeight });
      if (contrastFailures.length >= MAX_CONTRAST_FAILURES) break;
    }
  }
  const contrastCount = Math.max(contrastFailures.length, nonNegativeInteger(record.contrastCount) ?? contrastFailures.length);
  const smallTargets = [];
  if (Array.isArray(record.smallTargets)) {
    for (const item of record.smallTargets) {
      if (!isRecord(item)) continue;
      const selector = typeof item.selector === "string" ? truncateText(item.selector, 100) : "";
      const rectRaw = isRecord(item.rect) ? item.rect : void 0;
      const x = rectRaw ? finiteNumber(rectRaw.x) : void 0;
      const y = rectRaw ? finiteNumber(rectRaw.y) : void 0;
      const width = rectRaw ? finiteNumber(rectRaw.width) : void 0;
      const height = rectRaw ? finiteNumber(rectRaw.height) : void 0;
      const threshold = finiteNumber(item.threshold) ?? QA_TARGET_SIZE_MIN;
      if (!selector || x === void 0 || y === void 0 || width === void 0 || height === void 0) continue;
      const label = typeof item.label === "string" && item.label.trim().length > 0 ? truncateText(collapseWhitespace(item.label), MAX_A11Y_TEXT) : void 0;
      smallTargets.push({
        selector,
        ...label !== void 0 ? { label } : {},
        rect: { x, y, width, height },
        threshold
      });
      if (smallTargets.length >= MAX_SMALL_TARGETS) break;
    }
  }
  const smallTargetCount = Math.max(smallTargets.length, nonNegativeInteger(record.smallTargetCount) ?? smallTargets.length);
  const touchRaw = isRecord(record.touchGuidance) ? record.touchGuidance : {};
  const touchGuidance = {
    minimum: nonNegativeInteger(touchRaw.minimum) ?? QA_TARGET_SIZE_MIN,
    recommended: nonNegativeInteger(touchRaw.recommended) ?? QA_TARGET_SIZE_TOUCH,
    underRecommended: nonNegativeInteger(touchRaw.underRecommended) ?? 0
  };
  const imageAltIssues = [];
  if (Array.isArray(record.imageAltIssues)) {
    for (const item of record.imageAltIssues) {
      if (!isRecord(item)) continue;
      const kind = item.kind === "missing-alt" || item.kind === "empty-alt" || item.kind === "linked-image" ? item.kind : void 0;
      const selector = typeof item.selector === "string" ? truncateText(item.selector, 100) : "";
      let src = typeof item.src === "string" ? item.src.trim() : "";
      if (!kind || !selector || !src) continue;
      if (/^file:\/\//i.test(src)) src = displayResourceUrl(src, workspace);
      src = truncateText(src, 160);
      const alt = typeof item.alt === "string" ? truncateText(item.alt, 120) : void 0;
      const reason = typeof item.reason === "string" && item.reason.trim().length > 0 ? truncateText(collapseWhitespace(item.reason), 200) : kind;
      imageAltIssues.push({ kind, selector, src, ...alt !== void 0 ? { alt } : {}, reason });
      if (imageAltIssues.length >= MAX_IMAGE_ALT_ISSUES) break;
    }
  }
  const imageAltCount = Math.max(imageAltIssues.length, nonNegativeInteger(record.imageAltCount) ?? imageAltIssues.length);
  const fontIssues = [];
  const seenFontIssues = /* @__PURE__ */ new Set();
  if (Array.isArray(record.fontIssues)) {
    for (const item of record.fontIssues) {
      if (!isRecord(item)) continue;
      const kind = item.kind === "load-failure" || item.kind === "fallback" ? item.kind : void 0;
      const family = typeof item.family === "string" ? truncateText(collapseWhitespace(item.family), 120) : "";
      if (!kind || !family) continue;
      const selector = typeof item.selector === "string" && item.selector.length > 0 ? truncateText(item.selector, 100) : void 0;
      const text = typeof item.text === "string" && item.text.trim().length > 0 ? truncateText(collapseWhitespace(item.text), MAX_A11Y_TEXT) : void 0;
      const fontFamily = typeof item.fontFamily === "string" && item.fontFamily.length > 0 ? truncateText(collapseWhitespace(item.fontFamily), 160) : void 0;
      const status = item.status === "error" || item.status === "loading" || item.status === "unloaded" ? item.status : void 0;
      const weight = typeof item.weight === "string" && item.weight.length > 0 ? item.weight : void 0;
      const style = typeof item.style === "string" && item.style.length > 0 ? item.style : void 0;
      const key = `${kind}\0${family.toLowerCase()}\0${selector ?? ""}\0${text ?? ""}\0${status ?? ""}`;
      if (seenFontIssues.has(key)) continue;
      seenFontIssues.add(key);
      fontIssues.push({
        kind,
        family,
        ...selector !== void 0 ? { selector } : {},
        ...text !== void 0 ? { text } : {},
        ...fontFamily !== void 0 ? { fontFamily } : {},
        ...status !== void 0 ? { status } : {},
        ...weight !== void 0 ? { weight } : {},
        ...style !== void 0 ? { style } : {}
      });
      if (fontIssues.length >= MAX_FONT_ISSUES) break;
    }
  }
  const fontIssueCount = Math.max(fontIssues.length, nonNegativeInteger(record.fontIssueCount) ?? fontIssues.length);
  return {
    contrastFailures,
    smallTargets,
    imageAltIssues,
    fontIssues,
    touchGuidance,
    counts: {
      contrastFailures: contrastCount,
      smallTargets: smallTargetCount,
      imageAltIssues: imageAltCount,
      fontIssues: fontIssueCount
    }
  };
}
function checksPass(checks) {
  return checks.counts.consoleErrors === 0 && checks.counts.pageErrors === 0 && checks.counts.brokenResources === 0 && checks.counts.imageFailures === 0 && !checks.horizontalOverflow.overflow && !checks.loadTimedOut;
}
function accessibilityPass(report) {
  return report.counts.contrastFailures === 0 && report.counts.smallTargets === 0 && report.counts.imageAltIssues === 0 && report.counts.fontIssues === 0;
}
async function renderDesignQa(options) {
  const viewport = resolveQaViewport(options.viewport ?? "desktop");
  const theme = resolveQaScheme(options.theme ?? "light");
  const fullPage = options.fullPage === true;
  const timeoutMs = Math.max(1, Math.round(options.timeoutMs ?? QA_DEFAULT_TIMEOUT_MS));
  const settleMs = Math.max(0, Math.round(options.settleMs ?? QA_DEFAULT_SETTLE_MS));
  const signal = options.signal;
  const env = options.env ?? process.env;
  const workspace = options.workspace;
  const absolutePath = isAbsolute(options.path) ? options.path : resolve(workspace ?? process.cwd(), options.path);
  const displayPath = options.displayPath ?? (workspace ? relative(workspace, absolutePath).split(sep).join("/") : absolutePath);
  const fileUrl = pathToFileURL(absolutePath).href;
  const launcher = options.launcher ?? launchQaBrowser;
  throwIfAborted(signal);
  const consoleErrors = [];
  const consoleSeen = /* @__PURE__ */ new Set();
  let consoleErrorCount = 0;
  const addConsoleError = (message) => {
    let raw = "";
    try {
      raw = typeof message?.text === "function" ? String(message.text()) : "";
    } catch {
      raw = "";
    }
    const text = truncateText(collapseWhitespace(raw), MAX_ERROR_TEXT);
    if (!text) return;
    let location = "";
    try {
      const loc = typeof message?.location === "function" ? message.location() : void 0;
      const url = typeof loc?.url === "string" && loc.url.length > 0 ? displayResourceUrl(loc.url, workspace) : "";
      if (url.length > 0) {
        const line = typeof loc?.lineNumber === "number" && loc.lineNumber > 0 ? `:${Math.round(loc.lineNumber)}` : "";
        location = ` (${url}${line})`;
      }
    } catch {
      location = "";
    }
    const full = `${text}${location}`;
    if (consoleSeen.has(full)) return;
    consoleSeen.add(full);
    consoleErrorCount += 1;
    if (consoleErrors.length < MAX_CONSOLE_ERRORS) consoleErrors.push(full);
  };
  const pageErrors = [];
  const pageErrorSeen = /* @__PURE__ */ new Set();
  let pageErrorCount = 0;
  const addPageError = (error) => {
    const text = truncateText(collapseWhitespace(errorMessage(error)), MAX_ERROR_TEXT) || "Unknown page error";
    if (pageErrorSeen.has(text)) return;
    pageErrorSeen.add(text);
    pageErrorCount += 1;
    if (pageErrors.length < MAX_PAGE_ERRORS) pageErrors.push(text);
  };
  const brokenResources = [];
  const brokenSeen = /* @__PURE__ */ new Set();
  let brokenCount = 0;
  const addBrokenResource = (resource) => {
    const key = `${resource.url}\0${resource.reason}\0${resource.status ?? ""}`;
    if (brokenSeen.has(key)) return;
    brokenSeen.add(key);
    brokenCount += 1;
    if (brokenResources.length < MAX_BROKEN_RESOURCES) brokenResources.push(resource);
  };
  let loadTimedOut = false;
  let browser;
  let context;
  const closingTasks = [];
  const enqueueClose = (close) => {
    closingTasks.push(
      (async () => {
        try {
          await close();
        } catch {
        }
      })()
    );
  };
  const closeAll = async () => {
    if (context) {
      const current = context;
      context = void 0;
      enqueueClose(() => current.close());
    }
    if (browser) {
      const current = browser;
      browser = void 0;
      enqueueClose(() => current.close());
    }
    await Promise.all(closingTasks);
  };
  const onAbort = () => {
    void closeAll();
  };
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    browser = await launcher({ timeoutMs, env, executablePath: options.executablePath, homedir: options.homedir });
    throwIfAborted(signal);
    context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      colorScheme: theme,
      deviceScaleFactor: 1
    });
    throwIfAborted(signal);
    await context.addInitScript(qaSchemeInitScript(theme));
    throwIfAborted(signal);
    const page = await context.newPage();
    throwIfAborted(signal);
    page.on("console", (message) => {
      try {
        if (message.type() === "error") addConsoleError(message);
      } catch {
      }
    });
    page.on("pageerror", (error) => {
      try {
        addPageError(error);
      } catch {
      }
    });
    page.on("requestfailed", (request) => {
      try {
        const url = displayResourceUrl(request.url(), workspace);
        if (!url) return;
        const failure = typeof request.failure === "function" ? request.failure() : null;
        const reason = truncateText(collapseWhitespace(failure?.errorText ?? "request failed"), MAX_ERROR_TEXT);
        const resourceType = typeof request.resourceType === "function" ? request.resourceType() : void 0;
        addBrokenResource({
          url,
          reason: reason || "request failed",
          ...resourceType ? { resourceType } : {}
        });
      } catch {
      }
    });
    page.on("response", (response) => {
      try {
        const status = response.status();
        if (typeof status !== "number" || status < 400) return;
        const url = displayResourceUrl(response.url(), workspace);
        if (!url) return;
        let resourceType;
        try {
          resourceType = typeof response.request === "function" ? response.request()?.resourceType?.() : void 0;
        } catch {
          resourceType = void 0;
        }
        addBrokenResource({
          url,
          reason: `HTTP ${status}`,
          status,
          ...resourceType ? { resourceType } : {}
        });
      } catch {
      }
    });
    try {
      await page.goto(fileUrl, { waitUntil: "load", timeout: timeoutMs });
    } catch (error) {
      if (signal?.aborted) throw abortError(signal);
      if (isTimeoutError(error)) {
        loadTimedOut = true;
      } else {
        throw new Error(`design_preview_qa could not load ${displayPath}: ${compactError(error, 400)}`);
      }
    }
    throwIfAborted(signal);
    await page.emulateMedia({ colorScheme: theme });
    throwIfAborted(signal);
    let inspectionRaw;
    try {
      inspectionRaw = await page.evaluate(qaInspectScript(theme, settleMs));
    } catch (error) {
      if (signal?.aborted) throw abortError(signal);
      throw new Error(`design_preview_qa could not inspect ${displayPath}: ${compactError(error, 400)}`);
    }
    throwIfAborted(signal);
    const inspection = normalizeInspection(inspectionRaw, viewport, workspace);
    const accessibility = normalizeAccessibility(
      isRecord(inspectionRaw) ? inspectionRaw.accessibility : void 0,
      workspace
    );
    const overflowPx = Math.max(0, inspection.scrollWidth - inspection.innerWidth);
    const overflow = overflowPx > 1;
    const horizontalOverflow = {
      overflow,
      scrollWidth: inspection.scrollWidth,
      viewportWidth: inspection.innerWidth,
      overflowPx,
      offenders: overflow ? inspection.offenders.slice(0, MAX_OVERFLOW_OFFENDERS) : []
    };
    const counts = {
      consoleErrors: consoleErrorCount,
      pageErrors: pageErrorCount,
      brokenResources: brokenCount,
      imageFailures: inspection.imageFailureCount,
      overflowOffenders: overflow ? inspection.offenderCount : 0
    };
    const checks = {
      consoleErrors,
      pageErrors,
      brokenResources,
      imageFailures: inspection.imageFailures,
      horizontalOverflow,
      loadTimedOut,
      counts
    };
    let png;
    try {
      const captured = await page.screenshot({
        type: "png",
        fullPage,
        animations: "disabled",
        caret: "hide",
        timeout: timeoutMs
      });
      png = new Uint8Array(captured);
    } catch (error) {
      if (signal?.aborted) throw abortError(signal);
      throw new Error(`design_preview_qa could not capture ${displayPath}: ${compactError(error, 400)}`);
    }
    throwIfAborted(signal);
    const dimensions = pngDimensions(png) ?? {
      width: viewport.width,
      height: fullPage ? Math.max(viewport.height, inspection.scrollHeight) : viewport.height
    };
    return {
      png,
      pngWidth: dimensions.width,
      pngHeight: dimensions.height,
      viewport,
      theme,
      fullPage,
      pageHeight: inspection.scrollHeight,
      ok: checksPass(checks) && accessibilityPass(accessibility),
      checks,
      accessibility
    };
  } catch (error) {
    if (signal?.aborted && !isAbortError(error)) throw abortError(signal);
    throw error;
  } finally {
    signal?.removeEventListener("abort", onAbort);
    await closeAll();
  }
}
function resolveQaCacheDir(env = process.env, homedir2 = osHomedir()) {
  const configured = env.DSH_HOME?.trim();
  const home = configured && configured.length > 0 ? resolve(configured) : join(homedir2, ".dsh");
  return join(home, "cache", "design-preview", "qa");
}
function safeFileStem(displayPath) {
  const base = basename(displayPath).replace(/\.html?$/i, "").replace(/\.design$/i, "");
  const cleaned = base.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return cleaned.length > 0 ? cleaned : "design";
}
function screenshotName(displayPath, viewport, theme) {
  return `${safeFileStem(displayPath)}-${viewport}-${theme}.png`;
}
async function writeQaFallbackPng(input) {
  throwIfAborted(input.signal);
  const preferred = input.cacheDir ?? resolveQaCacheDir(input.env ?? process.env, input.homedir ?? osHomedir());
  const hash = createHash("sha1").update(input.file).digest("hex").slice(0, 8);
  const filename = `qa-${safeFileStem(input.displayPath)}-${input.viewport}-${input.theme}-${hash}.png`;
  const directories = [preferred];
  const tempDirectory = join(osTmpdir(), "dsh-design-preview-qa");
  if (tempDirectory !== preferred) directories.push(tempDirectory);
  let lastError;
  for (const directory of directories) {
    const target = join(directory, filename);
    try {
      await mkdir(directory, { recursive: true });
      await writeFile(target, input.png);
      return target;
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`could not save QA screenshot: ${compactError(lastError, 240)}`);
}
function imageValueFromRef(ref) {
  if (!ref || typeof ref !== "object") return void 0;
  if (typeof ref.attachmentId !== "string" || ref.attachmentId.length === 0) return void 0;
  if (!isQaImageMediaType(ref.mediaType)) return void 0;
  const width = nonNegativeInteger(ref.width);
  const height = nonNegativeInteger(ref.height);
  const bytes = nonNegativeInteger(ref.bytes);
  if (width === void 0 || height === void 0 || bytes === void 0 || width === 0 || height === 0) return void 0;
  const name = typeof ref.name === "string" && ref.name.length > 0 ? ref.name : void 0;
  const original = ref.originalDimensions;
  const originalWidth = original ? nonNegativeInteger(original.width) : void 0;
  const originalHeight = original ? nonNegativeInteger(original.height) : void 0;
  const originalDimensions = originalWidth !== void 0 && originalHeight !== void 0 && originalWidth > 0 && originalHeight > 0 ? { width: originalWidth, height: originalHeight } : void 0;
  return {
    attachmentId: ref.attachmentId,
    mediaType: ref.mediaType,
    bytes,
    width,
    height,
    ...name !== void 0 ? { name } : {},
    ...originalDimensions !== void 0 ? { originalDimensions } : {}
  };
}
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}
function plural(count, singular, pluralWord = `${singular}s`) {
  return count === 1 ? singular : pluralWord;
}
function summarizeQa(value) {
  const checks = value.checks;
  const counts = checks.counts;
  const a11y = value.accessibility ?? emptyAccessibilityReport();
  const a11yCounts = a11y.counts;
  const failures = [];
  if (counts.consoleErrors > 0) failures.push(`${counts.consoleErrors} console ${plural(counts.consoleErrors, "error")}`);
  if (counts.pageErrors > 0) failures.push(`${counts.pageErrors} uncaught ${plural(counts.pageErrors, "error")}`);
  if (counts.brokenResources > 0) failures.push(`${counts.brokenResources} broken ${plural(counts.brokenResources, "resource")}`);
  if (counts.imageFailures > 0) failures.push(`${counts.imageFailures} image load ${plural(counts.imageFailures, "failure")}`);
  if (checks.horizontalOverflow.overflow) failures.push(`horizontal overflow ${checks.horizontalOverflow.overflowPx}px`);
  if (checks.loadTimedOut) failures.push("page load timed out");
  if (a11yCounts.contrastFailures > 0) failures.push(`${a11yCounts.contrastFailures} contrast ${plural(a11yCounts.contrastFailures, "failure")}`);
  if (a11yCounts.smallTargets > 0) failures.push(`${a11yCounts.smallTargets} small ${plural(a11yCounts.smallTargets, "target")}`);
  if (a11yCounts.imageAltIssues > 0) failures.push(`${a11yCounts.imageAltIssues} image alt ${plural(a11yCounts.imageAltIssues, "issue")}`);
  if (a11yCounts.fontIssues > 0) failures.push(`${a11yCounts.fontIssues} font ${plural(a11yCounts.fontIssues, "issue")}`);
  const mode = value.fullPage ? "full page" : "viewport";
  const lines = [
    `QA ${value.viewport} ${value.theme} ${value.width}x${value.height} (${mode}) of ${value.file}: ${value.ok ? "all checks passed." : `FAILED \u2014 ${failures.join("; ")}.`}`
  ];
  const showList = (heading, total, items) => {
    if (total === 0) return;
    const shown = items.length < total ? `showing ${items.length} of ${total}` : `${total}`;
    lines.push(`${heading} (${shown}):`);
    for (const item of items) lines.push(`- ${item}`);
    if (total > items.length) lines.push(`- \u2026 and ${total - items.length} more`);
  };
  showList("Console errors", counts.consoleErrors, checks.consoleErrors);
  showList("Uncaught page errors", counts.pageErrors, checks.pageErrors);
  showList(
    "Broken resources",
    counts.brokenResources,
    checks.brokenResources.map((resource) => {
      const type = resource.resourceType ? ` [${resource.resourceType}]` : "";
      return `${resource.url}${type}: ${resource.reason}`;
    })
  );
  showList(
    "Image load failures",
    counts.imageFailures,
    checks.imageFailures.map((failure) => {
      const alt = failure.alt ? ` (alt: ${JSON.stringify(failure.alt)})` : "";
      return `${failure.src}${alt}: ${failure.reason === "failed" ? "failed to load" : "still loading"}`;
    })
  );
  if (checks.horizontalOverflow.overflow) {
    const overflow = checks.horizontalOverflow;
    lines.push(
      `Horizontal overflow: ${overflow.overflowPx}px (scrollWidth ${overflow.scrollWidth} > viewport ${overflow.viewportWidth}).`
    );
    if (overflow.offenders.length > 0) {
      const shown = counts.overflowOffenders > overflow.offenders.length ? `showing ${overflow.offenders.length} of ${counts.overflowOffenders}` : `${counts.overflowOffenders}`;
      lines.push(`Offending elements (${shown}):`);
      for (const offender of overflow.offenders) {
        lines.push(`- ${offender.selector}: right ${offender.right}px, width ${offender.width}px`);
      }
      if (counts.overflowOffenders > overflow.offenders.length) {
        lines.push(`- \u2026 and ${counts.overflowOffenders - overflow.offenders.length} more`);
      }
    }
  }
  if (checks.loadTimedOut) {
    lines.push("Page load did not finish before the timeout; checks may be incomplete.");
  }
  showList(
    "Contrast failures",
    a11yCounts.contrastFailures,
    a11y.contrastFailures.map((failure) => {
      const large = failure.large ? " (large text)" : "";
      return `${failure.selector} ${JSON.stringify(failure.text)}: fg ${failure.fg} on bg ${failure.bg}, ratio ${failure.ratio}:1, size ${failure.size}px, required ${failure.required}:1${large}`;
    })
  );
  showList(
    "Small targets",
    a11yCounts.smallTargets,
    a11y.smallTargets.map((target) => {
      const label = target.label ? ` ${JSON.stringify(target.label)}` : "";
      return `${target.selector}${label}: ${target.rect.width}x${target.rect.height}px at (${target.rect.x}, ${target.rect.y}), minimum ${target.threshold}x${target.threshold}`;
    })
  );
  if (a11y.touchGuidance.underRecommended > 0) {
    const under = a11y.touchGuidance.underRecommended;
    lines.push(
      `Touch guidance: ${a11y.touchGuidance.recommended}x${a11y.touchGuidance.recommended} CSS px is recommended for touch targets (WCAG 2.5.8 minimum is ${a11y.touchGuidance.minimum}x${a11y.touchGuidance.minimum}); ${under} interactive ${plural(under, "target")} ${under === 1 ? "is" : "are"} below ${a11y.touchGuidance.recommended}px.`
    );
  }
  showList(
    "Image alt issues",
    a11yCounts.imageAltIssues,
    a11y.imageAltIssues.map((issue) => `${issue.selector} (${issue.src || "no src"}): ${issue.reason}`)
  );
  showList(
    "Font issues",
    a11yCounts.fontIssues,
    a11y.fontIssues.map((issue) => {
      if (issue.kind === "load-failure") {
        const details = [issue.weight, issue.style].filter((part) => part !== void 0 && part.length > 0).join(" ");
        return `font load failure ${JSON.stringify(issue.family)}${details ? ` (${details})` : ""}: ${issue.status ?? "error"}`;
      }
      const element = issue.selector ?? "(unknown element)";
      return `font fallback ${element} ${JSON.stringify(issue.text ?? "")}: ${JSON.stringify(issue.family)} is not loaded; computed font-family: ${issue.fontFamily ?? issue.family}`;
    })
  );
  if (a11yCounts.contrastFailures === 0 && a11yCounts.smallTargets === 0 && a11yCounts.imageAltIssues === 0 && a11yCounts.fontIssues === 0) {
    lines.push("Accessibility: contrast, target sizes, image alt, and fonts passed.");
  }
  const shot = `Screenshot: ${value.screenshot.width}x${value.screenshot.height} PNG, ${formatBytes(value.screenshot.bytes)}; page height ${value.pageHeight}px.`;
  if (value.image) {
    lines.push(shot);
  } else if (value.imagePath) {
    const reason = value.note ? ` (${value.note})` : "";
    lines.push(`${shot} Not attached${reason}; PNG saved to ${value.imagePath}.`);
  } else {
    lines.push(`${shot} Not attached${value.note ? ` (${value.note})` : ""}.`);
  }
  return lines.join("\n");
}
function renderQaContent(value) {
  const blocks = [{ type: "text", text: summarizeQa(value) }];
  const image = value.image;
  if (image) {
    blocks.push({
      type: "image",
      attachment: {
        attachmentId: image.attachmentId,
        mediaType: image.mediaType,
        bytes: image.bytes,
        width: image.width,
        height: image.height,
        ...image.name !== void 0 ? { name: image.name } : {},
        ...image.originalDimensions !== void 0 ? { originalDimensions: { width: image.originalDimensions.width, height: image.originalDimensions.height } } : {}
      }
    });
  }
  return blocks;
}
function asToolRegistry(value) {
  if (!isRecord(value) || typeof value.register !== "function") return void 0;
  return value;
}
function asAttachmentsService(value) {
  if (!isRecord(value) || typeof value.saveImages !== "function") return void 0;
  return value;
}
function asWorkingDirectoryService(value) {
  if (!isRecord(value) || typeof value.ensure !== "function") return void 0;
  return value;
}
function resolveRegistration(target) {
  if (!target || typeof target !== "object") {
    throw new Error("design_preview_qa: registerQaTool needs a tools scope or tools registry");
  }
  const scope = target;
  const lookup = (name) => {
    if (typeof scope.get !== "function") return void 0;
    return scope.get(name);
  };
  let nested;
  try {
    nested = scope.tools;
  } catch {
    nested = void 0;
  }
  const fromProperty = asToolRegistry(nested);
  if (fromProperty) return { registry: fromProperty, lookup };
  if (typeof scope.get === "function") {
    let viaGet;
    try {
      viaGet = lookup("tools");
    } catch {
      viaGet = void 0;
    }
    const fromGet = asToolRegistry(viaGet);
    if (fromGet) return { registry: fromGet, lookup };
  }
  const direct = asToolRegistry(target);
  if (direct) return { registry: direct, lookup };
  throw new Error(
    "design_preview_qa: no tools registry is available; call registerQaTool from a scope that injects the `tools` service"
  );
}
function sessionCwd(agent) {
  if (!agent) return void 0;
  try {
    const session = agent.session;
    const header = typeof session?.requestHeader === "function" ? session.requestHeader() : void 0;
    const cwd = typeof header?.cwd === "string" ? header.cwd : void 0;
    return cwd && cwd.trim().length > 0 ? cwd : void 0;
  } catch {
    return void 0;
  }
}
async function resolveWorkspaceRoot(deps, exec, lookup) {
  if (typeof deps.workspace === "string" && deps.workspace.trim().length > 0) {
    return resolve(deps.workspace);
  }
  if (typeof deps.workspace === "function") {
    const provided = await deps.workspace(exec);
    if (typeof provided === "string" && provided.trim().length > 0) return resolve(provided);
  }
  const agent = exec.agent;
  const workingDirectory = asWorkingDirectoryService(lookup("workingDirectory"));
  if (workingDirectory && agent) {
    try {
      const cwd = await workingDirectory.ensure(agent, exec.signal);
      if (typeof cwd === "string" && cwd.trim().length > 0) return resolve(cwd);
    } catch (error) {
      if (exec.signal?.aborted) throw error;
      const header2 = sessionCwd(agent);
      if (header2) return resolve(header2);
      throw error;
    }
  }
  const header = sessionCwd(agent);
  if (header) return resolve(header);
  return process.cwd();
}
function createQaTool(deps = {}) {
  const lookup = deps.getService ?? (() => void 0);
  return {
    name: QA_TOOL_NAME,
    description: QA_TOOL_DESCRIPTION,
    parameters: QA_TOOL_PARAMETERS,
    output: {
      schema: QA_OUTPUT_SCHEMA,
      render: (_args, value) => renderQaContent(value)
    },
    presentCall: (rawArgs) => {
      try {
        const args = validateQaArgs(rawArgs);
        return {
          card: "generic",
          title: `QA screenshot ${args.path} (${args.viewport}, ${args.theme})`,
          kind: "read",
          locations: [{ path: args.path }]
        };
      } catch {
        return void 0;
      }
    },
    async execute(rawArgs, exec) {
      const args = validateQaArgs(rawArgs);
      const signal = exec.signal;
      throwIfAborted(signal);
      const env = deps.env ?? process.env;
      const workspace = await resolveWorkspaceRoot(deps, exec, lookup);
      throwIfAborted(signal);
      const file = await resolveDesignFile(args.path, workspace);
      const result = await renderDesignQa({
        path: file.path,
        displayPath: file.displayPath,
        workspace: file.workspace,
        viewport: args.viewport,
        theme: args.theme,
        fullPage: args.fullPage,
        timeoutMs: deps.timeoutMs,
        settleMs: deps.settleMs,
        signal,
        launcher: deps.launch,
        executablePath: deps.executablePath,
        env,
        homedir: deps.homedir
      });
      throwIfAborted(signal);
      const screenshot = {
        width: result.pngWidth,
        height: result.pngHeight,
        bytes: result.png.byteLength
      };
      const name = screenshotName(file.displayPath, args.viewport, args.theme);
      let image;
      let imagePath;
      let note;
      const attachments = asAttachmentsService(lookup("attachments"));
      if (attachments) {
        try {
          const refs = await attachments.saveImages([{ data: result.png, mediaType: "image/png", name }]);
          image = imageValueFromRef(refs[0]);
          if (!image) note = "attachment service returned no usable image reference";
        } catch (error) {
          if (signal?.aborted) throw abortError(signal);
          note = `image attachment failed: ${compactError(error, 200)}`;
        }
      } else {
        note = "attachment service unavailable";
      }
      if (!image) {
        imagePath = await writeQaFallbackPng({
          png: result.png,
          file: file.path,
          displayPath: file.displayPath,
          viewport: args.viewport,
          theme: args.theme,
          cacheDir: deps.cacheDir,
          env,
          homedir: deps.homedir,
          signal
        });
      }
      const value = {
        file: file.displayPath,
        viewport: args.viewport,
        width: result.viewport.width,
        height: result.viewport.height,
        theme: args.theme,
        fullPage: args.fullPage,
        pageHeight: result.pageHeight,
        screenshot,
        ok: result.ok,
        checks: result.checks,
        accessibility: result.accessibility,
        ...image !== void 0 ? { image } : {},
        ...imagePath !== void 0 ? { imagePath } : {},
        ...note !== void 0 ? { note } : {}
      };
      return value;
    }
  };
}
function registerQaTool(target, deps = {}) {
  const { registry, lookup } = resolveRegistration(target);
  const effective = { ...deps, getService: deps.getService ?? lookup };
  return registry.register(createQaTool(effective));
}

// src/host/review.ts
import { existsSync as existsSync2, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename as basename2, dirname, join as join2 } from "node:path";

// src/shared/constants.ts
var MAX_COMMENTS = 200;
var HELLO_RETRY_MS = 250;
var HELLO_MAX_ATTEMPTS = 40;
var BRIDGE_TIMEOUT_MS = HELLO_RETRY_MS * HELLO_MAX_ATTEMPTS;
var MAX_WIDGET_STATE_LENGTH = 16 * 1024;

// src/shared/review.ts
var MAX_REVIEW_COMMENTS = MAX_COMMENTS;
var MAX_REVIEW_THREAD = 40;
function sanitizeReviewComment(value) {
  const shapes = Array.isArray(value.shapes) ? value.shapes.slice(0, 40).filter(isReviewShape) : void 0;
  const thread = Array.isArray(value.thread) ? value.thread.slice(-MAX_REVIEW_THREAD) : void 0;
  return {
    ...value,
    ...shapes === void 0 || shapes.length === 0 ? {} : { shapes },
    ...thread === void 0 || thread.length === 0 ? {} : { thread }
  };
}
function isReviewShape(value) {
  if (typeof value !== "object" || value === null) return false;
  const record = value;
  if (record["kind"] === "box") {
    const rect = record["rect"];
    return typeof rect === "object" && rect !== null && typeof rect.x === "number" && typeof rect.y === "number" && typeof rect.w === "number" && typeof rect.h === "number";
  }
  if (record["kind"] === "arrow") {
    return isPoint(record["from"]) && isPoint(record["to"]);
  }
  if (record["kind"] === "freehand") {
    const points = record["points"];
    return Array.isArray(points) && points.length <= 500 && points.every(isPoint);
  }
  return false;
}
function isPoint(value) {
  if (typeof value !== "object" || value === null) return false;
  const record = value;
  return typeof record["x"] === "number" && typeof record["y"] === "number";
}

// src/host/review.ts
var MAX_VERSION_HISTORY = 40;
function dshHome() {
  return process.env.DSH_HOME ?? join2(homedir(), ".dsh");
}
function storePath() {
  return join2(dshHome(), "cache", "design-preview", "reviews.json");
}
function reviewMirrorPath(designPath) {
  const normalized = normalizePath(designPath);
  return join2(dirname(normalized), ".design-preview", `${basename2(normalized)}.review.json`);
}
function normalizePath(path) {
  return path.replace(/^file:\/\//, "").replace(/\\/g, "/");
}
function emptyState(designPath, revision, version) {
  return {
    designPath,
    revision,
    version,
    comments: [],
    agentNotes: [],
    versions: [],
    updatedAt: Date.now()
  };
}
function jsonSafe(value) {
  return JSON.parse(JSON.stringify(value));
}
function signatureOf(state) {
  return [
    state.comments.length,
    state.comments.filter((comment) => comment.resolved === true).length,
    state.comments.reduce((count, comment) => count + (comment.thread?.length ?? 0), 0),
    state.agentNotes.length
  ].join("|");
}
function versionOf(state) {
  return {
    revision: state.revision,
    version: state.version,
    designPath: state.designPath,
    createdAt: state.updatedAt,
    commentCount: state.comments.length,
    resolvedCount: state.comments.filter((comment) => comment.resolved === true).length
  };
}
function nextVersionNumber(versions) {
  return versions.reduce((highest, entry) => Math.max(highest, entry.version), 0) + 1;
}
var ReviewStore = class {
  file;
  saved = { v: 1, designs: {} };
  loaded = false;
  waiters = /* @__PURE__ */ new Map();
  constructor(file = storePath()) {
    this.file = file;
  }
  /** Read (and cache) the persisted store. */
  load() {
    if (this.loaded) return this.saved;
    this.loaded = true;
    try {
      if (existsSync2(this.file)) {
        const parsed = JSON.parse(readFileSync(this.file, "utf8"));
        if (parsed && parsed.v === 1 && parsed.designs && typeof parsed.designs === "object") {
          this.saved = { v: 1, designs: parsed.designs };
        }
      }
    } catch {
      this.saved = { v: 1, designs: {} };
    }
    return this.saved;
  }
  persist() {
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      const temporary = `${this.file}.${process.pid}.tmp`;
      writeFileSync(temporary, `${JSON.stringify(this.saved)}
`, "utf8");
      renameSync(temporary, this.file);
    } catch {
    }
  }
  /**
   * Best-effort workspace mirror next to the design. The browser reads this
   * file over workspaceFiles instead of polling the `design-preview` command,
   * so agent notes/resolutions arrive without chat command rows. The canonical
   * store remains the DSH-home JSON; a failed mirror never fails an operation.
   */
  mirror(designKey) {
    if (process.env.DSH_DESIGN_PREVIEW_MIRROR === "0") return;
    if (!designKey.startsWith("/")) return;
    const entry = this.load().designs[designKey];
    if (!entry) return;
    try {
      const target = reviewMirrorPath(designKey);
      mkdirSync(dirname(target), { recursive: true });
      const temporary = `${target}.${process.pid}.tmp`;
      const payload = { v: 1, designPath: designKey, versions: entry.versions, states: entry.states };
      writeFileSync(temporary, `${JSON.stringify(payload)}
`, "utf8");
      renameSync(temporary, target);
    } catch {
    }
  }
  design(designPath) {
    const file = this.load();
    const key = this.resolveDesignKey(designPath);
    let entry = file.designs[key];
    if (!entry) {
      entry = { states: {}, versions: [] };
      file.designs[key] = entry;
    }
    return entry;
  }
  /**
   * Resolve a workspace-relative or absolute design path to the key the
   * browser synced under. The browser sends `document.absolutePath`, while the
   * agent is told to pass the workspace path; both must reach the same state.
   */
  resolveDesignKey(designPath) {
    const normalized = normalizePath(designPath);
    const designs = this.load().designs;
    if (designs[normalized]) return normalized;
    const relative2 = normalized.replace(/^\.\//, "");
    if (!normalized.startsWith("/")) {
      const suffix = `/${relative2}`;
      const matches = Object.keys(designs).filter((key) => key.endsWith(suffix));
      if (matches.length === 1) return matches[0];
      if (matches.length > 1) {
        const newest = matches.map((key) => ({ key, version: designs[key]?.versions.at(-1)?.version ?? 0 })).sort((a, b) => b.version - a.version)[0];
        return newest?.key ?? normalized;
      }
    }
    const base = relative2.split("/").at(-1);
    if (base) {
      const matches = Object.keys(designs).filter((key) => key.endsWith(`/${base}`));
      if (matches.length === 1) return matches[0];
    }
    return normalized;
  }
  /** The newest real revision of a design; never the legacy `current` placeholder. */
  latestRevision(design) {
    const latest = [...design.versions].sort((a, b) => b.version - a.version)[0];
    if (latest && design.states[latest.revision]) return latest.revision;
    return Object.keys(design.states).filter((key) => key !== "current").at(-1);
  }
  state(rawDesignPath, revision) {
    const designPath = this.resolveDesignKey(rawDesignPath);
    const design = this.design(designPath);
    const key = revision && revision !== "current" ? revision : this.latestRevision(design) ?? "current";
    let state = design.states[key];
    if (!state) {
      state = emptyState(designPath, key, nextVersionNumber(design.versions));
      design.states[key] = state;
    }
    if (design.versions.length === 0 || !design.versions.some((entry) => entry.revision === state.revision)) {
      design.versions.push(versionOf(state));
      design.versions = design.versions.slice(-MAX_VERSION_HISTORY);
      this.persist();
      this.mirror(designPath);
    }
    return { ...state, versions: design.versions };
  }
  update(state, patch) {
    const design = this.design(state.designPath);
    const next = { ...state, ...patch, updatedAt: Date.now(), versions: design.versions };
    design.states[state.revision] = next;
    const index = design.versions.findIndex((entry) => entry.revision === next.revision);
    const version = versionOf(next);
    if (index >= 0) design.versions[index] = version;
    else design.versions.push(version);
    design.versions = design.versions.slice(-MAX_VERSION_HISTORY);
    this.persist();
    this.mirror(state.designPath);
    return { ...next, versions: design.versions };
  }
  /** All known revisions for a design, newest first. */
  versions(designPath) {
    return [...this.design(designPath).versions].sort((a, b) => b.version - a.version);
  }
  /** Read the latest (or a specific) revision state. */
  read(designPath, revision) {
    return this.state(designPath, revision);
  }
  /** Replace the browser's comment list for one revision. */
  sync(designPath, revision, comments) {
    const current = this.state(designPath, revision);
    const nextComments = comments.slice(-MAX_REVIEW_COMMENTS).map((comment) => sanitizeReviewComment({
      ...comment,
      revision,
      createdBy: comment.createdBy ?? "user"
    }));
    const next = this.update(current, { comments: nextComments });
    this.notify(designPath);
    return next;
  }
  /** Append a user/agent reply to an existing comment thread. */
  reply(designPath, revision, commentId, text, author = "user") {
    const current = this.state(designPath, revision);
    const body = text.trim().slice(0, 8e3);
    if (!body) return current;
    const reply = { id: `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, author, text: body, createdAt: Date.now() };
    const next = this.update(current, {
      comments: current.comments.map(
        (comment) => comment.id === commentId ? { ...comment, thread: [...comment.thread ?? [], reply] } : comment
      )
    });
    this.notify(designPath);
    return next;
  }
  /** Resolve (or reopen) comments, recording who did it and an optional note. */
  resolve(designPath, revision, commentIds, note, reopen = false, by = "user") {
    const current = this.state(designPath, revision);
    const ids = new Set(commentIds);
    const at = Date.now();
    const next = this.update(current, {
      comments: current.comments.map((comment) => {
        if (!ids.has(comment.id)) return comment;
        if (reopen) {
          const { resolvedAt, resolvedBy, resolvedNote, ...rest } = comment;
          void resolvedAt;
          void resolvedBy;
          void resolvedNote;
          return { ...rest, resolved: false };
        }
        const trimmed = note?.trim().slice(0, 2e3);
        return { ...comment, resolved: true, resolvedAt: at, resolvedBy: by, ...trimmed ? { resolvedNote: trimmed } : {} };
      })
    });
    this.notify(designPath);
    return next;
  }
  /** Record an agent note; optionally resolve the comments it addresses. */
  note(designPath, revision, text, resolvedCommentIds = []) {
    const current = this.state(designPath, revision);
    const body = text.trim().slice(0, 8e3);
    if (!body) return current;
    const note = {
      id: `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      text: body,
      createdAt: Date.now(),
      revision: current.revision,
      ...resolvedCommentIds.length > 0 ? { resolvedCommentIds } : {}
    };
    let state = this.update(current, { agentNotes: [...current.agentNotes, note].slice(-80) });
    if (resolvedCommentIds.length > 0) {
      state = this.resolve(designPath, revision, resolvedCommentIds, body.split("\n")[0]?.slice(0, 2e3), false, "agent");
    }
    return state;
  }
  /** Presence is counts only; the host never stores draft content. */
  presence(designPath, revision, presence) {
    const current = this.state(designPath, revision);
    return this.update(current, {
      presence: { ...presence, revision: current.revision, updatedAt: Date.now() }
    });
  }
  /** Mark whether an agent is currently waiting for comments. */
  listening(designPath, value) {
    const state = this.state(designPath);
    this.update(state, { listening: value });
  }
  /**
   * Resolve when a newer revision of the comment list arrives (or on timeout).
   * The tool calls this so the user's next "Send feedback" wakes the agent.
   */
  wait(designPath, revision, timeoutMs, signal) {
    const current = this.state(designPath, revision);
    const normalized = this.resolveDesignKey(designPath);
    return new Promise((resolveState) => {
      const key = normalized;
      const waiter = {
        baseline: signatureOf(current),
        resolve: (state) => {
          cleanup();
          resolveState(state);
        },
        timer: setTimeout(() => {
          cleanup();
          resolveState(this.state(designPath, revision));
        }, Math.max(0, timeoutMs)),
        signal
      };
      const cleanup = () => {
        const list2 = this.waiters.get(key);
        if (list2) {
          const index = list2.indexOf(waiter);
          if (index >= 0) list2.splice(index, 1);
          if (list2.length === 0) this.waiters.delete(key);
        }
        if (signal && waiter.onAbort) signal.removeEventListener("abort", waiter.onAbort);
      };
      waiter.onAbort = () => {
        cleanup();
        resolveState(this.state(designPath, revision));
      };
      if (signal?.aborted) {
        resolveState(current);
        return;
      }
      signal?.addEventListener("abort", waiter.onAbort, { once: true });
      const list = this.waiters.get(key) ?? [];
      list.push(waiter);
      this.waiters.set(key, list);
    });
  }
  notify(designPath) {
    const list = this.waiters.get(this.resolveDesignKey(designPath));
    if (!list || list.length === 0) return;
    const state = this.state(designPath);
    const signature = signatureOf(state);
    for (const waiter of [...list]) {
      if (signature !== waiter.baseline) waiter.resolve(state);
    }
  }
  /** The shared operation entry point used by the command and the tool. */
  handle(request) {
    try {
      switch (request.action) {
        case "state":
          return { ok: true, state: this.state(request.designPath, request.revision) };
        case "versions":
          return { ok: true, versions: this.versions(request.designPath) };
        case "sync":
          return { ok: true, state: this.sync(request.designPath, request.revision, request.comments) };
        case "thread":
          return { ok: true, state: this.reply(request.designPath, request.revision, request.commentId, request.text) };
        case "resolve":
          return {
            ok: true,
            state: this.resolve(request.designPath, request.revision, request.commentIds, request.note, request.reopen)
          };
        case "note":
          return { ok: true, state: this.note(request.designPath, request.revision, request.text, request.resolvedCommentIds) };
        case "presence":
          return {
            ok: true,
            state: this.presence(request.designPath, request.revision, {
              viewers: request.viewers,
              visible: request.visible,
              drafts: request.drafts
            })
          };
        case "wait":
          return { ok: true, state: this.state(request.designPath, request.revision) };
        default:
          return { ok: false, error: "Unknown review action." };
      }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }
  /** Reap timers, mostly for tests. */
  dispose() {
    for (const list of this.waiters.values()) {
      for (const waiter of list) {
        clearTimeout(waiter.timer);
        waiter.signal?.removeEventListener("abort", waiter.onAbort ?? (() => {
        }));
      }
    }
    this.waiters.clear();
  }
};
var singleton;
function reviewStore() {
  singleton ??= new ReviewStore();
  return singleton;
}
var textResult = (value) => [
  { type: "text", text: JSON.stringify(value) }
];
function registerReviewTool(tools, store = reviewStore()) {
  return tools.register({
    name: "design_preview",
    description: "Read, wait for, reply to and resolve comments in the DSH design preview review loop. Use action=read first; action=wait blocks for the user's next feedback; action=resolve marks addressed comments done with a short note. Always call action=note with what changed after editing the design, so the user sees the agent's response in the review panel.",
    parameters: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["read", "wait", "resolve", "reply", "note", "versions"],
          description: "Review operation."
        },
        designPath: { type: "string", description: "Workspace path of the design file." },
        revision: { type: "string", description: "Content revision; omit for the latest." },
        commentId: { type: "string", description: "Comment to reply to (action=reply)." },
        commentIds: { type: "array", items: { type: "string" }, description: "Comments to resolve/reopen." },
        text: { type: "string", description: "Reply or agent note text." },
        note: { type: "string", description: "Resolution note." },
        reopen: { type: "boolean", description: "Reopen resolved comments instead of resolving." },
        timeoutMs: { type: "number", description: "Wait timeout for action=wait (default 120000)." }
      },
      required: ["action", "designPath"],
      additionalProperties: false
    },
    execute: async (rawArgs, context) => {
      const args = rawArgs;
      const designPath = args.designPath;
      if (!designPath) return { ok: false, error: "designPath is required." };
      const action = args.action ?? "read";
      let state;
      switch (action) {
        case "read":
          return jsonSafe({ ok: true, state: store.read(designPath, args.revision) });
        case "versions":
          return jsonSafe({ ok: true, versions: store.versions(designPath) });
        case "wait": {
          store.listening(designPath, true);
          try {
            const waited = await store.wait(designPath, args.revision, Math.min(Math.max(args.timeoutMs ?? 12e4, 1e3), 6e5), context.signal);
            return jsonSafe({ ok: true, state: waited, waiting: false });
          } finally {
            store.listening(designPath, false);
          }
        }
        case "resolve":
          state = store.resolve(designPath, args.revision, args.commentIds ?? [], args.note, args.reopen === true, "agent");
          return jsonSafe({ ok: true, state });
        case "reply": {
          if (!args.commentId) return { ok: false, error: "commentId is required for action=reply." };
          state = store.reply(designPath, args.revision, args.commentId, args.text ?? "", "agent");
          return jsonSafe({ ok: true, state });
        }
        case "note":
          state = store.note(designPath, args.revision, args.text ?? "", args.commentIds ?? []);
          return jsonSafe({ ok: true, state });
        default:
          return { ok: false, error: `Unknown action: ${String(action)}` };
      }
    },
    output: {
      schema: { type: "object" },
      render: (_args, value) => textResult(value)
    }
  });
}
function registerReviewCommand(commands, store = reviewStore()) {
  return commands.register({
    name: "design-preview",
    description: "Read or update the design preview review state (used by the Design Preview UI).",
    input: { hint: '{"action":"state","designPath":"designs/x.design.html"}' },
    handler: (invocation) => {
      const raw = invocation.rawInput?.trim() ?? "";
      let request;
      try {
        request = JSON.parse(raw);
      } catch {
        return { kind: "error", text: "design-preview: invalid JSON request" };
      }
      const response = store.handle(request);
      return { kind: response.ok ? "success" : "error", text: JSON.stringify(response) };
    }
  });
}

// src/host/index.ts
var SKILL_NAME = "dsh-design-mockup";
var SKILL_DESCRIPTION = "Author self-contained HTML design mockups (with variant carousels and live design controls) and show them inline in the chat via a design-preview fence, or in the DSH Design Preview tab. Also covers the design review loop: read, wait for, reply to and resolve the user's annotations.";
function apply(ctx) {
  ctx.inject(["skills"], (scope) => {
    scope.effect(
      () => scope.skills.register({
        name: SKILL_NAME,
        description: SKILL_DESCRIPTION,
        source: "runtime",
        content: SKILL_default
      }),
      "design-preview: skill"
    );
  });
  ctx.inject(["commands", "tools"], (scope) => {
    scope.effect(() => {
      const store = reviewStore();
      const commands = scope.get("commands");
      const tools = scope.get("tools");
      const removeCommand = registerReviewCommand(commands, store);
      const removeTool = registerReviewTool(tools, store);
      const removeQa = registerQaTool(scope, {});
      return () => {
        removeQa();
        removeCommand();
        removeTool();
        store.dispose();
      };
    }, "design-preview: review loop");
  });
}
export {
  SKILL_DESCRIPTION,
  SKILL_NAME,
  apply
};
