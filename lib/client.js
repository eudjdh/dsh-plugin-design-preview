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
		var import_react16 = require("react");

		// src/client/DesignSurface.tsx
		var import_react14 = require("react");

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
		var DESIGN_DEPTH_BASE_STYLE = "[data-dp-screen][hidden]{display:none!important}[data-dp-screen]{scroll-margin-top:0}";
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
		  const meta = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${escapeAttribute(csp)}"><meta name="color-scheme" content="${scheme}"><style>:root{color-scheme:${scheme}}</style><style data-dsh-design-base>${DESIGN_DEPTH_BASE_STYLE}</style>` + payloadScript(payload) + bridgeScript(bridgeCode);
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
		var MAX_SCREENS = 64;
		var MAX_SCREEN_HISTORY = 64;
		var MAX_STATES = 32;
		var MAX_TOKENS = 256;
		var MAX_TOKEN_APPLY = 128;
		var MAX_TEXT = 2e5;
		var MAX_ARRAY = 2e3;
		function isRecord(value) {
		  return typeof value === "object" && value !== null && !Array.isArray(value);
		}
		function isString(value, max = MAX_TEXT) {
		  return typeof value === "string" && value.length <= max;
		}
		var TOKEN_KINDS = /* @__PURE__ */ new Set(["color", "length", "font", "shadow", "value", "toggle", "select"]);
		var TOKEN_SOURCES = /* @__PURE__ */ new Set(["css", "attribute", "tweak"]);
		function isTokenId(value) {
		  return isString(value, 160) && (/^--(?=.*[A-Za-z0-9])[A-Za-z0-9_-]+$/.test(value) || /^tweak\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value));
		}
		function isDesignScreen(value) {
		  return isRecord(value) && isString(value["id"], 120) && value["id"].length > 0 && isString(value["label"], 200) && Number.isInteger(value["index"]) && value["index"] >= 0;
		}
		function isDesignToken(value) {
		  return isRecord(value) && isTokenId(value["id"]) && isString(value["label"], 200) && (isFiniteNumber(value["value"]) || isString(value["value"], 400) || typeof value["value"] === "boolean") && typeof value["kind"] === "string" && TOKEN_KINDS.has(value["kind"]) && typeof value["source"] === "string" && TOKEN_SOURCES.has(value["source"]) && (value["group"] === void 0 || isString(value["group"], 120)) && (value["var"] === void 0 || isString(value["var"], 160)) && (value["resolved"] === void 0 || isString(value["resolved"], 400)) && (value["unit"] === void 0 || isString(value["unit"], 24));
		}
		function isScreensLayout(value) {
		  return value === "switch" || value === "scroll";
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
		      return isRecord(capabilities) && typeof capabilities["tweaks"] === "boolean" && typeof capabilities["carousel"] === "boolean" && (capabilities["screens"] === void 0 || typeof capabilities["screens"] === "boolean") && (capabilities["tokens"] === void 0 || typeof capabilities["tokens"] === "boolean") && (capabilities["states"] === void 0 || typeof capabilities["states"] === "boolean");
		    }
		    case "pick":
		      return isString(value["selector"]) && isSnapshot(value["snapshot"]) && isRect(value["rect"]) && (value["variant"] === void 0 || isString(value["variant"], 200)) && (value["interaction"] === void 0 || isCommentInteraction(value["interaction"])) && (value["screen"] === void 0 || isString(value["screen"], 120)) && (value["state"] === void 0 || isString(value["state"], 64));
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
		      return isRecord(variant) && Number.isInteger(variant["count"]) && Number.isInteger(variant["index"]) && isString(variant["name"], 200) && (variant["names"] === void 0 || Array.isArray(variant["names"]) && variant["names"].length <= MAX_SCREENS && variant["names"].every((name) => isString(name, 200)));
		    }
		    case "screens": {
		      const screens = value["screens"];
		      const history = value["history"];
		      return isScreensLayout(value["layout"]) && Array.isArray(screens) && screens.length <= MAX_SCREENS && screens.every(isDesignScreen) && (value["active"] === null || isString(value["active"], 120)) && Array.isArray(history) && history.length <= MAX_SCREEN_HISTORY && history.every((item) => isString(item, 120));
		    }
		    case "states": {
		      const states = value["states"];
		      return Array.isArray(states) && states.length <= MAX_STATES && states.every((item) => isString(item, 64) && item.length > 0) && isString(value["active"], 64) && value["active"].length > 0 && states.includes(value["active"]);
		    }
		    case "tokens": {
		      const tokens = value["tokens"];
		      return Array.isArray(tokens) && tokens.length <= MAX_TOKENS && tokens.every(isDesignToken);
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

		// src/shared/review.ts
		var MAX_REVIEW_COMMENTS = MAX_COMMENTS;
		var MAX_REVIEW_THREAD = 40;

		// src/client/annotation.ts
		var SHAPE_COLOR = "#e05d5d";
		var MAX_SHAPES = 40;
		var MAX_FREEHAND_POINTS = 500;
		var MIN_DRAW_SIZE = 4;
		function viewKey(view) {
		  if (!view) return "";
		  return [
		    view.device,
		    view.width,
		    view.height,
		    view.scale,
		    view.fit,
		    view.scheme,
		    view.variant ?? "",
		    view.screen ?? "",
		    view.state ?? ""
		  ].join("|");
		}
		function sameView(left, right) {
		  return viewKey(left) === viewKey(right);
		}
		function clamp(value, min, max) {
		  return Math.min(max, Math.max(min, value));
		}
		function clampPoint(point, viewport) {
		  return {
		    x: Math.round(clamp(point.x, 0, viewport.width)),
		    y: Math.round(clamp(point.y, 0, viewport.height))
		  };
		}
		function pointFromClient(clientX, clientY, rect, viewport) {
		  const width = rect.width > 0 ? rect.width : viewport.width;
		  const height = rect.height > 0 ? rect.height : viewport.height;
		  return clampPoint(
		    {
		      x: (clientX - rect.left) / width * viewport.width,
		      y: (clientY - rect.top) / height * viewport.height
		    },
		    viewport
		  );
		}
		function normalizeRect(start, end) {
		  return {
		    x: Math.min(start.x, end.x),
		    y: Math.min(start.y, end.y),
		    w: Math.abs(end.x - start.x),
		    h: Math.abs(end.y - start.y)
		  };
		}
		function makeBox(start, end) {
		  return { kind: "box", rect: normalizeRect(start, end), color: SHAPE_COLOR };
		}
		function makeArrow(start, end) {
		  return { kind: "arrow", from: start, to: end, color: SHAPE_COLOR };
		}
		function makeFreehand(points) {
		  return {
		    kind: "freehand",
		    points: points.slice(0, MAX_FREEHAND_POINTS).map((point) => ({ x: Math.round(point.x), y: Math.round(point.y) })),
		    color: SHAPE_COLOR
		  };
		}
		function clampShape(shape, viewport) {
		  switch (shape.kind) {
		    case "box": {
		      const start = clampPoint({ x: shape.rect.x, y: shape.rect.y }, viewport);
		      const end = clampPoint({ x: shape.rect.x + shape.rect.w, y: shape.rect.y + shape.rect.h }, viewport);
		      return { ...shape, rect: normalizeRect(start, end) };
		    }
		    case "arrow":
		      return { ...shape, from: clampPoint(shape.from, viewport), to: clampPoint(shape.to, viewport) };
		    case "freehand":
		      return { ...shape, points: shape.points.slice(0, MAX_FREEHAND_POINTS).map((point) => clampPoint(point, viewport)) };
		  }
		}
		function isDrawableShape(shape) {
		  switch (shape.kind) {
		    case "box":
		      return shape.rect.w >= MIN_DRAW_SIZE && shape.rect.h >= MIN_DRAW_SIZE;
		    case "arrow":
		      return Math.hypot(shape.to.x - shape.from.x, shape.to.y - shape.from.y) >= MIN_DRAW_SIZE;
		    case "freehand":
		      if (shape.points.length < 2) return false;
		      let length = 0;
		      for (let index = 1; index < shape.points.length; index += 1) {
		        const previous = shape.points[index - 1];
		        const current2 = shape.points[index];
		        length += Math.hypot(current2.x - previous.x, current2.y - previous.y);
		      }
		      return length >= MIN_DRAW_SIZE;
		  }
		}
		function appendShape(shapes, shape, max = MAX_SHAPES) {
		  return [...shapes ?? [], shape].slice(-max);
		}
		function shapeColor(shape) {
		  return shape.color ?? SHAPE_COLOR;
		}
		function shapeKindKey(kind) {
		  switch (kind) {
		    case "box":
		      return "shape.box";
		    case "arrow":
		      return "shape.arrow";
		    case "freehand":
		      return "shape.freehand";
		  }
		}
		function describeShapeGeometry(shape) {
		  switch (shape.kind) {
		    case "box":
		      return `box (${shape.rect.x},${shape.rect.y},${shape.rect.w},${shape.rect.h})`;
		    case "arrow":
		      return `arrow (${shape.from.x},${shape.from.y})->(${shape.to.x},${shape.to.y})`;
		    case "freehand":
		      return `freehand (${shape.points.length} points)`;
		  }
		}
		function describeShapes(t, shapes) {
		  if (!shapes || shapes.length === 0) return "";
		  const counts = /* @__PURE__ */ new Map();
		  for (const shape of shapes) counts.set(shape.kind, (counts.get(shape.kind) ?? 0) + 1);
		  return [...counts.entries()].map(([kind, count]) => `${t(shapeKindKey(kind))} \xD7${count}`).join(" \xB7 ");
		}

		// src/client/review-model.ts
		var VIEWPORT_SELECTOR = "body";
		var EMPTY_SNAPSHOT = { tag: "body", text: "", classes: [], styles: {} };
		var EXTRA_KEYS = [
		  "shapes",
		  "thread",
		  "resolved",
		  "resolvedAt",
		  "resolvedBy",
		  "resolvedNote",
		  "createdBy",
		  "revision",
		  "image",
		  "anchorRect",
		  "anchorKind"
		];
		function isRecord2(value) {
		  return typeof value === "object" && value !== null && !Array.isArray(value);
		}
		function isFiniteNumber2(value) {
		  return typeof value === "number" && Number.isFinite(value);
		}
		function isPoint(value) {
		  return isRecord2(value) && isFiniteNumber2(value["x"]) && isFiniteNumber2(value["y"]);
		}
		function isRect2(value) {
		  return isRecord2(value) && isFiniteNumber2(value["x"]) && isFiniteNumber2(value["y"]) && isFiniteNumber2(value["w"]) && isFiniteNumber2(value["h"]);
		}
		function isAuthor(value) {
		  return value === "user" || value === "agent";
		}
		function isShape(value) {
		  if (!isRecord2(value)) return false;
		  if (value["color"] !== void 0 && !(typeof value["color"] === "string" && value["color"].length <= 60)) return false;
		  switch (value["kind"]) {
		    case "box":
		      return isRect2(value["rect"]);
		    case "arrow":
		      return isPoint(value["from"]) && isPoint(value["to"]);
		    case "freehand": {
		      const points = value["points"];
		      return Array.isArray(points) && points.length <= 500 && points.every(isPoint);
		    }
		    default:
		      return false;
		  }
		}
		function normalizeShape(shape) {
		  switch (shape.kind) {
		    case "box":
		      return {
		        ...shape,
		        rect: {
		          x: Math.round(shape.rect.x),
		          y: Math.round(shape.rect.y),
		          w: Math.round(Math.abs(shape.rect.w)),
		          h: Math.round(Math.abs(shape.rect.h))
		        }
		      };
		    case "arrow":
		      return {
		        ...shape,
		        from: { x: Math.round(shape.from.x), y: Math.round(shape.from.y) },
		        to: { x: Math.round(shape.to.x), y: Math.round(shape.to.y) }
		      };
		    case "freehand":
		      return {
		        ...shape,
		        points: shape.points.slice(0, 500).map((point) => ({ x: Math.round(point.x), y: Math.round(point.y) }))
		      };
		  }
		}
		function isReply(value) {
		  return isRecord2(value) && typeof value["id"] === "string" && value["id"].length > 0 && isAuthor(value["author"]) && typeof value["text"] === "string" && isFiniteNumber2(value["createdAt"]);
		}
		function sanitizeCommentExtras(value) {
		  const record = value;
		  const touched = EXTRA_KEYS.some((key) => Object.hasOwn(record, key));
		  if (!touched) return value;
		  const clean = { ...record };
		  for (const key of EXTRA_KEYS) delete clean[key];
		  const shapes = Array.isArray(record["shapes"]) ? record["shapes"].filter(isShape).slice(0, MAX_SHAPES).map(normalizeShape) : [];
		  if (shapes.length > 0) clean["shapes"] = shapes;
		  const thread = Array.isArray(record["thread"]) ? record["thread"].filter(isReply).slice(-MAX_REVIEW_THREAD) : [];
		  if (thread.length > 0) clean["thread"] = thread;
		  if (typeof record["resolved"] === "boolean") clean["resolved"] = record["resolved"];
		  if (isFiniteNumber2(record["resolvedAt"])) clean["resolvedAt"] = record["resolvedAt"];
		  if (isAuthor(record["resolvedBy"])) clean["resolvedBy"] = record["resolvedBy"];
		  if (typeof record["resolvedNote"] === "string" && record["resolvedNote"].length > 0) clean["resolvedNote"] = record["resolvedNote"].slice(0, 2e3);
		  if (isAuthor(record["createdBy"])) clean["createdBy"] = record["createdBy"];
		  if (typeof record["revision"] === "string" && record["revision"].length > 0) clean["revision"] = record["revision"].slice(0, 200);
		  if (typeof record["image"] === "string" && record["image"].length > 0) clean["image"] = record["image"].slice(0, 4e3);
		  if (isRect2(record["anchorRect"])) {
		    clean["anchorRect"] = {
		      x: Math.round(record["anchorRect"].x),
		      y: Math.round(record["anchorRect"].y),
		      w: Math.round(Math.abs(record["anchorRect"].w)),
		      h: Math.round(Math.abs(record["anchorRect"].h))
		    };
		  }
		  if (record["anchorKind"] === "element" || record["anchorKind"] === "viewport") clean["anchorKind"] = record["anchorKind"];
		  return clean;
		}
		function newCommentId() {
		  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
		}
		function newReplyId() {
		  return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
		}
		function signatureOf(comments) {
		  return JSON.stringify(
		    comments.map((comment) => [
		      comment.id,
		      comment.selector,
		      comment.snapshot,
		      comment.note,
		      comment.createdAt,
		      comment.view,
		      comment.interaction,
		      comment.shapes,
		      comment.resolved === true,
		      comment.resolvedAt,
		      comment.resolvedBy,
		      comment.resolvedNote,
		      (comment.thread ?? []).map((reply) => [reply.id, reply.author, reply.text, reply.createdAt]),
		      comment.revision,
		      comment.image,
		      comment.createdBy
		    ])
		  );
		}
		function compareComments(left, right) {
		  return left.createdAt - right.createdAt || left.id.localeCompare(right.id);
		}
		function unionReplies(remote, local) {
		  const byId = /* @__PURE__ */ new Map();
		  for (const reply of remote ?? []) byId.set(reply.id, reply);
		  for (const reply of local ?? []) {
		    const existing = byId.get(reply.id);
		    if (!existing) byId.set(reply.id, reply);
		  }
		  return [...byId.values()].sort((left, right) => left.createdAt - right.createdAt).slice(-MAX_REVIEW_THREAD);
		}
		function applyOverrides(comment, overrides) {
		  if (!overrides) return comment;
		  const override = overrides.get(comment.id);
		  if (!override) return comment;
		  const next = { ...comment };
		  for (const [key, value] of Object.entries(override)) {
		    if (value === void 0) delete next[key];
		    else next[key] = value;
		  }
		  return next;
		}
		function mergeReviewComments(local, remote, options = {}) {
		  const tombstones = options.tombstones ?? /* @__PURE__ */ new Set();
		  const overrides = options.overrides;
		  const remoteById = new Map(remote.filter((comment) => !tombstones.has(comment.id)).map((comment) => [comment.id, comment]));
		  const merged = /* @__PURE__ */ new Map();
		  for (const comment of local) {
		    if (tombstones.has(comment.id)) continue;
		    const remoteComment = remoteById.get(comment.id);
		    merged.set(comment.id, remoteComment ? mergeShared(comment, remoteComment, overrides) : applyOverrides(comment, overrides));
		  }
		  for (const comment of remote) {
		    if (tombstones.has(comment.id) || merged.has(comment.id)) continue;
		    merged.set(comment.id, applyOverrides(comment, overrides));
		  }
		  return [...merged.values()].sort(compareComments);
		}
		function mergeShared(local, remote, overrides) {
		  const merged = {
		    ...remote,
		    id: local.id,
		    kind: local.kind,
		    selector: local.selector,
		    snapshot: local.snapshot,
		    note: local.note,
		    createdAt: local.createdAt,
		    ...local.view !== void 0 ? { view: local.view } : remote.view !== void 0 ? { view: remote.view } : {},
		    ...local.interaction !== void 0 ? { interaction: local.interaction } : remote.interaction !== void 0 ? { interaction: remote.interaction } : {},
		    ...local.shapes !== void 0 ? { shapes: local.shapes } : remote.shapes !== void 0 ? { shapes: remote.shapes } : {},
		    ...local.anchorRect !== void 0 ? { anchorRect: local.anchorRect } : remote.anchorRect !== void 0 ? { anchorRect: remote.anchorRect } : {},
		    ...local.anchorKind !== void 0 ? { anchorKind: local.anchorKind } : remote.anchorKind !== void 0 ? { anchorKind: remote.anchorKind } : {},
		    thread: unionReplies(remote.thread, local.thread)
		  };
		  return applyOverrides(merged, overrides);
		}
		function applyLocalReply(comments, commentId, text, author = "user", now = Date.now()) {
		  const body = text.trim();
		  if (!body) return [...comments];
		  const reply = { id: newReplyId(), author, text: body, createdAt: now };
		  return comments.map(
		    (comment) => comment.id === commentId ? { ...comment, thread: unionReplies(comment.thread, [reply]) } : comment
		  );
		}
		function applyLocalResolution(comments, ids, options = {}) {
		  const selected = new Set(ids);
		  const now = options.now ?? Date.now();
		  const reopen = options.reopen === true;
		  const by = options.by ?? "user";
		  const note = options.note?.trim();
		  return comments.map((comment) => {
		    if (!selected.has(comment.id)) return comment;
		    if (reopen) {
		      const {
		        resolved: _resolved,
		        resolvedAt: _resolvedAt,
		        resolvedBy: _resolvedBy,
		        resolvedNote: _resolvedNote,
		        ...rest
		      } = comment;
		      const reopened = { ...rest, resolved: false };
		      if (!note) return reopened;
		      const reply = { id: newReplyId(), author: by, text: note, createdAt: now };
		      return { ...reopened, thread: [...reopened.thread ?? [], reply].slice(-MAX_REVIEW_THREAD) };
		    }
		    return {
		      ...comment,
		      resolved: true,
		      resolvedAt: now,
		      resolvedBy: by,
		      ...note ? { resolvedNote: note } : {}
		    };
		  });
		}
		function localResolutionOverride(options = {}) {
		  const now = options.now ?? Date.now();
		  const note = options.note?.trim();
		  if (options.reopen === true) return { resolved: false, resolvedAt: void 0, resolvedBy: void 0, resolvedNote: void 0 };
		  return {
		    resolved: true,
		    resolvedAt: now,
		    resolvedBy: options.by ?? "user",
		    ...note ? { resolvedNote: note } : {}
		  };
		}
		function latestAgentNote(notes, revision) {
		  if (!notes || notes.length === 0) return void 0;
		  const sorted = [...notes].sort((left, right) => right.createdAt - left.createdAt || right.id.localeCompare(left.id));
		  const match = revision === void 0 ? sorted[0] : sorted.find((note) => note.revision === revision);
		  if (match) return { note: match, matchesRevision: revision === void 0 || match.revision === revision };
		  const fallback = sorted[0];
		  return fallback ? { note: fallback, matchesRevision: false } : void 0;
		}
		function reviewStatusOf(input) {
		  const drafts = input.drafts ?? 0;
		  const listening = input.listening === true;
		  let resolved = 0;
		  let open = 0;
		  for (const comment of input.comments) {
		    if (comment.resolved === true) resolved += 1;
		    else open += 1;
		  }
		  const total = input.comments.length;
		  let kind;
		  if (listening) kind = "agent-waiting";
		  else if (drafts > 0) kind = "drafting";
		  else if (total === 0) kind = "empty";
		  else if (open === 0) kind = "resolved";
		  else kind = "in-review";
		  return { kind, key: `review.state.${kind === "in-review" ? "inReview" : kind === "agent-waiting" ? "agentWaiting" : kind}`, open, resolved, total, drafts, listening };
		}
		function diffReviews(base, current2) {
		  const currentById = new Map(current2.comments.map((comment) => [comment.id, comment]));
		  const used = /* @__PURE__ */ new Set();
		  const pairs = [];
		  const removed = [];
		  for (const comment of base.comments) {
		    const match = currentById.get(comment.id);
		    if (match) {
		      pairs.push([comment, match]);
		      used.add(match.id);
		    }
		  }
		  for (const comment of base.comments) {
		    if (pairs.some(([left]) => left.id === comment.id)) continue;
		    const candidates = current2.comments.filter((candidate) => !used.has(candidate.id));
		    const match = candidates.find((candidate) => candidate.selector === comment.selector && candidate.snapshot.text === comment.snapshot.text) ?? candidates.find((candidate) => candidate.selector === comment.selector && candidate.note === comment.note);
		    if (match) {
		      pairs.push([comment, match]);
		      used.add(match.id);
		    } else if (comment.resolved !== true) {
		      removed.push(comment);
		    }
		  }
		  const added = current2.comments.filter((comment) => !used.has(comment.id));
		  const resolved = [];
		  const reopened = [];
		  const replied = [];
		  const edited = [];
		  for (const [before, after] of pairs) {
		    if (before.resolved !== true && after.resolved === true) resolved.push(after);
		    if (before.resolved === true && after.resolved !== true) reopened.push(after);
		    const delta = (after.thread?.length ?? 0) - (before.thread?.length ?? 0);
		    if (delta > 0) replied.push({ comment: after, replies: delta });
		    if (before.note.trim() !== after.note.trim()) edited.push(after);
		  }
		  const baseNotes = new Set(base.agentNotes.map((note) => note.id));
		  const notes = current2.agentNotes.filter((note) => !baseNotes.has(note.id));
		  const empty = added.length === 0 && removed.length === 0 && resolved.length === 0 && reopened.length === 0 && replied.length === 0 && edited.length === 0 && notes.length === 0;
		  return { added, removed, resolved, reopened, replied, edited, notes, empty };
		}
		function restoreVersionComments(current2, older, revision, max = MAX_REVIEW_COMMENTS) {
		  if (current2.length >= max || older.length === 0) return { comments: [...current2], restored: 0 };
		  const ids = new Set(current2.map((comment) => comment.id));
		  const keys = new Set(
		    current2.map((comment) => `${comment.selector}\0${comment.snapshot.text}\0${comment.note.trim()}`)
		  );
		  const next = [...current2];
		  let restored = 0;
		  for (const comment of older) {
		    if (next.length >= max) break;
		    if (comment.resolved === true) continue;
		    if (ids.has(comment.id)) continue;
		    const key = `${comment.selector}\0${comment.snapshot.text}\0${comment.note.trim()}`;
		    if (keys.has(key)) continue;
		    const {
		      resolved: _resolved,
		      resolvedAt: _resolvedAt,
		      resolvedBy: _resolvedBy,
		      resolvedNote: _resolvedNote,
		      ...rest
		    } = comment;
		    next.push({ ...rest, id: newCommentId(), revision, resolved: false });
		    ids.add(comment.id);
		    keys.add(key);
		    restored += 1;
		  }
		  return { comments: next.sort(compareComments), restored };
		}
		function countOpen(comments) {
		  let open = 0;
		  for (const comment of comments) if (comment.resolved !== true) open += 1;
		  return open;
		}
		function countResolved(comments) {
		  return comments.length - countOpen(comments);
		}
		function hasEvidence(comment) {
		  return (comment.shapes?.length ?? 0) > 0 || comment.anchorRect !== void 0;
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
		      for (const raw of baseline.comments.filter(isComment).slice(0, MAX_COMMENTS)) {
		        byId.set(raw.id, sanitizeCommentExtras(raw));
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
		      if (isComment(value) && value.id === id) byId.set(id, sanitizeCommentExtras(value));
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
		  const current2 = entry.comments;
		  const next = (typeof action === "function" ? action(current2) : action).slice(-MAX_COMMENTS);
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
		  if (input.revision !== void 0 && input.revision.length > 0) {
		    lines.push(`${t("feedback.revision")}: ${input.revision}`);
		  }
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
		    const review = comment;
		    if (review.resolved === true) {
		      const who = review.resolvedBy === "agent" ? t("thread.agent") : t("thread.user");
		      const note = review.resolvedNote ? ` \u2014 ${t("resolve.note", { note: review.resolvedNote })}` : "";
		      lines.push(`   - ${t("feedback.status")}: ${t("resolve.resolvedBy", { who })}${note}`);
		    }
		    if (review.shapes !== void 0 && review.shapes.length > 0) {
		      const described = review.shapes.map((shape) => `${t(shapeKindKey(shape.kind))} ${describeShapeGeometry(shape)}`).join("; ");
		      lines.push(`   - ${t("feedback.shapes")}: ${described}`);
		    }
		    if (review.thread !== void 0 && review.thread.length > 0) {
		      lines.push(`   - ${t("feedback.replies")}:`);
		      for (const reply of review.thread) {
		        const author = reply.author === "agent" ? t("thread.agent") : t("thread.user");
		        lines.push(`     - ${author}: ${reply.text}`);
		      }
		    }
		    const styles = Object.entries(comment.snapshot.styles).slice(0, 6).map(([key, value]) => `${key}=${value}`).join("; ");
		    if (styles.length > 0) lines.push(`   - ${t("feedback.styles")}: ${styles}`);
		    lines.push("");
		  });
		  return lines.join("\n").trim();
		}

		// virtual-bridge:bridge
		var BRIDGE_CODE = '"use strict";\n(() => {\n  // src/client/csp.ts\n  var SCRIPT_SOURCES = [\n    "\'unsafe-inline\'",\n    "\'unsafe-eval\'",\n    "https://cdn.tailwindcss.com",\n    "https://cdn.jsdelivr.net",\n    "https://unpkg.com",\n    "https://esm.sh"\n  ];\n  var STYLE_SOURCES = [\n    "\'unsafe-inline\'",\n    "https://fonts.googleapis.com",\n    "https://cdn.jsdelivr.net",\n    "https://unpkg.com"\n  ];\n  var DESIGN_CSP = [\n    "default-src \'none\'",\n    `script-src ${SCRIPT_SOURCES.join(" ")}`,\n    `style-src ${STYLE_SOURCES.join(" ")}`,\n    "font-src https://fonts.gstatic.com data:",\n    "img-src data: blob: https:",\n    "media-src data: blob: https:",\n    "connect-src \'none\'",\n    "frame-src \'none\'",\n    "form-action \'none\'",\n    "base-uri \'none\'"\n  ].join("; ");\n  function isRelativeAssetUrl(url) {\n    const trimmed = url.trim();\n    if (trimmed.length === 0) return false;\n    if (trimmed.startsWith("#")) return false;\n    return !/^(?:[a-z][a-z0-9+.-]*:|\\/\\/)/i.test(trimmed);\n  }\n\n  // src/shared/constants.ts\n  var HELLO_RETRY_MS = 250;\n  var HELLO_MAX_ATTEMPTS = 40;\n  var BRIDGE_TIMEOUT_MS = HELLO_RETRY_MS * HELLO_MAX_ATTEMPTS;\n  var MAX_CAPTURED_CONTROLS = 96;\n  var MAX_WIDGET_STATE_LENGTH = 16 * 1024;\n\n  // src/shared/protocol.ts\n  var PROTOCOL_VERSION = 1;\n  var MAX_TOKEN_APPLY = 128;\n  var MAX_TEXT = 2e5;\n  var MAX_ARRAY = 2e3;\n  function isRecord(value) {\n    return typeof value === "object" && value !== null && !Array.isArray(value);\n  }\n  function isString(value, max = MAX_TEXT) {\n    return typeof value === "string" && value.length <= max;\n  }\n  function isPinTarget(value) {\n    return isRecord(value) && isString(value["id"], 200) && isString(value["selector"], 4e3) && (value["snapshot"] === void 0 || isSnapshot(value["snapshot"])) && (value["variant"] === void 0 || isString(value["variant"], 200)) && (value["screen"] === void 0 || isString(value["screen"], 120)) && (value["state"] === void 0 || isString(value["state"], 64));\n  }\n  function isTokenId(value) {\n    return isString(value, 160) && (/^--(?=.*[A-Za-z0-9])[A-Za-z0-9_-]+$/.test(value) || /^tweak\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+$/.test(value));\n  }\n  function isTokenValue(value) {\n    return isString(value, 400) && !/[;{}\\n\\r]|<\\/style/i.test(value);\n  }\n  function isFiniteNumber(value) {\n    return typeof value === "number" && Number.isFinite(value);\n  }\n  function isSnapshot(value) {\n    if (!isRecord(value)) return false;\n    const styles = value["styles"];\n    if (!isRecord(styles)) return false;\n    const entries = Object.entries(styles);\n    if (entries.length > 64) return false;\n    if (!entries.every(([key, style]) => key.length <= 80 && isString(style, 2e3))) return false;\n    const classes = value["classes"];\n    return isString(value["tag"], 80) && isString(value["text"], 2e3) && (value["textFingerprint"] === void 0 || isString(value["textFingerprint"], 40)) && (value["anchor"] === void 0 || isString(value["anchor"], 240)) && (value["accessibleName"] === void 0 || isString(value["accessibleName"], 200)) && Array.isArray(classes) && classes.length <= 64 && classes.every((item) => isString(item, 200));\n  }\n  function isWidgetState(value) {\n    if (value === null) return true;\n    if (!isRecord(value)) return false;\n    try {\n      return JSON.stringify(value).length <= MAX_WIDGET_STATE_LENGTH;\n    } catch {\n      return false;\n    }\n  }\n  function isCommentInteraction(value) {\n    if (!isRecord(value) || !isWidgetState(value["widgetState"])) return false;\n    const controls = value["controls"];\n    return Array.isArray(controls) && controls.length <= MAX_CAPTURED_CONTROLS && controls.every(\n      (control) => isRecord(control) && isString(control["groupId"], 120) && isString(control["controlId"], 120) && (control["bindingKey"] === void 0 || isString(control["bindingKey"], 1200)) && isString(control["label"], 200) && (isFiniteNumber(control["value"]) || isString(control["value"], 200) || typeof control["value"] === "boolean") && (control["unit"] === void 0 || isString(control["unit"], 24))\n    );\n  }\n  function isHostMessage(value) {\n    if (!isRecord(value) || value["v"] !== PROTOCOL_VERSION) return false;\n    switch (value["type"]) {\n      case "mode":\n        return value["mode"] === "browse" || value["mode"] === "annotate";\n      case "theme":\n        return value["scheme"] === "light" || value["scheme"] === "dark";\n      case "comments": {\n        const comments = value["comments"];\n        return Array.isArray(comments) && comments.length <= MAX_ARRAY && comments.every(isPinTarget);\n      }\n      case "scroll-to":\n        return isString(value["id"], 200) && (value["interaction"] === void 0 || isCommentInteraction(value["interaction"]));\n      case "return-to-preview":\n        return true;\n      case "flash":\n        return isString(value["selector"], 4e3);\n      case "tweak-set": {\n        const field = value["value"];\n        return isString(value["groupId"], 120) && isString(value["controlId"], 120) && (typeof field === "number" || typeof field === "string" || typeof field === "boolean");\n      }\n      case "tweak-reset":\n        return isString(value["groupId"], 120);\n      case "variant-select":\n        return isString(value["variant"], 200) && value["variant"].length > 0;\n      case "screen-show":\n        return isString(value["screen"], 120) && value["screen"].length > 0;\n      case "screen-back":\n        return true;\n      case "state-set":\n        return isString(value["state"], 64) && value["state"].length > 0;\n      case "token-set":\n        return isTokenId(value["id"]) && isTokenValue(value["value"]);\n      case "tokens-apply": {\n        const tokens2 = value["tokens"];\n        return Array.isArray(tokens2) && tokens2.length <= MAX_TOKEN_APPLY && tokens2.every((token) => isRecord(token) && isTokenId(token["id"]) && isTokenValue(token["value"]));\n      }\n      case "token-reset":\n        return value["id"] === void 0 || isTokenId(value["id"]);\n      case "tokens-request":\n        return true;\n      case "language":\n        return value["language"] === "zh" || value["language"] === "en";\n      default:\n        return false;\n    }\n  }\n  function isInitMessage(value) {\n    if (!isRecord(value) || value["v"] !== PROTOCOL_VERSION || value["type"] !== "init") return false;\n    return (value["scheme"] === "light" || value["scheme"] === "dark") && (value["language"] === "zh" || value["language"] === "en") && (value["mode"] === "browse" || value["mode"] === "annotate") && Array.isArray(value["comments"]) && value["comments"].length <= MAX_ARRAY && value["comments"].every(isPinTarget);\n  }\n\n  // src/shared/address.ts\n  function revisionOf(text) {\n    let hash = 2166136261;\n    for (let index = 0; index < text.length; index += 1) {\n      hash ^= text.charCodeAt(index);\n      hash = Math.imul(hash, 16777619);\n    }\n    return (hash >>> 0).toString(36);\n  }\n\n  // src/client/bridge/selector.ts\n  var TEXT_PREVIEW_LENGTH = 80;\n  var STYLE_KEYS = [\n    "display",\n    "position",\n    "width",\n    "height",\n    "padding",\n    "margin",\n    "font-size",\n    "font-weight",\n    "line-height",\n    "color",\n    "background-color",\n    "border",\n    "border-radius",\n    "gap",\n    "flex-direction"\n  ];\n  function unique(selector) {\n    try {\n      return document.querySelectorAll(selector).length === 1;\n    } catch {\n      return false;\n    }\n  }\n  function escapeIdent(value) {\n    try {\n      return CSS.escape(value);\n    } catch {\n      return value.replace(/[^a-zA-Z0-9_-]/g, (character) => `\\\\${character}`);\n    }\n  }\n  function classSelector(element) {\n    const classes = Array.from(element.classList).filter((name) => /^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(name));\n    if (classes.length === 0) return void 0;\n    const tag = element.tagName.toLowerCase();\n    const whole = `.${classes.map(escapeIdent).join(".")}`;\n    if (unique(whole)) return whole;\n    const tagged = `${tag}${whole}`;\n    return unique(tagged) ? tagged : void 0;\n  }\n  function testIdSelector(element) {\n    for (const attribute of ["data-testid", "data-test-id", "data-test"]) {\n      const value = element.getAttribute(attribute);\n      if (value) return `[${attribute}="${value.replace(/["\\\\]/g, "\\\\$&")}"]`;\n    }\n    return void 0;\n  }\n  function stableSelector(element) {\n    const id = element.getAttribute("id");\n    const idSelector = id ? `[id="${id.replace(/["\\\\]/g, "\\\\$&")}"]` : void 0;\n    if (idSelector && idSelector.length <= 240 && unique(idSelector)) return idSelector;\n    const testId = testIdSelector(element);\n    if (testId && testId.length <= 240 && unique(testId)) return testId;\n    return void 0;\n  }\n  function fingerprint(text) {\n    return `${text.length}:${revisionOf(text)}`;\n  }\n  function cleanText(value) {\n    return (value ?? "").replace(/\\s+/g, " ").trim();\n  }\n  function accessibleNameOf(element) {\n    const labelledBy = element.getAttribute("aria-labelledby")?.trim().split(/\\s+/) ?? [];\n    const references = cleanText(labelledBy.map((id) => element.ownerDocument.getElementById(id)?.textContent ?? "").join(" "));\n    const label = "labels" in element ? Array.from(element.labels ?? []).map((item) => cleanText(item.textContent)).join(" ") : "";\n    return references || cleanText(element.getAttribute("aria-label")) || label || cleanText(element.getAttribute("alt")) || cleanText(element.getAttribute("title"));\n  }\n  function segment(element) {\n    const tag = element.tagName.toLowerCase();\n    const parent = element.parentElement;\n    if (!parent) return tag;\n    const sameTag = Array.from(parent.children).filter((child) => child.tagName === element.tagName);\n    if (sameTag.length <= 1) return tag;\n    return `${tag}:nth-of-type(${sameTag.indexOf(element) + 1})`;\n  }\n  function selectorFor(element) {\n    const id = element.getAttribute("id");\n    if (id && /^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(id)) {\n      const candidate = `#${escapeIdent(id)}`;\n      if (unique(candidate)) return candidate;\n    }\n    const testId = testIdSelector(element);\n    if (testId && unique(testId)) return testId;\n    const byClass = classSelector(element);\n    if (byClass) return byClass;\n    const parts = [];\n    let current = element;\n    while (current && current !== document.body && current !== document.documentElement) {\n      const anchored = current.getAttribute("id");\n      if (anchored && /^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(anchored)) {\n        const candidate = `#${escapeIdent(anchored)}`;\n        if (unique(candidate)) {\n          parts.unshift(candidate);\n          break;\n        }\n      }\n      const testIdOfCurrent = testIdSelector(current);\n      if (testIdOfCurrent && unique(testIdOfCurrent)) {\n        parts.unshift(testIdOfCurrent);\n        break;\n      }\n      parts.unshift(segment(current));\n      current = current.parentElement;\n    }\n    const path = parts.join(" > ");\n    if (path.length > 0 && unique(path)) return path;\n    return parts.length > 0 ? `body > ${path}` : "body";\n  }\n  function snapshotFor(element) {\n    const computed = window.getComputedStyle(element);\n    const styles = {};\n    for (const key of STYLE_KEYS) {\n      const value = computed.getPropertyValue(key).trim();\n      if (value.length > 0) styles[key] = value.length > 120 ? `${value.slice(0, 117)}\\u2026` : value;\n    }\n    const text = cleanText(element.textContent);\n    const anchor = stableSelector(element);\n    const accessibleName = accessibleNameOf(element);\n    return {\n      tag: element.tagName.toLowerCase(),\n      text: text.slice(0, TEXT_PREVIEW_LENGTH),\n      ...text.length > TEXT_PREVIEW_LENGTH ? { textFingerprint: fingerprint(text) } : {},\n      ...anchor ? { anchor } : {},\n      ...accessibleName.length > 0 && accessibleName.length <= 200 ? { accessibleName } : {},\n      classes: Array.from(element.classList).slice(0, 12),\n      styles\n    };\n  }\n  function resolveElement(selector, snapshot) {\n    const findUnique = (value) => {\n      try {\n        const matches = document.querySelectorAll(value);\n        return matches.length === 1 ? matches[0] : void 0;\n      } catch {\n        return void 0;\n      }\n    };\n    const direct = findUnique(selector);\n    if (!snapshot) return direct;\n    const sameTag = (element) => element?.tagName.toLowerCase() === snapshot.tag;\n    const anchored = snapshot.anchor ? findUnique(snapshot.anchor) : void 0;\n    if (sameTag(anchored)) return anchored;\n    if (sameTag(direct) && !snapshot.anchor) {\n      const legacyAnchor = stableSelector(direct);\n      const id = direct.getAttribute("id");\n      if (legacyAnchor && (selector === legacyAnchor || id && selector === `#${escapeIdent(id)}`)) return direct;\n    }\n    const candidates = Array.from(document.getElementsByTagName(snapshot.tag)).filter((candidate) => !candidate.closest("[data-variant][hidden]"));\n    if (snapshot.accessibleName || snapshot.text) {\n      const legacySummary = !snapshot.textFingerprint && snapshot.text.length === TEXT_PREVIEW_LENGTH;\n      const matches = candidates.filter((candidate) => {\n        if (snapshot.accessibleName) return accessibleNameOf(candidate) === snapshot.accessibleName;\n        const text = cleanText(candidate.textContent);\n        if (snapshot.textFingerprint) {\n          return text.startsWith(snapshot.text) && fingerprint(text) === snapshot.textFingerprint;\n        }\n        return legacySummary ? text.startsWith(snapshot.text) : text === snapshot.text;\n      });\n      if (legacySummary && !snapshot.accessibleName) return matches.length === 1 && matches[0] === direct ? direct : void 0;\n      if (matches.length === 1) return matches[0];\n      if (snapshot.classes.length > 0) {\n        const byClass2 = matches.filter((candidate) => snapshot.classes.every((name) => candidate.classList.contains(name)));\n        if (byClass2.length === 1) return byClass2[0];\n      }\n      return void 0;\n    }\n    if (!sameTag(direct) || snapshot.classes.length === 0) return void 0;\n    const byClass = candidates.filter((candidate) => snapshot.classes.every((name) => candidate.classList.contains(name)));\n    return byClass.length === 1 && byClass[0] === direct ? direct : void 0;\n  }\n  function rectOf(element) {\n    const rect = element.getBoundingClientRect();\n    return { x: rect.x, y: rect.y, w: rect.width, h: rect.height };\n  }\n\n  // src/client/bridge/annotate.ts\n  function isOwnUi(element) {\n    if (!element) return true;\n    return element.closest("[data-dsh-design-overlay], [data-dsh-design-carousel]") !== null;\n  }\n  function describe(element) {\n    const tag = element.tagName.toLowerCase();\n    const id = element.getAttribute("id");\n    const classes = Array.from(element.classList).slice(0, 2);\n    return `${tag}${id ? `#${id}` : ""}${classes.length > 0 ? `.${classes.join(".")}` : ""}`;\n  }\n  function createAnnotation({ overlay: overlay2, post }) {\n    let active = "browse";\n    let hoverFrame = 0;\n    let lastTarget = null;\n    const setMode = (mode) => {\n      active = mode;\n      lastTarget = null;\n      window.cancelAnimationFrame(hoverFrame);\n      overlay2.outline(null);\n      document.documentElement.style.cursor = mode === "annotate" ? "crosshair" : "";\n    };\n    const hit = (clientX, clientY) => {\n      const element = document.elementFromPoint(clientX, clientY);\n      return isOwnUi(element) ? null : element;\n    };\n    const onPointerMove = (event) => {\n      if (active !== "annotate") return;\n      const target = hit(event.clientX, event.clientY);\n      if (target === lastTarget) return;\n      lastTarget = target;\n      window.cancelAnimationFrame(hoverFrame);\n      hoverFrame = window.requestAnimationFrame(() => {\n        if (!target) {\n          overlay2.outline(null);\n          return;\n        }\n        overlay2.outline(rectOf(target), describe(target));\n      });\n    };\n    const onPointerDown = (event) => {\n      if (active !== "annotate") return;\n      const target = hit(event.clientX, event.clientY);\n      if (!target) return;\n      event.preventDefault();\n      event.stopImmediatePropagation();\n    };\n    const onClick = (event) => {\n      if (active !== "annotate") return;\n      const target = hit(event.clientX, event.clientY);\n      if (!target) return;\n      event.preventDefault();\n      event.stopImmediatePropagation();\n      const rect = rectOf(target);\n      overlay2.flash(rect);\n      post({\n        v: 1,\n        type: "pick",\n        selector: selectorFor(target),\n        snapshot: snapshotFor(target),\n        rect\n      });\n    };\n    const onKeyDown = (event) => {\n      if (active !== "annotate" || event.key !== "Escape") return;\n      event.preventDefault();\n      event.stopImmediatePropagation();\n      setMode("browse");\n      post({ v: 1, type: "escape" });\n    };\n    const onScroll = () => {\n      lastTarget = null;\n      overlay2.outline(null);\n    };\n    window.addEventListener("pointermove", onPointerMove, { capture: true, passive: true });\n    window.addEventListener("pointerdown", onPointerDown, true);\n    window.addEventListener("click", onClick, true);\n    window.addEventListener("keydown", onKeyDown, true);\n    window.addEventListener("scroll", onScroll, { capture: true, passive: true });\n    window.addEventListener("resize", onScroll, { passive: true });\n    return {\n      setMode,\n      mode: () => active,\n      destroy() {\n        window.removeEventListener("pointermove", onPointerMove, true);\n        window.removeEventListener("pointerdown", onPointerDown, true);\n        window.removeEventListener("click", onClick, true);\n        window.removeEventListener("keydown", onKeyDown, true);\n        window.removeEventListener("scroll", onScroll, true);\n        window.removeEventListener("resize", onScroll);\n        window.cancelAnimationFrame(hoverFrame);\n      }\n    };\n  }\n\n  // src/client/bridge/labels.ts\n  var LABELS = {\n    zh: {\n      previous: "\\u4E0A\\u4E00\\u4E2A\\u53D8\\u4F53",\n      next: "\\u4E0B\\u4E00\\u4E2A\\u53D8\\u4F53",\n      variants: "\\u53D8\\u4F53",\n      designVariants: "\\u8BBE\\u8BA1\\u53D8\\u4F53",\n      design: "\\u8BBE\\u8BA1"\n    },\n    en: {\n      previous: "Previous variant",\n      next: "Next variant",\n      variants: "Variant",\n      designVariants: "Design variants",\n      design: "Design"\n    }\n  };\n  function bridgeLabels(language2) {\n    return LABELS[language2];\n  }\n\n  // src/client/bridge/carousel.ts\n  var STYLE = `\n  :host { all: initial; }\n  .bar {\n    position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%);\n    display: flex; align-items: center; gap: 6px; padding: 5px 6px;\n    background: rgba(17, 19, 24, 0.88); color: #f4f5f7; border-radius: 999px;\n    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.28); backdrop-filter: blur(8px);\n    font: 12px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;\n    pointer-events: auto; user-select: none;\n  }\n  button {\n    all: unset; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center;\n    width: 24px; height: 24px; border-radius: 999px; cursor: pointer; color: inherit;\n    background: rgba(255, 255, 255, 0.12);\n  }\n  button:hover { background: rgba(255, 255, 255, 0.22); }\n  button:disabled { opacity: 0.35; cursor: default; }\n  .count { min-width: 34px; text-align: center; font-variant-numeric: tabular-nums; opacity: 0.9; }\n  select {\n    all: unset; box-sizing: border-box; cursor: pointer; color: inherit; padding: 2px 6px;\n    border-radius: 999px; background: rgba(255, 255, 255, 0.12); font: inherit; max-width: 160px;\n  }\n  option { color: #111318; }\n`;\n  function findCarousel() {\n    const root = document.querySelector(".viz-carousel");\n    if (!root) return null;\n    const variants = Array.from(root.children).filter(\n      (child) => child instanceof HTMLElement && child.hasAttribute("data-variant")\n    );\n    return variants.length >= 2 ? { root, variants } : null;\n  }\n  function setupCarousel(post, language2, onChange) {\n    const found = findCarousel();\n    if (!found) return null;\n    const { root, variants } = found;\n    let index = Math.max(\n      0,\n      variants.findIndex((variant) => !variant.hidden)\n    );\n    const host = document.createElement("div");\n    host.setAttribute("data-dsh-design-carousel", "");\n    const shadow = host.attachShadow({ mode: "open" });\n    const style = document.createElement("style");\n    style.textContent = STYLE;\n    const bar = document.createElement("div");\n    bar.className = "bar";\n    bar.setAttribute("role", "group");\n    bar.setAttribute("aria-label", root.getAttribute("aria-label") ?? "Design variants");\n    const previousOverride = root.getAttribute("data-previous-label");\n    const nextOverride = root.getAttribute("data-next-label");\n    const rootLabel = root.getAttribute("aria-label");\n    const previous = document.createElement("button");\n    previous.type = "button";\n    previous.textContent = "\\u2039";\n    const next = document.createElement("button");\n    next.type = "button";\n    next.textContent = "\\u203A";\n    const count = document.createElement("span");\n    count.className = "count";\n    const picker = document.createElement("select");\n    for (const [position, variant] of variants.entries()) {\n      const option = document.createElement("option");\n      option.value = String(position);\n      option.textContent = variant.getAttribute("data-variant") ?? `Variant ${position + 1}`;\n      picker.appendChild(option);\n    }\n    const applyLabels = (nextLanguage) => {\n      const labels = bridgeLabels(nextLanguage);\n      previous.setAttribute("aria-label", previousOverride ?? labels.previous);\n      next.setAttribute("aria-label", nextOverride ?? labels.next);\n      picker.setAttribute("aria-label", labels.variants);\n      bar.setAttribute("aria-label", rootLabel ?? labels.designVariants);\n    };\n    applyLabels(language2);\n    bar.append(previous, count, picker, next);\n    shadow.append(style, bar);\n    document.documentElement.appendChild(host);\n    const name = (position) => variants[position]?.getAttribute("data-variant") ?? `Variant ${position + 1}`;\n    const names = () => variants.map((_, position) => name(position));\n    const render = () => {\n      variants.forEach((variant, position) => {\n        variant.hidden = position !== index;\n      });\n      count.textContent = `${index + 1} / ${variants.length}`;\n      picker.value = String(index);\n      previous.disabled = index === 0;\n      next.disabled = index === variants.length - 1;\n    };\n    const announce = () => {\n      post({ v: 1, type: "variant", variant: { count: variants.length, index, name: name(index), names: names() } });\n    };\n    const go = (nextIndex) => {\n      index = Math.min(variants.length - 1, Math.max(0, nextIndex));\n      render();\n      announce();\n      onChange?.();\n    };\n    previous.addEventListener("click", () => go(index - 1));\n    next.addEventListener("click", () => go(index + 1));\n    picker.addEventListener("change", () => go(Number(picker.value)));\n    render();\n    announce();\n    return {\n      state: () => ({ count: variants.length, index, name: name(index), names: names() }),\n      select(target) {\n        const position = variants.findIndex((_, number) => name(number) === target);\n        if (position < 0) return false;\n        if (position !== index) go(position);\n        return true;\n      },\n      setLanguage: applyLabels,\n      destroy() {\n        host.remove();\n        variants.forEach((variant) => {\n          variant.hidden = false;\n        });\n      }\n    };\n  }\n\n  // src/client/bridge/messaging.ts\n  function createChannel() {\n    let port = null;\n    let attempts = 0;\n    let timer = 0;\n    let handlers = null;\n    const post = (message) => {\n      if (!port) return;\n      try {\n        port.postMessage(message);\n      } catch {\n      }\n    };\n    const hello = () => {\n      if (port || attempts >= HELLO_MAX_ATTEMPTS) {\n        if (timer) window.clearInterval(timer);\n        return;\n      }\n      attempts += 1;\n      window.parent.postMessage({ v: PROTOCOL_VERSION, type: "hello" }, "*");\n    };\n    const connect = (next) => {\n      handlers = next;\n      window.addEventListener(\n        "message",\n        (event) => {\n          if (port) return;\n          if (event.source !== window.parent) return;\n          if (!isInitMessage(event.data)) return;\n          const candidate = event.ports[0];\n          if (!candidate) return;\n          event.stopImmediatePropagation();\n          port = candidate;\n          if (timer) window.clearInterval(timer);\n          candidate.addEventListener("message", (messageEvent) => {\n            if (isHostMessage(messageEvent.data)) handlers?.message(messageEvent.data);\n          });\n          candidate.start();\n          handlers?.init(event.data);\n          post({ v: PROTOCOL_VERSION, type: "ready", capabilities: handlers?.capabilities() ?? { tweaks: false, carousel: false } });\n        },\n        true\n      );\n      timer = window.setInterval(hello, HELLO_RETRY_MS);\n      hello();\n    };\n    return { post, connect };\n  }\n\n  // src/client/bridge/openai.ts\n  function isPlainObject(value) {\n    return typeof value === "object" && value !== null && !Array.isArray(value);\n  }\n  function serializeState(value) {\n    if (!isPlainObject(value)) throw new TypeError("Widget state must be a JSON object");\n    const serialized = JSON.stringify(value);\n    if (serialized.length > MAX_WIDGET_STATE_LENGTH) throw new TypeError("Widget state must be at most 16 KiB");\n    return JSON.parse(serialized);\n  }\n  function installOpenAI(post, initial) {\n    let state = initial;\n    const updateState = (next) => {\n      state = next;\n      openai2.widgetState = next;\n      window.dispatchEvent(new CustomEvent("openai:set_globals", { detail: { globals: { widgetState: next } } }));\n    };\n    const openai2 = {\n      theme: "light",\n      visualizationTheme: "light",\n      visualizationStyleVariables: {},\n      widgetState: state,\n      statePersistence: "session",\n      stateModelContext: "none",\n      async setWidgetState(next) {\n        const serialized = serializeState(typeof next === "function" ? next(state) : next);\n        post({ v: 1, type: "widget-state", state: serialized });\n        updateState(serialized);\n      },\n      async sendFollowUpMessage(options) {\n        const prompt = typeof options?.prompt === "string" ? options.prompt : "";\n        if (prompt.trim().length > 0) post({ v: 1, type: "follow-up", prompt });\n      },\n      openExternal(options) {\n        if (typeof options?.href === "string" && options.href.length > 0) {\n          post({ v: 1, type: "open-external", href: options.href });\n        }\n      }\n    };\n    const publish = () => {\n      ;\n      window.openai = openai2;\n    };\n    publish();\n    return {\n      sync(scheme2) {\n        openai2.theme = scheme2;\n        openai2.visualizationTheme = scheme2;\n        publish();\n        window.dispatchEvent(new CustomEvent("openai:set_globals", { detail: { globals: { theme: scheme2, visualizationTheme: scheme2 } } }));\n      },\n      restore: updateState,\n      state() {\n        return state;\n      }\n    };\n  }\n\n  // src/client/bridge/overlay.ts\n  var STYLE2 = `\n  :host { all: initial; }\n  .outline {\n    position: absolute; box-sizing: border-box; border-radius: 2px;\n    border: 1.5px solid #5b8def; background: rgba(91, 141, 239, 0.12);\n    pointer-events: none; display: none;\n  }\n  .outline[data-mode="flash"] { border-color: #e05d5d; background: rgba(224, 93, 93, 0.15); }\n  .label {\n    position: absolute; max-width: 280px; overflow: hidden; text-overflow: ellipsis;\n    white-space: nowrap; padding: 2px 6px; border-radius: 4px;\n    background: #111318; color: #f4f5f7; font: 11px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;\n    pointer-events: none; display: none;\n  }\n  .pins { position: absolute; inset: 0; pointer-events: none; }\n  .pin {\n    position: absolute; width: 20px; height: 20px; border-radius: 999px;\n    background: #7c3aed; color: #fff; font: 600 11px/20px system-ui, sans-serif;\n    text-align: center; transform: translate(-50%, -50%);\n    box-shadow: 0 0 0 2px rgba(255,255,255,.85), 0 2px 6px rgba(0,0,0,.35);\n  }\n  .pin[data-stale="true"] { background: #8b8f98; }\n`;\n  function place(element, rect) {\n    element.style.left = `${rect.x}px`;\n    element.style.top = `${rect.y}px`;\n    element.style.width = `${rect.w}px`;\n    element.style.height = `${rect.h}px`;\n  }\n  function createOverlay() {\n    const host = document.createElement("div");\n    host.setAttribute("data-dsh-design-overlay", "");\n    host.style.cssText = "all:initial;position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483647;pointer-events:none;contain:layout style;";\n    const shadow = host.attachShadow({ mode: "open" });\n    const style = document.createElement("style");\n    style.textContent = STYLE2;\n    const outline = document.createElement("div");\n    outline.className = "outline";\n    const label = document.createElement("div");\n    label.className = "label";\n    const pins2 = document.createElement("div");\n    pins2.className = "pins";\n    shadow.append(style, outline, label, pins2);\n    document.documentElement.appendChild(host);\n    let flashTimer = 0;\n    const pinElements = /* @__PURE__ */ new Map();\n    return {\n      outline(rect, text) {\n        if (!rect) {\n          outline.style.display = "none";\n          label.style.display = "none";\n          return;\n        }\n        place(outline, rect);\n        outline.style.display = "block";\n        outline.dataset["mode"] = "hover";\n        if (text) {\n          label.textContent = text;\n          label.style.display = "block";\n          const top = rect.y > 26 ? rect.y - 22 : rect.y + rect.h + 4;\n          label.style.left = `${Math.max(0, rect.x)}px`;\n          label.style.top = `${top}px`;\n        } else {\n          label.style.display = "none";\n        }\n      },\n      flash(rect) {\n        place(outline, rect);\n        outline.style.display = "block";\n        outline.dataset["mode"] = "flash";\n        window.clearTimeout(flashTimer);\n        flashTimer = window.setTimeout(() => {\n          outline.style.display = "none";\n        }, 1400);\n      },\n      pins(items) {\n        const live = new Set(items.map((item) => item.id));\n        for (const [id, element] of pinElements) {\n          if (!live.has(id)) {\n            element.remove();\n            pinElements.delete(id);\n          }\n        }\n        for (const item of items) {\n          let element = pinElements.get(item.id);\n          if (!element) {\n            element = document.createElement("div");\n            element.className = "pin";\n            pins2.appendChild(element);\n            pinElements.set(item.id, element);\n          }\n          element.textContent = String(item.index);\n          element.style.display = "block";\n          element.style.left = `${item.rect.x + item.rect.w - 6}px`;\n          element.style.top = `${item.rect.y + 6}px`;\n          element.dataset["stale"] = "false";\n        }\n      },\n      destroy() {\n        window.clearTimeout(flashTimer);\n        host.remove();\n      }\n    };\n  }\n\n  // src/client/bridge/pins.ts\n  function createPins(overlay2, post, variantOf2, options = {}) {\n    let comments = [];\n    const positions = /* @__PURE__ */ new Map();\n    let frame = 0;\n    const draw = () => {\n      const items = [];\n      const results = [];\n      const variant = variantOf2();\n      const screen = options.screenOf?.();\n      comments.forEach((comment, index) => {\n        if (comment.variant !== void 0 && comment.variant !== variant) return;\n        if (comment.screen !== void 0 && screen !== void 0 && comment.screen !== screen) {\n          if (options.hasScreen?.(comment.screen) === true) return;\n        }\n        const element = resolveElement(comment.selector, comment.snapshot);\n        if (!element) {\n          results.push({ id: comment.id, ok: false });\n          positions.delete(comment.id);\n          return;\n        }\n        const rect = rectOf(element);\n        if (rect.w === 0 && rect.h === 0) {\n          results.push({ id: comment.id, ok: true });\n          return;\n        }\n        positions.set(comment.id, rect);\n        items.push({ id: comment.id, index: index + 1, rect });\n        results.push({ id: comment.id, ok: true, rect });\n      });\n      overlay2.pins(items);\n      post({ v: 1, type: "resolved", results });\n    };\n    const refresh = () => {\n      window.cancelAnimationFrame(frame);\n      frame = window.requestAnimationFrame(draw);\n    };\n    const onScroll = () => refresh();\n    window.addEventListener("scroll", onScroll, { capture: true, passive: true });\n    window.addEventListener("resize", onScroll, { passive: true });\n    return {\n      set(next) {\n        comments = next;\n        refresh();\n      },\n      refresh,\n      destroy() {\n        window.removeEventListener("scroll", onScroll, true);\n        window.removeEventListener("resize", onScroll);\n        window.cancelAnimationFrame(frame);\n        overlay2.pins([]);\n      }\n    };\n  }\n\n  // src/client/bridge/screens.ts\n  var SCREEN_CHANGE_EVENT = "dsh-design-screen";\n  var SCREEN_REQUEST_EVENT = "dsh-design-screen-request";\n  var MAX_SCREENS = 64;\n  var MAX_HISTORY = 64;\n  var MAX_ID_LENGTH = 120;\n  var MAX_LABEL_LENGTH = 200;\n  var BACK_TARGET = "__back";\n  function cleanText2(value) {\n    return (value ?? "").replace(/\\s+/g, " ").trim();\n  }\n  function truncate(value, max) {\n    return value.length > max ? value.slice(0, max) : value;\n  }\n  function readLayout() {\n    const holder = document.querySelector("[data-dp-screens]");\n    return holder?.getAttribute("data-dp-screens")?.trim().toLowerCase() === "scroll" ? "scroll" : "switch";\n  }\n  function variantOfElement(element) {\n    const holder = element.closest("[data-variant]");\n    const name = holder?.getAttribute("data-variant")?.trim();\n    return name && name.length > 0 ? name : void 0;\n  }\n  function labelOf(element, id) {\n    const explicit = cleanText2(element.getAttribute("data-dp-screen-label") ?? element.getAttribute("data-dp-screen-title"));\n    if (explicit.length > 0) return truncate(explicit, MAX_LABEL_LENGTH);\n    const aria = cleanText2(element.getAttribute("aria-label"));\n    if (aria.length > 0) return truncate(aria, MAX_LABEL_LENGTH);\n    const heading = element.querySelector("h1, h2, h3, [data-dp-screen-heading]");\n    const headingText = cleanText2(heading?.textContent);\n    if (headingText.length > 0) return truncate(headingText, MAX_LABEL_LENGTH);\n    return truncate(id, MAX_LABEL_LENGTH);\n  }\n  function discover() {\n    const elements = Array.from(document.querySelectorAll("[data-dp-screen]"));\n    if (elements.length === 0) return null;\n    const entries = [];\n    const used = /* @__PURE__ */ new Set();\n    for (const element of elements) {\n      if (entries.length >= MAX_SCREENS) break;\n      const raw = truncate(cleanText2(element.getAttribute("data-dp-screen")), MAX_ID_LENGTH);\n      let id = raw.length > 0 && !/\\s/.test(raw) ? raw : `screen-${entries.length + 1}`;\n      if (used.has(id)) {\n        let suffix = 2;\n        while (used.has(`${id}-${suffix}`)) suffix += 1;\n        id = `${id}-${suffix}`;\n      }\n      used.add(id);\n      const variant = variantOfElement(element);\n      entries.push({\n        id,\n        label: labelOf(element, id),\n        element,\n        ...variant === void 0 ? {} : { variant }\n      });\n    }\n    if (entries.length === 0) return null;\n    return { layout: readLayout(), entries };\n  }\n  function hiddenVariant(element) {\n    const holder = element.closest("[data-variant]");\n    if (!(holder instanceof HTMLElement)) return false;\n    return holder.hidden;\n  }\n  function pickInitial(entries) {\n    const hash = (() => {\n      try {\n        const raw = window.location.hash.replace(/^#/, "");\n        return raw.length > 0 ? decodeURIComponent(raw) : "";\n      } catch {\n        return "";\n      }\n    })();\n    if (hash.length > 0 && entries.some((entry) => entry.id === hash)) return hash;\n    const authored = entries.find((entry) => entry.element.getAttribute("data-dp-screen-active") === "true");\n    if (authored) return authored.id;\n    const visible = entries.find((entry) => !entry.element.hidden && !hiddenVariant(entry.element));\n    return (visible ?? entries[0]).id;\n  }\n  function setupScreens(options) {\n    const { post, mode, variantOf: variantOf2, selectVariant, onChange } = options;\n    let discovered = discover();\n    let active = null;\n    let history = [];\n    let suppressVariantSync = false;\n    let lastSerialized = "";\n    const serialized = () => discovered && active !== null ? JSON.stringify({\n      layout: discovered.layout,\n      screens: discovered.entries.map((entry, index) => ({ id: entry.id, label: entry.label, index })),\n      active,\n      history\n    }) : "";\n    const publicScreens = () => (discovered?.entries ?? []).map((entry, index) => ({ id: entry.id, label: entry.label, index }));\n    const current = () => discovered && active !== null ? { layout: discovered.layout, screens: publicScreens(), active, history: [...history] } : null;\n    const entryOf = (id) => id === null ? void 0 : discovered?.entries.find((entry) => entry.id === id);\n    const postScreens = () => {\n      const snapshot = current();\n      lastSerialized = serialized();\n      if (snapshot) {\n        post({ v: 1, type: "screens", ...snapshot });\n      } else {\n        post({ v: 1, type: "screens", layout: "switch", screens: [], active: null, history: [] });\n      }\n    };\n    const resetScroll = () => {\n      document.documentElement.scrollTop = 0;\n      if (document.body) document.body.scrollTop = 0;\n    };\n    const scrollIntoView = (element, smooth) => {\n      if (typeof element.scrollIntoView !== "function") return;\n      try {\n        element.scrollIntoView({ block: "start", inline: "nearest", behavior: smooth ? "smooth" : "auto" });\n      } catch {\n        try {\n          element.scrollIntoView();\n        } catch {\n        }\n      }\n    };\n    const apply = (smooth) => {\n      if (!discovered || active === null) return;\n      for (const entry of discovered.entries) {\n        const isActive = entry.id === active;\n        entry.element.setAttribute("data-dp-screen-active", isActive ? "true" : "false");\n        entry.element.hidden = discovered.layout === "switch" ? !isActive : false;\n      }\n      if (discovered.layout === "scroll") {\n        const entry = entryOf(active);\n        if (entry) scrollIntoView(entry.element, smooth);\n      } else {\n        resetScroll();\n      }\n    };\n    const dispatchChange = (screen, previous, source) => {\n      window.dispatchEvent(\n        new CustomEvent(SCREEN_CHANGE_EVENT, {\n          detail: { screen, previous, source, history: [...history] }\n        })\n      );\n    };\n    const commit = (next, previous, source, smooth = false) => {\n      active = next;\n      apply(smooth);\n      postScreens();\n      if (previous !== next) dispatchChange(next, previous, source);\n      onChange?.();\n    };\n    const ensureVariant = (entry) => {\n      if (entry.variant === void 0 || !selectVariant) return;\n      if (variantOf2?.() === entry.variant) return;\n      suppressVariantSync = true;\n      try {\n        selectVariant(entry.variant);\n      } finally {\n        suppressVariantSync = false;\n      }\n    };\n    const show = (id, showOptions = {}) => {\n      if (!discovered) return false;\n      const entry = entryOf(id);\n      if (!entry) return false;\n      const push = showOptions.push !== false;\n      const source = showOptions.source ?? "host";\n      const previous = active;\n      ensureVariant(entry);\n      if (discovered.layout === "scroll") {\n        if (previous === id) {\n          apply(true);\n          return true;\n        }\n      }\n      if (push) {\n        if (previous !== id) {\n          history = [...history, id].slice(-MAX_HISTORY);\n        }\n      } else if (history.length === 0) {\n        history = [id];\n      } else {\n        history = [...history.slice(0, -1), id];\n      }\n      if (previous === id) {\n        apply(source !== "locate" && source !== "refresh");\n        if (serialized() !== lastSerialized) postScreens();\n        return true;\n      }\n      commit(id, previous, source, source === "goto" || source === "host" || source === "back" || source === "request");\n      return true;\n    };\n    const back = () => {\n      if (!discovered || history.length <= 1) return false;\n      let target = null;\n      let nextHistory = history.slice(0, -1);\n      while (nextHistory.length > 0) {\n        const candidate = nextHistory[nextHistory.length - 1];\n        if (entryOf(candidate)) {\n          target = candidate;\n          break;\n        }\n        nextHistory = nextHistory.slice(0, -1);\n      }\n      if (target === null) {\n        history = nextHistory;\n        return false;\n      }\n      const previous = active;\n      history = nextHistory;\n      const entry = entryOf(target);\n      if (entry) ensureVariant(entry);\n      commit(target, previous, "back", true);\n      return true;\n    };\n    if (discovered) {\n      active = pickInitial(discovered.entries);\n      history = [active];\n      apply(false);\n      lastSerialized = serialized();\n      window.dispatchEvent(\n        new CustomEvent(SCREEN_CHANGE_EVENT, {\n          detail: { screen: active, previous: null, source: "init", history: [...history] }\n        })\n      );\n    }\n    const parseIdTarget = (element) => {\n      if (!element) return null;\n      const explicit = element.closest("[data-dp-goto]");\n      if (explicit) {\n        const raw = cleanText2(explicit.getAttribute("data-dp-goto"));\n        if (raw.length > 0) return { id: raw.slice(0, MAX_ID_LENGTH + 8), element: explicit };\n      }\n      const anchor = element.closest("a[href]");\n      if (!anchor) return null;\n      const href = anchor.getAttribute("href") ?? "";\n      if (!href.startsWith("#")) return null;\n      let id = href.slice(1).trim();\n      try {\n        id = decodeURIComponent(id);\n      } catch {\n      }\n      return id.length > 0 ? { id: id.slice(0, MAX_ID_LENGTH + 8), element: anchor } : null;\n    };\n    const onClick = (event) => {\n      if (mode() !== "browse") return;\n      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;\n      const target = event.target instanceof Element ? event.target : event.target instanceof Node ? event.target.parentElement : null;\n      const found = parseIdTarget(target);\n      if (!found) return;\n      const { id } = found;\n      if (id === BACK_TARGET) {\n        event.preventDefault();\n        back();\n        return;\n      }\n      if (!entryOf(id)) return;\n      event.preventDefault();\n      show(id, { push: true, source: "goto" });\n    };\n    const onHash = () => {\n      if (mode() !== "browse") return;\n      let id = window.location.hash.replace(/^#/, "").trim();\n      try {\n        id = decodeURIComponent(id);\n      } catch {\n      }\n      if (id.length === 0 || !entryOf(id)) return;\n      show(id, { push: true, source: "hash" });\n    };\n    const onRequest = (event) => {\n      const detail = event.detail;\n      if (typeof detail === "string") {\n        if (detail === BACK_TARGET || detail === "back") back();\n        else show(detail, { push: true, source: "request" });\n        return;\n      }\n      if (typeof detail !== "object" || detail === null) return;\n      const record = detail;\n      if (record.action === "back" || record.screen === BACK_TARGET) {\n        back();\n        return;\n      }\n      if (typeof record.screen === "string" && record.screen.length > 0) {\n        show(record.screen, { push: true, source: "request" });\n      }\n    };\n    const refresh = () => {\n      const next = discover();\n      if (next === null) {\n        if (discovered === null) return;\n        const wasActive = active;\n        discovered = null;\n        active = null;\n        history = [];\n        postScreens();\n        if (wasActive !== null) dispatchChange("", wasActive, "refresh");\n        return;\n      }\n      const previousActive = active;\n      const previousLayout = discovered?.layout ?? null;\n      const previousEntries = discovered?.entries ?? [];\n      discovered = next;\n      const known = new Set(next.entries.map((entry) => entry.id));\n      history = history.filter((id) => known.has(id));\n      let resolvedActive = previousActive !== null && known.has(previousActive) ? previousActive : pickInitial(next.entries);\n      if (!known.has(resolvedActive)) resolvedActive = next.entries[0].id;\n      if (previousActive !== resolvedActive) {\n        if (history.length === 0 || history[history.length - 1] !== resolvedActive) {\n          history = [...history, resolvedActive].slice(-MAX_HISTORY);\n        }\n      } else if (history.length === 0) {\n        history = [resolvedActive];\n      }\n      const layoutChanged = previousLayout !== next.layout;\n      const entriesChanged = previousEntries.length !== next.entries.length || previousEntries.some((entry, index) => entry.id !== next.entries[index]?.id || entry.label !== next.entries[index]?.label);\n      const activeChanged = previousActive !== resolvedActive;\n      active = resolvedActive;\n      if (layoutChanged || entriesChanged || activeChanged || serialized() !== lastSerialized) {\n        apply(false);\n        postScreens();\n        if (activeChanged) dispatchChange(resolvedActive, previousActive, "refresh");\n        onChange?.();\n      }\n    };\n    const syncVariant = () => {\n      if (suppressVariantSync || !discovered || active === null) return;\n      const entry = entryOf(active);\n      if (!entry || entry.variant === void 0) return;\n      if (!hiddenVariant(entry.element) && variantOf2?.() === entry.variant) return;\n      const visible = discovered.entries.find((candidate) => !hiddenVariant(candidate.element));\n      if (!visible || visible.id === active) return;\n      const previous = active;\n      active = visible.id;\n      history = [...history.slice(0, -1), visible.id];\n      apply(false);\n      postScreens();\n      dispatchChange(visible.id, previous, "variant");\n      onChange?.();\n    };\n    const checkpoint = () => {\n      const savedActive = active;\n      const savedHistory = [...history];\n      return () => {\n        if (!discovered || savedActive === null) return;\n        if (!entryOf(savedActive)) return;\n        const previous = active;\n        active = savedActive;\n        history = savedHistory.filter((id) => entryOf(id) !== void 0);\n        if (history.length === 0) history = [savedActive];\n        if (history[history.length - 1] !== savedActive) history = [...history, savedActive].slice(-MAX_HISTORY);\n        apply(false);\n        postScreens();\n        if (previous !== savedActive) dispatchChange(savedActive, previous, "restore");\n        onChange?.();\n      };\n    };\n    window.addEventListener("click", onClick, true);\n    window.addEventListener("hashchange", onHash);\n    window.addEventListener(SCREEN_REQUEST_EVENT, onRequest);\n    return {\n      state: current,\n      has: (id) => entryOf(id) !== void 0,\n      show,\n      back,\n      checkpoint,\n      refresh,\n      syncVariant,\n      announce: postScreens,\n      destroy() {\n        window.removeEventListener("click", onClick, true);\n        window.removeEventListener("hashchange", onHash);\n        window.removeEventListener(SCREEN_REQUEST_EVENT, onRequest);\n      }\n    };\n  }\n\n  // src/client/bridge/states.ts\n  var STATE_CHANGE_EVENT = "dsh-design-state";\n  var STATE_REQUEST_EVENT = "dsh-design-state-request";\n  var MAX_STATES = 32;\n  var MAX_STATE_LENGTH = 64;\n  function parseStates(text) {\n    const out = [];\n    for (const raw of (text ?? "").split(/[,\\s]+/)) {\n      const value = raw.trim();\n      if (value.length === 0 || value.length > MAX_STATE_LENGTH) continue;\n      if (out.includes(value)) continue;\n      if (out.length >= MAX_STATES) break;\n      out.push(value);\n    }\n    return out;\n  }\n  function discover2() {\n    const root = document.querySelector("[data-dp-states]");\n    if (!root) return null;\n    const states2 = parseStates(root.getAttribute("data-dp-states"));\n    return states2.length > 0 ? { root, states: states2 } : null;\n  }\n  function setupStates({ post, onChange }) {\n    let discovered = discover2();\n    let active = null;\n    let attachedRoot = null;\n    const postState = () => {\n      if (!discovered || active === null) return;\n      post({ v: 1, type: "states", states: discovered.states, active });\n    };\n    const current = () => discovered && active !== null ? { states: discovered.states, active } : null;\n    const writeAttribute = (root, value) => {\n      if (root.getAttribute("data-dp-state") !== value) root.setAttribute("data-dp-state", value);\n    };\n    const adopt = (root, states2, preferred) => {\n      const authored = root.getAttribute("data-dp-state");\n      const next = preferred !== void 0 && preferred !== null && states2.includes(preferred) ? preferred : authored !== null && states2.includes(authored) ? authored : states2[0];\n      writeAttribute(root, next);\n      return next;\n    };\n    const apply = (next, source) => {\n      if (!discovered || !discovered.states.includes(next)) return false;\n      const previous = active;\n      if (previous === next && discovered.root.getAttribute("data-dp-state") === next) return true;\n      active = next;\n      writeAttribute(discovered.root, next);\n      if (previous !== next) {\n        discovered.root.dispatchEvent(\n          new CustomEvent(STATE_CHANGE_EVENT, {\n            bubbles: true,\n            detail: { state: next, previous, source }\n          })\n        );\n      }\n      postState();\n      const snapshot = current();\n      if (snapshot) onChange?.(snapshot);\n      return true;\n    };\n    const refresh = () => {\n      const found = discover2();\n      const previousRoot = discovered?.root ?? null;\n      const previousStates = discovered?.states ?? [];\n      if (found === null) {\n        discovered = null;\n        active = null;\n        attachedRoot = null;\n        return;\n      }\n      discovered = found;\n      attachedRoot = found.root;\n      const sameList = previousRoot === found.root && previousStates.length === found.states.length && previousStates.every((state, index) => state === found.states[index]);\n      const next = adopt(found.root, found.states, sameList ? active : null);\n      const changed = active !== next || !sameList;\n      active = next;\n      if (changed) {\n        postState();\n        const snapshot = current();\n        if (snapshot) onChange?.(snapshot);\n      }\n    };\n    if (discovered) {\n      attachedRoot = discovered.root;\n      active = adopt(discovered.root, discovered.states);\n    }\n    const onRequest = (event) => {\n      const detail = event.detail;\n      const requested = typeof detail === "string" ? detail : typeof detail === "object" && detail !== null && typeof detail.state === "string" ? detail.state : null;\n      if (requested !== null) apply(requested, "request");\n    };\n    window.addEventListener(STATE_REQUEST_EVENT, onRequest);\n    return {\n      state: current,\n      announce: postState,\n      set: (next) => apply(next, "host"),\n      refresh,\n      destroy() {\n        window.removeEventListener(STATE_REQUEST_EVENT, onRequest);\n        if (attachedRoot) attachedRoot = null;\n      }\n    };\n  }\n\n  // src/shared/tokens.ts\n  var TOKEN_VAR_PREFIX = "--dp-token-";\n  var MAX_TOKENS = 256;\n  var MAX_TOKEN_ID_LENGTH = 160;\n  var MAX_TOKEN_VALUE_LENGTH = 400;\n  var MAX_TOKEN_LABEL_LENGTH = 200;\n  function isRecord2(value) {\n    return typeof value === "object" && value !== null && !Array.isArray(value);\n  }\n  function primitiveText(value) {\n    if (typeof value === "string") return value;\n    if (typeof value === "number" && Number.isFinite(value)) return String(value);\n    if (typeof value === "boolean") return String(value);\n    return null;\n  }\n  function slug(value) {\n    return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);\n  }\n  function normalizeTokenVar(key) {\n    const trimmed = key.trim();\n    if (trimmed.length === 0 || trimmed.length > MAX_TOKEN_ID_LENGTH) return null;\n    if (trimmed.startsWith("--")) {\n      const name = trimmed.slice(2);\n      return /^[A-Za-z0-9_-]+$/.test(name) && /[A-Za-z0-9]/.test(name) ? trimmed : null;\n    }\n    const base = slug(trimmed);\n    return base.length > 0 ? `${TOKEN_VAR_PREFIX}${base}` : null;\n  }\n  function tokenSuffix(id) {\n    if (id.startsWith(TOKEN_VAR_PREFIX)) return id.slice(TOKEN_VAR_PREFIX.length);\n    if (id.startsWith("--")) return id.slice(2);\n    return id;\n  }\n  function humanizeTokenLabel(id) {\n    const suffix = tokenSuffix(id);\n    const words = suffix.split(/[-_./]+/).filter((part) => part.length > 0);\n    if (words.length === 0) return id.slice(0, MAX_TOKEN_LABEL_LENGTH);\n    const label = words.join(" ").replace(/\\b[a-z]/g, (letter) => letter.toUpperCase());\n    return label.slice(0, MAX_TOKEN_LABEL_LENGTH);\n  }\n  function tokenGroupOf(id) {\n    if (id.startsWith("tweak.")) return "tweak";\n    const suffix = tokenSuffix(id);\n    const first = suffix.split(/[-_./]+/).find((part) => part.length > 0) ?? "general";\n    return first.toLowerCase().slice(0, 40);\n  }\n  var COLOR_FUNCTIONS = /^(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark|device-cmyk)\\(/i;\n  var COLOR_NAMES = /* @__PURE__ */ new Set([\n    "transparent",\n    "currentcolor",\n    "white",\n    "black",\n    "red",\n    "green",\n    "blue",\n    "orange",\n    "yellow",\n    "purple",\n    "gray",\n    "grey",\n    "silver",\n    "navy",\n    "teal",\n    "maroon",\n    "olive",\n    "lime",\n    "aqua",\n    "fuchsia"\n  ]);\n  function isColorTokenValue(value) {\n    const text = value.trim();\n    if (text.length === 0) return false;\n    if (text.startsWith("#")) return /^#(?:[0-9a-f]{3,8})$/i.test(text);\n    if (COLOR_FUNCTIONS.test(text)) return true;\n    return COLOR_NAMES.has(text.toLowerCase());\n  }\n  function isSafeTokenValue(value) {\n    return value.length > 0 && value.length <= MAX_TOKEN_VALUE_LENGTH && !/[;{}\\n\\r]|<\\/style/i.test(value);\n  }\n  function inferTokenKind(id, value) {\n    const text = String(value).trim();\n    const lower = id.toLowerCase();\n    if (isColorTokenValue(text)) return "color";\n    if (/shadow|elevation/.test(lower)) return "shadow";\n    if (/font|typeface/.test(lower)) return "font";\n    if (/(?:duration|delay|motion|ease|transition)/.test(lower)) return "value";\n    if (/(?:radius|space|gap|pad|margin|inset|size|width|height|leading|tracking|layout|gutter|border-width|stroke)/.test(lower) || /^-?\\d*\\.?\\d+(?:px|rem|em|%|vh|vw|vmin|vmax|pt|ch|ex|fr)$/i.test(text)) {\n      return "length";\n    }\n    return "value";\n  }\n  function parseDataTokens(text) {\n    const raw = (text ?? "").trim();\n    if (raw.length === 0) return { entries: [] };\n    const out = /* @__PURE__ */ new Map();\n    if (raw.startsWith("{") || raw.startsWith("[")) {\n      let parsed;\n      try {\n        parsed = JSON.parse(raw);\n      } catch {\n        return { entries: [], error: "Invalid JSON in data-dp-tokens" };\n      }\n      if (!isRecord2(parsed)) return { entries: [], error: "data-dp-tokens must be a JSON object" };\n      for (const [key, value] of Object.entries(parsed)) {\n        const id = normalizeTokenVar(key);\n        const item = primitiveText(value);\n        if (id === null || item === null || item.length > MAX_TOKEN_VALUE_LENGTH) continue;\n        if (out.size >= MAX_TOKENS) break;\n        out.set(id, item);\n      }\n      return { entries: [...out].map(([id, value]) => ({ id, value })) };\n    }\n    for (const chunk of raw.split(/[;\\n]+/)) {\n      const line = chunk.trim();\n      if (line.length === 0 || line.startsWith("//")) continue;\n      const eq = line.indexOf("=");\n      const colon = line.indexOf(":");\n      const split = eq >= 0 ? eq : colon;\n      if (split <= 0) continue;\n      const id = normalizeTokenVar(line.slice(0, split));\n      const value = line.slice(split + 1).trim();\n      if (id === null || value.length === 0 || value.length > MAX_TOKEN_VALUE_LENGTH) continue;\n      if (out.size >= MAX_TOKENS) break;\n      out.set(id, value);\n    }\n    return { entries: [...out].map(([id, value]) => ({ id, value })) };\n  }\n  function tweakTokenKind(control, id) {\n    switch (control.kind) {\n      case "color":\n        return "color";\n      case "toggle":\n        return "toggle";\n      case "select":\n        return "select";\n      default: {\n        if (control.unit !== void 0 && /^(?:px|rem|em|%|vh|vw|vmin|vmax|pt|ch|ex)$/i.test(control.unit)) return "length";\n        return inferTokenKind(id, control.value);\n      }\n    }\n  }\n  function deriveTweakTokens(groups) {\n    const tokens2 = [];\n    for (const group of groups) {\n      if (!group.visible) continue;\n      for (const control of group.controls) {\n        if (tokens2.length >= MAX_TOKENS) return tokens2;\n        const id = `tweak.${group.id}.${control.id}`;\n        const reference = control.reference;\n        const label = `${group.label} / ${control.label}`.slice(0, MAX_TOKEN_LABEL_LENGTH);\n        const token = {\n          id,\n          label,\n          value: control.value,\n          kind: tweakTokenKind(control, id),\n          source: "tweak",\n          group: group.label,\n          ...typeof reference === "string" && reference.startsWith("--") ? { var: reference } : {},\n          ...control.kind === "slider" && control.unit ? { unit: control.unit } : {}\n        };\n        tokens2.push(token);\n      }\n    }\n    return tokens2;\n  }\n  function isTweakTokenId(id) {\n    return id.startsWith("tweak.");\n  }\n  function parseTweakTokenId(id) {\n    const match = /^tweak\\.([A-Za-z0-9_-]+)\\.([A-Za-z0-9_-]+)$/.exec(id);\n    return match === null ? null : { groupId: match[1], controlId: match[2] };\n  }\n\n  // src/client/bridge/tokens.ts\n  var TOKEN_CHANGE_EVENT = "dsh-design-tokens";\n  var TOKEN_ID_PATTERN = /^--(?=.*[A-Za-z0-9])[A-Za-z0-9_-]+$/;\n  var TWEAK_ID_PATTERN = /^tweak\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+$/;\n  var TOKEN_LABEL_MAX = MAX_TOKEN_LABEL_LENGTH;\n  var TOKEN_VALUE_MAX = MAX_TOKEN_VALUE_LENGTH;\n  function isTokenId2(id) {\n    return TOKEN_ID_PATTERN.test(id) || TWEAK_ID_PATTERN.test(id);\n  }\n  function styleItem(style, index) {\n    const indexed = style[index];\n    if (typeof indexed === "string") return indexed;\n    if (typeof style.item === "function") return style.item(index);\n    return "";\n  }\n  function escapePattern(value) {\n    return value.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&");\n  }\n  function declaredValue(style, property) {\n    const direct = typeof style.getPropertyValue === "function" ? style.getPropertyValue(property).trim() : "";\n    if (direct.length > 0) return direct;\n    const cssText = style.cssText ?? "";\n    const match = new RegExp(`${escapePattern(property)}\\\\s*:\\\\s*([^;]+)`).exec(cssText);\n    return match ? match[1].replace(/\\s*!important\\s*$/i, "").trim() : "";\n  }\n  function walkRules(rules, out) {\n    if (!rules) return;\n    for (let index = 0; index < rules.length; index += 1) {\n      const rule = rules[index];\n      if (rule.style) {\n        const style = rule.style;\n        for (let position = 0; position < style.length; position += 1) {\n          const property = styleItem(style, position);\n          if (!property.startsWith(TOKEN_VAR_PREFIX) || !TOKEN_ID_PATTERN.test(property)) continue;\n          const value = declaredValue(style, property);\n          if (value.length > 0 && value.length <= TOKEN_VALUE_MAX) out.set(property, value);\n        }\n      }\n      if (rule.cssRules) walkRules(rule.cssRules, out);\n    }\n  }\n  function readCssTokens(skip) {\n    const out = /* @__PURE__ */ new Map();\n    for (const sheet of Array.from(document.styleSheets)) {\n      if (skip !== void 0 && skip !== null && sheet === skip) continue;\n      const owner = sheet.ownerNode;\n      if (owner instanceof Element && (owner.hasAttribute("data-dsh-design-tokens") || owner.hasAttribute("data-dsh-design-scheme"))) {\n        continue;\n      }\n      try {\n        walkRules(sheet.cssRules, out);\n      } catch {\n      }\n    }\n    for (const element of Array.from(document.querySelectorAll(\'[style*="--dp-token-"]\'))) {\n      if (element.hasAttribute("data-dsh-design-tokens")) continue;\n      const raw = element.getAttribute("style") ?? "";\n      for (const match of raw.matchAll(/(--dp-token-[A-Za-z0-9_-]+)\\s*:\\s*([^;]+)/g)) {\n        const property = match[1];\n        const value = match[2].replace(/\\s*!important\\s*$/i, "").trim();\n        if (!TOKEN_ID_PATTERN.test(property) || value.length === 0 || value.length > TOKEN_VALUE_MAX) continue;\n        out.set(property, value);\n      }\n    }\n    return out;\n  }\n  function readAttributeTokens() {\n    const out = /* @__PURE__ */ new Map();\n    for (const element of Array.from(document.querySelectorAll("[data-dp-tokens]"))) {\n      const parsed = parseDataTokens(element.getAttribute("data-dp-tokens"));\n      for (const entry of parsed.entries) {\n        if (out.size >= MAX_TOKENS) return out;\n        out.set(entry.id, entry.value);\n      }\n    }\n    return out;\n  }\n  function setupTokens({ post, tweaks: tweaks2 }) {\n    const overrides = /* @__PURE__ */ new Map();\n    let attributeTokens = /* @__PURE__ */ new Map();\n    let cssTokens = /* @__PURE__ */ new Map();\n    let lastTokens = [];\n    let lastSerialized = "";\n    let managed = null;\n    const ensureManaged = () => {\n      if (managed && managed.isConnected) return managed;\n      managed = document.createElement("style");\n      managed.setAttribute("data-dsh-design-tokens", "");\n      (document.head ?? document.documentElement).appendChild(managed);\n      return managed;\n    };\n    const syncManagedStyle = () => {\n      const combined = /* @__PURE__ */ new Map();\n      for (const [id, value] of attributeTokens) {\n        if (TOKEN_ID_PATTERN.test(id) && isSafeTokenValue(value)) combined.set(id, value);\n      }\n      for (const [id, value] of overrides) {\n        if (TOKEN_ID_PATTERN.test(id) && isSafeTokenValue(value)) combined.set(id, value);\n      }\n      const style = ensureManaged();\n      style.textContent = combined.size === 0 ? "" : `:root{${[...combined].map(([id, value]) => `${id}: ${value} !important;`).join(" ")}}`;\n    };\n    const collect = () => {\n      cssTokens = readCssTokens(managed?.sheet ?? null);\n      attributeTokens = readAttributeTokens();\n      syncManagedStyle();\n      const computed = window.getComputedStyle(document.documentElement);\n      const names = [];\n      const seen = /* @__PURE__ */ new Set();\n      const add = (id) => {\n        if (seen.has(id) || names.length >= MAX_TOKENS) return;\n        seen.add(id);\n        names.push(id);\n      };\n      for (const id of cssTokens.keys()) add(id);\n      for (const id of attributeTokens.keys()) add(id);\n      for (const id of overrides.keys()) add(id);\n      const tokens2 = [];\n      for (const id of names) {\n        if (!TOKEN_ID_PATTERN.test(id)) continue;\n        const override = overrides.get(id);\n        const fromAttribute = attributeTokens.get(id);\n        const fromCss = cssTokens.get(id);\n        const declared = override ?? fromAttribute ?? fromCss ?? "";\n        if (declared.length === 0) continue;\n        const resolvedRaw = computed.getPropertyValue(id).trim();\n        const resolved = resolvedRaw.length > 0 && resolvedRaw.length <= TOKEN_VALUE_MAX ? resolvedRaw : void 0;\n        const value = declared.length > TOKEN_VALUE_MAX ? declared.slice(0, TOKEN_VALUE_MAX) : declared;\n        const kind = inferTokenKind(id, resolved ?? value);\n        tokens2.push({\n          id,\n          label: humanizeTokenLabel(id).slice(0, TOKEN_LABEL_MAX),\n          value,\n          kind,\n          source: fromAttribute !== void 0 ? "attribute" : "css",\n          group: tokenGroupOf(id),\n          var: id,\n          ...resolved === void 0 || resolved === value ? {} : { resolved }\n        });\n      }\n      for (const token of deriveTweakTokens(tweaks2.groups())) {\n        if (tokens2.length >= MAX_TOKENS) break;\n        if (tokens2.some((candidate) => candidate.id === token.id)) continue;\n        tokens2.push(token);\n      }\n      return tokens2;\n    };\n    const serialized = (tokens2) => JSON.stringify(tokens2.map((token) => [token.id, token.value, token.source, token.kind, token.resolved ?? ""]));\n    const publish = (force = false) => {\n      const tokens2 = collect();\n      const nextSerialized = serialized(tokens2);\n      const changed = force || nextSerialized !== lastSerialized;\n      lastTokens = tokens2;\n      lastSerialized = nextSerialized;\n      if (changed) post({ v: 1, type: "tokens", tokens: tokens2 });\n    };\n    const dispatchTokens = (source) => {\n      window.dispatchEvent(new CustomEvent(TOKEN_CHANGE_EVENT, { detail: { tokens: lastTokens, source } }));\n    };\n    lastTokens = collect();\n    lastSerialized = serialized(lastTokens);\n    const applyOverride = (id, value) => {\n      if (!TOKEN_ID_PATTERN.test(id) || !isSafeTokenValue(value)) return false;\n      overrides.set(id, value);\n      return true;\n    };\n    const applyTweak = (id, value) => {\n      const parsed = parseTweakTokenId(id);\n      if (!parsed) return false;\n      const control = tweaks2.groups().flatMap((group) => group.controls).find((candidate) => candidate.id === parsed.controlId);\n      if (control === void 0) return false;\n      let next = value;\n      if (control?.kind === "toggle") next = value === "true" || value === "1";\n      else if (control?.kind === "slider") next = Number(value);\n      if (typeof next === "number" && !Number.isFinite(next)) return false;\n      tweaks2.handleSet(parsed.groupId, parsed.controlId, next);\n      return true;\n    };\n    return {\n      state: () => lastTokens,\n      announce() {\n        lastTokens = collect();\n        lastSerialized = serialized(lastTokens);\n        post({ v: 1, type: "tokens", tokens: lastTokens });\n      },\n      set(id, value) {\n        if (!isTokenId2(id) || !isSafeTokenValue(value)) return false;\n        if (isTweakTokenId(id)) {\n          if (!applyTweak(id, value)) return false;\n        } else if (!applyOverride(id, value)) {\n          return false;\n        }\n        publish(true);\n        dispatchTokens(isTweakTokenId(id) ? "tweak" : "token");\n        return true;\n      },\n      apply(tokens2) {\n        let applied = 0;\n        for (const token of tokens2) {\n          if (!isTokenId2(token.id) || !isSafeTokenValue(token.value)) continue;\n          if (isTweakTokenId(token.id)) {\n            if (applyTweak(token.id, token.value)) applied += 1;\n          } else if (applyOverride(token.id, token.value)) {\n            applied += 1;\n          }\n        }\n        if (applied > 0) {\n          publish(true);\n          dispatchTokens("apply");\n        }\n        return applied;\n      },\n      reset(id) {\n        if (id === void 0) {\n          if (overrides.size === 0) return;\n          overrides.clear();\n        } else {\n          if (isTweakTokenId(id) || !overrides.has(id)) return;\n          overrides.delete(id);\n        }\n        publish(true);\n        dispatchTokens("reset");\n      },\n      refresh() {\n        publish(false);\n      },\n      destroy() {\n        managed?.remove();\n        managed = null;\n        overrides.clear();\n      }\n    };\n  }\n\n  // src/client/bridge/scheme.ts\n  var SchemeQuery = class extends EventTarget {\n    constructor(media, wantsDark, readScheme) {\n      super();\n      this.media = media;\n      this.wantsDark = wantsDark;\n      this.readScheme = readScheme;\n      this.lastMatches = this.compute();\n    }\n    onchange = null;\n    lastMatches;\n    get matches() {\n      return this.compute();\n    }\n    compute() {\n      return this.readScheme() === (this.wantsDark ? "dark" : "light");\n    }\n    addListener(callback) {\n      if (callback) this.addEventListener("change", callback);\n    }\n    removeListener(callback) {\n      if (callback) this.removeEventListener("change", callback);\n    }\n    /** Re-evaluate and notify only when the answer flipped. */\n    refresh() {\n      const next = this.compute();\n      if (next === this.lastMatches) return;\n      this.lastMatches = next;\n      const event = new Event("change");\n      this.dispatchEvent(event);\n      this.onchange?.call(this, event);\n    }\n  };\n  var scheme = "light";\n  var queries = /* @__PURE__ */ new Set();\n  var schemeStyle = null;\n  var nativeMatchMedia = window.matchMedia.bind(window);\n  function installSchemeQueries(readScheme) {\n    window.matchMedia = ((query) => {\n      const wantsDark = /prefers-color-scheme\\s*:\\s*dark/i.test(query);\n      const wantsLight = /prefers-color-scheme\\s*:\\s*light/i.test(query);\n      if (!wantsDark && !wantsLight) return nativeMatchMedia(query);\n      const mediaQuery = new SchemeQuery(query, wantsDark, readScheme);\n      queries.add(mediaQuery);\n      return mediaQuery;\n    });\n  }\n  function forceColorScheme(next) {\n    if (!schemeStyle) {\n      schemeStyle = document.createElement("style");\n      schemeStyle.setAttribute("data-dsh-design-scheme", "");\n      (document.head ?? document.documentElement).appendChild(schemeStyle);\n    }\n    schemeStyle.textContent = `:root, :root * { color-scheme: ${next} !important; }`;\n  }\n  function applyScheme(next) {\n    scheme = next;\n    const root = document.documentElement;\n    root.style.colorScheme = next;\n    root.setAttribute("data-dsh-theme", next);\n    forceColorScheme(next);\n    for (const query of queries) query.refresh();\n    window.dispatchEvent(new CustomEvent("dsh-design-theme", { detail: { scheme: next } }));\n  }\n  function currentScheme() {\n    return scheme;\n  }\n\n  // src/client/bridge/tweak.ts\n  var MAX_CONTROLS = 12;\n  var MAX_SELECT_OPTIONS = 12;\n  var groupSeq = 0;\n  var controlSeq = 0;\n  var fallbackGroupLabel = bridgeLabels("zh").design;\n  function setTweakLanguage(language2) {\n    fallbackGroupLabel = bridgeLabels(language2).design;\n  }\n  function isVisible(container) {\n    if (!container.isConnected) return false;\n    let current = container;\n    while (current) {\n      if (current instanceof HTMLElement && current.hasAttribute("data-variant") && current.hidden) return false;\n      current = current.parentElement;\n    }\n    return true;\n  }\n  function labelOf2(container) {\n    const aria = container.getAttribute("aria-label")?.trim();\n    if (aria) return aria;\n    const id = container.getAttribute("id");\n    return id && id.length > 0 ? id : fallbackGroupLabel;\n  }\n  function coerce(binding, value) {\n    switch (binding.kind) {\n      case "slider": {\n        const numeric = Number(value);\n        if (!Number.isFinite(numeric)) return binding.object[binding.property] ?? binding.initial;\n        const min = binding.min ?? -Infinity;\n        const max = binding.max ?? Infinity;\n        return Math.min(max, Math.max(min, numeric));\n      }\n      case "toggle":\n        return Boolean(value);\n      case "color":\n      case "select":\n        return typeof value === "string" ? value : String(value ?? "");\n      default:\n        return value;\n    }\n  }\n  var Tweak = class {\n    constructor(options, notify) {\n      this.options = options;\n      this.notify = notify;\n      this.id = `t${++groupSeq}`;\n    }\n    supported = true;\n    id;\n    controls = [];\n    add(kind, object, property, fields) {\n      if (this.controls.length >= MAX_CONTROLS) return;\n      if (typeof object !== "object" || object === null) return;\n      this.controls.push({\n        id: `${this.id}-${++controlSeq}`,\n        kind,\n        object,\n        property,\n        initial: object[property],\n        ...fields\n      });\n      this.notify();\n    }\n    addSlider(object, property, options = {}) {\n      this.add("slider", object, property, {\n        label: options.label ?? property,\n        min: Number.isFinite(options.min) ? options.min : 0,\n        max: Number.isFinite(options.max) ? options.max : 100,\n        step: Number.isFinite(options.step) && options.step > 0 ? options.step : 1,\n        ...options.unit === void 0 ? {} : { unit: options.unit },\n        ...options.reference === void 0 ? {} : { reference: options.reference }\n      });\n    }\n    addColorPicker(object, property, options = {}) {\n      this.add("color", object, property, {\n        label: options.label ?? property,\n        ...options.reference === void 0 ? {} : { reference: options.reference }\n      });\n    }\n    addToggle(object, property, options = {}) {\n      this.add("toggle", object, property, {\n        label: options.label ?? property,\n        ...options.reference === void 0 ? {} : { reference: options.reference }\n      });\n    }\n    addSelect(object, property, options = {}) {\n      const normalized = (options.options ?? []).slice(0, MAX_SELECT_OPTIONS).map((option) => typeof option === "string" ? { label: option, value: option } : { label: option.label ?? option.value, value: option.value });\n      this.add("select", object, property, {\n        label: options.label ?? property,\n        options: normalized,\n        ...options.reference === void 0 ? {} : { reference: options.reference }\n      });\n    }\n    dispose() {\n      registry.remove(this);\n    }\n    /** Build the current descriptor group, or undefined when nothing is bound. */\n    snapshot() {\n      if (this.controls.length === 0) return void 0;\n      const container = this.options.container;\n      const identity = stableSelector(container) ?? container.getAttribute("aria-label")?.trim() ?? "";\n      const variant = container.closest("[data-variant]")?.getAttribute("data-variant");\n      const controls = this.controls.map((binding) => {\n        const value = binding.object[binding.property];\n        const base = { id: binding.id, label: binding.label };\n        const bindingKey = JSON.stringify([\n          variant,\n          container.localName,\n          identity,\n          binding.kind,\n          binding.property,\n          binding.reference ?? ""\n        ]);\n        const extras = bindingKey.length <= 1200 ? { bindingKey } : {};\n        switch (binding.kind) {\n          case "slider":\n            return {\n              ...base,\n              kind: "slider",\n              value: typeof value === "number" ? value : Number(value) || 0,\n              min: binding.min ?? 0,\n              max: binding.max ?? 100,\n              step: binding.step ?? 1,\n              defaultValue: typeof binding.initial === "number" && Number.isFinite(binding.initial) ? binding.initial : Number(binding.initial) || 0,\n              ...extras,\n              ...binding.unit === void 0 ? {} : { unit: binding.unit }\n            };\n          case "toggle":\n            return { ...base, kind: "toggle", value: Boolean(value), defaultValue: Boolean(binding.initial), ...extras };\n          case "select":\n            return {\n              ...base,\n              kind: "select",\n              value: String(value ?? ""),\n              options: binding.options ?? [],\n              defaultValue: String(binding.initial ?? ""),\n              ...extras\n            };\n          default:\n            return {\n              ...base,\n              kind: "color",\n              value: String(value ?? "#000000"),\n              defaultValue: String(binding.initial ?? "#000000"),\n              ...extras\n            };\n        }\n      });\n      return {\n        id: this.id,\n        label: labelOf2(container),\n        visible: isVisible(container),\n        controls\n      };\n    }\n    set(controlId, value) {\n      const binding = this.controls.find((candidate) => candidate.id === controlId);\n      if (!binding) return false;\n      binding.object[binding.property] = coerce(binding, value);\n      this.runOnChange();\n      return true;\n    }\n    reset() {\n      for (const binding of this.controls) binding.object[binding.property] = binding.initial;\n      this.runOnChange();\n      return true;\n    }\n    capture() {\n      if (!isVisible(this.options.container)) return [];\n      const group = this.snapshot();\n      if (!group) return [];\n      const container = this.options.container;\n      const identity = stableSelector(container) ?? container.getAttribute("aria-label")?.trim() ?? "";\n      const variant = container.closest("[data-variant]")?.getAttribute("data-variant");\n      return group.controls.flatMap((control, index) => {\n        const binding = this.controls[index];\n        const bindingKey = JSON.stringify([\n          variant,\n          container.localName,\n          identity,\n          binding.kind,\n          binding.property,\n          binding.reference ?? ""\n        ]);\n        if (bindingKey.length > 1200) return [];\n        return [{\n          groupId: group.id,\n          controlId: control.id,\n          bindingKey,\n          label: `${group.label} / ${control.label}`.slice(0, 200),\n          value: control.value,\n          ...control.kind === "slider" && control.unit ? { unit: control.unit.slice(0, 24) } : {}\n        }];\n      });\n    }\n    restore(controls) {\n      let changed = false;\n      for (const control of controls) {\n        const binding = this.controls.find((candidate) => candidate.id === control.controlId);\n        if (!binding) continue;\n        const value = coerce(binding, control.value);\n        if (Object.is(binding.object[binding.property], value)) continue;\n        binding.object[binding.property] = value;\n        changed = true;\n      }\n      if (changed) this.runOnChange();\n    }\n    checkpoint() {\n      const values = this.snapshot()?.controls ?? [];\n      return () => this.restore(values.map((control) => ({\n        groupId: this.id,\n        controlId: control.id,\n        label: control.label,\n        value: control.value\n      })));\n    }\n    runOnChange() {\n      try {\n        this.options.onChange?.();\n      } catch (error) {\n        window.dispatchEvent(new CustomEvent("dsh-design-tweak-error", { detail: error }));\n      }\n      this.notify();\n    }\n  };\n  var TweakRegistry = class {\n    constructor(notify) {\n      this.notify = notify;\n    }\n    instances = /* @__PURE__ */ new Set();\n    create(options) {\n      const tweak = new Tweak(options, this.notify);\n      this.instances.add(tweak);\n      return tweak;\n    }\n    remove(tweak) {\n      if (this.instances.delete(tweak)) this.notify();\n    }\n    groups() {\n      const groups = [];\n      for (const tweak of this.instances) {\n        const group = tweak.snapshot();\n        if (group) groups.push(group);\n      }\n      return groups;\n    }\n    capture() {\n      const controls = [...this.instances].flatMap((tweak) => tweak.capture());\n      const keys = countBindings(controls);\n      return controls.filter((control) => keys.get(control.bindingKey) === 1).filter((control) => typeof control.value === "number" ? Number.isFinite(control.value) : typeof control.value !== "string" || control.value.length <= 200).slice(0, MAX_CAPTURED_CONTROLS);\n    }\n    restore(controls) {\n      const current = [...this.instances].flatMap((tweak) => tweak.capture());\n      const currentKeys = countBindings(current);\n      const savedKeys = countBindings(controls);\n      const matched = /* @__PURE__ */ new Map();\n      for (const control of current) {\n        const key = control.bindingKey;\n        if (currentKeys.get(key) !== 1 || savedKeys.get(key) !== 1) continue;\n        const saved = controls.find((candidate) => candidate.bindingKey === key);\n        const group = matched.get(control.groupId) ?? [];\n        group.push({ ...control, value: saved.value });\n        matched.set(control.groupId, group);\n      }\n      for (const tweak of this.instances) {\n        const group = matched.get(tweak.id);\n        if (group) tweak.restore(group);\n      }\n    }\n    checkpoint() {\n      const instances = [...this.instances].map((tweak) => ({ tweak, restore: tweak.checkpoint() }));\n      return () => {\n        for (const { tweak, restore } of instances) {\n          if (this.instances.has(tweak)) restore();\n        }\n      };\n    }\n    handleSet(groupId, controlId, value) {\n      for (const tweak of this.instances) {\n        if (tweak.id === groupId && tweak.set(controlId, value)) return;\n      }\n    }\n    handleReset(groupId) {\n      for (const tweak of this.instances) {\n        if (tweak.id === groupId) {\n          tweak.reset();\n          return;\n        }\n      }\n    }\n  };\n  function countBindings(controls) {\n    const counts = /* @__PURE__ */ new Map();\n    for (const { bindingKey } of controls) {\n      if (bindingKey !== void 0) counts.set(bindingKey, (counts.get(bindingKey) ?? 0) + 1);\n    }\n    return counts;\n  }\n  var registry = new TweakRegistry(() => {\n  });\n  function installTweak(notify) {\n    groupSeq = 0;\n    controlSeq = 0;\n    registry = new TweakRegistry(notify);\n    const factory = function TweakFactory(options) {\n      return registry.create(options);\n    };\n    window.Tweak = factory;\n    return registry;\n  }\n\n  // src/client/bridge/index.ts\n  var payload = window.__DSH_DESIGN_PAYLOAD__ ?? {\n    v: 1,\n    scheme: "light",\n    language: "zh",\n    mode: "browse",\n    comments: [],\n    widgetState: null\n  };\n  var language = payload.language === "en" ? "en" : "zh";\n  installSchemeQueries(currentScheme);\n  applyScheme(payload.scheme);\n  var overlay = createOverlay();\n  var channel = createChannel();\n  var tweakTimer = 0;\n  var depthTimer = 0;\n  var tokens = null;\n  var states = null;\n  var screens = null;\n  var depthObserver = null;\n  var scriptError = null;\n  var initialized = false;\n  var capabilities = () => ({\n    tweaks: tweaks.groups().length > 0,\n    carousel: carousel !== null,\n    screens: screens !== null && screens.state() !== null,\n    tokens: (tokens?.state().length ?? 0) > 0,\n    states: states !== null && states.state() !== null\n  });\n  var scheduleTweaks = () => {\n    window.clearTimeout(tweakTimer);\n    tweakTimer = window.setTimeout(() => {\n      channel.post({ v: 1, type: "tweaks", groups: tweaks.groups() });\n      tokens?.refresh();\n    }, 40);\n  };\n  var scheduleDepth = () => {\n    window.clearTimeout(depthTimer);\n    depthTimer = window.setTimeout(() => {\n      states?.refresh();\n      screens?.refresh();\n      tokens?.refresh();\n    }, 120);\n  };\n  var tweaks = installTweak(scheduleTweaks);\n  var openai = installOpenAI(channel.post, payload.widgetState ?? null);\n  openai.sync(payload.scheme);\n  var carousel = null;\n  var variantOf = () => carousel?.state()?.name;\n  var returnToPreview;\n  var annotate = createAnnotation({\n    overlay,\n    post(message) {\n      if (message.type !== "pick") {\n        channel.post(message);\n        return;\n      }\n      const state = openai.state();\n      const depth = screens?.state();\n      channel.post({\n        ...message,\n        variant: variantOf(),\n        interaction: { controls: tweaks.capture(), widgetState: isWidgetState(state) ? state : null },\n        ...depth?.active == null ? {} : { screen: depth.active },\n        ...states?.state() == null ? {} : { state: states.state().active }\n      });\n    }\n  });\n  var pins = createPins(overlay, channel.post, variantOf, {\n    screenOf: () => screens?.state()?.active ?? void 0,\n    hasScreen: (id) => screens?.has(id) === true\n  });\n  var commentTargets = payload.comments;\n  var onVariantChange = () => {\n    screens?.syncVariant();\n    pins.refresh();\n    scheduleTweaks();\n  };\n  setTweakLanguage(language);\n  var applyLanguage = (next) => {\n    language = next;\n    setTweakLanguage(next);\n    carousel?.setLanguage(next);\n  };\n  var startCarousel = () => {\n    carousel = setupCarousel(channel.post, language, onVariantChange);\n    if (carousel) scheduleTweaks();\n  };\n  var watchDepth = () => {\n    if (depthObserver || typeof MutationObserver === "undefined" || !document.body) return;\n    depthObserver = new MutationObserver((records) => {\n      for (const record of records) {\n        const target = record.target;\n        if (target instanceof Element && target.closest("[data-dsh-design-overlay], [data-dsh-design-carousel], [data-dsh-design-tokens]")) {\n          continue;\n        }\n        if (record.type === "attributes" || record.type === "childList") {\n          scheduleDepth();\n          return;\n        }\n      }\n    });\n    depthObserver.observe(document.body, {\n      childList: true,\n      subtree: true,\n      attributes: true,\n      attributeFilter: ["data-dp-screen", "data-dp-screen-label", "data-dp-states", "data-dp-tokens"]\n    });\n  };\n  var announceDepth = () => {\n    states?.announce();\n    if (screens?.state() != null) screens.announce();\n    tokens?.announce();\n    pins.refresh();\n  };\n  var locateComment = (id, interaction) => {\n    const target = commentTargets.find((comment) => comment.id === id);\n    if (!target) return;\n    const targetScreen = target.screen;\n    const targetState = target.state;\n    const currentScreen = screens?.state()?.active ?? void 0;\n    const currentState = states?.state()?.active ?? void 0;\n    const needsRestore = !returnToPreview && (interaction !== void 0 || target.variant !== void 0 || targetScreen !== void 0 && targetScreen !== currentScreen || targetState !== void 0 && targetState !== currentState);\n    if (needsRestore) {\n      const variant = variantOf();\n      const widget = structuredClone(openai.state());\n      const restoreControls = tweaks.checkpoint();\n      const restoreScreen = screens?.checkpoint();\n      const restoreState = states?.state()?.active;\n      returnToPreview = () => {\n        if (variant !== void 0) carousel?.select(variant);\n        restoreScreen?.();\n        if (restoreState !== void 0) states?.set(restoreState);\n        openai.restore(widget);\n        restoreControls();\n        pins.refresh();\n      };\n    }\n    if (target.variant !== void 0 && !carousel?.select(target.variant)) {\n      channel.post({ v: 1, type: "resolved", results: [{ id, ok: false }] });\n      return;\n    }\n    if (targetScreen !== void 0 && screens !== null && targetScreen !== screens.state()?.active) {\n      screens.show(targetScreen, { push: false, source: "locate" });\n    }\n    if (targetState !== void 0 && states !== null) {\n      states.set(targetState);\n    }\n    if (interaction) {\n      openai.restore(interaction.widgetState);\n      tweaks.restore(interaction.controls);\n      pins.refresh();\n    }\n    window.requestAnimationFrame(() => {\n      const element = resolveElement(target.selector, target.snapshot);\n      if (!element || element.getClientRects().length === 0) {\n        channel.post({ v: 1, type: "resolved", results: [{ id, ok: false }] });\n        return;\n      }\n      element.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });\n      overlay.flash(rectOf(element));\n    });\n  };\n  var reportRelativeAssets = () => {\n    const nodes = document.querySelectorAll("script[src],link[href],img[src],source[src],video[src],audio[src]");\n    const samples = /* @__PURE__ */ new Set();\n    let count = 0;\n    for (const node of nodes) {\n      const url = node.getAttribute("src") ?? node.getAttribute("href");\n      if (!url || !isRelativeAssetUrl(url)) continue;\n      count += 1;\n      if (samples.size < 8) samples.add(url.slice(0, 300));\n    }\n    if (count > 0) channel.post({ v: 1, type: "relative-assets", count, samples: [...samples] });\n  };\n  var start = () => {\n    startCarousel();\n    states = setupStates({\n      post: channel.post,\n      onChange: () => {\n        pins.refresh();\n      }\n    });\n    screens = setupScreens({\n      post: channel.post,\n      mode: () => annotate.mode(),\n      variantOf,\n      selectVariant: (name) => carousel?.select(name) === true,\n      onChange: () => {\n        pins.refresh();\n      }\n    });\n    tokens = setupTokens({ post: channel.post, tweaks });\n    watchDepth();\n    reportRelativeAssets();\n    pins.refresh();\n    if (initialized) {\n      channel.post({ v: 1, type: "ready", capabilities: capabilities() });\n      announceDepth();\n    }\n  };\n  if (document.readyState === "loading") {\n    document.addEventListener("DOMContentLoaded", start, { once: true });\n  } else {\n    start();\n  }\n  var reportError = (message) => {\n    if (scriptError !== null) return;\n    scriptError = message.slice(0, 2e3);\n    if (initialized) channel.post({ v: 1, type: "error", message: scriptError });\n  };\n  window.addEventListener("error", (event) => {\n    if (event.target instanceof HTMLScriptElement && event.target.src) {\n      if (!isRelativeAssetUrl(event.target.getAttribute("src") ?? "")) {\n        reportError(`Could not load script: ${event.target.src}`);\n      }\n    } else if (event instanceof ErrorEvent) {\n      reportError(event.message || "Script error");\n    }\n  }, true);\n  window.addEventListener("dsh-design-tweak-error", (event) => {\n    const detail = event.detail;\n    reportError(`Tweak onChange failed: ${detail instanceof Error ? detail.message : String(detail)}`);\n  });\n  window.addEventListener("unhandledrejection", (event) => {\n    const reason = event.reason;\n    reportError(reason instanceof Error ? reason.message : String(reason));\n  });\n  window.addEventListener("load", () => {\n    reportRelativeAssets();\n    states?.refresh();\n    screens?.refresh();\n    tokens?.refresh();\n    pins.refresh();\n  });\n  channel.connect({\n    capabilities,\n    init(message) {\n      initialized = true;\n      if (scriptError !== null) channel.post({ v: 1, type: "error", message: scriptError });\n      applyScheme(message.scheme);\n      openai.sync(message.scheme);\n      applyLanguage(message.language);\n      annotate.setMode(message.mode);\n      commentTargets = message.comments;\n      pins.set(message.comments);\n      channel.post({ v: 1, type: "tweaks", groups: tweaks.groups() });\n      const variant = carousel?.state();\n      if (variant) channel.post({ v: 1, type: "variant", variant });\n      announceDepth();\n      reportRelativeAssets();\n    },\n    message(message) {\n      switch (message.type) {\n        case "mode":\n          annotate.setMode(message.mode);\n          break;\n        case "theme":\n          applyScheme(message.scheme);\n          openai.sync(message.scheme);\n          break;\n        case "comments":\n          commentTargets = message.comments;\n          pins.set(message.comments);\n          break;\n        case "scroll-to":\n          locateComment(message.id, message.interaction);\n          break;\n        case "return-to-preview":\n          returnToPreview?.();\n          returnToPreview = void 0;\n          break;\n        case "flash": {\n          const element = resolveElement(message.selector);\n          if (element) overlay.flash(rectOf(element));\n          break;\n        }\n        case "tweak-set":\n          tweaks.handleSet(message.groupId, message.controlId, message.value);\n          break;\n        case "tweak-reset":\n          tweaks.handleReset(message.groupId);\n          break;\n        case "variant-select":\n          carousel?.select(message.variant);\n          break;\n        case "screen-show":\n          screens?.show(message.screen, { push: true, source: "host" });\n          break;\n        case "screen-back":\n          screens?.back();\n          break;\n        case "state-set":\n          states?.set(message.state);\n          break;\n        case "token-set":\n          tokens?.set(message.id, message.value);\n          break;\n        case "tokens-apply":\n          tokens?.apply(message.tokens);\n          break;\n        case "token-reset":\n          tokens?.reset(message.id);\n          break;\n        case "tokens-request":\n          states?.refresh();\n          screens?.refresh();\n          states?.announce();\n          if (screens?.state() != null) screens.announce();\n          tokens?.announce();\n          break;\n        case "language":\n          applyLanguage(message.language);\n          break;\n        default:\n          break;\n      }\n    }\n  });\n})();\n';

		// src/client/hooks/useBridge.ts
		var import_react = require("react");
		var EMPTY_CAPABILITIES = {
		  tweaks: false,
		  carousel: false,
		  screens: false,
		  tokens: false,
		  states: false
		};
		var INITIAL_STATE = {
		  connected: false,
		  capabilities: EMPTY_CAPABILITIES,
		  tweaks: [],
		  variant: null,
		  screens: null,
		  states: null,
		  tokens: [],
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
		    case "screens":
		      setState((previous) => ({
		        ...previous,
		        screens: message.screens.length === 0 ? null : { layout: message.layout, screens: message.screens, active: message.active, history: message.history }
		      }));
		      break;
		    case "states":
		      setState((previous) => ({
		        ...previous,
		        states: message.states.length === 0 ? null : { states: message.states, active: message.active }
		      }));
		      break;
		    case "tokens":
		      setState((previous) => ({ ...previous, tokens: message.tokens }));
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

		// src/client/hooks/useDesignDepth.ts
		var import_react3 = require("react");

		// src/shared/tokens.ts
		var DESIGN_SETTINGS_VERSION = 1;
		var TOKEN_VAR_PREFIX = "--dp-token-";
		var MAX_TOKENS2 = 256;
		var MAX_TOKEN_ID_LENGTH = 160;
		var MAX_TOKEN_VALUE_LENGTH = 400;
		function isRecord3(value) {
		  return typeof value === "object" && value !== null && !Array.isArray(value);
		}
		function primitiveText(value) {
		  if (typeof value === "string") return value;
		  if (typeof value === "number" && Number.isFinite(value)) return String(value);
		  if (typeof value === "boolean") return String(value);
		  return null;
		}
		function slug(value) {
		  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
		}
		function normalizeTokenVar(key) {
		  const trimmed = key.trim();
		  if (trimmed.length === 0 || trimmed.length > MAX_TOKEN_ID_LENGTH) return null;
		  if (trimmed.startsWith("--")) {
		    const name = trimmed.slice(2);
		    return /^[A-Za-z0-9_-]+$/.test(name) && /[A-Za-z0-9]/.test(name) ? trimmed : null;
		  }
		  const base = slug(trimmed);
		  return base.length > 0 ? `${TOKEN_VAR_PREFIX}${base}` : null;
		}
		function isHexColor(value) {
		  return /^#[0-9a-f]{6}$/i.test(value.trim());
		}
		function isSafeTokenValue(value) {
		  return value.length > 0 && value.length <= MAX_TOKEN_VALUE_LENGTH && !/[;{}\n\r]|<\/style/i.test(value);
		}
		function exportTokensJson(tokens) {
		  const record = {};
		  if (Array.isArray(tokens)) {
		    for (const token of tokens) {
		      if (token.source === "tweak") continue;
		      record[token.id] = String(token.value);
		    }
		  } else {
		    for (const [id, value] of Object.entries(tokens)) record[id] = value;
		  }
		  return serializeDesignSettings({ tokens: record });
		}
		function serializeDesignSettings(settings) {
		  const payload = { v: DESIGN_SETTINGS_VERSION };
		  if (settings.tokens !== void 0) {
		    const sorted = {};
		    for (const id of Object.keys(settings.tokens).sort()) sorted[id] = settings.tokens[id];
		    payload["tokens"] = sorted;
		  }
		  if (settings.tweaks !== void 0) payload["tweaks"] = settings.tweaks;
		  if (settings.screen !== void 0) payload["screen"] = settings.screen;
		  if (settings.state !== void 0) payload["state"] = settings.state;
		  return `${JSON.stringify(payload, null, 2)}
		`;
		}
		function tokenEntryFrom(id, value) {
		  if (typeof id !== "string" || id.trim().length === 0 || id.length > MAX_TOKEN_ID_LENGTH) return null;
		  const text = primitiveText(value);
		  if (text === null || text.length > MAX_TOKEN_VALUE_LENGTH) return null;
		  if (id.startsWith("tweak.")) {
		    return /^tweak\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(id) ? { id, value: text } : null;
		  }
		  const normalized = normalizeTokenVar(id);
		  return normalized === null ? null : { id: normalized, value: text };
		}
		function parseDesignSettings(text) {
		  const raw = text.trim();
		  if (raw.length === 0) return { ok: false, error: "Empty JSON" };
		  let parsed;
		  try {
		    parsed = JSON.parse(raw);
		  } catch (error) {
		    const message = error instanceof Error ? error.message : String(error);
		    return { ok: false, error: message.slice(0, 200) };
		  }
		  if (!isRecord3(parsed)) return { ok: false, error: "Root must be a JSON object" };
		  const hasEnvelopeKeys = "tokens" in parsed || "tweaks" in parsed || "screen" in parsed || "state" in parsed || "v" in parsed;
		  const entries2 = /* @__PURE__ */ new Map();
		  let settingsTokens = void 0;
		  if ("tokens" in parsed) {
		    settingsTokens = parsed["tokens"];
		    if (Array.isArray(settingsTokens)) {
		      for (const item of settingsTokens) {
		        if (!isRecord3(item)) continue;
		        const entry = tokenEntryFrom(item["id"], item["value"]);
		        if (entry !== null && entries2.size < MAX_TOKENS2) entries2.set(entry.id, entry.value);
		      }
		    } else if (isRecord3(settingsTokens)) {
		      for (const [id, value] of Object.entries(settingsTokens)) {
		        const entry = tokenEntryFrom(id, value);
		        if (entry !== null && entries2.size < MAX_TOKENS2) entries2.set(entry.id, entry.value);
		      }
		    } else if (settingsTokens !== void 0) {
		      return { ok: false, error: "tokens must be an object or an array" };
		    }
		  } else if (!hasEnvelopeKeys) {
		    for (const [id, value] of Object.entries(parsed)) {
		      const entry = tokenEntryFrom(id, value);
		      if (entry !== null && entries2.size < MAX_TOKENS2) entries2.set(entry.id, entry.value);
		    }
		  }
		  const record = {};
		  for (const [id, value] of entries2) record[id] = value;
		  const tweaks = "tweaks" in parsed && parsed["tweaks"] !== void 0 ? parsed["tweaks"] : void 0;
		  const screen = typeof parsed["screen"] === "string" && parsed["screen"].length > 0 && parsed["screen"].length <= 120 ? parsed["screen"] : void 0;
		  const state = typeof parsed["state"] === "string" && parsed["state"].length > 0 && parsed["state"].length <= 64 ? parsed["state"] : void 0;
		  const settings = {
		    v: DESIGN_SETTINGS_VERSION,
		    tokens: record,
		    ...tweaks === void 0 ? {} : { tweaks },
		    ...screen === void 0 ? {} : { screen },
		    ...state === void 0 ? {} : { state }
		  };
		  return {
		    ok: true,
		    tokens: Object.entries(record).map(([id, value]) => ({ id, value })),
		    record,
		    settings
		  };
		}

		// src/client/screens.ts
		function viewDepthFields(bridge) {
		  const screen = bridge.screens?.active;
		  const state = bridge.states?.active;
		  return {
		    ...screen === void 0 || screen === null || screen.length === 0 ? {} : { screen },
		    ...state === void 0 || state === null || state.length === 0 ? {} : { state }
		  };
		}
		function commentDepthFields(comment) {
		  const view = comment.view;
		  const screen = view?.screen;
		  const state = view?.state;
		  return {
		    ...typeof screen === "string" && screen.length > 0 ? { screen } : {},
		    ...typeof state === "string" && state.length > 0 ? { state } : {}
		  };
		}
		function screenNavigation(screens) {
		  if (screens === null || screens.screens.length === 0) {
		    return { index: -1, count: 0, active: null, canBack: false, previous: null, next: null };
		  }
		  const count = screens.screens.length;
		  const index = screens.screens.findIndex((screen) => screen.id === screens.active);
		  const resolvedIndex = index < 0 ? 0 : index;
		  return {
		    index: resolvedIndex,
		    count,
		    active: index < 0 ? screens.screens[resolvedIndex].id : screens.active ?? screens.screens[resolvedIndex].id,
		    canBack: screens.history.length > 1,
		    previous: resolvedIndex > 0 ? screens.screens[resolvedIndex - 1].id : null,
		    next: resolvedIndex < count - 1 ? screens.screens[resolvedIndex + 1].id : null
		  };
		}
		function screenShowMessage(screen) {
		  return { v: PROTOCOL_VERSION, type: "screen-show", screen };
		}
		function screenBackMessage() {
		  return { v: PROTOCOL_VERSION, type: "screen-back" };
		}
		function stateSetMessage(state) {
		  return { v: PROTOCOL_VERSION, type: "state-set", state };
		}
		function tokenSetMessage(id, value) {
		  return { v: PROTOCOL_VERSION, type: "token-set", id, value };
		}
		function tokensApplyMessage(tokens) {
		  return { v: PROTOCOL_VERSION, type: "tokens-apply", tokens: tokens.slice(0, MAX_TOKEN_APPLY) };
		}
		function tokenResetMessage(id) {
		  return id === void 0 ? { v: PROTOCOL_VERSION, type: "token-reset" } : { v: PROTOCOL_VERSION, type: "token-reset", id };
		}
		function tokensRequestMessage() {
		  return { v: PROTOCOL_VERSION, type: "tokens-request" };
		}
		function variantSelectMessage(variant) {
		  return { v: PROTOCOL_VERSION, type: "variant-select", variant };
		}
		function editableTokens(tokens) {
		  return tokens.filter((token) => token.source !== "tweak");
		}
		function tweakTokens(tokens) {
		  return tokens.filter((token) => token.source === "tweak");
		}
		function groupedTokens(tokens) {
		  const groups = /* @__PURE__ */ new Map();
		  for (const token of tokens) {
		    const key = token.group !== void 0 && token.group.length > 0 ? token.group : "general";
		    const list = groups.get(key);
		    if (list) list.push(token);
		    else groups.set(key, [token]);
		  }
		  return [...groups].map(([group, list]) => ({ group, tokens: list }));
		}
		var DEPTH_LABELS = {
		  zh: {
		    screens: "\u5C4F\u5E55",
		    back: "\u8FD4\u56DE\u4E0A\u4E00\u4E2A\u5C4F\u5E55",
		    previous: "\u4E0A\u4E00\u4E2A\u5C4F\u5E55",
		    next: "\u4E0B\u4E00\u4E2A\u5C4F\u5E55",
		    state: "\u7EC4\u4EF6\u72B6\u6001",
		    tokens: "\u8BBE\u8BA1\u4EE4\u724C",
		    designSystem: "\u8BBE\u8BA1\u7CFB\u7EDF",
		    json: "JSON",
		    copyJson: "\u590D\u5236 JSON",
		    applyJson: "\u5E94\u7528 JSON",
		    exportJson: "\u8BFB\u53D6\u5F53\u524D\u4EE4\u724C",
		    resetTokens: "\u91CD\u7F6E\u4EE4\u724C",
		    refresh: "\u91CD\u65B0\u8BFB\u53D6",
		    close: "\u5173\u95ED",
		    empty: "\u8FD9\u4E2A\u8BBE\u8BA1\u6CA1\u6709\u58F0\u660E\u8BBE\u8BA1\u4EE4\u724C\u3002",
		    tweakValues: "Tweak \u5F53\u524D\u503C",
		    statusCopied: "\u5DF2\u590D\u5236 JSON",
		    statusApplied: "\u5DF2\u5E94\u7528 {count} \u4E2A\u4EE4\u724C",
		    statusInvalid: "JSON \u65E0\u6548\uFF1A{detail}",
		    statusUnsafeValue: "\u4EE4\u724C\u503C\u4E0D\u80FD\u5305\u542B\u5206\u53F7\u3001\u82B1\u62EC\u53F7\u6216\u6362\u884C",
		    copyFailed: "\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u590D\u5236\u6587\u672C\u6846\u5185\u5BB9",
		    statusReset: "\u5DF2\u91CD\u7F6E\u4EE4\u724C",
		    statusUpdated: "\u5DF2\u66F4\u65B0\u4EE4\u724C",
		    statusRefreshed: "\u5DF2\u5237\u65B0\u4EE4\u724C",
		    jsonLabel: "\u4EE4\u724C JSON",
		    tokenValue: "\u503C"
		  },
		  en: {
		    screens: "Screens",
		    back: "Back to previous screen",
		    previous: "Previous screen",
		    next: "Next screen",
		    state: "Component state",
		    tokens: "Design tokens",
		    designSystem: "Design system",
		    json: "JSON",
		    copyJson: "Copy JSON",
		    applyJson: "Apply JSON",
		    exportJson: "Export current tokens",
		    resetTokens: "Reset tokens",
		    refresh: "Refresh",
		    close: "Close",
		    empty: "This design declares no design tokens.",
		    tweakValues: "Tweak values",
		    statusCopied: "Copied JSON",
		    statusApplied: "Applied {count} tokens",
		    statusInvalid: "Invalid JSON: {detail}",
		    statusUnsafeValue: "Token values cannot contain semicolons, braces or newlines",
		    copyFailed: "Copy failed; copy the textarea contents manually",
		    statusReset: "Tokens reset",
		    statusUpdated: "Token updated",
		    statusRefreshed: "Tokens refreshed",
		    jsonLabel: "Tokens JSON",
		    tokenValue: "Value"
		  }
		};
		function depthLabels(language = "zh") {
		  return DEPTH_LABELS[language] ?? DEPTH_LABELS.zh;
		}

		// src/client/hooks/useDesignDepth.ts
		function useDesignDepth(bridge) {
		  const { state } = bridge;
		  const send = bridge.send;
		  const { screens, states, tokens } = state;
		  const showScreen = (0, import_react3.useCallback)(
		    (id) => {
		      send(screenShowMessage(id));
		    },
		    [send]
		  );
		  const back = (0, import_react3.useCallback)(() => {
		    send(screenBackMessage());
		  }, [send]);
		  const previous = (0, import_react3.useCallback)(() => {
		    const navigation2 = screenNavigation(screens);
		    if (navigation2.previous !== null) send(screenShowMessage(navigation2.previous));
		  }, [screens, send]);
		  const next = (0, import_react3.useCallback)(() => {
		    const navigation2 = screenNavigation(screens);
		    if (navigation2.next !== null) send(screenShowMessage(navigation2.next));
		  }, [screens, send]);
		  const setState = (0, import_react3.useCallback)(
		    (nextState) => {
		      send(stateSetMessage(nextState));
		    },
		    [send]
		  );
		  const setToken = (0, import_react3.useCallback)(
		    (id, value) => {
		      send(tokenSetMessage(id, value));
		    },
		    [send]
		  );
		  const applyTokens = (0, import_react3.useCallback)(
		    (values) => {
		      send(tokensApplyMessage(values));
		    },
		    [send]
		  );
		  const resetTokens = (0, import_react3.useCallback)(
		    (id) => {
		      send(tokenResetMessage(id));
		    },
		    [send]
		  );
		  const refresh = (0, import_react3.useCallback)(() => {
		    send(tokensRequestMessage());
		  }, [send]);
		  const selectVariant = (0, import_react3.useCallback)(
		    (variant) => {
		      send(variantSelectMessage(variant));
		    },
		    [send]
		  );
		  const navigation = (0, import_react3.useMemo)(() => screenNavigation(screens), [screens]);
		  const viewFields = (0, import_react3.useCallback)(() => viewDepthFields({ screens, states }), [screens, states]);
		  const hasDepth = screens !== null && screens.screens.length > 0 || states !== null || tokens.length > 0;
		  return (0, import_react3.useMemo)(
		    () => ({
		      screens,
		      states,
		      tokens,
		      navigation,
		      hasDepth,
		      showScreen,
		      back,
		      next,
		      previous,
		      setState,
		      setToken,
		      applyTokens,
		      resetTokens,
		      refresh,
		      selectVariant,
		      viewFields
		    }),
		    [
		      screens,
		      states,
		      tokens,
		      navigation,
		      hasDepth,
		      showScreen,
		      back,
		      next,
		      previous,
		      setState,
		      setToken,
		      applyTokens,
		      resetTokens,
		      refresh,
		      selectVariant,
		      viewFields
		    ]
		  );
		}

		// src/client/hooks/useReviewSync.ts
		var import_react4 = require("react");

		// src/client/review-client.ts
		function reviewMirrorPath(workspacePath) {
		  if (workspacePath.startsWith("dsh-resource://")) return void 0;
		  const absolute = workspacePath.startsWith("/");
		  const normalized = workspacePath.replace(/\\/g, "/");
		  const relative = absolute ? normalized.replace(/^\/+/, "") : normalized.replace(/^\.\//, "");
		  if (!relative) return void 0;
		  const index = relative.lastIndexOf("/");
		  const dir = index >= 0 ? relative.slice(0, index) : "";
		  const base = index >= 0 ? relative.slice(index + 1) : relative;
		  return `${absolute ? "/" : ""}${dir ? `${dir}/` : ""}.design-preview/${base}.review.json`;
		}
		function parseReviewMirror(text, revision) {
		  let parsed;
		  try {
		    parsed = JSON.parse(text);
		  } catch {
		    return { ok: false, error: "invalid review mirror" };
		  }
		  if (!isRecord4(parsed) || parsed["v"] !== 1 || !isRecord4(parsed["states"])) {
		    return { ok: false, error: "invalid review mirror" };
		  }
		  const versions = Array.isArray(parsed["versions"]) && parsed["versions"].every(isReviewVersion) ? parsed["versions"] : [];
		  const states = parsed["states"];
		  const pick = (key) => {
		    if (key === void 0 || !isRecord4(states[key]) || !isReviewState(states[key])) return void 0;
		    return { ...states[key], versions };
		  };
		  let state = revision !== void 0 ? pick(revision) : void 0;
		  if (state === void 0) {
		    const latest = [...versions].sort((a, b) => b.version - a.version)[0];
		    state = pick(latest?.revision);
		  }
		  if (state === void 0) state = pick(Object.keys(states).filter((key) => key !== "current").at(-1));
		  if (state === void 0) return { ok: false, error: "review mirror has no state" };
		  return { ok: true, state, versions };
		}
		function reviewCommandLine(request) {
		  return `/design-preview ${JSON.stringify(request)}`;
		}
		function isRecord4(value) {
		  return typeof value === "object" && value !== null && !Array.isArray(value);
		}
		function isReviewVersion(value) {
		  if (!isRecord4(value)) return false;
		  return typeof value["revision"] === "string" && typeof value["version"] === "number" && typeof value["designPath"] === "string" && typeof value["createdAt"] === "number" && typeof value["commentCount"] === "number" && typeof value["resolvedCount"] === "number";
		}
		function isReviewState(value) {
		  if (!isRecord4(value)) return false;
		  return typeof value["designPath"] === "string" && typeof value["revision"] === "string" && typeof value["version"] === "number" && Array.isArray(value["comments"]) && Array.isArray(value["agentNotes"]) && Array.isArray(value["versions"]) && typeof value["updatedAt"] === "number";
		}
		function parseReviewResponseText(text, kind) {
		  const raw = text?.trim() ?? "";
		  if (raw.length === 0) {
		    return { ok: false, error: kind === "error" ? "design-preview command failed" : "empty review response" };
		  }
		  let parsed;
		  try {
		    parsed = JSON.parse(raw);
		  } catch {
		    return { ok: false, error: raw.slice(0, 500) };
		  }
		  if (!isRecord4(parsed)) return { ok: false, error: "invalid review response" };
		  if (parsed["ok"] === false) {
		    return { ok: false, error: typeof parsed["error"] === "string" && parsed["error"].length > 0 ? parsed["error"] : "review request failed" };
		  }
		  if (parsed["ok"] !== true) return { ok: false, error: "invalid review response" };
		  const response = { ok: true };
		  if (parsed["state"] !== void 0) {
		    if (!isReviewState(parsed["state"])) return { ok: false, error: "invalid review state" };
		    response.state = parsed["state"];
		  }
		  if (parsed["versions"] !== void 0) {
		    if (!Array.isArray(parsed["versions"]) || !parsed["versions"].every(isReviewVersion)) {
		      return { ok: false, error: "invalid review versions" };
		    }
		    response.versions = parsed["versions"];
		  }
		  if (parsed["comments"] !== void 0) {
		    if (!Array.isArray(parsed["comments"])) return { ok: false, error: "invalid review comments" };
		    response.comments = parsed["comments"];
		  }
		  if (kind === "error" && response.state === void 0 && response.versions === void 0 && response.comments === void 0) {
		    return { ok: false, error: raw.slice(0, 500) };
		  }
		  return response;
		}
		function createReviewTransport(ctx, sessionId, options = {}) {
		  const commands = commandsOf(ctx);
		  if (!commands || typeof commands.execute !== "function") return void 0;
		  const mirrorPath = options.workspacePath ? reviewMirrorPath(options.workspacePath) : void 0;
		  const readMirror = async (request, signal) => {
		    if (mirrorPath === void 0) return void 0;
		    const files = workspaceFilesOf(ctx);
		    if (!files || typeof files.readBytes !== "function") return void 0;
		    try {
		      const result = await files.readBytes(sessionId, mirrorPath, {}, signal ?? new AbortController().signal);
		      if (!result.ok) return void 0;
		      const text = new TextDecoder("utf-8", { fatal: true }).decode(result.value.data);
		      if (request.action === "versions") {
		        const parsed = parseReviewMirror(text);
		        return parsed.ok ? { ok: true, versions: parsed.versions ?? [] } : void 0;
		      }
		      return parseReviewMirror(text, request.revision);
		    } catch {
		      return void 0;
		    }
		  };
		  return {
		    available: true,
		    async request(request, signal) {
		      if (request.action === "state" || request.action === "versions") {
		        const mirrored = await readMirror(request, signal);
		        if (mirrored !== void 0 && mirrored.ok) return mirrored;
		      }
		      try {
		        const result = await commands.execute(sessionId, reviewCommandLine(request), [], signal);
		        if (!result.ok) {
		          return { ok: false, error: result.error.message || result.error.code || "review command failed" };
		        }
		        const execution = result.value;
		        if (!execution) return { ok: false, error: "design-preview command is not available" };
		        const outcome = execution.result;
		        if (!outcome) return { ok: false, error: "design-preview command returned no result" };
		        return parseReviewResponseText(outcome.text, outcome.kind);
		      } catch (error) {
		        return { ok: false, error: error instanceof Error ? error.message : String(error) };
		      }
		    }
		  };
		}
		function commandsOf(ctx) {
		  try {
		    const commands = ctx.remote?.commands;
		    if (commands !== void 0) return commands;
		  } catch {
		  }
		  try {
		    if (typeof ctx.get !== "function") return void 0;
		    const commands = ctx.get("remote.commands");
		    return commands !== void 0 && typeof commands.execute === "function" ? commands : void 0;
		  } catch {
		    return void 0;
		  }
		}

		// src/client/review-sync.ts
		var EMPTY_REMOTE_INFO = {
		  comments: [],
		  agentNotes: [],
		  versions: []
		};
		var DEFAULT_POLL_MS = 3e3;
		var DEFAULT_SYNC_DELAY_MS = 320;
		var DEFAULT_PRESENCE_DELAY_MS = 500;
		function errorMessage(error) {
		  return error instanceof Error ? error.message : String(error);
		}
		var ReviewSyncController = class {
		  transport;
		  designPath;
		  revision;
		  callbacks;
		  pollMs;
		  syncDelayMs;
		  presenceDelayMs;
		  local;
		  remote = EMPTY_REMOTE_INFO;
		  remoteState;
		  status = "connecting";
		  lastError;
		  /** Signature of the comment list the host last reported or accepted. */
		  hostSig;
		  /** Locally deleted ids that a stale poll must not resurrect. */
		  tombstones = /* @__PURE__ */ new Set();
		  /** Offline resolve/reopen results that the host has not accepted yet. */
		  pendingResolve = /* @__PURE__ */ new Map();
		  chain = Promise.resolve();
		  inFlight = 0;
		  syncTimer;
		  presenceTimer;
		  pollTimer;
		  stopped = false;
		  started = false;
		  polling = false;
		  pageVisible = true;
		  drafts = 0;
		  constructor(options) {
		    this.transport = options.transport;
		    this.designPath = options.designPath;
		    this.revision = options.revision;
		    this.callbacks = options.callbacks;
		    this.pollMs = options.pollMs ?? DEFAULT_POLL_MS;
		    this.syncDelayMs = options.syncDelayMs ?? DEFAULT_SYNC_DELAY_MS;
		    this.presenceDelayMs = options.presenceDelayMs ?? DEFAULT_PRESENCE_DELAY_MS;
		    this.local = options.callbacks.getComments();
		    this.polling = options.polling === true;
		  }
		  /** Begin polling and read the host state once. */
		  start() {
		    if (this.started || this.stopped) return;
		    this.started = true;
		    if (!this.transport) {
		      this.markOffline("review service unavailable");
		      return;
		    }
		    if (this.polling) {
		      this.pollTimer = setInterval(() => {
		        if (this.stopped || this.inFlight > 0 || !this.pageVisible) return;
		        void this.refresh();
		      }, this.pollMs);
		    }
		    void this.refresh();
		    this.schedulePresence();
		  }
		  /**
		   * Enable/disable periodic polling. The surface polls while a review panel is
		   * open, a draft exists, an agent is listening or shortly after feedback is
		   * sent; idle previews only read state on mount/focus. (Each command execution
		   * is logged by DSH as a chat command node, so idle polling is deliberately
		   * avoided.)
		   */
		  setPolling(active) {
		    if (this.stopped || this.polling === active) return;
		    this.polling = active;
		    if (active) {
		      if (this.transport && this.pollTimer === void 0) {
		        this.pollTimer = setInterval(() => {
		          if (this.stopped || this.inFlight > 0 || !this.pageVisible) return;
		          void this.refresh();
		        }, this.pollMs);
		      }
		      this.schedulePresence();
		      if (this.started && this.transport) void this.refresh();
		    } else if (this.pollTimer !== void 0) {
		      clearInterval(this.pollTimer);
		      this.pollTimer = void 0;
		    }
		  }
		  /** Stop timers; in-flight responses are ignored afterwards. */
		  stop() {
		    if (this.stopped) return;
		    const shouldFlush = this.transport !== void 0 && this.hostSig !== void 0 && this.started && !this.agrees(this.callbacks.getComments());
		    this.stopped = true;
		    if (this.pollTimer !== void 0) clearInterval(this.pollTimer);
		    if (this.syncTimer !== void 0) clearTimeout(this.syncTimer);
		    if (this.presenceTimer !== void 0) clearTimeout(this.presenceTimer);
		    this.pollTimer = void 0;
		    this.syncTimer = void 0;
		    this.presenceTimer = void 0;
		    if (shouldFlush) void this.flushOnStop();
		  }
		  /** Update the reported presence and schedule a debounced presence write. */
		  setPresence(input) {
		    this.drafts = Math.max(0, Math.trunc(input.drafts));
		    if (input.visible !== void 0) this.pageVisible = input.visible;
		    this.schedulePresence();
		  }
		  /** Track page visibility; becoming visible refreshes immediately. */
		  setVisible(visible) {
		    this.pageVisible = visible;
		    if (this.stopped) return;
		    if (visible && this.started && this.transport) void this.refresh();
		    this.schedulePresence();
		  }
		  /** React to a local comment-store change (add, note, shape, delete, restore). */
		  localChanged(next) {
		    if (this.stopped) return;
		    const previousIds = new Set(this.local.map((comment) => comment.id));
		    const nextIds = new Set(next.map((comment) => comment.id));
		    for (const id of previousIds) if (!nextIds.has(id)) this.tombstones.add(id);
		    for (const id of nextIds) if (!previousIds.has(id)) this.tombstones.delete(id);
		    this.local = next;
		    if (!this.transport) return;
		    if (next.length === 0 && this.hostSig === void 0) return;
		    if (this.agrees(next)) return;
		    this.schedulePush();
		  }
		  /** Read the host state now (focus, open, manual retry). */
		  refresh() {
		    if (this.stopped) return Promise.resolve("offline");
		    return this.enqueue(() => this.refreshUnsafe());
		  }
		  /** Push the local list to the host now; used by "Send feedback". */
		  syncNow() {
		    if (this.stopped) return Promise.resolve("local");
		    return this.enqueue(() => this.pushUnsafe());
		  }
		  /** Append a user reply to one comment thread. */
		  reply(commentId, text, revision = this.revision) {
		    if (this.stopped) return Promise.resolve("failed");
		    return this.enqueue(() => this.replyUnsafe(commentId, text, revision));
		  }
		  /** Resolve or reopen comments, with an optional note. */
		  resolve(commentIds, note, reopen = false, revision = this.revision) {
		    if (this.stopped) return Promise.resolve("failed");
		    return this.enqueue(() => this.resolveUnsafe(commentIds, note, reopen, revision));
		  }
		  /** Read one revision's state for the version history/diff view. */
		  loadVersion(revision) {
		    if (this.stopped) return Promise.resolve(null);
		    return this.enqueue(() => this.loadVersionUnsafe(revision));
		  }
		  // ---- internals -----------------------------------------------------------
		  /** Push the latest local list once after stop, without callbacks or retries. */
		  async flushOnStop() {
		    if (!this.transport) return;
		    try {
		      const pre = await this.request({ action: "state", designPath: this.designPath, revision: this.revision });
		      let remoteComments = this.remoteState?.revision === this.revision ? this.remoteState.comments : this.remote.comments;
		      if (pre.ok && pre.state) remoteComments = pre.state.comments;
		      const local = this.callbacks.getComments();
		      if (local.length === 0 && this.hostSig === void 0) return;
		      if (signatureOf(local) === signatureOf(remoteComments) && this.tombstones.size === 0 && this.pendingResolve.size === 0) return;
		      const payload = mergeReviewComments(local, remoteComments, {
		        tombstones: this.tombstones,
		        overrides: this.pendingResolve
		      });
		      await this.request({
		        action: "sync",
		        designPath: this.designPath,
		        revision: this.revision,
		        comments: payload
		      });
		    } catch {
		    }
		  }
		  enqueue(operation) {
		    this.inFlight += 1;
		    const run = this.chain.then(operation, operation);
		    this.chain = run.then(
		      () => void 0,
		      () => void 0
		    );
		    return run.finally(() => {
		      this.inFlight -= 1;
		    });
		  }
		  agrees(comments) {
		    return this.tombstones.size === 0 && this.pendingResolve.size === 0 && signatureOf(comments) === this.hostSig;
		  }
		  async request(request) {
		    if (!this.transport) return { ok: false, error: "review service unavailable" };
		    try {
		      return await this.transport.request(request);
		    } catch (error) {
		      return { ok: false, error: errorMessage(error) };
		    }
		  }
		  markOnline() {
		    if (this.stopped) return;
		    if (this.status === "online" && this.lastError === void 0) return;
		    this.status = "online";
		    this.lastError = void 0;
		    this.callbacks.onStatus("online");
		  }
		  markOffline(error) {
		    if (this.stopped) return;
		    const message = error.length > 0 ? error : "review service unavailable";
		    if (this.status === "offline" && this.lastError === message) return;
		    this.status = "offline";
		    this.lastError = message;
		    this.callbacks.onStatus("offline", message);
		  }
		  remoteInfoOf(state) {
		    return {
		      revision: state.revision,
		      version: state.version,
		      comments: state.comments,
		      agentNotes: state.agentNotes,
		      versions: state.versions,
		      presence: state.presence,
		      listening: state.listening,
		      updatedAt: state.updatedAt
		    };
		  }
		  /**
		   * Merge one host state into the local list and publish the host metadata.
		   * Local editable fields and offline replies are preserved; host-managed
		   * fields and resolutions win unless a local override is pending.
		   */
		  applyRemoteState(state) {
		    if (this.stopped || state.revision !== this.revision) return;
		    const currentLocal = this.callbacks.getComments();
		    this.local = currentLocal;
		    const filtered = state.comments.filter((comment) => !this.tombstones.has(comment.id));
		    const merged = mergeReviewComments(currentLocal, filtered, {
		      tombstones: this.tombstones,
		      overrides: this.pendingResolve
		    });
		    this.hostSig = signatureOf(state.comments);
		    this.remoteState = state;
		    this.remote = this.remoteInfoOf(state);
		    this.callbacks.onRemote(this.remote);
		    if (signatureOf(merged) !== signatureOf(currentLocal)) {
		      this.local = merged;
		      this.callbacks.setComments(merged);
		    }
		    if (!this.agrees(merged)) this.schedulePush();
		  }
		  schedulePush() {
		    if (this.stopped || !this.transport) return;
		    if (this.syncTimer !== void 0) clearTimeout(this.syncTimer);
		    this.syncTimer = setTimeout(() => {
		      this.syncTimer = void 0;
		      void this.push();
		    }, this.syncDelayMs);
		  }
		  schedulePresence() {
		    if (this.stopped || !this.transport) return;
		    if (!this.polling && this.drafts === 0) return;
		    if (this.presenceTimer !== void 0) clearTimeout(this.presenceTimer);
		    this.presenceTimer = setTimeout(() => {
		      this.presenceTimer = void 0;
		      void this.presence();
		    }, this.presenceDelayMs);
		  }
		  async refreshUnsafe() {
		    if (this.stopped) return "offline";
		    if (!this.transport) {
		      this.markOffline("review service unavailable");
		      return "offline";
		    }
		    const response = await this.request({ action: "state", designPath: this.designPath, revision: this.revision });
		    if (this.stopped) return "offline";
		    if (!response.ok) {
		      this.markOffline(response.error ?? "review state unavailable");
		      return "offline";
		    }
		    this.markOnline();
		    if (response.state) {
		      this.applyRemoteState(response.state);
		    } else if (response.versions) {
		      this.remote = { ...this.remote, versions: response.versions };
		      this.callbacks.onRemote(this.remote);
		    }
		    return "online";
		  }
		  async pushUnsafe() {
		    if (this.stopped) return "local";
		    if (!this.transport) return "local";
		    const initial = this.callbacks.getComments();
		    this.local = initial;
		    if (this.agrees(initial)) return "synced";
		    const pre = await this.request({ action: "state", designPath: this.designPath, revision: this.revision });
		    if (this.stopped) return "local";
		    let remoteComments = this.remoteState?.revision === this.revision ? this.remoteState.comments : this.remote.comments;
		    if (pre.ok && pre.state) {
		      remoteComments = pre.state.comments;
		      this.applyRemoteState(pre.state);
		    }
		    const localNow = this.callbacks.getComments();
		    this.local = localNow;
		    const payload = mergeReviewComments(localNow, remoteComments, {
		      tombstones: this.tombstones,
		      overrides: this.pendingResolve
		    });
		    const result = await this.request({
		      action: "sync",
		      designPath: this.designPath,
		      revision: this.revision,
		      comments: payload
		    });
		    if (this.stopped) return "local";
		    if (!result.ok) {
		      this.markOffline(result.error ?? "review sync failed");
		      return "local";
		    }
		    this.markOnline();
		    if (result.state) {
		      this.applyRemoteState(result.state);
		    } else {
		      this.hostSig = signatureOf(payload);
		    }
		    const remoteIds = new Set((result.state?.comments ?? payload).map((comment) => comment.id));
		    for (const id of [...this.tombstones]) if (!remoteIds.has(id)) this.tombstones.delete(id);
		    for (const id of [...this.pendingResolve.keys()]) if (!remoteIds.has(id)) this.pendingResolve.delete(id);
		    const after = this.callbacks.getComments();
		    if (!this.agrees(after)) this.schedulePush();
		    return "synced";
		  }
		  push() {
		    return this.enqueue(() => this.pushUnsafe());
		  }
		  presence() {
		    return this.enqueue(async () => {
		      if (this.stopped) return;
		      if (!this.transport) {
		        this.markOffline("review service unavailable");
		        return;
		      }
		      const response = await this.request({
		        action: "presence",
		        designPath: this.designPath,
		        revision: this.revision,
		        viewers: 1,
		        visible: this.pageVisible,
		        drafts: this.drafts
		      });
		      if (this.stopped) return;
		      if (!response.ok) {
		        this.markOffline(response.error ?? "review presence failed");
		        return;
		      }
		      this.markOnline();
		      if (response.state) this.applyRemoteState(response.state);
		    });
		  }
		  async replyUnsafe(commentId, text, revision) {
		    if (this.stopped) return "failed";
		    const body = text.trim();
		    if (body.length === 0) return "failed";
		    if (revision !== this.revision) {
		      if (!this.transport) return "failed";
		      const response2 = await this.request({
		        action: "thread",
		        designPath: this.designPath,
		        revision,
		        commentId,
		        text: body
		      });
		      if (this.stopped) return "failed";
		      if (!response2.ok) {
		        this.markOffline(response2.error ?? "reply failed");
		        return "failed";
		      }
		      this.markOnline();
		      return "synced";
		    }
		    if (!this.transport) {
		      this.applyLocalReply(commentId, body);
		      return "local";
		    }
		    const local = this.callbacks.getComments();
		    const known = new Set(
		      (this.remoteState?.revision === this.revision ? this.remoteState.comments : this.remote.comments).map((comment) => comment.id)
		    );
		    if (!known.has(commentId) || !this.agrees(local)) {
		      const pushed = await this.pushUnsafe();
		      if (this.stopped) return "failed";
		      if (pushed === "local") {
		        this.applyLocalReply(commentId, body);
		        return "local";
		      }
		    }
		    const response = await this.request({
		      action: "thread",
		      designPath: this.designPath,
		      revision: this.revision,
		      commentId,
		      text: body
		    });
		    if (this.stopped) return "failed";
		    if (!response.ok) {
		      this.applyLocalReply(commentId, body);
		      this.markOffline(response.error ?? "reply failed");
		      return "local";
		    }
		    this.markOnline();
		    if (response.state) this.applyRemoteState(response.state);
		    return "synced";
		  }
		  async resolveUnsafe(commentIds, note, reopen, revision) {
		    if (this.stopped) return "failed";
		    if (commentIds.length === 0) return "failed";
		    const trimmed = note?.trim();
		    if (revision !== this.revision) {
		      if (!this.transport) return "failed";
		      const response2 = await this.request({
		        action: "resolve",
		        designPath: this.designPath,
		        revision,
		        commentIds: [...commentIds],
		        ...trimmed ? { note: trimmed } : {},
		        ...reopen ? { reopen: true } : {}
		      });
		      if (this.stopped) return "failed";
		      if (!response2.ok) {
		        this.markOffline(response2.error ?? "resolve failed");
		        return "failed";
		      }
		      this.markOnline();
		      return "synced";
		    }
		    if (!this.transport) {
		      this.applyLocalResolution(commentIds, note, reopen);
		      return "local";
		    }
		    const local = this.callbacks.getComments();
		    const known = new Set(
		      (this.remoteState?.revision === this.revision ? this.remoteState.comments : this.remote.comments).map((comment) => comment.id)
		    );
		    if (commentIds.some((id) => !known.has(id)) || !this.agrees(local)) {
		      const pushed = await this.pushUnsafe();
		      if (this.stopped) return "failed";
		      if (pushed === "local") {
		        this.applyLocalResolution(commentIds, note, reopen);
		        return "local";
		      }
		    }
		    const response = await this.request({
		      action: "resolve",
		      designPath: this.designPath,
		      revision: this.revision,
		      commentIds: [...commentIds],
		      ...trimmed ? { note: trimmed } : {},
		      ...reopen ? { reopen: true } : {}
		    });
		    if (this.stopped) return "failed";
		    if (!response.ok) {
		      this.applyLocalResolution(commentIds, note, reopen);
		      this.markOffline(response.error ?? "resolve failed");
		      return "local";
		    }
		    this.markOnline();
		    let state = response.state;
		    const noteFailures = [];
		    if (reopen && trimmed) {
		      for (const id of commentIds) {
		        const follow = await this.request({
		          action: "thread",
		          designPath: this.designPath,
		          revision: this.revision,
		          commentId: id,
		          text: trimmed
		        });
		        if (this.stopped) return "failed";
		        if (follow.ok && follow.state) state = follow.state;
		        else noteFailures.push(id);
		      }
		    }
		    if (state) {
		      for (const id of commentIds) this.pendingResolve.delete(id);
		      this.applyRemoteState(state);
		    }
		    if (noteFailures.length > 0) {
		      let current2 = this.callbacks.getComments();
		      for (const id of noteFailures) current2 = applyLocalReply(current2, id, trimmed, "user");
		      this.local = current2;
		      this.callbacks.setComments(current2);
		      this.schedulePush();
		      return "local";
		    }
		    return "synced";
		  }
		  applyLocalResolution(commentIds, note, reopen) {
		    const now = Date.now();
		    const current2 = this.callbacks.getComments();
		    const next = applyLocalResolution(current2, commentIds, { note, reopen, by: "user", now });
		    const override = localResolutionOverride({ note, reopen, by: "user", now });
		    for (const id of commentIds) this.pendingResolve.set(id, override);
		    if (signatureOf(next) !== signatureOf(current2)) {
		      this.local = next;
		      this.callbacks.setComments(next);
		    }
		    if (this.transport) this.schedulePush();
		  }
		  applyLocalReply(commentId, body) {
		    const current2 = this.callbacks.getComments();
		    const next = applyLocalReply(current2, commentId, body, "user");
		    if (signatureOf(next) === signatureOf(current2)) return;
		    this.local = next;
		    this.callbacks.setComments(next);
		    if (this.transport) this.schedulePush();
		  }
		  async loadVersionUnsafe(revision) {
		    if (this.stopped) return null;
		    if (!this.transport) return revision === this.revision ? this.remoteState ?? null : null;
		    if (revision === this.revision) {
		      await this.refreshUnsafe();
		      return this.remoteState ?? null;
		    }
		    const response = await this.request({ action: "state", designPath: this.designPath, revision });
		    if (this.stopped) return null;
		    if (!response.ok) {
		      this.markOffline(response.error ?? "version unavailable");
		      return null;
		    }
		    this.markOnline();
		    return response.state ?? null;
		  }
		};

		// src/client/hooks/useReviewSync.ts
		function useReviewSync(options) {
		  const {
		    ctx,
		    sessionId,
		    designPath,
		    workspacePath,
		    revision,
		    commentKey,
		    comments,
		    drafts,
		    enabled,
		    polling = true,
		    pollMs = 3e3,
		    syncDelayMs = 320,
		    presenceDelayMs = 500
		  } = options;
		  const transport = (0, import_react4.useMemo)(
		    () => createReviewTransport(ctx, sessionId, { workspacePath }),
		    [ctx, sessionId, workspacePath]
		  );
		  const [status, setStatus] = (0, import_react4.useState)("connecting");
		  const [error, setError] = (0, import_react4.useState)(void 0);
		  const [remote, setRemote] = (0, import_react4.useState)(EMPTY_REMOTE_INFO);
		  const [versionStates, setVersionStates] = (0, import_react4.useState)({});
		  const controllerRef = (0, import_react4.useRef)(null);
		  const draftsRef = (0, import_react4.useRef)(drafts);
		  draftsRef.current = drafts;
		  const pollingRef = (0, import_react4.useRef)(polling);
		  pollingRef.current = polling;
		  const active = enabled && designPath !== void 0 && designPath.length > 0 && revision !== void 0 && revision.length > 0;
		  (0, import_react4.useEffect)(() => {
		    setVersionStates({});
		    if (!active || designPath === void 0 || revision === void 0) {
		      controllerRef.current?.stop();
		      controllerRef.current = null;
		      setStatus("offline");
		      setError(void 0);
		      setRemote(EMPTY_REMOTE_INFO);
		      return void 0;
		    }
		    setStatus("connecting");
		    setError(void 0);
		    setRemote(EMPTY_REMOTE_INFO);
		    const controller = new ReviewSyncController({
		      transport,
		      designPath,
		      revision,
		      pollMs,
		      syncDelayMs,
		      presenceDelayMs,
		      polling: pollingRef.current,
		      callbacks: {
		        getComments: () => commentsSnapshot(commentKey),
		        setComments: (next) => setCommentsStore(commentKey, next),
		        onRemote: (info) => setRemote(info),
		        onStatus: (next, message) => {
		          setStatus(next);
		          setError(message);
		        }
		      }
		    });
		    controllerRef.current = controller;
		    controller.start();
		    controller.setPresence({
		      drafts: draftsRef.current,
		      visible: typeof document === "undefined" || document.visibilityState !== "hidden"
		    });
		    const onFocus = () => {
		      controller.setVisible(true);
		      void controller.refresh();
		    };
		    const onVisibility = () => {
		      controller.setVisible(typeof document === "undefined" || document.visibilityState !== "hidden");
		    };
		    window.addEventListener("focus", onFocus);
		    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
		    return () => {
		      window.removeEventListener("focus", onFocus);
		      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
		      controller.stop();
		      if (controllerRef.current === controller) controllerRef.current = null;
		    };
		  }, [active, transport, designPath, revision, commentKey, pollMs, syncDelayMs, presenceDelayMs]);
		  (0, import_react4.useEffect)(() => {
		    controllerRef.current?.localChanged(comments);
		  }, [comments]);
		  (0, import_react4.useEffect)(() => {
		    controllerRef.current?.setPolling(polling);
		  }, [polling]);
		  (0, import_react4.useEffect)(() => {
		    controllerRef.current?.setPresence({
		      drafts,
		      visible: typeof document === "undefined" || document.visibilityState !== "hidden"
		    });
		  }, [drafts]);
		  const reply = (0, import_react4.useCallback)(async (commentId, text, targetRevision) => {
		    const controller = controllerRef.current;
		    if (!controller) return "failed";
		    return controller.reply(commentId, text, targetRevision);
		  }, []);
		  const resolve = (0, import_react4.useCallback)(
		    async (commentIds, note, reopen = false, targetRevision) => {
		      const controller = controllerRef.current;
		      if (!controller) return "failed";
		      return controller.resolve(commentIds, note, reopen, targetRevision);
		    },
		    []
		  );
		  const loadVersion = (0, import_react4.useCallback)(async (targetRevision) => {
		    const controller = controllerRef.current;
		    if (!controller) return null;
		    const state = await controller.loadVersion(targetRevision);
		    if (state) setVersionStates((previous) => ({ ...previous, [targetRevision]: state }));
		    return state;
		  }, []);
		  const syncNow = (0, import_react4.useCallback)(async () => {
		    const controller = controllerRef.current;
		    if (!controller) return "local";
		    return controller.syncNow();
		  }, []);
		  const refresh = (0, import_react4.useCallback)(async () => {
		    const controller = controllerRef.current;
		    if (!controller) return "offline";
		    return controller.refresh();
		  }, []);
		  const retry = (0, import_react4.useCallback)(() => {
		    void controllerRef.current?.refresh();
		  }, []);
		  return { status, error, remote, versionStates, reply, resolve, loadVersion, syncNow, refresh, retry };
		}

		// src/client/i18n.ts
		var import_react5 = require("react");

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
		  "tweaks.tools": "Studio tools",
		  "tweaks.undo": "Undo",
		  "tweaks.redo": "Redo",
		  "tweaks.resetAll": "Reset all",
		  "tweaks.capture": "Capture to comment",
		  "tweaks.captureTarget": "Target: {target}",
		  "tweaks.captureTitle": "Capture the current design controls into {target}",
		  "tweaks.captureNoTarget": "Open a draft or select a comment first",
		  "tweaks.noCaptureTarget": "No target",
		  "tweaks.captureDraft": "Draft",
		  "tweaks.captureComment": "Comment {number}",
		  "tweaks.capturedTo": "Current design controls captured into {target}",
		  "tweaks.nothingToCapture": "No design controls to capture",
		  "tweaks.captureMissingTarget": "Open a draft or select a comment first",
		  "tweaks.controlCount": "{count} controls",
		  "tweaks.changedCount": "{count} changed",
		  "tweaks.historyStep": "Step {index}/{total}",
		  "tweaks.historyHint": "Undo history steps (Ctrl/\u2318+Z, Shift+Ctrl/\u2318+Z)",
		  "tweaks.json": "JSON",
		  "tweaks.url": "Link",
		  "tweaks.compare": "Compare",
		  "tweaks.jsonTitle": "Design controls JSON",
		  "tweaks.jsonHint": "Export or paste a saved state. Unknown controls are ignored; numbers are clamped to their ranges.",
		  "tweaks.jsonLabel": "Design controls JSON",
		  "tweaks.copyJson": "Copy JSON",
		  "tweaks.downloadJson": "Download JSON",
		  "tweaks.importFile": "Import file",
		  "tweaks.importFileLabel": "Import design controls JSON file",
		  "tweaks.applyJson": "Apply JSON",
		  "tweaks.refreshJson": "Reset text",
		  "tweaks.jsonInvalid": "Invalid JSON.",
		  "tweaks.jsonInvalidShape": "JSON does not contain a controls object.",
		  "tweaks.jsonUnsupported": "Unsupported JSON version.",
		  "tweaks.jsonNothing": "No matching controls in this JSON.",
		  "tweaks.jsonApplied": "Applied {applied} values, ignored {ignored}.",
		  "tweaks.jsonCopied": "JSON copied",
		  "tweaks.jsonCopyFailed": "Could not copy; select the JSON text manually.",
		  "tweaks.jsonDownloaded": "Downloaded {name}",
		  "tweaks.urlTitle": "Share link",
		  "tweaks.urlHint": "The state is encoded in the URL hash (#dp-tweak=...) and restored when the design is opened with it.",
		  "tweaks.linkLabel": "Share link",
		  "tweaks.copyLink": "Copy link",
		  "tweaks.clearLink": "Remove from URL",
		  "tweaks.linkCopied": "Link copied and added to the address bar",
		  "tweaks.linkCopyFailed": "Could not copy; select the link manually.",
		  "tweaks.linkTooLong": "This state is too large for a URL; use JSON export instead.",
		  "tweaks.linkCleared": "Removed the Tweak state from the URL",
		  "tweaks.urlRestored": "Restored {count} design controls from the link",
		  "tweaks.settingsImported": "Applied {count} design controls from settings",
		  "tweaks.variantCurrent": "Variant: {variant}",
		  "tweaks.variantLabel": "Variant",
		  "tweaks.variantCompareHint": "Capture A on one variant, switch variant here or in the carousel, then compare or apply A.",
		  "tweaks.compareTitle": "Compare",
		  "tweaks.compareSummary": "{changed} of {total} controls differ from the authored defaults.",
		  "tweaks.compareSame": "All controls are at their authored defaults.",
		  "tweaks.defaultValue": "Default",
		  "tweaks.currentValue": "Current",
		  "tweaks.showDefaults": "Show defaults",
		  "tweaks.showCurrent": "Back to current",
		  "tweaks.previewDefaultsHint": "Previewing authored defaults; editing is paused.",
		  "tweaks.captureA": "Capture A",
		  "tweaks.applyA": "Apply A",
		  "tweaks.clearA": "Clear A",
		  "tweaks.capturedA": "Snapshot A captured",
		  "tweaks.snapshotA": "A (captured{variant})",
		  "tweaks.snapshotAPlain": "A (captured)",
		  "tweaks.snapshotAHint": "Capture A, change controls or variants, then compare.",
		  "tweaks.compareAB": "A vs current ({changed} differ)",
		  "tweaks.compareABSame": "Current matches snapshot A.",
		  "tweaks.numberLabel": "value",
		  "tweaks.hexLabel": "hex color",
		  "tweaks.on": "On",
		  "tweaks.off": "Off",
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
		  "feedback.revision": "Revision",
		  "feedback.status": "Status",
		  "feedback.shapes": "Drawn evidence",
		  "feedback.replies": "Replies",
		  "review.title": "Review",
		  "review.statusLabel": "Review status",
		  "review.state.empty": "No comments yet",
		  "review.state.drafting": "Drafting",
		  "review.state.inReview": "In review",
		  "review.state.resolved": "All resolved",
		  "review.state.agentWaiting": "Agent waiting",
		  "review.state.openCount": "{open} open \xB7 {resolved} resolved",
		  "review.agentWaiting": "The agent is waiting for your feedback.",
		  "review.agentWaitingHint": "Add comments, then send them to the chat or keep editing; the agent will read them when you send feedback.",
		  "review.online": "Synced",
		  "review.connecting": "Connecting\u2026",
		  "review.offline": "Local only",
		  "review.offlineHint": "The review service is unavailable; changes stay in this browser and sync when it returns.",
		  "review.retry": "Retry sync",
		  "review.savedLocally": "Saved in this browser; it will sync when the review service is reachable.",
		  "review.viewingVersion": "Viewing v{version} (read-only)",
		  "review.backToCurrent": "Back to current version",
		  "review.modeLabel": "Preview mode",
		  "review.agentNote": "Agent note",
		  "review.latestNote": "Latest agent note",
		  "review.noAgentNote": "No agent note yet",
		  "review.unreadNote": "New agent note",
		  "mode.review": "Review",
		  "mode.interaction": "Interaction",
		  "mode.reviewHint": "Review mode: pick elements and draw annotations.",
		  "mode.interactionHint": "Interaction mode: use the design as a user would.",
		  "dock.label": "Annotation tools",
		  "dock.point": "Point at element",
		  "dock.box": "Box",
		  "dock.arrow": "Arrow",
		  "dock.freehand": "Freehand",
		  "dock.screenshot": "Screenshot / annotated image",
		  "dock.screenshotShort": "Screenshot",
		  "dock.undo": "Undo shape",
		  "dock.hint.point": "Click an element to add a comment. Esc exits.",
		  "dock.hint.box": "Drag on the preview to draw a box. Esc exits.",
		  "dock.hint.arrow": "Drag on the preview to point an arrow. Esc exits.",
		  "dock.hint.freehand": "Drag on the preview to draw freehand. Esc exits.",
		  "dock.keyboard": "Shortcuts: R review \xB7 P point \xB7 B box \xB7 A arrow \xB7 F freehand \xB7 S screenshot \xB7 C comments \xB7 V versions \xB7 N notes",
		  "draft.add": "Add",
		  "draft.discard": "Discard",
		  "draft.hint": "This is a draft. Add it to the review, or send all feedback to chat.",
		  "draft.pickElement": "Pick an element",
		  "draft.viewportAnchor": "Viewport annotation",
		  "draft.pending": "{count} draft not added yet",
		  "draft.pendingMany": "{count} drafts not added yet",
		  "draft.editing": "Draft comment",
		  "shape.box": "Box",
		  "shape.arrow": "Arrow",
		  "shape.freehand": "Freehand",
		  "shape.evidence": "Annotated evidence",
		  "shape.evidenceOpen": "View annotated evidence",
		  "shape.empty": "Draw a shape or pick an element first.",
		  "shape.count": "{count} shapes",
		  "shape.limit": "Reached {count} shapes; undo one to add more.",
		  "thread.title": "Replies",
		  "thread.reply": "Reply",
		  "thread.replyPlaceholder": "Reply\u2026",
		  "thread.user": "You",
		  "thread.agent": "Agent",
		  "thread.send": "Send reply",
		  "thread.replyCount": "{count} replies",
		  "thread.empty": "No replies yet.",
		  "resolve.action": "Resolve",
		  "resolve.reopen": "Reopen",
		  "resolve.notePlaceholder": "Add a note (optional)",
		  "resolve.confirm": "Confirm resolve",
		  "resolve.reopenConfirm": "Confirm reopen",
		  "resolve.resolvedBy": "Resolved by {who}",
		  "resolve.reopenedBy": "Reopened by {who}",
		  "resolve.note": "Note: {note}",
		  "resolve.cancel": "Cancel",
		  "resolve.statusResolved": "Resolved",
		  "resolve.statusOpen": "Open",
		  "resolve.allResolved": "All comments are resolved.",
		  "versions.title": "Versions",
		  "versions.empty": "No version history yet.",
		  "versions.current": "Current",
		  "versions.open": "Open",
		  "versions.back": "Back to current",
		  "versions.counts": "{comments} comments \xB7 {resolved} resolved",
		  "versions.diffTitle": "Changes since v{version}",
		  "versions.diffAdded": "{count} added in current",
		  "versions.diffResolved": "{count} resolved since this version",
		  "versions.diffReopened": "{count} reopened",
		  "versions.diffThread": "{count} replies added",
		  "versions.diffRemoved": "{count} open comments not in current",
		  "versions.diffNotes": "{count} agent notes",
		  "versions.diffEdited": "{count} comments edited",
		  "versions.diffSame": "No changes between this version and the current one.",
		  "versions.restore": "Reopen open comments in current version",
		  "versions.restored": "Restored {count} comments to the current version",
		  "versions.reopenComment": "Reopen",
		  "versions.loading": "Loading version\u2026",
		  "versions.readOnly": "Version history is read-only. Reopen comments to continue in the current version.",
		  "versions.offline": "Version history needs the review service; showing the current version only.",
		  "versions.retry": "Retry",
		  "versions.revisionLabel": "Revision {revision}",
		  "versions.versionLabel": "v{version}",
		  "notes.title": "Agent notes",
		  "notes.empty": "No agent notes yet. The agent writes a note after responding to feedback.",
		  "notes.resolved": "Resolved {count} comments",
		  "notes.revision": "Revision {revision}",
		  "notes.latest": "Latest",
		  "notes.loading": "Loading notes\u2026",
		  "notes.retry": "Retry",
		  "notes.offline": "Agent notes need the review service; they will appear when it is reachable.",
		  "comments.filterLabel": "Filter comments",
		  "comments.filterAll": "All",
		  "comments.filterOpen": "Open",
		  "comments.filterResolved": "Resolved",
		  "comments.openEmpty": "No open comments.",
		  "comments.resolvedEmpty": "No resolved comments.",
		  "comments.viewport": "Viewport annotation",
		  "comments.evidence": "Annotated evidence",
		  "comments.image": "Annotated image",
		  "comments.agentReply": "Agent replied",
		  "comments.thread": "Replies",
		  "comments.sendableCount": "{count} open comments will be sent",
		  "comments.allResolvedSend": "All comments are resolved; reopen one to send feedback.",
		  "comments.sendDraftHint": "The draft will be added when you send.",
		  "evidence.title": "Screenshot / annotated image",
		  "evidence.note": "The preview runs in a sandbox, so design pixels cannot be captured in the browser. This image preserves your element box and annotation shapes in the captured viewport; rendered screenshots come from the agent's visual QA tool.",
		  "evidence.downloadSvg": "Download SVG",
		  "evidence.downloadPng": "Download PNG",
		  "evidence.copy": "Copy image",
		  "evidence.copied": "Annotated image copied",
		  "evidence.copyFailed": "Could not copy the image; download it instead.",
		  "evidence.downloaded": "Downloaded {name}",
		  "evidence.close": "Close",
		  "evidence.meta": "{viewport} \xB7 {theme}",
		  "evidence.element": "Element {selector}",
		  "evidence.footer": "DSH Design Preview \xB7 annotated evidence",
		  "evidence.empty": "Draw a shape or pick an element to capture annotated evidence.",
		  "evidence.pngUnavailable": "PNG rasterization is unavailable here; download the SVG instead.",
		  "evidence.previewLabel": "Annotated evidence preview",
		  "send.feedbackTitle": "Send feedback",
		  "send.feedbackHint": "Send every open comment and draft to the chat composer",
		  "shortcuts.helpLabel": "Keyboard shortcuts",
		  "error.resolve": "Could not resolve this comment.",
		  "error.reply": "Could not send the reply.",
		  "error.version": "Could not load that version.",
		  "error.reviewSync": "Review sync failed: {message}",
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
		  "tweaks.tools": "\u5DE5\u4F5C\u5BA4\u5DE5\u5177",
		  "tweaks.undo": "\u64A4\u9500",
		  "tweaks.redo": "\u91CD\u505A",
		  "tweaks.resetAll": "\u5168\u90E8\u590D\u4F4D",
		  "tweaks.capture": "\u5B58\u5165\u6279\u6CE8",
		  "tweaks.captureTarget": "\u76EE\u6807\uFF1A{target}",
		  "tweaks.captureTitle": "\u628A\u5F53\u524D\u8BBE\u8BA1\u63A7\u4EF6\u6355\u83B7\u5230{target}",
		  "tweaks.captureNoTarget": "\u8BF7\u5148\u521B\u5EFA\u8349\u7A3F\u6216\u9009\u4E2D\u4E00\u6761\u6279\u6CE8",
		  "tweaks.noCaptureTarget": "\u672A\u9009\u4E2D\u76EE\u6807",
		  "tweaks.captureDraft": "\u8349\u7A3F",
		  "tweaks.captureComment": "\u6279\u6CE8 {number}",
		  "tweaks.capturedTo": "\u5DF2\u628A\u5F53\u524D\u8BBE\u8BA1\u63A7\u4EF6\u6355\u83B7\u5230{target}",
		  "tweaks.nothingToCapture": "\u6CA1\u6709\u53EF\u6355\u83B7\u7684\u8BBE\u8BA1\u63A7\u4EF6",
		  "tweaks.captureMissingTarget": "\u8BF7\u5148\u521B\u5EFA\u8349\u7A3F\u6216\u9009\u4E2D\u4E00\u6761\u6279\u6CE8",
		  "tweaks.controlCount": "{count} \u9879\u63A7\u4EF6",
		  "tweaks.changedCount": "{count} \u9879\u5DF2\u4FEE\u6539",
		  "tweaks.historyStep": "\u7B2C {index}/{total} \u6B65",
		  "tweaks.historyHint": "\u64A4\u9500\u5386\u53F2\u6B65\u6570\uFF08Ctrl/\u2318+Z\u3001Shift+Ctrl/\u2318+Z\uFF09",
		  "tweaks.json": "JSON",
		  "tweaks.url": "\u94FE\u63A5",
		  "tweaks.compare": "\u5BF9\u6BD4",
		  "tweaks.jsonTitle": "\u8BBE\u8BA1\u63A7\u4EF6 JSON",
		  "tweaks.jsonHint": "\u5BFC\u51FA\u6216\u7C98\u8D34\u5DF2\u4FDD\u5B58\u7684\u72B6\u6001\uFF1B\u672A\u77E5\u63A7\u4EF6\u4F1A\u88AB\u5FFD\u7565\uFF0C\u6570\u503C\u4F1A\u6309\u8303\u56F4\u6536\u655B\u3002",
		  "tweaks.jsonLabel": "\u8BBE\u8BA1\u63A7\u4EF6 JSON",
		  "tweaks.copyJson": "\u590D\u5236 JSON",
		  "tweaks.downloadJson": "\u4E0B\u8F7D JSON",
		  "tweaks.importFile": "\u5BFC\u5165\u6587\u4EF6",
		  "tweaks.importFileLabel": "\u5BFC\u5165\u8BBE\u8BA1\u63A7\u4EF6 JSON \u6587\u4EF6",
		  "tweaks.applyJson": "\u5E94\u7528 JSON",
		  "tweaks.refreshJson": "\u91CD\u7F6E\u6587\u672C",
		  "tweaks.jsonInvalid": "JSON \u683C\u5F0F\u65E0\u6548\u3002",
		  "tweaks.jsonInvalidShape": "JSON \u4E2D\u7F3A\u5C11\u63A7\u4EF6\u5BF9\u8C61\u3002",
		  "tweaks.jsonUnsupported": "\u4E0D\u652F\u6301\u7684 JSON \u7248\u672C\u3002",
		  "tweaks.jsonNothing": "JSON \u4E2D\u6CA1\u6709\u5339\u914D\u7684\u63A7\u4EF6\u3002",
		  "tweaks.jsonApplied": "\u5DF2\u5E94\u7528 {applied} \u9879\uFF0C\u5FFD\u7565 {ignored} \u9879\u3002",
		  "tweaks.jsonCopied": "\u5DF2\u590D\u5236 JSON",
		  "tweaks.jsonCopyFailed": "\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u9009\u62E9 JSON \u6587\u672C\u3002",
		  "tweaks.jsonDownloaded": "\u5DF2\u4E0B\u8F7D {name}",
		  "tweaks.urlTitle": "\u5206\u4EAB\u94FE\u63A5",
		  "tweaks.urlHint": "\u72B6\u6001\u7F16\u7801\u5728 URL \u7684 hash\uFF08#dp-tweak=...\uFF09\u4E2D\uFF0C\u5E26\u7740\u5B83\u6253\u5F00\u8BBE\u8BA1\u7A3F\u65F6\u4F1A\u81EA\u52A8\u6062\u590D\u3002",
		  "tweaks.linkLabel": "\u5206\u4EAB\u94FE\u63A5",
		  "tweaks.copyLink": "\u590D\u5236\u94FE\u63A5",
		  "tweaks.clearLink": "\u4ECE URL \u79FB\u9664",
		  "tweaks.linkCopied": "\u5DF2\u590D\u5236\u94FE\u63A5\u5E76\u5199\u5165\u5730\u5740\u680F",
		  "tweaks.linkCopyFailed": "\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u9009\u62E9\u94FE\u63A5\u3002",
		  "tweaks.linkTooLong": "\u5F53\u524D\u72B6\u6001\u8FC7\u5927\uFF0C\u4E0D\u9002\u5408\u653E\u5165\u94FE\u63A5\uFF1B\u8BF7\u6539\u7528 JSON \u5BFC\u51FA\u3002",
		  "tweaks.linkCleared": "\u5DF2\u4ECE URL \u79FB\u9664\u63A7\u4EF6\u72B6\u6001",
		  "tweaks.urlRestored": "\u5DF2\u4ECE\u94FE\u63A5\u6062\u590D {count} \u9879\u8BBE\u8BA1\u63A7\u4EF6",
		  "tweaks.settingsImported": "\u5DF2\u4ECE\u8BBE\u7F6E\u5E94\u7528 {count} \u9879\u8BBE\u8BA1\u63A7\u4EF6",
		  "tweaks.variantCurrent": "\u53D8\u4F53\uFF1A{variant}",
		  "tweaks.variantLabel": "\u53D8\u4F53",
		  "tweaks.variantCompareHint": "\u5728\u4E00\u4E2A\u53D8\u4F53\u4E0A\u6355\u83B7 A\uFF0C\u5728\u6B64\u5904\u6216\u8F6E\u64AD\u4E2D\u5207\u6362\u53D8\u4F53\uFF0C\u518D\u5BF9\u6BD4\u6216\u5E94\u7528 A\u3002",
		  "tweaks.compareTitle": "\u5BF9\u6BD4",
		  "tweaks.compareSummary": "{total} \u9879\u63A7\u4EF6\u4E2D\u6709 {changed} \u9879\u4E0E\u9ED8\u8BA4\u503C\u4E0D\u540C\u3002",
		  "tweaks.compareSame": "\u6240\u6709\u63A7\u4EF6\u90FD\u5904\u4E8E\u9ED8\u8BA4\u503C\u3002",
		  "tweaks.defaultValue": "\u9ED8\u8BA4",
		  "tweaks.currentValue": "\u5F53\u524D",
		  "tweaks.showDefaults": "\u663E\u793A\u9ED8\u8BA4\u503C",
		  "tweaks.showCurrent": "\u8FD4\u56DE\u5F53\u524D\u503C",
		  "tweaks.previewDefaultsHint": "\u6B63\u5728\u9884\u89C8\u9ED8\u8BA4\u503C\uFF0C\u7F16\u8F91\u5DF2\u6682\u505C\u3002",
		  "tweaks.captureA": "\u6355\u83B7 A",
		  "tweaks.applyA": "\u5E94\u7528 A",
		  "tweaks.clearA": "\u6E05\u9664 A",
		  "tweaks.capturedA": "\u5DF2\u6355\u83B7\u5FEB\u7167 A",
		  "tweaks.snapshotA": "A\uFF08\u6355\u83B7\u4E8E{variant}\uFF09",
		  "tweaks.snapshotAPlain": "A\uFF08\u5DF2\u6355\u83B7\uFF09",
		  "tweaks.snapshotAHint": "\u6355\u83B7 A \u540E\u4FEE\u6539\u63A7\u4EF6\u6216\u53D8\u4F53\uFF0C\u518D\u8FDB\u884C\u6BD4\u8F83\u3002",
		  "tweaks.compareAB": "A \u4E0E\u5F53\u524D\uFF08{changed} \u9879\u4E0D\u540C\uFF09",
		  "tweaks.compareABSame": "\u5F53\u524D\u4E0E\u5FEB\u7167 A \u76F8\u540C\u3002",
		  "tweaks.numberLabel": "\u6570\u503C",
		  "tweaks.hexLabel": "\u5341\u516D\u8FDB\u5236\u989C\u8272",
		  "tweaks.on": "\u5F00",
		  "tweaks.off": "\u5173",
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
		  "feedback.revision": "\u5185\u5BB9\u7248\u672C",
		  "feedback.status": "\u72B6\u6001",
		  "feedback.shapes": "\u6807\u6CE8\u8BC1\u636E",
		  "feedback.replies": "\u56DE\u590D",
		  "review.title": "\u5BA1\u9605",
		  "review.statusLabel": "\u5BA1\u9605\u72B6\u6001",
		  "review.state.empty": "\u8FD8\u6CA1\u6709\u6279\u6CE8",
		  "review.state.drafting": "\u8349\u7A3F\u4E2D",
		  "review.state.inReview": "\u5BA1\u9605\u4E2D",
		  "review.state.resolved": "\u5DF2\u5168\u90E8\u89E3\u51B3",
		  "review.state.agentWaiting": "\u4EE3\u7406\u7B49\u5F85\u4E2D",
		  "review.state.openCount": "{open} \u5F85\u5904\u7406 \xB7 {resolved} \u5DF2\u89E3\u51B3",
		  "review.agentWaiting": "\u4EE3\u7406\u6B63\u5728\u7B49\u5F85\u4F60\u7684\u53CD\u9988\u3002",
		  "review.agentWaitingHint": "\u5199\u6279\u6CE8\u540E\u53D1\u9001\u5230\u5BF9\u8BDD\uFF0C\u6216\u7EE7\u7EED\u7F16\u8F91\uFF1B\u53D1\u9001\u53CD\u9988\u540E\u4EE3\u7406\u4F1A\u8BFB\u53D6\u5B83\u4EEC\u3002",
		  "review.online": "\u5DF2\u540C\u6B65",
		  "review.connecting": "\u8FDE\u63A5\u4E2D\u2026",
		  "review.offline": "\u4EC5\u672C\u5730",
		  "review.offlineHint": "\u5BA1\u9605\u670D\u52A1\u4E0D\u53EF\u7528\uFF1B\u6539\u52A8\u4FDD\u5B58\u5728\u672C\u6D4F\u89C8\u5668\uFF0C\u670D\u52A1\u6062\u590D\u540E\u4F1A\u540C\u6B65\u3002",
		  "review.retry": "\u91CD\u8BD5\u540C\u6B65",
		  "review.savedLocally": "\u5DF2\u4FDD\u5B58\u5728\u672C\u6D4F\u89C8\u5668\uFF1B\u5BA1\u9605\u670D\u52A1\u6062\u590D\u540E\u4F1A\u540C\u6B65\u3002",
		  "review.viewingVersion": "\u6B63\u5728\u67E5\u770B v{version}\uFF08\u53EA\u8BFB\uFF09",
		  "review.backToCurrent": "\u8FD4\u56DE\u5F53\u524D\u7248\u672C",
		  "review.modeLabel": "\u9884\u89C8\u6A21\u5F0F",
		  "review.agentNote": "\u4EE3\u7406\u5907\u6CE8",
		  "review.latestNote": "\u6700\u65B0\u4EE3\u7406\u5907\u6CE8",
		  "review.noAgentNote": "\u6682\u65E0\u4EE3\u7406\u5907\u6CE8",
		  "review.unreadNote": "\u65B0\u7684\u4EE3\u7406\u5907\u6CE8",
		  "mode.review": "\u6807\u6CE8",
		  "mode.interaction": "\u8FD4\u56DE\u4EA4\u4E92",
		  "mode.reviewHint": "\u5BA1\u9605\u6A21\u5F0F\uFF1A\u9009\u62E9\u5143\u7D20\u5E76\u7ED8\u5236\u6807\u6CE8\u3002",
		  "mode.interactionHint": "\u4EA4\u4E92\u6A21\u5F0F\uFF1A\u50CF\u7528\u6237\u4E00\u6837\u64CD\u4F5C\u8BBE\u8BA1\u7A3F\u3002",
		  "dock.label": "\u6807\u6CE8\u5DE5\u5177",
		  "dock.point": "\u9009\u5143\u7D20",
		  "dock.box": "\u6846\u9009",
		  "dock.arrow": "\u7BAD\u5934",
		  "dock.freehand": "\u753B\u7B14",
		  "dock.screenshot": "\u622A\u56FE / \u6807\u6CE8\u56FE",
		  "dock.screenshotShort": "\u622A\u56FE",
		  "dock.undo": "\u64A4\u9500\u56FE\u5F62",
		  "dock.hint.point": "\u70B9\u51FB\u5143\u7D20\u6DFB\u52A0\u6279\u6CE8\uFF0CEsc \u9000\u51FA\u3002",
		  "dock.hint.box": "\u5728\u9884\u89C8\u4E0A\u62D6\u62FD\u753B\u6846\uFF0CEsc \u9000\u51FA\u3002",
		  "dock.hint.arrow": "\u5728\u9884\u89C8\u4E0A\u62D6\u62FD\u753B\u7BAD\u5934\uFF0CEsc \u9000\u51FA\u3002",
		  "dock.hint.freehand": "\u5728\u9884\u89C8\u4E0A\u62D6\u62FD\u81EA\u7531\u7ED8\u5236\uFF0CEsc \u9000\u51FA\u3002",
		  "dock.keyboard": "\u5FEB\u6377\u952E\uFF1AR \u5BA1\u9605 \xB7 P \u9009\u5143\u7D20 \xB7 B \u6846\u9009 \xB7 A \u7BAD\u5934 \xB7 F \u753B\u7B14 \xB7 S \u622A\u56FE \xB7 C \u6279\u6CE8 \xB7 V \u7248\u672C \xB7 N \u4EE3\u7406\u5907\u6CE8",
		  "draft.add": "\u6DFB\u52A0",
		  "draft.discard": "\u4E22\u5F03",
		  "draft.hint": "\u8FD9\u662F\u4E00\u6761\u8349\u7A3F\u3002\u628A\u5B83\u52A0\u5165\u5BA1\u9605\uFF0C\u6216\u628A\u6240\u6709\u53CD\u9988\u53D1\u9001\u5230\u5BF9\u8BDD\u3002",
		  "draft.pickElement": "\u9009\u62E9\u5143\u7D20",
		  "draft.viewportAnchor": "\u89C6\u53E3\u6807\u6CE8",
		  "draft.pending": "{count} \u6761\u8349\u7A3F\u5C1A\u672A\u6DFB\u52A0",
		  "draft.pendingMany": "{count} \u6761\u8349\u7A3F\u5C1A\u672A\u6DFB\u52A0",
		  "draft.editing": "\u6279\u6CE8\u8349\u7A3F",
		  "shape.box": "\u6846",
		  "shape.arrow": "\u7BAD\u5934",
		  "shape.freehand": "\u753B\u7B14",
		  "shape.evidence": "\u6807\u6CE8\u8BC1\u636E",
		  "shape.evidenceOpen": "\u67E5\u770B\u6807\u6CE8\u56FE",
		  "shape.empty": "\u8BF7\u5148\u7ED8\u5236\u56FE\u5F62\u6216\u9009\u62E9\u5143\u7D20\u3002",
		  "shape.count": "{count} \u4E2A\u56FE\u5F62",
		  "shape.limit": "\u5DF2\u8FBE {count} \u4E2A\u56FE\u5F62\u4E0A\u9650\uFF1B\u64A4\u9500\u4E00\u4E2A\u540E\u53EF\u4EE5\u7EE7\u7EED\u6DFB\u52A0\u3002",
		  "thread.title": "\u56DE\u590D",
		  "thread.reply": "\u56DE\u590D",
		  "thread.replyPlaceholder": "\u56DE\u590D\u2026",
		  "thread.user": "\u4F60",
		  "thread.agent": "\u4EE3\u7406",
		  "thread.send": "\u53D1\u9001\u56DE\u590D",
		  "thread.replyCount": "{count} \u6761\u56DE\u590D",
		  "thread.empty": "\u8FD8\u6CA1\u6709\u56DE\u590D\u3002",
		  "resolve.action": "\u89E3\u51B3",
		  "resolve.reopen": "\u91CD\u65B0\u6253\u5F00",
		  "resolve.notePlaceholder": "\u8865\u5145\u8BF4\u660E\uFF08\u53EF\u9009\uFF09",
		  "resolve.confirm": "\u786E\u8BA4\u89E3\u51B3",
		  "resolve.reopenConfirm": "\u786E\u8BA4\u91CD\u65B0\u6253\u5F00",
		  "resolve.resolvedBy": "\u7531{who}\u89E3\u51B3",
		  "resolve.reopenedBy": "\u7531{who}\u91CD\u65B0\u6253\u5F00",
		  "resolve.note": "\u8BF4\u660E\uFF1A{note}",
		  "resolve.cancel": "\u53D6\u6D88",
		  "resolve.statusResolved": "\u5DF2\u89E3\u51B3",
		  "resolve.statusOpen": "\u5F85\u5904\u7406",
		  "resolve.allResolved": "\u6240\u6709\u6279\u6CE8\u90FD\u5DF2\u89E3\u51B3\u3002",
		  "versions.title": "\u7248\u672C",
		  "versions.empty": "\u6682\u65E0\u7248\u672C\u5386\u53F2\u3002",
		  "versions.current": "\u5F53\u524D",
		  "versions.open": "\u67E5\u770B",
		  "versions.back": "\u8FD4\u56DE\u5F53\u524D",
		  "versions.counts": "{comments} \u6761\u6279\u6CE8 \xB7 {resolved} \u5DF2\u89E3\u51B3",
		  "versions.diffTitle": "\u76F8\u8F83 v{version} \u7684\u53D8\u5316",
		  "versions.diffAdded": "\u5F53\u524D\u7248\u672C\u65B0\u589E {count} \u6761",
		  "versions.diffResolved": "\u76F8\u8F83\u6B64\u7248\u672C\u89E3\u51B3 {count} \u6761",
		  "versions.diffReopened": "\u91CD\u65B0\u6253\u5F00 {count} \u6761",
		  "versions.diffThread": "\u65B0\u589E {count} \u6761\u56DE\u590D",
		  "versions.diffRemoved": "\u5F53\u524D\u7248\u672C\u6CA1\u6709\u7684\u5F85\u5904\u7406\u6279\u6CE8 {count} \u6761",
		  "versions.diffNotes": "{count} \u6761\u4EE3\u7406\u5907\u6CE8",
		  "versions.diffEdited": "{count} \u6761\u6279\u6CE8\u4FEE\u6539",
		  "versions.diffSame": "\u6B64\u7248\u672C\u4E0E\u5F53\u524D\u7248\u672C\u6CA1\u6709\u5DEE\u5F02\u3002",
		  "versions.restore": "\u628A\u5F85\u5904\u7406\u6279\u6CE8\u91CD\u65B0\u6253\u5F00\u5230\u5F53\u524D\u7248\u672C",
		  "versions.restored": "\u5DF2\u628A {count} \u6761\u6279\u6CE8\u5E26\u56DE\u5F53\u524D\u7248\u672C",
		  "versions.reopenComment": "\u91CD\u65B0\u6253\u5F00",
		  "versions.loading": "\u6B63\u5728\u52A0\u8F7D\u7248\u672C\u2026",
		  "versions.readOnly": "\u7248\u672C\u5386\u53F2\u4E3A\u53EA\u8BFB\uFF1B\u5982\u9700\u7EE7\u7EED\uFF0C\u8BF7\u5728\u5F53\u524D\u7248\u672C\u91CD\u65B0\u6253\u5F00\u6279\u6CE8\u3002",
		  "versions.offline": "\u7248\u672C\u5386\u53F2\u9700\u8981\u5BA1\u9605\u670D\u52A1\uFF1B\u5F53\u524D\u53EA\u663E\u793A\u5F53\u524D\u7248\u672C\u3002",
		  "versions.retry": "\u91CD\u8BD5",
		  "versions.revisionLabel": "\u7248\u672C\u6807\u8BC6 {revision}",
		  "versions.versionLabel": "v{version}",
		  "notes.title": "\u4EE3\u7406\u5907\u6CE8",
		  "notes.empty": "\u8FD8\u6CA1\u6709\u4EE3\u7406\u5907\u6CE8\u3002\u4EE3\u7406\u5904\u7406\u53CD\u9988\u540E\u4F1A\u5199\u4E0B\u8BF4\u660E\u3002",
		  "notes.resolved": "\u89E3\u51B3\u4E86 {count} \u6761\u6279\u6CE8",
		  "notes.revision": "\u7248\u672C {revision}",
		  "notes.latest": "\u6700\u65B0",
		  "notes.loading": "\u6B63\u5728\u52A0\u8F7D\u5907\u6CE8\u2026",
		  "notes.retry": "\u91CD\u8BD5",
		  "notes.offline": "\u4EE3\u7406\u5907\u6CE8\u9700\u8981\u5BA1\u9605\u670D\u52A1\uFF1B\u670D\u52A1\u53EF\u7528\u540E\u4F1A\u663E\u793A\u3002",
		  "comments.filterLabel": "\u7B5B\u9009\u6279\u6CE8",
		  "comments.filterAll": "\u5168\u90E8",
		  "comments.filterOpen": "\u5F85\u5904\u7406",
		  "comments.filterResolved": "\u5DF2\u89E3\u51B3",
		  "comments.openEmpty": "\u6CA1\u6709\u5F85\u5904\u7406\u7684\u6279\u6CE8\u3002",
		  "comments.resolvedEmpty": "\u6CA1\u6709\u5DF2\u89E3\u51B3\u7684\u6279\u6CE8\u3002",
		  "comments.viewport": "\u89C6\u53E3\u6807\u6CE8",
		  "comments.evidence": "\u6807\u6CE8\u8BC1\u636E",
		  "comments.image": "\u6807\u6CE8\u56FE\u7247",
		  "comments.agentReply": "\u4EE3\u7406\u5DF2\u56DE\u590D",
		  "comments.thread": "\u56DE\u590D",
		  "comments.sendableCount": "\u5C06\u53D1\u9001 {count} \u6761\u5F85\u5904\u7406\u6279\u6CE8",
		  "comments.allResolvedSend": "\u6240\u6709\u6279\u6CE8\u90FD\u5DF2\u89E3\u51B3\uFF1B\u91CD\u65B0\u6253\u5F00\u4E00\u6761\u5373\u53EF\u53D1\u9001\u53CD\u9988\u3002",
		  "comments.sendDraftHint": "\u53D1\u9001\u65F6\u4F1A\u81EA\u52A8\u52A0\u5165\u8349\u7A3F\u3002",
		  "evidence.title": "\u622A\u56FE / \u6807\u6CE8\u56FE",
		  "evidence.note": "\u9884\u89C8\u8FD0\u884C\u5728\u6C99\u7BB1\u4E2D\uFF0C\u6D4F\u89C8\u5668\u65E0\u6CD5\u622A\u53D6\u8BBE\u8BA1\u50CF\u7D20\u3002\u6B64\u56FE\u6309\u6807\u6CE8\u65F6\u7684\u89C6\u53E3\u4FDD\u7559\u5143\u7D20\u6846\u548C\u6807\u6CE8\u56FE\u5F62\uFF1B\u8BBE\u8BA1\u6E32\u67D3\u622A\u56FE\u7531\u4EE3\u7406\u7684\u89C6\u89C9\u68C0\u67E5\u5DE5\u5177\u5B8C\u6210\u3002",
		  "evidence.downloadSvg": "\u4E0B\u8F7D SVG",
		  "evidence.downloadPng": "\u4E0B\u8F7D PNG",
		  "evidence.copy": "\u590D\u5236\u56FE\u7247",
		  "evidence.copied": "\u5DF2\u590D\u5236\u6807\u6CE8\u56FE",
		  "evidence.copyFailed": "\u65E0\u6CD5\u590D\u5236\u56FE\u7247\uFF0C\u8BF7\u6539\u4E3A\u4E0B\u8F7D\u3002",
		  "evidence.downloaded": "\u5DF2\u4E0B\u8F7D {name}",
		  "evidence.close": "\u5173\u95ED",
		  "evidence.meta": "{viewport} \xB7 {theme}",
		  "evidence.element": "\u5143\u7D20 {selector}",
		  "evidence.footer": "DSH \u8BBE\u8BA1\u7A3F\u9884\u89C8 \xB7 \u6807\u6CE8\u8BC1\u636E",
		  "evidence.empty": "\u8BF7\u5148\u7ED8\u5236\u56FE\u5F62\u6216\u9009\u62E9\u5143\u7D20\uFF0C\u518D\u751F\u6210\u6807\u6CE8\u56FE\u3002",
		  "evidence.pngUnavailable": "\u5F53\u524D\u73AF\u5883\u65E0\u6CD5\u751F\u6210 PNG\uFF0C\u8BF7\u4E0B\u8F7D SVG\u3002",
		  "evidence.previewLabel": "\u6807\u6CE8\u56FE\u9884\u89C8",
		  "send.feedbackTitle": "\u53D1\u9001\u53CD\u9988",
		  "send.feedbackHint": "\u628A\u6240\u6709\u5F85\u5904\u7406\u6279\u6CE8\u548C\u8349\u7A3F\u586B\u5165\u804A\u5929\u8F93\u5165\u6846",
		  "shortcuts.helpLabel": "\u952E\u76D8\u5FEB\u6377\u952E",
		  "error.resolve": "\u65E0\u6CD5\u89E3\u51B3\u8FD9\u6761\u6279\u6CE8\u3002",
		  "error.reply": "\u65E0\u6CD5\u53D1\u9001\u56DE\u590D\u3002",
		  "error.version": "\u65E0\u6CD5\u52A0\u8F7D\u8BE5\u7248\u672C\u3002",
		  "error.reviewSync": "\u5BA1\u9605\u540C\u6B65\u5931\u8D25\uFF1A{message}",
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
		  return (0, import_react5.useSyncExternalStore)(subscribeLanguage, getLanguage, () => "zh");
		}
		function useTranslate() {
		  const language = useLanguage();
		  return (0, import_react5.useCallback)((key, params) => translate(language, key, params), [language]);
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
		  check: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 10.5 8 14.5 16.5 5.5" }),
		  box: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "3.5", y: "5", width: "13", height: "10", rx: "1.5", strokeDasharray: "3 2.2" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3.5 8.5V5H7M13 5h3.5v3.5M16.5 11.5V15H13M7 15H3.5v-3.5" })
		  ] }),
		  arrow: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 16 16 4" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M11 4h5v5" })
		  ] }),
		  freehand: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3.5 14.5c2-6 4.3-9.2 5.8-6.4 1.4 2.6 1.7 5.2 3.6 3.1 1.5-1.7 2.2-3.8 2.6-5.2" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "15.8", cy: "5.2", r: "0.9", fill: "currentColor", stroke: "none" })
		  ] }),
		  camera: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3 7.5h3l1.2-2h5.6L14 7.5h3v8H3v-8Z" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "10", cy: "11.2", r: "2.4" })
		  ] }),
		  undo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7 5.5 3.5 9 7 12.5" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 9h8a3.8 3.8 0 0 1 0 7.6H8.5" })
		  ] }),
		  history: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3.6 10a6.5 6.5 0 1 0 2-4.6" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3.6 4.4v4h4" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M10 6.6V10l2.6 1.6" })
		  ] }),
		  note: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 4h12v8l-4 4H4V4Z" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 16v-4h4" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7.2 7.6h5.6M7.2 10.2h3.4" })
		  ] }),
		  reply: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9 5 4 9.5 9 14" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4.5 9.5H12a4 4 0 0 1 4 4V16" })
		  ] }),
		  reopen: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4.5 10a5.5 5.5 0 1 1 1.7 4" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4.5 5.8V10H8.7" })
		  ] }),
		  image: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "3", y: "4.5", width: "14", height: "11", rx: "1.6" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "7.2", cy: "8.2", r: "1.3" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m4 14 4.2-4 2.8 2.5 2-1.8 3 3.3" })
		  ] }),
		  sync: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 7.5A6.5 6.5 0 0 1 16 6" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M16 3.4V6h-2.6" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M16 12.5A6.5 6.5 0 0 1 4 14" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 16.6V14h2.6" })
		  ] }),
		  offline: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M6 14.5h8a3 3 0 0 0 .8-5.9A4.5 4.5 0 0 0 6.2 7.5 3.5 3.5 0 0 0 6 14.5Z" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 4l12 12" })
		  ] }),
		  download: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M10 3.5v9M6 9l4 4 4-4" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 15.5h12" })
		  ] }),
		  copy: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "7", y: "7", width: "9", height: "9", rx: "1.5" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M13 7V5.5A1.5 1.5 0 0 0 11.5 4h-6A1.5 1.5 0 0 0 4 5.5v6A1.5 1.5 0 0 0 5.5 13H7" })
		  ] }),
		  cursor: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5 3.5 15.5 9l-4.4 1.4L9 15.5 5 3.5Z" })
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

		// src/client/components/ReviewPanel.tsx
		var import_jsx_runtime2 = require("react/jsx-runtime");
		function ReviewPanel({ t, surface, title, count, closeLabel, onClose, footer, children }) {
		  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
		    "section",
		    {
		      className: `dp-sheet dp-review-panel dp-review-panel-${surface}`,
		      "aria-label": title,
		      "data-dp-surface": surface,
		      children: [
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("header", { className: "dp-sheet-head", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dp-sheet-title", children: title }),
		          count !== void 0 && count.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dp-sheet-count", children: count }) : null,
		          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		            "button",
		            {
		              type: "button",
		              className: "dp-icon-btn",
		              "aria-label": closeLabel ?? t("common.close"),
		              "data-dp-action": "close-panel",
		              onClick: onClose,
		              children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Icon, { name: "close", size: 14 })
		            }
		          )
		        ] }),
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "dp-sheet-content", children }),
		        footer
		      ]
		    }
		  );
		}

		// src/client/components/AgentNotesSurface.tsx
		var import_jsx_runtime3 = require("react/jsx-runtime");
		function shortRevision(revision) {
		  return revision.length > 8 ? revision.slice(0, 8) : revision;
		}
		function timeLabel(timestamp) {
		  try {
		    return new Date(timestamp).toLocaleString();
		  } catch {
		    return "";
		  }
		}
		function revisionTag(revision, versions) {
		  const match = versions.find((entry) => entry.revision === revision);
		  return match && match.version > 0 ? `v${match.version}` : `rev ${shortRevision(revision)}`;
		}
		function AgentNotesSurface(props) {
		  const { t } = props;
		  const notes = [...props.notes].sort(
		    (left, right) => right.createdAt - left.createdAt || right.id.localeCompare(left.id)
		  );
		  const byId = new Map(props.comments.map((comment) => [comment.id, comment]));
		  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
		    ReviewPanel,
		    {
		      t,
		      surface: "notes",
		      title: t("notes.title"),
		      count: notes.length > 0 ? String(notes.length) : void 0,
		      onClose: props.onClose,
		      children: [
		        props.offline ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dp-offline-note", role: "status", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Icon, { name: "offline", size: 13 }),
		          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("notes.offline") }),
		          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dp-link-btn", onClick: props.onRetry, children: t("notes.retry") })
		        ] }) : null,
		        props.loading && notes.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dp-notes-loading", role: "status", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dp-spinner", "aria-hidden": "true" }),
		          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("notes.loading") })
		        ] }) : notes.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "dp-empty-hint", children: t("notes.empty") }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("ul", { className: "dp-notes", "data-dp-notes": "", children: notes.map((note) => {
		          const isCurrent = note.revision === props.currentRevision;
		          const latest = note.id === props.latestId;
		          const resolved = (note.resolvedCommentIds ?? []).map((id) => byId.get(id)?.selector ?? id);
		          return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
		            "li",
		            {
		              className: `dp-agent-note${isCurrent ? " is-current" : ""}${latest ? " is-latest" : ""}`,
		              "data-note-id": note.id,
		              "data-current-revision": isCurrent ? "true" : "false",
		              "data-dp-agent-note": "",
		              children: [
		                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dp-agent-note-head", children: [
		                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dp-chip dp-chip-revision", title: t("notes.revision", { revision: note.revision }), children: revisionTag(note.revision, props.versions) }),
		                  !isCurrent ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dp-agent-note-old", children: t("notes.revision", { revision: shortRevision(note.revision) }) }) : null,
		                  latest ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dp-chip dp-chip-latest", children: t("notes.latest") }) : null,
		                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("time", { className: "dp-agent-note-time", dateTime: new Date(note.createdAt).toISOString(), children: timeLabel(note.createdAt) })
		                ] }),
		                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "dp-agent-note-text", children: note.text }),
		                resolved.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("p", { className: "dp-agent-note-resolved", children: [
		                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Icon, { name: "check", size: 12 }),
		                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("notes.resolved", { count: resolved.length }) }),
		                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("code", { children: resolved.join(", ").slice(0, 160) })
		                ] }) : null
		              ]
		            },
		            note.id
		          );
		        }) })
		      ]
		    }
		  );
		}

		// src/client/keyboard.ts
		var SHORTCUTS = {
		  r: "toggle-review",
		  c: "comments",
		  v: "versions",
		  n: "notes",
		  p: "tool:point",
		  b: "tool:box",
		  a: "tool:arrow",
		  f: "tool:freehand",
		  s: "screenshot"
		};
		function isTypingTarget(target) {
		  if (typeof target !== "object" || target === null) return false;
		  const element = target;
		  const tag = typeof element.tagName === "string" ? element.tagName.toUpperCase() : "";
		  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
		  if (element.isContentEditable === true) return true;
		  if (typeof element.getAttribute === "function") {
		    const editable = element.getAttribute("contenteditable");
		    if (editable !== null && editable !== "false") return true;
		  }
		  return false;
		}
		function shortcutAction(input) {
		  if (input.ctrlKey === true || input.metaKey === true || input.altKey === true) return null;
		  if (input.repeat === true) return null;
		  const typing = isTypingTarget(input.target);
		  if (input.key === "Escape") return typing ? null : "escape";
		  if (input.key === "?" || input.key === "/") return null;
		  if (input.key.length !== 1) return null;
		  if (typing) return null;
		  return SHORTCUTS[input.key.toLowerCase()] ?? null;
		}
		var SHORTCUT_HINTS = {
		  review: "R",
		  comments: "C",
		  versions: "V",
		  notes: "N",
		  point: "P",
		  box: "B",
		  arrow: "A",
		  freehand: "F",
		  screenshot: "S"
		};

		// src/client/components/AnnotationDock.tsx
		var import_jsx_runtime4 = require("react/jsx-runtime");
		var TOOLS = [
		  { id: "point", icon: "annotate", labelKey: "dock.point", hintKey: "dock.hint.point", shortcut: SHORTCUT_HINTS.point },
		  { id: "box", icon: "box", labelKey: "dock.box", hintKey: "dock.hint.box", shortcut: SHORTCUT_HINTS.box },
		  { id: "arrow", icon: "arrow", labelKey: "dock.arrow", hintKey: "dock.hint.arrow", shortcut: SHORTCUT_HINTS.arrow },
		  { id: "freehand", icon: "freehand", labelKey: "dock.freehand", hintKey: "dock.hint.freehand", shortcut: SHORTCUT_HINTS.freehand }
		];
		function AnnotationDock(props) {
		  const { t, tool } = props;
		  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
		    "div",
		    {
		      className: "dp-dock",
		      role: "toolbar",
		      "aria-label": t("dock.label"),
		      "data-dp-dock": "",
		      "data-tool": tool,
		      children: [
		        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "dp-dock-group", role: "group", "aria-label": t("dock.label"), children: TOOLS.map((spec) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
		          "button",
		          {
		            type: "button",
		            className: `dp-dock-btn${tool === spec.id ? " is-active" : ""}`,
		            "data-dp-tool": spec.id,
		            "aria-pressed": tool === spec.id,
		            "aria-label": t(spec.labelKey),
		            "aria-keyshortcuts": spec.shortcut,
		            title: `${t(spec.labelKey)} (${spec.shortcut}) \u2014 ${t(spec.hintKey)}`,
		            disabled: !props.canDraw,
		            onClick: () => props.onTool(spec.id),
		            children: [
		              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(Icon, { name: spec.icon, size: 15 }),
		              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dp-dock-label", children: t(spec.labelKey) })
		            ]
		          },
		          spec.id
		        )) }),
		        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dp-dock-sep", "aria-hidden": "true" }),
		        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
		          "button",
		          {
		            type: "button",
		            className: "dp-dock-btn dp-dock-icon",
		            "data-dp-action": "undo-shape",
		            "aria-label": t("dock.undo"),
		            title: t("dock.undo"),
		            disabled: !props.canDraw || props.shapeCount === 0,
		            onClick: props.onUndo,
		            children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(Icon, { name: "undo", size: 15 })
		          }
		        ),
		        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
		          "button",
		          {
		            type: "button",
		            className: "dp-dock-btn dp-dock-screenshot",
		            "data-dp-tool": "screenshot",
		            "aria-label": t("dock.screenshot"),
		            "aria-keyshortcuts": SHORTCUT_HINTS.screenshot,
		            title: `${t("dock.screenshot")} (${SHORTCUT_HINTS.screenshot})`,
		            disabled: props.screenshotDisabled || !props.canDraw,
		            onClick: props.onScreenshot,
		            children: [
		              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(Icon, { name: "camera", size: 15 }),
		              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dp-dock-label", children: t("dock.screenshotShort") })
		            ]
		          }
		        )
		      ]
		    }
		  );
		}

		// src/client/components/AnnotationOverlay.tsx
		var import_react6 = require("react");
		var import_jsx_runtime5 = require("react/jsx-runtime");
		function arrowHead(shape, color) {
		  const angle = Math.atan2(shape.to.y - shape.from.y, shape.to.x - shape.from.x);
		  const size = Math.max(8, Math.min(16, Math.hypot(shape.to.x - shape.from.x, shape.to.y - shape.from.y) * 0.35));
		  const left = { x: shape.to.x + Math.cos(angle + Math.PI * 0.82) * size, y: shape.to.y + Math.sin(angle + Math.PI * 0.82) * size };
		  const right = { x: shape.to.x + Math.cos(angle - Math.PI * 0.82) * size, y: shape.to.y + Math.sin(angle - Math.PI * 0.82) * size };
		  return `${shape.to.x},${shape.to.y} ${left.x},${left.y} ${right.x},${right.y}`;
		}
		function ShapePath({ shape, preview = false }) {
		  const color = shapeColor(shape);
		  const opacity = preview ? 0.72 : 1;
		  const strokeWidth = preview ? 2 : 2.4;
		  switch (shape.kind) {
		    case "box":
		      return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
		        "rect",
		        {
		          className: "dp-shape dp-shape-box",
		          "data-shape": "box",
		          x: shape.rect.x,
		          y: shape.rect.y,
		          width: shape.rect.w,
		          height: shape.rect.h,
		          rx: 3,
		          fill: color,
		          fillOpacity: 0.12 * opacity,
		          stroke: color,
		          strokeWidth,
		          strokeDasharray: preview ? "5 3" : void 0,
		          vectorEffect: "non-scaling-stroke"
		        }
		      );
		    case "arrow":
		      return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("g", { className: "dp-shape dp-shape-arrow", "data-shape": "arrow", opacity, children: [
		        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
		          "line",
		          {
		            x1: shape.from.x,
		            y1: shape.from.y,
		            x2: shape.to.x,
		            y2: shape.to.y,
		            stroke: color,
		            strokeWidth,
		            strokeLinecap: "round",
		            vectorEffect: "non-scaling-stroke"
		          }
		        ),
		        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("polygon", { points: arrowHead(shape, color), fill: color })
		      ] });
		    case "freehand":
		      return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
		        "polyline",
		        {
		          className: "dp-shape dp-shape-freehand",
		          "data-shape": "freehand",
		          points: shape.points.map((point) => `${point.x},${point.y}`).join(" "),
		          fill: "none",
		          stroke: color,
		          strokeWidth,
		          strokeLinecap: "round",
		          strokeLinejoin: "round",
		          opacity,
		          vectorEffect: "non-scaling-stroke"
		        }
		      );
		  }
		}
		function buildShape(drawing) {
		  switch (drawing.tool) {
		    case "box":
		      return makeBox(drawing.start, drawing.current);
		    case "arrow":
		      return makeArrow(drawing.start, drawing.current);
		    case "freehand":
		      return makeFreehand(drawing.points);
		  }
		}
		function AnnotationOverlay(props) {
		  const { viewport, tool } = props;
		  const layerRef = (0, import_react6.useRef)(null);
		  const drawingRef = (0, import_react6.useRef)(null);
		  const [preview, setPreview] = (0, import_react6.useState)(null);
		  const interactive = tool !== null;
		  const pointOf = (event) => {
		    const layer = layerRef.current;
		    if (!layer) return null;
		    const rect = layer.getBoundingClientRect();
		    return pointFromClient(event.clientX, event.clientY, rect, viewport);
		  };
		  const onPointerDown = (event) => {
		    if (!interactive || tool === null) return;
		    if (event.button !== void 0 && event.button !== 0) return;
		    const point = pointOf(event);
		    if (!point) return;
		    event.preventDefault();
		    event.stopPropagation();
		    try {
		      event.currentTarget.setPointerCapture?.(event.pointerId);
		    } catch {
		    }
		    drawingRef.current = { tool, start: point, current: point, points: [point] };
		    setPreview(buildShape(drawingRef.current));
		  };
		  const onPointerMove = (event) => {
		    const drawing = drawingRef.current;
		    if (!drawing) return;
		    const point = pointOf(event);
		    if (!point) return;
		    event.preventDefault();
		    drawing.current = point;
		    if (drawing.tool === "freehand") {
		      const last = drawing.points[drawing.points.length - 1];
		      if (!last || Math.hypot(point.x - last.x, point.y - last.y) >= 2) {
		        if (drawing.points.length < 500) drawing.points.push(point);
		      }
		    }
		    const next = buildShape(drawing);
		    setPreview(next === null ? null : clampShape(next, viewport));
		  };
		  const finish = (commit) => {
		    const drawing = drawingRef.current;
		    drawingRef.current = null;
		    setPreview(null);
		    if (!drawing || !commit) return;
		    const shape = buildShape(drawing);
		    if (!shape || !isDrawableShape(shape)) return;
		    if (props.maxShapes !== void 0 && props.shapes.length >= props.maxShapes) return;
		    props.onAddShape(clampShape(shape, viewport));
		  };
		  const onPointerUp = (event) => {
		    if (!drawingRef.current) return;
		    event.preventDefault();
		    event.stopPropagation();
		    try {
		      event.currentTarget.releasePointerCapture?.(event.pointerId);
		    } catch {
		    }
		    finish(true);
		  };
		  const onPointerCancel = () => {
		    finish(false);
		  };
		  const hasContent = props.shapes.length > 0 || props.anchorRect !== void 0 || preview !== null;
		  if (!hasContent && !interactive) return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_jsx_runtime5.Fragment, {});
		  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
		    "div",
		    {
		      ref: layerRef,
		      className: `dp-shape-layer${interactive ? " is-drawing" : ""}${tool !== null ? ` is-tool-${tool}` : ""}`,
		      "data-dp-shape-layer": "",
		      "data-tool": tool ?? void 0,
		      onPointerDown,
		      onPointerMove,
		      onPointerUp,
		      onPointerCancel,
		      children: /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
		        "svg",
		        {
		          className: "dp-shape-svg",
		          viewBox: `0 0 ${viewport.width} ${viewport.height}`,
		          preserveAspectRatio: "none",
		          "aria-hidden": "true",
		          focusable: "false",
		          children: [
		            props.anchorRect !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("g", { className: "dp-shape-anchor", "data-dp-anchor": "", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
		                "rect",
		                {
		                  x: props.anchorRect.x,
		                  y: props.anchorRect.y,
		                  width: props.anchorRect.w,
		                  height: props.anchorRect.h,
		                  rx: 3,
		                  fill: "rgba(91, 141, 239, 0.14)",
		                  stroke: "#5b8def",
		                  strokeWidth: 2,
		                  strokeDasharray: "6 4",
		                  vectorEffect: "non-scaling-stroke"
		                }
		              ),
		              props.anchorLabel !== void 0 && props.anchorLabel.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
		                "text",
		                {
		                  className: "dp-shape-anchor-label",
		                  x: Math.max(4, props.anchorRect.x),
		                  y: props.anchorRect.y > 18 ? props.anchorRect.y - 6 : props.anchorRect.y + props.anchorRect.h + 14,
		                  fontSize: 11,
		                  fill: "#5b8def",
		                  children: props.anchorLabel.length > 48 ? `${props.anchorLabel.slice(0, 47)}\u2026` : props.anchorLabel
		                }
		              ) : null
		            ] }) : null,
		            props.shapes.map((shape, index) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ShapePath, { shape }, `${index}-${shape.kind}`)),
		            preview !== null ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ShapePath, { shape: preview, preview: true }) : null
		          ]
		        }
		      )
		    }
		  );
		}

		// src/client/components/CommentSheet.tsx
		var import_react9 = require("react");

		// src/client/components/CommentCard.tsx
		var import_react8 = require("react");

		// src/client/components/EvidencePreview.tsx
		var import_react7 = require("react");

		// src/client/evidence.ts
		var LIGHT = {
		  background: "#f6f7fb",
		  grid: "rgba(27, 29, 34, 0.06)",
		  border: "rgba(27, 29, 34, 0.18)",
		  text: "#1b1d22",
		  textMuted: "#5b616e",
		  band: "rgba(255, 255, 255, 0.86)",
		  element: "#5b8def",
		  elementFill: "rgba(91, 141, 239, 0.14)"
		};
		var DARK = {
		  background: "#15171c",
		  grid: "rgba(255, 255, 255, 0.06)",
		  border: "rgba(255, 255, 255, 0.2)",
		  text: "#f4f5f7",
		  textMuted: "#b6bcc8",
		  band: "rgba(21, 23, 28, 0.86)",
		  element: "#7da2ff",
		  elementFill: "rgba(125, 162, 255, 0.16)"
		};
		var HEADER_H = 44;
		var FOOTER_H = 28;
		var GRID_STEP = 40;
		function xmlEscape(value) {
		  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
		}
		function truncate(value, max) {
		  return value.length > max ? `${value.slice(0, Math.max(0, max - 1))}\u2026` : value;
		}
		function number(value) {
		  return Number.isFinite(value) ? String(Math.round(value * 10) / 10) : "0";
		}
		function arrowHead2(shape, color) {
		  const angle = Math.atan2(shape.to.y - shape.from.y, shape.to.x - shape.from.x);
		  const size = Math.max(8, Math.min(16, Math.hypot(shape.to.x - shape.from.x, shape.to.y - shape.from.y) * 0.35));
		  const left = { x: shape.to.x + Math.cos(angle + Math.PI * 0.82) * size, y: shape.to.y + Math.sin(angle + Math.PI * 0.82) * size };
		  const right = { x: shape.to.x + Math.cos(angle - Math.PI * 0.82) * size, y: shape.to.y + Math.sin(angle - Math.PI * 0.82) * size };
		  return `<polygon points="${number(shape.to.x)},${number(shape.to.y)} ${number(left.x)},${number(left.y)} ${number(right.x)},${number(right.y)}" fill="${xmlEscape(color)}"/>`;
		}
		function buildAnnotatedSvg(input) {
		  const width = Math.max(1, Math.round(input.width));
		  const height = Math.max(1, Math.round(input.height));
		  const palette = input.scheme === "dark" ? DARK : LIGHT;
		  const title = input.title?.trim() ?? "";
		  const subtitle = input.subtitle?.trim() ?? "";
		  const footer = input.footer?.trim() ?? `DSH Design Preview \xB7 ${width}\xD7${height}`;
		  const parts = [];
		  parts.push(
		    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${xmlEscape(title || "Annotated evidence")}">`
		  );
		  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${palette.background}"/>`);
		  if (width >= 160 && height >= 120) {
		    for (let x = GRID_STEP; x < width; x += GRID_STEP) {
		      parts.push(`<line x1="${x}" y1="${HEADER_H}" x2="${x}" y2="${height - FOOTER_H}" stroke="${palette.grid}" stroke-width="1"/>`);
		    }
		    for (let y = HEADER_H + GRID_STEP; y < height - FOOTER_H; y += GRID_STEP) {
		      parts.push(`<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="${palette.grid}" stroke-width="1"/>`);
		    }
		  }
		  if (input.anchorRect) {
		    const rect = input.anchorRect;
		    parts.push(
		      `<rect x="${number(rect.x)}" y="${number(rect.y)}" width="${number(rect.w)}" height="${number(rect.h)}" rx="3" fill="${palette.elementFill}" stroke="${palette.element}" stroke-width="2" stroke-dasharray="6 4"/>`
		    );
		    if (input.elementLabel) {
		      const label = truncate(input.elementLabel, 72);
		      const top = rect.y > 28 ? rect.y - 8 : rect.y + rect.h + 18;
		      const left = Math.max(8, Math.min(width - 12, rect.x));
		      parts.push(
		        `<text x="${number(left)}" y="${number(top)}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" fill="${palette.element}" text-anchor="start">${xmlEscape(label)}</text>`
		      );
		    }
		  }
		  for (const shape of input.shapes) {
		    const color = shapeColor(shape) || SHAPE_COLOR;
		    switch (shape.kind) {
		      case "box":
		        parts.push(
		          `<rect x="${number(shape.rect.x)}" y="${number(shape.rect.y)}" width="${number(shape.rect.w)}" height="${number(shape.rect.h)}" rx="3" fill="${xmlEscape(color)}" fill-opacity="0.12" stroke="${xmlEscape(color)}" stroke-width="2.5"/>`
		        );
		        break;
		      case "arrow":
		        parts.push(
		          `<line x1="${number(shape.from.x)}" y1="${number(shape.from.y)}" x2="${number(shape.to.x)}" y2="${number(shape.to.y)}" stroke="${xmlEscape(color)}" stroke-width="2.5" stroke-linecap="round"/>`
		        );
		        parts.push(arrowHead2(shape, color));
		        break;
		      case "freehand": {
		        const points = shape.points.map((point) => `${number(point.x)},${number(point.y)}`).join(" ");
		        if (points.length > 0) {
		          parts.push(
		            `<polyline points="${points}" fill="none" stroke="${xmlEscape(color)}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`
		          );
		        }
		        break;
		      }
		    }
		  }
		  parts.push(
		    `<rect x="0" y="0" width="${width}" height="${HEADER_H}" fill="${palette.band}"/>`,
		    `<line x1="0" y1="${HEADER_H}" x2="${width}" y2="${HEADER_H}" stroke="${palette.border}" stroke-width="1"/>`
		  );
		  if (title) {
		    parts.push(
		      `<text x="14" y="27" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="14" font-weight="600" fill="${palette.text}">${xmlEscape(truncate(title, Math.max(12, Math.floor(width / 9))))}</text>`
		    );
		  }
		  if (subtitle) {
		    parts.push(
		      `<text x="${width - 14}" y="27" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" fill="${palette.textMuted}" text-anchor="end">${xmlEscape(truncate(subtitle, 48))}</text>`
		    );
		  }
		  parts.push(
		    `<rect x="0" y="${height - FOOTER_H}" width="${width}" height="${FOOTER_H}" fill="${palette.band}"/>`,
		    `<line x1="0" y1="${height - FOOTER_H}" x2="${width}" y2="${height - FOOTER_H}" stroke="${palette.border}" stroke-width="1"/>`,
		    `<text x="${width / 2}" y="${height - 10}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="10" fill="${palette.textMuted}" text-anchor="middle">${xmlEscape(truncate(footer, 96))}</text>`
		  );
		  parts.push(`</svg>`);
		  return parts.join("");
		}
		function svgDataUrl(svg) {
		  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
		}
		function downloadDataUrl(filename, href) {
		  if (typeof document === "undefined" || !document.body) return false;
		  try {
		    const link = document.createElement("a");
		    link.href = href;
		    link.download = filename;
		    link.rel = "noopener";
		    link.style.display = "none";
		    document.body.appendChild(link);
		    link.click();
		    link.remove();
		    return true;
		  } catch {
		    return false;
		  }
		}
		function downloadSvgEvidence(filename, svg) {
		  return downloadDataUrl(filename, svgDataUrl(svg));
		}
		function loadImage(src) {
		  return new Promise((resolve, reject) => {
		    if (typeof Image === "undefined") {
		      reject(new Error("Image is unavailable"));
		      return;
		    }
		    const image = new Image();
		    image.onload = () => resolve(image);
		    image.onerror = () => reject(new Error("Could not rasterize the evidence SVG"));
		    image.src = src;
		  });
		}
		async function renderAnnotatedPng(svg, width, height) {
		  if (typeof document === "undefined" || typeof HTMLCanvasElement === "undefined") return null;
		  try {
		    const image = await loadImage(svgDataUrl(svg));
		    const canvas = document.createElement("canvas");
		    canvas.width = Math.max(1, Math.round(width));
		    canvas.height = Math.max(1, Math.round(height));
		    const context = canvas.getContext("2d");
		    if (!context) return null;
		    context.drawImage(image, 0, 0, canvas.width, canvas.height);
		    return canvas.toDataURL("image/png");
		  } catch {
		    return null;
		  }
		}
		async function downloadPngEvidence(filename, svg, width, height) {
		  const png = await renderAnnotatedPng(svg, width, height);
		  if (!png) return false;
		  return downloadDataUrl(filename, png);
		}
		async function copyEvidenceImage(svg, width, height) {
		  if (typeof navigator === "undefined" || typeof navigator.clipboard === "undefined") return false;
		  if (typeof ClipboardItem === "undefined" || typeof navigator.clipboard.write !== "function") return false;
		  const png = await renderAnnotatedPng(svg, width, height);
		  if (!png) return false;
		  try {
		    const response = await fetch(png);
		    const blob = await response.blob();
		    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
		    return true;
		  } catch {
		    return false;
		  }
		}
		function evidenceFileStem(title) {
		  const stem = title.replace(/\.design\.html?$/i, "").replace(/[/\\?#%:]+/g, "-").replace(/\s+/g, "-").replace(/[^\w.-]+/g, "").replace(/-+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
		  return stem.length > 0 ? stem : "design-evidence";
		}

		// src/client/components/EvidencePreview.tsx
		var import_jsx_runtime6 = require("react/jsx-runtime");
		function evidenceDocumentFor(comment, options) {
		  const { t, title, scheme } = options;
		  const view = comment.view;
		  let width;
		  let height;
		  let subtitle;
		  if (view !== void 0) {
		    width = view.width;
		    height = view.height;
		    subtitle = describeCommentView(t, view);
		  } else {
		    const rect = comment.anchorRect;
		    width = Math.max(320, rect ? rect.x + rect.w + 24 : 320);
		    height = Math.max(240, rect ? rect.y + rect.h + 24 : 240);
		    subtitle = t("evidence.meta", { viewport: `${width}\xD7${height}`, theme: t(`theme.${scheme}`) });
		  }
		  const isElement = comment.anchorKind !== "viewport" && comment.selector !== "body";
		  const name = comment.snapshot.accessibleName || comment.snapshot.text;
		  const elementLabel = isElement ? `${t("evidence.element", { selector: comment.selector })}${name ? ` \xB7 "${name}"` : ""}` : void 0;
		  const svg = buildAnnotatedSvg({
		    width,
		    height,
		    shapes: comment.shapes ?? [],
		    ...comment.anchorRect === void 0 ? {} : { anchorRect: comment.anchorRect },
		    scheme: view?.scheme ?? scheme,
		    title,
		    subtitle,
		    ...elementLabel === void 0 ? {} : { elementLabel },
		    footer: t("evidence.footer")
		  });
		  return { svg, width, height, title, subtitle };
		}
		function renderableImage(image) {
		  if (!image) return void 0;
		  return /^(https?:|data:image\/|blob:|\/)/i.test(image) ? image : void 0;
		}
		function EvidenceThumb({ t, comment, title, scheme, onOpen }) {
		  const hostImage = renderableImage(comment.image);
		  const evidence = hasEvidence(comment);
		  const document2 = (0, import_react7.useMemo)(
		    () => evidence ? evidenceDocumentFor(comment, { t, title, scheme }) : void 0,
		    [comment, t, title, scheme, evidence]
		  );
		  if (!evidence && hostImage === void 0) return null;
		  const src = hostImage ?? (document2 ? svgDataUrl(document2.svg) : void 0);
		  if (src === void 0) return null;
		  const shapeCount = comment.shapes?.length ?? 0;
		  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
		    "button",
		    {
		      type: "button",
		      className: "dp-evidence-thumb",
		      "data-dp-evidence": "",
		      "aria-label": t("shape.evidenceOpen"),
		      title: t("shape.evidence"),
		      onClick: () => onOpen(comment),
		      children: [
		        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("img", { src, alt: "", loading: "lazy" }),
		        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { className: "dp-evidence-thumb-label", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Icon, { name: "image", size: 11 }),
		          shapeCount > 0 ? t("shape.count", { count: shapeCount }) : t("shape.evidence")
		        ] })
		      ]
		    }
		  );
		}
		function EvidencePreview({ t, document: document2, comment, onClose, onToast }) {
		  const [busy, setBusy] = (0, import_react7.useState)(null);
		  const [message, setMessage] = (0, import_react7.useState)(null);
		  const closeRef = (0, import_react7.useRef)(null);
		  const hostImage = renderableImage(comment.image);
		  const src = hostImage ?? svgDataUrl(document2.svg);
		  const stem = evidenceFileStem(document2.title || comment.selector);
		  (0, import_react7.useEffect)(() => {
		    const previous = typeof document2 === "undefined" ? null : globalThis.document.activeElement;
		    closeRef.current?.focus();
		    const onKeyDown = (event) => {
		      if (event.key !== "Escape") return;
		      event.preventDefault();
		      event.stopPropagation();
		      onClose();
		    };
		    window.addEventListener("keydown", onKeyDown, true);
		    return () => {
		      window.removeEventListener("keydown", onKeyDown, true);
		      previous?.focus?.();
		    };
		  }, [onClose]);
		  const downloadSvg = () => {
		    const name = `${stem}-annotated.svg`;
		    if (downloadSvgEvidence(name, document2.svg)) {
		      setMessage(null);
		      onToast?.(t("evidence.downloaded", { name }));
		    } else {
		      setMessage(t("evidence.copyFailed"));
		    }
		  };
		  const downloadPng = async () => {
		    if (busy !== null) return;
		    setBusy("png");
		    try {
		      const name = `${stem}-annotated.png`;
		      const ok = await downloadPngEvidence(name, document2.svg, document2.width, document2.height);
		      if (ok) {
		        setMessage(null);
		        onToast?.(t("evidence.downloaded", { name }));
		      } else {
		        setMessage(t("evidence.pngUnavailable"));
		      }
		    } finally {
		      setBusy(null);
		    }
		  };
		  const copyImage = async () => {
		    if (busy !== null) return;
		    setBusy("copy");
		    try {
		      const ok = await copyEvidenceImage(document2.svg, document2.width, document2.height);
		      if (ok) {
		        setMessage(null);
		        onToast?.(t("evidence.copied"));
		      } else {
		        setMessage(t("evidence.copyFailed"));
		      }
		    } finally {
		      setBusy(null);
		    }
		  };
		  const isElement = comment.anchorKind !== "viewport" && comment.selector !== "body";
		  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
		    "div",
		    {
		      className: "dp-evidence-backdrop",
		      "data-dp-evidence-backdrop": true,
		      onMouseDown: (event) => {
		        if (event.target === event.currentTarget) onClose();
		      },
		      children: /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
		        "div",
		        {
		          className: "dp-evidence-dialog",
		          role: "dialog",
		          "aria-modal": "true",
		          "aria-label": t("evidence.title"),
		          "data-dp-evidence-dialog": true,
		          children: [
		            /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("header", { className: "dp-evidence-head", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { className: "dp-evidence-title", children: [
		                /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Icon, { name: "camera", size: 15 }),
		                t("evidence.title")
		              ] }),
		              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
		                "button",
		                {
		                  type: "button",
		                  ref: closeRef,
		                  className: "dp-icon-btn",
		                  "aria-label": t("evidence.close"),
		                  onClick: onClose,
		                  children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Icon, { name: "close", size: 14 })
		                }
		              )
		            ] }),
		            /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dp-evidence-body", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("img", { className: "dp-evidence-image", "data-dp-evidence-image": true, src, alt: t("evidence.previewLabel") }),
		              /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("p", { className: "dp-evidence-meta", children: [
		                document2.subtitle,
		                isElement ? ` \xB7 ${t("evidence.element", { selector: comment.selector })}` : ` \xB7 ${t("comments.viewport")}`
		              ] }),
		              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "dp-evidence-note", children: t("evidence.note") }),
		              message !== null ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "dp-evidence-message", role: "status", children: message }) : null
		            ] }),
		            /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("footer", { className: "dp-evidence-foot", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("button", { type: "button", className: "dp-secondary dp-evidence-download-svg", onClick: downloadSvg, children: [
		                /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Icon, { name: "download", size: 13 }),
		                t("evidence.downloadSvg")
		              ] }),
		              /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
		                "button",
		                {
		                  type: "button",
		                  className: "dp-secondary dp-evidence-download-png",
		                  disabled: busy !== null,
		                  onClick: () => void downloadPng(),
		                  children: [
		                    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Icon, { name: "download", size: 13 }),
		                    t("evidence.downloadPng")
		                  ]
		                }
		              ),
		              /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
		                "button",
		                {
		                  type: "button",
		                  className: "dp-secondary dp-evidence-copy",
		                  disabled: busy !== null,
		                  onClick: () => void copyImage(),
		                  children: [
		                    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Icon, { name: "copy", size: 13 }),
		                    t("evidence.copy")
		                  ]
		                }
		              ),
		              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dp-evidence-spacer" }),
		              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", className: "dp-secondary dp-evidence-close", onClick: onClose, children: t("evidence.close") })
		            ] })
		          ]
		        }
		      )
		    }
		  );
		}

		// src/client/components/CommentCard.tsx
		var import_jsx_runtime7 = require("react/jsx-runtime");
		function formatCommentTime(timestamp) {
		  try {
		    return new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
		  } catch {
		    return "";
		  }
		}
		function CommentCard(props) {
		  const { t, comment } = props;
		  const [replyText, setReplyText] = (0, import_react8.useState)("");
		  const [replyBusy, setReplyBusy] = (0, import_react8.useState)(false);
		  const [resolveMode, setResolveMode] = (0, import_react8.useState)(null);
		  const [resolveNote, setResolveNote] = (0, import_react8.useState)("");
		  const [resolveBusy, setResolveBusy] = (0, import_react8.useState)(false);
		  const resolveRef = (0, import_react8.useRef)(null);
		  (0, import_react8.useEffect)(() => {
		    if (resolveMode !== null) resolveRef.current?.focus();
		  }, [resolveMode]);
		  const resolved = comment.resolved === true;
		  const thread = comment.thread ?? [];
		  const agentReplies = thread.filter((reply) => reply.author === "agent").length;
		  const shapes = comment.shapes ?? [];
		  const evidence = hasEvidence(comment);
		  const hostImage = renderableImage(comment.image);
		  const showEvidence = evidence || hostImage !== void 0;
		  const viewportAnchor = comment.anchorKind === "viewport" || comment.anchorKind === void 0 && comment.selector === "body" && comment.snapshot.text === "" && shapes.length > 0;
		  const attachment = comment.image && hostImage === void 0 ? comment.image : void 0;
		  const submitReply = async (event) => {
		    event.preventDefault();
		    const text = replyText.trim();
		    if (text.length === 0 || replyBusy) return;
		    setReplyBusy(true);
		    try {
		      const ok = await props.onReply(comment.id, text);
		      if (ok) setReplyText("");
		    } finally {
		      setReplyBusy(false);
		    }
		  };
		  const submitResolve = async (event) => {
		    event.preventDefault();
		    if (resolveMode === null || resolveBusy) return;
		    setResolveBusy(true);
		    try {
		      const ok = await props.onResolve(comment.id, resolveNote, resolveMode === "reopen");
		      if (ok) {
		        setResolveMode(null);
		        setResolveNote("");
		      }
		    } finally {
		      setResolveBusy(false);
		    }
		  };
		  const who = comment.resolvedBy === "agent" ? t("thread.agent") : t("thread.user");
		  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
		    "li",
		    {
		      className: `dp-comment${props.active ? " is-active" : ""}${props.stale ? " is-stale" : ""}${resolved ? " is-resolved" : ""}`,
		      "data-comment-id": comment.id,
		      "data-dp-comment": "",
		      "data-resolved": resolved ? "true" : "false",
		      children: [
		        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
		          "button",
		          {
		            type: "button",
		            className: "dp-comment-index",
		            title: t("comments.locate"),
		            "aria-label": t("comments.locate"),
		            disabled: !props.canLocate,
		            onClick: () => props.onLocate(comment.id),
		            children: props.index + 1
		          }
		        ),
		        /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "dp-comment-main", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "dp-comment-meta", children: [
		            viewportAnchor ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "dp-comment-text", children: t("comments.viewport") }) : /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(import_jsx_runtime7.Fragment, { children: [
		              /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("code", { children: comment.selector }),
		              comment.snapshot.text.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "dp-comment-text", children: comment.snapshot.text }) : null
		            ] }),
		            resolved ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { className: "dp-chip dp-chip-resolved", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(Icon, { name: "check", size: 10 }),
		              t("resolve.statusResolved")
		            ] }) : null,
		            agentReplies > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { className: "dp-chip dp-chip-agent", title: t("comments.agentReply"), children: [
		              /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(Icon, { name: "reply", size: 10 }),
		              t("comments.agentReply")
		            ] }) : null
		          ] }),
		          comment.view ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "dp-comment-text", children: describeCommentView(t, comment.view) }) : null,
		          shapes.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "dp-shape-summary", "data-dp-shapes": shapes.length, children: describeShapes(t, shapes) }) : null,
		          showEvidence ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
		            EvidenceThumb,
		            {
		              t,
		              comment,
		              title: props.title,
		              scheme: props.scheme,
		              onOpen: props.onEvidence
		            }
		          ) : null,
		          attachment !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("p", { className: "dp-comment-text dp-comment-attachment", children: [
		            t("comments.image"),
		            ": ",
		            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("code", { children: attachment })
		          ] }) : null,
		          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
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
		          props.stale ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "dp-stale", children: t("comments.stale") }) : null,
		          resolved ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("p", { className: "dp-resolved-info", "data-dp-resolved": "", children: [
		            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(Icon, { name: "check", size: 12 }),
		            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { children: t("resolve.resolvedBy", { who }) }),
		            comment.resolvedNote ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "dp-resolved-note", children: t("resolve.note", { note: comment.resolvedNote }) }) : null
		          ] }) : null,
		          thread.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("ul", { className: "dp-thread", "data-dp-thread": "", "aria-label": t("thread.title"), children: thread.map((reply) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("li", { className: "dp-thread-reply", "data-author": reply.author, children: [
		            /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { className: "dp-reply-head", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "dp-reply-author", children: reply.author === "agent" ? t("thread.agent") : t("thread.user") }),
		              /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
		                "time",
		                {
		                  className: "dp-reply-time",
		                  dateTime: new Date(reply.createdAt).toISOString(),
		                  title: new Date(reply.createdAt).toLocaleString(),
		                  children: formatCommentTime(reply.createdAt)
		                }
		              )
		            ] }),
		            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "dp-reply-text", children: reply.text })
		          ] }, reply.id)) }) : null,
		          /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("form", { className: "dp-reply-form", onSubmit: (event) => void submitReply(event), children: [
		            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
		              "input",
		              {
		                className: "dp-reply-input",
		                type: "text",
		                value: replyText,
		                placeholder: t("thread.replyPlaceholder"),
		                "aria-label": t("thread.replyPlaceholder"),
		                maxLength: 8e3,
		                onChange: (event) => setReplyText(event.target.value)
		              }
		            ),
		            /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
		              "button",
		              {
		                type: "submit",
		                className: "dp-secondary dp-reply-send",
		                disabled: replyBusy || replyText.trim().length === 0,
		                "aria-label": t("thread.send"),
		                title: t("thread.send"),
		                children: [
		                  /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(Icon, { name: "reply", size: 12 }),
		                  /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { children: t("thread.reply") })
		                ]
		              }
		            )
		          ] }),
		          resolveMode !== null ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
		            "form",
		            {
		              className: "dp-resolve-form",
		              onSubmit: (event) => void submitResolve(event),
		              onKeyDown: (event) => {
		                if (event.key !== "Escape") return;
		                event.stopPropagation();
		                setResolveMode(null);
		                setResolveNote("");
		              },
		              children: [
		                /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
		                  "input",
		                  {
		                    ref: resolveRef,
		                    className: "dp-resolve-note",
		                    type: "text",
		                    value: resolveNote,
		                    placeholder: t("resolve.notePlaceholder"),
		                    "aria-label": t("resolve.notePlaceholder"),
		                    maxLength: 2e3,
		                    onChange: (event) => setResolveNote(event.target.value)
		                  }
		                ),
		                /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "dp-resolve-actions", children: [
		                  /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
		                    "button",
		                    {
		                      type: "submit",
		                      className: "dp-secondary dp-resolve-confirm",
		                      "data-dp-action": resolveMode === "reopen" ? "confirm-reopen" : "confirm-resolve",
		                      disabled: resolveBusy,
		                      children: resolveMode === "reopen" ? t("resolve.reopenConfirm") : t("resolve.confirm")
		                    }
		                  ),
		                  /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
		                    "button",
		                    {
		                      type: "button",
		                      className: "dp-link-btn dp-resolve-cancel",
		                      onClick: () => {
		                        setResolveMode(null);
		                        setResolveNote("");
		                      },
		                      children: t("resolve.cancel")
		                    }
		                  )
		                ] })
		              ]
		            }
		          ) : null,
		          /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "dp-comment-actions", children: [
		            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("button", { type: "button", className: "dp-link-btn", disabled: !props.canLocate, onClick: () => props.onLocate(comment.id), children: t("comments.locate") }),
		            props.stale ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("button", { type: "button", className: "dp-link-btn", disabled: !props.canLocate, onClick: () => props.onReselect(comment.id), children: t("comments.reselect") }) : null,
		            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "dp-actions-spacer" }),
		            resolved ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
		              "button",
		              {
		                type: "button",
		                className: "dp-link-btn dp-reopen",
		                "data-dp-action": "reopen",
		                onClick: () => setResolveMode((mode) => mode === "reopen" ? null : "reopen"),
		                children: [
		                  /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(Icon, { name: "reopen", size: 11 }),
		                  t("resolve.reopen")
		                ]
		              }
		            ) : /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
		              "button",
		              {
		                type: "button",
		                className: "dp-link-btn dp-resolve",
		                "data-dp-action": "resolve",
		                onClick: () => setResolveMode((mode) => mode === "resolve" ? null : "resolve"),
		                children: [
		                  /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(Icon, { name: "check", size: 11 }),
		                  t("resolve.action")
		                ]
		              }
		            ),
		            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("button", { type: "button", className: "dp-link-btn is-danger", onClick: () => props.onDelete(comment.id), children: t("comments.delete") })
		          ] })
		        ] })
		      ]
		    }
		  );
		}

		// src/client/components/DraftCard.tsx
		var import_jsx_runtime8 = require("react/jsx-runtime");
		function DraftCard(props) {
		  const { t, comment, anchor } = props;
		  const viewportAnchor = anchor === "viewport" || comment.selector === VIEWPORT_SELECTOR;
		  const shapes = comment.shapes ?? [];
		  const evidence = hasEvidence(comment);
		  return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(
		    "li",
		    {
		      className: `dp-comment dp-draft is-draft${props.active ? " is-active" : ""}`,
		      "data-comment-id": comment.id,
		      "data-dp-draft": "",
		      children: [
		        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
		          "button",
		          {
		            type: "button",
		            className: "dp-comment-index",
		            title: t("comments.locate"),
		            "aria-label": t("comments.locate"),
		            disabled: !props.canLocate,
		            onClick: () => props.onLocate(comment.id),
		            children: props.index + 1
		          }
		        ),
		        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dp-comment-main", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dp-comment-meta", children: [
		            viewportAnchor ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dp-comment-text", children: t("comments.viewport") }) : /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(import_jsx_runtime8.Fragment, { children: [
		              /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("code", { children: comment.selector }),
		              comment.snapshot.text.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dp-comment-text", children: comment.snapshot.text }) : null
		            ] }),
		            /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { className: "dp-chip dp-chip-draft", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Icon, { name: "plus", size: 10 }),
		              t("comments.draft")
		            ] })
		          ] }),
		          comment.view ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { className: "dp-comment-text", children: describeCommentView(t, comment.view) }) : null,
		          shapes.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { className: "dp-shape-summary", "data-dp-shapes": shapes.length, children: describeShapes(t, shapes) }) : null,
		          evidence ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
		            EvidenceThumb,
		            {
		              t,
		              comment,
		              title: props.title,
		              scheme: props.scheme,
		              onOpen: props.onEvidence
		            }
		          ) : null,
		          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
		            "textarea",
		            {
		              className: "dp-comment-note",
		              rows: 2,
		              value: comment.note,
		              placeholder: t("comments.placeholder"),
		              "aria-label": t("comments.placeholder"),
		              "data-dp-draft-note": "",
		              onChange: (event) => props.onNote(comment.id, event.target.value)
		            }
		          ),
		          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { className: "dp-draft-hint", children: t("draft.hint") }),
		          /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dp-comment-actions dp-draft-actions", children: [
		            viewportAnchor ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
		              "button",
		              {
		                type: "button",
		                className: "dp-link-btn",
		                "data-dp-action": "pick-element",
		                onClick: props.onPickElement,
		                children: t("draft.pickElement")
		              }
		            ) : null,
		            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
		              "button",
		              {
		                type: "button",
		                className: "dp-link-btn",
		                disabled: !props.canLocate,
		                onClick: () => props.onLocate(comment.id),
		                children: t("comments.locate")
		              }
		            ),
		            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dp-actions-spacer" }),
		            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
		              "button",
		              {
		                type: "button",
		                className: "dp-link-btn is-danger dp-draft-discard",
		                "data-dp-action": "discard-draft",
		                onClick: props.onDiscard,
		                children: t("draft.discard")
		              }
		            ),
		            /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(
		              "button",
		              {
		                type: "button",
		                className: "dp-secondary dp-draft-add",
		                "data-dp-action": "add-draft",
		                onClick: props.onAdd,
		                children: [
		                  /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Icon, { name: "plus", size: 12 }),
		                  t("draft.add")
		                ]
		              }
		            )
		          ] })
		        ] })
		      ]
		    }
		  );
		}

		// src/client/components/CommentSheet.tsx
		var import_jsx_runtime9 = require("react/jsx-runtime");
		function attrSelector(id) {
		  const escaped = typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(id) : id.replace(/["\\\]]/g, "\\$&");
		  return `[data-comment-id="${escaped}"]`;
		}
		function CommentSheet(props) {
		  const { t, comments, archivedComments, resolution, activeId, draft } = props;
		  const [filter, setFilter] = (0, import_react9.useState)("all");
		  const listRef = (0, import_react9.useRef)(null);
		  const openCount = comments.reduce((count, comment) => count + (comment.resolved === true ? 0 : 1), 0);
		  const resolvedCount = comments.length - openCount;
		  const totalCount = comments.length + (draft !== null ? 1 : 0);
		  const sendable = openCount + (draft !== null ? 1 : 0);
		  const importCount = mergeArchivedComments(comments, archivedComments).length - comments.length;
		  const entries2 = comments.map((comment, index) => ({ comment, index })).filter(({ comment }) => filter === "all" ? true : filter === "open" ? comment.resolved !== true : comment.resolved === true);
		  const showDraft = draft !== null && filter !== "resolved";
		  const showList = entries2.length > 0 || showDraft;
		  (0, import_react9.useEffect)(() => {
		    if (!activeId) return;
		    const container = listRef.current?.querySelector(`${attrSelector(activeId)} textarea`);
		    if (!container) return;
		    container.focus();
		    container.closest("li")?.scrollIntoView({ block: "nearest" });
		  }, [activeId]);
		  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
		    ReviewPanel,
		    {
		      t,
		      surface: "comments",
		      title: t("comments.title"),
		      count: totalCount === 1 ? t("comments.countOne") : t("comments.countMany", { count: totalCount }),
		      onClose: props.onClose,
		      footer: /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("footer", { className: "dp-sheet-foot", children: [
		        comments.length > 0 || draft !== null ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("span", { className: "dp-foot-hint", children: [
		          sendable > 0 ? t("comments.sendableCount", { count: sendable }) : t("comments.allResolvedSend"),
		          draft !== null && sendable > 0 ? ` \xB7 ${t("comments.sendDraftHint")}` : ""
		        ] }) : null,
		        comments.length > 0 || draft !== null ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", className: "dp-link-btn", onClick: props.onCopy, children: t("comments.copyMarkdown") }) : null,
		        /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
		          "button",
		          {
		            type: "button",
		            className: "dp-send dp-send-block",
		            disabled: !props.canSend || props.sending,
		            title: t("send.feedbackHint"),
		            onClick: props.onSend,
		            children: [
		              /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(Icon, { name: "send", size: 14 }),
		              /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { children: t("send.action") })
		            ]
		          }
		        )
		      ] }),
		      children: [
		        props.listening ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "dp-agent-waiting-inline", "data-dp-agent-waiting": "", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "dp-pulse-dot", "aria-hidden": "true" }),
		          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { children: t("review.agentWaiting") })
		        ] }) : null,
		        comments.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "dp-filters", role: "group", "aria-label": t("comments.filterLabel"), children: ["all", "open", "resolved"].map((value) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
		          "button",
		          {
		            type: "button",
		            className: `dp-filter${filter === value ? " is-active" : ""}`,
		            "aria-pressed": filter === value,
		            "data-dp-filter": value,
		            onClick: () => setFilter(value),
		            children: value === "all" ? t("comments.filterAll") : value === "open" ? `${t("comments.filterOpen")} (${openCount})` : `${t("comments.filterResolved")} (${resolvedCount})`
		          },
		          value
		        )) }) : null,
		        !showList ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: "dp-empty-hint", children: comments.length === 0 ? t("comments.empty") : filter === "open" ? t("comments.openEmpty") : filter === "resolved" ? t("comments.resolvedEmpty") : t("comments.empty") }) : /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("ul", { className: "dp-comments", ref: listRef, children: [
		          entries2.map(({ comment, index }) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
		            CommentCard,
		            {
		              t,
		              comment,
		              index,
		              active: comment.id === activeId,
		              stale: resolution[comment.id] === false,
		              canLocate: props.canLocate,
		              title: props.title,
		              scheme: props.scheme,
		              onNote: props.onNote,
		              onDelete: props.onDelete,
		              onLocate: props.onLocate,
		              onReselect: props.onReselect,
		              onEvidence: props.onEvidence,
		              onReply: props.onReply,
		              onResolve: props.onResolve
		            },
		            comment.id
		          )),
		          showDraft && draft !== null ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
		            DraftCard,
		            {
		              t,
		              comment: draft.comment,
		              anchor: draft.anchor,
		              index: comments.length,
		              active: draft.comment.id === activeId,
		              canLocate: props.canLocate,
		              title: props.title,
		              scheme: props.scheme,
		              onNote: (_id, note) => props.onDraftNote(note),
		              onLocate: props.onLocate,
		              onAdd: props.onDraftAdd,
		              onDiscard: props.onDraftDiscard,
		              onPickElement: props.onDraftPickElement,
		              onEvidence: props.onEvidence
		            },
		            draft.comment.id
		          ) : null
		        ] }),
		        archivedComments.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("details", { className: "dp-comment-archive", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("summary", { children: t("comments.archive", { count: archivedComments.length }) }),
		          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { children: t("comments.archiveHint") }),
		          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("ul", { children: archivedComments.map((comment, index) => /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("li", { children: [
		            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("code", { children: comment.selector }),
		            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { children: comment.note || t("feedback.noNote") })
		          ] }, `${comment.id}-${index}`)) }),
		          importCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", className: "dp-secondary", onClick: props.onImportArchive, children: t("comments.importArchive", { count: importCount }) }) : null
		        ] }) : null,
		        props.manualExport !== null ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "dp-comment-archive", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { children: t("comments.copyManually") }),
		          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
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
		      ]
		    }
		  );
		}

		// src/client/components/DesignTokens.tsx
		var import_react10 = require("react");
		var import_jsx_runtime10 = require("react/jsx-runtime");
		function fill(template, params) {
		  let text = template;
		  for (const [name, value] of Object.entries(params)) text = text.replaceAll(`{${name}}`, value);
		  return text;
		}
		async function copyToClipboard(text, textarea) {
		  try {
		    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
		      await navigator.clipboard.writeText(text);
		      return true;
		    }
		  } catch {
		  }
		  if (textarea) {
		    try {
		      textarea.focus();
		      textarea.select();
		      if (typeof document.execCommand === "function" && document.execCommand("copy")) return true;
		    } catch {
		    }
		  }
		  return false;
		}
		function DesignTokens(props) {
		  const { tokens, onSet, onApply, onReset, onRefresh, onClose, onImportSettings } = props;
		  const labels = props.labels ?? depthLabels(props.language ?? "zh");
		  const editable = editableTokens(tokens);
		  const tweakList = tweakTokens(tokens);
		  const groups = groupedTokens(editable);
		  const [draft, setDraft] = (0, import_react10.useState)({});
		  const [jsonText, setJsonText] = (0, import_react10.useState)(() => exportTokensJson(tokens));
		  const [jsonDirty, setJsonDirty] = (0, import_react10.useState)(false);
		  const [status, setStatus] = (0, import_react10.useState)(null);
		  const textareaRef = (0, import_react10.useRef)(null);
		  (0, import_react10.useEffect)(() => {
		    if (jsonDirty) return;
		    setJsonText(exportTokensJson(tokens));
		  }, [tokens, jsonDirty]);
		  (0, import_react10.useEffect)(() => {
		    setDraft((previous) => {
		      const keys = Object.keys(previous);
		      if (keys.length === 0) return previous;
		      let changed = false;
		      const next = { ...previous };
		      for (const id of keys) {
		        const token = tokens.find((candidate) => candidate.id === id);
		        if (token === void 0 || String(token.value) === next[id]) {
		          delete next[id];
		          changed = true;
		        }
		      }
		      return changed ? next : previous;
		    });
		  }, [tokens]);
		  const commit = (id, value) => {
		    if (!isSafeTokenValue(value)) {
		      setStatus({ text: labels.statusUnsafeValue, tone: "error" });
		      return;
		    }
		    onSet(id, value);
		    setStatus({ text: labels.statusUpdated, tone: "info" });
		  };
		  const onDraft = (id, value) => {
		    setDraft((previous) => ({ ...previous, [id]: value }));
		    if (value.trim().length === 0) return;
		    const token = tokens.find((candidate) => candidate.id === id);
		    if (token !== void 0 && String(token.value) === value) return;
		    commit(id, value);
		  };
		  const exportJson = () => {
		    setJsonText(exportTokensJson(tokens));
		    setJsonDirty(false);
		    setStatus({ text: labels.statusRefreshed, tone: "info" });
		  };
		  const applyJson = () => {
		    const parsed = parseDesignSettings(jsonText);
		    if (!parsed.ok) {
		      setStatus({ text: fill(labels.statusInvalid, { detail: parsed.error }), tone: "error" });
		      return;
		    }
		    const values = parsed.tokens.map((entry) => ({ id: entry.id, value: entry.value }));
		    if (values.length > 0) onApply(values);
		    if (parsed.settings.tweaks !== void 0 && onImportSettings !== void 0) {
		      onImportSettings(parsed.settings);
		    }
		    setDraft({});
		    setJsonDirty(false);
		    setStatus({ text: fill(labels.statusApplied, { count: String(values.length) }), tone: "info" });
		  };
		  const copyJson = async () => {
		    const ok = await copyToClipboard(jsonText, textareaRef.current);
		    setStatus({ text: ok ? labels.statusCopied : labels.copyFailed, tone: ok ? "info" : "error" });
		  };
		  const resetTokens = () => {
		    setDraft({});
		    setJsonDirty(false);
		    onReset();
		    setStatus({ text: labels.statusReset, tone: "info" });
		  };
		  const refreshTokens = () => {
		    setDraft({});
		    setJsonDirty(false);
		    onRefresh?.();
		    setStatus({ text: labels.statusRefreshed, tone: "info" });
		  };
		  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("section", { className: "dp-tokens", "data-dp-tokens-panel": "", role: "dialog", "aria-label": labels.tokens, children: [
		    /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("header", { className: "dp-sheet-head", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "dp-sheet-title", children: labels.tokens }),
		      /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "dp-sheet-count", "data-dp-tokens-count": "", children: editable.length }),
		      /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
		        "button",
		        {
		          type: "button",
		          className: "dp-icon-btn",
		          "data-dp-token-action": "close",
		          "aria-label": labels.close,
		          title: labels.close,
		          onClick: onClose,
		          children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Icon, { name: "close", size: 14 })
		        }
		      )
		    ] }),
		    /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "dp-tokens-body", children: [
		      editable.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: "dp-empty-hint", children: labels.empty }) : /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { "data-dp-tokens-groups": "", children: groups.map((group) => /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("section", { className: "dp-token-group", "data-dp-token-group": group.group, children: [
		        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("h4", { children: group.group }),
		        group.tokens.map((token) => {
		          const shown = draft[token.id] ?? String(token.value);
		          const swatch = token.resolved ?? String(token.value);
		          const colorInput = token.kind === "color" && isHexColor(shown);
		          return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
		            "div",
		            {
		              className: "dp-token-row",
		              "data-dp-token": token.id,
		              "data-dp-token-source": token.source,
		              "data-dp-token-kind": token.kind,
		              children: [
		                token.kind === "color" ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
		                  "span",
		                  {
		                    className: "dp-token-swatch",
		                    "data-dp-token-swatch": "",
		                    style: { background: swatch },
		                    "aria-hidden": "true"
		                  }
		                ) : null,
		                /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "dp-token-meta", children: [
		                  /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "dp-token-label", children: token.label }),
		                  /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("code", { className: "dp-token-var", children: token.var ?? token.id })
		                ] }),
		                colorInput ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
		                  "input",
		                  {
		                    type: "color",
		                    className: "dp-token-color",
		                    "aria-label": `${labels.tokenValue}: ${token.label}`,
		                    value: shown.toLowerCase(),
		                    onChange: (event) => {
		                      setDraft((previous) => {
		                        const next = { ...previous };
		                        delete next[token.id];
		                        return next;
		                      });
		                      commit(token.id, event.target.value);
		                    }
		                  }
		                ) : null,
		                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
		                  "input",
		                  {
		                    type: "text",
		                    className: "dp-token-input",
		                    "data-dp-token-input": "",
		                    "aria-label": `${labels.tokenValue}: ${token.label} (${token.id})`,
		                    spellCheck: false,
		                    value: shown,
		                    onChange: (event) => onDraft(token.id, event.target.value)
		                  }
		                )
		              ]
		            },
		            token.id
		          );
		        })
		      ] }, group.group)) }),
		      tweakList.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("section", { className: "dp-token-group dp-token-tweaks", "data-dp-tokens-tweak": "", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("h4", { children: labels.tweakValues }),
		        tweakList.map((token) => /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
		          "div",
		          {
		            className: "dp-token-row",
		            "data-dp-token": token.id,
		            "data-dp-token-source": "tweak",
		            "data-dp-token-kind": token.kind,
		            children: [
		              token.kind === "color" ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
		                "span",
		                {
		                  className: "dp-token-swatch",
		                  "data-dp-token-swatch": "",
		                  style: { background: String(token.resolved ?? token.value) },
		                  "aria-hidden": "true"
		                }
		              ) : null,
		              /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "dp-token-meta", children: [
		                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "dp-token-label", children: token.label }),
		                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("code", { className: "dp-token-var", children: token.var ?? token.id })
		              ] }),
		              /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("code", { className: "dp-token-readonly", "data-dp-token-readonly": "", children: [
		                String(token.value),
		                token.unit ?? ""
		              ] })
		            ]
		          },
		          token.id
		        ))
		      ] }) : null,
		      /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("details", { className: "dp-tokens-json", "data-dp-tokens-json-section": "", open: true, children: [
		        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("summary", { children: labels.json }),
		        /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("label", { className: "dp-tokens-json-label", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: labels.jsonLabel }),
		          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
		            "textarea",
		            {
		              ref: textareaRef,
		              "data-dp-tokens-json": "",
		              "aria-label": labels.jsonLabel,
		              spellCheck: false,
		              rows: 10,
		              value: jsonText,
		              onChange: (event) => {
		                setJsonText(event.target.value);
		                setJsonDirty(true);
		                setStatus(null);
		              }
		            }
		          )
		        ] }),
		        /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "dp-tokens-actions", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", className: "dp-secondary", "data-dp-token-action": "copy-json", onClick: () => void copyJson(), children: labels.copyJson }),
		          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", className: "dp-secondary", "data-dp-token-action": "apply-json", onClick: applyJson, children: labels.applyJson }),
		          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", className: "dp-secondary", "data-dp-token-action": "export-json", onClick: exportJson, children: labels.exportJson }),
		          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", className: "dp-secondary", "data-dp-token-action": "reset-tokens", onClick: resetTokens, children: labels.resetTokens }),
		          onRefresh !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", className: "dp-secondary", "data-dp-token-action": "refresh", onClick: refreshTokens, children: labels.refresh }) : null
		        ] })
		      ] }),
		      status !== null ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
		        "p",
		        {
		          className: `dp-tokens-status${status.tone === "error" ? " is-error" : ""}`,
		          "data-dp-tokens-status": "",
		          "data-dp-tokens-status-tone": status.tone,
		          role: "status",
		          children: status.text
		        }
		      ) : null
		    ] })
		  ] });
		}

		// src/client/components/ReviewHeader.tsx
		var import_jsx_runtime11 = require("react/jsx-runtime");
		var DEVICE_LABEL = {
		  fill: "device.fill",
		  mobile: "device.mobile",
		  tablet: "device.tablet",
		  desktop: "device.desktop"
		};
		function truncate2(text, max) {
		  const clean = text.replace(/\s+/g, " ").trim();
		  return clean.length > max ? `${clean.slice(0, Math.max(0, max - 1))}\u2026` : clean;
		}
		function revisionShort(revision) {
		  if (!revision) return "";
		  return revision.length > 8 ? revision.slice(0, 8) : revision;
		}
		function ReviewHeader(props) {
		  const { t, reviewStatus, syncStatus, panel, agentNote } = props;
		  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("header", { className: "dp-header", "data-dp-header": "", children: [
		    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dp-header-info", children: [
		      props.showTitle && props.title.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-header-title", title: props.title, children: props.title }) : null,
		      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
		        "span",
		        {
		          className: "dp-version-chip",
		          "data-dp-version-chip": "",
		          "data-version": props.versionLabel ?? "",
		          title: props.revisionLabel ? t("versions.revisionLabel", { revision: props.revisionLabel }) : t("versions.title"),
		          children: [
		            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Icon, { name: "history", size: 12 }),
		            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: props.versionLabel ?? (props.revisionLabel ? `rev ${props.revisionLabel}` : "\u2014") })
		          ]
		        }
		      ),
		      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "dp-header-context", "data-dp-context": "", children: [
		        t(DEVICE_LABEL[props.device]),
		        " \xB7 ",
		        t(`theme.${props.scheme}`)
		      ] }),
		      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
		        "button",
		        {
		          type: "button",
		          className: "dp-review-state",
		          "data-dp-state": reviewStatus.kind,
		          "data-state": syncStatus,
		          "aria-label": `${t("review.statusLabel")}: ${t(reviewStatus.key)}`,
		          title: `${t("review.statusLabel")}: ${t(reviewStatus.key)}${reviewStatus.total > 0 ? ` \xB7 ${t("review.state.openCount", { open: reviewStatus.open, resolved: reviewStatus.resolved })}` : ""}`,
		          onClick: props.onToggleComments,
		          children: [
		            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-state-dot", "aria-hidden": "true" }),
		            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-state-label", children: t(reviewStatus.key) }),
		            reviewStatus.total > 0 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-state-counts", "data-dp-state-counts": "", children: t("review.state.openCount", { open: reviewStatus.open, resolved: reviewStatus.resolved }) }) : null
		          ]
		        }
		      ),
		      syncStatus === "online" ? /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "dp-sync-status is-online", "data-dp-sync": "online", title: t("review.online"), children: [
		        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Icon, { name: "sync", size: 12 }),
		        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-sync-label", children: t("review.online") })
		      ] }) : syncStatus === "connecting" ? /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "dp-sync-status is-connecting", "data-dp-sync": "connecting", role: "status", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-spinner dp-spinner-sm", "aria-hidden": "true" }),
		        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-sync-label", children: t("review.connecting") })
		      ] }) : /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
		        "span",
		        {
		          className: "dp-sync-status is-offline",
		          "data-dp-sync": "offline",
		          "data-dp-offline": "",
		          title: props.syncError ?? t("review.offlineHint"),
		          children: [
		            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Icon, { name: "offline", size: 12 }),
		            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-sync-label", children: t("review.offline") }),
		            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
		              "button",
		              {
		                type: "button",
		                className: "dp-link-btn dp-sync-retry",
		                "data-dp-action": "retry-sync",
		                "aria-label": t("review.retry"),
		                onClick: props.onRetrySync,
		                children: t("review.retry")
		              }
		            )
		          ]
		        }
		      ),
		      agentNote ? /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
		        "button",
		        {
		          type: "button",
		          className: `dp-note-snippet${props.unreadNote ? " is-unread" : ""}`,
		          "data-dp-agent-note-latest": "",
		          "aria-label": t("review.latestNote"),
		          title: agentNote.note.text,
		          onClick: props.onOpenNotes,
		          children: [
		            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Icon, { name: "note", size: 12 }),
		            !agentNote.matchesRevision ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-note-rev", children: revisionShort(agentNote.note.revision) }) : null,
		            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-note-text", children: truncate2(agentNote.note.text, 96) }),
		            props.unreadNote ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-unread-dot", "aria-label": t("review.unreadNote") }) : null
		          ]
		        }
		      ) : /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-note-empty", "data-dp-agent-note-empty": "", children: t("review.noAgentNote") })
		    ] }),
		    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dp-header-actions", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dp-mode-switch", role: "group", "aria-label": t("review.modeLabel"), "data-dp-mode-switch": "", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
		          "button",
		          {
		            type: "button",
		            className: "dp-mode-btn",
		            "data-dp-mode": "review",
		            "aria-pressed": props.annotate,
		            "aria-label": t("mode.review"),
		            "aria-keyshortcuts": SHORTCUT_HINTS.review,
		            title: `${t("mode.review")} (${SHORTCUT_HINTS.review}) \u2014 ${t("mode.reviewHint")}`,
		            disabled: !props.canReview && !props.annotate,
		            onClick: () => props.onMode(true),
		            children: [
		              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Icon, { name: "annotate", size: 13 }),
		              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("mode.review") })
		            ]
		          }
		        ),
		        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
		          "button",
		          {
		            type: "button",
		            className: "dp-mode-btn",
		            "data-dp-mode": "interaction",
		            "aria-pressed": !props.annotate,
		            "aria-label": t("mode.interaction"),
		            title: t("mode.interactionHint"),
		            onClick: () => props.onMode(false),
		            children: [
		              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Icon, { name: "cursor", size: 13 }),
		              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("mode.interaction") })
		            ]
		          }
		        )
		      ] }),
		      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "dp-surfaces", role: "group", "aria-label": t("review.title"), children: [
		        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
		          "button",
		          {
		            type: "button",
		            className: "dp-icon-btn dp-surface-btn",
		            "data-dp-surface-button": "comments",
		            "aria-label": t("comments.title"),
		            "aria-pressed": panel === "comments",
		            "aria-expanded": panel === "comments",
		            "aria-keyshortcuts": SHORTCUT_HINTS.comments,
		            title: `${t("comments.title")} (${SHORTCUT_HINTS.comments})`,
		            onClick: props.onToggleComments,
		            children: [
		              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Icon, { name: "comment" }),
		              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-surface-label", children: t("comments.title") }),
		              props.commentCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-badge", children: props.commentCount }) : null
		            ]
		          }
		        ),
		        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
		          "button",
		          {
		            type: "button",
		            className: "dp-icon-btn dp-surface-btn",
		            "data-dp-surface-button": "versions",
		            "aria-label": t("versions.title"),
		            "aria-pressed": panel === "versions",
		            "aria-expanded": panel === "versions",
		            "aria-keyshortcuts": SHORTCUT_HINTS.versions,
		            title: `${t("versions.title")} (${SHORTCUT_HINTS.versions})`,
		            onClick: props.onOpenVersions,
		            children: [
		              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Icon, { name: "history" }),
		              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-surface-label", children: t("versions.title") }),
		              props.versionCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-badge", children: props.versionCount }) : null
		            ]
		          }
		        ),
		        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
		          "button",
		          {
		            type: "button",
		            className: "dp-icon-btn dp-surface-btn",
		            "data-dp-surface-button": "notes",
		            "aria-label": t("notes.title"),
		            "aria-pressed": panel === "notes",
		            "aria-expanded": panel === "notes",
		            "aria-keyshortcuts": SHORTCUT_HINTS.notes,
		            title: `${t("notes.title")} (${SHORTCUT_HINTS.notes})`,
		            onClick: props.onOpenNotes,
		            children: [
		              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Icon, { name: "note" }),
		              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-surface-label", children: t("notes.title") }),
		              props.noteCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-badge", children: props.noteCount }) : null,
		              props.unreadNote ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "dp-unread-dot", "aria-label": t("review.unreadNote") }) : null
		            ]
		          }
		        )
		      ] })
		    ] })
		  ] });
		}

		// src/client/components/ScreensNavigator.tsx
		var import_react11 = require("react");
		var import_jsx_runtime12 = require("react/jsx-runtime");
		function StateSelector(props) {
		  const { states, onState } = props;
		  const labels = props.labels ?? depthLabels(props.language ?? "zh");
		  if (states === null || states.states.length === 0) return null;
		  const active = states.states.includes(states.active) ? states.active : states.states[0];
		  return /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("label", { className: "dp-state-select", "data-dp-states-selector": "", "data-dp-state-active": active, children: [
		    /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "dp-state-label", children: labels.state }),
		    /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
		      "select",
		      {
		        className: "dp-state-select-input",
		        "data-dp-state-select": "",
		        value: active,
		        "aria-label": labels.state,
		        onChange: (event) => onState(event.target.value),
		        children: states.states.map((state) => /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("option", { value: state, children: state }, state))
		      }
		    )
		  ] });
		}
		function ScreensNavigator(props) {
		  const { screens, states, onShow, onBack, onState } = props;
		  const labels = props.labels ?? depthLabels(props.language ?? "zh");
		  const screenState = screens !== null && screens.screens.length > 0 ? screens : null;
		  const hasScreens = screenState !== null;
		  const showStates = states !== null && states !== void 0 && states.states.length > 0 && onState !== void 0;
		  if (!hasScreens && !showStates) return null;
		  const navigation = screenNavigation(screenState);
		  return /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(
		    "div",
		    {
		      className: "dp-screens",
		      "data-dp-depth-bar": "",
		      ...screenState !== null ? {
		        "data-dp-screens": "",
		        "data-dp-screen-active": navigation.active ?? "",
		        "data-dp-screens-layout": screenState.layout
		      } : {},
		      role: "group",
		      "aria-label": labels.screens,
		      children: [
		        screenState !== null ? /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(import_jsx_runtime12.Fragment, { children: [
		          /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
		            "button",
		            {
		              type: "button",
		              className: "dp-icon-btn dp-screen-nav",
		              "data-dp-screen-back": "",
		              disabled: !navigation.canBack,
		              "aria-label": labels.back,
		              title: labels.back,
		              onClick: onBack,
		              children: "\u2190"
		            }
		          ),
		          /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
		            "button",
		            {
		              type: "button",
		              className: "dp-icon-btn dp-screen-nav",
		              "data-dp-screen-prev": "",
		              disabled: navigation.previous === null,
		              "aria-label": labels.previous,
		              title: labels.previous,
		              onClick: () => {
		                if (navigation.previous !== null) onShow(navigation.previous);
		              },
		              children: "\u2039"
		            }
		          ),
		          /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("div", { className: "dp-screen-list", "data-dp-screen-list": "", role: "group", "aria-label": labels.screens, children: screenState.screens.map((screen) => {
		            const active = screen.id === navigation.active;
		            return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
		              "button",
		              {
		                type: "button",
		                className: `dp-screen-item${active ? " is-active" : ""}`,
		                "data-dp-screen-item": screen.id,
		                "data-dp-screen-active": active ? "true" : "false",
		                "aria-pressed": active,
		                title: screen.label,
		                onClick: () => onShow(screen.id),
		                children: screen.label
		              },
		              screen.id
		            );
		          }) }),
		          /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "dp-screen-count", "data-dp-screen-count": "", children: [
		            navigation.index + 1,
		            " / ",
		            navigation.count
		          ] }),
		          /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
		            "button",
		            {
		              type: "button",
		              className: "dp-icon-btn dp-screen-nav",
		              "data-dp-screen-next": "",
		              disabled: navigation.next === null,
		              "aria-label": labels.next,
		              title: labels.next,
		              onClick: () => {
		                if (navigation.next !== null) onShow(navigation.next);
		              },
		              children: "\u203A"
		            }
		          )
		        ] }) : null,
		        showStates && states !== null && states !== void 0 && onState !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(StateSelector, { states, labels, onState }) : null
		      ]
		    }
		  );
		}

		// src/client/components/Toolbar.tsx
		var import_jsx_runtime13 = require("react/jsx-runtime");
		var DEVICE_ICON = {
		  fill: "fill",
		  mobile: "phone",
		  tablet: "tablet",
		  desktop: "desktop"
		};
		var DEVICE_LABEL2 = {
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
		  return /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: "dp-toolbar", role: "toolbar", "aria-label": t("tab.title"), "data-dp-toolbar": "", children: [
		    /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("div", { className: "dp-seg", role: "group", "aria-label": t("device.label"), children: DEVICE_PRESETS.map((preset) => /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
		      "button",
		      {
		        type: "button",
		        className: "dp-icon-btn",
		        "aria-pressed": props.device === preset.id,
		        title: t(DEVICE_LABEL2[preset.id]),
		        "aria-label": t(DEVICE_LABEL2[preset.id]),
		        onClick: () => props.onDevice(preset.id),
		        children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Icon, { name: DEVICE_ICON[preset.id] })
		      },
		      preset.id
		    )) }),
		    fixed ? /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: "dp-zoom", role: "group", "aria-label": t("zoom.value"), children: [
		      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
		        "button",
		        {
		          type: "button",
		          className: "dp-icon-btn",
		          title: t("zoom.out"),
		          "aria-label": t("zoom.out"),
		          onClick: () => props.onZoom(Math.max(0.25, Math.round((props.zoom - 0.1) * 100) / 100)),
		          children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Icon, { name: "minus", size: 14 })
		        }
		      ),
		      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
		      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
		        "button",
		        {
		          type: "button",
		          className: "dp-icon-btn",
		          title: t("zoom.in"),
		          "aria-label": t("zoom.in"),
		          onClick: () => props.onZoom(Math.min(2, Math.round((props.zoom + 0.1) * 100) / 100)),
		          children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Icon, { name: "plus", size: 14 })
		        }
		      )
		    ] }) : null,
		    /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "dp-toolbar-spacer" }),
		    props.variant && props.variant.count > 1 ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "dp-variant", title: t("feedback.variant"), children: props.variant.name }) : null,
		    props.tweakCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(import_jsx_runtime13.Fragment, { children: [
		      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "dp-toolbar-sep", "aria-hidden": "true" }),
		      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
		        "button",
		        {
		          type: "button",
		          className: "dp-icon-btn dp-tweaks-btn",
		          "data-dp-action": "tweaks",
		          title: t("tweaks.title"),
		          "aria-label": t("tweaks.title"),
		          "aria-expanded": props.tweaksOpen,
		          onClick: props.onToggleTweaks,
		          children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Icon, { name: "sliders" })
		        }
		      )
		    ] }) : null,
		    /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
		      "button",
		      {
		        type: "button",
		        className: "dp-icon-btn",
		        "data-dp-action": "reload",
		        title: t("status.reload"),
		        "aria-label": t("status.reload"),
		        onClick: props.onReload,
		        children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Icon, { name: "refresh" })
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(
		      "select",
		      {
		        className: "dp-lang",
		        value: props.language,
		        title: t("language.label"),
		        "aria-label": t("language.label"),
		        onChange: (event) => props.onLanguage(event.target.value === "en" ? "en" : "zh"),
		        children: [
		          /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: "zh", children: "\u4E2D\u6587" }),
		          /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: "en", children: "English" })
		        ]
		      }
		    )
		  ] });
		}

		// src/client/components/TweakStudio.tsx
		var import_react12 = require("react");

		// src/client/tweak-studio.ts
		function isRecord5(value) {
		  return typeof value === "object" && value !== null && !Array.isArray(value);
		}
		function isFiniteNumber3(value) {
		  return typeof value === "number" && Number.isFinite(value);
		}
		function normalizeColor(value) {
		  if (typeof value !== "string") return void 0;
		  let hex = value.trim().toLowerCase();
		  if (hex.length === 0) return void 0;
		  if (!hex.startsWith("#")) hex = `#${hex}`;
		  if (/^#[0-9a-f]{3}$/.test(hex)) {
		    hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
		  }
		  return /^#[0-9a-f]{6}$/.test(hex) ? hex : void 0;
		}
		function normalizeTweakValue(descriptor, raw) {
		  switch (descriptor.kind) {
		    case "slider": {
		      let numeric;
		      if (typeof raw === "number") numeric = raw;
		      else if (typeof raw === "string" && raw.trim().length > 0) numeric = Number(raw);
		      else return void 0;
		      if (!Number.isFinite(numeric)) return void 0;
		      const min = descriptor.min ?? 0;
		      const max = descriptor.max ?? 100;
		      const value = Math.min(max, Math.max(min, numeric));
		      return { value, normalized: value !== numeric };
		    }
		    case "color": {
		      const normalized = normalizeColor(raw);
		      if (normalized === void 0) return void 0;
		      return {
		        value: normalized,
		        normalized: typeof raw !== "string" || raw.trim().toLowerCase() !== normalized
		      };
		    }
		    case "toggle":
		      return typeof raw === "boolean" ? { value: raw, normalized: false } : void 0;
		    case "select": {
		      if (typeof raw !== "string") return void 0;
		      const option = (descriptor.options ?? []).find((entry) => entry.value === raw);
		      if (!option) return void 0;
		      return { value: raw, normalized: false };
		    }
		  }
		}
		function numericOr(value, fallback) {
		  if (isFiniteNumber3(value)) return value;
		  if (typeof value === "string" && value.trim().length > 0) {
		    const parsed = Number(value);
		    if (Number.isFinite(parsed)) return parsed;
		  }
		  return fallback;
		}
		function describeControl(group, control) {
		  const extended = control;
		  const base = {
		    groupId: group.id,
		    groupLabel: group.label,
		    groupVisible: group.visible,
		    controlId: control.id,
		    label: control.label,
		    ...extended.bindingKey === void 0 ? {} : { bindingKey: extended.bindingKey }
		  };
		  switch (control.kind) {
		    case "slider": {
		      const min = isFiniteNumber3(control.min) ? control.min : 0;
		      const max = isFiniteNumber3(control.max) ? control.max : 100;
		      const step = isFiniteNumber3(control.step) && control.step > 0 ? control.step : 1;
		      const value = numericOr(control.value, min);
		      const defaultValue = numericOr(extended.defaultValue, value);
		      return {
		        ...base,
		        kind: "slider",
		        value,
		        defaultValue,
		        min,
		        max,
		        step,
		        ...control.unit === void 0 ? {} : { unit: control.unit }
		      };
		    }
		    case "toggle": {
		      const value = Boolean(control.value);
		      const defaultValue = extended.defaultValue === void 0 ? value : Boolean(extended.defaultValue);
		      return { ...base, kind: "toggle", value, defaultValue };
		    }
		    case "color": {
		      const value = normalizeColor(control.value) ?? String(control.value ?? "#000000");
		      const defaultValue = normalizeColor(extended.defaultValue) ?? value;
		      return { ...base, kind: "color", value, defaultValue };
		    }
		    case "select": {
		      const options = Array.isArray(control.options) ? control.options.slice(0, 64).map((option) => ({ label: String(option.label), value: String(option.value) })) : [];
		      const value = String(control.value ?? "");
		      const defaultValue = extended.defaultValue === void 0 ? value : String(extended.defaultValue);
		      return { ...base, kind: "select", value, defaultValue, options };
		    }
		  }
		}
		function describeTweaks(groups) {
		  const list = [];
		  const byId = /* @__PURE__ */ new Map();
		  const byGroup = /* @__PURE__ */ new Map();
		  const groupInfo = [];
		  for (const group of groups) {
		    const descriptors = [];
		    for (const control of group.controls) {
		      const descriptor = describeControl(group, control);
		      descriptors.push(descriptor);
		      list.push(descriptor);
		      byId.set(descriptor.controlId, descriptor);
		    }
		    byGroup.set(group.id, descriptors);
		    groupInfo.push({
		      id: group.id,
		      label: group.label,
		      visible: group.visible,
		      controlIds: descriptors.map((descriptor) => descriptor.controlId)
		    });
		  }
		  return { list, byId, byGroup, groups: groupInfo };
		}
		function defaultTweakValues(descriptors) {
		  const values = {};
		  for (const descriptor of descriptors.list) values[descriptor.controlId] = descriptor.defaultValue;
		  return values;
		}
		function currentTweakValues(descriptors, overrides) {
		  const values = {};
		  for (const descriptor of descriptors.list) {
		    values[descriptor.controlId] = overrides?.[descriptor.controlId] ?? descriptor.value;
		  }
		  return values;
		}
		function tweakValuesEqual(left, right) {
		  if (left === right) return true;
		  if (left === void 0 || right === void 0) return false;
		  const leftKeys = Object.keys(left);
		  const rightKeys = Object.keys(right);
		  if (leftKeys.length !== rightKeys.length) return false;
		  return leftKeys.every((key) => Object.is(left[key], right[key]));
		}
		function diffTweakValues(descriptors, from, to) {
		  const updates = [];
		  for (const descriptor of descriptors.list) {
		    const current2 = from[descriptor.controlId] ?? descriptor.defaultValue;
		    const target = to[descriptor.controlId] ?? descriptor.defaultValue;
		    if (Object.is(current2, target)) continue;
		    updates.push({ groupId: descriptor.groupId, controlId: descriptor.controlId, value: target });
		  }
		  return updates;
		}
		function changedFromDefaults(descriptors, values) {
		  return descriptors.list.filter(
		    (descriptor) => !Object.is(values[descriptor.controlId] ?? descriptor.defaultValue, descriptor.defaultValue)
		  );
		}
		function tweakOptionLabel(descriptor, value) {
		  if (descriptor.kind !== "select") return String(value);
		  return (descriptor.options ?? []).find((option) => option.value === value)?.label ?? String(value);
		}
		function applyTweakPayload(descriptors, payload) {
		  const values = {};
		  const updates = [];
		  const unknown = [];
		  const invalid = [];
		  let applied = 0;
		  let clamped = 0;
		  for (const [controlId, raw] of Object.entries(payload.c)) {
		    const descriptor = descriptors.byId.get(controlId);
		    if (descriptor === void 0) {
		      unknown.push(controlId);
		      continue;
		    }
		    const normalized = normalizeTweakValue(descriptor, raw);
		    if (normalized === void 0) {
		      invalid.push(controlId);
		      continue;
		    }
		    values[controlId] = normalized.value;
		    applied += 1;
		    if (normalized.normalized) clamped += 1;
		    if (!Object.is(normalized.value, descriptor.value)) {
		      updates.push({ groupId: descriptor.groupId, controlId, value: normalized.value });
		    }
		  }
		  return { values, updates, applied, ignored: unknown.length + invalid.length, clamped, unknown, invalid };
		}
		function currentValuesFrom(descriptors, values) {
		  const out = {};
		  for (const descriptor of descriptors.list) {
		    out[descriptor.controlId] = values[descriptor.controlId] ?? descriptor.defaultValue;
		  }
		  return out;
		}
		function buildTweakPayload(descriptors, values, options = {}) {
		  const all = currentValuesFrom(descriptors, values);
		  const c = {};
		  for (const descriptor of descriptors.list) {
		    const value = all[descriptor.controlId];
		    if (options.changedOnly === true && Object.is(value, descriptor.defaultValue)) continue;
		    c[descriptor.controlId] = value;
		  }
		  const design = options.design?.trim();
		  return {
		    v: 1,
		    ...design === void 0 || design.length === 0 ? {} : { d: design.slice(0, 200) },
		    c
		  };
		}
		function exportTweakDocument(descriptors, values, design, extras = {}) {
		  const tokens = sanitizeTokensRecord(extras.tokens);
		  const controls = currentValuesFrom(descriptors, values);
		  return {
		    version: 1,
		    v: 1,
		    ...design === void 0 || design.length === 0 ? {} : { design: design.slice(0, 200) },
		    ...tokens === void 0 ? {} : { tokens },
		    controls,
		    tweaks: { ...controls },
		    ...extras.screen === void 0 || extras.screen.length === 0 ? {} : { screen: extras.screen.slice(0, 120) },
		    ...extras.state === void 0 || extras.state.length === 0 ? {} : { state: extras.state.slice(0, 64) }
		  };
		}
		function sanitizeTokensRecord(value) {
		  if (!isRecord5(value)) return void 0;
		  const tokens = {};
		  let count = 0;
		  for (const [key, raw] of Object.entries(value)) {
		    if (count >= 256) break;
		    if (key.length === 0 || key.length > 160) continue;
		    if (typeof raw === "string") tokens[key] = raw.slice(0, 400);
		    else if (typeof raw === "number" && Number.isFinite(raw)) tokens[key] = String(raw);
		    else if (typeof raw === "boolean") tokens[key] = String(raw);
		    else continue;
		    count += 1;
		  }
		  return Object.keys(tokens).length > 0 ? tokens : void 0;
		}
		function stringifyTweakJson(descriptors, values, design, extras = {}) {
		  return `${JSON.stringify(exportTweakDocument(descriptors, values, design, extras), null, 2)}
		`;
		}
		var MAX_PAYLOAD_ENTRIES = 500;
		var MAX_JSON_TEXT = 2e5;
		function tweakControlsOf(record) {
		  const nested = record["controls"] ?? record["c"];
		  if (isRecord5(nested)) return nested;
		  const tweaks = record["tweaks"];
		  if (isRecord5(tweaks)) {
		    const inner = tweaks["controls"] ?? tweaks["c"];
		    if (isRecord5(inner)) return inner;
		    return tweaks;
		  }
		  return void 0;
		}
		function extrasOf(record) {
		  const tokens = sanitizeTokensRecord(record["tokens"]);
		  const screen = typeof record["screen"] === "string" && record["screen"].trim().length > 0 ? record["screen"].trim().slice(0, 120) : void 0;
		  const state = typeof record["state"] === "string" && record["state"].trim().length > 0 ? record["state"].trim().slice(0, 64) : void 0;
		  return {
		    ...tokens === void 0 ? {} : { tokens },
		    ...screen === void 0 ? {} : { screen },
		    ...state === void 0 ? {} : { state }
		  };
		}
		function parseTweakJson(text) {
		  const raw = text.trim();
		  if (raw.length === 0 || raw.length > MAX_JSON_TEXT) return { ok: false, error: "invalid-json" };
		  let parsed;
		  try {
		    parsed = JSON.parse(raw);
		  } catch {
		    return { ok: false, error: "invalid-json" };
		  }
		  if (!isRecord5(parsed)) return { ok: false, error: "invalid-shape" };
		  const version = parsed["version"] ?? parsed["v"];
		  if (version !== void 0 && version !== 1) return { ok: false, error: "unsupported-version" };
		  const controlsRaw = tweakControlsOf(parsed);
		  if (!isRecord5(controlsRaw)) return { ok: false, error: "invalid-shape" };
		  const entries2 = Object.entries(controlsRaw);
		  if (entries2.length > MAX_PAYLOAD_ENTRIES) return { ok: false, error: "invalid-shape" };
		  const tweaksRecord = isRecord5(parsed["tweaks"]) ? parsed["tweaks"] : void 0;
		  const designRaw = parsed["design"] ?? parsed["d"] ?? tweaksRecord?.["design"] ?? tweaksRecord?.["d"];
		  const design = typeof designRaw === "string" && designRaw.trim().length > 0 ? designRaw.trim().slice(0, 200) : void 0;
		  return {
		    ok: true,
		    payload: {
		      v: 1,
		      ...design === void 0 ? {} : { d: design },
		      c: Object.fromEntries(entries2)
		    },
		    extras: extrasOf(parsed)
		  };
		}
		function parseTweakSettings(settings) {
		  if (settings.tweaks === void 0) return null;
		  const fake = { v: 1, tweaks: settings.tweaks };
		  const controls = tweakControlsOf(fake);
		  if (!isRecord5(controls)) return null;
		  const entries2 = Object.entries(controls);
		  if (entries2.length > MAX_PAYLOAD_ENTRIES) return null;
		  const nested = isRecord5(settings.tweaks) ? settings.tweaks : {};
		  const designRaw = nested["design"] ?? nested["d"];
		  const design = typeof designRaw === "string" && designRaw.trim().length > 0 ? designRaw.trim().slice(0, 200) : void 0;
		  return { v: 1, ...design === void 0 ? {} : { d: design }, c: Object.fromEntries(entries2) };
		}
		var TWEAK_URL_PARAM = "dp-tweak";
		var MAX_TWEAK_URL_PAYLOAD = 4096;
		function base64UrlEncode(bytes) {
		  let binary = "";
		  for (const byte of bytes) binary += String.fromCharCode(byte);
		  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
		}
		function base64UrlDecode(value) {
		  try {
		    const padded = value.replace(/-/g, "+").replace(/_/g, "/");
		    const binary = atob(padded + "=".repeat((4 - padded.length % 4) % 4));
		    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
		  } catch {
		    return void 0;
		  }
		}
		function encodeTweakPayload(payload) {
		  const compact = {
		    v: 1,
		    ...payload.d === void 0 || payload.d.length === 0 ? {} : { d: payload.d },
		    c: payload.c
		  };
		  return base64UrlEncode(new TextEncoder().encode(JSON.stringify(compact)));
		}
		function sanitizePayload(value) {
		  if (!isRecord5(value)) return null;
		  const version = value["v"] ?? value["version"];
		  if (version !== void 0 && version !== 1) return null;
		  const controls = value["c"] ?? value["controls"];
		  if (!isRecord5(controls)) return null;
		  const entries2 = Object.entries(controls);
		  if (entries2.length > MAX_PAYLOAD_ENTRIES) return null;
		  const c = {};
		  for (const [key, raw] of entries2) {
		    if (key.length === 0 || key.length > 200) continue;
		    if (typeof raw === "boolean" || isFiniteNumber3(raw)) c[key] = raw;
		    else if (typeof raw === "string" && raw.length <= 500) c[key] = raw;
		  }
		  const designRaw = value["d"] ?? value["design"];
		  const design = typeof designRaw === "string" && designRaw.trim().length > 0 ? designRaw.trim().slice(0, 200) : void 0;
		  return { v: 1, ...design === void 0 ? {} : { d: design }, c };
		}
		function decodeTweakPayload(encoded) {
		  const raw = encoded.trim();
		  if (raw.length === 0 || raw.length > MAX_TWEAK_URL_PAYLOAD * 3) return null;
		  let json;
		  if (raw.startsWith("{") || raw.startsWith("%7B") || raw.startsWith("%7b")) {
		    try {
		      json = decodeURIComponent(raw);
		    } catch {
		      return null;
		    }
		  } else {
		    const bytes = base64UrlDecode(raw);
		    if (bytes === void 0) return null;
		    try {
		      json = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
		    } catch {
		      return null;
		    }
		  }
		  if (json.length > MAX_JSON_TEXT) return null;
		  let parsed;
		  try {
		    parsed = JSON.parse(json);
		  } catch {
		    return null;
		  }
		  return sanitizePayload(parsed);
		}
		function buildTweakUrl(href, payload) {
		  let url;
		  try {
		    url = new URL(href);
		  } catch {
		    return { ok: false, url: href, reason: "invalid-url" };
		  }
		  const encoded = encodeTweakPayload(payload);
		  if (encoded.length > MAX_TWEAK_URL_PAYLOAD) return { ok: false, url: href, reason: "too-long" };
		  const hash = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
		  const parts = hash.split("&").filter((part) => part.length > 0 && !part.startsWith(`${TWEAK_URL_PARAM}=`));
		  parts.push(`${TWEAK_URL_PARAM}=${encoded}`);
		  url.hash = parts.join("&");
		  url.searchParams.delete(TWEAK_URL_PARAM);
		  return { ok: true, url: url.href };
		}
		function clearTweakUrl(href) {
		  try {
		    const url = new URL(href);
		    const hash = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
		    const parts = hash.split("&").filter((part) => part.length > 0 && !part.startsWith(`${TWEAK_URL_PARAM}=`));
		    url.hash = parts.join("&");
		    url.searchParams.delete(TWEAK_URL_PARAM);
		    return url.href;
		  } catch {
		    return href;
		  }
		}
		function readTweakUrl(href) {
		  let url;
		  try {
		    url = new URL(href);
		  } catch {
		    return null;
		  }
		  const hash = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
		  for (const part of hash.split("&")) {
		    const separator = part.indexOf("=");
		    if (separator < 0) continue;
		    if (part.slice(0, separator) !== TWEAK_URL_PARAM) continue;
		    let raw = part.slice(separator + 1);
		    try {
		      raw = decodeURIComponent(raw);
		    } catch {
		    }
		    const payload = decodeTweakPayload(raw);
		    if (payload !== null) return { payload, raw, source: "hash" };
		    return null;
		  }
		  const query = url.searchParams.get(TWEAK_URL_PARAM);
		  if (query !== null) {
		    const payload = decodeTweakPayload(query);
		    if (payload !== null) return { payload, raw: query, source: "query" };
		  }
		  return null;
		}
		function urlPayloadMatchesDesign(payload, designKey) {
		  if (payload.d === void 0 || payload.d.length === 0) return true;
		  if (designKey === void 0 || designKey.length === 0) return true;
		  return payload.d === designKey;
		}
		function designBasename(path, fallback = "") {
		  if (path === void 0) return fallback;
		  const clean = path.split(/[?#]/, 1)[0] ?? path;
		  const slash = Math.max(clean.lastIndexOf("/"), clean.lastIndexOf("\\"));
		  const name = clean.slice(slash + 1);
		  try {
		    return decodeURIComponent(name) || fallback;
		  } catch {
		    return name || fallback;
		  }
		}
		function tweakFileName(design) {
		  const base = designBasename(design, "design");
		  const stem = base.replace(/\.design\.html?$/i, "").replace(/\.html?$/i, "").replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
		  return `${stem.length > 0 ? stem : "design"}-tweaks.json`;
		}
		var TWEAK_HISTORY_LIMIT = 100;
		var TWEAK_COALESCE_MS = 600;
		function initialHistory(values) {
		  return { entries: [values], index: 0, lastAt: 0 };
		}
		function recordHistory(history, next, options = {}) {
		  const now = options.now ?? Date.now();
		  const limit = options.limit ?? TWEAK_HISTORY_LIMIT;
		  const coalesceKey = options.coalesceKey;
		  if (history.entries.length === 0) {
		    return { entries: [next], index: 0, ...coalesceKey === void 0 ? {} : { lastKey: coalesceKey }, lastAt: now };
		  }
		  const index = Math.min(Math.max(history.index, 0), history.entries.length - 1);
		  const current2 = history.entries[index];
		  if (coalesceKey !== void 0 && history.lastKey === coalesceKey && index > 0 && index === history.entries.length - 1 && now - history.lastAt <= TWEAK_COALESCE_MS) {
		    if (tweakValuesEqual(current2, next)) return { ...history, index, lastKey: coalesceKey, lastAt: now };
		    const entries3 = [...history.entries];
		    entries3[index] = next;
		    return { entries: entries3, index, lastKey: coalesceKey, lastAt: now };
		  }
		  if (tweakValuesEqual(current2, next)) return history;
		  const entries2 = [...history.entries.slice(0, index + 1), next];
		  const capped = entries2.length > limit ? entries2.slice(entries2.length - limit) : entries2;
		  return { entries: capped, index: capped.length - 1, ...coalesceKey === void 0 ? {} : { lastKey: coalesceKey }, lastAt: now };
		}
		function undoHistory(history) {
		  if (history.entries.length === 0 || history.index <= 0) return { history, values: void 0 };
		  const index = history.index - 1;
		  return { history: { entries: history.entries, index, lastAt: 0 }, values: history.entries[index] };
		}
		function redoHistory(history) {
		  if (history.entries.length === 0 || history.index >= history.entries.length - 1) return { history, values: void 0 };
		  const index = history.index + 1;
		  return { history: { entries: history.entries, index, lastAt: 0 }, values: history.entries[index] };
		}
		function capturedControlsFromGroups(groups) {
		  const controls = [];
		  for (const group of groups) {
		    if (group.visible === false) continue;
		    for (const control of group.controls) {
		      const extended = control;
		      if (extended.bindingKey !== void 0 && extended.bindingKey.length > 1200) continue;
		      const value = control.value;
		      if (typeof value === "number" ? !Number.isFinite(value) : typeof value === "string" && value.length > 200) continue;
		      controls.push({
		        groupId: group.id,
		        controlId: control.id,
		        ...extended.bindingKey === void 0 ? {} : { bindingKey: extended.bindingKey },
		        label: `${group.label} / ${control.label}`.slice(0, 200),
		        value,
		        ...control.kind === "slider" && control.unit !== void 0 ? { unit: control.unit.slice(0, 24) } : {}
		      });
		    }
		  }
		  const counts = /* @__PURE__ */ new Map();
		  for (const control of controls) {
		    if (control.bindingKey === void 0) continue;
		    counts.set(control.bindingKey, (counts.get(control.bindingKey) ?? 0) + 1);
		  }
		  return controls.filter((control) => control.bindingKey === void 0 || counts.get(control.bindingKey) === 1).slice(0, MAX_CAPTURED_CONTROLS);
		}
		function captureTweakInteraction(groups, widgetState) {
		  const controls = capturedControlsFromGroups(groups);
		  const state = widgetState ?? null;
		  const hasWidgetState = state !== null && Object.keys(state).length > 0;
		  if (controls.length === 0 && !hasWidgetState) return void 0;
		  return { controls, widgetState: state };
		}
		function coalesceKeyFor(descriptor, source) {
		  switch (source) {
		    case "range":
		    case "number":
		      return descriptor.kind === "slider" ? `slider:${descriptor.controlId}` : void 0;
		    case "hex":
		    case "color":
		      return descriptor.kind === "color" ? `color:${descriptor.controlId}` : void 0;
		    default:
		      return void 0;
		  }
		}

		// src/client/components/TweakStudio.tsx
		var import_jsx_runtime14 = require("react/jsx-runtime");
		async function defaultCopyText(text) {
		  try {
		    if (typeof navigator !== "undefined" && typeof navigator.clipboard?.writeText === "function") {
		      await navigator.clipboard.writeText(text);
		      return true;
		    }
		  } catch {
		  }
		  return false;
		}
		function downloadTextFile(filename, text) {
		  if (typeof document === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return false;
		  try {
		    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
		    const link = document.createElement("a");
		    link.href = url;
		    link.download = filename;
		    link.rel = "noopener";
		    link.style.display = "none";
		    document.body.appendChild(link);
		    link.click();
		    link.remove();
		    URL.revokeObjectURL(url);
		    return true;
		  } catch {
		    return false;
		  }
		}
		function formatValue(t, descriptor, value) {
		  switch (descriptor.kind) {
		    case "slider":
		      return `${String(value)}${descriptor.unit ?? ""}`;
		    case "toggle":
		      return value ? t("tweaks.on") : t("tweaks.off");
		    case "select":
		      return tweakOptionLabel(descriptor, value);
		    default:
		      return String(value);
		  }
		}
		function ControlRow({
		  t,
		  descriptor,
		  value,
		  disabled,
		  onChange
		}) {
		  const id = `${descriptor.groupId}-${descriptor.controlId}`;
		  const [draft, setDraft] = (0, import_react12.useState)(null);
		  const [hexDraft, setHexDraft] = (0, import_react12.useState)(null);
		  switch (descriptor.kind) {
		    case "slider": {
		      const numeric = Number(value);
		      const shown = Number.isFinite(numeric) ? numeric : descriptor.min ?? 0;
		      const display = draft ?? String(shown);
		      return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-control dp-tweak-control", "data-dp-control": descriptor.controlId, "data-dp-control-kind": "slider", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-control-label", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("label", { htmlFor: `${id}-range`, children: descriptor.label }),
		          /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("span", { className: "dp-tweak-number-wrap", children: [
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		              "input",
		              {
		                className: "dp-tweak-number",
		                "data-dp-tweak-number": descriptor.controlId,
		                type: "number",
		                min: descriptor.min,
		                max: descriptor.max,
		                step: descriptor.step,
		                value: display,
		                disabled,
		                "aria-label": `${descriptor.label} ${t("tweaks.numberLabel")}`,
		                onChange: (event) => {
		                  const raw = event.target.value;
		                  setDraft(raw);
		                  if (raw.trim().length === 0) return;
		                  const parsed = Number(raw);
		                  if (Number.isFinite(parsed)) onChange(descriptor, parsed, "number");
		                },
		                onBlur: () => {
		                  setDraft(null);
		                  if (draft !== null && draft.trim().length > 0) {
		                    const parsed = Number(draft);
		                    if (Number.isFinite(parsed)) onChange(descriptor, parsed, "number");
		                  }
		                }
		              }
		            ),
		            descriptor.unit !== void 0 && descriptor.unit.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "dp-control-value", children: descriptor.unit }) : null
		          ] })
		        ] }),
		        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		          "input",
		          {
		            id: `${id}-range`,
		            className: "dp-tweak-range",
		            "data-dp-tweak-range": descriptor.controlId,
		            type: "range",
		            min: descriptor.min,
		            max: descriptor.max,
		            step: descriptor.step,
		            value: shown,
		            disabled,
		            "aria-label": descriptor.label,
		            onChange: (event) => onChange(descriptor, Number(event.target.value), "range")
		          }
		        )
		      ] });
		    }
		    case "color": {
		      const shown = String(value);
		      const hexShown = hexDraft ?? shown;
		      const invalid = hexDraft !== null && normalizeColor(hexDraft) === void 0;
		      return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-control dp-control-row dp-tweak-control", "data-dp-control": descriptor.controlId, "data-dp-control-kind": "color", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("label", { className: "dp-control-label", htmlFor: `${id}-color`, children: descriptor.label }),
		        /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("span", { className: "dp-color", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		            "input",
		            {
		              id: `${id}-color`,
		              "data-dp-tweak-color": descriptor.controlId,
		              type: "color",
		              value: /^#[0-9a-f]{6}$/.test(shown) ? shown : "#000000",
		              disabled,
		              "aria-label": descriptor.label,
		              onChange: (event) => {
		                setHexDraft(null);
		                onChange(descriptor, event.target.value, "color");
		              }
		            }
		          ),
		          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		            "input",
		            {
		              className: `dp-tweak-hex${invalid ? " is-invalid" : ""}`,
		              "data-dp-tweak-hex": descriptor.controlId,
		              type: "text",
		              value: hexShown,
		              maxLength: 7,
		              spellCheck: false,
		              disabled,
		              "aria-label": `${descriptor.label} ${t("tweaks.hexLabel")}`,
		              "aria-invalid": invalid ? "true" : void 0,
		              onChange: (event) => {
		                const raw = event.target.value;
		                setHexDraft(raw);
		                const normalized = normalizeColor(raw);
		                if (normalized !== void 0) onChange(descriptor, normalized, "hex");
		              },
		              onBlur: () => setHexDraft(null)
		            }
		          )
		        ] })
		      ] });
		    }
		    case "toggle":
		      return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-control dp-control-row dp-tweak-control", "data-dp-control": descriptor.controlId, "data-dp-control-kind": "toggle", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("label", { className: "dp-control-label", htmlFor: `${id}-toggle`, children: descriptor.label }),
		        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		          "input",
		          {
		            id: `${id}-toggle`,
		            "data-dp-tweak-toggle": descriptor.controlId,
		            type: "checkbox",
		            checked: Boolean(value),
		            disabled,
		            onChange: (event) => onChange(descriptor, event.target.checked, "toggle")
		          }
		        )
		      ] });
		    case "select":
		      return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-control dp-control-row dp-tweak-control", "data-dp-control": descriptor.controlId, "data-dp-control-kind": "select", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("label", { className: "dp-control-label", htmlFor: `${id}-select`, children: descriptor.label }),
		        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		          "select",
		          {
		            id: `${id}-select`,
		            "data-dp-tweak-select": descriptor.controlId,
		            value: String(value),
		            disabled,
		            onChange: (event) => onChange(descriptor, event.target.value, "select"),
		            children: (descriptor.options ?? []).map((option) => /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("option", { value: option.value, children: option.label }, option.value))
		          }
		        )
		      ] });
		  }
		}
		function TweakStudio(props) {
		  const { t, groups, designKey } = props;
		  const descriptors = (0, import_react12.useMemo)(() => describeTweaks(groups), [groups]);
		  const visibleGroups = (0, import_react12.useMemo)(
		    () => groups.filter((group) => group.visible && group.controls.length > 0),
		    [groups]
		  );
		  const controlIdsKey = (0, import_react12.useMemo)(() => descriptors.list.map((descriptor) => descriptor.controlId).join(","), [descriptors]);
		  const [pending, setPending] = (0, import_react12.useState)({});
		  const [historyState, setHistoryState] = (0, import_react12.useState)({ entries: [], index: 0, lastAt: 0 });
		  const [section, setSection] = (0, import_react12.useState)(null);
		  const [previewSaved, setPreviewSaved] = (0, import_react12.useState)(null);
		  const [snapshotA, setSnapshotA] = (0, import_react12.useState)(null);
		  const [jsonText, setJsonText] = (0, import_react12.useState)("");
		  const [jsonDirty, setJsonDirty] = (0, import_react12.useState)(false);
		  const [jsonMessage, setJsonMessage] = (0, import_react12.useState)(null);
		  const [urlMessage, setUrlMessage] = (0, import_react12.useState)(null);
		  const [urlEpoch, setUrlEpoch] = (0, import_react12.useState)(0);
		  const panelRef = (0, import_react12.useRef)(null);
		  const urlInputRef = (0, import_react12.useRef)(null);
		  const previousFocusRef = (0, import_react12.useRef)(null);
		  const pendingRef = (0, import_react12.useRef)({});
		  const historyRef = (0, import_react12.useRef)({ entries: [], index: 0, lastAt: 0 });
		  const descriptorsRef = (0, import_react12.useRef)(descriptors);
		  const valuesRef = (0, import_react12.useRef)({});
		  const previewSavedRef = (0, import_react12.useRef)(null);
		  const historyKeyRef = (0, import_react12.useRef)("__unset__");
		  const resetKeyRef = (0, import_react12.useRef)("__unset__");
		  const externalEpochRef = (0, import_react12.useRef)(props.externalEpoch ?? 0);
		  const onSetRef = (0, import_react12.useRef)(props.onSet);
		  const onResetRef = (0, import_react12.useRef)(props.onReset);
		  const onCaptureRef = (0, import_react12.useRef)(props.onCapture);
		  const onCloseRef = (0, import_react12.useRef)(props.onClose);
		  const onToastRef = (0, import_react12.useRef)(props.onToast);
		  const copyTextRef = (0, import_react12.useRef)(props.copyText);
		  const onImportSettingsRef = (0, import_react12.useRef)(props.onImportSettings);
		  const undoRef = (0, import_react12.useRef)(() => false);
		  const redoRef = (0, import_react12.useRef)(() => false);
		  const pendingValues = (0, import_react12.useMemo)(() => {
		    const overrides = {};
		    for (const [controlId, override] of Object.entries(pending)) overrides[controlId] = override.value;
		    return overrides;
		  }, [pending]);
		  const values = (0, import_react12.useMemo)(() => currentTweakValues(descriptors, pendingValues), [descriptors, pendingValues]);
		  descriptorsRef.current = descriptors;
		  valuesRef.current = values;
		  onSetRef.current = props.onSet;
		  onResetRef.current = props.onReset;
		  onCaptureRef.current = props.onCapture;
		  onCloseRef.current = props.onClose;
		  onToastRef.current = props.onToast;
		  copyTextRef.current = props.copyText;
		  onImportSettingsRef.current = props.onImportSettings;
		  const extraSettings = props.extraSettings;
		  const commitHistory = (0, import_react12.useCallback)((next) => {
		    historyRef.current = next;
		    setHistoryState(next);
		  }, []);
		  const reconcilePending = (0, import_react12.useCallback)((dropOld) => {
		    const previous = pendingRef.current;
		    const ids = Object.keys(previous);
		    if (ids.length === 0) return;
		    const now = Date.now();
		    let changed = false;
		    const next = { ...previous };
		    for (const controlId of ids) {
		      const override = previous[controlId];
		      const descriptor = descriptorsRef.current.byId.get(controlId);
		      if (descriptor === void 0 || Object.is(descriptor.value, override.value) || dropOld && now - override.at > TWEAK_COALESCE_MS + 200) {
		        delete next[controlId];
		        changed = true;
		      }
		    }
		    if (!changed) return;
		    pendingRef.current = next;
		    setPending(next);
		  }, []);
		  (0, import_react12.useEffect)(() => {
		    reconcilePending(false);
		  }, [descriptors, reconcilePending]);
		  (0, import_react12.useEffect)(() => {
		    if (Object.keys(pending).length === 0) return void 0;
		    const timer = window.setTimeout(() => reconcilePending(true), 900);
		    return () => window.clearTimeout(timer);
		  }, [pending, reconcilePending]);
		  (0, import_react12.useEffect)(() => {
		    const epoch = props.externalEpoch ?? 0;
		    if (epoch === externalEpochRef.current) return;
		    externalEpochRef.current = epoch;
		    pendingRef.current = {};
		    setPending({});
		  }, [props.externalEpoch]);
		  (0, import_react12.useEffect)(() => {
		    if (controlIdsKey !== historyKeyRef.current || (props.resetKey ?? "") !== resetKeyRef.current) {
		      historyKeyRef.current = controlIdsKey;
		      resetKeyRef.current = props.resetKey ?? "";
		      const baseline = currentTweakValues(descriptorsRef.current, {});
		      pendingRef.current = {};
		      valuesRef.current = baseline;
		      setPending({});
		      commitHistory(initialHistory(baseline));
		      previewSavedRef.current = null;
		      setPreviewSaved(null);
		      setSnapshotA(null);
		      setJsonDirty(false);
		      return;
		    }
		    if (previewSavedRef.current !== null) return;
		    const history = historyRef.current;
		    if (history.entries.length === 0) return;
		    if (Object.keys(pendingRef.current).length > 0) return;
		    const current2 = history.entries[Math.min(history.index, history.entries.length - 1)];
		    if (current2 !== void 0 && tweakValuesEqual(current2, values)) return;
		    commitHistory(initialHistory(values));
		  }, [controlIdsKey, props.resetKey, values, commitHistory]);
		  (0, import_react12.useEffect)(() => {
		    if (section !== "json" || jsonDirty) return;
		    setJsonText(stringifyTweakJson(descriptors, values, designKey, extraSettings));
		  }, [section, jsonDirty, descriptors, values, designKey, extraSettings]);
		  (0, import_react12.useEffect)(() => {
		    previousFocusRef.current = document.activeElement;
		    panelRef.current?.focus?.();
		    return () => {
		      const previous = previousFocusRef.current;
		      const active = document.activeElement;
		      if (previous !== null && (active === null || active === document.body || panelRef.current?.contains(active) === true)) {
		        previous.focus?.();
		      }
		    };
		  }, []);
		  (0, import_react12.useEffect)(
		    () => () => {
		      const saved = previewSavedRef.current;
		      if (saved === null) return;
		      previewSavedRef.current = null;
		      for (const descriptor of descriptorsRef.current.list) {
		        const target = saved[descriptor.controlId] ?? descriptor.defaultValue;
		        if (!Object.is(descriptor.value, target)) onSetRef.current(descriptor.groupId, descriptor.controlId, target);
		      }
		    },
		    []
		  );
		  const setPendingFor = (0, import_react12.useCallback)((targets) => {
		    const now = Date.now();
		    const next = { ...pendingRef.current };
		    for (const [controlId, value] of Object.entries(targets)) next[controlId] = { value, at: now };
		    pendingRef.current = next;
		    setPending(next);
		  }, []);
		  const applyTarget = (0, import_react12.useCallback)(
		    (target, options = {}) => {
		      const set = descriptorsRef.current;
		      const current2 = valuesRef.current;
		      const nextValues = {};
		      const updates = [];
		      for (const descriptor of set.list) {
		        const value = target[descriptor.controlId] ?? current2[descriptor.controlId] ?? descriptor.defaultValue;
		        nextValues[descriptor.controlId] = value;
		        if (!Object.is(value, current2[descriptor.controlId] ?? descriptor.defaultValue)) {
		          updates.push({ groupId: descriptor.groupId, controlId: descriptor.controlId, value });
		        }
		      }
		      if (updates.length === 0) return 0;
		      setPendingFor(Object.fromEntries(updates.map((update) => [update.controlId, update.value])));
		      valuesRef.current = nextValues;
		      if (options.record !== false) commitHistory(recordHistory(historyRef.current, nextValues));
		      for (const update of updates) onSetRef.current(update.groupId, update.controlId, update.value);
		      return updates.length;
		    },
		    [commitHistory, setPendingFor]
		  );
		  const change = (0, import_react12.useCallback)(
		    (descriptor, raw, source) => {
		      if (previewSavedRef.current !== null) return false;
		      const normalized = normalizeTweakValue(descriptor, raw);
		      if (normalized === void 0) return false;
		      const value = normalized.value;
		      const current2 = valuesRef.current;
		      if (Object.is(value, current2[descriptor.controlId])) return true;
		      const now = Date.now();
		      const nextPending = { ...pendingRef.current, [descriptor.controlId]: { value, at: now } };
		      pendingRef.current = nextPending;
		      setPending(nextPending);
		      const nextValues = { ...current2, [descriptor.controlId]: value };
		      valuesRef.current = nextValues;
		      commitHistory(
		        recordHistory(historyRef.current, nextValues, {
		          coalesceKey: coalesceKeyFor(descriptor, source),
		          now
		        })
		      );
		      onSetRef.current(descriptor.groupId, descriptor.controlId, value);
		      return true;
		    },
		    [commitHistory]
		  );
		  const undo = (0, import_react12.useCallback)(() => {
		    if (previewSavedRef.current !== null) return false;
		    const step = undoHistory(historyRef.current);
		    if (step.values === void 0) return false;
		    commitHistory(step.history);
		    applyTarget(step.values, { record: false });
		    return true;
		  }, [applyTarget, commitHistory]);
		  const redo = (0, import_react12.useCallback)(() => {
		    if (previewSavedRef.current !== null) return false;
		    const step = redoHistory(historyRef.current);
		    if (step.values === void 0) return false;
		    commitHistory(step.history);
		    applyTarget(step.values, { record: false });
		    return true;
		  }, [applyTarget, commitHistory]);
		  undoRef.current = undo;
		  redoRef.current = redo;
		  const resetGroup = (0, import_react12.useCallback)(
		    (groupId) => {
		      if (previewSavedRef.current !== null) return;
		      const set = descriptorsRef.current;
		      const controls = set.byGroup.get(groupId) ?? [];
		      if (controls.length === 0) {
		        onResetRef.current(groupId);
		        return;
		      }
		      const target = { ...valuesRef.current };
		      for (const descriptor of controls) target[descriptor.controlId] = descriptor.defaultValue;
		      setPendingFor(Object.fromEntries(controls.map((descriptor) => [descriptor.controlId, descriptor.defaultValue])));
		      valuesRef.current = target;
		      commitHistory(recordHistory(historyRef.current, target));
		      onResetRef.current(groupId);
		    },
		    [commitHistory, setPendingFor]
		  );
		  const resetAll = (0, import_react12.useCallback)(() => {
		    if (previewSavedRef.current !== null) return;
		    const set = descriptorsRef.current;
		    const defaults = defaultTweakValues(set);
		    const target = { ...valuesRef.current, ...defaults };
		    setPendingFor(defaults);
		    valuesRef.current = target;
		    commitHistory(recordHistory(historyRef.current, target));
		    for (const group of set.groups) {
		      if (group.controlIds.length > 0) onResetRef.current(group.id);
		    }
		  }, [commitHistory, setPendingFor]);
		  const togglePreviewDefaults = (0, import_react12.useCallback)(() => {
		    if (previewSavedRef.current !== null) {
		      const saved2 = previewSavedRef.current;
		      previewSavedRef.current = null;
		      setPreviewSaved(null);
		      applyTarget(saved2, { record: false });
		      return;
		    }
		    const saved = { ...valuesRef.current };
		    previewSavedRef.current = saved;
		    setPreviewSaved(saved);
		    setSection("compare");
		    const set = descriptorsRef.current;
		    const defaults = defaultTweakValues(set);
		    const updates = [];
		    const nextValues = {};
		    for (const descriptor of set.list) {
		      const value = defaults[descriptor.controlId] ?? descriptor.defaultValue;
		      nextValues[descriptor.controlId] = value;
		      if (!Object.is(value, valuesRef.current[descriptor.controlId] ?? descriptor.defaultValue)) {
		        updates.push({ groupId: descriptor.groupId, controlId: descriptor.controlId, value });
		      }
		    }
		    setPendingFor(Object.fromEntries(updates.map((update) => [update.controlId, update.value])));
		    valuesRef.current = nextValues;
		    for (const update of updates) onSetRef.current(update.groupId, update.controlId, update.value);
		  }, [applyTarget, setPendingFor]);
		  const previewing = previewSaved !== null;
		  const effectiveValues = previewing && previewSaved !== null ? previewSaved : values;
		  const changedCount = (0, import_react12.useMemo)(() => changedFromDefaults(descriptors, effectiveValues).length, [descriptors, effectiveValues]);
		  const diffs = (0, import_react12.useMemo)(() => changedFromDefaults(descriptors, effectiveValues), [descriptors, effectiveValues]);
		  const abDiffs = (0, import_react12.useMemo)(
		    () => snapshotA === null ? [] : diffTweakValues(descriptors, snapshotA.values, effectiveValues),
		    [descriptors, snapshotA, effectiveValues]
		  );
		  const jsonErrorText = (0, import_react12.useCallback)(
		    (error) => error === "unsupported-version" ? t("tweaks.jsonUnsupported") : error === "invalid-shape" ? t("tweaks.jsonInvalidShape") : t("tweaks.jsonInvalid"),
		    [t]
		  );
		  const applyJsonText = (0, import_react12.useCallback)(
		    (text) => {
		      if (previewSavedRef.current !== null) return false;
		      const parsed = parseTweakJson(text);
		      if (!parsed.ok) {
		        setJsonMessage({ text: jsonErrorText(parsed.error), tone: "error" });
		        return false;
		      }
		      const result = applyTweakPayload(descriptorsRef.current, parsed.payload);
		      if (result.applied === 0) {
		        setJsonMessage({ text: t("tweaks.jsonNothing"), tone: "error" });
		        return false;
		      }
		      if (onImportSettingsRef.current !== void 0 && (parsed.extras.tokens !== void 0 || parsed.extras.screen !== void 0 || parsed.extras.state !== void 0)) {
		        onImportSettingsRef.current(parsed.extras);
		      }
		      const target = { ...valuesRef.current, ...result.values };
		      applyTarget(target, { record: true });
		      setJsonMessage({
		        text: t("tweaks.jsonApplied", { applied: result.applied, ignored: result.ignored }),
		        tone: result.ignored > 0 ? "info" : "info"
		      });
		      return true;
		    },
		    [applyTarget, jsonErrorText, t]
		  );
		  const copyJson = (0, import_react12.useCallback)(async () => {
		    const text = stringifyTweakJson(descriptorsRef.current, valuesRef.current, designKey, extraSettings);
		    const copied = await (copyTextRef.current ?? defaultCopyText)(text);
		    setJsonMessage({ text: copied ? t("tweaks.jsonCopied") : t("tweaks.jsonCopyFailed"), tone: copied ? "info" : "error" });
		    if (copied) onToastRef.current?.(t("tweaks.jsonCopied"), "info");
		  }, [designKey, extraSettings, t]);
		  const downloadJson = (0, import_react12.useCallback)(() => {
		    const text = stringifyTweakJson(descriptorsRef.current, valuesRef.current, designKey, extraSettings);
		    const name = tweakFileName(designKey);
		    if (downloadTextFile(name, text)) {
		      setJsonMessage({ text: t("tweaks.jsonDownloaded", { name }), tone: "info" });
		    } else {
		      setJsonMessage({ text: t("tweaks.jsonCopyFailed"), tone: "error" });
		    }
		  }, [designKey, extraSettings, t]);
		  const importJsonFile = (0, import_react12.useCallback)(
		    async (file) => {
		      let text;
		      try {
		        text = await file.text();
		      } catch {
		        setJsonMessage({ text: t("tweaks.jsonInvalid"), tone: "error" });
		        return;
		      }
		      setJsonText(text);
		      setJsonDirty(false);
		      const ok = applyJsonText(text);
		      if (ok) {
		        setJsonText(stringifyTweakJson(descriptorsRef.current, { ...valuesRef.current }, designKey, extraSettings));
		      }
		    },
		    [applyJsonText, designKey, extraSettings, t]
		  );
		  const urlPayload = (0, import_react12.useMemo)(
		    () => buildTweakPayload(descriptors, effectiveValues, { design: designKey, changedOnly: true }),
		    [descriptors, effectiveValues, designKey]
		  );
		  const urlBuild = (0, import_react12.useMemo)(
		    () => buildTweakUrl(typeof window === "undefined" ? "" : window.location.href, urlPayload),
		    [urlPayload, urlEpoch]
		  );
		  (0, import_react12.useEffect)(() => {
		    if (section !== "url" || previewing) return;
		    const payload = buildTweakPayload(descriptorsRef.current, valuesRef.current, { design: designKey, changedOnly: true });
		    const built = buildTweakUrl(window.location.href, payload);
		    if (!built.ok || built.url === window.location.href) return;
		    try {
		      window.history.replaceState(null, "", built.url);
		    } catch {
		      return;
		    }
		    setUrlEpoch((value) => value + 1);
		  }, [section, previewing, designKey, urlPayload]);
		  const copyLink = (0, import_react12.useCallback)(async () => {
		    const payload = buildTweakPayload(descriptorsRef.current, valuesRef.current, { design: designKey, changedOnly: true });
		    const built = buildTweakUrl(window.location.href, payload);
		    if (!built.ok) {
		      setUrlMessage({ text: t("tweaks.linkTooLong"), tone: "error" });
		      return;
		    }
		    if (window.location.href !== built.url) {
		      try {
		        window.history.replaceState(null, "", built.url);
		      } catch {
		      }
		      window.dispatchEvent(new Event("dp-tweak-url"));
		      setUrlEpoch((value) => value + 1);
		    }
		    const copied = await (copyTextRef.current ?? defaultCopyText)(built.url);
		    setUrlMessage({ text: copied ? t("tweaks.linkCopied") : t("tweaks.linkCopyFailed"), tone: copied ? "info" : "error" });
		    if (!copied) {
		      urlInputRef.current?.focus();
		      urlInputRef.current?.select();
		    }
		  }, [designKey, t]);
		  const clearLink = (0, import_react12.useCallback)(() => {
		    const cleared = clearTweakUrl(window.location.href);
		    try {
		      window.history.replaceState(null, "", cleared);
		    } catch {
		    }
		    window.dispatchEvent(new Event("dp-tweak-url"));
		    setUrlEpoch((value) => value + 1);
		    setUrlMessage({ text: t("tweaks.linkCleared"), tone: "info" });
		  }, [t]);
		  const captureA = (0, import_react12.useCallback)(() => {
		    setSnapshotA({
		      values: { ...valuesRef.current },
		      ...props.variant?.name === void 0 ? {} : { variant: props.variant.name }
		    });
		    setSection("compare");
		    onToastRef.current?.(t("tweaks.capturedA"), "info");
		  }, [props.variant, t]);
		  const applyA = (0, import_react12.useCallback)(() => {
		    if (snapshotA === null) return;
		    setSection("compare");
		    if (snapshotA.variant !== void 0) props.onSelectVariant?.(snapshotA.variant);
		    applyTarget(snapshotA.values, { record: true });
		  }, [applyTarget, props.onSelectVariant, snapshotA]);
		  const clearA = (0, import_react12.useCallback)(() => {
		    setSnapshotA(null);
		  }, []);
		  const toggleSection = (0, import_react12.useCallback)(
		    (next) => {
		      if (previewSavedRef.current !== null && next !== "compare") return;
		      if (section === next) {
		        setSection(null);
		        return;
		      }
		      if (next === "json") {
		        setJsonDirty(false);
		        setJsonMessage(null);
		        setJsonText(stringifyTweakJson(descriptorsRef.current, valuesRef.current, designKey, extraSettings));
		      } else if (next === "url") {
		        setUrlMessage(null);
		        const payload = buildTweakPayload(descriptorsRef.current, valuesRef.current, { design: designKey, changedOnly: true });
		        const built = buildTweakUrl(window.location.href, payload);
		        if (built.ok && built.url !== window.location.href) {
		          try {
		            window.history.replaceState(null, "", built.url);
		          } catch {
		          }
		          setUrlEpoch((value) => value + 1);
		        }
		      }
		      setSection(next);
		    },
		    [designKey, extraSettings, section]
		  );
		  (0, import_react12.useEffect)(() => {
		    const onKeyDown = (event) => {
		      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
		      const target = event.target;
		      const tag = target?.tagName ?? "";
		      if (target?.isContentEditable === true) return;
		      if (tag === "TEXTAREA" || tag === "SELECT") return;
		      if (tag === "INPUT") {
		        const type = target.type;
		        if (!["range", "number", "checkbox", "color", "file"].includes(type)) return;
		      }
		      const key = event.key.toLowerCase();
		      if (key === "z" && !event.shiftKey) {
		        if (undoRef.current()) {
		          event.preventDefault();
		          event.stopPropagation();
		        }
		      } else if (key === "z" && event.shiftKey || key === "y") {
		        if (redoRef.current()) {
		          event.preventDefault();
		          event.stopPropagation();
		        }
		      }
		    };
		    window.addEventListener("keydown", onKeyDown);
		    return () => window.removeEventListener("keydown", onKeyDown);
		  }, []);
		  const onPanelKeyDown = (event) => {
		    if (event.key === "Escape") {
		      event.preventDefault();
		      event.stopPropagation();
		      onCloseRef.current();
		      return;
		    }
		    if (event.key !== "Tab") return;
		    const panel = panelRef.current;
		    if (!panel) return;
		    const focusable = [...panel.querySelectorAll(
		      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
		    )].filter((element) => element.getClientRects().length > 0);
		    if (focusable.length === 0) {
		      event.preventDefault();
		      return;
		    }
		    const first = focusable[0];
		    const last = focusable[focusable.length - 1];
		    const active = document.activeElement;
		    if (event.shiftKey && (active === first || active === panel)) {
		      event.preventDefault();
		      last.focus();
		    } else if (!event.shiftKey && active === last) {
		      event.preventDefault();
		      first.focus();
		    }
		  };
		  const historyIndex = historyState.index;
		  const historyLength = historyState.entries.length;
		  const canUndo = !previewing && historyLength > 0 && historyIndex > 0;
		  const canRedo = !previewing && historyLength > 0 && historyIndex < historyLength - 1;
		  const captureTarget = props.captureTarget ?? null;
		  const canCapture = !previewing && captureTarget !== null && props.onCapture !== void 0;
		  const variantName = props.variant?.name;
		  return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
		    "section",
		    {
		      ref: panelRef,
		      className: "dp-tweaks dp-tweak-studio",
		      "aria-label": t("tweaks.title"),
		      role: "dialog",
		      "data-dp-tweak-studio": "",
		      "data-dp-preview-defaults": previewing ? "true" : void 0,
		      "data-dp-tweak-section": section ?? "none",
		      tabIndex: -1,
		      onKeyDown: onPanelKeyDown,
		      children: [
		        /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("header", { className: "dp-sheet-head dp-tweak-studio-head", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "dp-sheet-title", children: t("tweaks.title") }),
		          /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("span", { className: "dp-tweak-meta", "data-dp-tweak-meta": "", children: [
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { "data-dp-tweak-count": String(descriptors.list.length), children: t("tweaks.controlCount", { count: descriptors.list.length }) }),
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { "data-dp-tweak-changed": String(changedCount), children: t("tweaks.changedCount", { count: changedCount }) }),
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		              "span",
		              {
		                "data-dp-history-index": String(historyIndex),
		                "data-dp-history-length": String(historyLength),
		                title: t("tweaks.historyHint"),
		                children: t("tweaks.historyStep", { index: Math.min(historyIndex + 1, Math.max(1, historyLength)), total: Math.max(1, historyLength) })
		              }
		            )
		          ] }),
		          /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-head-actions", children: [
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		              "button",
		              {
		                type: "button",
		                className: "dp-icon-btn dp-tweak-undo",
		                "data-dp-action": "undo",
		                "aria-label": t("tweaks.undo"),
		                "aria-keyshortcuts": "Control+Z Meta+Z",
		                title: `${t("tweaks.undo")} (Ctrl/\u2318+Z)`,
		                disabled: !canUndo,
		                onClick: undo,
		                children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Icon, { name: "undo", size: 14 })
		              }
		            ),
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		              "button",
		              {
		                type: "button",
		                className: "dp-icon-btn dp-tweak-redo",
		                "data-dp-action": "redo",
		                "aria-label": t("tweaks.redo"),
		                "aria-keyshortcuts": "Control+Shift+Z Meta+Shift+Z Control+Y",
		                title: `${t("tweaks.redo")} (Shift+Ctrl/\u2318+Z)`,
		                disabled: !canRedo,
		                onClick: redo,
		                children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Icon, { name: "reopen", size: 14 })
		              }
		            ),
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		              "button",
		              {
		                type: "button",
		                className: "dp-secondary dp-tweak-reset-all",
		                "data-dp-action": "reset-all",
		                "aria-label": t("tweaks.resetAll"),
		                disabled: previewing,
		                onClick: resetAll,
		                children: t("tweaks.resetAll")
		              }
		            ),
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
		              "button",
		              {
		                type: "button",
		                className: "dp-secondary dp-tweak-capture",
		                "data-dp-action": "capture",
		                disabled: !canCapture,
		                title: captureTarget === null ? t("tweaks.captureNoTarget") : t("tweaks.captureTitle", { target: captureTarget }),
		                onClick: () => onCaptureRef.current?.(),
		                children: [
		                  /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Icon, { name: "camera", size: 12 }),
		                  t("tweaks.capture")
		                ]
		              }
		            ),
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		              "button",
		              {
		                type: "button",
		                className: "dp-icon-btn",
		                "data-dp-action": "close-studio",
		                "aria-label": t("common.close"),
		                onClick: () => onCloseRef.current(),
		                children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Icon, { name: "close", size: 14 })
		              }
		            )
		          ] })
		        ] }),
		        /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-toolbar", role: "group", "aria-label": t("tweaks.tools"), children: [
		          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		            "button",
		            {
		              type: "button",
		              className: `dp-tweak-tool${section === "json" ? " is-active" : ""}`,
		              "data-dp-action": "json",
		              "aria-expanded": section === "json",
		              "aria-pressed": section === "json",
		              disabled: previewing,
		              onClick: () => toggleSection("json"),
		              children: t("tweaks.json")
		            }
		          ),
		          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		            "button",
		            {
		              type: "button",
		              className: `dp-tweak-tool${section === "url" ? " is-active" : ""}`,
		              "data-dp-action": "url",
		              "aria-expanded": section === "url",
		              "aria-pressed": section === "url",
		              disabled: previewing,
		              onClick: () => toggleSection("url"),
		              children: t("tweaks.url")
		            }
		          ),
		          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		            "button",
		            {
		              type: "button",
		              className: `dp-tweak-tool${section === "compare" ? " is-active" : ""}`,
		              "data-dp-action": "compare",
		              "aria-expanded": section === "compare",
		              "aria-pressed": section === "compare",
		              onClick: () => toggleSection("compare"),
		              children: t("tweaks.compare")
		            }
		          ),
		          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "dp-tweak-spacer" }),
		          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		            "span",
		            {
		              className: `dp-tweak-capture-target${captureTarget === null ? " is-empty" : ""}`,
		              "data-dp-capture-target": captureTarget ?? "",
		              title: captureTarget === null ? t("tweaks.captureNoTarget") : t("tweaks.captureTitle", { target: captureTarget }),
		              children: captureTarget === null ? t("tweaks.noCaptureTarget") : t("tweaks.captureTarget", { target: captureTarget })
		            }
		          )
		        ] }),
		        /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-body", children: [
		          previewing ? /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-preview-banner", role: "status", "data-dp-preview-banner": "", children: [
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { children: t("tweaks.previewDefaultsHint") }),
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("button", { type: "button", className: "dp-link-btn", "data-dp-action": "preview-exit", onClick: togglePreviewDefaults, children: t("tweaks.showCurrent") })
		          ] }) : null,
		          section === "json" ? /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-section", "data-dp-section": "json", children: [
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-section-head", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("h4", { children: t("tweaks.jsonTitle") }),
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { children: t("tweaks.jsonHint") })
		            ] }),
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		              "textarea",
		              {
		                className: "dp-tweak-json-text",
		                "data-dp-tweak-json-text": "",
		                "aria-label": t("tweaks.jsonLabel"),
		                value: jsonText,
		                rows: 7,
		                spellCheck: false,
		                readOnly: previewing,
		                onChange: (event) => {
		                  setJsonText(event.target.value);
		                  setJsonDirty(true);
		                  setJsonMessage(null);
		                }
		              }
		            ),
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-row", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		                "button",
		                {
		                  type: "button",
		                  className: "dp-secondary",
		                  "data-dp-action": "copy-json",
		                  disabled: previewing,
		                  onClick: () => void copyJson(),
		                  children: t("tweaks.copyJson")
		                }
		              ),
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		                "button",
		                {
		                  type: "button",
		                  className: "dp-secondary",
		                  "data-dp-action": "download-json",
		                  disabled: previewing,
		                  onClick: downloadJson,
		                  children: t("tweaks.downloadJson")
		                }
		              ),
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("label", { className: `dp-secondary dp-tweak-file${previewing ? " is-disabled" : ""}`, children: [
		                /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { children: t("tweaks.importFile") }),
		                /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		                  "input",
		                  {
		                    type: "file",
		                    accept: "application/json,.json",
		                    "data-dp-tweak-json-file": "",
		                    "aria-label": t("tweaks.importFileLabel"),
		                    disabled: previewing,
		                    onChange: (event) => {
		                      const file = event.target.files?.[0];
		                      event.target.value = "";
		                      if (file !== void 0) void importJsonFile(file);
		                    }
		                  }
		                )
		              ] }),
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		                "button",
		                {
		                  type: "button",
		                  className: "dp-secondary dp-tweak-apply-json",
		                  "data-dp-action": "apply-json",
		                  disabled: previewing,
		                  onClick: () => {
		                    const ok = applyJsonText(jsonText);
		                    if (ok) {
		                      setJsonDirty(false);
		                      setJsonText(stringifyTweakJson(descriptorsRef.current, valuesRef.current, designKey, extraSettings));
		                    }
		                  },
		                  children: t("tweaks.applyJson")
		                }
		              ),
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		                "button",
		                {
		                  type: "button",
		                  className: "dp-link-btn",
		                  "data-dp-action": "refresh-json",
		                  disabled: previewing,
		                  onClick: () => {
		                    setJsonDirty(false);
		                    setJsonMessage(null);
		                    setJsonText(stringifyTweakJson(descriptorsRef.current, valuesRef.current, designKey, extraSettings));
		                  },
		                  children: t("tweaks.refreshJson")
		                }
		              )
		            ] }),
		            jsonMessage !== null ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: `dp-tweak-message${jsonMessage.tone === "error" ? " is-error" : ""}`, role: "status", "data-dp-json-message": "", children: jsonMessage.text }) : null
		          ] }) : null,
		          section === "url" ? /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-section", "data-dp-section": "url", children: [
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-section-head", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("h4", { children: t("tweaks.urlTitle") }),
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { children: t("tweaks.urlHint") })
		            ] }),
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		              "input",
		              {
		                ref: urlInputRef,
		                className: "dp-tweak-url",
		                "data-dp-tweak-url": "",
		                type: "text",
		                readOnly: true,
		                "aria-label": t("tweaks.linkLabel"),
		                value: urlBuild.ok ? urlBuild.url : "",
		                placeholder: urlBuild.ok ? void 0 : t("tweaks.linkTooLong"),
		                onFocus: (event) => event.currentTarget.select()
		              }
		            ),
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-row", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
		                "button",
		                {
		                  type: "button",
		                  className: "dp-secondary",
		                  "data-dp-action": "copy-link",
		                  disabled: !urlBuild.ok || previewing,
		                  onClick: () => void copyLink(),
		                  children: [
		                    /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Icon, { name: "copy", size: 12 }),
		                    t("tweaks.copyLink")
		                  ]
		                }
		              ),
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		                "button",
		                {
		                  type: "button",
		                  className: "dp-secondary",
		                  "data-dp-action": "clear-link",
		                  disabled: previewing,
		                  onClick: clearLink,
		                  children: t("tweaks.clearLink")
		                }
		              ),
		              variantName !== void 0 && variantName.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "dp-tweak-variant-note", "data-dp-tweak-variant": variantName, children: t("tweaks.variantCurrent", { variant: variantName }) }) : null
		            ] }),
		            !urlBuild.ok ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "dp-tweak-message is-error", role: "status", "data-dp-url-message": "", children: t("tweaks.linkTooLong") }) : urlMessage !== null ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: `dp-tweak-message${urlMessage.tone === "error" ? " is-error" : ""}`, role: "status", "data-dp-url-message": "", children: urlMessage.text }) : null
		          ] }) : null,
		          section === "compare" ? /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-section", "data-dp-section": "compare", children: [
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-section-head", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("h4", { children: t("tweaks.compareTitle") }),
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { children: diffs.length === 0 ? t("tweaks.compareSame") : t("tweaks.compareSummary", { changed: diffs.length, total: descriptors.list.length }) }),
		              variantName !== void 0 && variantName.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "dp-tweak-variant-note", "data-dp-tweak-variant-current": variantName, children: t("tweaks.variantCurrent", { variant: variantName }) }) : null
		            ] }),
		            props.variant?.names !== void 0 && props.variant.names.length > 1 && props.onSelectVariant !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-variant-bar", "data-dp-variant-bar": "", role: "group", "aria-label": t("tweaks.variantLabel"), children: [
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "dp-tweak-variant-label", children: t("tweaks.variantLabel") }),
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "dp-tweak-variant-chips", children: props.variant.names.map((name) => {
		                const active = name === variantName;
		                return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		                  "button",
		                  {
		                    type: "button",
		                    className: `dp-tweak-variant-chip${active ? " is-active" : ""}`,
		                    "data-dp-variant-option": name,
		                    "aria-pressed": active,
		                    disabled: previewing,
		                    onClick: () => props.onSelectVariant?.(name),
		                    children: name
		                  },
		                  name
		                );
		              }) })
		            ] }) : null,
		            props.variant?.names !== void 0 && props.variant.names.length > 1 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "dp-tweak-hint", children: t("tweaks.variantCompareHint") }) : null,
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-row", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		                "button",
		                {
		                  type: "button",
		                  className: "dp-secondary dp-tweak-show-defaults",
		                  "data-dp-action": "show-defaults",
		                  "aria-pressed": previewing,
		                  onClick: togglePreviewDefaults,
		                  children: previewing ? t("tweaks.showCurrent") : t("tweaks.showDefaults")
		                }
		              ),
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("button", { type: "button", className: "dp-secondary", "data-dp-action": "capture-a", disabled: previewing, onClick: captureA, children: t("tweaks.captureA") }),
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("button", { type: "button", className: "dp-secondary", "data-dp-action": "apply-a", disabled: snapshotA === null || previewing, onClick: applyA, children: t("tweaks.applyA") }),
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("button", { type: "button", className: "dp-link-btn", "data-dp-action": "clear-a", disabled: snapshotA === null, onClick: clearA, children: t("tweaks.clearA") })
		            ] }),
		            diffs.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-diff", "data-dp-compare-diff": "", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-diff-head", children: [
		                /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { children: t("tweaks.defaultValue") }),
		                /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { children: t("tweaks.currentValue") })
		              ] }),
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("ul", { className: "dp-tweak-diff-list", children: diffs.map((descriptor) => {
		                const current2 = effectiveValues[descriptor.controlId] ?? descriptor.defaultValue;
		                return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("li", { className: "dp-tweak-diff-item", "data-dp-diff-item": descriptor.controlId, children: [
		                  /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("span", { className: "dp-tweak-diff-label", children: [
		                    descriptor.groupLabel,
		                    " / ",
		                    descriptor.label
		                  ] }),
		                  /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "dp-tweak-diff-default", "data-dp-diff-default": String(descriptor.defaultValue), children: formatValue(t, descriptor, descriptor.defaultValue) }),
		                  /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "dp-tweak-diff-arrow", "aria-hidden": "true", children: "\u2192" }),
		                  /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "dp-tweak-diff-current", "data-dp-diff-current": String(current2), children: formatValue(t, descriptor, current2) })
		                ] }, descriptor.controlId);
		              }) })
		            ] }) : null,
		            snapshotA !== null ? /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-diff", "data-dp-snapshot-a": "", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-section-head", children: [
		                /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("h4", { children: snapshotA.variant === void 0 ? t("tweaks.snapshotAPlain") : t("tweaks.snapshotA", { variant: ` ${snapshotA.variant}` }) }),
		                /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { children: abDiffs.length === 0 ? t("tweaks.compareABSame") : t("tweaks.compareAB", { changed: abDiffs.length }) })
		              ] }),
		              abDiffs.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("ul", { className: "dp-tweak-diff-list", children: abDiffs.map((update) => {
		                const descriptor = descriptors.byId.get(update.controlId);
		                if (descriptor === void 0) return null;
		                const aValue = snapshotA.values[update.controlId] ?? descriptor.defaultValue;
		                return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("li", { className: "dp-tweak-diff-item", "data-dp-diff-ab-item": update.controlId, children: [
		                  /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("span", { className: "dp-tweak-diff-label", children: [
		                    descriptor.groupLabel,
		                    " / ",
		                    descriptor.label
		                  ] }),
		                  /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "dp-tweak-diff-default", children: formatValue(t, descriptor, aValue) }),
		                  /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "dp-tweak-diff-arrow", "aria-hidden": "true", children: "\u2192" }),
		                  /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "dp-tweak-diff-current", children: formatValue(t, descriptor, update.value) })
		                ] }, update.controlId);
		              }) }) : null
		            ] }) : /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "dp-tweak-hint", children: t("tweaks.snapshotAHint") })
		          ] }) : null,
		          visibleGroups.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "dp-empty-hint", children: t("tweaks.empty") }) : visibleGroups.map((group) => /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-group", "data-dp-tweak-group": group.id, children: [
		            /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "dp-tweak-head", children: [
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("h4", { children: group.label }),
		              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		                "button",
		                {
		                  type: "button",
		                  className: "dp-link-btn dp-tweak-reset",
		                  "data-dp-action": "reset-group",
		                  "data-dp-group": group.id,
		                  disabled: previewing,
		                  onClick: () => resetGroup(group.id),
		                  children: t("tweaks.reset")
		                }
		              )
		            ] }),
		            group.controls.map((control) => {
		              const descriptor = descriptors.byId.get(control.id);
		              if (descriptor === void 0) return null;
		              return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
		                ControlRow,
		                {
		                  t,
		                  descriptor,
		                  value: values[control.id] ?? descriptor.defaultValue,
		                  disabled: previewing,
		                  onChange: change
		                },
		                control.id
		              );
		            })
		          ] }, group.id))
		        ] })
		      ]
		    }
		  );
		}

		// src/client/components/VersionsSurface.tsx
		var import_react13 = require("react");
		var import_jsx_runtime15 = require("react/jsx-runtime");
		function shortRevision2(revision) {
		  return revision.length > 8 ? revision.slice(0, 8) : revision;
		}
		function versionLabel(entry) {
		  return entry.version > 0 ? `v${entry.version}` : `rev ${shortRevision2(entry.revision)}`;
		}
		function timeLabel2(timestamp) {
		  if (timestamp <= 0) return "";
		  try {
		    return new Date(timestamp).toLocaleString();
		  } catch {
		    return "";
		  }
		}
		function commentTitle(comment) {
		  const name = comment.snapshot.accessibleName || comment.snapshot.text;
		  return name.length > 0 ? `${comment.selector} ("${name.slice(0, 40)}")` : comment.selector;
		}
		function DiffGroup({
		  t,
		  kind,
		  label,
		  items
		}) {
		  if (items.length === 0) return null;
		  return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "dp-diff-group", "data-diff-group": kind, children: [
		    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("h5", { className: "dp-diff-title", children: label }),
		    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("ul", { className: "dp-diff-items", children: items.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("li", { className: "dp-diff-item", "data-diff-kind": kind, children: item }, `${kind}-${index}`)) })
		  ] });
		}
		function DiffView({
		  t,
		  diff,
		  baseLabel
		}) {
		  if (diff.empty) {
		    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { className: "dp-version-diff", "data-dp-diff": "", children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("p", { className: "dp-diff-same", children: t("versions.diffSame") }) });
		  }
		  return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "dp-version-diff", "data-dp-diff": "", children: [
		    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("h4", { className: "dp-version-section-title", children: t("versions.diffTitle", { version: baseLabel }) }),
		    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
		      DiffGroup,
		      {
		        t,
		        kind: "added",
		        label: t("versions.diffAdded", { count: diff.added.length }),
		        items: diff.added.map((comment) => `${commentTitle(comment)} \u2014 ${comment.note || t("feedback.noNote")}`)
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
		      DiffGroup,
		      {
		        t,
		        kind: "removed",
		        label: t("versions.diffRemoved", { count: diff.removed.length }),
		        items: diff.removed.map((comment) => `${commentTitle(comment)} \u2014 ${comment.note || t("feedback.noNote")}`)
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
		      DiffGroup,
		      {
		        t,
		        kind: "resolved",
		        label: t("versions.diffResolved", { count: diff.resolved.length }),
		        items: diff.resolved.map((comment) => commentTitle(comment))
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
		      DiffGroup,
		      {
		        t,
		        kind: "reopened",
		        label: t("versions.diffReopened", { count: diff.reopened.length }),
		        items: diff.reopened.map((comment) => commentTitle(comment))
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
		      DiffGroup,
		      {
		        t,
		        kind: "replied",
		        label: t("versions.diffThread", { count: diff.replied.reduce((sum, entry) => sum + entry.replies, 0) }),
		        items: diff.replied.map((entry) => `${commentTitle(entry.comment)} (+${entry.replies})`)
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
		      DiffGroup,
		      {
		        t,
		        kind: "edited",
		        label: t("versions.diffEdited", { count: diff.edited.length }),
		        items: diff.edited.map((comment) => commentTitle(comment))
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
		      DiffGroup,
		      {
		        t,
		        kind: "notes",
		        label: t("versions.diffNotes", { count: diff.notes.length }),
		        items: diff.notes.map((note) => note.text.slice(0, 120))
		      }
		    )
		  ] });
		}
		function VersionsSurface(props) {
		  const { t } = props;
		  const [reopening, setReopening] = (0, import_react13.useState)(null);
		  const rows = props.versions.map((entry) => ({ ...entry }));
		  const currentIndex = rows.findIndex((entry) => entry.revision === props.currentRevision);
		  const currentEntry = {
		    revision: props.currentRevision,
		    version: props.currentVersion ?? 0,
		    designPath: "",
		    createdAt: 0,
		    commentCount: props.currentComments.length,
		    resolvedCount: countResolved(props.currentComments)
		  };
		  if (currentIndex >= 0) {
		    rows[currentIndex] = {
		      ...rows[currentIndex],
		      commentCount: props.currentComments.length,
		      resolvedCount: countResolved(props.currentComments)
		    };
		  } else if (props.currentRevision.length > 0) {
		    rows.push(currentEntry);
		  }
		  rows.sort((left, right) => right.version - left.version || right.createdAt - left.createdAt);
		  const selected = props.viewRevision === null ? void 0 : rows.find((entry) => entry.revision === props.viewRevision);
		  const selectedVersionText = selected ? selected.version > 0 ? String(selected.version) : shortRevision2(selected.revision) : props.viewRevision ? shortRevision2(props.viewRevision) : "";
		  const viewingCurrent = props.viewRevision !== null && props.viewRevision === props.currentRevision;
		  const reopen = async (commentId) => {
		    if (reopening !== null) return;
		    setReopening(commentId);
		    try {
		      await props.onReopenComment(commentId);
		    } finally {
		      setReopening(null);
		    }
		  };
		  const body = (() => {
		    if (props.viewRevision !== null) {
		      const state = props.versionState;
		      if (props.versionLoading && state === null) {
		        return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "dp-version-loading", role: "status", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { className: "dp-spinner", "aria-hidden": "true" }),
		          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { children: t("versions.loading") })
		        ] });
		      }
		      if (state === null) {
		        return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "dp-version-error", role: "status", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("p", { children: props.versionError ?? t("error.version") }),
		          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("button", { type: "button", className: "dp-secondary dp-version-retry", onClick: props.onRetryVersion, children: t("versions.retry") })
		        ] });
		      }
		      const diff = diffReviews(
		        { comments: state.comments, agentNotes: state.agentNotes },
		        { comments: props.currentComments, agentNotes: props.currentAgentNotes }
		      );
		      const restore = viewingCurrent ? { restored: 0, comments: [] } : restoreVersionComments(props.currentComments, state.comments, props.currentRevision);
		      const versionNotes = state.agentNotes;
		      return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "dp-version-detail", "data-dp-version-detail": props.viewRevision, children: [
		        /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "dp-version-banner", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("button", { type: "button", className: "dp-link-btn dp-version-back", onClick: props.onBack, children: [
		            /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Icon, { name: "history", size: 12 }),
		            t("review.backToCurrent")
		          ] }),
		          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { className: "dp-version-banner-label", children: t("review.viewingVersion", { version: selectedVersionText }) })
		        ] }),
		        /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("p", { className: "dp-version-counts", children: [
		          t("versions.counts", {
		            comments: state.comments.length,
		            resolved: countResolved(state.comments)
		          }),
		          state.updatedAt > 0 ? ` \xB7 ${timeLabel2(state.updatedAt)}` : ""
		        ] }),
		        viewingCurrent ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("p", { className: "dp-version-readonly", children: t("versions.readOnly") }) : /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(import_jsx_runtime15.Fragment, { children: [
		          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(DiffView, { t, diff, baseLabel: selectedVersionText }),
		          restore.restored > 0 ? /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(
		            "button",
		            {
		              type: "button",
		              className: "dp-secondary dp-version-restore",
		              "data-dp-action": "restore-version",
		              onClick: () => props.onRestore(state),
		              children: [
		                /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Icon, { name: "reopen", size: 13 }),
		                t("versions.restore")
		              ]
		            }
		          ) : null
		        ] }),
		        /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("ul", { className: "dp-version-comments", children: state.comments.map((comment, index) => /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(
		          "li",
		          {
		            className: `dp-version-comment${comment.resolved === true ? " is-resolved" : ""}`,
		            "data-comment-id": comment.id,
		            "data-resolved": comment.resolved === true ? "true" : "false",
		            children: [
		              /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "dp-version-comment-head", children: [
		                /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { className: "dp-version-comment-index", children: index + 1 }),
		                /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("code", { children: comment.selector }),
		                /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { className: `dp-chip${comment.resolved === true ? " dp-chip-resolved" : ""}`, children: comment.resolved === true ? t("resolve.statusResolved") : t("resolve.statusOpen") }),
		                comment.resolved === true ? /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(
		                  "button",
		                  {
		                    type: "button",
		                    className: "dp-link-btn dp-version-reopen",
		                    "data-dp-action": "reopen-in-version",
		                    disabled: reopening !== null,
		                    onClick: () => void reopen(comment.id),
		                    children: [
		                      /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Icon, { name: "reopen", size: 11 }),
		                      t("versions.reopenComment")
		                    ]
		                  }
		                ) : null
		              ] }),
		              /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("p", { className: "dp-version-comment-note", children: comment.note || t("feedback.noNote") }),
		              comment.thread !== void 0 && comment.thread.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("p", { className: "dp-version-comment-meta", children: t("thread.replyCount", { count: comment.thread.length }) }) : null
		            ]
		          },
		          comment.id
		        )) }),
		        versionNotes.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "dp-version-notes", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("h4", { className: "dp-version-section-title", children: t("notes.title") }),
		          versionNotes.map((note) => /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { className: "dp-agent-note is-compact", "data-note-id": note.id, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("p", { className: "dp-agent-note-text", children: note.text }) }, note.id))
		        ] }) : null,
		        /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("p", { className: "dp-version-readonly", children: t("versions.readOnly") })
		      ] });
		    }
		    if (rows.length === 0) {
		      return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("p", { className: "dp-empty-hint", children: t("versions.empty") });
		    }
		    return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(import_jsx_runtime15.Fragment, { children: [
		      props.offline ? /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "dp-offline-note", role: "status", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Icon, { name: "offline", size: 13 }),
		        /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { children: t("versions.offline") })
		      ] }) : null,
		      /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("ul", { className: "dp-versions", "data-dp-versions": "", children: rows.map((entry) => {
		        const isCurrent = entry.revision === props.currentRevision;
		        return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
		          "li",
		          {
		            className: `dp-version-row${isCurrent ? " is-current" : ""}`,
		            "data-dp-version-row": entry.revision,
		            "data-current": isCurrent ? "true" : "false",
		            children: /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(
		              "button",
		              {
		                type: "button",
		                className: "dp-version-open",
		                "data-dp-version-open": entry.revision,
		                "aria-label": `${t("versions.open")} ${versionLabel(entry)}`,
		                onClick: () => props.onOpenVersion(entry.revision),
		                children: [
		                  /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { className: "dp-version-row-head", children: [
		                    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { className: "dp-version-number", children: versionLabel(entry) }),
		                    isCurrent ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { className: "dp-chip dp-chip-current", children: t("versions.current") }) : null,
		                    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { className: "dp-version-time", children: timeLabel2(entry.createdAt) })
		                  ] }),
		                  /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { className: "dp-version-row-meta", children: [
		                    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("code", { children: shortRevision2(entry.revision) }),
		                    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { children: t("versions.counts", { comments: entry.commentCount, resolved: entry.resolvedCount }) })
		                  ] })
		                ]
		              }
		            )
		          },
		          entry.revision
		        );
		      }) })
		    ] });
		  })();
		  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
		    ReviewPanel,
		    {
		      t,
		      surface: "versions",
		      title: t("versions.title"),
		      count: rows.length > 0 ? String(rows.length) : void 0,
		      onClose: props.onClose,
		      children: body
		    }
		  );
		}

		// src/client/DesignSurface.tsx
		var import_jsx_runtime16 = require("react/jsx-runtime");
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
		function draftMeaningful(draft) {
		  return draft !== null && (draft.anchor === "element" || draft.comment.note.trim().length > 0 || (draft.comment.shapes?.length ?? 0) > 0);
		}
		var WATCH_MS = 9e4;
		function DesignSurface(props) {
		  const { ctx, sessionId, document: document2, enabled, commentKey } = props;
		  const t = useTranslate();
		  const language = useLanguage();
		  const hostScheme = useColorScheme();
		  const [device, setDevice] = (0, import_react14.useState)("fill");
		  const [fit, setFit] = (0, import_react14.useState)(true);
		  const [zoom, setZoom] = (0, import_react14.useState)(1);
		  const [reviewView, setReviewView] = (0, import_react14.useState)(null);
		  const [reviewing, setReviewing] = (0, import_react14.useState)(false);
		  const scheme = reviewView?.scheme ?? props.scheme ?? hostScheme;
		  const [locateRequest, setLocateRequest] = (0, import_react14.useState)(null);
		  const [reselect, setReselect] = (0, import_react14.useState)(null);
		  const [panel, setPanel] = (0, import_react14.useState)(null);
		  const [activeComment, setActiveComment] = (0, import_react14.useState)(null);
		  const [toast, setToast] = (0, import_react14.useState)(null);
		  const [sending, setSending] = (0, import_react14.useState)(false);
		  const [manualExport, setManualExport] = (0, import_react14.useState)(null);
		  const [timedOutFrame, setTimedOutFrame] = (0, import_react14.useState)(null);
		  const [stage, setStage] = (0, import_react14.useState)({ w: 0, h: 0 });
		  const [tool, setTool] = (0, import_react14.useState)("point");
		  const [draft, setDraft] = (0, import_react14.useState)(null);
		  const [evidenceTarget, setEvidenceTarget] = (0, import_react14.useState)(null);
		  const [viewRevision, setViewRevision] = (0, import_react14.useState)(null);
		  const [versionLoadingRevision, setVersionLoadingRevision] = (0, import_react14.useState)(null);
		  const [versionError, setVersionError] = (0, import_react14.useState)(null);
		  const [seenNoteId, setSeenNoteId] = (0, import_react14.useState)(void 0);
		  const [watching, setWatching] = (0, import_react14.useState)(false);
		  const [hashTick, setHashTick] = (0, import_react14.useState)(0);
		  const [tokensOpen, setTokensOpen] = (0, import_react14.useState)(false);
		  const [externalTweakEpoch, setExternalTweakEpoch] = (0, import_react14.useState)(0);
		  const stageRef = (0, import_react14.useRef)(null);
		  const iframeRef = (0, import_react14.useRef)(null);
		  const watchTimerRef = (0, import_react14.useRef)(null);
		  const knownLatestNoteRef = (0, import_react14.useRef)(void 0);
		  const urlAppliedRef = (0, import_react14.useRef)(null);
		  const depthFieldsRef = (0, import_react14.useRef)({});
		  const [comments, setComments, unsaved] = useComments(commentKey);
		  const [archivedComments] = useComments(props.legacyCommentKey);
		  const revision = document2.html === null ? void 0 : revisionOf(document2.html);
		  const reviewPath = document2.absolutePath ?? (props.feedbackPath.startsWith("dsh-resource://") ? void 0 : props.feedbackPath);
		  const reviewEnabled = enabled && document2.html !== null && reviewPath !== void 0 && reviewPath.length > 0 && revision !== void 0;
		  const designKey = designBasename(reviewPath ?? props.feedbackPath, designBasename(props.title, "design"));
		  const startWatching = (0, import_react14.useCallback)(() => {
		    setWatching(true);
		    if (watchTimerRef.current !== null) window.clearTimeout(watchTimerRef.current);
		    watchTimerRef.current = window.setTimeout(() => {
		      watchTimerRef.current = null;
		      setWatching(false);
		    }, WATCH_MS);
		  }, []);
		  const review = useReviewSync({
		    ctx,
		    sessionId,
		    designPath: reviewPath,
		    workspacePath: props.workspacePath,
		    revision,
		    commentKey,
		    comments,
		    drafts: draft !== null ? 1 : 0,
		    enabled: reviewEnabled,
		    polling: panel !== null || draft !== null || watching
		  });
		  const remote = review.remote;
		  const agentNotes = remote.agentNotes;
		  const versions = remote.versions;
		  const listening = remote.listening === true;
		  const latestNote = latestAgentNote(agentNotes, revision);
		  const unreadNotes = latestNote !== void 0 && seenNoteId !== latestNote.note.id && panel !== "notes";
		  const reviewStatus = reviewStatusOf({ comments, drafts: draft !== null ? 1 : 0, listening });
		  const versionEntry = revision === void 0 ? void 0 : versions.find((entry) => entry.revision === revision);
		  const currentVersion = (remote.revision === revision ? remote.version : void 0) ?? versionEntry?.version;
		  const versionLabel2 = currentVersion !== void 0 ? `v${currentVersion}` : null;
		  const revisionLabel = revision === void 0 ? null : revision.length > 8 ? revision.slice(0, 8) : revision;
		  (0, import_react14.useEffect)(() => {
		    if (latestNote === void 0) return;
		    const id = latestNote.note.id;
		    if (knownLatestNoteRef.current === void 0) {
		      knownLatestNoteRef.current = id;
		      setSeenNoteId(id);
		      return;
		    }
		    knownLatestNoteRef.current = id;
		  }, [latestNote]);
		  (0, import_react14.useEffect)(() => {
		    if (panel === "notes" && latestNote !== void 0) setSeenNoteId(latestNote.note.id);
		  }, [panel, latestNote]);
		  (0, import_react14.useEffect)(() => {
		    if (listening) startWatching();
		  }, [listening, startWatching]);
		  (0, import_react14.useEffect)(
		    () => () => {
		      if (watchTimerRef.current !== null) window.clearTimeout(watchTimerRef.current);
		    },
		    []
		  );
		  (0, import_react14.useEffect)(() => {
		    if (!toast) return;
		    const timer = window.setTimeout(() => setToast(null), 3600);
		    return () => window.clearTimeout(timer);
		  }, [toast]);
		  (0, import_react14.useEffect)(() => {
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
		    ...variant2 === void 0 ? {} : { variant: variant2 },
		    ...depthFieldsRef.current
		  });
		  const draftPin = draft !== null && draft.anchor === "element" && draft.comment.selector !== VIEWPORT_SELECTOR;
		  const pinSignature = JSON.stringify([
		    comments.map((comment) => [comment.id, comment.selector, comment.view?.variant, comment.view?.screen, comment.view?.state, comment.snapshot]),
		    draftPin && draft !== null ? [draft.comment.id, draft.comment.selector, draft.comment.view?.variant, draft.comment.view?.screen, draft.comment.view?.state, draft.comment.snapshot] : null
		  ]);
		  const pinTargets = (0, import_react14.useMemo)(() => {
		    const targets = comments.map((comment) => ({
		      id: comment.id,
		      selector: comment.selector,
		      snapshot: comment.snapshot,
		      variant: comment.view?.variant,
		      ...commentDepthFields(comment)
		    }));
		    if (draft !== null && draftPin) {
		      targets.push({
		        id: draft.comment.id,
		        selector: draft.comment.selector,
		        snapshot: draft.comment.snapshot,
		        variant: draft.comment.view?.variant,
		        ...commentDepthFields(draft.comment)
		      });
		    }
		    return targets;
		  }, [pinSignature]);
		  const frameSource = (0, import_react14.useMemo)(() => document2.canPreview && document2.html !== null ? { html: document2.html, commentKey, sessionId, revision: document2.frameRevision } : null, [document2.canPreview, document2.html, commentKey, sessionId, document2.frameRevision]);
		  const [frame, setFrame] = (0, import_react14.useState)(null);
		  const frameUrl = frame?.source === frameSource ? frame.url : null;
		  const live = (0, import_react14.useRef)({ scheme, language, annotate: props.annotate, pinTargets, key: commentKey });
		  live.current = { scheme, language, annotate: props.annotate, pinTargets, key: commentKey };
		  (0, import_react14.useEffect)(() => {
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
		  const commitDraft = (0, import_react14.useCallback)(() => {
		    if (draft === null || !draftMeaningful(draft)) {
		      setDraft(null);
		      return null;
		    }
		    const comment = { ...draft.comment, anchorKind: draft.anchor };
		    setComments((previous) => {
		      if (previous.some((item) => item.id === comment.id)) {
		        return previous.map((item) => item.id === comment.id ? comment : item);
		      }
		      return [...previous, comment].slice(-MAX_COMMENTS);
		    });
		    setDraft(null);
		    return comment;
		  }, [draft, setComments]);
		  const closeComments = (0, import_react14.useCallback)(() => {
		    if (draft !== null) commitDraft();
		    setPanel(null);
		    setManualExport(null);
		    setReselect(null);
		    setTool("point");
		    setEvidenceTarget(null);
		    setActiveComment(null);
		    props.onAnnotate(false);
		  }, [commitDraft, draft, props.onAnnotate]);
		  const handleMode = (0, import_react14.useCallback)(
		    (reviewOn) => {
		      if (reviewOn) {
		        setReselect(null);
		        props.onAnnotate(true);
		        return;
		      }
		      if (draft !== null) commitDraft();
		      setTool("point");
		      setReselect(null);
		      props.onAnnotate(false);
		    },
		    [commitDraft, draft, props.onAnnotate]
		  );
		  const handlePick = (pick) => {
		    if (!frameUrl || !props.annotate) return;
		    const target = reselect?.key === commentKey ? comments.find((comment2) => comment2.id === reselect.id) : void 0;
		    const anchor = {
		      selector: pick.selector,
		      snapshot: pick.snapshot,
		      view: captureView(pick.variant),
		      anchorRect: pick.rect,
		      anchorKind: "element",
		      ...pick.interaction ? { interaction: pick.interaction } : {}
		    };
		    if (target) {
		      const { interaction: _oldInteraction, ...rest } = target;
		      const updated = { ...rest, ...anchor };
		      setComments((previous) => previous.map((item) => item.id === target.id ? updated : item));
		      setReselect(null);
		      setActiveComment(target.id);
		      setPanel("comments");
		      setManualExport(null);
		      props.onAnnotate(false);
		      return;
		    }
		    const base = draft?.comment;
		    let comment;
		    if (base) {
		      const { interaction: _oldInteraction, ...rest } = base;
		      comment = { ...rest, ...anchor };
		    } else {
		      comment = {
		        id: newCommentId(),
		        kind: "element",
		        note: "",
		        createdAt: Date.now(),
		        ...anchor
		      };
		    }
		    setDraft({ comment, anchor: "element" });
		    setActiveComment(comment.id);
		    setPanel("comments");
		    setManualExport(null);
		  };
		  const deliver = (0, import_react14.useCallback)(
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
		        if (draft !== null) commitDraft();
		        setTool("point");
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
		  depthFieldsRef.current = viewDepthFields(bridge.state);
		  const depth = useDesignDepth({ state: bridge.state, send: bridge.send });
		  (0, import_react14.useLayoutEffect)(() => {
		    bridge.reset();
		    setReviewView(null);
		    setReviewing(false);
		    setLocateRequest(null);
		    setDraft(null);
		    setTool("point");
		    setEvidenceTarget(null);
		    setViewRevision(null);
		    setVersionError(null);
		    setVersionLoadingRevision(null);
		    setActiveComment(null);
		    urlAppliedRef.current = null;
		    setTokensOpen(false);
		  }, [frameUrl, bridge.reset]);
		  const frameConnected = frameUrl !== null && bridge.state.connected;
		  (0, import_react14.useEffect)(() => {
		    if (!frameUrl || bridge.state.connected) return;
		    const timer = window.setTimeout(() => setTimedOutFrame(frameUrl), BRIDGE_TIMEOUT_MS);
		    return () => window.clearTimeout(timer);
		  }, [frameUrl, bridge.state.connected]);
		  (0, import_react14.useEffect)(() => {
		    if (!props.bindRefresh) return void 0;
		    return props.bindRefresh(document2.reload);
		  }, [props.bindRefresh, document2.reload]);
		  const addShape = (0, import_react14.useCallback)(
		    (shape) => {
		      if (draft !== null && (draft.comment.shapes?.length ?? 0) >= MAX_SHAPES) {
		        setToast({ text: t("shape.limit", { count: MAX_SHAPES }), tone: "info" });
		        return;
		      }
		      let next;
		      if (draft !== null) {
		        next = { ...draft, comment: { ...draft.comment, shapes: appendShape(draft.comment.shapes, shape, MAX_SHAPES) } };
		      } else {
		        const interaction = captureTweakInteraction(bridge.state.tweaks, readWidgetState(commentKey));
		        next = {
		          comment: {
		            id: newCommentId(),
		            kind: "element",
		            selector: VIEWPORT_SELECTOR,
		            snapshot: EMPTY_SNAPSHOT,
		            note: "",
		            createdAt: Date.now(),
		            view: captureView(bridge.state.variant?.name),
		            anchorKind: "viewport",
		            shapes: [shape],
		            ...interaction === void 0 ? {} : { interaction }
		          },
		          anchor: "viewport"
		        };
		      }
		      setDraft(next);
		      setActiveComment(next.comment.id);
		      setPanel("comments");
		      setManualExport(null);
		      setReselect(null);
		    },
		    [draft, bridge.state.variant, bridge.state.tweaks, commentKey, t]
		  );
		  const undoShape = (0, import_react14.useCallback)(() => {
		    if (draft === null) return;
		    const shapes = draft.comment.shapes ?? [];
		    if (shapes.length === 0) return;
		    setDraft({ ...draft, comment: { ...draft.comment, shapes: shapes.slice(0, -1) } });
		  }, [draft]);
		  const discardDraft = (0, import_react14.useCallback)(() => {
		    setDraft(null);
		    setActiveComment((current2) => draft !== null && current2 === draft.comment.id ? null : current2);
		  }, [draft]);
		  const updateDraftNote = (0, import_react14.useCallback)((note) => {
		    setDraft((current2) => current2 === null ? current2 : { ...current2, comment: { ...current2.comment, note } });
		  }, []);
		  const captureCurrentTweaks = (0, import_react14.useCallback)(() => {
		    const interaction = captureTweakInteraction(bridge.state.tweaks, readWidgetState(commentKey));
		    if (interaction === void 0) {
		      setToast({ text: t("tweaks.nothingToCapture"), tone: "error" });
		      return;
		    }
		    if (draft !== null) {
		      setDraft({ ...draft, comment: { ...draft.comment, interaction } });
		      setToast({ text: t("tweaks.capturedTo", { target: t("tweaks.captureDraft") }), tone: "info" });
		      return;
		    }
		    const target = activeComment === null ? void 0 : comments.find((comment) => comment.id === activeComment);
		    if (target === void 0) {
		      setToast({ text: t("tweaks.captureMissingTarget"), tone: "error" });
		      return;
		    }
		    const index = comments.findIndex((comment) => comment.id === target.id);
		    setComments((previous) => previous.map((comment) => comment.id === target.id ? { ...comment, interaction } : comment));
		    setToast({
		      text: t("tweaks.capturedTo", { target: t("tweaks.captureComment", { number: index + 1 }) }),
		      tone: "info"
		    });
		  }, [activeComment, bridge.state.tweaks, commentKey, comments, draft, setComments, t]);
		  const locate = (id) => {
		    const target = draft !== null && draft.comment.id === id ? draft.comment : comments.find((comment) => comment.id === id);
		    if (!target) return;
		    if (draft !== null) commitDraft();
		    setActiveComment(target.id);
		    setReviewView(target.view ?? null);
		    setPanel("comments");
		    setManualExport(null);
		    setLocateRequest({ id });
		  };
		  (0, import_react14.useEffect)(() => {
		    if (!locateRequest || !frameConnected) return;
		    const target = comments.find((comment) => comment.id === locateRequest.id);
		    if (target) {
		      bridge.send({ v: PROTOCOL_VERSION, type: "scroll-to", id: target.id, interaction: target.interaction });
		      if (target.interaction || target.view) setReviewing(true);
		    }
		    setLocateRequest(null);
		  }, [locateRequest, frameConnected, bridge.send, comments]);
		  (0, import_react14.useEffect)(() => {
		    const onUrlChange = () => setHashTick((value) => value + 1);
		    window.addEventListener("hashchange", onUrlChange);
		    window.addEventListener("dp-tweak-url", onUrlChange);
		    return () => {
		      window.removeEventListener("hashchange", onUrlChange);
		      window.removeEventListener("dp-tweak-url", onUrlChange);
		    };
		  }, []);
		  (0, import_react14.useEffect)(() => {
		    if (!frameConnected || bridge.state.tweaks.length === 0) return;
		    const read = readTweakUrl(window.location.href);
		    if (read === null) {
		      urlAppliedRef.current = null;
		      return;
		    }
		    if (!urlPayloadMatchesDesign(read.payload, designKey)) return;
		    if (urlAppliedRef.current === read.raw) return;
		    const descriptors = describeTweaks(bridge.state.tweaks);
		    const result = applyTweakPayload(descriptors, read.payload);
		    if (result.applied === 0) {
		      urlAppliedRef.current = read.raw;
		      return;
		    }
		    urlAppliedRef.current = read.raw;
		    setExternalTweakEpoch((value) => value + 1);
		    for (const [controlId, value] of Object.entries(result.values)) {
		      const descriptor = descriptors.byId.get(controlId);
		      if (descriptor === void 0) continue;
		      bridge.send({
		        v: PROTOCOL_VERSION,
		        type: "tweak-set",
		        groupId: descriptor.groupId,
		        controlId,
		        value
		      });
		    }
		    setToast({ text: t("tweaks.urlRestored", { count: result.applied }), tone: "info" });
		  }, [bridge.state.tweaks, bridge.send, designKey, frameConnected, hashTick, t]);
		  const returnToPreview = () => {
		    if (draft !== null) commitDraft();
		    bridge.send({ v: PROTOCOL_VERSION, type: "return-to-preview" });
		    setLocateRequest(null);
		    setReviewView(null);
		    setReviewing(false);
		    setActiveComment(null);
		  };
		  const selectAgain = (id) => {
		    const target = comments.find((comment) => comment.id === id);
		    if (!target) return;
		    if (draft !== null) commitDraft();
		    locate(id);
		    setReselect({ id, key: commentKey });
		    setPanel(null);
		    setManualExport(null);
		    setTool("point");
		    props.onAnnotate(true);
		  };
		  const updateNote = (0, import_react14.useCallback)(
		    (id, note) => {
		      if (draft !== null && draft.comment.id === id) {
		        updateDraftNote(note);
		        return;
		      }
		      setComments((previous) => previous.map((comment) => comment.id === id ? { ...comment, note } : comment));
		    },
		    [draft, setComments, updateDraftNote]
		  );
		  const removeComment = (0, import_react14.useCallback)(
		    (id) => {
		      if (draft !== null && draft.comment.id === id) {
		        discardDraft();
		        return;
		      }
		      setComments((previous) => previous.filter((comment) => comment.id !== id));
		      setActiveComment((current2) => current2 === id ? null : current2);
		      setEvidenceTarget((current2) => current2 !== null && current2.id === id ? null : current2);
		    },
		    [draft, discardDraft, setComments]
		  );
		  const openEvidence = (0, import_react14.useCallback)(
		    (comment) => {
		      if (!hasEvidence(comment) && renderableImage(comment.image) === void 0) {
		        setToast({ text: t("shape.empty"), tone: "error" });
		        return;
		      }
		      setEvidenceTarget(comment);
		    },
		    [t]
		  );
		  const openScreenshot = (0, import_react14.useCallback)(() => {
		    const target = draft?.comment ?? (activeComment !== null ? comments.find((comment) => comment.id === activeComment) : void 0) ?? comments[comments.length - 1];
		    if (target === void 0 || !hasEvidence(target) && renderableImage(target.image) === void 0) {
		      setToast({ text: t("shape.empty"), tone: "error" });
		      return;
		    }
		    setEvidenceTarget(target);
		  }, [activeComment, comments, draft, t]);
		  const handleReply = (0, import_react14.useCallback)(
		    async (id, text) => {
		      if (draft !== null && draft.comment.id === id) return false;
		      const result = await review.reply(id, text);
		      if (result === "failed") {
		        setToast({ text: t("error.reply"), tone: "error" });
		        return false;
		      }
		      if (result === "local") setToast({ text: t("review.savedLocally"), tone: "info" });
		      return true;
		    },
		    [draft, review, t]
		  );
		  const handleResolve = (0, import_react14.useCallback)(
		    async (id, note, reopen) => {
		      if (draft !== null && draft.comment.id === id) return false;
		      const result = await review.resolve([id], note, reopen);
		      if (result === "failed") {
		        setToast({ text: t("error.resolve"), tone: "error" });
		        return false;
		      }
		      if (result === "local") setToast({ text: t("review.savedLocally"), tone: "info" });
		      return true;
		    },
		    [draft, review, t]
		  );
		  const openVersion = (0, import_react14.useCallback)(
		    (target) => {
		      setViewRevision(target);
		      setVersionError(null);
		      setVersionLoadingRevision(target);
		      void review.loadVersion(target).then((state) => {
		        setVersionLoadingRevision((current2) => current2 === target ? null : current2);
		        if (state === null && target !== revision) setVersionError(t("error.version"));
		      });
		    },
		    [review, revision, t]
		  );
		  const closePanel = (0, import_react14.useCallback)(() => {
		    if (panel === "comments") {
		      closeComments();
		      return;
		    }
		    if (panel === "tweaks" && draft !== null) {
		      setPanel("comments");
		      return;
		    }
		    setPanel(null);
		    setViewRevision(null);
		    setVersionError(null);
		    setVersionLoadingRevision(null);
		    setManualExport(null);
		  }, [closeComments, draft, panel]);
		  const openSurface = (0, import_react14.useCallback)(
		    (surface) => {
		      if (panel === surface) {
		        closePanel();
		        return;
		      }
		      if (draft !== null) commitDraft();
		      setManualExport(null);
		      if (surface === "versions") {
		        setViewRevision(null);
		        setVersionError(null);
		        setVersionLoadingRevision(null);
		      }
		      if (surface === "notes" && latestNote !== void 0) setSeenNoteId(latestNote.note.id);
		      setPanel(surface);
		    },
		    [closePanel, commitDraft, draft, latestNote, panel]
		  );
		  const toggleTweaks = (0, import_react14.useCallback)(() => {
		    if (panel === "tweaks") {
		      setPanel(draft !== null ? "comments" : null);
		      return;
		    }
		    setTokensOpen(false);
		    setManualExport(null);
		    setPanel("tweaks");
		  }, [draft, panel]);
		  const handleDepthSettingsImport = (0, import_react14.useCallback)(
		    (settings) => {
		      if (settings.screen !== void 0) depth.showScreen(settings.screen);
		      if (settings.state !== void 0) depth.setState(settings.state);
		      if (settings.tokens !== void 0) {
		        const entries2 = Object.entries(settings.tokens).map(([id, value]) => ({ id, value }));
		        if (entries2.length > 0) depth.applyTokens(entries2);
		      }
		      const payload = parseTweakSettings(settings);
		      if (payload !== null) {
		        const result = applyTweakPayload(describeTweaks(bridge.state.tweaks), payload);
		        for (const update of result.updates) {
		          bridge.send({
		            v: PROTOCOL_VERSION,
		            type: "tweak-set",
		            groupId: update.groupId,
		            controlId: update.controlId,
		            value: update.value
		          });
		        }
		        if (result.applied > 0) {
		          setToast({ text: t("tweaks.settingsImported", { count: result.applied }), tone: "info" });
		        }
		      }
		    },
		    [bridge, depth, t]
		  );
		  const handleTweakSettingsImport = (0, import_react14.useCallback)(
		    (extras) => {
		      if (extras.screen !== void 0) depth.showScreen(extras.screen);
		      if (extras.state !== void 0) depth.setState(extras.state);
		      if (extras.tokens !== void 0) {
		        const entries2 = Object.entries(extras.tokens).map(([id, value]) => ({ id, value }));
		        if (entries2.length > 0) depth.applyTokens(entries2);
		      }
		    },
		    [depth]
		  );
		  const toggleTokens = (0, import_react14.useCallback)(() => {
		    if (tokensOpen) {
		      setTokensOpen(false);
		      return;
		    }
		    if (panel === "tweaks") setPanel(draft !== null ? "comments" : null);
		    setTokensOpen(true);
		  }, [draft, panel, tokensOpen]);
		  const handleReopenInVersion = (0, import_react14.useCallback)(
		    async (commentId) => {
		      if (viewRevision === null) return false;
		      const result = await review.resolve([commentId], void 0, true, viewRevision);
		      if (result !== "synced") {
		        setToast({ text: t("error.resolve"), tone: "error" });
		        return false;
		      }
		      if (viewRevision === revision) await review.refresh();
		      else await review.loadVersion(viewRevision);
		      return true;
		    },
		    [review, revision, t, viewRevision]
		  );
		  const handleRestoreVersion = (0, import_react14.useCallback)(
		    (state) => {
		      if (revision === void 0) return;
		      const result = restoreVersionComments(comments, state.comments, revision);
		      if (result.restored === 0) {
		        setToast({ text: t("versions.diffSame"), tone: "info" });
		        return;
		      }
		      setComments((previous) => restoreVersionComments(previous, state.comments, revision).comments);
		      setViewRevision(null);
		      setPanel("comments");
		      setActiveComment(null);
		      setToast({ text: t("versions.restored", { count: result.restored }), tone: "info" });
		    },
		    [comments, revision, setComments, t]
		  );
		  const feedbackFor = (list) => {
		    const view = captureView(bridge.state.variant?.name);
		    return buildFeedback({
		      t,
		      path: props.feedbackPath,
		      ...revision === void 0 ? {} : { revision },
		      viewport: `${view.width}\xD7${view.height} (${Math.round(view.scale * 100)}%)`,
		      scheme,
		      variant: bridge.state.variant,
		      tweaks: bridge.state.tweaks,
		      comments: list,
		      resolution: bridge.state.resolution
		    });
		  };
		  const exportComments = async () => {
		    const list = draft !== null && !comments.some((comment) => comment.id === draft.comment.id) ? [...comments, draft.comment] : [...comments];
		    const text = feedbackFor(list);
		    if (await copyFeedback(text) === "copied") {
		      setManualExport(null);
		      setToast({ text: t("send.copied"), tone: "info" });
		    } else {
		      setManualExport(text);
		    }
		  };
		  const send = async () => {
		    const draftComment = draftMeaningful(draft) ? draft.comment : null;
		    const outgoing = [
		      ...comments.filter((comment) => comment.resolved !== true && comment.id !== draftComment?.id),
		      ...draftComment ? [draftComment] : []
		    ];
		    if (outgoing.length === 0) {
		      setToast({ text: t(comments.length > 0 ? "comments.allResolvedSend" : "send.nothing"), tone: "error" });
		      return;
		    }
		    setSending(true);
		    try {
		      const result = await deliver(feedbackFor(outgoing));
		      if (result !== "failed") {
		        if (draftComment !== null) commitDraft();
		        await review.syncNow();
		        startWatching();
		        closeComments();
		      }
		    } finally {
		      setSending(false);
		    }
		  };
		  (0, import_react14.useEffect)(() => {
		    const onKeyDown = (event) => {
		      const action = shortcutAction(event);
		      if (action === null) return;
		      if ((panel === "tweaks" || tokensOpen) && action !== "escape") return;
		      if (action === "escape") {
		        event.preventDefault();
		        if (tool !== "point") {
		          setTool("point");
		          return;
		        }
		        if (reselect !== null) {
		          setReselect(null);
		          props.onAnnotate(false);
		          return;
		        }
		        if (tokensOpen) {
		          setTokensOpen(false);
		          return;
		        }
		        if (props.annotate) {
		          handleMode(false);
		          return;
		        }
		        if (panel !== null) closePanel();
		        return;
		      }
		      if (action === "toggle-review") {
		        event.preventDefault();
		        if (props.annotate) handleMode(false);
		        else if (frameConnected) handleMode(true);
		        return;
		      }
		      if (action === "comments") {
		        event.preventDefault();
		        openSurface("comments");
		        return;
		      }
		      if (action === "versions") {
		        event.preventDefault();
		        openSurface("versions");
		        return;
		      }
		      if (action === "notes") {
		        event.preventDefault();
		        openSurface("notes");
		        return;
		      }
		      if (action === "screenshot") {
		        event.preventDefault();
		        openScreenshot();
		        return;
		      }
		      if (action === "tool:point") {
		        if (!props.annotate && !frameConnected) return;
		        event.preventDefault();
		        if (!props.annotate) handleMode(true);
		        setTool("point");
		        return;
		      }
		      const drawTool = action === "tool:box" ? "box" : action === "tool:arrow" ? "arrow" : action === "tool:freehand" ? "freehand" : null;
		      if (drawTool !== null) {
		        if (!frameConnected) return;
		        event.preventDefault();
		        if (!props.annotate) handleMode(true);
		        setTool(drawTool);
		      }
		    };
		    window.addEventListener("keydown", onKeyDown);
		    return () => window.removeEventListener("keydown", onKeyDown);
		  }, [closePanel, frameConnected, handleMode, openScreenshot, openSurface, panel, props, reselect, tokensOpen, tool]);
		  const variant = bridge.state.variant;
		  const visibleTweaks = bridge.state.tweaks.filter((group) => group.visible).length;
		  const currentView = captureView();
		  const overlayViewport = { width: Math.max(1, currentView.width), height: Math.max(1, currentView.height) };
		  const locatedTarget = reviewView !== null && activeComment !== null ? comments.find((comment) => comment.id === activeComment) : void 0;
		  const showLocated = locatedTarget !== void 0 && sameView(locatedTarget.view, currentView);
		  const overlayShapes = draft !== null ? draft.comment.shapes ?? [] : showLocated ? locatedTarget.shapes ?? [] : [];
		  const overlayAnchorRect = draft !== null ? draft.comment.anchorRect : showLocated ? locatedTarget.anchorRect : void 0;
		  const overlayAnchorLabel = draft !== null && draft.anchor === "element" && draft.comment.selector !== VIEWPORT_SELECTOR ? draft.comment.snapshot.accessibleName || draft.comment.snapshot.text || draft.comment.selector : void 0;
		  const overlayTool = props.annotate && frameConnected && tool !== "point" ? tool : null;
		  const showDock = props.annotate && frameConnected && panel !== "tweaks" && !tokensOpen;
		  const draftCount = draft !== null ? 1 : 0;
		  const evidenceDoc = (0, import_react14.useMemo)(
		    () => evidenceTarget === null ? null : evidenceDocumentFor(evidenceTarget, { t, title: props.title, scheme }),
		    [evidenceTarget, props.title, scheme, t]
		  );
		  const versionState = viewRevision === null ? null : viewRevision === revision ? {
		    designPath: reviewPath ?? "",
		    revision: revision ?? "",
		    version: currentVersion ?? 0,
		    comments,
		    agentNotes,
		    versions,
		    listening,
		    ...remote.presence === void 0 ? {} : { presence: remote.presence },
		    updatedAt: remote.updatedAt ?? 0
		  } : review.versionStates[viewRevision] ?? null;
		  const versionLoading = viewRevision !== null && versionState === null && versionLoadingRevision === viewRevision;
		  const commentBadge = comments.length + draftCount;
		  const sendableCount = comments.filter((comment) => comment.resolved !== true).length + (draftMeaningful(draft) ? 1 : 0);
		  const captureTargetLabel = draft !== null ? t("tweaks.captureDraft") : activeComment !== null ? (() => {
		    const index = comments.findIndex((comment) => comment.id === activeComment);
		    return index >= 0 ? t("tweaks.captureComment", { number: index + 1 }) : null;
		  })() : null;
		  const tweakExtraSettings = (0, import_react14.useMemo)(() => {
		    const tokens = {};
		    for (const token of bridge.state.tokens) {
		      if (token.source === "tweak") continue;
		      tokens[token.id] = String(token.value);
		    }
		    return {
		      ...Object.keys(tokens).length > 0 ? { tokens } : {},
		      ...depth.viewFields()
		    };
		  }, [bridge.state.tokens, depth]);
		  const placeholder = (() => {
		    if (!enabled) {
		      return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-empty", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Icon, { name: "warning", size: 20 }),
		        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { children: t("empty.scriptsDisabled") })
		      ] });
		    }
		    if (document2.error) {
		      const code = document2.error?.code;
		      const message = code === "not-utf8" ? t("empty.notUtf8") : code === "workspace-file/too-large" ? t("empty.tooLarge") : code === "workspace-file/not-found" ? t("empty.gone") : t("empty.readFailed");
		      return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-empty dp-read-error", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Icon, { name: "warning", size: 20 }),
		        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { children: message }),
		        code ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("code", { className: "dp-empty-code", children: code }) : null,
		        /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-empty-actions", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("button", { type: "button", className: "dp-secondary", onClick: document2.reload, children: t("empty.retry") }),
		          props.onOpenHtmlPreview ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("button", { type: "button", className: "dp-secondary", onClick: props.onOpenHtmlPreview, children: t("status.openInHtmlPreview") }) : null
		        ] })
		      ] });
		    }
		    if (!frameUrl) {
		      return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-empty", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "dp-spinner", "aria-hidden": "true" }),
		        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { children: t("status.loading") })
		      ] });
		    }
		    return null;
		  })();
		  const annotateHint = reselect?.key === commentKey ? t("comments.reselectHint") : tool === "box" ? t("dock.hint.box") : tool === "arrow" ? t("dock.hint.arrow") : tool === "freehand" ? t("dock.hint.freehand") : t("dock.hint.point");
		  return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-root", "data-dpr-root": true, "data-dp-seat": props.seat, "data-dp-panel": panel ?? "none", children: [
		    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
		      ReviewHeader,
		      {
		        t,
		        title: props.title,
		        showTitle: props.seat === "tab",
		        device: displayedDevice,
		        scheme,
		        versionLabel: versionLabel2,
		        revisionLabel,
		        reviewStatus,
		        syncStatus: review.status,
		        syncError: review.error,
		        agentNote: latestNote,
		        unreadNote: unreadNotes,
		        annotate: props.annotate,
		        canReview: frameConnected,
		        panel,
		        commentCount: commentBadge,
		        versionCount: versions.length,
		        noteCount: agentNotes.length,
		        onMode: handleMode,
		        onToggleComments: () => openSurface("comments"),
		        onOpenVersions: () => openSurface("versions"),
		        onOpenNotes: () => openSurface("notes"),
		        onRetrySync: review.retry
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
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
		          if (draft !== null) commitDraft();
		          if (reviewView) setReviewView({ ...reviewView, fit: true });
		          else setFit(true);
		        },
		        onZoom: (next) => {
		          if (draft !== null) commitDraft();
		          if (reviewView) setReviewView({ ...reviewView, fit: false, scale: next });
		          else {
		            setFit(false);
		            setZoom(next);
		          }
		        },
		        tweakCount: frameConnected ? visibleTweaks : 0,
		        tweaksOpen: panel === "tweaks",
		        onToggleTweaks: toggleTweaks,
		        variant: frameConnected ? variant : null,
		        language,
		        onLanguage: (next) => setLanguage(next),
		        onReload: document2.reload
		      }
		    ),
		    frameConnected && depth.hasDepth ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-depth", "data-dp-depth": "", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
		        ScreensNavigator,
		        {
		          screens: depth.screens,
		          states: depth.states,
		          language,
		          onShow: depth.showScreen,
		          onBack: depth.back,
		          onState: depth.setState
		        }
		      ),
		      depth.tokens.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
		        "button",
		        {
		          type: "button",
		          className: "dp-secondary dp-depth-tokens",
		          "data-dp-action": "tokens",
		          "aria-expanded": tokensOpen,
		          "aria-haspopup": "dialog",
		          onClick: toggleTokens,
		          children: depthLabels(language).tokens
		        }
		      ) : null
		    ] }) : null,
		    reviewing ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-banner", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { children: t("comments.savedView") }),
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("button", { type: "button", className: "dp-link-btn", onClick: returnToPreview, children: t("comments.followPreview") })
		    ] }) : null,
		    listening ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-banner dp-agent-waiting", role: "status", "data-dp-agent-waiting": "", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "dp-pulse-dot", "aria-hidden": "true" }),
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { children: t("review.agentWaiting") }),
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "dp-banner-hint", children: t("review.agentWaitingHint") })
		    ] }) : null,
		    bridge.state.relativeAssets && bridge.state.relativeAssets.count > 0 ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-banner", role: "status", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { children: t("status.relativeAssets", { count: bridge.state.relativeAssets.count }) }),
		      bridge.state.relativeAssets.samples.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("details", { className: "dp-relative-assets", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("summary", { children: t("status.assetDetails") }),
		        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("ul", { children: bridge.state.relativeAssets.samples.map((path) => /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("code", { children: path }) }, path)) })
		      ] }) : null,
		      props.onOpenHtmlPreview ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("button", { type: "button", className: "dp-link-btn", onClick: props.onOpenHtmlPreview, children: t("status.openInHtmlPreview") }) : null
		    ] }) : null,
		    frameUrl && frameUrl === timedOutFrame && !bridge.state.connected ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-banner is-error", role: "status", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { children: t("status.bridgeTimeout") }),
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("button", { type: "button", className: "dp-link-btn", onClick: document2.reload, children: t("empty.retry") })
		    ] }) : null,
		    unsaved ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-banner is-error", role: "status", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { children: t("comments.unsaved") }),
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("button", { type: "button", className: "dp-link-btn", onClick: () => retrySavingComments(commentKey), children: t("comments.retrySave") }),
		      comments.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("button", { type: "button", className: "dp-link-btn", onClick: () => {
		        setPanel("comments");
		        void exportComments();
		      }, children: t("comments.copyMarkdown") }) : null
		    ] }) : null,
		    bridge.state.scriptError ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-banner is-error", role: "status", title: bridge.state.scriptError, children: [
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { children: t("status.scriptError") }),
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("code", { children: bridge.state.scriptError.slice(0, 120) })
		    ] }) : null,
		    props.updateAvailable ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-banner", role: "status", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { children: t("status.updateAvailable") }),
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("button", { type: "button", className: "dp-link-btn", onClick: document2.reload, children: t("status.reload") })
		    ] }) : null,
		    /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-stage-wrap", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-stage", ref: stageRef, children: [
		        placeholder,
		        frameUrl ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
		          "div",
		          {
		            className: "dp-frame-wrap",
		            style: fixed ? { width: `${preset.width * scale}px`, height: `${preset.height * scale}px` } : { width: "100%", height: "100%" },
		            children: [
		              /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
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
		              ),
		              /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
		                AnnotationOverlay,
		                {
		                  viewport: overlayViewport,
		                  shapes: overlayShapes,
		                  ...overlayAnchorRect === void 0 ? {} : { anchorRect: overlayAnchorRect },
		                  ...overlayAnchorLabel === void 0 ? {} : { anchorLabel: overlayAnchorLabel },
		                  tool: overlayTool,
		                  maxShapes: MAX_SHAPES,
		                  onAddShape: addShape
		                }
		              )
		            ]
		          }
		        ) : null
		      ] }),
		      evidenceTarget !== null && evidenceDoc !== null ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
		        EvidencePreview,
		        {
		          t,
		          document: evidenceDoc,
		          comment: evidenceTarget,
		          onClose: () => setEvidenceTarget(null),
		          onToast: (text, tone) => setToast({ text, tone: tone ?? "info" })
		        }
		      ) : null
		    ] }),
		    showDock ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "dp-dock-wrap", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
		        AnnotationDock,
		        {
		          t,
		          tool,
		          onTool: (next) => setTool(next),
		          canDraw: frameConnected,
		          shapeCount: draft?.comment.shapes?.length ?? 0,
		          onUndo: undoShape,
		          onScreenshot: openScreenshot,
		          screenshotDisabled: draft === null && activeComment === null && comments.length === 0
		        }
		      ),
		      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("div", { className: "dp-annotate-hint", "data-dp-hint": tool, children: annotateHint })
		    ] }) : null,
		    panel === "comments" ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
		      CommentSheet,
		      {
		        t,
		        comments,
		        archivedComments: enabled && document2.status === "ready" ? archivedComments : [],
		        resolution: bridge.state.resolution,
		        activeId: activeComment,
		        canSend: sendableCount > 0,
		        sending,
		        canLocate: frameConnected,
		        manualExport,
		        draft,
		        title: props.title,
		        scheme,
		        listening,
		        onSend: () => void send(),
		        onCopy: () => void exportComments(),
		        onNote: updateNote,
		        onDelete: removeComment,
		        onLocate: locate,
		        onReselect: selectAgain,
		        onImportArchive: () => setComments((current2) => mergeArchivedComments(current2, archivedComments)),
		        onClose: closeComments,
		        onDraftNote: updateDraftNote,
		        onDraftAdd: () => {
		          commitDraft();
		        },
		        onDraftDiscard: discardDraft,
		        onDraftPickElement: () => {
		          setTool("point");
		          props.onAnnotate(true);
		        },
		        onEvidence: openEvidence,
		        onReply: handleReply,
		        onResolve: handleResolve
		      }
		    ) : null,
		    panel === "versions" ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
		      VersionsSurface,
		      {
		        t,
		        currentRevision: revision ?? "",
		        currentComments: comments,
		        currentAgentNotes: agentNotes,
		        currentVersion,
		        versions,
		        offline: review.status === "offline",
		        viewRevision,
		        versionState,
		        versionLoading,
		        versionError,
		        onOpenVersion: openVersion,
		        onBack: () => {
		          setViewRevision(null);
		          setVersionError(null);
		          setVersionLoadingRevision(null);
		        },
		        onRestore: handleRestoreVersion,
		        onReopenComment: handleReopenInVersion,
		        onClose: closePanel,
		        onRetryVersion: () => {
		          if (viewRevision !== null) openVersion(viewRevision);
		        }
		      }
		    ) : null,
		    panel === "notes" ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
		      AgentNotesSurface,
		      {
		        t,
		        notes: agentNotes,
		        currentRevision: revision ?? "",
		        versions,
		        comments,
		        latestId: latestNote?.note.id,
		        loading: review.status === "connecting",
		        offline: review.status === "offline",
		        onClose: () => setPanel(null),
		        onRetry: review.retry
		      }
		    ) : null,
		    panel === "tweaks" && frameConnected ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
		      TweakStudio,
		      {
		        t,
		        groups: bridge.state.tweaks,
		        designKey,
		        variant: bridge.state.variant,
		        captureTarget: captureTargetLabel,
		        resetKey: `${frameUrl ?? commentKey}`,
		        externalEpoch: externalTweakEpoch,
		        extraSettings: tweakExtraSettings,
		        onImportSettings: handleTweakSettingsImport,
		        onSelectVariant: depth.selectVariant,
		        onSet: (groupId, controlId, value) => bridge.send({ v: PROTOCOL_VERSION, type: "tweak-set", groupId, controlId, value }),
		        onReset: (groupId) => bridge.send({ v: PROTOCOL_VERSION, type: "tweak-reset", groupId }),
		        onCapture: captureCurrentTweaks,
		        onClose: closePanel,
		        onToast: (text, tone) => setToast({ text, tone: tone ?? "info" })
		      }
		    ) : null,
		    tokensOpen && frameConnected ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
		      DesignTokens,
		      {
		        tokens: depth.tokens,
		        language,
		        onSet: depth.setToken,
		        onApply: depth.applyTokens,
		        onReset: depth.resetTokens,
		        onRefresh: depth.refresh,
		        onClose: () => setTokensOpen(false),
		        onImportSettings: handleDepthSettingsImport
		      }
		    ) : null,
		    toast ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("div", { className: `dp-toast${toast.tone === "error" ? " is-error" : ""}`, role: "status", children: toast.text }) : null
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
		var import_react15 = require("react");
		function describeError(error) {
		  const record = error;
		  const code = typeof record?.code === "string" ? record.code : void 0;
		  const message = typeof record?.message === "string" && record.message.length > 0 ? record.message : "read failed";
		  return { code, message };
		}
		function useBytesDocument(ctx, sessionId, path, version, enabled) {
		  const target = (0, import_react15.useMemo)(() => ({ ctx, sessionId, path }), [ctx, sessionId, path]);
		  const [result, setResult] = (0, import_react15.useState)();
		  const [read, setRead] = (0, import_react15.useState)({ check: 0, reload: 0 });
		  (0, import_react15.useEffect)(() => {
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
		  const refresh = (0, import_react15.useCallback)(() => setRead((value) => ({ ...value, check: value.check + 1 })), []);
		  const reload = (0, import_react15.useCallback)(() => setRead((value) => ({ ...value, reload: value.reload + 1 })), []);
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
		var import_jsx_runtime17 = require("react/jsx-runtime");
		function basename(path) {
		  const clean = path.split(/[?#]/, 1)[0] ?? path;
		  const slash = clean.lastIndexOf("/");
		  const name = clean.slice(slash + 1);
		  return name.length > 0 ? name : clean;
		}
		function makeDesignFence(ctx) {
		  return function DesignFence(props) {
		    const t = useTranslate();
		    const parsed = (0, import_react16.useMemo)(
		      () => props.streaming === true ? null : parseDesignFence(props.code),
		      [props.code, props.streaming]
		    );
		    const enabled = useDeveloperTools(ctx);
		    const domScheme = useColorScheme();
		    const scheme = props.useTheme?.((snapshot) => snapshot.active.colorScheme) ?? domScheme;
		    const [annotate, setAnnotate] = (0, import_react16.useState)(false);
		    const [expanded, setExpanded] = (0, import_react16.useState)(false);
		    const document2 = useDesignPathDocument(
		      ctx,
		      props.sessionId,
		      parsed?.path ?? "",
		      void 0,
		      enabled && parsed !== null
		    );
		    const path = parsed?.path ?? "";
		    const absolutePath = document2.absolutePath;
		    const commentKey = (0, import_react16.useMemo)(
		      () => commentKeyOf(
		        absolutePath,
		        `fence:${path}`,
		        document2.html === null ? "pending" : revisionOf(document2.html)
		      ),
		      [absolutePath, document2.html, path]
		    );
		    const address = (0, import_react16.useMemo)(
		      () => absolutePath === void 0 ? void 0 : fileAddressOf(props.sessionId, absolutePath),
		      [absolutePath, props.sessionId]
		    );
		    const openInHtmlPreview = (0, import_react16.useMemo)(
		      () => address === void 0 ? void 0 : () => ctx.sidebarRight.openResource(address, { kind: "text" }),
		      [address, ctx]
		    );
		    const openInTab = (0, import_react16.useMemo)(
		      () => address === void 0 ? void 0 : () => ctx.sidebarRight.openResource(address, { kind: DESIGN_KIND }),
		      [address, ctx]
		    );
		    (0, import_react16.useEffect)(() => {
		      if (annotate || parsed === null || props.streaming === true) return void 0;
		      const onFocus = () => document2.refresh();
		      window.addEventListener("focus", onFocus);
		      return () => window.removeEventListener("focus", onFocus);
		    }, [annotate, document2.refresh, parsed, props.streaming]);
		    if (props.streaming === true || parsed === null) return props.children ?? null;
		    const title = parsed.title ?? basename(parsed.path);
		    const height = !expanded && parsed.height !== void 0 ? { height: `${parsed.height}px` } : void 0;
		    return /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("figure", { className: `dp-card${expanded ? " is-expanded" : ""}`, style: height, "data-dpr-card": true, "aria-label": title, children: [
		      /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("figcaption", { className: "dp-card-head", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(Icon, { name: "desktop", size: 14 }),
		        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { className: "dp-card-title", children: title }),
		        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { className: "dp-card-path", title: parsed.path, children: parsed.path }),
		        openInTab ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
		          "button",
		          {
		            type: "button",
		            className: "dp-card-btn",
		            title: t("card.openTab"),
		            "aria-label": t("card.openTab"),
		            onClick: openInTab,
		            children: /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(Icon, { name: "external", size: 13 })
		          }
		        ) : null,
		        /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)(
		          "button",
		          {
		            type: "button",
		            className: "dp-card-btn",
		            "aria-expanded": expanded,
		            onClick: () => setExpanded((value) => !value),
		            children: [
		              /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(Icon, { name: expanded ? "minus" : "plus", size: 13 }),
		              /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { children: expanded ? t("card.collapse") : t("card.expand") })
		            ]
		          }
		        )
		      ] }),
		      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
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
		          workspacePath: parsed.path,
		          scheme,
		          seat: "card",
		          onOpenHtmlPreview: openInHtmlPreview
		        }
		      )
		    ] });
		  };
		}

		// src/client/DesignTab.tsx
		var import_react17 = require("react");

		// src/client/design-path.ts
		function projectedString(values) {
		  if (values === void 0) return void 0;
		  const value = values["workingDirectory"];
		  return typeof value === "string" && value.length > 0 ? value : void 0;
		}
		function sessionWorkspaceRoot(state, sessionId) {
		  if (state === void 0) return void 0;
		  const row = state.byId?.[sessionId];
		  return projectedString(state.projectionsBySession?.[sessionId]?.values) ?? projectedString(row?.projectionValues) ?? (typeof row?.cwd === "string" && row.cwd.length > 0 ? row.cwd : void 0);
		}
		function isAbsolutePath(path) {
		  return path.startsWith("/") || /^[A-Za-z]:\//.test(path) || path.startsWith("//");
		}
		function workspaceRelativePath(path, workspaceRoot) {
		  if (path === void 0 || path.length === 0) return void 0;
		  const normalized = path.replace(/\\/g, "/");
		  if (!isAbsolutePath(normalized)) {
		    const relative = normalized.replace(/^\.\//, "");
		    return relative.length > 0 ? relative : void 0;
		  }
		  if (workspaceRoot === void 0 || workspaceRoot.length === 0) return normalized;
		  const root = workspaceRoot.replace(/\\/g, "/").replace(/\/+$/, "");
		  if (root.length === 0) return normalized;
		  if (normalized === root) return void 0;
		  if (normalized.startsWith(`${root}/`)) {
		    const relative = normalized.slice(root.length + 1);
		    return relative.length > 0 ? relative : void 0;
		  }
		  return normalized;
		}

		// src/client/DesignTab.tsx
		var import_jsx_runtime18 = require("react/jsx-runtime");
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
		    const useSessions = props.useSessions;
		    const workspaceRoot = useSessions === void 0 ? void 0 : useSessions((state) => sessionWorkspaceRoot(state, sessionId));
		    const [annotate, setAnnotate] = (0, import_react17.useState)(false);
		    const appliedVersion = (0, import_react17.useRef)(void 0);
		    if (!annotate) appliedVersion.current = version;
		    const suspended = annotate;
		    const docVersion = suspended ? appliedVersion.current : version;
		    const document2 = useDesignDocument(ctx, sessionId, tab.contentId, docVersion, enabled);
		    const revision = (0, import_react17.useMemo)(() => document2.html === null ? "pending" : revisionOf(document2.html), [document2.html]);
		    const absolutePath = document2.absolutePath ?? info.value?.absolutePath;
		    const commentKey = commentKeyOf(absolutePath, tab.contentId, revision);
		    const legacyCommentKey = commentKeyOf(absolutePath, tab.contentId);
		    const updateAvailable = suspended && version !== appliedVersion.current;
		    const rawWorkspacePath = file?.path ?? parseFileAddress(tab.contentId)?.path;
		    const workspacePath = workspaceRelativePath(rawWorkspacePath, workspaceRoot);
		    const bindRefresh = (0, import_react17.useCallback)(
		      (reload) => tab.actions.bindCommands({ refresh: reload }),
		      [tab.actions]
		    );
		    const openInHtmlPreview = (0, import_react17.useCallback)(() => {
		      ctx.sidebarRight.openResource(tab.contentId, { kind: "text" });
		    }, [ctx, tab.contentId]);
		    return /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(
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
		        workspacePath,
		        scheme,
		        seat: "tab",
		        bindRefresh,
		        onOpenHtmlPreview: openInHtmlPreview
		      }
		    );
		  };
		}

		// src/client/MenuItem.tsx
		var import_jsx_runtime19 = require("react/jsx-runtime");
		function makeMenuItem(ctx) {
		  return function OpenAsDesignItem({ tab, dismiss, sessionId }) {
		    const t = useTranslate();
		    if (!isHtmlFileAddress(tab.contentId) || tab.kind === DESIGN_KIND) return null;
		    const mounted = ctx.sidebarRight.mounted.getSnapshot();
		    if (mounted !== void 0 && mounted !== sessionId) return null;
		    return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(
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
		          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(Icon, { name: "annotate", size: 15 }),
		          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { children: t("menu.openAsDesign") })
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
		`;

		// src/client/index.tsx
		var inject = [
		  "slots",
		  "sidebarRightTabs",
		  "sidebarRight",
		  "resources",
		  "remote",
		  "remote.workspaceFiles",
		  "remote.commands",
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
