/** Scoped styles for the design tab; every color comes from a `--dsw-*` token. */

export const DESIGN_CSS = `
.dp-root {
  --dp-bg: var(--dsw-alias-bg-base, #fff);
  --dp-layer: var(--dsw-alias-bg-layer-1, #fff);
  --dp-layer2: var(--dsw-alias-bg-layer-2, #f4f5f7);
  --dp-border: var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.09));
  --dp-border2: var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.16));
  --dp-text: var(--dsw-alias-label-primary, #1b1d22);
  --dp-text2: var(--dsw-alias-label-secondary, #5b616e);
  --dp-text3: var(--dsw-alias-label-tertiary, #8b909b);
  --dp-accent: var(--dsw-alias-state-business-primary, #4f7df3);
  --dp-hover: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.055));
  --dp-active: var(--dsw-alias-button-ghost-active-fill, rgba(79, 125, 243, 0.14));
  --dp-primary: var(--dsw-alias-button-primary-fill, #2f6fed);
  --dp-on-primary: var(--dsw-alias-label-primary-inverted, #fff);
  --dp-danger: var(--dsw-alias-state-error-primary, #d64545);
  --dp-warn: var(--dsw-alias-state-warn-primary, #c98a1b);
  --dp-radius: var(--dsw-radius-md, 10px);
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  background: var(--dp-bg);
  color: var(--dp-text);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.45;
}

.dp-root *, .dp-root *::before, .dp-root *::after { box-sizing: border-box; }
.dp-root :where(button) { font: inherit; color: inherit; }

.dp-toolbar {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 7px 8px;
  border-bottom: 1px solid var(--dp-border);
  background: var(--dp-layer);
  flex: none;
  overflow-x: auto;
  scrollbar-width: none;
}
.dp-toolbar::-webkit-scrollbar { display: none; }
.dp-toolbar-spacer { flex: 1 1 auto; min-width: 4px; }

.dp-seg {
  display: inline-flex;
  gap: 1px;
  padding: 2px;
  border-radius: 8px;
  background: var(--dp-layer2);
  flex: none;
}
.dp-zoom { display: inline-flex; align-items: center; gap: 1px; flex: none; }

.dp-icon-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dp-text2);
  cursor: pointer;
}
.dp-icon-btn:hover { background: var(--dp-hover); color: var(--dp-text); }
.dp-icon-btn[aria-pressed="true"] { background: var(--dp-active); color: var(--dp-accent); }
.dp-icon-btn:focus-visible,
.dp-zoom-value:focus-visible,
.dp-menu-item:focus-visible,
.dp-send:focus-visible,
.dp-secondary:focus-visible,
.dp-link-btn:focus-visible,
.dp-comment-index:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dp-accent));
  outline-offset: 1px;
}

.dp-zoom-value {
  min-width: 46px;
  height: 26px;
  padding: 0 4px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dp-text2);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.dp-zoom-value:hover { background: var(--dp-hover); color: var(--dp-text); }
.dp-zoom-value.is-muted { color: var(--dp-text3); }

.dp-variant {
  max-width: 96px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--dp-layer2);
  color: var(--dp-text2);
  font-size: 11px;
  flex: none;
}

.dp-badge-btn { position: relative; }
.dp-annotate-active {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 26px;
  padding: 0 7px;
  border: 1px solid currentColor;
  border-radius: 6px;
  background: var(--dp-layer2);
  color: var(--dp-accent);
  font: inherit;
  font-size: 11px;
  white-space: nowrap;
  cursor: pointer;
}
.dp-badge {
  position: absolute;
  top: 0;
  right: 0;
  min-width: 14px;
  height: 14px;
  padding: 0 3px;
  border-radius: 999px;
  background: var(--dp-accent);
  color: #fff;
  font-size: 9px;
  line-height: 14px;
  text-align: center;
  font-weight: 600;
}

.dp-root .dp-send {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  margin-left: 2px;
  border: 0;
  border-radius: 6px;
  background: var(--dp-primary);
  color: var(--dp-on-primary);
  font-size: 12px;
  cursor: pointer;
  flex: none;
}
.dp-send:hover:not(:disabled) { filter: brightness(1.06); }
.dp-send:disabled { opacity: 0.45; cursor: default; }

.dp-stage {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  justify-content: safe center;
  padding: 20px;
  background:
    radial-gradient(circle at 1px 1px, var(--dp-border) 1px, transparent 0) 0 0 / 12px 12px,
    var(--dsw-alias-bg-document-preview, var(--dp-layer2));
}

.dp-frame-wrap {
  position: relative;
  flex: none;
  overflow: hidden;
  border-radius: 8px;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.16), 0 0 0 1px var(--dp-border2);
  background: #fff;
}
.dp-frame {
  display: block;
  border: 0;
  background: #fff;
}
.dp-frame-wrap > .dp-frame { position: absolute; top: 0; left: 0; }

.dp-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 28px;
  text-align: center;
  color: var(--dp-text2);
  background: var(--dp-bg);
}
.dp-empty p { margin: 0; max-width: 320px; }
.dp-empty-code { font-size: 11px; color: var(--dp-text3); }
.dp-empty-actions { display: flex; gap: 8px; }
.dp-spinner {
  width: 18px;
  height: 18px;
  border: 2px solid var(--dp-border2);
  border-top-color: var(--dp-accent);
  border-radius: 50%;
  animation: dp-spin 0.9s linear infinite;
}
@keyframes dp-spin { to { transform: rotate(360deg); } }

.dp-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--dp-border);
  background: var(--dp-layer2);
  color: var(--dp-text2);
  font-size: 12px;
  flex: none;
}
.dp-banner.is-error { border-left: 3px solid var(--dp-danger); }
.dp-banner:has(.dp-relative-assets) { flex-wrap: wrap; }
.dp-relative-assets { min-width: 0; }
.dp-relative-assets summary { color: var(--dp-accent); cursor: pointer; }
.dp-relative-assets ul { margin: 4px 0 0; padding-inline-start: 16px; }
.dp-root .dp-relative-assets code { color: var(--dp-text2); white-space: normal; overflow-wrap: anywhere; }
.dp-banner code {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dp-danger);
  font-size: 11px;
}

.dp-annotate-hint {
  position: absolute;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(17, 19, 24, 0.82);
  color: #f4f5f7;
  font-size: 11px;
  pointer-events: none;
  z-index: 4;
}

.dp-sheet {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  max-height: 46%;
  border-top: 1px solid var(--dp-border2);
  background: var(--dp-layer);
  box-shadow: 0 -8px 28px rgba(0, 0, 0, 0.12);
  z-index: 5;
}
.dp-root:has(.dp-read-error) > .dp-sheet { position: relative; flex: 0 1 auto; }
.dp-sheet-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--dp-border);
  flex: none;
}
.dp-sheet-title { font-weight: 600; font-size: 12px; }
.dp-sheet-count { color: var(--dp-text3); font-size: 11px; }
.dp-sheet-head .dp-icon-btn { margin-left: auto; }
.dp-empty-hint { margin: 0; padding: 16px; color: var(--dp-text3); font-size: 12px; }
.dp-sheet-content { overflow: auto; min-height: 0; }
.dp-comment-archive { margin: 8px; padding: 8px; border: 1px solid var(--dp-border); border-radius: 8px; font-size: 12px; }
.dp-comment-archive summary { cursor: pointer; font-weight: 600; }
.dp-comment-archive p { margin: 6px 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.dp-comment-archive ul { margin: 8px 0; padding-inline-start: 20px; }
.dp-comment-archive code { overflow-wrap: anywhere; }

.dp-comments {
  list-style: none;
  margin: 0;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dp-comment {
  display: flex;
  gap: 8px;
  padding: 8px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: var(--dp-layer2);
}
.dp-comment.is-active { border-color: var(--dp-accent); }
.dp-comment.is-stale { opacity: 0.78; }
.dp-comment-index {
  flex: none;
  width: 22px;
  height: 22px;
  border: 0;
  border-radius: 999px;
  background: var(--dp-accent);
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.dp-comment.is-stale .dp-comment-index { background: var(--dp-text3); }
.dp-comment-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.dp-comment-meta { display: flex; gap: 6px; align-items: baseline; min-width: 0; }
.dp-comment-meta code {
  font-size: 10.5px;
  color: var(--dp-text3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 60%;
}
.dp-comment-text {
  margin: 0;
  font-size: 11px;
  color: var(--dp-text2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dp-comment-note {
  width: 100%;
  min-height: 40px;
  padding: 6px 8px;
  border: 1px solid var(--dp-border);
  border-radius: 7px;
  background: var(--dp-layer);
  color: var(--dp-text);
  font: inherit;
  font-size: 12px;
  resize: vertical;
}
.dp-comment-note:focus { outline: none; border-color: var(--dp-accent); }
.dp-comment-actions { display: flex; gap: 10px; }
.dp-stale { margin: 0; color: var(--dp-warn); font-size: 11px; }

.dp-link-btn {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dp-accent);
  font-size: 11.5px;
  cursor: pointer;
}
.dp-link-btn:hover { text-decoration: underline; }
.dp-link-btn:disabled, .dp-icon-btn:disabled, .dp-comment-index:disabled { opacity: 0.55; cursor: default; }
.dp-link-btn.is-danger { color: var(--dp-danger); }

.dp-secondary {
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--dp-border2);
  border-radius: 7px;
  background: var(--dp-layer);
  color: var(--dp-text);
  font-size: 12px;
  cursor: pointer;
}
.dp-secondary:hover { background: var(--dp-hover); }

.dp-lang {
  height: 26px;
  padding: 0 4px;
  border: 1px solid var(--dp-border);
  border-radius: 6px;
  background: transparent;
  color: var(--dp-text2);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  flex: none;
}
.dp-lang:hover { background: var(--dp-hover); color: var(--dp-text); }
.dp-lang:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dp-accent));
  outline-offset: 1px;
}

.dp-sheet-foot {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px;
  padding: 8px 10px 10px;
  border-top: 1px solid var(--dp-border);
  flex: none;
}
.dp-foot-hint { font-size: 11px; color: var(--dp-text3); }
.dp-root .dp-send-block { grid-column: 1 / -1; width: 100%; height: 30px; justify-content: center; margin-left: 0; }

.dp-tweaks {
  position: absolute;
  right: 10px;
  bottom: 10px;
  width: min(320px, calc(100% - 20px));
  max-height: 64%;
  overflow: auto;
  padding-bottom: 8px;
  border: 1px solid var(--dp-border2);
  border-radius: 12px;
  background: var(--dp-layer);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.22);
  z-index: 6;
}
.dp-tweaks .dp-sheet-head { border-radius: 12px 12px 0 0; }
.dp-tweak-group { padding: 8px 10px 2px; border-top: 1px solid var(--dp-border); }
.dp-tweak-group:first-of-type { border-top: 0; }
.dp-tweak-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.dp-tweak-head h4 { margin: 2px 0 6px; font-size: 11px; color: var(--dp-text3); text-transform: uppercase; letter-spacing: 0.04em; }

.dp-control { display: flex; flex-direction: column; gap: 4px; margin: 0 0 10px; font-size: 12px; }
.dp-control-row { flex-direction: row; align-items: center; justify-content: space-between; gap: 10px; }
.dp-control-label { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: var(--dp-text2); }
.dp-control-value { color: var(--dp-text3); font-variant-numeric: tabular-nums; font-size: 11px; }
.dp-control input[type="range"] { width: 100%; accent-color: var(--dp-accent); }
.dp-control input[type="checkbox"] { width: 16px; height: 16px; accent-color: var(--dp-accent); }
.dp-control select {
  max-width: 55%;
  height: 24px;
  padding: 0 6px;
  border: 1px solid var(--dp-border2);
  border-radius: 6px;
  background: var(--dp-layer);
  color: var(--dp-text);
  font: inherit;
  font-size: 12px;
}
.dp-color { display: inline-flex; align-items: center; gap: 6px; }
.dp-color input[type="color"] {
  width: 26px;
  height: 24px;
  padding: 0;
  border: 1px solid var(--dp-border2);
  border-radius: 6px;
  background: transparent;
  cursor: pointer;
}
.dp-color code { font-size: 11px; color: var(--dp-text3); }

.dp-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dp-text, inherit);
  font: inherit;
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
}
.dp-menu-item:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06)); }

.dp-toast {
  position: absolute;
  left: 50%;
  bottom: 16px;
  transform: translateX(-50%);
  max-width: calc(100% - 32px);
  padding: 7px 14px;
  border-radius: 999px;
  background: var(--dsw-alias-toast-bg, rgba(17, 19, 24, 0.9));
  color: var(--dsw-alias-toast-label, #fff);
  font-size: 12px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.24);
  z-index: 9;
}
.dp-toast.is-error { background: var(--dp-danger); color: #fff; }

.dp-root ::-webkit-scrollbar { width: 8px; height: 8px; }
.dp-root ::-webkit-scrollbar-thumb {
  background: var(--dsw-alias-scrollbar-thumb, rgba(0, 0, 0, 0.18));
  border-radius: 999px;
}

/* Inline design card rendered inside a design-preview Markdown fence. */
.dp-card {
  display: flex;
  flex-direction: column;
  height: 440px;
  max-height: 75vh;
  margin: 10px 0;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.16));
  border-radius: var(--dsw-radius-lg, 12px);
  overflow: hidden;
  background: var(--dsw-alias-bg-layer-1, #fff);
  color: var(--dsw-alias-label-primary, #1b1d22);
  font-size: 13px;
  line-height: 1.45;
}
.dp-card.is-expanded { height: min(75vh, 900px); }
.dp-card-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  padding: 7px 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.09));
  background: var(--dsw-alias-bg-layer-2, #f4f5f7);
}
.dp-card-title {
  max-width: 42%;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dp-card-path {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--dsw-alias-label-tertiary, #8b909b);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dp-card-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
  height: 24px;
  padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.16));
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #5b616e);
  cursor: pointer;
  font-size: 12px;
}
.dp-card-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.055)); }
.dp-card > .dp-root { flex: 1 1 auto; min-height: 0; height: auto; border-radius: 0; }
.dp-card .dp-toolbar { flex-wrap: wrap; row-gap: 4px; }
.dp-card .dp-toolbar-spacer { min-width: 4px; }

@media (max-width: 430px) {
  .dp-stage { padding: 12px; }
}
`
