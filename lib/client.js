// dsh-plugin-design-preview: browser half. Built from src/client; do not edit.
window.__ModuleLoader__.load({
	id: "dsh-plugin-design-preview",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		"use strict";
		var __defProp = Object.defineProperty;
		var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
		var __getOwnPropNames = Object.getOwnPropertyNames;
		var __hasOwnProp = Object.prototype.hasOwnProperty;
		var __export = (target, all) => {
		  for (var name in all)
		    __defProp(target, name, { get: all[name], enumerable: true });
		};
		var __copyProps = (to, from, except, desc) => {
		  if (from && typeof from === "object" || typeof from === "function") {
		    for (let key of __getOwnPropNames(from))
		      if (!__hasOwnProp.call(to, key) && key !== except)
		        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
		  }
		  return to;
		};
		var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

		// src/client/index.tsx
		var index_exports = {};
		__export(index_exports, {
		  apply: () => apply,
		  inject: () => inject
		});
		module.exports = __toCommonJS(index_exports);

		// src/shared/address.ts
		var FILE_PREFIX = "dsh-resource://file/";
		function decodeSegment(segment) {
		  try {
		    return decodeURIComponent(segment);
		  } catch {
		    return segment;
		  }
		}
		function parseFileAddress(address) {
		  if (!address.startsWith(FILE_PREFIX)) return void 0;
		  const rest = address.slice(FILE_PREFIX.length);
		  const segments = rest.split("/");
		  if (segments[0] !== "session" || segments.length < 3) return void 0;
		  const sessionId = decodeSegment(segments[1] ?? "");
		  if (sessionId.length === 0) return void 0;
		  const path = segments.slice(2).map(decodeSegment).join("/");
		  if (path.length === 0) return void 0;
		  return { sessionId, path, address };
		}
		function encodeSegment(segment) {
		  return encodeURIComponent(segment).replace(/%3A/gi, ":");
		}
		function fileAddressOf(sessionId, path) {
		  return `${FILE_PREFIX}session/${encodeSegment(sessionId)}/${path.split("/").map(encodeSegment).join("/")}`;
		}
		function addressBasename(address) {
		  const clean = address.split(/[?#]/, 1)[0] ?? address;
		  const slash = clean.lastIndexOf("/");
		  return decodeSegment(clean.slice(slash + 1));
		}
		function isHtmlFileAddress(address) {
		  const ref = parseFileAddress(address);
		  return ref !== void 0 && /\.html?$/i.test(ref.path);
		}
		function revisionOf(text) {
		  let hash = 2166136261;
		  for (let index = 0; index < text.length; index += 1) {
		    hash ^= text.charCodeAt(index);
		    hash = Math.imul(hash, 16777619);
		  }
		  return (hash >>> 0).toString(36);
		}
		function commentKeyOf(absolutePath, address, revision) {
		  const base = absolutePath !== void 0 && absolutePath.length > 0 ? `abs:${absolutePath}` : `addr:${address}`;
		  return revision !== void 0 && revision.length > 0 ? `${base}#${revision}` : base;
		}

		// src/shared/constants.ts
		var PACKAGE_NAME = "dsh-plugin-design-preview";
		var DESIGN_KIND = "design-preview";
		var COMMENT_STORAGE_PREFIX = "dsh.designPreview.comments:";
		var WIDGET_STORAGE_PREFIX = "dsh.designPreview.widget:";
		var LANGUAGE_STORAGE_KEY = "dsh.designPreview.language";
		var MAX_COMMENTS = 200;
		var HELLO_RETRY_MS = 250;
		var HELLO_MAX_ATTEMPTS = 40;
		var BRIDGE_TIMEOUT_MS = HELLO_RETRY_MS * HELLO_MAX_ATTEMPTS;
		var MAX_CAPTURED_CONTROLS = 96;
		var MAX_WIDGET_STATE_LENGTH = 16 * 1024;

		// src/client/DesignCard.tsx
		var import_react8 = require("react");

		// src/client/DesignSurface.tsx
		var import_react6 = require("react");

		// src/client/csp.ts
		var SCRIPT_SOURCES = [
		  "'unsafe-inline'",
		  "'unsafe-eval'",
		  "https://cdn.tailwindcss.com",
		  "https://cdn.jsdelivr.net",
		  "https://unpkg.com",
		  "https://esm.sh"
		];
		var STYLE_SOURCES = [
		  "'unsafe-inline'",
		  "https://fonts.googleapis.com",
		  "https://cdn.jsdelivr.net",
		  "https://unpkg.com"
		];
		var DESIGN_CSP = [
		  "default-src 'none'",
		  `script-src ${SCRIPT_SOURCES.join(" ")}`,
		  `style-src ${STYLE_SOURCES.join(" ")}`,
		  "font-src https://fonts.gstatic.com data:",
		  "img-src data: blob: https:",
		  "media-src data: blob: https:",
		  "connect-src 'none'",
		  "frame-src 'none'",
		  "form-action 'none'",
		  "base-uri 'none'"
		].join("; ");

		// src/client/frame-doc.ts
		var FULL_DOCUMENT = /<!doctype\s+html|<html[\s>]/i;
		function isFullDocument(html) {
		  return FULL_DOCUMENT.test(html);
		}
		function escapeJsonForScript(value) {
		  return JSON.stringify(value ?? null).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
		}
		function escapeCloseTag(source) {
		  return source.replace(/<\/script/gi, "<\\/script");
		}
		function escapeAttribute(value) {
		  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
		}
		function payloadScript(payload) {
		  return `<script>window.__DSH_DESIGN_PAYLOAD__=${escapeJsonForScript(payload)};<\/script>`;
		}
		function bridgeScript(bridgeCode) {
		  return `<script>${escapeCloseTag(bridgeCode)}<\/script>`;
		}
		function buildFrameDocument(input) {
		  const { html, bridgeCode, payload, scheme, csp } = input;
		  const meta = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${escapeAttribute(csp)}"><meta name="color-scheme" content="${scheme}"><style>:root{color-scheme:${scheme}}</style>` + payloadScript(payload) + bridgeScript(bridgeCode);
		  if (!isFullDocument(html)) {
		    return `<!doctype html><html><head>${meta}</head><body>${html}</body></html>`;
		  }
		  const parsed = new DOMParser().parseFromString(html, "text/html");
		  for (const existing of Array.from(parsed.querySelectorAll("meta[http-equiv]"))) {
		    if ((existing.getAttribute("http-equiv") ?? "").toLowerCase() === "content-security-policy") existing.remove();
		  }
		  const head = parsed.head ?? parsed.documentElement;
		  const holder = parsed.createElement("div");
		  holder.innerHTML = meta;
		  const nodes = Array.from(holder.childNodes);
		  const first = head.firstChild;
		  for (const node of nodes) head.insertBefore(node, first);
		  return `<!doctype html>${parsed.documentElement.outerHTML}`;
		}

		// src/shared/types.ts
		var DEVICE_PRESETS = [
		  { id: "fill", width: 0, height: 0 },
		  { id: "mobile", width: 390, height: 844 },
		  { id: "tablet", width: 768, height: 1024 },
		  { id: "desktop", width: 1280, height: 800 }
		];

		// src/shared/protocol.ts
		var PROTOCOL_VERSION = 1;
		var MAX_TEXT = 2e5;
		var MAX_ARRAY = 2e3;
		function isRecord(value) {
		  return typeof value === "object" && value !== null && !Array.isArray(value);
		}
		function isString(value, max = MAX_TEXT) {
		  return typeof value === "string" && value.length <= max;
		}
		function isFiniteNumber(value) {
		  return typeof value === "number" && Number.isFinite(value);
		}
		function isRect(value) {
		  return isRecord(value) && isFiniteNumber(value["x"]) && isFiniteNumber(value["y"]) && isFiniteNumber(value["w"]) && isFiniteNumber(value["h"]);
		}
		function isSnapshot(value) {
		  if (!isRecord(value)) return false;
		  const styles = value["styles"];
		  if (!isRecord(styles)) return false;
		  const entries2 = Object.entries(styles);
		  if (entries2.length > 64) return false;
		  if (!entries2.every(([key, style]) => key.length <= 80 && isString(style, 2e3))) return false;
		  const classes = value["classes"];
		  return isString(value["tag"], 80) && isString(value["text"], 2e3) && (value["textFingerprint"] === void 0 || isString(value["textFingerprint"], 40)) && (value["anchor"] === void 0 || isString(value["anchor"], 240)) && (value["accessibleName"] === void 0 || isString(value["accessibleName"], 200)) && Array.isArray(classes) && classes.length <= 64 && classes.every((item) => isString(item, 200));
		}
		function isWidgetState(value) {
		  if (value === null) return true;
		  if (!isRecord(value)) return false;
		  try {
		    return JSON.stringify(value).length <= MAX_WIDGET_STATE_LENGTH;
		  } catch {
		    return false;
		  }
		}
		function isCommentInteraction(value) {
		  if (!isRecord(value) || !isWidgetState(value["widgetState"])) return false;
		  const controls = value["controls"];
		  return Array.isArray(controls) && controls.length <= MAX_CAPTURED_CONTROLS && controls.every(
		    (control) => isRecord(control) && isString(control["groupId"], 120) && isString(control["controlId"], 120) && (control["bindingKey"] === void 0 || isString(control["bindingKey"], 1200)) && isString(control["label"], 200) && (isFiniteNumber(control["value"]) || isString(control["value"], 200) || typeof control["value"] === "boolean") && (control["unit"] === void 0 || isString(control["unit"], 24))
		  );
		}
		function isTweakControl(value) {
		  if (!isRecord(value)) return false;
		  const kind = value["kind"];
		  if (!isString(value["id"], 120) || !isString(value["label"], 200)) return false;
		  if (kind === "slider") {
		    return isFiniteNumber(value["value"]) && isFiniteNumber(value["min"]) && isFiniteNumber(value["max"]) && isFiniteNumber(value["step"]) && (value["unit"] === void 0 || isString(value["unit"], 24));
		  }
		  if (kind === "color") return isString(value["value"], 80);
		  if (kind === "toggle") return typeof value["value"] === "boolean";
		  if (kind === "select") {
		    const options = value["options"];
		    return isString(value["value"], 200) && Array.isArray(options) && options.length <= 64 && options.every((option) => isRecord(option) && isString(option["label"], 200) && isString(option["value"], 200));
		  }
		  return false;
		}
		function isFrameMessage(value) {
		  if (!isRecord(value) || value["v"] !== PROTOCOL_VERSION) return false;
		  switch (value["type"]) {
		    case "hello":
		      return true;
		    case "ready": {
		      const capabilities = value["capabilities"];
		      return isRecord(capabilities) && typeof capabilities["tweaks"] === "boolean" && typeof capabilities["carousel"] === "boolean";
		    }
		    case "pick":
		      return isString(value["selector"]) && isSnapshot(value["snapshot"]) && isRect(value["rect"]) && (value["variant"] === void 0 || isString(value["variant"], 200)) && (value["interaction"] === void 0 || isCommentInteraction(value["interaction"]));
		    case "escape":
		      return true;
		    case "tweaks": {
		      const groups = value["groups"];
		      return Array.isArray(groups) && groups.length <= 32 && groups.every(
		        (group) => isRecord(group) && isString(group["id"], 120) && isString(group["label"], 200) && typeof group["visible"] === "boolean" && Array.isArray(group["controls"]) && group["controls"].length <= 24 && group["controls"].every(isTweakControl)
		      );
		    }
		    case "variant": {
		      const variant = value["variant"];
		      return isRecord(variant) && Number.isInteger(variant["count"]) && Number.isInteger(variant["index"]) && isString(variant["name"], 200);
		    }
		    case "relative-assets": {
		      const samples = value["samples"];
		      return Number.isInteger(value["count"]) && Array.isArray(samples) && samples.length <= 8 && samples.every((sample) => isString(sample, 300));
		    }
		    case "error":
		      return isString(value["message"], 4e3);
		    case "follow-up":
		      return isString(value["prompt"], 2e4);
		    case "open-external":
		      return isString(value["href"], 2e3);
		    case "widget-state":
		      return isWidgetState(value["state"]);
		    case "resolved": {
		      const results = value["results"];
		      return Array.isArray(results) && results.length <= MAX_ARRAY && results.every(
		        (result) => isRecord(result) && isString(result["id"], 200) && typeof result["ok"] === "boolean" && (result["rect"] === void 0 || isRect(result["rect"]))
		      );
		    }
		    default:
		      return false;
		  }
		}

		// src/client/comments.ts
		var entries = /* @__PURE__ */ new Map();
		var ITEM_STORAGE_PREFIX = "dsh.designPreview.comment:";
		function isComment(value) {
		  if (typeof value !== "object" || value === null) return false;
		  const record = value;
		  return typeof record["id"] === "string" && record["kind"] === "element" && typeof record["selector"] === "string" && typeof record["note"] === "string" && typeof record["createdAt"] === "number" && isSnapshot(record["snapshot"]) && (record["view"] === void 0 || isCommentView(record["view"])) && (record["interaction"] === void 0 || isCommentInteraction(record["interaction"]));
		}
		function isCommentView(value) {
		  if (typeof value !== "object" || value === null) return false;
		  const { device, width, height, scale, fit, scheme, variant } = value;
		  return DEVICE_PRESETS.some((preset) => preset.id === device) && typeof width === "number" && Number.isInteger(width) && width >= 0 && typeof height === "number" && Number.isInteger(height) && height >= 0 && typeof scale === "number" && scale >= 0.25 && scale <= 2 && typeof fit === "boolean" && (scheme === "light" || scheme === "dark") && (variant === void 0 || typeof variant === "string" && variant.length <= 200);
		}
		function itemPrefix(key) {
		  return `${ITEM_STORAGE_PREFIX}${encodeURIComponent(key)}:`;
		}
		function parseJson(raw) {
		  try {
		    return raw === null ? void 0 : JSON.parse(raw);
		  } catch {
		    return void 0;
		  }
		}
		function loadComments(key, unsaved = /* @__PURE__ */ new Map(), previous = []) {
		  const byId = /* @__PURE__ */ new Map();
		  try {
		    const storage = window.localStorage;
		    const baseline = parseJson(storage.getItem(`${COMMENT_STORAGE_PREFIX}${key}`));
		    if (Array.isArray(baseline?.comments)) {
		      for (const comment of baseline.comments.filter(isComment).slice(0, MAX_COMMENTS)) {
		        byId.set(comment.id, comment);
		      }
		    }
		    const prefix = itemPrefix(key);
		    for (let index = 0; index < storage.length; index += 1) {
		      const item = storage.key(index);
		      if (!item?.startsWith(prefix)) continue;
		      let id;
		      try {
		        id = decodeURIComponent(item.slice(prefix.length));
		      } catch {
		        continue;
		      }
		      const value = parseJson(storage.getItem(item));
		      if (value === null) byId.delete(id);
		      if (isComment(value) && value.id === id) byId.set(id, value);
		    }
		  } catch {
		    byId.clear();
		    for (const comment of previous) byId.set(comment.id, comment);
		  }
		  for (const [id, value] of unsaved) {
		    if (value === null) byId.delete(id);
		    else byId.set(id, value);
		  }
		  return [...byId.values()].sort((left, right) => left.createdAt - right.createdAt || left.id.localeCompare(right.id)).slice(-MAX_COMMENTS);
		}
		function entryOf(key) {
		  let entry = entries.get(key);
		  if (!entry) {
		    entry = { comments: loadComments(key), listeners: /* @__PURE__ */ new Set(), unsaved: /* @__PURE__ */ new Map() };
		    entries.set(key, entry);
		  }
		  return entry;
		}
		function notify(entry) {
		  for (const listener of entry.listeners) listener();
		}
		function commentsSnapshot(key) {
		  return entryOf(key).comments;
		}
		function hasUnsavedComments(key) {
		  return entryOf(key).unsaved.size > 0;
		}
		function mergeArchivedComments(current2, archived) {
		  if (archived.length === 0 || current2.length >= MAX_COMMENTS) return current2;
		  const merged = [...current2];
		  const ids = new Set(current2.map((comment) => comment.id));
		  for (const comment of archived) {
		    if (merged.length >= MAX_COMMENTS) break;
		    if (ids.has(comment.id)) continue;
		    merged.push(comment);
		    ids.add(comment.id);
		  }
		  return merged;
		}
		function subscribeComments(key, listener) {
		  const entry = entryOf(key);
		  entry.listeners.add(listener);
		  return () => entry.listeners.delete(listener);
		}
		function setCommentsStore(key, action) {
		  const entry = entryOf(key);
		  const previous = new Map(entry.comments.map((comment) => [comment.id, comment]));
		  const next = (typeof action === "function" ? action(entry.comments) : action).slice(-MAX_COMMENTS);
		  const changes = /* @__PURE__ */ new Map();
		  for (const comment of next) {
		    if (comment !== previous.get(comment.id)) changes.set(comment.id, comment);
		    previous.delete(comment.id);
		  }
		  for (const id of previous.keys()) changes.set(id, null);
		  if (changes.size === 0) return;
		  for (const [id, value] of changes) entry.unsaved.set(id, value);
		  retrySavingComments(key);
		}
		function retrySavingComments(key) {
		  const entry = entryOf(key);
		  for (const [id, value] of entry.unsaved) {
		    try {
		      window.localStorage.setItem(`${itemPrefix(key)}${encodeURIComponent(id)}`, JSON.stringify(value));
		      entry.unsaved.delete(id);
		    } catch {
		    }
		  }
		  entry.comments = loadComments(key, entry.unsaved, entry.comments);
		  notify(entry);
		}
		if (typeof window !== "undefined") {
		  window.addEventListener("storage", (event) => {
		    if (event.storageArea && event.storageArea !== window.localStorage) return;
		    for (const [key, entry] of entries) {
		      if (event.key !== null && event.key !== `${COMMENT_STORAGE_PREFIX}${key}` && !event.key.startsWith(itemPrefix(key))) continue;
		      entry.comments = loadComments(key, entry.unsaved, entry.comments);
		      notify(entry);
		    }
		  });
		}

		// src/client/feedback.ts
		function controlValue(group, control) {
		  const label = control.label || control.id;
		  switch (control.kind) {
		    case "slider":
		      return `${label}=${control.value}${control.unit ?? ""}`;
		    case "color":
		      return `${label}=${control.value}`;
		    case "toggle":
		      return `${label}=${control.value ? "on" : "off"}`;
		    case "select":
		      return `${label}=${control.value}`;
		  }
		}
		function describeCommentView(t, view) {
		  const viewport = `${view.width}\xD7${view.height} (${Math.round(view.scale * 100)}%)`;
		  const theme = t(`theme.${view.scheme}`);
		  return view.variant ? `${viewport} \xB7 ${theme} \xB7 ${view.variant}` : `${viewport} \xB7 ${theme}`;
		}
		function formatCapturedControl(control) {
		  const value = typeof control.value === "boolean" ? control.value ? "on" : "off" : control.value;
		  return `${control.label}=${value}${control.unit ?? ""}`;
		}
		function buildFeedback(input) {
		  const { t, path, viewport, scheme, variant, tweaks, comments, resolution } = input;
		  const header = comments.length === 1 ? t("feedback.headerOne") : t("feedback.headerMany", { count: comments.length });
		  const lines = [header, "", `${t("feedback.file")}: \`${path}\``];
		  if (comments.some((comment) => comment.view === void 0)) {
		    lines.push(`${t("feedback.viewport")}: ${viewport}, ${t("feedback.theme")}: ${scheme}`);
		    if (variant && variant.count > 1) lines.push(`${t("feedback.variant")}: ${variant.name}`);
		  }
		  const visibleGroups = tweaks.filter((group) => group.visible && group.controls.length > 0);
		  if (visibleGroups.length > 0 && comments.some((comment) => comment.interaction === void 0)) {
		    const values = visibleGroups.flatMap((group) => group.controls.map((control) => controlValue(group, control)));
		    lines.push(`${t("feedback.controlsAtSend")}: ${values.join("; ")}`);
		  }
		  const settingsByComment = comments.map(
		    (comment) => (comment.interaction?.controls ?? []).map(formatCapturedControl).sort()
		  );
		  const settingsKeys = settingsByComment.map((settings) => settings.length > 0 ? JSON.stringify(settings) : null);
		  const occurrences = /* @__PURE__ */ new Map();
		  for (const key of settingsKeys) {
		    if (key !== null) occurrences.set(key, (occurrences.get(key) ?? 0) + 1);
		  }
		  const sharedSettings = /* @__PURE__ */ new Map();
		  for (const [index, key] of settingsKeys.entries()) {
		    if (key === null || (occurrences.get(key) ?? 0) < 2 || sharedSettings.has(key)) continue;
		    const label = t("feedback.controlSet", { number: sharedSettings.size + 1 });
		    sharedSettings.set(key, label);
		    lines.push(`${t("feedback.capturedControls")} (${label}): ${settingsByComment[index].join("; ")}`);
		  }
		  lines.push("");
		  comments.forEach((comment, index) => {
		    const stale = resolution[comment.id] === false;
		    const name = comment.snapshot.accessibleName || comment.snapshot.text;
		    const label = name ? ` ("${name}")` : "";
		    lines.push(`${index + 1}. \`${comment.selector}\`${label}${stale ? " \u26A0" : ""}`);
		    if (comment.view) lines.push(`   - ${t("feedback.commentView")}: ${describeCommentView(t, comment.view)}`);
		    const settingsKey = settingsKeys[index];
		    if (settingsKey != null) {
		      const settings = sharedSettings.get(settingsKey) ?? settingsByComment[index].join("; ");
		      lines.push(`   - ${t("feedback.capturedControls")}: ${settings}`);
		    }
		    lines.push(`   - ${t("feedback.comment")}: ${comment.note.trim().length > 0 ? comment.note.trim() : t("feedback.noNote")}`);
		    const styles = Object.entries(comment.snapshot.styles).slice(0, 6).map(([key, value]) => `${key}=${value}`).join("; ");
		    if (styles.length > 0) lines.push(`   - ${t("feedback.styles")}: ${styles}`);
		    lines.push("");
		  });
		  return lines.join("\n").trim();
		}

		// virtual-bridge:bridge
		var BRIDGE_CODE = '"use strict";\n(() => {\n  // src/client/csp.ts\n  var SCRIPT_SOURCES = [\n    "\'unsafe-inline\'",\n    "\'unsafe-eval\'",\n    "https://cdn.tailwindcss.com",\n    "https://cdn.jsdelivr.net",\n    "https://unpkg.com",\n    "https://esm.sh"\n  ];\n  var STYLE_SOURCES = [\n    "\'unsafe-inline\'",\n    "https://fonts.googleapis.com",\n    "https://cdn.jsdelivr.net",\n    "https://unpkg.com"\n  ];\n  var DESIGN_CSP = [\n    "default-src \'none\'",\n    `script-src ${SCRIPT_SOURCES.join(" ")}`,\n    `style-src ${STYLE_SOURCES.join(" ")}`,\n    "font-src https://fonts.gstatic.com data:",\n    "img-src data: blob: https:",\n    "media-src data: blob: https:",\n    "connect-src \'none\'",\n    "frame-src \'none\'",\n    "form-action \'none\'",\n    "base-uri \'none\'"\n  ].join("; ");\n  function isRelativeAssetUrl(url) {\n    const trimmed = url.trim();\n    if (trimmed.length === 0) return false;\n    if (trimmed.startsWith("#")) return false;\n    return !/^(?:[a-z][a-z0-9+.-]*:|\\/\\/)/i.test(trimmed);\n  }\n\n  // src/shared/constants.ts\n  var HELLO_RETRY_MS = 250;\n  var HELLO_MAX_ATTEMPTS = 40;\n  var BRIDGE_TIMEOUT_MS = HELLO_RETRY_MS * HELLO_MAX_ATTEMPTS;\n  var MAX_CAPTURED_CONTROLS = 96;\n  var MAX_WIDGET_STATE_LENGTH = 16 * 1024;\n\n  // src/shared/protocol.ts\n  var PROTOCOL_VERSION = 1;\n  var MAX_TEXT = 2e5;\n  var MAX_ARRAY = 2e3;\n  function isRecord(value) {\n    return typeof value === "object" && value !== null && !Array.isArray(value);\n  }\n  function isString(value, max = MAX_TEXT) {\n    return typeof value === "string" && value.length <= max;\n  }\n  function isPinTarget(value) {\n    return isRecord(value) && isString(value["id"], 200) && isString(value["selector"], 4e3) && (value["snapshot"] === void 0 || isSnapshot(value["snapshot"])) && (value["variant"] === void 0 || isString(value["variant"], 200));\n  }\n  function isFiniteNumber(value) {\n    return typeof value === "number" && Number.isFinite(value);\n  }\n  function isSnapshot(value) {\n    if (!isRecord(value)) return false;\n    const styles = value["styles"];\n    if (!isRecord(styles)) return false;\n    const entries = Object.entries(styles);\n    if (entries.length > 64) return false;\n    if (!entries.every(([key, style]) => key.length <= 80 && isString(style, 2e3))) return false;\n    const classes = value["classes"];\n    return isString(value["tag"], 80) && isString(value["text"], 2e3) && (value["textFingerprint"] === void 0 || isString(value["textFingerprint"], 40)) && (value["anchor"] === void 0 || isString(value["anchor"], 240)) && (value["accessibleName"] === void 0 || isString(value["accessibleName"], 200)) && Array.isArray(classes) && classes.length <= 64 && classes.every((item) => isString(item, 200));\n  }\n  function isWidgetState(value) {\n    if (value === null) return true;\n    if (!isRecord(value)) return false;\n    try {\n      return JSON.stringify(value).length <= MAX_WIDGET_STATE_LENGTH;\n    } catch {\n      return false;\n    }\n  }\n  function isCommentInteraction(value) {\n    if (!isRecord(value) || !isWidgetState(value["widgetState"])) return false;\n    const controls = value["controls"];\n    return Array.isArray(controls) && controls.length <= MAX_CAPTURED_CONTROLS && controls.every(\n      (control) => isRecord(control) && isString(control["groupId"], 120) && isString(control["controlId"], 120) && (control["bindingKey"] === void 0 || isString(control["bindingKey"], 1200)) && isString(control["label"], 200) && (isFiniteNumber(control["value"]) || isString(control["value"], 200) || typeof control["value"] === "boolean") && (control["unit"] === void 0 || isString(control["unit"], 24))\n    );\n  }\n  function isHostMessage(value) {\n    if (!isRecord(value) || value["v"] !== PROTOCOL_VERSION) return false;\n    switch (value["type"]) {\n      case "mode":\n        return value["mode"] === "browse" || value["mode"] === "annotate";\n      case "theme":\n        return value["scheme"] === "light" || value["scheme"] === "dark";\n      case "comments": {\n        const comments = value["comments"];\n        return Array.isArray(comments) && comments.length <= MAX_ARRAY && comments.every(isPinTarget);\n      }\n      case "scroll-to":\n        return isString(value["id"], 200) && (value["interaction"] === void 0 || isCommentInteraction(value["interaction"]));\n      case "return-to-preview":\n        return true;\n      case "flash":\n        return isString(value["selector"], 4e3);\n      case "tweak-set": {\n        const field = value["value"];\n        return isString(value["groupId"], 120) && isString(value["controlId"], 120) && (typeof field === "number" || typeof field === "string" || typeof field === "boolean");\n      }\n      case "tweak-reset":\n        return isString(value["groupId"], 120);\n      case "language":\n        return value["language"] === "zh" || value["language"] === "en";\n      default:\n        return false;\n    }\n  }\n  function isInitMessage(value) {\n    if (!isRecord(value) || value["v"] !== PROTOCOL_VERSION || value["type"] !== "init") return false;\n    return (value["scheme"] === "light" || value["scheme"] === "dark") && (value["language"] === "zh" || value["language"] === "en") && (value["mode"] === "browse" || value["mode"] === "annotate") && Array.isArray(value["comments"]) && value["comments"].length <= MAX_ARRAY && value["comments"].every(isPinTarget);\n  }\n\n  // src/shared/address.ts\n  function revisionOf(text) {\n    let hash = 2166136261;\n    for (let index = 0; index < text.length; index += 1) {\n      hash ^= text.charCodeAt(index);\n      hash = Math.imul(hash, 16777619);\n    }\n    return (hash >>> 0).toString(36);\n  }\n\n  // src/client/bridge/selector.ts\n  var TEXT_PREVIEW_LENGTH = 80;\n  var STYLE_KEYS = [\n    "display",\n    "position",\n    "width",\n    "height",\n    "padding",\n    "margin",\n    "font-size",\n    "font-weight",\n    "line-height",\n    "color",\n    "background-color",\n    "border",\n    "border-radius",\n    "gap",\n    "flex-direction"\n  ];\n  function unique(selector) {\n    try {\n      return document.querySelectorAll(selector).length === 1;\n    } catch {\n      return false;\n    }\n  }\n  function escapeIdent(value) {\n    try {\n      return CSS.escape(value);\n    } catch {\n      return value.replace(/[^a-zA-Z0-9_-]/g, (character) => `\\\\${character}`);\n    }\n  }\n  function classSelector(element) {\n    const classes = Array.from(element.classList).filter((name) => /^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(name));\n    if (classes.length === 0) return void 0;\n    const tag = element.tagName.toLowerCase();\n    const whole = `.${classes.map(escapeIdent).join(".")}`;\n    if (unique(whole)) return whole;\n    const tagged = `${tag}${whole}`;\n    return unique(tagged) ? tagged : void 0;\n  }\n  function testIdSelector(element) {\n    for (const attribute of ["data-testid", "data-test-id", "data-test"]) {\n      const value = element.getAttribute(attribute);\n      if (value) return `[${attribute}="${value.replace(/["\\\\]/g, "\\\\$&")}"]`;\n    }\n    return void 0;\n  }\n  function stableSelector(element) {\n    const id = element.getAttribute("id");\n    const idSelector = id ? `[id="${id.replace(/["\\\\]/g, "\\\\$&")}"]` : void 0;\n    if (idSelector && idSelector.length <= 240 && unique(idSelector)) return idSelector;\n    const testId = testIdSelector(element);\n    if (testId && testId.length <= 240 && unique(testId)) return testId;\n    return void 0;\n  }\n  function fingerprint(text) {\n    return `${text.length}:${revisionOf(text)}`;\n  }\n  function cleanText(value) {\n    return (value ?? "").replace(/\\s+/g, " ").trim();\n  }\n  function accessibleNameOf(element) {\n    const labelledBy = element.getAttribute("aria-labelledby")?.trim().split(/\\s+/) ?? [];\n    const references = cleanText(labelledBy.map((id) => element.ownerDocument.getElementById(id)?.textContent ?? "").join(" "));\n    const label = "labels" in element ? Array.from(element.labels ?? []).map((item) => cleanText(item.textContent)).join(" ") : "";\n    return references || cleanText(element.getAttribute("aria-label")) || label || cleanText(element.getAttribute("alt")) || cleanText(element.getAttribute("title"));\n  }\n  function segment(element) {\n    const tag = element.tagName.toLowerCase();\n    const parent = element.parentElement;\n    if (!parent) return tag;\n    const sameTag = Array.from(parent.children).filter((child) => child.tagName === element.tagName);\n    if (sameTag.length <= 1) return tag;\n    return `${tag}:nth-of-type(${sameTag.indexOf(element) + 1})`;\n  }\n  function selectorFor(element) {\n    const id = element.getAttribute("id");\n    if (id && /^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(id)) {\n      const candidate = `#${escapeIdent(id)}`;\n      if (unique(candidate)) return candidate;\n    }\n    const testId = testIdSelector(element);\n    if (testId && unique(testId)) return testId;\n    const byClass = classSelector(element);\n    if (byClass) return byClass;\n    const parts = [];\n    let current = element;\n    while (current && current !== document.body && current !== document.documentElement) {\n      const anchored = current.getAttribute("id");\n      if (anchored && /^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(anchored)) {\n        const candidate = `#${escapeIdent(anchored)}`;\n        if (unique(candidate)) {\n          parts.unshift(candidate);\n          break;\n        }\n      }\n      const testIdOfCurrent = testIdSelector(current);\n      if (testIdOfCurrent && unique(testIdOfCurrent)) {\n        parts.unshift(testIdOfCurrent);\n        break;\n      }\n      parts.unshift(segment(current));\n      current = current.parentElement;\n    }\n    const path = parts.join(" > ");\n    if (path.length > 0 && unique(path)) return path;\n    return parts.length > 0 ? `body > ${path}` : "body";\n  }\n  function snapshotFor(element) {\n    const computed = window.getComputedStyle(element);\n    const styles = {};\n    for (const key of STYLE_KEYS) {\n      const value = computed.getPropertyValue(key).trim();\n      if (value.length > 0) styles[key] = value.length > 120 ? `${value.slice(0, 117)}\\u2026` : value;\n    }\n    const text = cleanText(element.textContent);\n    const anchor = stableSelector(element);\n    const accessibleName = accessibleNameOf(element);\n    return {\n      tag: element.tagName.toLowerCase(),\n      text: text.slice(0, TEXT_PREVIEW_LENGTH),\n      ...text.length > TEXT_PREVIEW_LENGTH ? { textFingerprint: fingerprint(text) } : {},\n      ...anchor ? { anchor } : {},\n      ...accessibleName.length > 0 && accessibleName.length <= 200 ? { accessibleName } : {},\n      classes: Array.from(element.classList).slice(0, 12),\n      styles\n    };\n  }\n  function resolveElement(selector, snapshot) {\n    const findUnique = (value) => {\n      try {\n        const matches = document.querySelectorAll(value);\n        return matches.length === 1 ? matches[0] : void 0;\n      } catch {\n        return void 0;\n      }\n    };\n    const direct = findUnique(selector);\n    if (!snapshot) return direct;\n    const sameTag = (element) => element?.tagName.toLowerCase() === snapshot.tag;\n    const anchored = snapshot.anchor ? findUnique(snapshot.anchor) : void 0;\n    if (sameTag(anchored)) return anchored;\n    if (sameTag(direct) && !snapshot.anchor) {\n      const legacyAnchor = stableSelector(direct);\n      const id = direct.getAttribute("id");\n      if (legacyAnchor && (selector === legacyAnchor || id && selector === `#${escapeIdent(id)}`)) return direct;\n    }\n    const candidates = Array.from(document.getElementsByTagName(snapshot.tag)).filter((candidate) => !candidate.closest("[data-variant][hidden]"));\n    if (snapshot.accessibleName || snapshot.text) {\n      const legacySummary = !snapshot.textFingerprint && snapshot.text.length === TEXT_PREVIEW_LENGTH;\n      const matches = candidates.filter((candidate) => {\n        if (snapshot.accessibleName) return accessibleNameOf(candidate) === snapshot.accessibleName;\n        const text = cleanText(candidate.textContent);\n        if (snapshot.textFingerprint) {\n          return text.startsWith(snapshot.text) && fingerprint(text) === snapshot.textFingerprint;\n        }\n        return legacySummary ? text.startsWith(snapshot.text) : text === snapshot.text;\n      });\n      if (legacySummary && !snapshot.accessibleName) return matches.length === 1 && matches[0] === direct ? direct : void 0;\n      if (matches.length === 1) return matches[0];\n      if (snapshot.classes.length > 0) {\n        const byClass2 = matches.filter((candidate) => snapshot.classes.every((name) => candidate.classList.contains(name)));\n        if (byClass2.length === 1) return byClass2[0];\n      }\n      return void 0;\n    }\n    if (!sameTag(direct) || snapshot.classes.length === 0) return void 0;\n    const byClass = candidates.filter((candidate) => snapshot.classes.every((name) => candidate.classList.contains(name)));\n    return byClass.length === 1 && byClass[0] === direct ? direct : void 0;\n  }\n  function rectOf(element) {\n    const rect = element.getBoundingClientRect();\n    return { x: rect.x, y: rect.y, w: rect.width, h: rect.height };\n  }\n\n  // src/client/bridge/annotate.ts\n  function isOwnUi(element) {\n    if (!element) return true;\n    return element.closest("[data-dsh-design-overlay], [data-dsh-design-carousel]") !== null;\n  }\n  function describe(element) {\n    const tag = element.tagName.toLowerCase();\n    const id = element.getAttribute("id");\n    const classes = Array.from(element.classList).slice(0, 2);\n    return `${tag}${id ? `#${id}` : ""}${classes.length > 0 ? `.${classes.join(".")}` : ""}`;\n  }\n  function createAnnotation({ overlay: overlay2, post }) {\n    let active = "browse";\n    let hoverFrame = 0;\n    let lastTarget = null;\n    const setMode = (mode) => {\n      active = mode;\n      lastTarget = null;\n      window.cancelAnimationFrame(hoverFrame);\n      overlay2.outline(null);\n      document.documentElement.style.cursor = mode === "annotate" ? "crosshair" : "";\n    };\n    const hit = (clientX, clientY) => {\n      const element = document.elementFromPoint(clientX, clientY);\n      return isOwnUi(element) ? null : element;\n    };\n    const onPointerMove = (event) => {\n      if (active !== "annotate") return;\n      const target = hit(event.clientX, event.clientY);\n      if (target === lastTarget) return;\n      lastTarget = target;\n      window.cancelAnimationFrame(hoverFrame);\n      hoverFrame = window.requestAnimationFrame(() => {\n        if (!target) {\n          overlay2.outline(null);\n          return;\n        }\n        overlay2.outline(rectOf(target), describe(target));\n      });\n    };\n    const onPointerDown = (event) => {\n      if (active !== "annotate") return;\n      const target = hit(event.clientX, event.clientY);\n      if (!target) return;\n      event.preventDefault();\n      event.stopImmediatePropagation();\n    };\n    const onClick = (event) => {\n      if (active !== "annotate") return;\n      const target = hit(event.clientX, event.clientY);\n      if (!target) return;\n      event.preventDefault();\n      event.stopImmediatePropagation();\n      const rect = rectOf(target);\n      overlay2.flash(rect);\n      post({\n        v: 1,\n        type: "pick",\n        selector: selectorFor(target),\n        snapshot: snapshotFor(target),\n        rect\n      });\n    };\n    const onKeyDown = (event) => {\n      if (active !== "annotate" || event.key !== "Escape") return;\n      event.preventDefault();\n      event.stopImmediatePropagation();\n      setMode("browse");\n      post({ v: 1, type: "escape" });\n    };\n    const onScroll = () => {\n      lastTarget = null;\n      overlay2.outline(null);\n    };\n    window.addEventListener("pointermove", onPointerMove, { capture: true, passive: true });\n    window.addEventListener("pointerdown", onPointerDown, true);\n    window.addEventListener("click", onClick, true);\n    window.addEventListener("keydown", onKeyDown, true);\n    window.addEventListener("scroll", onScroll, { capture: true, passive: true });\n    window.addEventListener("resize", onScroll, { passive: true });\n    return {\n      setMode,\n      mode: () => active,\n      destroy() {\n        window.removeEventListener("pointermove", onPointerMove, true);\n        window.removeEventListener("pointerdown", onPointerDown, true);\n        window.removeEventListener("click", onClick, true);\n        window.removeEventListener("keydown", onKeyDown, true);\n        window.removeEventListener("scroll", onScroll, true);\n        window.removeEventListener("resize", onScroll);\n        window.cancelAnimationFrame(hoverFrame);\n      }\n    };\n  }\n\n  // src/client/bridge/labels.ts\n  var LABELS = {\n    zh: {\n      previous: "\\u4E0A\\u4E00\\u4E2A\\u53D8\\u4F53",\n      next: "\\u4E0B\\u4E00\\u4E2A\\u53D8\\u4F53",\n      variants: "\\u53D8\\u4F53",\n      designVariants: "\\u8BBE\\u8BA1\\u53D8\\u4F53",\n      design: "\\u8BBE\\u8BA1"\n    },\n    en: {\n      previous: "Previous variant",\n      next: "Next variant",\n      variants: "Variant",\n      designVariants: "Design variants",\n      design: "Design"\n    }\n  };\n  function bridgeLabels(language2) {\n    return LABELS[language2];\n  }\n\n  // src/client/bridge/carousel.ts\n  var STYLE = `\n  :host { all: initial; }\n  .bar {\n    position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%);\n    display: flex; align-items: center; gap: 6px; padding: 5px 6px;\n    background: rgba(17, 19, 24, 0.88); color: #f4f5f7; border-radius: 999px;\n    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.28); backdrop-filter: blur(8px);\n    font: 12px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;\n    pointer-events: auto; user-select: none;\n  }\n  button {\n    all: unset; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center;\n    width: 24px; height: 24px; border-radius: 999px; cursor: pointer; color: inherit;\n    background: rgba(255, 255, 255, 0.12);\n  }\n  button:hover { background: rgba(255, 255, 255, 0.22); }\n  button:disabled { opacity: 0.35; cursor: default; }\n  .count { min-width: 34px; text-align: center; font-variant-numeric: tabular-nums; opacity: 0.9; }\n  select {\n    all: unset; box-sizing: border-box; cursor: pointer; color: inherit; padding: 2px 6px;\n    border-radius: 999px; background: rgba(255, 255, 255, 0.12); font: inherit; max-width: 160px;\n  }\n  option { color: #111318; }\n`;\n  function findCarousel() {\n    const root = document.querySelector(".viz-carousel");\n    if (!root) return null;\n    const variants = Array.from(root.children).filter(\n      (child) => child instanceof HTMLElement && child.hasAttribute("data-variant")\n    );\n    return variants.length >= 2 ? { root, variants } : null;\n  }\n  function setupCarousel(post, language2, onChange) {\n    const found = findCarousel();\n    if (!found) return null;\n    const { root, variants } = found;\n    let index = Math.max(\n      0,\n      variants.findIndex((variant) => !variant.hidden)\n    );\n    const host = document.createElement("div");\n    host.setAttribute("data-dsh-design-carousel", "");\n    const shadow = host.attachShadow({ mode: "open" });\n    const style = document.createElement("style");\n    style.textContent = STYLE;\n    const bar = document.createElement("div");\n    bar.className = "bar";\n    bar.setAttribute("role", "group");\n    bar.setAttribute("aria-label", root.getAttribute("aria-label") ?? "Design variants");\n    const previousOverride = root.getAttribute("data-previous-label");\n    const nextOverride = root.getAttribute("data-next-label");\n    const rootLabel = root.getAttribute("aria-label");\n    const previous = document.createElement("button");\n    previous.type = "button";\n    previous.textContent = "\\u2039";\n    const next = document.createElement("button");\n    next.type = "button";\n    next.textContent = "\\u203A";\n    const count = document.createElement("span");\n    count.className = "count";\n    const picker = document.createElement("select");\n    for (const [position, variant] of variants.entries()) {\n      const option = document.createElement("option");\n      option.value = String(position);\n      option.textContent = variant.getAttribute("data-variant") ?? `Variant ${position + 1}`;\n      picker.appendChild(option);\n    }\n    const applyLabels = (nextLanguage) => {\n      const labels = bridgeLabels(nextLanguage);\n      previous.setAttribute("aria-label", previousOverride ?? labels.previous);\n      next.setAttribute("aria-label", nextOverride ?? labels.next);\n      picker.setAttribute("aria-label", labels.variants);\n      bar.setAttribute("aria-label", rootLabel ?? labels.designVariants);\n    };\n    applyLabels(language2);\n    bar.append(previous, count, picker, next);\n    shadow.append(style, bar);\n    document.documentElement.appendChild(host);\n    const name = (position) => variants[position]?.getAttribute("data-variant") ?? `Variant ${position + 1}`;\n    const render = () => {\n      variants.forEach((variant, position) => {\n        variant.hidden = position !== index;\n      });\n      count.textContent = `${index + 1} / ${variants.length}`;\n      picker.value = String(index);\n      previous.disabled = index === 0;\n      next.disabled = index === variants.length - 1;\n    };\n    const announce = () => {\n      post({ v: 1, type: "variant", variant: { count: variants.length, index, name: name(index) } });\n    };\n    const go = (nextIndex) => {\n      index = Math.min(variants.length - 1, Math.max(0, nextIndex));\n      render();\n      announce();\n      onChange?.();\n    };\n    previous.addEventListener("click", () => go(index - 1));\n    next.addEventListener("click", () => go(index + 1));\n    picker.addEventListener("change", () => go(Number(picker.value)));\n    render();\n    announce();\n    return {\n      state: () => ({ count: variants.length, index, name: name(index) }),\n      select(target) {\n        const position = variants.findIndex((_, number) => name(number) === target);\n        if (position < 0) return false;\n        if (position !== index) go(position);\n        return true;\n      },\n      setLanguage: applyLabels,\n      destroy() {\n        host.remove();\n        variants.forEach((variant) => {\n          variant.hidden = false;\n        });\n      }\n    };\n  }\n\n  // src/client/bridge/messaging.ts\n  function createChannel() {\n    let port = null;\n    let attempts = 0;\n    let timer = 0;\n    let handlers = null;\n    const post = (message) => {\n      if (!port) return;\n      try {\n        port.postMessage(message);\n      } catch {\n      }\n    };\n    const hello = () => {\n      if (port || attempts >= HELLO_MAX_ATTEMPTS) {\n        if (timer) window.clearInterval(timer);\n        return;\n      }\n      attempts += 1;\n      window.parent.postMessage({ v: PROTOCOL_VERSION, type: "hello" }, "*");\n    };\n    const connect = (next) => {\n      handlers = next;\n      window.addEventListener(\n        "message",\n        (event) => {\n          if (port) return;\n          if (event.source !== window.parent) return;\n          if (!isInitMessage(event.data)) return;\n          const candidate = event.ports[0];\n          if (!candidate) return;\n          event.stopImmediatePropagation();\n          port = candidate;\n          if (timer) window.clearInterval(timer);\n          candidate.addEventListener("message", (messageEvent) => {\n            if (isHostMessage(messageEvent.data)) handlers?.message(messageEvent.data);\n          });\n          candidate.start();\n          handlers?.init(event.data);\n          post({ v: PROTOCOL_VERSION, type: "ready", capabilities: handlers?.capabilities() ?? { tweaks: false, carousel: false } });\n        },\n        true\n      );\n      timer = window.setInterval(hello, HELLO_RETRY_MS);\n      hello();\n    };\n    return { post, connect };\n  }\n\n  // src/client/bridge/openai.ts\n  function isPlainObject(value) {\n    return typeof value === "object" && value !== null && !Array.isArray(value);\n  }\n  function serializeState(value) {\n    if (!isPlainObject(value)) throw new TypeError("Widget state must be a JSON object");\n    const serialized = JSON.stringify(value);\n    if (serialized.length > MAX_WIDGET_STATE_LENGTH) throw new TypeError("Widget state must be at most 16 KiB");\n    return JSON.parse(serialized);\n  }\n  function installOpenAI(post, initial) {\n    let state = initial;\n    const updateState = (next) => {\n      state = next;\n      openai2.widgetState = next;\n      window.dispatchEvent(new CustomEvent("openai:set_globals", { detail: { globals: { widgetState: next } } }));\n    };\n    const openai2 = {\n      theme: "light",\n      visualizationTheme: "light",\n      visualizationStyleVariables: {},\n      widgetState: state,\n      statePersistence: "session",\n      stateModelContext: "none",\n      async setWidgetState(next) {\n        const serialized = serializeState(typeof next === "function" ? next(state) : next);\n        post({ v: 1, type: "widget-state", state: serialized });\n        updateState(serialized);\n      },\n      async sendFollowUpMessage(options) {\n        const prompt = typeof options?.prompt === "string" ? options.prompt : "";\n        if (prompt.trim().length > 0) post({ v: 1, type: "follow-up", prompt });\n      },\n      openExternal(options) {\n        if (typeof options?.href === "string" && options.href.length > 0) {\n          post({ v: 1, type: "open-external", href: options.href });\n        }\n      }\n    };\n    const publish = () => {\n      ;\n      window.openai = openai2;\n    };\n    publish();\n    return {\n      sync(scheme2) {\n        openai2.theme = scheme2;\n        openai2.visualizationTheme = scheme2;\n        publish();\n        window.dispatchEvent(new CustomEvent("openai:set_globals", { detail: { globals: { theme: scheme2, visualizationTheme: scheme2 } } }));\n      },\n      restore: updateState,\n      state() {\n        return state;\n      }\n    };\n  }\n\n  // src/client/bridge/overlay.ts\n  var STYLE2 = `\n  :host { all: initial; }\n  .outline {\n    position: absolute; box-sizing: border-box; border-radius: 2px;\n    border: 1.5px solid #5b8def; background: rgba(91, 141, 239, 0.12);\n    pointer-events: none; display: none;\n  }\n  .outline[data-mode="flash"] { border-color: #e05d5d; background: rgba(224, 93, 93, 0.15); }\n  .label {\n    position: absolute; max-width: 280px; overflow: hidden; text-overflow: ellipsis;\n    white-space: nowrap; padding: 2px 6px; border-radius: 4px;\n    background: #111318; color: #f4f5f7; font: 11px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;\n    pointer-events: none; display: none;\n  }\n  .pins { position: absolute; inset: 0; pointer-events: none; }\n  .pin {\n    position: absolute; width: 20px; height: 20px; border-radius: 999px;\n    background: #7c3aed; color: #fff; font: 600 11px/20px system-ui, sans-serif;\n    text-align: center; transform: translate(-50%, -50%);\n    box-shadow: 0 0 0 2px rgba(255,255,255,.85), 0 2px 6px rgba(0,0,0,.35);\n  }\n  .pin[data-stale="true"] { background: #8b8f98; }\n`;\n  function place(element, rect) {\n    element.style.left = `${rect.x}px`;\n    element.style.top = `${rect.y}px`;\n    element.style.width = `${rect.w}px`;\n    element.style.height = `${rect.h}px`;\n  }\n  function createOverlay() {\n    const host = document.createElement("div");\n    host.setAttribute("data-dsh-design-overlay", "");\n    host.style.cssText = "all:initial;position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483647;pointer-events:none;contain:layout style;";\n    const shadow = host.attachShadow({ mode: "open" });\n    const style = document.createElement("style");\n    style.textContent = STYLE2;\n    const outline = document.createElement("div");\n    outline.className = "outline";\n    const label = document.createElement("div");\n    label.className = "label";\n    const pins2 = document.createElement("div");\n    pins2.className = "pins";\n    shadow.append(style, outline, label, pins2);\n    document.documentElement.appendChild(host);\n    let flashTimer = 0;\n    const pinElements = /* @__PURE__ */ new Map();\n    return {\n      outline(rect, text) {\n        if (!rect) {\n          outline.style.display = "none";\n          label.style.display = "none";\n          return;\n        }\n        place(outline, rect);\n        outline.style.display = "block";\n        outline.dataset["mode"] = "hover";\n        if (text) {\n          label.textContent = text;\n          label.style.display = "block";\n          const top = rect.y > 26 ? rect.y - 22 : rect.y + rect.h + 4;\n          label.style.left = `${Math.max(0, rect.x)}px`;\n          label.style.top = `${top}px`;\n        } else {\n          label.style.display = "none";\n        }\n      },\n      flash(rect) {\n        place(outline, rect);\n        outline.style.display = "block";\n        outline.dataset["mode"] = "flash";\n        window.clearTimeout(flashTimer);\n        flashTimer = window.setTimeout(() => {\n          outline.style.display = "none";\n        }, 1400);\n      },\n      pins(items) {\n        const live = new Set(items.map((item) => item.id));\n        for (const [id, element] of pinElements) {\n          if (!live.has(id)) {\n            element.remove();\n            pinElements.delete(id);\n          }\n        }\n        for (const item of items) {\n          let element = pinElements.get(item.id);\n          if (!element) {\n            element = document.createElement("div");\n            element.className = "pin";\n            pins2.appendChild(element);\n            pinElements.set(item.id, element);\n          }\n          element.textContent = String(item.index);\n          element.style.display = "block";\n          element.style.left = `${item.rect.x + item.rect.w - 6}px`;\n          element.style.top = `${item.rect.y + 6}px`;\n          element.dataset["stale"] = "false";\n        }\n      },\n      destroy() {\n        window.clearTimeout(flashTimer);\n        host.remove();\n      }\n    };\n  }\n\n  // src/client/bridge/pins.ts\n  function createPins(overlay2, post, variantOf2) {\n    let comments = [];\n    const positions = /* @__PURE__ */ new Map();\n    let frame = 0;\n    const draw = () => {\n      const items = [];\n      const results = [];\n      const variant = variantOf2();\n      comments.forEach((comment, index) => {\n        if (comment.variant !== void 0 && comment.variant !== variant) return;\n        const element = resolveElement(comment.selector, comment.snapshot);\n        if (!element) {\n          results.push({ id: comment.id, ok: false });\n          positions.delete(comment.id);\n          return;\n        }\n        const rect = rectOf(element);\n        if (rect.w === 0 && rect.h === 0) {\n          results.push({ id: comment.id, ok: true });\n          return;\n        }\n        positions.set(comment.id, rect);\n        items.push({ id: comment.id, index: index + 1, rect });\n        results.push({ id: comment.id, ok: true, rect });\n      });\n      overlay2.pins(items);\n      post({ v: 1, type: "resolved", results });\n    };\n    const refresh = () => {\n      window.cancelAnimationFrame(frame);\n      frame = window.requestAnimationFrame(draw);\n    };\n    const onScroll = () => refresh();\n    window.addEventListener("scroll", onScroll, { capture: true, passive: true });\n    window.addEventListener("resize", onScroll, { passive: true });\n    return {\n      set(next) {\n        comments = next;\n        refresh();\n      },\n      refresh,\n      destroy() {\n        window.removeEventListener("scroll", onScroll, true);\n        window.removeEventListener("resize", onScroll);\n        window.cancelAnimationFrame(frame);\n        overlay2.pins([]);\n      }\n    };\n  }\n\n  // src/client/bridge/scheme.ts\n  var SchemeQuery = class extends EventTarget {\n    constructor(media, wantsDark, readScheme) {\n      super();\n      this.media = media;\n      this.wantsDark = wantsDark;\n      this.readScheme = readScheme;\n      this.lastMatches = this.compute();\n    }\n    onchange = null;\n    lastMatches;\n    get matches() {\n      return this.compute();\n    }\n    compute() {\n      return this.readScheme() === (this.wantsDark ? "dark" : "light");\n    }\n    addListener(callback) {\n      if (callback) this.addEventListener("change", callback);\n    }\n    removeListener(callback) {\n      if (callback) this.removeEventListener("change", callback);\n    }\n    /** Re-evaluate and notify only when the answer flipped. */\n    refresh() {\n      const next = this.compute();\n      if (next === this.lastMatches) return;\n      this.lastMatches = next;\n      const event = new Event("change");\n      this.dispatchEvent(event);\n      this.onchange?.call(this, event);\n    }\n  };\n  var scheme = "light";\n  var queries = /* @__PURE__ */ new Set();\n  var schemeStyle = null;\n  var nativeMatchMedia = window.matchMedia.bind(window);\n  function installSchemeQueries(readScheme) {\n    window.matchMedia = ((query) => {\n      const wantsDark = /prefers-color-scheme\\s*:\\s*dark/i.test(query);\n      const wantsLight = /prefers-color-scheme\\s*:\\s*light/i.test(query);\n      if (!wantsDark && !wantsLight) return nativeMatchMedia(query);\n      const mediaQuery = new SchemeQuery(query, wantsDark, readScheme);\n      queries.add(mediaQuery);\n      return mediaQuery;\n    });\n  }\n  function forceColorScheme(next) {\n    if (!schemeStyle) {\n      schemeStyle = document.createElement("style");\n      schemeStyle.setAttribute("data-dsh-design-scheme", "");\n      (document.head ?? document.documentElement).appendChild(schemeStyle);\n    }\n    schemeStyle.textContent = `:root, :root * { color-scheme: ${next} !important; }`;\n  }\n  function applyScheme(next) {\n    scheme = next;\n    const root = document.documentElement;\n    root.style.colorScheme = next;\n    root.setAttribute("data-dsh-theme", next);\n    forceColorScheme(next);\n    for (const query of queries) query.refresh();\n    window.dispatchEvent(new CustomEvent("dsh-design-theme", { detail: { scheme: next } }));\n  }\n  function currentScheme() {\n    return scheme;\n  }\n\n  // src/client/bridge/tweak.ts\n  var MAX_CONTROLS = 12;\n  var MAX_SELECT_OPTIONS = 12;\n  var groupSeq = 0;\n  var controlSeq = 0;\n  var fallbackGroupLabel = bridgeLabels("zh").design;\n  function setTweakLanguage(language2) {\n    fallbackGroupLabel = bridgeLabels(language2).design;\n  }\n  function isVisible(container) {\n    if (!container.isConnected) return false;\n    let current = container;\n    while (current) {\n      if (current instanceof HTMLElement && current.hasAttribute("data-variant") && current.hidden) return false;\n      current = current.parentElement;\n    }\n    return true;\n  }\n  function labelOf(container) {\n    const aria = container.getAttribute("aria-label")?.trim();\n    if (aria) return aria;\n    const id = container.getAttribute("id");\n    return id && id.length > 0 ? id : fallbackGroupLabel;\n  }\n  function coerce(binding, value) {\n    switch (binding.kind) {\n      case "slider": {\n        const numeric = Number(value);\n        if (!Number.isFinite(numeric)) return binding.object[binding.property] ?? binding.initial;\n        const min = binding.min ?? -Infinity;\n        const max = binding.max ?? Infinity;\n        return Math.min(max, Math.max(min, numeric));\n      }\n      case "toggle":\n        return Boolean(value);\n      case "color":\n      case "select":\n        return typeof value === "string" ? value : String(value ?? "");\n      default:\n        return value;\n    }\n  }\n  var Tweak = class {\n    constructor(options, notify) {\n      this.options = options;\n      this.notify = notify;\n      this.id = `t${++groupSeq}`;\n    }\n    supported = true;\n    id;\n    controls = [];\n    add(kind, object, property, fields) {\n      if (this.controls.length >= MAX_CONTROLS) return;\n      if (typeof object !== "object" || object === null) return;\n      this.controls.push({\n        id: `${this.id}-${++controlSeq}`,\n        kind,\n        object,\n        property,\n        initial: object[property],\n        ...fields\n      });\n      this.notify();\n    }\n    addSlider(object, property, options = {}) {\n      this.add("slider", object, property, {\n        label: options.label ?? property,\n        min: Number.isFinite(options.min) ? options.min : 0,\n        max: Number.isFinite(options.max) ? options.max : 100,\n        step: Number.isFinite(options.step) && options.step > 0 ? options.step : 1,\n        ...options.unit === void 0 ? {} : { unit: options.unit },\n        ...options.reference === void 0 ? {} : { reference: options.reference }\n      });\n    }\n    addColorPicker(object, property, options = {}) {\n      this.add("color", object, property, {\n        label: options.label ?? property,\n        ...options.reference === void 0 ? {} : { reference: options.reference }\n      });\n    }\n    addToggle(object, property, options = {}) {\n      this.add("toggle", object, property, {\n        label: options.label ?? property,\n        ...options.reference === void 0 ? {} : { reference: options.reference }\n      });\n    }\n    addSelect(object, property, options = {}) {\n      const normalized = (options.options ?? []).slice(0, MAX_SELECT_OPTIONS).map((option) => typeof option === "string" ? { label: option, value: option } : { label: option.label ?? option.value, value: option.value });\n      this.add("select", object, property, {\n        label: options.label ?? property,\n        options: normalized,\n        ...options.reference === void 0 ? {} : { reference: options.reference }\n      });\n    }\n    dispose() {\n      registry.remove(this);\n    }\n    /** Build the current descriptor group, or undefined when nothing is bound. */\n    snapshot() {\n      if (this.controls.length === 0) return void 0;\n      const controls = this.controls.map((binding) => {\n        const value = binding.object[binding.property];\n        const base = { id: binding.id, label: binding.label };\n        switch (binding.kind) {\n          case "slider":\n            return {\n              ...base,\n              kind: "slider",\n              value: typeof value === "number" ? value : Number(value) || 0,\n              min: binding.min ?? 0,\n              max: binding.max ?? 100,\n              step: binding.step ?? 1,\n              ...binding.unit === void 0 ? {} : { unit: binding.unit }\n            };\n          case "toggle":\n            return { ...base, kind: "toggle", value: Boolean(value) };\n          case "select":\n            return {\n              ...base,\n              kind: "select",\n              value: String(value ?? ""),\n              options: binding.options ?? []\n            };\n          default:\n            return { ...base, kind: "color", value: String(value ?? "#000000") };\n        }\n      });\n      return {\n        id: this.id,\n        label: labelOf(this.options.container),\n        visible: isVisible(this.options.container),\n        controls\n      };\n    }\n    set(controlId, value) {\n      const binding = this.controls.find((candidate) => candidate.id === controlId);\n      if (!binding) return false;\n      binding.object[binding.property] = coerce(binding, value);\n      this.runOnChange();\n      return true;\n    }\n    reset() {\n      for (const binding of this.controls) binding.object[binding.property] = binding.initial;\n      this.runOnChange();\n      return true;\n    }\n    capture() {\n      if (!isVisible(this.options.container)) return [];\n      const group = this.snapshot();\n      if (!group) return [];\n      const container = this.options.container;\n      const identity = stableSelector(container) ?? container.getAttribute("aria-label")?.trim() ?? "";\n      const variant = container.closest("[data-variant]")?.getAttribute("data-variant");\n      return group.controls.flatMap((control, index) => {\n        const binding = this.controls[index];\n        const bindingKey = JSON.stringify([\n          variant,\n          container.localName,\n          identity,\n          binding.kind,\n          binding.property,\n          binding.reference ?? ""\n        ]);\n        if (bindingKey.length > 1200) return [];\n        return [{\n          groupId: group.id,\n          controlId: control.id,\n          bindingKey,\n          label: `${group.label} / ${control.label}`.slice(0, 200),\n          value: control.value,\n          ...control.kind === "slider" && control.unit ? { unit: control.unit.slice(0, 24) } : {}\n        }];\n      });\n    }\n    restore(controls) {\n      let changed = false;\n      for (const control of controls) {\n        const binding = this.controls.find((candidate) => candidate.id === control.controlId);\n        if (!binding) continue;\n        const value = coerce(binding, control.value);\n        if (Object.is(binding.object[binding.property], value)) continue;\n        binding.object[binding.property] = value;\n        changed = true;\n      }\n      if (changed) this.runOnChange();\n    }\n    checkpoint() {\n      const values = this.snapshot()?.controls ?? [];\n      return () => this.restore(values.map((control) => ({\n        groupId: this.id,\n        controlId: control.id,\n        label: control.label,\n        value: control.value\n      })));\n    }\n    runOnChange() {\n      try {\n        this.options.onChange?.();\n      } catch (error) {\n        window.dispatchEvent(new CustomEvent("dsh-design-tweak-error", { detail: error }));\n      }\n      this.notify();\n    }\n  };\n  var TweakRegistry = class {\n    constructor(notify) {\n      this.notify = notify;\n    }\n    instances = /* @__PURE__ */ new Set();\n    create(options) {\n      const tweak = new Tweak(options, this.notify);\n      this.instances.add(tweak);\n      return tweak;\n    }\n    remove(tweak) {\n      if (this.instances.delete(tweak)) this.notify();\n    }\n    groups() {\n      const groups = [];\n      for (const tweak of this.instances) {\n        const group = tweak.snapshot();\n        if (group) groups.push(group);\n      }\n      return groups;\n    }\n    capture() {\n      const controls = [...this.instances].flatMap((tweak) => tweak.capture());\n      const keys = countBindings(controls);\n      return controls.filter((control) => keys.get(control.bindingKey) === 1).filter((control) => typeof control.value === "number" ? Number.isFinite(control.value) : typeof control.value !== "string" || control.value.length <= 200).slice(0, MAX_CAPTURED_CONTROLS);\n    }\n    restore(controls) {\n      const current = [...this.instances].flatMap((tweak) => tweak.capture());\n      const currentKeys = countBindings(current);\n      const savedKeys = countBindings(controls);\n      const matched = /* @__PURE__ */ new Map();\n      for (const control of current) {\n        const key = control.bindingKey;\n        if (currentKeys.get(key) !== 1 || savedKeys.get(key) !== 1) continue;\n        const saved = controls.find((candidate) => candidate.bindingKey === key);\n        const group = matched.get(control.groupId) ?? [];\n        group.push({ ...control, value: saved.value });\n        matched.set(control.groupId, group);\n      }\n      for (const tweak of this.instances) {\n        const group = matched.get(tweak.id);\n        if (group) tweak.restore(group);\n      }\n    }\n    checkpoint() {\n      const instances = [...this.instances].map((tweak) => ({ tweak, restore: tweak.checkpoint() }));\n      return () => {\n        for (const { tweak, restore } of instances) {\n          if (this.instances.has(tweak)) restore();\n        }\n      };\n    }\n    handleSet(groupId, controlId, value) {\n      for (const tweak of this.instances) {\n        if (tweak.id === groupId && tweak.set(controlId, value)) return;\n      }\n    }\n    handleReset(groupId) {\n      for (const tweak of this.instances) {\n        if (tweak.id === groupId) {\n          tweak.reset();\n          return;\n        }\n      }\n    }\n  };\n  function countBindings(controls) {\n    const counts = /* @__PURE__ */ new Map();\n    for (const { bindingKey } of controls) {\n      if (bindingKey !== void 0) counts.set(bindingKey, (counts.get(bindingKey) ?? 0) + 1);\n    }\n    return counts;\n  }\n  var registry = new TweakRegistry(() => {\n  });\n  function installTweak(notify) {\n    groupSeq = 0;\n    controlSeq = 0;\n    registry = new TweakRegistry(notify);\n    const factory = function TweakFactory(options) {\n      return registry.create(options);\n    };\n    window.Tweak = factory;\n    return registry;\n  }\n\n  // src/client/bridge/index.ts\n  var payload = window.__DSH_DESIGN_PAYLOAD__ ?? {\n    v: 1,\n    scheme: "light",\n    language: "zh",\n    mode: "browse",\n    comments: [],\n    widgetState: null\n  };\n  var language = payload.language === "en" ? "en" : "zh";\n  installSchemeQueries(currentScheme);\n  applyScheme(payload.scheme);\n  var overlay = createOverlay();\n  var channel = createChannel();\n  var tweakTimer = 0;\n  var scheduleTweaks = () => {\n    window.clearTimeout(tweakTimer);\n    tweakTimer = window.setTimeout(() => {\n      channel.post({ v: 1, type: "tweaks", groups: tweaks.groups() });\n    }, 40);\n  };\n  var tweaks = installTweak(scheduleTweaks);\n  var openai = installOpenAI(channel.post, payload.widgetState ?? null);\n  openai.sync(payload.scheme);\n  var carousel = null;\n  var variantOf = () => carousel?.state()?.name;\n  var returnToPreview;\n  var annotate = createAnnotation({\n    overlay,\n    post(message) {\n      if (message.type !== "pick") {\n        channel.post(message);\n        return;\n      }\n      const state = openai.state();\n      channel.post({\n        ...message,\n        variant: variantOf(),\n        interaction: { controls: tweaks.capture(), widgetState: isWidgetState(state) ? state : null }\n      });\n    }\n  });\n  var pins = createPins(overlay, channel.post, variantOf);\n  var commentTargets = payload.comments;\n  var onVariantChange = () => {\n    pins.refresh();\n    scheduleTweaks();\n  };\n  setTweakLanguage(language);\n  var applyLanguage = (next) => {\n    language = next;\n    setTweakLanguage(next);\n    carousel?.setLanguage(next);\n  };\n  var startCarousel = () => {\n    carousel = setupCarousel(channel.post, language, onVariantChange);\n    if (carousel) scheduleTweaks();\n  };\n  var locateComment = (id, interaction) => {\n    const target = commentTargets.find((comment) => comment.id === id);\n    if (!target) return;\n    if (!returnToPreview && (interaction || target.variant !== void 0)) {\n      const variant = variantOf();\n      const widget = structuredClone(openai.state());\n      const restoreControls = tweaks.checkpoint();\n      returnToPreview = () => {\n        if (variant !== void 0) carousel?.select(variant);\n        openai.restore(widget);\n        restoreControls();\n        pins.refresh();\n      };\n    }\n    if (target.variant !== void 0 && !carousel?.select(target.variant)) {\n      channel.post({ v: 1, type: "resolved", results: [{ id, ok: false }] });\n      return;\n    }\n    if (interaction) {\n      openai.restore(interaction.widgetState);\n      tweaks.restore(interaction.controls);\n      pins.refresh();\n    }\n    window.requestAnimationFrame(() => {\n      const element = resolveElement(target.selector, target.snapshot);\n      if (!element || element.getClientRects().length === 0) {\n        channel.post({ v: 1, type: "resolved", results: [{ id, ok: false }] });\n        return;\n      }\n      element.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });\n      overlay.flash(rectOf(element));\n    });\n  };\n  var reportRelativeAssets = () => {\n    const nodes = document.querySelectorAll("script[src],link[href],img[src],source[src],video[src],audio[src]");\n    const samples = /* @__PURE__ */ new Set();\n    let count = 0;\n    for (const node of nodes) {\n      const url = node.getAttribute("src") ?? node.getAttribute("href");\n      if (!url || !isRelativeAssetUrl(url)) continue;\n      count += 1;\n      if (samples.size < 8) samples.add(url.slice(0, 300));\n    }\n    if (count > 0) channel.post({ v: 1, type: "relative-assets", count, samples: [...samples] });\n  };\n  var start = () => {\n    startCarousel();\n    reportRelativeAssets();\n  };\n  if (document.readyState === "loading") {\n    document.addEventListener("DOMContentLoaded", start, { once: true });\n  } else {\n    start();\n  }\n  var scriptError = null;\n  var initialized = false;\n  var reportError = (message) => {\n    if (scriptError !== null) return;\n    scriptError = message.slice(0, 2e3);\n    if (initialized) channel.post({ v: 1, type: "error", message: scriptError });\n  };\n  window.addEventListener("error", (event) => {\n    if (event.target instanceof HTMLScriptElement && event.target.src) {\n      if (!isRelativeAssetUrl(event.target.getAttribute("src") ?? "")) {\n        reportError(`Could not load script: ${event.target.src}`);\n      }\n    } else if (event instanceof ErrorEvent) {\n      reportError(event.message || "Script error");\n    }\n  }, true);\n  window.addEventListener("dsh-design-tweak-error", (event) => {\n    const detail = event.detail;\n    reportError(`Tweak onChange failed: ${detail instanceof Error ? detail.message : String(detail)}`);\n  });\n  window.addEventListener("unhandledrejection", (event) => {\n    const reason = event.reason;\n    reportError(reason instanceof Error ? reason.message : String(reason));\n  });\n  window.addEventListener("load", () => {\n    reportRelativeAssets();\n    pins.refresh();\n  });\n  channel.connect({\n    capabilities: () => ({ tweaks: tweaks.groups().length > 0, carousel: carousel !== null }),\n    init(message) {\n      initialized = true;\n      if (scriptError !== null) channel.post({ v: 1, type: "error", message: scriptError });\n      applyScheme(message.scheme);\n      openai.sync(message.scheme);\n      applyLanguage(message.language);\n      annotate.setMode(message.mode);\n      commentTargets = message.comments;\n      pins.set(message.comments);\n      channel.post({ v: 1, type: "tweaks", groups: tweaks.groups() });\n      const variant = carousel?.state();\n      if (variant) channel.post({ v: 1, type: "variant", variant });\n      reportRelativeAssets();\n    },\n    message(message) {\n      switch (message.type) {\n        case "mode":\n          annotate.setMode(message.mode);\n          break;\n        case "theme":\n          applyScheme(message.scheme);\n          openai.sync(message.scheme);\n          break;\n        case "comments":\n          commentTargets = message.comments;\n          pins.set(message.comments);\n          break;\n        case "scroll-to":\n          locateComment(message.id, message.interaction);\n          break;\n        case "return-to-preview":\n          returnToPreview?.();\n          returnToPreview = void 0;\n          break;\n        case "flash": {\n          const element = resolveElement(message.selector);\n          if (element) overlay.flash(rectOf(element));\n          break;\n        }\n        case "tweak-set":\n          tweaks.handleSet(message.groupId, message.controlId, message.value);\n          break;\n        case "tweak-reset":\n          tweaks.handleReset(message.groupId);\n          break;\n        case "language":\n          applyLanguage(message.language);\n          break;\n        default:\n          break;\n      }\n    }\n  });\n})();\n';

		// src/client/hooks/useBridge.ts
		var import_react = require("react");
		var EMPTY_CAPABILITIES = { tweaks: false, carousel: false };
		var INITIAL_STATE = {
		  connected: false,
		  capabilities: EMPTY_CAPABILITIES,
		  tweaks: [],
		  variant: null,
		  relativeAssets: null,
		  scriptError: null,
		  resolution: {}
		};
		function useBridge(iframeRef, input, callbacks) {
		  const [state, setState] = (0, import_react.useState)(INITIAL_STATE);
		  const portRef = (0, import_react.useRef)(null);
		  const inputRef = (0, import_react.useRef)(input);
		  const callbacksRef = (0, import_react.useRef)(callbacks);
		  inputRef.current = input;
		  callbacksRef.current = callbacks;
		  const reset = (0, import_react.useCallback)(() => {
		    portRef.current?.close();
		    portRef.current = null;
		    setState(INITIAL_STATE);
		  }, []);
		  const send = (0, import_react.useCallback)((message) => {
		    portRef.current?.postMessage(message);
		  }, []);
		  (0, import_react.useEffect)(() => {
		    const onMessage = (event) => {
		      const frame = iframeRef.current;
		      if (!frame || event.source !== frame.contentWindow) return;
		      const data = event.data;
		      if (!isFrameMessage(data) || data.type !== "hello") return;
		      if (portRef.current) return;
		      const channel = new MessageChannel();
		      portRef.current = channel.port1;
		      channel.port1.onmessage = (messageEvent) => {
		        if (portRef.current !== channel.port1) return;
		        const message = messageEvent.data;
		        if (!isFrameMessage(message)) return;
		        handleFrameMessage(message, setState, callbacksRef.current);
		      };
		      channel.port1.start();
		      const initial = inputRef.current;
		      frame.contentWindow?.postMessage(
		        {
		          v: PROTOCOL_VERSION,
		          type: "init",
		          scheme: initial.scheme,
		          language: initial.language,
		          mode: initial.mode,
		          comments: initial.comments
		        },
		        "*",
		        [channel.port2]
		      );
		    };
		    window.addEventListener("message", onMessage);
		    return () => {
		      window.removeEventListener("message", onMessage);
		      portRef.current?.close();
		      portRef.current = null;
		    };
		  }, [iframeRef]);
		  (0, import_react.useEffect)(() => {
		    if (!state.connected) return;
		    send({ v: PROTOCOL_VERSION, type: "mode", mode: input.mode });
		  }, [input.mode, state.connected, send]);
		  (0, import_react.useEffect)(() => {
		    if (!state.connected) return;
		    send({ v: PROTOCOL_VERSION, type: "theme", scheme: input.scheme });
		  }, [input.scheme, state.connected, send]);
		  (0, import_react.useEffect)(() => {
		    if (!state.connected) return;
		    send({ v: PROTOCOL_VERSION, type: "comments", comments: input.comments });
		  }, [input.comments, state.connected, send]);
		  (0, import_react.useEffect)(() => {
		    if (!state.connected) return;
		    send({ v: PROTOCOL_VERSION, type: "language", language: input.language });
		  }, [input.language, state.connected, send]);
		  return { state, send, reset };
		}
		function handleFrameMessage(message, setState, callbacks) {
		  switch (message.type) {
		    case "ready":
		      setState((previous) => ({ ...previous, connected: true, capabilities: message.capabilities }));
		      break;
		    case "pick":
		      callbacks.onPick(message);
		      break;
		    case "escape":
		      callbacks.onEscape();
		      break;
		    case "tweaks":
		      setState((previous) => ({
		        ...previous,
		        tweaks: message.groups,
		        capabilities: { ...previous.capabilities, tweaks: message.groups.length > 0 }
		      }));
		      break;
		    case "variant":
		      setState((previous) => ({ ...previous, variant: message.variant }));
		      break;
		    case "relative-assets":
		      setState((previous) => ({
		        ...previous,
		        relativeAssets: { count: message.count, samples: message.samples }
		      }));
		      break;
		    case "error":
		      setState((previous) => ({ ...previous, scriptError: message.message }));
		      break;
		    case "follow-up":
		      callbacks.onFollowUp(message.prompt);
		      break;
		    case "open-external":
		      callbacks.onOpenExternal(message.href);
		      break;
		    case "widget-state":
		      callbacks.onWidgetState(message.state);
		      break;
		    case "resolved":
		      setState((previous) => {
		        const resolution = { ...previous.resolution };
		        for (const result of message.results) resolution[result.id] = result.ok;
		        return { ...previous, resolution };
		      });
		      break;
		    default:
		      break;
		  }
		}

		// src/client/hooks/useUiState.ts
		var import_react2 = require("react");

		// src/client/platform.ts
		function asDesignContext(ctx) {
		  return ctx;
		}
		function workspaceFilesOf(ctx) {
		  return ctx.remote?.workspaceFiles;
		}
		function developerToolsOf(ctx) {
		  return ctx.configForms?.developerTools?.enabled;
		}
		function sessionsOf(ctx) {
		  return ctx.get("sessions");
		}
		function conversationOf(ctx) {
		  return ctx.get("conversation");
		}

		// src/client/hooks/useUiState.ts
		var EMPTY_COMMENTS = [];
		function useComments(key) {
		  const subscribe = (0, import_react2.useCallback)((listener) => subscribeComments(key, listener), [key]);
		  const snapshot = (0, import_react2.useCallback)(() => commentsSnapshot(key), [key]);
		  const comments = (0, import_react2.useSyncExternalStore)(subscribe, snapshot, () => EMPTY_COMMENTS);
		  const pending = (0, import_react2.useCallback)(() => hasUnsavedComments(key), [key]);
		  const unsaved = (0, import_react2.useSyncExternalStore)(subscribe, pending, () => false);
		  const update = (0, import_react2.useCallback)(
		    (action) => setCommentsStore(key, action),
		    [key]
		  );
		  return [comments, update, unsaved];
		}
		var noopUnsubscribe = () => {
		};
		function useColorScheme() {
		  const read = () => typeof document !== "undefined" && document.body?.hasAttribute("data-ds-dark-theme") === true ? "dark" : "light";
		  const [scheme, setScheme] = (0, import_react2.useState)(read);
		  (0, import_react2.useEffect)(() => {
		    const body = document.body;
		    if (!body) return;
		    const observer = new MutationObserver(() => setScheme(read()));
		    observer.observe(body, { attributes: true, attributeFilter: ["data-ds-dark-theme"] });
		    setScheme(read());
		    return () => observer.disconnect();
		  }, []);
		  return scheme;
		}
		function useDeveloperTools(ctx) {
		  const enabled = developerToolsOf(ctx);
		  const subscribe = (0, import_react2.useCallback)(
		    (listener) => enabled ? enabled.subscribe(listener) : noopUnsubscribe,
		    [enabled]
		  );
		  const snapshot = (0, import_react2.useCallback)(() => enabled ? enabled.getSnapshot() : true, [enabled]);
		  return (0, import_react2.useSyncExternalStore)(subscribe, snapshot, () => true);
		}

		// src/client/i18n.ts
		var import_react3 = require("react");

		// src/client/locales.ts
		var en = {
		  "tab.title": "Design preview",
		  "card.expand": "Expand",
		  "card.collapse": "Collapse",
		  "card.openTab": "Open in sidebar",
		  "menu.openAsDesign": "Open as design preview",
		  "menu.openAsDesignHint": "Preview this HTML file with device frames and annotations",
		  "device.fill": "Fill",
		  "device.mobile": "Mobile",
		  "device.tablet": "Tablet",
		  "device.desktop": "Desktop",
		  "device.label": "Device size",
		  "zoom.in": "Zoom in",
		  "zoom.out": "Zoom out",
		  "zoom.fit": "Fit to width",
		  "zoom.value": "Zoom",
		  "annotate.on": "Annotate",
		  "annotate.off": "Return to interaction",
		  "annotate.hint": "Click an element to comment. Esc exits.",
		  "comments.title": "Comments",
		  "comments.countOne": "1 comment",
		  "comments.countMany": "{count} comments",
		  "comments.empty": "No comments yet. Turn on Annotate and click an element in the design.",
		  "comments.placeholder": "What should change here?",
		  "comments.delete": "Delete comment",
		  "comments.locate": "Show in design",
		  "comments.stale": "Could not uniquely locate the element in this view.",
		  "comments.reselect": "Pick a new element",
		  "comments.reselectHint": "Click the replacement element. Esc cancels.",
		  "comments.unsaved": "Some changes are only in this tab. Copy your comments before reloading.",
		  "comments.retrySave": "Retry saving",
		  "comments.copyMarkdown": "Copy Markdown",
		  "comments.copyManually": "Select and copy the Markdown below.",
		  "comments.markdown": "Comment Markdown",
		  "comments.draft": "Draft",
		  "comments.archive": "Archived comments ({count})",
		  "comments.archiveHint": "These comments were saved before previews tracked file versions. Review them before importing.",
		  "comments.importArchive": "Import to this version ({count})",
		  "comments.savedView": "Viewing the layout saved with this comment",
		  "comments.followPreview": "Return to the preview view",
		  "theme.light": "Light",
		  "theme.dark": "Dark",
		  "tweaks.title": "Design controls",
		  "common.close": "Close",
		  "tweaks.reset": "Reset",
		  "tweaks.empty": "This design has no design controls.",
		  "tweaks.visibleHint": "Controls shown for the current variant.",
		  "send.action": "Send to chat",
		  "send.countHint": "{count} comments will be sent as one message",
		  "language.label": "Language",
		  "send.sent": "Added to the chat input",
		  "send.copied": "Copied to clipboard",
		  "send.failed": "Could not reach the chat input",
		  "send.nothing": "Write at least one comment first",
		  "send.hint": "Insert these comments into the chat input for review",
		  "status.loading": "Loading design\u2026",
		  "status.reloading": "Reloading\u2026",
		  "status.updateAvailable": "The file changed. Reload the preview?",
		  "status.reload": "Reload",
		  "status.scriptError": "The design reported an error",
		  "status.relativeAssets": "{count} relative resources were not loaded.",
		  "status.assetDetails": "Show paths",
		  "status.bridgeTimeout": "Annotation and design controls could not connect.",
		  "status.openInHtmlPreview": "Open with the built-in HTML preview",
		  "empty.noPreview": "This file cannot be previewed",
		  "empty.scriptsDisabled": "Scripted previews are disabled in Settings. Enable Developer tools to use Design preview.",
		  "empty.tooLarge": "This file is larger than the preview limit (32 MiB).",
		  "empty.notUtf8": "This file is not valid UTF-8 text.",
		  "empty.readFailed": "The file could not be read.",
		  "empty.retry": "Retry",
		  "empty.gone": "The file is no longer available.",
		  "feedback.headerOne": "I left 1 comment in the design preview. Please change only that place and keep the rest of the structure unchanged.",
		  "feedback.headerMany": "I left {count} comments in the design preview. Please change only these places and keep the rest of the structure unchanged.",
		  "feedback.file": "File",
		  "feedback.viewport": "Viewport",
		  "feedback.theme": "Theme",
		  "feedback.variant": "Variant",
		  "feedback.controls": "Design controls",
		  "feedback.controlsAtSend": "Design controls at send time",
		  "feedback.capturedControls": "Design controls when marked",
		  "feedback.controlSet": "Settings {number}",
		  "feedback.commentView": "View when marked",
		  "feedback.comment": "Comment",
		  "feedback.styles": "Observed styles",
		  "feedback.area": "Area",
		  "feedback.noNote": "(no comment text)",
		  "error.unknown": "Something went wrong while rendering this design."
		};
		var zh = {
		  "tab.title": "\u8BBE\u8BA1\u7A3F\u9884\u89C8",
		  "card.expand": "\u5C55\u5F00",
		  "card.collapse": "\u6536\u8D77",
		  "card.openTab": "\u5728\u53F3\u680F\u6253\u5F00",
		  "menu.openAsDesign": "\u4EE5\u8BBE\u8BA1\u7A3F\u9884\u89C8\u6253\u5F00",
		  "menu.openAsDesignHint": "\u7528\u8BBE\u5907\u6846\u548C\u6807\u6CE8\u9884\u89C8\u8FD9\u4E2A HTML \u6587\u4EF6",
		  "device.fill": "\u94FA\u6EE1",
		  "device.mobile": "\u624B\u673A",
		  "device.tablet": "\u5E73\u677F",
		  "device.desktop": "\u684C\u9762",
		  "device.label": "\u8BBE\u5907\u5C3A\u5BF8",
		  "zoom.in": "\u653E\u5927",
		  "zoom.out": "\u7F29\u5C0F",
		  "zoom.fit": "\u9002\u914D\u5BBD\u5EA6",
		  "zoom.value": "\u7F29\u653E",
		  "annotate.on": "\u6807\u6CE8",
		  "annotate.off": "\u8FD4\u56DE\u4EA4\u4E92",
		  "annotate.hint": "\u70B9\u51FB\u5143\u7D20\u6DFB\u52A0\u6279\u6CE8\uFF0CEsc \u9000\u51FA\u3002",
		  "comments.title": "\u6279\u6CE8",
		  "comments.countOne": "1 \u6761\u6279\u6CE8",
		  "comments.countMany": "{count} \u6761\u6279\u6CE8",
		  "comments.empty": "\u8FD8\u6CA1\u6709\u6279\u6CE8\u3002\u6253\u5F00\u300C\u6807\u6CE8\u300D\uFF0C\u5728\u8BBE\u8BA1\u7A3F\u91CC\u70B9\u51FB\u4E00\u4E2A\u5143\u7D20\u3002",
		  "comments.placeholder": "\u8FD9\u91CC\u8981\u6539\u4EC0\u4E48\uFF1F",
		  "comments.delete": "\u5220\u9664\u6279\u6CE8",
		  "comments.locate": "\u5728\u8BBE\u8BA1\u7A3F\u4E2D\u5B9A\u4F4D",
		  "comments.stale": "\u5F53\u524D\u89C6\u56FE\u4E2D\u65E0\u6CD5\u552F\u4E00\u5B9A\u4F4D\u8FD9\u4E2A\u5143\u7D20\u3002",
		  "comments.reselect": "\u91CD\u65B0\u9009\u70B9",
		  "comments.reselectHint": "\u70B9\u51FB\u65B0\u7684\u76EE\u6807\u5143\u7D20\uFF0C\u6309 Esc \u53D6\u6D88\u3002",
		  "comments.unsaved": "\u90E8\u5206\u6539\u52A8\u4EC5\u4FDD\u7559\u5728\u672C\u9875\u3002\u5237\u65B0\u524D\u8BF7\u5148\u590D\u5236\u6279\u6CE8\u3002",
		  "comments.retrySave": "\u91CD\u8BD5\u4FDD\u5B58",
		  "comments.copyMarkdown": "\u590D\u5236 Markdown",
		  "comments.copyManually": "\u8BF7\u9009\u4E2D\u5E76\u590D\u5236\u4E0B\u65B9\u7684 Markdown\u3002",
		  "comments.markdown": "\u6279\u6CE8 Markdown",
		  "comments.draft": "\u5F85\u586B\u5199",
		  "comments.archive": "\u65E7\u7248\u6279\u6CE8\uFF08{count}\uFF09",
		  "comments.archiveHint": "\u8FD9\u4E9B\u6279\u6CE8\u4FDD\u5B58\u4E8E\u542F\u7528\u6587\u4EF6\u7248\u672C\u8BB0\u5F55\u4E4B\u524D\uFF0C\u8BF7\u786E\u8BA4\u540E\u518D\u5BFC\u5165\u5F53\u524D\u7248\u672C\u3002",
		  "comments.importArchive": "\u5BFC\u5165\u5F53\u524D\u7248\u672C\uFF08{count}\uFF09",
		  "comments.savedView": "\u6B63\u5728\u67E5\u770B\u6807\u6CE8\u65F6\u7684\u5E03\u5C40",
		  "comments.followPreview": "\u8FD4\u56DE\u9884\u89C8\u89C6\u56FE",
		  "theme.light": "\u6D45\u8272",
		  "theme.dark": "\u6DF1\u8272",
		  "tweaks.title": "\u8BBE\u8BA1\u63A7\u4EF6",
		  "common.close": "\u5173\u95ED",
		  "tweaks.reset": "\u590D\u4F4D",
		  "tweaks.empty": "\u8FD9\u4E2A\u8BBE\u8BA1\u7A3F\u6CA1\u6709\u8BBE\u8BA1\u63A7\u4EF6\u3002",
		  "tweaks.visibleHint": "\u53EA\u663E\u793A\u5F53\u524D\u53D8\u4F53\u7684\u63A7\u4EF6\u3002",
		  "send.action": "\u53D1\u9001\u5230\u5BF9\u8BDD",
		  "send.countHint": "{count} \u6761\u6279\u6CE8\u5C06\u6574\u7406\u6210\u4E00\u6761\u6D88\u606F",
		  "language.label": "\u8BED\u8A00",
		  "send.sent": "\u5DF2\u586B\u5165\u804A\u5929\u8F93\u5165\u6846",
		  "send.copied": "\u5DF2\u590D\u5236\u5230\u526A\u8D34\u677F",
		  "send.failed": "\u65E0\u6CD5\u5199\u5165\u804A\u5929\u8F93\u5165\u6846",
		  "send.nothing": "\u8BF7\u5148\u5199\u81F3\u5C11\u4E00\u6761\u6279\u6CE8",
		  "send.hint": "\u628A\u8FD9\u4E9B\u6279\u6CE8\u63D2\u5165\u804A\u5929\u8F93\u5165\u6846\uFF0C\u4F9B\u4F60\u786E\u8BA4\u540E\u53D1\u9001",
		  "status.loading": "\u6B63\u5728\u52A0\u8F7D\u8BBE\u8BA1\u7A3F\u2026",
		  "status.reloading": "\u6B63\u5728\u91CD\u65B0\u52A0\u8F7D\u2026",
		  "status.updateAvailable": "\u6587\u4EF6\u5DF2\u66F4\u65B0\uFF0C\u8981\u91CD\u65B0\u52A0\u8F7D\u9884\u89C8\u5417\uFF1F",
		  "status.reload": "\u91CD\u65B0\u52A0\u8F7D",
		  "status.scriptError": "\u8BBE\u8BA1\u7A3F\u62A5\u544A\u4E86\u4E00\u4E2A\u9519\u8BEF",
		  "status.relativeAssets": "\u6709 {count} \u4E2A\u76F8\u5BF9\u8D44\u6E90\u672A\u52A0\u8F7D\u3002",
		  "status.assetDetails": "\u67E5\u770B\u8D44\u6E90\u8DEF\u5F84",
		  "status.bridgeTimeout": "\u6807\u6CE8\u548C\u8BBE\u8BA1\u63A7\u4EF6\u672A\u8FDE\u63A5\u3002",
		  "status.openInHtmlPreview": "\u7528\u5185\u7F6E HTML \u9884\u89C8\u6253\u5F00",
		  "empty.noPreview": "\u8FD9\u4E2A\u6587\u4EF6\u65E0\u6CD5\u9884\u89C8",
		  "empty.scriptsDisabled": "\u8BBE\u7F6E\u4E2D\u5173\u95ED\u4E86\u811A\u672C\u9884\u89C8\u3002\u5F00\u542F\u300C\u5F00\u53D1\u8005\u5DE5\u5177\u300D\u540E\u624D\u80FD\u4F7F\u7528\u8BBE\u8BA1\u7A3F\u9884\u89C8\u3002",
		  "empty.tooLarge": "\u6587\u4EF6\u8D85\u8FC7\u4E86\u9884\u89C8\u4E0A\u9650\uFF0832 MiB\uFF09\u3002",
		  "empty.notUtf8": "\u6587\u4EF6\u4E0D\u662F\u5408\u6CD5\u7684 UTF-8 \u6587\u672C\u3002",
		  "empty.readFailed": "\u65E0\u6CD5\u8BFB\u53D6\u8FD9\u4E2A\u6587\u4EF6\u3002",
		  "empty.retry": "\u91CD\u8BD5",
		  "empty.gone": "\u6587\u4EF6\u5DF2\u4E0D\u53EF\u7528\u3002",
		  "feedback.headerOne": "\u6211\u5728\u8BBE\u8BA1\u7A3F\u9884\u89C8\u91CC\u7559\u4E86 1 \u6761\u6279\u6CE8\uFF0C\u8BF7\u53EA\u6539\u8FD9\u4E00\u5904\uFF0C\u5176\u4ED6\u7ED3\u6784\u4FDD\u6301\u4E0D\u53D8\u3002",
		  "feedback.headerMany": "\u6211\u5728\u8BBE\u8BA1\u7A3F\u9884\u89C8\u91CC\u7559\u4E86 {count} \u6761\u6279\u6CE8\uFF0C\u8BF7\u53EA\u6539\u8FD9\u4E9B\u5730\u65B9\uFF0C\u5176\u4ED6\u7ED3\u6784\u4FDD\u6301\u4E0D\u53D8\u3002",
		  "feedback.file": "\u6587\u4EF6",
		  "feedback.viewport": "\u89C6\u53E3",
		  "feedback.theme": "\u4E3B\u9898",
		  "feedback.variant": "\u53D8\u4F53",
		  "feedback.controls": "\u8BBE\u8BA1\u63A7\u4EF6",
		  "feedback.controlsAtSend": "\u53D1\u9001\u65F6\u7684\u8BBE\u8BA1\u63A7\u4EF6",
		  "feedback.capturedControls": "\u6807\u6CE8\u65F6\u7684\u8BBE\u8BA1\u63A7\u4EF6",
		  "feedback.controlSet": "\u8BBE\u7F6E {number}",
		  "feedback.commentView": "\u6807\u6CE8\u65F6\u7684\u89C6\u56FE",
		  "feedback.comment": "\u6279\u6CE8",
		  "feedback.styles": "\u53C2\u8003\u6837\u5F0F",
		  "feedback.area": "\u533A\u57DF",
		  "feedback.noNote": "\uFF08\u672A\u586B\u5199\u6279\u6CE8\u5185\u5BB9\uFF09",
		  "error.unknown": "\u6E32\u67D3\u8FD9\u4E2A\u8BBE\u8BA1\u7A3F\u65F6\u51FA\u4E86\u70B9\u95EE\u9898\u3002"
		};

		// src/client/i18n.ts
		var DICTIONARIES = {
		  zh,
		  en
		};
		function readStored() {
		  try {
		    return window.localStorage.getItem(LANGUAGE_STORAGE_KEY) === "en" ? "en" : "zh";
		  } catch {
		    return "zh";
		  }
		}
		var current = typeof window === "undefined" ? "zh" : readStored();
		var listeners = /* @__PURE__ */ new Set();
		function getLanguage() {
		  return current;
		}
		function setLanguage(next) {
		  if (next === current) return;
		  current = next;
		  try {
		    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
		  } catch {
		  }
		  for (const listener of listeners) listener();
		}
		function subscribeLanguage(listener) {
		  listeners.add(listener);
		  return () => listeners.delete(listener);
		}
		function translate(language, key, params) {
		  let text = DICTIONARIES[language][key] ?? DICTIONARIES.zh[key] ?? key;
		  for (const [name, value] of Object.entries(params ?? {})) {
		    text = text.replaceAll(`{${name}}`, String(value));
		  }
		  return text;
		}
		function useLanguage() {
		  return (0, import_react3.useSyncExternalStore)(subscribeLanguage, getLanguage, () => "zh");
		}
		function useTranslate() {
		  const language = useLanguage();
		  return (0, import_react3.useCallback)((key, params) => translate(language, key, params), [language]);
		}

		// src/client/prefill.ts
		async function copyFeedback(text) {
		  try {
		    await navigator.clipboard.writeText(text);
		    return "copied";
		  } catch {
		    return "failed";
		  }
		}
		async function prefillMessage(ctx, sessionId, text) {
		  const sessions = sessionsOf(ctx);
		  if (!sessions) return copyFeedback(text);
		  let reference;
		  try {
		    reference = sessions.retain(sessionId, { source: "designPreview" });
		    const binding = await reference.ready;
		    const input = conversationOf(ctx)?.input;
		    if (input?.requestDraftInitialization?.(binding, { prompt: text, whenDraftExists: "append" }) === "applied") {
		      try {
		        input.for(binding.ctx).focus();
		      } catch {
		      }
		      return "applied";
		    }
		  } catch {
		  } finally {
		    reference?.release();
		  }
		  return copyFeedback(text);
		}

		// src/client/components/CommentSheet.tsx
		var import_react4 = require("react");

		// src/client/components/Icon.tsx
		var import_jsx_runtime = require("react/jsx-runtime");
		var PATHS = {
		  annotate: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 3.5 12.5 17l1.8-5.7L20 9.5 4 3.5Z" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M13 16.5 16.5 20" })
		  ] }),
		  comment: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 5.5h16v9.5H9l-5 4V5.5Z" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 9.5h8M8 12h5" })
		  ] }),
		  sliders: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 7h9M17 7h3M4 16h3M11 16h9" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "15", cy: "7", r: "2" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "9", cy: "16", r: "2" })
		  ] }),
		  send: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M20 4 3.5 11l6.5 2.5L12.5 20 20 4Z" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M10 13.5 20 4" })
		  ] }),
		  plus: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M10 4v12M4 10h12" }),
		  minus: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 10h12" }),
		  fit: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3 10h14M3 10l3-3M3 10l3 3M17 10l-3-3M17 10l-3 3" }) }),
		  refresh: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M16.5 7.5A7 7 0 1 0 17 12" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M17 3.5v4h-4" })
		  ] }),
		  external: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M11 5H5v10h10v-6" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M13.5 4.5H19V10M18.5 5 10 13.5" })
		  ] }),
		  close: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5 5l10 10M15 5 5 15" }),
		  fill: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "3.5", y: "5.5", width: "13", height: "9", rx: "1.5" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M6.5 8h7" })
		  ] }),
		  phone: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "6.5", y: "2.5", width: "7", height: "15", rx: "1.6" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9 15.5h2" })
		  ] }),
		  tablet: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "4.5", y: "3", width: "11", height: "14", rx: "1.6" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9 14.5h2" })
		  ] }),
		  desktop: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "2.5", y: "4", width: "15", height: "9.5", rx: "1.4" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 16.5h4M10 13.5v3" })
		  ] }),
		  warning: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M10 3 18 17H2L10 3Z" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M10 8v4M10 14.5v.5" })
		  ] }),
		  check: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 10.5 8 14.5 16.5 5.5" })
		};
		function Icon({ name, size = 16 }) {
		  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
		    "svg",
		    {
		      width: size,
		      height: size,
		      viewBox: "0 0 20 20",
		      fill: "none",
		      stroke: "currentColor",
		      strokeWidth: 1.5,
		      strokeLinecap: "round",
		      strokeLinejoin: "round",
		      "aria-hidden": "true",
		      focusable: "false",
		      children: PATHS[name]
		    }
		  );
		}

		// src/client/components/CommentSheet.tsx
		var import_jsx_runtime2 = require("react/jsx-runtime");
		function CommentSheet(props) {
		  const { t, comments, archivedComments, resolution, activeId } = props;
		  const importCount = mergeArchivedComments(comments, archivedComments).length - comments.length;
		  const listRef = (0, import_react4.useRef)(null);
		  (0, import_react4.useEffect)(() => {
		    if (!activeId) return;
		    const container = listRef.current?.querySelector(`[data-comment-id="${CSS.escape(activeId)}"] textarea`);
		    container?.focus();
		    container?.closest("li")?.scrollIntoView({ block: "nearest" });
		  }, [activeId]);
		  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "dp-sheet", "aria-label": t("comments.title"), children: [
		    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("header", { className: "dp-sheet-head", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dp-sheet-title", children: t("comments.title") }),
		      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dp-sheet-count", children: comments.length === 1 ? t("comments.countOne") : t("comments.countMany", { count: comments.length }) }),
		      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "dp-icon-btn", "aria-label": t("common.close"), onClick: props.onClose, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Icon, { name: "close", size: 14 }) })
		    ] }),
		    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dp-sheet-content", children: [
		      comments.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "dp-empty-hint", children: t("comments.empty") }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("ul", { className: "dp-comments", ref: listRef, children: comments.map((comment, index) => {
		        const stale = resolution[comment.id] === false;
		        return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
		          "li",
		          {
		            className: `dp-comment${comment.id === activeId ? " is-active" : ""}${stale ? " is-stale" : ""}`,
		            "data-comment-id": comment.id,
		            children: [
		              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		                "button",
		                {
		                  type: "button",
		                  className: "dp-comment-index",
		                  title: t("comments.locate"),
		                  "aria-label": t("comments.locate"),
		                  disabled: !props.canLocate,
		                  onClick: () => props.onLocate(comment.id),
		                  children: index + 1
		                }
		              ),
		              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dp-comment-main", children: [
		                /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dp-comment-meta", children: [
		                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("code", { children: comment.selector }),
		                  comment.snapshot.text.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dp-comment-text", children: comment.snapshot.text }) : null
		                ] }),
		                comment.view ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "dp-comment-text", children: describeCommentView(t, comment.view) }) : null,
		                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		                  "textarea",
		                  {
		                    className: "dp-comment-note",
		                    rows: 2,
		                    value: comment.note,
		                    placeholder: t("comments.placeholder"),
		                    "aria-label": t("comments.placeholder"),
		                    onChange: (event) => props.onNote(comment.id, event.target.value)
		                  }
		                ),
		                stale ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "dp-stale", children: t("comments.stale") }) : null,
		                /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dp-comment-actions", children: [
		                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "dp-link-btn", disabled: !props.canLocate, onClick: () => props.onLocate(comment.id), children: t("comments.locate") }),
		                  stale ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "dp-link-btn", disabled: !props.canLocate, onClick: () => props.onReselect(comment.id), children: t("comments.reselect") }) : null,
		                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "dp-link-btn is-danger", onClick: () => props.onDelete(comment.id), children: t("comments.delete") })
		                ] })
		              ] })
		            ]
		          },
		          comment.id
		        );
		      }) }),
		      archivedComments.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("details", { className: "dp-comment-archive", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("summary", { children: t("comments.archive", { count: archivedComments.length }) }),
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: t("comments.archiveHint") }),
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("ul", { children: archivedComments.map((comment, index) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("li", { children: [
		          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("code", { children: comment.selector }),
		          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: comment.note || t("feedback.noNote") })
		        ] }, `${comment.id}-${index}`)) }),
		        importCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "dp-secondary", onClick: props.onImportArchive, children: t("comments.importArchive", { count: importCount }) }) : null
		      ] }) : null,
		      props.manualExport !== null ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dp-comment-archive", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: t("comments.copyManually") }),
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		          "textarea",
		          {
		            className: "dp-comment-note",
		            "aria-label": t("comments.markdown"),
		            value: props.manualExport,
		            rows: 4,
		            readOnly: true,
		            onFocus: (event) => event.currentTarget.select()
		          }
		        )
		      ] }) : null
		    ] }),
		    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("footer", { className: "dp-sheet-foot", children: [
		      comments.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dp-foot-hint", children: t("send.countHint", { count: comments.length }) }) : null,
		      comments.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "dp-link-btn", onClick: props.onCopy, children: t("comments.copyMarkdown") }) : null,
		      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
		        "button",
		        {
		          type: "button",
		          className: "dp-send dp-send-block",
		          disabled: !props.canSend || props.sending,
		          title: t("send.hint"),
		          onClick: props.onSend,
		          children: [
		            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Icon, { name: "send", size: 14 }),
		            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("send.action") })
		          ]
		        }
		      )
		    ] })
		  ] });
		}

		// src/client/components/Toolbar.tsx
		var import_jsx_runtime3 = require("react/jsx-runtime");
		var DEVICE_ICON = {
		  fill: "fill",
		  mobile: "phone",
		  tablet: "tablet",
		  desktop: "desktop"
		};
		var DEVICE_LABEL = {
		  fill: "device.fill",
		  mobile: "device.mobile",
		  tablet: "device.tablet",
		  desktop: "device.desktop"
		};
		function percent(zoom) {
		  return `${Math.round(zoom * 100)}%`;
		}
		function Toolbar(props) {
		  const { t } = props;
		  const fixed = props.fixed;
		  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dp-toolbar", role: "toolbar", "aria-label": t("tab.title"), children: [
		    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dp-seg", role: "group", "aria-label": t("device.label"), children: DEVICE_PRESETS.map((preset) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
		      "button",
		      {
		        type: "button",
		        className: "dp-icon-btn",
		        "aria-pressed": props.device === preset.id,
		        title: t(DEVICE_LABEL[preset.id]),
		        "aria-label": t(DEVICE_LABEL[preset.id]),
		        onClick: () => props.onDevice(preset.id),
		        children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Icon, { name: DEVICE_ICON[preset.id] })
		      },
		      preset.id
		    )) }),
		    fixed ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dp-zoom", role: "group", "aria-label": t("zoom.value"), children: [
		      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
		        "button",
		        {
		          type: "button",
		          className: "dp-icon-btn",
		          title: t("zoom.out"),
		          "aria-label": t("zoom.out"),
		          onClick: () => props.onZoom(Math.max(0.25, Math.round((props.zoom - 0.1) * 100) / 100)),
		          children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Icon, { name: "minus", size: 14 })
		        }
		      ),
		      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
		        "button",
		        {
		          type: "button",
		          className: `dp-zoom-value${props.fit ? " is-muted" : ""}`,
		          title: t("zoom.fit"),
		          "aria-label": t("zoom.fit"),
		          onClick: props.onFit,
		          children: props.fit ? t("zoom.fit") : percent(props.zoom)
		        }
		      ),
		      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
		        "button",
		        {
		          type: "button",
		          className: "dp-icon-btn",
		          title: t("zoom.in"),
		          "aria-label": t("zoom.in"),
		          onClick: () => props.onZoom(Math.min(2, Math.round((props.zoom + 0.1) * 100) / 100)),
		          children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Icon, { name: "plus", size: 14 })
		        }
		      )
		    ] }) : null,
		    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dp-toolbar-spacer" }),
		    props.variant && props.variant.count > 1 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dp-variant", title: t("feedback.variant"), children: props.variant.name }) : null,
		    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
		      "button",
		      {
		        type: "button",
		        className: props.annotate ? "dp-annotate-active" : "dp-icon-btn",
		        title: props.annotate ? t("annotate.off") : t("annotate.on"),
		        "aria-label": props.annotate ? t("annotate.off") : t("annotate.on"),
		        "aria-pressed": props.annotate,
		        disabled: !props.canAnnotate && !props.annotate,
		        onClick: props.onAnnotate,
		        children: [
		          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Icon, { name: "annotate" }),
		          props.annotate ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("annotate.off") }) : null
		        ]
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
		      "button",
		      {
		        type: "button",
		        className: "dp-icon-btn dp-badge-btn",
		        title: t("comments.title"),
		        "aria-label": t("comments.title"),
		        "aria-expanded": props.commentsOpen,
		        onClick: props.onToggleComments,
		        children: [
		          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Icon, { name: "comment" }),
		          props.commentCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dp-badge", children: props.commentCount }) : null
		        ]
		      }
		    ),
		    props.tweakCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
		      "button",
		      {
		        type: "button",
		        className: "dp-icon-btn",
		        title: t("tweaks.title"),
		        "aria-label": t("tweaks.title"),
		        "aria-expanded": props.tweaksOpen,
		        onClick: props.onToggleTweaks,
		        children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Icon, { name: "sliders" })
		      }
		    ) : null,
		    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
		      "button",
		      {
		        type: "button",
		        className: "dp-icon-btn",
		        title: t("status.reload"),
		        "aria-label": t("status.reload"),
		        onClick: props.onReload,
		        children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Icon, { name: "refresh" })
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
		      "select",
		      {
		        className: "dp-lang",
		        value: props.language,
		        title: t("language.label"),
		        "aria-label": t("language.label"),
		        onChange: (event) => props.onLanguage(event.target.value === "en" ? "en" : "zh"),
		        children: [
		          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "zh", children: "\u4E2D\u6587" }),
		          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "en", children: "English" })
		        ]
		      }
		    )
		  ] });
		}

		// src/client/components/TweakPopover.tsx
		var import_react5 = require("react");
		var import_jsx_runtime4 = require("react/jsx-runtime");
		function shownValue(control, local) {
		  return local[control.id] ?? control.value;
		}
		function Control({
		  group,
		  control,
		  local,
		  onSet
		}) {
		  const id = `${group.id}-${control.id}`;
		  const value = shownValue(control, local);
		  switch (control.kind) {
		    case "slider":
		      return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { className: "dp-control", htmlFor: id, children: [
		        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { className: "dp-control-label", children: [
		          control.label,
		          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { className: "dp-control-value", children: [
		            String(value),
		            control.unit ?? ""
		          ] })
		        ] }),
		        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
		          "input",
		          {
		            id,
		            type: "range",
		            min: control.min,
		            max: control.max,
		            step: control.step,
		            value: Number(value),
		            onChange: (event) => onSet(group.id, control.id, Number(event.target.value))
		          }
		        )
		      ] });
		    case "color":
		      return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { className: "dp-control dp-control-row", htmlFor: id, children: [
		        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dp-control-label", children: control.label }),
		        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { className: "dp-color", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
		            "input",
		            {
		              id,
		              type: "color",
		              value: /^#[0-9a-f]{6}$/i.test(String(value)) ? String(value) : "#000000",
		              onChange: (event) => onSet(group.id, control.id, event.target.value)
		            }
		          ),
		          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("code", { children: String(value) })
		        ] })
		      ] });
		    case "toggle":
		      return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { className: "dp-control dp-control-row", htmlFor: id, children: [
		        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dp-control-label", children: control.label }),
		        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
		          "input",
		          {
		            id,
		            type: "checkbox",
		            checked: Boolean(value),
		            onChange: (event) => onSet(group.id, control.id, event.target.checked)
		          }
		        )
		      ] });
		    case "select":
		      return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { className: "dp-control dp-control-row", htmlFor: id, children: [
		        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dp-control-label", children: control.label }),
		        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("select", { id, value: String(value), onChange: (event) => onSet(group.id, control.id, event.target.value), children: control.options.map((option) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("option", { value: option.value, children: option.label }, option.value)) })
		      ] });
		    default:
		      return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_jsx_runtime4.Fragment, {});
		  }
		}
		function TweakPopover({ t, groups, onSet, onReset, onClose }) {
		  const [local, setLocal] = (0, import_react5.useState)({});
		  const visible = groups.filter((group) => group.visible && group.controls.length > 0);
		  const update = (groupId, controlId, value) => {
		    setLocal((previous) => ({ ...previous, [controlId]: value }));
		    onSet(groupId, controlId, value);
		  };
		  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("section", { className: "dp-tweaks", "aria-label": t("tweaks.title"), role: "dialog", children: [
		    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("header", { className: "dp-sheet-head", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dp-sheet-title", children: t("tweaks.title") }),
		      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", className: "dp-icon-btn", "aria-label": t("common.close"), onClick: onClose, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(Icon, { name: "close", size: 14 }) })
		    ] }),
		    visible.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "dp-empty-hint", children: t("tweaks.empty") }) : visible.map((group) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dp-tweak-group", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dp-tweak-head", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("h4", { children: group.label }),
		        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
		          "button",
		          {
		            type: "button",
		            className: "dp-link-btn",
		            onClick: () => {
		              setLocal({});
		              onReset(group.id);
		            },
		            children: t("tweaks.reset")
		          }
		        )
		      ] }),
		      group.controls.map((control) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(Control, { group, control, local, onSet: update }, control.id))
		    ] }, group.id))
		  ] });
		}

		// src/client/DesignSurface.tsx
		var import_jsx_runtime5 = require("react/jsx-runtime");
		function readWidgetState(key) {
		  try {
		    const raw = window.sessionStorage.getItem(`${WIDGET_STORAGE_PREFIX}${key}`);
		    if (!raw) return null;
		    const parsed = JSON.parse(raw);
		    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : null;
		  } catch {
		    return null;
		  }
		}
		function writeWidgetState(key, state) {
		  try {
		    window.sessionStorage.setItem(`${WIDGET_STORAGE_PREFIX}${key}`, JSON.stringify(state ?? null));
		  } catch {
		  }
		}
		function newCommentId() {
		  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
		}
		function DesignSurface(props) {
		  const { ctx, sessionId, document: document2, enabled, commentKey } = props;
		  const t = useTranslate();
		  const language = useLanguage();
		  const hostScheme = useColorScheme();
		  const [device, setDevice] = (0, import_react6.useState)("fill");
		  const [fit, setFit] = (0, import_react6.useState)(true);
		  const [zoom, setZoom] = (0, import_react6.useState)(1);
		  const [reviewView, setReviewView] = (0, import_react6.useState)(null);
		  const [reviewing, setReviewing] = (0, import_react6.useState)(false);
		  const scheme = reviewView?.scheme ?? props.scheme ?? hostScheme;
		  const [locateRequest, setLocateRequest] = (0, import_react6.useState)(null);
		  const [reselect, setReselect] = (0, import_react6.useState)(null);
		  const [panel, setPanel] = (0, import_react6.useState)(null);
		  const [activeComment, setActiveComment] = (0, import_react6.useState)(null);
		  const [toast, setToast] = (0, import_react6.useState)(null);
		  const [sending, setSending] = (0, import_react6.useState)(false);
		  const [manualExport, setManualExport] = (0, import_react6.useState)(null);
		  const [timedOutFrame, setTimedOutFrame] = (0, import_react6.useState)(null);
		  const [stage, setStage] = (0, import_react6.useState)({ w: 0, h: 0 });
		  const stageRef = (0, import_react6.useRef)(null);
		  const iframeRef = (0, import_react6.useRef)(null);
		  const [comments, setComments, unsaved] = useComments(commentKey);
		  const [archivedComments] = useComments(props.legacyCommentKey);
		  const closeComments = () => {
		    setPanel(null);
		    setManualExport(null);
		    setReselect(null);
		    props.onAnnotate(false);
		  };
		  (0, import_react6.useEffect)(() => {
		    if (!toast) return;
		    const timer = window.setTimeout(() => setToast(null), 3600);
		    return () => window.clearTimeout(timer);
		  }, [toast]);
		  (0, import_react6.useEffect)(() => {
		    const element = stageRef.current;
		    if (!element) return;
		    const observer = new ResizeObserver((entries2) => {
		      const rect = entries2[0]?.contentRect;
		      if (rect) setStage({ w: rect.width, h: rect.height });
		    });
		    observer.observe(element);
		    return () => observer.disconnect();
		  }, []);
		  const displayedDevice = reviewView?.device ?? device;
		  const displayedFit = reviewView?.fit ?? fit;
		  const displayedZoom = reviewView?.scale ?? zoom;
		  const preset = reviewView ?? DEVICE_PRESETS.find((candidate) => candidate.id === device) ?? DEVICE_PRESETS[0];
		  const fixed = preset.width > 0 && preset.height > 0;
		  const fitScale = fixed ? Math.max(0.25, Math.min(1, (stage.w - 48) / preset.width)) : 1;
		  const scale = fixed ? displayedFit ? fitScale : displayedZoom : 1;
		  const captureView = (variant2) => ({
		    device: displayedDevice,
		    width: iframeRef.current?.clientWidth ?? (fixed ? preset.width : Math.round(stage.w)),
		    height: iframeRef.current?.clientHeight ?? (fixed ? preset.height : Math.round(stage.h)),
		    scale,
		    fit: displayedFit,
		    scheme,
		    ...variant2 === void 0 ? {} : { variant: variant2 }
		  });
		  const pinSignature = JSON.stringify(comments.map(
		    (comment) => [comment.id, comment.selector, comment.view?.variant, comment.snapshot]
		  ));
		  const pinTargets = (0, import_react6.useMemo)(
		    () => comments.map((comment) => ({
		      id: comment.id,
		      selector: comment.selector,
		      snapshot: comment.snapshot,
		      variant: comment.view?.variant
		    })),
		    [pinSignature]
		  );
		  const frameSource = (0, import_react6.useMemo)(() => document2.canPreview && document2.html !== null ? { html: document2.html, commentKey, sessionId, revision: document2.frameRevision } : null, [document2.canPreview, document2.html, commentKey, sessionId, document2.frameRevision]);
		  const [frame, setFrame] = (0, import_react6.useState)(null);
		  const frameUrl = frame?.source === frameSource ? frame.url : null;
		  const live = (0, import_react6.useRef)({ scheme, language, annotate: props.annotate, pinTargets, key: commentKey });
		  live.current = { scheme, language, annotate: props.annotate, pinTargets, key: commentKey };
		  (0, import_react6.useEffect)(() => {
		    if (!frameSource) {
		      setFrame(null);
		      return;
		    }
		    const current2 = live.current;
		    const payload = {
		      v: 1,
		      scheme: current2.scheme,
		      language: current2.language,
		      mode: current2.annotate ? "annotate" : "browse",
		      comments: current2.pinTargets,
		      widgetState: readWidgetState(current2.key)
		    };
		    const html = buildFrameDocument({
		      html: frameSource.html,
		      bridgeCode: BRIDGE_CODE,
		      payload,
		      scheme: current2.scheme,
		      csp: DESIGN_CSP
		    });
		    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
		    setFrame({ source: frameSource, url });
		    return () => URL.revokeObjectURL(url);
		  }, [frameSource]);
		  const mode = props.annotate ? "annotate" : "browse";
		  const handlePick = (pick) => {
		    if (!frameUrl || !props.annotate) return;
		    const target = reselect?.key === commentKey ? comments.find((comment2) => comment2.id === reselect.id) : void 0;
		    const comment = {
		      id: target?.id ?? newCommentId(),
		      kind: "element",
		      selector: pick.selector,
		      snapshot: pick.snapshot,
		      note: target?.note ?? "",
		      createdAt: target?.createdAt ?? Date.now(),
		      view: captureView(pick.variant),
		      ...pick.interaction ? { interaction: pick.interaction } : {}
		    };
		    if (target) {
		      setComments((previous) => previous.map((item) => item.id === target.id ? { ...comment, note: item.note } : item));
		      setReselect(null);
		      props.onAnnotate(false);
		    } else {
		      setComments((previous) => [...previous, comment].slice(-MAX_COMMENTS));
		    }
		    setActiveComment(comment.id);
		    setPanel("comments");
		  };
		  const deliver = (0, import_react6.useCallback)(
		    async (text) => {
		      const result = await prefillMessage(ctx, sessionId, text);
		      setToast({
		        text: result === "applied" ? t("send.sent") : result === "copied" ? t("send.copied") : t("send.failed"),
		        tone: result === "failed" ? "error" : "info"
		      });
		      return result;
		    },
		    [ctx, sessionId, t]
		  );
		  const bridge = useBridge(
		    iframeRef,
		    { scheme, language, mode, comments: pinTargets },
		    {
		      onPick: handlePick,
		      onEscape: () => {
		        setReselect(null);
		        props.onAnnotate(false);
		      },
		      onFollowUp: (prompt) => {
		        void deliver(prompt);
		      },
		      onOpenExternal: (href) => {
		        try {
		          const url = new URL(href);
		          if (url.protocol === "http:" || url.protocol === "https:") {
		            window.open(url.href, "_blank", "noopener,noreferrer");
		          }
		        } catch {
		        }
		      },
		      onWidgetState: (state) => {
		        writeWidgetState(commentKey, state);
		      }
		    }
		  );
		  (0, import_react6.useLayoutEffect)(() => {
		    bridge.reset();
		    setReviewView(null);
		    setReviewing(false);
		    setLocateRequest(null);
		  }, [frameUrl, bridge.reset]);
		  const frameConnected = frameUrl !== null && bridge.state.connected;
		  (0, import_react6.useEffect)(() => {
		    if (!frameUrl || bridge.state.connected) return;
		    const timer = window.setTimeout(() => setTimedOutFrame(frameUrl), BRIDGE_TIMEOUT_MS);
		    return () => window.clearTimeout(timer);
		  }, [frameUrl, bridge.state.connected]);
		  (0, import_react6.useEffect)(() => {
		    if (!props.bindRefresh) return void 0;
		    return props.bindRefresh(document2.reload);
		  }, [props.bindRefresh, document2.reload]);
		  const locate = (id) => {
		    const target = comments.find((comment) => comment.id === id);
		    if (!target) return;
		    setReviewView(target.view ?? null);
		    setPanel("comments");
		    setLocateRequest({ id });
		  };
		  (0, import_react6.useEffect)(() => {
		    if (!locateRequest || !frameConnected) return;
		    const target = comments.find((comment) => comment.id === locateRequest.id);
		    if (target) {
		      bridge.send({ v: PROTOCOL_VERSION, type: "scroll-to", id: target.id, interaction: target.interaction });
		      if (target.interaction || target.view) setReviewing(true);
		    }
		    setLocateRequest(null);
		  }, [locateRequest, frameConnected, bridge.send, comments]);
		  const returnToPreview = () => {
		    bridge.send({ v: PROTOCOL_VERSION, type: "return-to-preview" });
		    setLocateRequest(null);
		    setReviewView(null);
		    setReviewing(false);
		  };
		  const selectAgain = (id) => {
		    const target = comments.find((comment) => comment.id === id);
		    if (!target) return;
		    locate(id);
		    setReselect({ id, key: commentKey });
		    setPanel(null);
		    props.onAnnotate(true);
		  };
		  const updateNote = (0, import_react6.useCallback)(
		    (id, note) => {
		      setComments((previous) => previous.map((comment) => comment.id === id ? { ...comment, note } : comment));
		    },
		    [setComments]
		  );
		  const removeComment = (0, import_react6.useCallback)(
		    (id) => {
		      setComments((previous) => previous.filter((comment) => comment.id !== id));
		      setActiveComment((current2) => current2 === id ? null : current2);
		    },
		    [setComments]
		  );
		  const feedback = () => {
		    const view = captureView(bridge.state.variant?.name);
		    return buildFeedback({
		      t,
		      path: props.feedbackPath,
		      viewport: `${view.width}\xD7${view.height} (${Math.round(view.scale * 100)}%)`,
		      scheme,
		      variant: bridge.state.variant,
		      tweaks: bridge.state.tweaks,
		      comments,
		      resolution: bridge.state.resolution
		    });
		  };
		  const exportComments = async () => {
		    const text = feedback();
		    if (await copyFeedback(text) === "copied") {
		      setManualExport(null);
		      setToast({ text: t("send.copied"), tone: "info" });
		    } else {
		      setManualExport(text);
		    }
		  };
		  const send = async () => {
		    if (comments.length === 0) {
		      setToast({ text: t("send.nothing"), tone: "error" });
		      return;
		    }
		    setSending(true);
		    try {
		      if (await deliver(feedback()) !== "failed") closeComments();
		    } finally {
		      setSending(false);
		    }
		  };
		  const variant = bridge.state.variant;
		  const visibleTweaks = bridge.state.tweaks.filter((group) => group.visible).length;
		  const placeholder = (() => {
		    if (!enabled) {
		      return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dp-empty", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Icon, { name: "warning", size: 20 }),
		        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { children: t("empty.scriptsDisabled") })
		      ] });
		    }
		    if (document2.error) {
		      const code = document2.error?.code;
		      const message = code === "not-utf8" ? t("empty.notUtf8") : code === "workspace-file/too-large" ? t("empty.tooLarge") : code === "workspace-file/not-found" ? t("empty.gone") : t("empty.readFailed");
		      return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dp-empty dp-read-error", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Icon, { name: "warning", size: 20 }),
		        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { children: message }),
		        code ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("code", { className: "dp-empty-code", children: code }) : null,
		        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dp-empty-actions", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "dp-secondary", onClick: document2.reload, children: t("empty.retry") }),
		          props.onOpenHtmlPreview ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "dp-secondary", onClick: props.onOpenHtmlPreview, children: t("status.openInHtmlPreview") }) : null
		        ] })
		      ] });
		    }
		    if (!frameUrl) {
		      return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dp-empty", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "dp-spinner", "aria-hidden": "true" }),
		        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { children: t("status.loading") })
		      ] });
		    }
		    return null;
		  })();
		  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dp-root", "data-dpr-root": true, "data-dp-seat": props.seat, children: [
		    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
		      Toolbar,
		      {
		        t,
		        device: displayedDevice,
		        onDevice: (next) => {
		          returnToPreview();
		          setDevice(next);
		        },
		        fixed,
		        fit: displayedFit,
		        zoom: displayedZoom,
		        onFit: () => {
		          if (reviewView) setReviewView({ ...reviewView, fit: true });
		          else setFit(true);
		        },
		        onZoom: (next) => {
		          if (reviewView) setReviewView({ ...reviewView, fit: false, scale: next });
		          else {
		            setFit(false);
		            setZoom(next);
		          }
		        },
		        annotate: props.annotate,
		        onAnnotate: () => {
		          setReselect(null);
		          props.onAnnotate(!props.annotate);
		        },
		        canAnnotate: frameConnected,
		        commentCount: comments.length,
		        commentsOpen: panel === "comments",
		        onToggleComments: () => panel === "comments" ? closeComments() : setPanel("comments"),
		        tweakCount: frameConnected ? visibleTweaks : 0,
		        tweaksOpen: panel === "tweaks",
		        onToggleTweaks: () => setPanel((current2) => current2 === "tweaks" ? null : "tweaks"),
		        variant: frameConnected ? variant : null,
		        language,
		        onLanguage: (next) => setLanguage(next),
		        onReload: document2.reload
		      }
		    ),
		    reviewing ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dp-banner", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: t("comments.savedView") }),
		      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "dp-link-btn", onClick: returnToPreview, children: t("comments.followPreview") })
		    ] }) : null,
		    bridge.state.relativeAssets && bridge.state.relativeAssets.count > 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dp-banner", role: "status", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: t("status.relativeAssets", { count: bridge.state.relativeAssets.count }) }),
		      bridge.state.relativeAssets.samples.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("details", { className: "dp-relative-assets", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("summary", { children: t("status.assetDetails") }),
		        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("ul", { children: bridge.state.relativeAssets.samples.map((path) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("code", { children: path }) }, path)) })
		      ] }) : null,
		      props.onOpenHtmlPreview ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "dp-link-btn", onClick: props.onOpenHtmlPreview, children: t("status.openInHtmlPreview") }) : null
		    ] }) : null,
		    frameUrl && frameUrl === timedOutFrame && !bridge.state.connected ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dp-banner is-error", role: "status", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: t("status.bridgeTimeout") }),
		      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "dp-link-btn", onClick: document2.reload, children: t("empty.retry") })
		    ] }) : null,
		    unsaved ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dp-banner is-error", role: "status", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: t("comments.unsaved") }),
		      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "dp-link-btn", onClick: () => retrySavingComments(commentKey), children: t("comments.retrySave") }),
		      comments.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "dp-link-btn", onClick: () => {
		        setPanel("comments");
		        void exportComments();
		      }, children: t("comments.copyMarkdown") }) : null
		    ] }) : null,
		    bridge.state.scriptError ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dp-banner is-error", role: "status", title: bridge.state.scriptError, children: [
		      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: t("status.scriptError") }),
		      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("code", { children: bridge.state.scriptError.slice(0, 120) })
		    ] }) : null,
		    props.updateAvailable ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dp-banner", role: "status", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: t("status.updateAvailable") }),
		      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "dp-link-btn", onClick: document2.reload, children: t("status.reload") })
		    ] }) : null,
		    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dp-stage", ref: stageRef, children: [
		      placeholder,
		      frameUrl ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
		        "div",
		        {
		          className: "dp-frame-wrap",
		          style: fixed ? { width: `${preset.width * scale}px`, height: `${preset.height * scale}px` } : { width: "100%", height: "100%" },
		          children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
		            "iframe",
		            {
		              ref: iframeRef,
		              className: "dp-frame",
		              title: props.title,
		              sandbox: "allow-scripts",
		              src: frameUrl,
		              style: fixed ? {
		                width: `${preset.width}px`,
		                height: `${preset.height}px`,
		                transform: `scale(${scale})`,
		                transformOrigin: "top left"
		              } : { width: "100%", height: "100%" }
		            },
		            frameUrl
		          )
		        }
		      ) : null,
		      frameConnected && props.annotate ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "dp-annotate-hint", children: t(reselect?.key === commentKey ? "comments.reselectHint" : "annotate.hint") }) : null
		    ] }),
		    panel === "comments" ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
		      CommentSheet,
		      {
		        t,
		        comments,
		        archivedComments: enabled && document2.status === "ready" ? archivedComments : [],
		        resolution: bridge.state.resolution,
		        activeId: activeComment,
		        canSend: comments.length > 0,
		        sending,
		        canLocate: frameConnected,
		        manualExport,
		        onSend: () => void send(),
		        onCopy: () => void exportComments(),
		        onNote: updateNote,
		        onDelete: removeComment,
		        onLocate: locate,
		        onReselect: selectAgain,
		        onImportArchive: () => setComments((current2) => mergeArchivedComments(current2, archivedComments)),
		        onClose: closeComments
		      }
		    ) : null,
		    panel === "tweaks" && frameConnected ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
		      TweakPopover,
		      {
		        t,
		        groups: bridge.state.tweaks,
		        onSet: (groupId, controlId, value) => bridge.send({ v: PROTOCOL_VERSION, type: "tweak-set", groupId, controlId, value }),
		        onReset: (groupId) => bridge.send({ v: PROTOCOL_VERSION, type: "tweak-reset", groupId }),
		        onClose: () => setPanel(null)
		      }
		    ) : null,
		    toast ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: `dp-toast${toast.tone === "error" ? " is-error" : ""}`, role: "status", children: toast.text }) : null
		  ] });
		}

		// src/client/fence.ts
		var MAX_FENCE_CHARS = 4096;
		var MAX_PATH_CHARS = 1024;
		var MIN_HEIGHT = 360;
		var MAX_HEIGHT = 900;
		function clampHeight(value) {
		  return Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, Math.round(value)));
		}
		function cleanPath(value) {
		  let path = value.trim();
		  if (path.startsWith('"') && path.endsWith('"') || path.startsWith("'") && path.endsWith("'")) {
		    path = path.slice(1, -1).trim();
		  }
		  return path;
		}
		function isHtmlPath(path) {
		  if (path.length === 0 || path.length > MAX_PATH_CHARS) return false;
		  if (path.includes("\0") || path.includes("\n") || path.includes("\r")) return false;
		  return /\.html?$/i.test(path);
		}
		function fromJson(text) {
		  let value;
		  try {
		    value = JSON.parse(text);
		  } catch {
		    return null;
		  }
		  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
		  const record = value;
		  const path = typeof record["path"] === "string" ? cleanPath(record["path"]) : "";
		  if (!isHtmlPath(path)) return null;
		  const rawTitle = record["title"];
		  const title = typeof rawTitle === "string" && rawTitle.trim().length > 0 ? rawTitle.trim() : void 0;
		  const rawHeight = record["height"];
		  const height = typeof rawHeight === "number" && Number.isFinite(rawHeight) ? clampHeight(rawHeight) : void 0;
		  return { path, ...title === void 0 ? {} : { title }, ...height === void 0 ? {} : { height } };
		}
		function parseDesignFence(code) {
		  const text = code.trim();
		  if (text.length === 0 || text.length > MAX_FENCE_CHARS) return null;
		  if (text.startsWith("{")) return fromJson(text);
		  let path = "";
		  let title;
		  let height;
		  for (const rawLine of text.split(/\r?\n/)) {
		    const line = rawLine.trim();
		    if (line.length === 0) continue;
		    const match = /^(path|title|height)\s*[:=]\s*(.*)$/i.exec(line);
		    if (match) {
		      const value = match[2] ?? "";
		      switch (match[1]?.toLowerCase()) {
		        case "path":
		          path = cleanPath(value);
		          break;
		        case "title": {
		          const trimmed = value.trim();
		          title = trimmed.length > 0 ? trimmed : void 0;
		          break;
		        }
		        case "height": {
		          const parsed = Number(value);
		          if (value.trim().length > 0 && Number.isFinite(parsed)) height = clampHeight(parsed);
		          break;
		        }
		      }
		      continue;
		    }
		    if (path.length === 0) path = cleanPath(line);
		  }
		  if (!isHtmlPath(path)) return null;
		  return { path, ...title === void 0 ? {} : { title }, ...height === void 0 ? {} : { height } };
		}

		// src/client/hooks/useDesignDocument.ts
		var import_react7 = require("react");
		function describeError(error) {
		  const record = error;
		  const code = typeof record?.code === "string" ? record.code : void 0;
		  const message = typeof record?.message === "string" && record.message.length > 0 ? record.message : "read failed";
		  return { code, message };
		}
		function useBytesDocument(ctx, sessionId, path, version, enabled) {
		  const target = (0, import_react7.useMemo)(() => ({ ctx, sessionId, path }), [ctx, sessionId, path]);
		  const [result, setResult] = (0, import_react7.useState)();
		  const [read, setRead] = (0, import_react7.useState)({ check: 0, reload: 0 });
		  (0, import_react7.useEffect)(() => {
		    if (!enabled) return;
		    const fail = (error) => {
		      setResult((previous) => ({
		        target,
		        status: "error",
		        error,
		        loaded: previous?.target === target ? previous.loaded : void 0
		      }));
		    };
		    const remote = workspaceFilesOf(target.ctx);
		    if (remote === void 0) {
		      fail({ code: "no-remote", message: "workspace files are unavailable" });
		      return;
		    }
		    if (!target.path) {
		      fail({ code: "no-address", message: "no file path" });
		      return;
		    }
		    const controller = new AbortController();
		    setResult((previous) => previous?.target === target ? { ...previous, status: "loading" } : { target, status: "loading", error: null });
		    remote.readBytes(target.sessionId, target.path, {}, controller.signal).then((result2) => {
		      if (controller.signal.aborted) return;
		      if (!result2.ok) {
		        fail({ code: result2.error.code, message: result2.error.message });
		        return;
		      }
		      let text;
		      try {
		        text = new TextDecoder("utf-8", { fatal: true }).decode(result2.value.data);
		      } catch {
		        fail({ code: "not-utf8", message: "not valid UTF-8" });
		        return;
		      }
		      setResult({
		        target,
		        status: "ready",
		        error: null,
		        loaded: { html: text, absolutePath: result2.value.absolutePath, frameRevision: read.reload }
		      });
		    }).catch((cause) => {
		      if (controller.signal.aborted) return;
		      fail(describeError(cause));
		    });
		    return () => controller.abort();
		  }, [target, version, enabled, read]);
		  const refresh = (0, import_react7.useCallback)(() => setRead((value) => ({ ...value, check: value.check + 1 })), []);
		  const reload = (0, import_react7.useCallback)(() => setRead((value) => ({ ...value, reload: value.reload + 1 })), []);
		  const current2 = result?.target === target ? result : void 0;
		  return {
		    status: enabled ? current2?.status ?? "loading" : "idle",
		    html: current2?.loaded?.html ?? null,
		    canPreview: enabled && current2?.loaded !== void 0 && current2.error === null,
		    error: current2?.error ?? null,
		    frameRevision: current2?.loaded?.frameRevision ?? 0,
		    absolutePath: current2?.loaded?.absolutePath,
		    refresh,
		    reload
		  };
		}
		function useDesignDocument(ctx, sessionId, address, version, enabled) {
		  const ref = parseFileAddress(address);
		  return useBytesDocument(ctx, sessionId, ref?.path, version, enabled);
		}
		function useDesignPathDocument(ctx, sessionId, path, version, enabled) {
		  return useBytesDocument(ctx, sessionId, path.length > 0 ? path : void 0, version, enabled);
		}

		// src/client/DesignCard.tsx
		var import_jsx_runtime6 = require("react/jsx-runtime");
		function basename(path) {
		  const clean = path.split(/[?#]/, 1)[0] ?? path;
		  const slash = clean.lastIndexOf("/");
		  const name = clean.slice(slash + 1);
		  return name.length > 0 ? name : clean;
		}
		function makeDesignFence(ctx) {
		  return function DesignFence(props) {
		    const t = useTranslate();
		    const parsed = (0, import_react8.useMemo)(
		      () => props.streaming === true ? null : parseDesignFence(props.code),
		      [props.code, props.streaming]
		    );
		    const enabled = useDeveloperTools(ctx);
		    const domScheme = useColorScheme();
		    const scheme = props.useTheme?.((snapshot) => snapshot.active.colorScheme) ?? domScheme;
		    const [annotate, setAnnotate] = (0, import_react8.useState)(false);
		    const [expanded, setExpanded] = (0, import_react8.useState)(false);
		    const document2 = useDesignPathDocument(
		      ctx,
		      props.sessionId,
		      parsed?.path ?? "",
		      void 0,
		      enabled && parsed !== null
		    );
		    const path = parsed?.path ?? "";
		    const absolutePath = document2.absolutePath;
		    const commentKey = (0, import_react8.useMemo)(
		      () => commentKeyOf(
		        absolutePath,
		        `fence:${path}`,
		        document2.html === null ? "pending" : revisionOf(document2.html)
		      ),
		      [absolutePath, document2.html, path]
		    );
		    const address = (0, import_react8.useMemo)(
		      () => absolutePath === void 0 ? void 0 : fileAddressOf(props.sessionId, absolutePath),
		      [absolutePath, props.sessionId]
		    );
		    const openInHtmlPreview = (0, import_react8.useMemo)(
		      () => address === void 0 ? void 0 : () => ctx.sidebarRight.openResource(address, { kind: "text" }),
		      [address, ctx]
		    );
		    const openInTab = (0, import_react8.useMemo)(
		      () => address === void 0 ? void 0 : () => ctx.sidebarRight.openResource(address, { kind: DESIGN_KIND }),
		      [address, ctx]
		    );
		    (0, import_react8.useEffect)(() => {
		      if (annotate || parsed === null || props.streaming === true) return void 0;
		      const onFocus = () => document2.refresh();
		      window.addEventListener("focus", onFocus);
		      return () => window.removeEventListener("focus", onFocus);
		    }, [annotate, document2.refresh, parsed, props.streaming]);
		    if (props.streaming === true || parsed === null) return props.children ?? null;
		    const title = parsed.title ?? basename(parsed.path);
		    const height = !expanded && parsed.height !== void 0 ? { height: `${parsed.height}px` } : void 0;
		    return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("figure", { className: `dp-card${expanded ? " is-expanded" : ""}`, style: height, "data-dpr-card": true, "aria-label": title, children: [
		      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("figcaption", { className: "dp-card-head", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Icon, { name: "desktop", size: 14 }),
		        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dp-card-title", children: title }),
		        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dp-card-path", title: parsed.path, children: parsed.path }),
		        openInTab ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
		          "button",
		          {
		            type: "button",
		            className: "dp-card-btn",
		            title: t("card.openTab"),
		            "aria-label": t("card.openTab"),
		            onClick: openInTab,
		            children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Icon, { name: "external", size: 13 })
		          }
		        ) : null,
		        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
		          "button",
		          {
		            type: "button",
		            className: "dp-card-btn",
		            "aria-expanded": expanded,
		            onClick: () => setExpanded((value) => !value),
		            children: [
		              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Icon, { name: expanded ? "minus" : "plus", size: 13 }),
		              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: expanded ? t("card.collapse") : t("card.expand") })
		            ]
		          }
		        )
		      ] }),
		      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
		        DesignSurface,
		        {
		          ctx,
		          sessionId: props.sessionId,
		          title,
		          document: document2,
		          enabled,
		          annotate,
		          onAnnotate: setAnnotate,
		          updateAvailable: false,
		          commentKey,
		          legacyCommentKey: commentKeyOf(absolutePath, `fence:${path}`),
		          feedbackPath: absolutePath ?? parsed.path,
		          scheme,
		          seat: "card",
		          onOpenHtmlPreview: openInHtmlPreview
		        }
		      )
		    ] });
		  };
		}

		// src/client/DesignTab.tsx
		var import_react9 = require("react");
		var import_jsx_runtime7 = require("react/jsx-runtime");
		function makeDesignTab(ctx) {
		  return function DesignTab(props) {
		    const { sessionId } = props;
		    const { tab } = props.useTabInfo();
		    const info = props.useResource(tab.contentId);
		    const file = parseFileAddress(tab.contentId);
		    const version = info.value?.version;
		    const enabled = useDeveloperTools(ctx);
		    const domScheme = useColorScheme();
		    const scheme = props.useTheme?.((snapshot) => snapshot.active.colorScheme) ?? domScheme;
		    const [annotate, setAnnotate] = (0, import_react9.useState)(false);
		    const appliedVersion = (0, import_react9.useRef)(void 0);
		    if (!annotate) appliedVersion.current = version;
		    const suspended = annotate;
		    const docVersion = suspended ? appliedVersion.current : version;
		    const document2 = useDesignDocument(ctx, sessionId, tab.contentId, docVersion, enabled);
		    const revision = (0, import_react9.useMemo)(() => document2.html === null ? "pending" : revisionOf(document2.html), [document2.html]);
		    const absolutePath = document2.absolutePath ?? info.value?.absolutePath;
		    const commentKey = commentKeyOf(absolutePath, tab.contentId, revision);
		    const legacyCommentKey = commentKeyOf(absolutePath, tab.contentId);
		    const updateAvailable = suspended && version !== appliedVersion.current;
		    const bindRefresh = (0, import_react9.useCallback)(
		      (reload) => tab.actions.bindCommands({ refresh: reload }),
		      [tab.actions]
		    );
		    const openInHtmlPreview = (0, import_react9.useCallback)(() => {
		      ctx.sidebarRight.openResource(tab.contentId, { kind: "text" });
		    }, [ctx, tab.contentId]);
		    return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
		      DesignSurface,
		      {
		        ctx,
		        sessionId,
		        title: tab.title,
		        document: document2,
		        enabled,
		        annotate,
		        onAnnotate: setAnnotate,
		        updateAvailable,
		        commentKey,
		        legacyCommentKey,
		        feedbackPath: document2.absolutePath ?? file?.path ?? tab.contentId,
		        scheme,
		        seat: "tab",
		        bindRefresh,
		        onOpenHtmlPreview: openInHtmlPreview
		      }
		    );
		  };
		}

		// src/client/MenuItem.tsx
		var import_jsx_runtime8 = require("react/jsx-runtime");
		function makeMenuItem(ctx) {
		  return function OpenAsDesignItem({ tab, dismiss, sessionId }) {
		    const t = useTranslate();
		    if (!isHtmlFileAddress(tab.contentId) || tab.kind === DESIGN_KIND) return null;
		    const mounted = ctx.sidebarRight.mounted.getSnapshot();
		    if (mounted !== void 0 && mounted !== sessionId) return null;
		    return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(
		      "button",
		      {
		        type: "button",
		        role: "menuitem",
		        className: "dp-menu-item",
		        title: t("menu.openAsDesignHint"),
		        onClick: () => {
		          ctx.sidebarRight.openResource(tab.contentId, { kind: DESIGN_KIND });
		          dismiss();
		        },
		        children: [
		          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Icon, { name: "annotate", size: 15 }),
		          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { children: t("menu.openAsDesign") })
		        ]
		      }
		    );
		  };
		}

		// src/client/styles.ts
		var DESIGN_CSS = `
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
		`;

		// src/client/index.tsx
		var inject = [
		  "slots",
		  "sidebarRightTabs",
		  "sidebarRight",
		  "resources",
		  "remote",
		  "remote.workspaceFiles",
		  "configForms",
		  "theme"
		];
		function installStyles(ctx) {
		  for (const existing of Array.from(document.querySelectorAll("style[data-dsh-design-preview]"))) existing.remove();
		  const style = document.createElement("style");
		  style.setAttribute("data-dsh-design-preview", "");
		  style.textContent = DESIGN_CSS;
		  document.head.appendChild(style);
		  ctx.effect(
		    () => () => {
		      style.remove();
		    },
		    "design-preview: styles"
		  );
		}
		function apply(ctx) {
		  const design = asDesignContext(ctx);
		  installStyles(design);
		  design.effect(
		    () => design.sidebarRightTabs.register({
		      id: PACKAGE_NAME,
		      kind: DESIGN_KIND,
		      patterns: ["*.design.html"],
		      priority: "extension",
		      keepMounted: true,
		      title: (address) => addressBasename(address),
		      canOpen: (address) => address.startsWith("dsh-resource://file/")
		    }),
		    "design-preview: tab type"
		  );
		  design.slots.inject(
		    "sidebar.right.pane.tab",
		    () => design.slots.register(
		      { name: "sidebar.right.pane.tab", key: PACKAGE_NAME },
		      makeDesignTab(design)
		    )
		  );
		  design.slots.inject(
		    "sidebar.right.tab.menu.item",
		    () => design.slots.register(
		      { name: "sidebar.right.tab.menu.item", id: "design-preview.open", order: 50 },
		      makeMenuItem(design)
		    )
		  );
		  design.slots.inject(
		    "conversation.chat.markdown.fence",
		    () => design.slots.register(
		      { name: "conversation.chat.markdown.fence", key: "design-preview", id: `${PACKAGE_NAME}/fence` },
		      makeDesignFence(design)
		    )
		  );
		}

		return module.exports;
	}
});
