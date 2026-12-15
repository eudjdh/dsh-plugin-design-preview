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
  --dp-success: var(--dsw-alias-state-success-primary, #2e9e5b);
  --dp-radius: var(--dsw-radius-md, 10px);
  /* Lets the review surface adapt to the pane/card width, not just the viewport. */
  container-type: inline-size;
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
.dp-comment-index:focus-visible,
.dp-dock-btn:focus-visible,
.dp-mode-btn:focus-visible,
.dp-surface-btn:focus-visible,
.dp-filter:focus-visible,
.dp-version-open:focus-visible,
.dp-evidence-thumb:focus-visible,
.dp-note-snippet:focus-visible,
.dp-review-state:focus-visible,
.dp-evidence-close:focus-visible,
.dp-evidence-download-svg:focus-visible,
.dp-evidence-download-png:focus-visible,
.dp-evidence-copy:focus-visible {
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
  flex-wrap: wrap;
  gap: 8px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--dp-border);
  background: var(--dp-layer2);
  color: var(--dp-text2);
  font-size: 12px;
  flex: none;
}
.dp-banner.is-error { border-left: 3px solid var(--dp-danger); }
.dp-banner-hint { color: var(--dp-text3); font-size: 11px; }
.dp-agent-waiting { border-left: 3px solid var(--dp-accent); color: var(--dp-text); }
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
.dp-comment-meta { flex-wrap: wrap; }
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
.dp-comment-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.dp-actions-spacer { flex: 1 1 auto; }
.dp-stale { margin: 0; color: var(--dp-warn); font-size: 11px; }

.dp-link-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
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
  width: min(360px, calc(100% - 20px));
  max-height: 68%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding-bottom: 0;
  border: 1px solid var(--dp-border2);
  border-radius: 12px;
  background: var(--dp-layer);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.22);
  z-index: 6;
}
.dp-tweaks:focus { outline: none; }
.dp-tweaks .dp-sheet-head { border-radius: 12px 12px 0 0; }
.dp-tweak-studio-head { flex-wrap: wrap; row-gap: 4px; padding: 6px 8px; }
.dp-tweak-studio-head .dp-icon-btn { margin-left: 0; }
.dp-tweak-meta {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
  color: var(--dp-text3);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}
.dp-tweak-meta [data-dp-tweak-changed]:not([data-dp-tweak-changed="0"]) { color: var(--dp-accent); }
.dp-tweak-meta [data-dp-history-index] { color: var(--dp-text3); }
.dp-tweak-head-actions {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  margin-left: auto;
}
.dp-tweak-head-actions .dp-secondary {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 7px;
  font-size: 11px;
  white-space: nowrap;
}
.dp-tweak-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  flex: none;
  padding: 6px 8px;
  border-bottom: 1px solid var(--dp-border);
  background: var(--dp-layer);
}
.dp-tweak-tool {
  height: 22px;
  padding: 0 8px;
  border: 1px solid var(--dp-border);
  border-radius: 999px;
  background: transparent;
  color: var(--dp-text2);
  font-size: 11px;
  cursor: pointer;
}
.dp-tweak-tool:hover:not(:disabled) { background: var(--dp-hover); color: var(--dp-text); }
.dp-tweak-tool.is-active,
.dp-tweak-tool[aria-pressed="true"] {
  border-color: var(--dp-accent);
  background: var(--dp-active);
  color: var(--dp-accent);
  font-weight: 600;
}
.dp-tweak-tool:disabled { opacity: 0.5; cursor: default; }
.dp-tweak-spacer { flex: 1 1 auto; min-width: 4px; }
.dp-tweak-capture-target {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 10.5px;
  color: var(--dp-accent);
}
.dp-tweak-capture-target.is-empty { color: var(--dp-text3); }
.dp-tweak-body { overflow: auto; min-height: 0; padding-bottom: 8px; overscroll-behavior: contain; }
.dp-tweak-preview-banner {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--dp-border);
  background: var(--dp-active);
  color: var(--dp-accent);
  font-size: 11px;
}
.dp-tweak-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--dp-border);
  background: var(--dp-layer2);
}
.dp-tweak-section-head h4 { margin: 0; font-size: 11.5px; }
.dp-tweak-section-head p { margin: 2px 0 0; font-size: 10.5px; line-height: 1.45; color: var(--dp-text3); }
.dp-tweak-json-text {
  width: 100%;
  min-height: 96px;
  resize: vertical;
  padding: 6px 8px;
  border: 1px solid var(--dp-border2);
  border-radius: 8px;
  background: var(--dp-layer);
  color: var(--dp-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  line-height: 1.5;
}
.dp-tweak-url {
  width: 100%;
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--dp-border2);
  border-radius: 7px;
  background: var(--dp-layer);
  color: var(--dp-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
}
.dp-tweak-row { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; }
.dp-tweak-row .dp-secondary {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 7px;
  font-size: 11px;
  white-space: nowrap;
}
.dp-tweak-file { position: relative; overflow: hidden; cursor: pointer; }
.dp-tweak-file input[type="file"] { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.dp-tweak-file.is-disabled { opacity: 0.55; pointer-events: none; }
.dp-tweak-message { margin: 0; font-size: 11px; color: var(--dp-text2); }
.dp-tweak-message.is-error { color: var(--dp-danger); }
.dp-tweak-hint { margin: 0; font-size: 10.5px; color: var(--dp-text3); }
.dp-tweak-variant-bar { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; }
.dp-tweak-variant-label { font-size: 10.5px; color: var(--dp-text3); text-transform: uppercase; letter-spacing: 0.04em; }
.dp-tweak-variant-chips { display: inline-flex; flex-wrap: wrap; gap: 3px; }
.dp-tweak-variant-chip {
  height: 22px;
  padding: 0 8px;
  border: 1px solid var(--dp-border);
  border-radius: 999px;
  background: transparent;
  color: var(--dp-text2);
  font: inherit;
  font-size: 11px;
  white-space: nowrap;
  cursor: pointer;
}
.dp-tweak-variant-chip:hover:not(:disabled) { background: var(--dp-hover); color: var(--dp-text); }
.dp-tweak-variant-chip.is-active,
.dp-tweak-variant-chip[aria-pressed="true"] {
  border-color: var(--dp-accent);
  background: var(--dp-active);
  color: var(--dp-accent);
  font-weight: 600;
}
.dp-tweak-variant-chip:disabled { opacity: 0.55; cursor: default; }
.dp-tweak-variant-chip:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dp-accent));
  outline-offset: 1px;
}
.dp-tweak-diff {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px 8px;
  border: 1px solid var(--dp-border);
  border-radius: 8px;
  background: var(--dp-layer);
}
.dp-tweak-diff-head {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  color: var(--dp-text3);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.dp-tweak-diff-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px; }
.dp-tweak-diff-item { display: flex; align-items: baseline; flex-wrap: wrap; gap: 3px 6px; font-size: 11px; }
.dp-tweak-diff-label { flex: 1 1 100%; color: var(--dp-text2); overflow-wrap: anywhere; }
.dp-tweak-diff-default { color: var(--dp-text3); text-decoration: line-through; text-decoration-color: var(--dp-border2); }
.dp-tweak-diff-arrow { color: var(--dp-text3); }
.dp-tweak-diff-current { color: var(--dp-text); font-weight: 600; overflow-wrap: anywhere; }
.dp-tweak-number-wrap { display: inline-flex; align-items: center; gap: 2px; }
.dp-tweak-number {
  width: 62px;
  height: 22px;
  padding: 0 4px;
  border: 1px solid var(--dp-border2);
  border-radius: 6px;
  background: var(--dp-layer);
  color: var(--dp-text);
  font: inherit;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.dp-tweak-hex {
  width: 78px;
  height: 24px;
  padding: 0 5px;
  border: 1px solid var(--dp-border2);
  border-radius: 6px;
  background: var(--dp-layer);
  color: var(--dp-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
}
.dp-tweak-hex.is-invalid { border-color: var(--dp-danger); color: var(--dp-danger); }
.dp-tweak-number:focus,
.dp-tweak-hex:focus,
.dp-tweak-json-text:focus,
.dp-tweak-url:focus {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dp-accent));
  outline-offset: 1px;
  border-color: var(--dp-accent);
}
.dp-tweak-tool:focus-visible { outline: 2px solid var(--dsw-focus-ring-color, var(--dp-accent)); outline-offset: 1px; }
.dp-tweak-control { margin-bottom: 9px; }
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

/* Design depth: screens, component states and the tokens panel. */
.dp-depth {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  flex: none;
  padding: 5px 8px;
  border-bottom: 1px solid var(--dp-border);
  background: var(--dp-layer);
}
.dp-screens { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 4px; min-width: 0; }
.dp-screen-nav { width: 24px; height: 24px; }
.dp-screen-list { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 3px; min-width: 0; }
.dp-screen-item {
  height: 22px;
  padding: 0 8px;
  border: 1px solid var(--dp-border);
  border-radius: 999px;
  background: transparent;
  color: var(--dp-text2);
  font: inherit;
  font-size: 11px;
  white-space: nowrap;
  cursor: pointer;
}
.dp-screen-item:hover { background: var(--dp-hover); color: var(--dp-text); }
.dp-screen-item.is-active { border-color: var(--dp-accent); background: var(--dp-active); color: var(--dp-accent); font-weight: 600; }
.dp-screen-count { color: var(--dp-text3); font-size: 10.5px; font-variant-numeric: tabular-nums; }
.dp-state-select { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; color: var(--dp-text2); }
.dp-state-select .dp-state-label { font-weight: 500; color: var(--dp-text2); font-size: 11px; }
.dp-state-select-input {
  height: 22px;
  max-width: 140px;
  padding: 0 6px;
  border: 1px solid var(--dp-border2);
  border-radius: 6px;
  background: var(--dp-layer);
  color: var(--dp-text);
  font: inherit;
  font-size: 11px;
}
.dp-depth-tokens { margin-left: auto; height: 24px; padding: 0 8px; font-size: 11px; white-space: nowrap; }
.dp-tokens {
  position: absolute;
  right: 10px;
  bottom: 10px;
  width: min(380px, calc(100% - 20px));
  max-height: 72%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--dp-border2);
  border-radius: 12px;
  background: var(--dp-layer);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.22);
  z-index: 7;
}
.dp-tokens .dp-sheet-head { border-radius: 12px 12px 0 0; }
.dp-tokens-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  overflow: auto;
  padding: 8px 10px 10px;
  overscroll-behavior: contain;
}
.dp-token-group { padding: 6px 0 2px; border-top: 1px solid var(--dp-border); }
.dp-token-group:first-of-type { border-top: 0; padding-top: 0; }
.dp-token-group h4 { margin: 2px 0 6px; font-size: 11px; color: var(--dp-text3); text-transform: uppercase; letter-spacing: 0.04em; }
.dp-token-row { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 3px 0; }
.dp-token-swatch { flex: none; width: 16px; height: 16px; border: 1px solid var(--dp-border2); border-radius: 4px; }
.dp-token-meta { display: flex; flex-direction: column; flex: 1 1 auto; gap: 1px; min-width: 0; }
.dp-token-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dp-text2); font-size: 11.5px; }
.dp-token-var { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dp-text3); font-size: 10px; }
.dp-token-color { flex: none; width: 24px; height: 24px; padding: 0; border: 1px solid var(--dp-border2); border-radius: 6px; background: transparent; cursor: pointer; }
.dp-token-input {
  flex: 0 1 42%;
  min-width: 72px;
  height: 24px;
  padding: 0 6px;
  border: 1px solid var(--dp-border2);
  border-radius: 6px;
  background: var(--dp-layer);
  color: var(--dp-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
}
.dp-token-readonly {
  flex: 0 1 42%;
  max-width: 42%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 2px 5px;
  border-radius: 5px;
  background: var(--dp-layer2);
  color: var(--dp-text2);
  font-size: 10.5px;
}
.dp-token-tweaks { opacity: 0.9; }
.dp-tokens-json { padding-top: 6px; border-top: 1px solid var(--dp-border); font-size: 11px; }
.dp-tokens-json summary { color: var(--dp-text2); font-size: 11px; cursor: pointer; }
.dp-tokens-json-label { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; color: var(--dp-text3); font-size: 10.5px; }
.dp-tokens-json textarea {
  width: 100%;
  min-height: 110px;
  resize: vertical;
  padding: 6px 8px;
  border: 1px solid var(--dp-border2);
  border-radius: 8px;
  background: var(--dp-layer);
  color: var(--dp-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  line-height: 1.5;
}
.dp-tokens-actions { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
.dp-tokens-actions .dp-secondary { height: 24px; padding: 0 7px; font-size: 11px; white-space: nowrap; }
.dp-tokens-status { margin: 0; font-size: 11px; color: var(--dp-text2); }
.dp-tokens-status.is-error { color: var(--dp-danger); }
.dp-screen-item:focus-visible,
.dp-state-select-input:focus-visible,
.dp-depth-tokens:focus-visible,
.dp-token-input:focus-visible,
.dp-token-color:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dp-accent));
  outline-offset: 1px;
}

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

/* ---- Review-first header -------------------------------------------------- */
.dp-header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  flex: none;
  padding: 6px 8px;
  border-bottom: 1px solid var(--dp-border);
  background: var(--dp-layer);
}
.dp-header-info {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
  flex: 1 1 240px;
  min-width: 0;
}
.dp-header-title {
  max-width: 34%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
  font-size: 13px;
}
.dp-version-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
  height: 22px;
  padding: 0 7px;
  border: 1px solid var(--dp-border);
  border-radius: 999px;
  background: var(--dp-layer2);
  color: var(--dp-text2);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.dp-header-context {
  flex: none;
  color: var(--dp-text3);
  font-size: 11px;
  white-space: nowrap;
}
.dp-review-state {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: none;
  min-height: 22px;
  padding: 0 8px;
  border: 1px solid var(--dp-border);
  border-radius: 999px;
  background: var(--dp-layer2);
  color: var(--dp-text2);
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
}
.dp-review-state:hover { background: var(--dp-hover); color: var(--dp-text); }
.dp-review-state[data-dp-state="agent-waiting"] {
  border-color: var(--dp-accent);
  background: var(--dp-active);
  color: var(--dp-accent);
}
.dp-review-state[data-dp-state="resolved"] { color: var(--dp-success); }
.dp-state-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--dp-text3);
  flex: none;
}
.dp-review-state[data-dp-state="in-review"] .dp-state-dot { background: var(--dp-accent); }
.dp-review-state[data-dp-state="drafting"] .dp-state-dot { background: var(--dp-warn); }
.dp-review-state[data-dp-state="resolved"] .dp-state-dot { background: var(--dp-success); }
.dp-review-state[data-dp-state="agent-waiting"] .dp-state-dot {
  background: var(--dp-accent);
  animation: dp-pulse 1.4s ease-in-out infinite;
}
.dp-state-label { font-weight: 600; }
.dp-state-counts { color: var(--dp-text3); font-variant-numeric: tabular-nums; }
.dp-sync-status {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
  font-size: 10.5px;
  color: var(--dp-text3);
  white-space: nowrap;
}
.dp-sync-status.is-online { color: var(--dp-text3); }
.dp-sync-status.is-offline { color: var(--dp-warn); }
.dp-sync-retry { font-size: 10.5px; margin-left: 2px; }
.dp-spinner-sm { width: 11px; height: 11px; border-width: 1.5px; }
.dp-note-snippet {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 1 auto;
  min-width: 0;
  max-width: 320px;
  min-height: 22px;
  padding: 0 8px;
  border: 1px solid var(--dp-border);
  border-radius: 999px;
  background: var(--dp-layer2);
  color: var(--dp-text2);
  font-size: 11px;
  cursor: pointer;
  text-align: left;
}
.dp-note-snippet:hover { background: var(--dp-hover); color: var(--dp-text); }
.dp-note-snippet.is-unread { border-color: var(--dp-accent); color: var(--dp-text); }
.dp-note-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dp-note-rev { flex: none; color: var(--dp-accent); font-size: 10px; font-variant-numeric: tabular-nums; }
.dp-note-empty { flex: none; color: var(--dp-text3); font-size: 11px; }
.dp-unread-dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 999px;
  background: var(--dp-accent);
}
.dp-header-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  flex: none;
  margin-left: auto;
}
.dp-mode-switch {
  display: inline-flex;
  align-items: center;
  gap: 1px;
  padding: 2px;
  border-radius: 8px;
  background: var(--dp-layer2);
}
.dp-mode-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dp-text2);
  font-size: 11.5px;
  white-space: nowrap;
  cursor: pointer;
}
.dp-mode-btn:hover { background: var(--dp-hover); color: var(--dp-text); }
.dp-mode-btn[aria-pressed="true"] { background: var(--dp-layer); color: var(--dp-accent); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12); font-weight: 600; }
.dp-mode-btn:disabled { opacity: 0.5; cursor: default; }
.dp-surfaces { display: inline-flex; align-items: center; gap: 2px; }
.dp-root .dp-surface-btn { width: auto; height: 26px; padding: 0 6px; gap: 4px; }
.dp-root .dp-surface-btn .dp-badge { position: static; height: 14px; line-height: 14px; }
.dp-surface-label { font-size: 11.5px; white-space: nowrap; }
.dp-toolbar-sep { width: 1px; height: 16px; background: var(--dp-border2); flex: none; margin: 0 2px; }
.dp-root .dp-tweaks-btn { color: var(--dp-text3); }
.dp-root .dp-tweaks-btn:hover { color: var(--dp-text); }

/* ---- Stage, floating annotation dock and overlay ------------------------- */
.dp-stage-wrap {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
}
.dp-stage-wrap > .dp-stage { flex: 1 1 auto; }
.dp-dock-wrap {
  position: absolute;
  top: auto;
  bottom: 10px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column-reverse;
  align-items: center;
  gap: 6px;
  max-width: calc(100% - 16px);
  pointer-events: none;
  z-index: 4;
}
/*
 * Keep the dock usable while the bottom review sheet is open (narrow panes).
 * The dock is a child of .dp-root, the same containing block as .dp-sheet,
 * so min(46%, 380px) resolves against one box in both rules and the sheet's
 * header can never cover the dock buttons. Without this shared box, the dock
 * resolved against .dp-stage-wrap (shorter than .dp-root) and landed
 * behind the sheet.
 */
.dp-root[data-dp-panel="comments"] .dp-dock-wrap,
.dp-root[data-dp-panel="versions"] .dp-dock-wrap,
.dp-root[data-dp-panel="notes"] .dp-dock-wrap {
  bottom: calc(min(46%, 380px) + 10px);
}
.dp-dock {
  display: flex;
  align-items: center;
  gap: 2px;
  max-width: 100%;
  padding: 4px;
  overflow-x: auto;
  scrollbar-width: none;
  border: 1px solid var(--dp-border2);
  border-radius: 999px;
  background: var(--dp-layer);
  box-shadow: 0 6px 22px rgba(0, 0, 0, 0.18);
  pointer-events: auto;
}
.dp-dock::-webkit-scrollbar { display: none; }
.dp-dock-group { display: inline-flex; align-items: center; gap: 1px; }
.dp-dock-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
  height: 28px;
  padding: 0 9px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--dp-text2);
  font-size: 11.5px;
  white-space: nowrap;
  cursor: pointer;
}
.dp-dock-btn:hover:not(:disabled) { background: var(--dp-hover); color: var(--dp-text); }
.dp-dock-btn[aria-pressed="true"] { background: var(--dp-active); color: var(--dp-accent); font-weight: 600; }
.dp-dock-btn:disabled { opacity: 0.45; cursor: default; }
.dp-dock-icon { width: 28px; padding: 0; justify-content: center; }
.dp-dock-sep { width: 1px; height: 18px; flex: none; background: var(--dp-border2); margin: 0 2px; }
.dp-dock-screenshot { color: var(--dp-accent); }
.dp-dock-wrap .dp-annotate-hint {
  position: static;
  transform: none;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.22);
}
.dp-shape-layer {
  position: absolute;
  inset: 0;
  z-index: 3;
  overflow: hidden;
  pointer-events: none;
}
.dp-shape-layer.is-drawing {
  pointer-events: auto;
  cursor: crosshair;
  touch-action: none;
}
.dp-shape-layer.is-tool-box { cursor: crosshair; }
.dp-shape-svg { display: block; width: 100%; height: 100%; }
.dp-shape, .dp-shape-anchor { pointer-events: none; }
.dp-shape-anchor-label {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  paint-order: stroke;
  stroke: rgba(255, 255, 255, 0.82);
  stroke-width: 3px;
  stroke-linejoin: round;
  user-select: none;
}

/* ---- Review surfaces (comments / versions / notes) ----------------------- */
.dp-sheet {
  border-radius: 12px 12px 0 0;
}
.dp-root > .dp-sheet { z-index: 5; height: min(46%, 380px); }
.dp-sheet-content { overscroll-behavior: contain; }
.dp-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  padding: 8px 8px 0;
}
.dp-filter {
  height: 22px;
  padding: 0 8px;
  border: 1px solid var(--dp-border);
  border-radius: 999px;
  background: transparent;
  color: var(--dp-text2);
  font-size: 11px;
  cursor: pointer;
}
.dp-filter:hover { background: var(--dp-hover); }
.dp-filter[aria-pressed="true"] { border-color: var(--dp-accent); background: var(--dp-active); color: var(--dp-accent); font-weight: 600; }
.dp-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: none;
  max-width: 100%;
  height: 18px;
  padding: 0 6px;
  border: 1px solid var(--dp-border);
  border-radius: 999px;
  background: var(--dp-layer);
  color: var(--dp-text2);
  font-size: 10px;
  line-height: 16px;
  white-space: nowrap;
}
.dp-chip-resolved { border-color: var(--dp-success); color: var(--dp-success); }
.dp-chip-agent { border-color: var(--dp-accent); color: var(--dp-accent); }
.dp-chip-draft { border-color: var(--dp-warn); color: var(--dp-warn); }
.dp-chip-current { border-color: var(--dp-accent); color: var(--dp-accent); }
.dp-chip-latest { border-color: var(--dp-success); color: var(--dp-success); }
.dp-chip-revision { background: var(--dp-layer2); color: var(--dp-text2); }
.dp-comment.is-draft {
  border: 1px dashed var(--dp-accent);
  background: var(--dp-layer);
}
.dp-comment.is-resolved { border-left: 2px solid var(--dp-success); }
.dp-shape-summary { margin: 0; font-size: 11px; color: var(--dp-text2); }
.dp-draft-hint { margin: 0; font-size: 11px; color: var(--dp-text3); }
.dp-draft-actions { margin-top: 2px; }
.dp-draft-add, .dp-reply-send, .dp-resolve-confirm, .dp-version-restore {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.dp-resolved-info {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  margin: 0;
  font-size: 11.5px;
  color: var(--dp-success);
}
.dp-resolved-note { color: var(--dp-text2); overflow-wrap: anywhere; }
.dp-thread {
  list-style: none;
  margin: 4px 0 0;
  padding: 0 0 0 8px;
  border-left: 2px solid var(--dp-border2);
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.dp-thread-reply {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 5px 7px;
  border: 1px solid var(--dp-border);
  border-radius: 8px;
  background: var(--dp-layer);
}
.dp-thread-reply[data-author="agent"] {
  border-color: var(--dp-accent);
  background: var(--dp-active);
}
.dp-reply-head { display: flex; align-items: baseline; gap: 6px; }
.dp-reply-author { font-size: 10.5px; font-weight: 600; color: var(--dp-text2); }
.dp-thread-reply[data-author="agent"] .dp-reply-author { color: var(--dp-accent); }
.dp-reply-time { margin-left: auto; font-size: 10px; color: var(--dp-text3); }
.dp-reply-text { font-size: 12px; color: var(--dp-text); white-space: pre-wrap; overflow-wrap: anywhere; }
.dp-reply-form { display: flex; align-items: center; gap: 6px; margin-top: 6px; }
.dp-reply-input, .dp-resolve-note {
  flex: 1 1 auto;
  min-width: 0;
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--dp-border);
  border-radius: 7px;
  background: var(--dp-layer);
  color: var(--dp-text);
  font: inherit;
  font-size: 12px;
}
.dp-reply-input:focus, .dp-resolve-note:focus { outline: none; border-color: var(--dp-accent); }
.dp-reply-send { height: 28px; padding: 0 8px; flex: none; }
.dp-resolve-form { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; }
.dp-resolve-actions { display: flex; align-items: center; gap: 8px; }
.dp-resolve-actions .dp-secondary { height: 26px; }
.dp-evidence-thumb {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  align-self: flex-start;
  max-width: 100%;
  padding: 4px;
  border: 1px solid var(--dp-border);
  border-radius: 8px;
  background: var(--dp-layer);
  color: var(--dp-text2);
  cursor: pointer;
  text-align: left;
}
.dp-evidence-thumb:hover { border-color: var(--dp-accent); background: var(--dp-hover); }
.dp-evidence-thumb img {
  width: 88px;
  height: 58px;
  object-fit: cover;
  object-position: top left;
  border-radius: 5px;
  border: 1px solid var(--dp-border);
  background: var(--dp-layer2);
  flex: none;
}
.dp-evidence-thumb-label { display: inline-flex; align-items: center; gap: 4px; font-size: 10.5px; }
.dp-agent-waiting-inline {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--dp-border);
  background: var(--dp-active);
  color: var(--dp-accent);
  font-size: 11.5px;
}
.dp-pulse-dot {
  width: 7px;
  height: 7px;
  flex: none;
  border-radius: 999px;
  background: var(--dp-accent);
  animation: dp-pulse 1.4s ease-in-out infinite;
}
@keyframes dp-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.35; transform: scale(0.8); }
}
.dp-offline-note {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--dp-border);
  background: var(--dp-layer2);
  color: var(--dp-warn);
  font-size: 11.5px;
}
.dp-notes {
  list-style: none;
  margin: 0;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dp-agent-note {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  border: 1px solid var(--dp-border);
  border-radius: 10px;
  background: var(--dp-layer2);
}
.dp-agent-note.is-current { border-left: 3px solid var(--dp-accent); }
.dp-agent-note.is-latest { border-color: var(--dp-accent); }
.dp-agent-note.is-compact { padding: 6px 8px; }
.dp-agent-note-head { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.dp-agent-note-time { margin-left: auto; font-size: 10px; color: var(--dp-text3); }
.dp-agent-note-old { font-size: 10px; color: var(--dp-text3); }
.dp-agent-note-text { margin: 0; font-size: 12.5px; white-space: pre-wrap; overflow-wrap: anywhere; }
.dp-agent-note-resolved {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  margin: 0;
  font-size: 11px;
  color: var(--dp-success);
}
.dp-agent-note-resolved code { color: var(--dp-text2); font-size: 10.5px; overflow-wrap: anywhere; }
.dp-notes-loading, .dp-version-loading {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px;
  color: var(--dp-text2);
  font-size: 12px;
}
.dp-versions { list-style: none; margin: 0; padding: 8px; display: flex; flex-direction: column; gap: 6px; }
.dp-version-row {
  border: 1px solid var(--dp-border);
  border-radius: 10px;
  background: var(--dp-layer2);
}
.dp-version-row.is-current { border-color: var(--dp-accent); }
.dp-version-open {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  padding: 8px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.dp-version-open:hover { background: var(--dp-hover); }
.dp-version-row-head { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.dp-version-number { font-weight: 600; font-size: 12.5px; }
.dp-version-time { margin-left: auto; font-size: 10.5px; color: var(--dp-text3); }
.dp-version-row-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; font-size: 11px; color: var(--dp-text2); }
.dp-version-row-meta code { font-size: 10.5px; color: var(--dp-text3); }
.dp-version-detail { display: flex; flex-direction: column; gap: 8px; padding: 8px; }
.dp-version-banner { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.dp-version-banner-label { font-size: 11.5px; color: var(--dp-text2); }
.dp-version-counts { margin: 0; font-size: 11.5px; color: var(--dp-text2); }
.dp-version-section-title {
  margin: 4px 0 2px;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--dp-text3);
}
.dp-version-diff {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--dp-border);
  border-radius: 10px;
  background: var(--dp-layer2);
}
.dp-diff-title { margin: 0 0 2px; font-size: 11.5px; font-weight: 600; }
.dp-diff-items { margin: 0; padding-inline-start: 16px; font-size: 11.5px; color: var(--dp-text2); }
.dp-diff-item { overflow-wrap: anywhere; }
.dp-diff-same { margin: 0; font-size: 11.5px; color: var(--dp-text3); }
.dp-version-restore { align-self: flex-start; height: auto; min-height: 26px; padding: 4px 10px; }
.dp-version-comments { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.dp-version-comment {
  padding: 6px 8px;
  border: 1px solid var(--dp-border);
  border-radius: 8px;
  background: var(--dp-layer);
}
.dp-version-comment.is-resolved { border-left: 2px solid var(--dp-success); }
.dp-version-comment-head { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.dp-version-comment-head code { font-size: 10.5px; color: var(--dp-text3); overflow-wrap: anywhere; }
.dp-version-comment-index {
  flex: none;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: var(--dp-layer2);
  color: var(--dp-text2);
  font-size: 10px;
  line-height: 18px;
  text-align: center;
}
.dp-version-comment-note { margin: 4px 0 0; font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
.dp-version-comment-meta { margin: 2px 0 0; font-size: 10.5px; color: var(--dp-text3); }
.dp-version-reopen { margin-left: auto; }
.dp-version-notes { display: flex; flex-direction: column; gap: 6px; }
.dp-version-readonly { margin: 4px 0 0; font-size: 11px; color: var(--dp-text3); }
.dp-version-error { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 12px; font-size: 12px; color: var(--dp-text2); }
.dp-version-error p { margin: 0; }

/* ---- Annotated evidence dialog -------------------------------------------- */
.dp-evidence-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(8, 10, 14, 0.56);
}
.dp-evidence-dialog {
  display: flex;
  flex-direction: column;
  width: min(720px, 100%);
  max-height: 92%;
  overflow: auto;
  border: 1px solid var(--dp-border2);
  border-radius: 12px;
  background: var(--dp-layer);
  color: var(--dp-text);
  box-shadow: 0 18px 56px rgba(0, 0, 0, 0.32);
}
.dp-evidence-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--dp-border);
  flex: none;
}
.dp-evidence-title { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; font-size: 12.5px; }
.dp-evidence-head .dp-icon-btn { margin-left: auto; }
.dp-evidence-body { display: flex; flex-direction: column; gap: 6px; padding: 10px; min-height: 0; }
.dp-evidence-image {
  display: block;
  max-width: 100%;
  max-height: 58vh;
  margin: 0 auto;
  object-fit: contain;
  border: 1px solid var(--dp-border2);
  border-radius: 8px;
  background: var(--dp-layer2);
}
.dp-evidence-meta { margin: 0; font-size: 11px; color: var(--dp-text2); overflow-wrap: anywhere; }
.dp-evidence-note { margin: 0; font-size: 11px; color: var(--dp-text3); line-height: 1.5; }
.dp-evidence-message { margin: 0; font-size: 11.5px; color: var(--dp-warn); }
.dp-evidence-foot {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 10px 10px;
  border-top: 1px solid var(--dp-border);
  flex: none;
}
.dp-evidence-foot .dp-secondary { display: inline-flex; align-items: center; gap: 4px; }
.dp-evidence-spacer { flex: 1 1 auto; }

/* ---- Responsive pane/card layout ----------------------------------------- */
@container (min-width: 860px) {
  .dp-root > .dp-sheet {
    top: 0;
    right: 0;
    bottom: 0;
    left: auto;
    width: 360px;
    height: auto;
    max-height: none;
    border-top: 0;
    border-left: 1px solid var(--dp-border2);
    border-radius: 0;
    box-shadow: -8px 0 28px rgba(0, 0, 0, 0.12);
  }
  .dp-root:has(.dp-read-error) > .dp-sheet { position: absolute; }
  .dp-root[data-dp-panel] .dp-dock-wrap { bottom: 10px; left: calc((100% - 360px) / 2); }
}
@container (max-width: 620px) {
  .dp-surface-label { display: none; }
  .dp-dock-label { display: none; }
  .dp-dock-btn { padding: 0 8px; }
  .dp-root .dp-surface-btn { padding: 0 5px; }
  .dp-header-context { display: none; }
  .dp-state-counts { display: none; }
  .dp-note-empty { display: none; }
  .dp-note-snippet { max-width: 180px; }
  .dp-mode-btn { padding: 0 6px; }
}
@container (max-width: 560px) {
  /* Tweak studio becomes a bottom sheet on narrow panes/cards. */
  .dp-tweaks {
    left: 8px;
    right: 8px;
    bottom: 8px;
    width: auto;
    max-height: 74%;
    border-radius: 14px;
  }
  .dp-tweaks .dp-sheet-head { border-radius: 14px 14px 0 0; }
  .dp-tweak-studio-head .dp-sheet-title { flex: 1 1 auto; }
  .dp-tokens {
    left: 8px;
    right: 8px;
    bottom: 8px;
    width: auto;
    max-height: 76%;
    border-radius: 14px;
  }
  .dp-tokens .dp-sheet-head { border-radius: 14px 14px 0 0; }
}
@container (max-width: 460px) {
  .dp-sync-label { display: none; }
  .dp-header-title { max-width: 42%; }
  .dp-evidence-foot { gap: 4px; }
  .dp-evidence-foot .dp-secondary { padding: 0 7px; }
}
@media (prefers-reduced-motion: reduce) {
  .dp-spinner, .dp-state-dot, .dp-pulse-dot { animation: none; }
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
