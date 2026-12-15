/**
 * Host-side visual QA for design HTML files.
 *
 * `design_preview_qa` loads one workspace design in headless Chromium at a
 * desktop, tablet, or mobile viewport and in light or dark scheme, captures a
 * PNG, and runs structural checks: console errors, uncaught page errors,
 * horizontal overflow at the requested width, broken resources, and image load
 * failures. The renderer is testable without a browser by injecting a launcher
 * (`QaBrowserLauncher`).
 *
 * The tool registers through the DSH `tools` service and returns an output
 * contract with `output.render`: a text report plus an `ImageBlock` whose
 * `ImageAttachmentRef` comes from the optional Host `attachments` service
 * (`saveImages`). When that service is unavailable (or rejects the image), the
 * checks are still returned and the PNG is saved to a host cache path instead.
 *
 * This module uses structural DSH types on purpose: the Host half stays free of
 * DSH runtime imports, and only `playwright-core` is loaded dynamically when a
 * real screenshot is taken.
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync } from 'node:fs'
import { mkdir, realpath, stat, writeFile } from 'node:fs/promises'
import { homedir as osHomedir, tmpdir as osTmpdir } from 'node:os'
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

// ---- Public vocabulary ----------------------------------------------------

/** Registered agent tool name. */
export const QA_TOOL_NAME = 'design_preview_qa'

/** Chromium executable override; takes precedence over discovery. */
export const QA_CHROMIUM_ENV = 'DSH_DESIGN_PREVIEW_CHROMIUM'

/** Default navigation and capture timeout. */
export const QA_DEFAULT_TIMEOUT_MS = 15_000

/** Default budget for fonts, lazy images, and two animation frames. */
export const QA_DEFAULT_SETTLE_MS = 2_000

export type QaViewportPreset = 'desktop' | 'tablet' | 'mobile'
export type QaColorScheme = 'light' | 'dark'
export type QaImageMediaType = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'

/** Viewport presets the QA renderer supports. */
export const QA_VIEWPORTS: Readonly<Record<QaViewportPreset, { readonly width: number; readonly height: number }>> = {
  desktop: { width: 1280, height: 800 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 390, height: 844 },
}

/** Supported viewport presets in stable order. */
export const QA_VIEWPORT_PRESETS: readonly QaViewportPreset[] = ['desktop', 'tablet', 'mobile']

/** Supported color schemes. */
export const QA_COLOR_SCHEMES: readonly QaColorScheme[] = ['light', 'dark']

const CANNED_VIEWPORT_ERROR =
  'viewport must be one of desktop (1280x800), tablet (768x1024), or mobile (390x844)'
const CANNED_THEME_ERROR = 'theme must be "light" or "dark"'

export interface QaViewport {
  readonly preset: QaViewportPreset
  readonly width: number
  readonly height: number
}

/** Resolve one viewport preset to CSS pixel dimensions. */
export function resolveQaViewport(preset: string): QaViewport {
  if (preset !== 'desktop' && preset !== 'tablet' && preset !== 'mobile') {
    throw new Error(`${CANNED_VIEWPORT_ERROR}; received ${JSON.stringify(preset)}`)
  }
  const { width, height } = QA_VIEWPORTS[preset]
  return { preset, width, height }
}

function resolveQaScheme(theme: unknown): QaColorScheme {
  if (theme !== 'light' && theme !== 'dark') {
    throw new Error(`${CANNED_THEME_ERROR}; received ${JSON.stringify(theme)}`)
  }
  return theme
}

// ---- Structural DSH contracts ----------------------------------------------
//
// These mirror the exact shapes exposed by the DSH 0.3 Host services
// (`tools`, `attachments`, `workingDirectory`) and `ToolDefinition` /
// `ContentBlock` contracts. Keeping them structural avoids adding DSH runtime
// or type dependencies to the plugin bundle.

export type QaJsonValue = null | boolean | number | string | QaJsonValue[] | { [key: string]: QaJsonValue }

export type QaJsonSchemaType = 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null'
export type QaJsonSchemaScalar = string | number | boolean | null

/** Enforced JSON Schema subset accepted by DSH `output.schema`. */
export interface QaJsonSchemaNode {
  type?: QaJsonSchemaType
  oneOf?: QaJsonSchemaNode[]
  properties?: Record<string, QaJsonSchemaNode>
  required?: string[]
  additionalProperties?: boolean
  items?: QaJsonSchemaNode
  enum?: readonly QaJsonSchemaScalar[]
  const?: QaJsonSchemaScalar
  description?: string
  title?: string
  default?: QaJsonValue
  examples?: QaJsonValue
}

export interface QaTextBlock {
  readonly type: 'text'
  readonly text: string
}

/** Mirrors DSH `ImageAttachmentRef`; the attachment id is a runtime string. */
export interface QaImageAttachmentRef {
  readonly attachmentId: string
  readonly mediaType: QaImageMediaType
  readonly bytes: number
  readonly width: number
  readonly height: number
  readonly name?: string
  readonly originalDimensions?: { readonly width: number; readonly height: number }
}

export interface QaImageBlock {
  readonly type: 'image'
  readonly attachment: QaImageAttachmentRef
}

export type QaContentBlock = QaTextBlock | QaImageBlock

/** Mirrors DSH `SaveImageAttachment`. */
export interface QaSaveImageAttachment {
  readonly data: Uint8Array
  readonly mediaType: QaImageMediaType
  readonly name?: string
}

/** The part of DSH's `attachments` service the QA tool uses. */
export interface QaAttachmentsService {
  saveImages(inputs: readonly QaSaveImageAttachment[]): Promise<readonly QaImageAttachmentRef[]>
}

/** The part of DSH's `workingDirectory` service the QA tool uses. */
export interface QaWorkingDirectoryService {
  ensure(agent: unknown, signal?: AbortSignal): Promise<string>
}

/** Minimal live Agent shape needed to resolve the session workspace. */
export interface QaAgentLike {
  readonly id?: string
  readonly session?: { requestHeader?: () => { readonly cwd?: string } | undefined }
}

/** Mirrors DSH `ToolRunContext` for the members this tool reads. */
export interface QaToolRunContext {
  readonly signal: AbortSignal
  readonly agent?: QaAgentLike
}

/** Mirrors DSH `ToolCallView` (`generic` card) for the QA tool's call row. */
export interface QaPresentCall {
  readonly card: 'generic'
  readonly title: string
  readonly kind?: 'read'
  readonly locations?: readonly { readonly path: string }[]
}

/** Mirrors DSH `ToolDefinition` for the members this tool declares. */
export interface QaToolDefinition {
  readonly name: string
  readonly description: string
  readonly parameters: Record<string, unknown>
  readonly output: {
    readonly schema: QaJsonSchemaNode
    readonly render: (args: unknown, value: QaJsonValue) => QaContentBlock[]
  }
  execute(args: unknown, exec: QaToolRunContext): Promise<unknown>
  isConcurrencySafe?(args: unknown): boolean
  presentCall?(args: unknown): QaPresentCall | undefined
}

/** The part of DSH's `tools` service the QA tool registers with. */
export interface QaToolRegistry {
  register(tool: QaToolDefinition): () => void
}

/** A Cordis-style scope that exposes a tools registry; a bare registry is accepted too. */
export interface QaToolScope {
  readonly tools?: QaToolRegistry
  get?(name: string): unknown
}

export type QaToolTarget = QaToolScope | QaToolRegistry

// ---- Tool arguments and check result types --------------------------------

export interface QaToolArgs {
  readonly path: string
  readonly viewport: QaViewportPreset
  readonly theme: QaColorScheme
  readonly fullPage: boolean
}

export type QaImageFailureReason = 'failed' | 'pending'

export interface QaBrokenResource {
  readonly url: string
  readonly reason: string
  readonly status?: number
  readonly resourceType?: string
}

export interface QaImageFailure {
  readonly src: string
  readonly alt?: string
  readonly reason: QaImageFailureReason
}

export interface QaOverflowOffender {
  readonly selector: string
  readonly right: number
  readonly width: number
}

export interface QaHorizontalOverflow {
  readonly overflow: boolean
  readonly scrollWidth: number
  readonly viewportWidth: number
  readonly overflowPx: number
  readonly offenders: readonly QaOverflowOffender[]
}

export interface QaCheckCounts {
  readonly consoleErrors: number
  readonly pageErrors: number
  readonly brokenResources: number
  readonly imageFailures: number
  readonly overflowOffenders: number
}

export interface QaChecks {
  readonly consoleErrors: readonly string[]
  readonly pageErrors: readonly string[]
  readonly brokenResources: readonly QaBrokenResource[]
  readonly imageFailures: readonly QaImageFailure[]
  readonly horizontalOverflow: QaHorizontalOverflow
  readonly loadTimedOut: boolean
  /** Totals before each list was capped; list lengths may be smaller. */
  readonly counts: QaCheckCounts
}

// ---- Accessibility report --------------------------------------------------

export type QaImageAltIssueKind = 'missing-alt' | 'empty-alt' | 'linked-image'
export type QaFontIssueKind = 'load-failure' | 'fallback'
export type QaFontIssueStatus = 'error' | 'loading' | 'unloaded'

/** One WCAG AA text-contrast failure (effective colors after compositing). */
export interface QaContrastFailure {
  readonly selector: string
  readonly text: string
  /** Effective foreground color as `#rrggbb`. */
  readonly fg: string
  /** Effective background color as `#rrggbb`. */
  readonly bg: string
  /** Contrast ratio, rounded to two decimals. */
  readonly ratio: number
  /** Computed font size in CSS pixels. */
  readonly size: number
  /** Required AA ratio: 4.5 normal, 3.0 large. */
  readonly required: number
  /** Whether the large-text threshold applied. */
  readonly large: boolean
  readonly fontWeight: number
}

export interface QaRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** One interactive target below the 24x24 CSS-pixel minimum (WCAG 2.5.8). */
export interface QaTargetSizeIssue {
  readonly selector: string
  readonly label?: string
  readonly rect: QaRect
  /** Minimum target side in CSS pixels (24). */
  readonly threshold: number
}

/** One image alt-text issue. */
export interface QaImageAltIssue {
  readonly kind: QaImageAltIssueKind
  readonly selector: string
  readonly src: string
  /** Raw `alt` attribute when present (may be empty). */
  readonly alt?: string
  readonly reason: string
}

/** One font load failure or element falling back from a declared font. */
export interface QaFontIssue {
  readonly kind: QaFontIssueKind
  readonly family: string
  /** Element using the font (fallback issues only). */
  readonly selector?: string
  readonly text?: string
  /** Computed `font-family` list on the fallback element. */
  readonly fontFamily?: string
  readonly status?: QaFontIssueStatus
  readonly weight?: string
  readonly style?: string
}

/** Separate 44px touch-target guidance, reported without failing the build. */
export interface QaTouchGuidance {
  readonly minimum: number
  readonly recommended: number
  /** Visible interactive targets whose smaller side is below `recommended`. */
  readonly underRecommended: number
}

export interface QaAccessibilityCounts {
  readonly contrastFailures: number
  readonly smallTargets: number
  readonly imageAltIssues: number
  readonly fontIssues: number
}

export interface QaAccessibilityReport {
  readonly contrastFailures: readonly QaContrastFailure[]
  readonly smallTargets: readonly QaTargetSizeIssue[]
  readonly imageAltIssues: readonly QaImageAltIssue[]
  readonly fontIssues: readonly QaFontIssue[]
  readonly touchGuidance: QaTouchGuidance
  /** Totals before each list was capped; list lengths may be smaller. */
  readonly counts: QaAccessibilityCounts
}

export interface QaScreenshotInfo {
  readonly width: number
  readonly height: number
  readonly bytes: number
}

export interface QaImageAttachmentValue {
  readonly attachmentId: string
  readonly mediaType: QaImageMediaType
  readonly bytes: number
  readonly width: number
  readonly height: number
  readonly name?: string
  readonly originalDimensions?: { readonly width: number; readonly height: number }
}

/** Canonical JSON value of `design_preview_qa`. */
export interface QaToolValue {
  readonly file: string
  readonly viewport: QaViewportPreset
  readonly width: number
  readonly height: number
  readonly theme: QaColorScheme
  readonly fullPage: boolean
  readonly pageHeight: number
  readonly screenshot: QaScreenshotInfo
  readonly ok: boolean
  readonly checks: QaChecks
  readonly accessibility: QaAccessibilityReport
  readonly image?: QaImageAttachmentValue
  readonly imagePath?: string
  readonly note?: string
}

// ---- Browser abstraction (injectable for tests) ----------------------------

export interface QaConsoleMessage {
  type(): string
  text(): string
  location?(): { url?: string; lineNumber?: number; columnNumber?: number }
}

export interface QaRequest {
  url(): string
  resourceType?(): string
  failure?(): { errorText?: string } | null
}

export interface QaResponse {
  url(): string
  status(): number
  request?(): QaRequest
}

export interface QaContextOptions {
  readonly viewport: { readonly width: number; readonly height: number }
  readonly colorScheme: QaColorScheme
  readonly deviceScaleFactor: number
}

export interface QaScreenshotOptions {
  readonly type: 'png'
  readonly fullPage: boolean
  readonly animations: 'disabled'
  readonly caret: 'hide'
  readonly timeout: number
}

export interface QaPage {
  on(event: 'console', listener: (message: QaConsoleMessage) => void): unknown
  on(event: 'pageerror', listener: (error: unknown) => void): unknown
  on(event: 'requestfailed', listener: (request: QaRequest) => void): unknown
  on(event: 'response', listener: (response: QaResponse) => void): unknown
  goto(url: string, options: { readonly waitUntil: 'load'; readonly timeout: number }): Promise<unknown>
  emulateMedia(options: { readonly colorScheme: QaColorScheme }): Promise<unknown>
  evaluate<T>(expression: string): Promise<T>
  screenshot(options: QaScreenshotOptions): Promise<Uint8Array>
}

export interface QaContext {
  newPage(): Promise<QaPage>
  addInitScript(script: string): Promise<unknown>
  close(): Promise<unknown>
}

export interface QaBrowser {
  newContext(options: QaContextOptions): Promise<QaContext>
  close(): Promise<unknown>
}

export interface QaLaunchOptions {
  /** Navigation timeout; also bounds browser launch. */
  readonly timeoutMs?: number
  readonly env?: Readonly<Record<string, string | undefined>>
  /** Explicit executable override supplied by the caller. */
  readonly executablePath?: string
  readonly homedir?: string
}

export type QaBrowserLauncher = (options: QaLaunchOptions) => Promise<QaBrowser>

/** Raised when no usable Chromium executable can be found or launched. */
export class QaBrowserUnavailableError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'QaBrowserUnavailableError'
  }
}

// ---- Limits and output schema ---------------------------------------------

const MAX_CONSOLE_ERRORS = 10
const MAX_PAGE_ERRORS = 10
const MAX_BROKEN_RESOURCES = 10
const MAX_IMAGE_FAILURES = 10
const MAX_OVERFLOW_OFFENDERS = 8
const MAX_ERROR_TEXT = 400
const MAX_URL_TEXT = 300

/** WCAG 2.1 AA minimum contrast for normal text. */
export const QA_CONTRAST_AA_NORMAL = 4.5
/** WCAG 2.1 AA minimum contrast for large text (>=24px, or >=18.66px bold). */
export const QA_CONTRAST_AA_LARGE = 3
export const QA_LARGE_TEXT_PX = 24
export const QA_LARGE_BOLD_PX = 18.66
export const QA_LARGE_BOLD_WEIGHT = 700
/** WCAG 2.5.8 minimum target size in CSS pixels. */
export const QA_TARGET_SIZE_MIN = 24
/** Recommended touch-target size in CSS pixels (reported separately). */
export const QA_TARGET_SIZE_TOUCH = 44

const MAX_CONTRAST_FAILURES = 12
const MAX_SMALL_TARGETS = 10
const MAX_IMAGE_ALT_ISSUES = 10
const MAX_FONT_ISSUES = 10
const MAX_A11Y_TEXT = 80

const IMAGE_MEDIA_TYPES: readonly QaImageMediaType[] = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

const QA_CHECKS_SCHEMA: QaJsonSchemaNode = {
  type: 'object',
  additionalProperties: false,
  required: [
    'consoleErrors',
    'pageErrors',
    'brokenResources',
    'imageFailures',
    'horizontalOverflow',
    'loadTimedOut',
    'counts',
  ],
  properties: {
    consoleErrors: {
      type: 'array',
      description: 'Console errors (capped; see counts).',
      items: { type: 'string' },
    },
    pageErrors: {
      type: 'array',
      description: 'Uncaught page errors (capped; see counts).',
      items: { type: 'string' },
    },
    brokenResources: {
      type: 'array',
      description: 'Failed or HTTP-error subresource requests (capped; see counts).',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['url', 'reason'],
        properties: {
          url: { type: 'string' },
          reason: { type: 'string' },
          status: { type: 'integer' },
          resourceType: { type: 'string' },
        },
      },
    },
    imageFailures: {
      type: 'array',
      description: 'Images that failed to load or never completed (capped; see counts).',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['src', 'reason'],
        properties: {
          src: { type: 'string' },
          alt: { type: 'string' },
          reason: { type: 'string', enum: ['failed', 'pending'] },
        },
      },
    },
    horizontalOverflow: {
      type: 'object',
      additionalProperties: false,
      required: ['overflow', 'scrollWidth', 'viewportWidth', 'overflowPx', 'offenders'],
      properties: {
        overflow: { type: 'boolean' },
        scrollWidth: { type: 'integer' },
        viewportWidth: { type: 'integer' },
        overflowPx: { type: 'integer' },
        offenders: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['selector', 'right', 'width'],
            properties: {
              selector: { type: 'string' },
              right: { type: 'integer' },
              width: { type: 'integer' },
            },
          },
        },
      },
    },
    loadTimedOut: { type: 'boolean', description: 'The load event did not fire before the timeout.' },
    counts: {
      type: 'object',
      additionalProperties: false,
      required: ['consoleErrors', 'pageErrors', 'brokenResources', 'imageFailures', 'overflowOffenders'],
      properties: {
        consoleErrors: { type: 'integer' },
        pageErrors: { type: 'integer' },
        brokenResources: { type: 'integer' },
        imageFailures: { type: 'integer' },
        overflowOffenders: { type: 'integer' },
      },
    },
  },
}

const QA_ACCESSIBILITY_SCHEMA: QaJsonSchemaNode = {
  type: 'object',
  description: 'Accessibility checks: WCAG AA contrast, target sizes, image alt text, and font loading.',
  additionalProperties: false,
  required: ['contrastFailures', 'smallTargets', 'imageAltIssues', 'fontIssues', 'touchGuidance', 'counts'],
  properties: {
    contrastFailures: {
      type: 'array',
      description: 'Visible text elements below the AA contrast threshold (capped; see counts).',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['selector', 'text', 'fg', 'bg', 'ratio', 'size', 'required', 'large', 'fontWeight'],
        properties: {
          selector: { type: 'string' },
          text: { type: 'string' },
          fg: { type: 'string' },
          bg: { type: 'string' },
          ratio: { type: 'number' },
          size: { type: 'number' },
          required: { type: 'number' },
          large: { type: 'boolean' },
          fontWeight: { type: 'number' },
        },
      },
    },
    smallTargets: {
      type: 'array',
      description: 'Visible interactive targets below 24x24 CSS px (capped; see counts).',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['selector', 'rect', 'threshold'],
        properties: {
          selector: { type: 'string' },
          label: { type: 'string' },
          rect: {
            type: 'object',
            additionalProperties: false,
            required: ['x', 'y', 'width', 'height'],
            properties: {
              x: { type: 'number' },
              y: { type: 'number' },
              width: { type: 'number' },
              height: { type: 'number' },
            },
          },
          threshold: { type: 'number' },
        },
      },
    },
    imageAltIssues: {
      type: 'array',
      description: 'Images with missing or meaningfully-empty alt text (capped; see counts).',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'selector', 'src', 'reason'],
        properties: {
          kind: { type: 'string', enum: ['missing-alt', 'empty-alt', 'linked-image'] },
          selector: { type: 'string' },
          src: { type: 'string' },
          alt: { type: 'string' },
          reason: { type: 'string' },
        },
      },
    },
    fontIssues: {
      type: 'array',
      description: 'Declared font load failures and elements falling back to another font (capped; see counts).',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'family'],
        properties: {
          kind: { type: 'string', enum: ['load-failure', 'fallback'] },
          family: { type: 'string' },
          selector: { type: 'string' },
          text: { type: 'string' },
          fontFamily: { type: 'string' },
          status: { type: 'string', enum: ['error', 'loading', 'unloaded'] },
          weight: { type: 'string' },
          style: { type: 'string' },
        },
      },
    },
    touchGuidance: {
      type: 'object',
      description: '44px touch-target guidance; informational and never fails ok.',
      additionalProperties: false,
      required: ['minimum', 'recommended', 'underRecommended'],
      properties: {
        minimum: { type: 'integer' },
        recommended: { type: 'integer' },
        underRecommended: { type: 'integer' },
      },
    },
    counts: {
      type: 'object',
      additionalProperties: false,
      required: ['contrastFailures', 'smallTargets', 'imageAltIssues', 'fontIssues'],
      properties: {
        contrastFailures: { type: 'integer' },
        smallTargets: { type: 'integer' },
        imageAltIssues: { type: 'integer' },
        fontIssues: { type: 'integer' },
      },
    },
  },
}

const QA_OUTPUT_SCHEMA: QaJsonSchemaNode = {
  type: 'object',
  additionalProperties: false,
  required: [
    'file',
    'viewport',
    'width',
    'height',
    'theme',
    'fullPage',
    'pageHeight',
    'screenshot',
    'ok',
    'checks',
    'accessibility',
  ],
  properties: {
    file: { type: 'string', description: 'Design path relative to the session workspace.' },
    viewport: { type: 'string', enum: ['desktop', 'tablet', 'mobile'] },
    width: { type: 'integer', description: 'Requested viewport width in CSS pixels.' },
    height: { type: 'integer', description: 'Requested viewport height in CSS pixels.' },
    theme: { type: 'string', enum: ['light', 'dark'] },
    fullPage: { type: 'boolean' },
    pageHeight: { type: 'integer', description: 'Document scroll height in CSS pixels at this viewport.' },
    screenshot: {
      type: 'object',
      additionalProperties: false,
      required: ['width', 'height', 'bytes'],
      properties: {
        width: { type: 'integer' },
        height: { type: 'integer' },
        bytes: { type: 'integer' },
      },
    },
    ok: { type: 'boolean', description: 'True when every check passed.' },
    checks: QA_CHECKS_SCHEMA,
    accessibility: QA_ACCESSIBILITY_SCHEMA,
    image: {
      type: 'object',
      description: 'Durable attachment reference for the screenshot, when attached.',
      additionalProperties: false,
      required: ['attachmentId', 'mediaType', 'bytes', 'width', 'height'],
      properties: {
        attachmentId: { type: 'string' },
        mediaType: { type: 'string', enum: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] },
        bytes: { type: 'integer' },
        width: { type: 'integer' },
        height: { type: 'integer' },
        name: { type: 'string' },
        originalDimensions: {
          type: 'object',
          additionalProperties: false,
          required: ['width', 'height'],
          properties: {
            width: { type: 'integer' },
            height: { type: 'integer' },
          },
        },
      },
    },
    imagePath: { type: 'string', description: 'Absolute host path where the PNG was saved when it could not be attached.' },
    note: { type: 'string', description: 'Why the screenshot was not attached.' },
  },
}

const QA_TOOL_PARAMETERS: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  properties: {
    path: {
      type: 'string',
      description: 'Workspace-relative or absolute path to an .html design file inside the session workspace.',
    },
    viewport: {
      type: 'string',
      enum: ['desktop', 'tablet', 'mobile'],
      default: 'desktop',
      description: 'Viewport preset: desktop 1280x800, tablet 768x1024, or mobile 390x844. Defaults to desktop.',
    },
    theme: {
      type: 'string',
      enum: ['light', 'dark'],
      default: 'light',
      description: 'Color scheme emulated for prefers-color-scheme and color-scheme. Defaults to light.',
    },
    fullPage: {
      type: 'boolean',
      default: false,
      description: 'Capture the whole scrollable page instead of only the viewport. Defaults to false.',
    },
  },
  required: ['path'],
}

const QA_TOOL_DESCRIPTION =
  'Render a design HTML file and run visual QA checks on it: console errors, uncaught page errors, horizontal overflow at the viewport width, broken resources, image load failures, and accessibility checks (WCAG AA text contrast, 24x24 target sizes with 44px touch guidance, image alt text, and loaded fonts). Returns a text report with the checks and a screenshot image. Use it to verify a design after editing, including responsive viewports and light/dark color schemes.'

// ---- Small helpers ---------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message || error.name || 'Error'
  if (typeof error === 'string') return error
  try {
    const json = JSON.stringify(error)
    if (typeof json === 'string') return json
  } catch {
    // Fall through to String().
  }
  return String(error)
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function truncateText(text: string, max: number): string {
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(0, max - 1))}…`
}

function compactError(error: unknown, max = 600): string {
  return truncateText(collapseWhitespace(errorMessage(error)), max)
}

function nonNegativeInteger(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  return Math.max(0, Math.round(value))
}

function isQaImageMediaType(value: unknown): value is QaImageMediaType {
  return typeof value === 'string' && (IMAGE_MEDIA_TYPES as readonly string[]).includes(value)
}

function isTimeoutError(error: unknown): boolean {
  const name = typeof error === 'object' && error !== null && 'name' in error ? String((error as { name?: unknown }).name) : ''
  if (/timeout/i.test(name)) return true
  return /timeout\s+\d+\s*ms\s+exceeded/i.test(errorMessage(error)) || /timed?\s*out/i.test(name)
}

function abortError(signal: AbortSignal | undefined): Error {
  const reason: unknown = signal?.reason
  if (reason instanceof Error) return reason
  const error = new Error('design_preview_qa was aborted')
  error.name = 'AbortError'
  return error
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw abortError(signal)
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

// ---- Argument validation ---------------------------------------------------

function validateViewport(raw: unknown): QaViewportPreset {
  if (raw === undefined) return 'desktop'
  if (raw !== 'desktop' && raw !== 'tablet' && raw !== 'mobile') {
    throw new Error(`${CANNED_VIEWPORT_ERROR}; received ${JSON.stringify(raw)}`)
  }
  return raw
}

function validateTheme(raw: unknown): QaColorScheme {
  if (raw === undefined) return 'light'
  if (raw !== 'light' && raw !== 'dark') {
    throw new Error(`${CANNED_THEME_ERROR}; received ${JSON.stringify(raw)}`)
  }
  return raw
}

/**
 * Validate and normalize `design_preview_qa` arguments.
 * @param raw - unvalidated model arguments.
 * @returns normalized arguments with defaults applied.
 */
export function validateQaArgs(raw: unknown): QaToolArgs {
  if (!isRecord(raw)) {
    throw new Error('design_preview_qa expects an object argument with a `path` field')
  }
  const allowed = new Set(['path', 'viewport', 'theme', 'fullPage'])
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) {
      throw new Error(
        `design_preview_qa does not accept \`${key}\`; accepted parameters: path, viewport, theme, fullPage`,
      )
    }
  }
  if (typeof raw.path !== 'string' || raw.path.trim().length === 0) {
    throw new Error('design_preview_qa requires `path` as a non-empty workspace path to an HTML file')
  }
  const viewport = validateViewport(raw.viewport)
  const theme = validateTheme(raw.theme)
  let fullPage = false
  if (raw.fullPage !== undefined) {
    if (typeof raw.fullPage !== 'boolean') {
      throw new Error('design_preview_qa: `fullPage` must be a boolean')
    }
    fullPage = raw.fullPage
  }
  return { path: raw.path.trim(), viewport, theme, fullPage }
}

// ---- Workspace and design file resolution ----------------------------------

export interface ResolvedDesignFile {
  /** Canonical absolute host path of the design file. */
  readonly path: string
  /** Slash-separated path relative to the workspace, used in reports. */
  readonly displayPath: string
  /** Canonical absolute workspace root. */
  readonly workspace: string
}

function isInside(root: string, candidate: string): boolean {
  const rel = relative(root, candidate)
  return rel.length > 0 && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

/**
 * Resolve a model-supplied design path inside the session workspace, reject
 * symlink escapes, and require an HTML file.
 * @param input - workspace-relative or absolute path.
 * @param workspace - session workspace root.
 * @returns canonical path, display path, and workspace root.
 */
export async function resolveDesignFile(input: string, workspace: string): Promise<ResolvedDesignFile> {
  const trimmed = typeof input === 'string' ? input.trim() : ''
  if (trimmed.length === 0) throw new Error('design file path is empty')
  const rawWorkspace = resolve(workspace)
  let workspaceReal: string
  try {
    workspaceReal = await realpath(rawWorkspace)
  } catch {
    throw new Error(`cannot resolve design "${trimmed}": session workspace ${rawWorkspace} is unavailable`)
  }
  const candidate = isAbsolute(trimmed) ? resolve(trimmed) : resolve(workspaceReal, trimmed)
  if (!isInside(workspaceReal, candidate)) {
    throw new Error(`design file must be inside the session workspace: "${trimmed}" resolves to ${candidate}`)
  }
  let fileReal: string
  try {
    fileReal = await realpath(candidate)
  } catch {
    const displayWorkspace = workspaceReal === rawWorkspace ? rawWorkspace : workspaceReal
    throw new Error(`design file not found: "${trimmed}" (in workspace ${displayWorkspace})`)
  }
  if (!isInside(workspaceReal, fileReal)) {
    throw new Error(`design file resolves outside the session workspace: "${trimmed}"`)
  }
  let info
  try {
    info = await stat(fileReal)
  } catch (error) {
    throw new Error(`cannot read design file "${trimmed}": ${compactError(error, 200)}`)
  }
  if (!info.isFile()) {
    throw new Error(`design path is not a file: "${trimmed}"`)
  }
  if (!/\.html?$/i.test(fileReal)) {
    throw new Error(`design file must be .html or .htm: "${trimmed}"`)
  }
  const displayPath = relative(workspaceReal, fileReal).split(sep).join('/')
  return { path: fileReal, displayPath, workspace: workspaceReal }
}

/** Render a resource URL relative to the workspace when it is a local file. */
export function displayResourceUrl(url: string, workspace?: string): string {
  if (typeof url !== 'string' || url.length === 0) return ''
  if (workspace !== undefined && workspace.length > 0) {
    try {
      const rootUrl = pathToFileURL(resolve(workspace)).href
      const prefix = rootUrl.endsWith('/') ? rootUrl : `${rootUrl}/`
      if (url.startsWith(prefix)) {
        const encoded = url.slice(prefix.length)
        let decoded = encoded
        try {
          decoded = decodeURIComponent(encoded)
        } catch {
          // Keep the encoded form when it is not valid percent-encoding.
        }
        if (decoded.length > 0) return truncateText(decoded, MAX_URL_TEXT)
      }
    } catch {
      // Fall through to the raw URL.
    }
  }
  return truncateText(url, MAX_URL_TEXT)
}

// ---- PNG header inspection -------------------------------------------------

/**
 * Read the raster dimensions from a PNG signature and IHDR chunk.
 * @param png - encoded PNG bytes.
 * @returns width and height in pixels, or undefined when the bytes are not a PNG header.
 */
export function pngDimensions(png: Uint8Array): { width: number; height: number } | undefined {
  if (!(png instanceof Uint8Array) || png.byteLength < 24) return undefined
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  for (let index = 0; index < signature.length; index += 1) {
    if (png[index] !== signature[index]) return undefined
  }
  if (png[12] !== 0x49 || png[13] !== 0x48 || png[14] !== 0x44 || png[15] !== 0x52) return undefined
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
  return { width: view.getUint32(16), height: view.getUint32(20) }
}

// ---- Chromium discovery ----------------------------------------------------

export type ChromiumCandidateSource =
  | 'env'
  | 'playwright-headless-shell'
  | 'playwright-chromium'
  | 'playwright'
  | 'system'

export interface ChromiumCandidate {
  readonly path: string
  readonly source: ChromiumCandidateSource
}

export interface ChromiumDiscoveryOptions {
  readonly env?: Readonly<Record<string, string | undefined>>
  readonly platform?: NodeJS.Platform
  readonly homedir?: string
  /** File-existence probe; defaults to `fs.existsSync`. */
  readonly exists?: (path: string) => boolean
  /** Directory listing probe; defaults to `fs.readdirSync` returning names. */
  readonly readdir?: (path: string) => readonly string[]
  /** Value of `chromium.executablePath()`, used to prefer the matching revision. */
  readonly playwrightExecutablePath?: string
}

function safeReaddir(path: string): readonly string[] {
  try {
    return existsSync(path) ? readdirSync(path) : []
  } catch {
    return []
  }
}

function resolveBrowsersRoot(
  env: Readonly<Record<string, string | undefined>>,
  platform: NodeJS.Platform,
  home: string,
  fromExecutable: string | undefined,
): string | undefined {
  const configured = env.PLAYWRIGHT_BROWSERS_PATH?.trim()
  if (configured === '0') return fromExecutable
  if (configured) return resolve(configured)
  if (fromExecutable) return fromExecutable
  if (platform === 'darwin') return join(home, 'Library', 'Caches', 'ms-playwright')
  if (platform === 'win32') {
    const local = env.LOCALAPPDATA?.trim()
    return join(local && local.length > 0 ? local : join(home, 'AppData', 'Local'), 'ms-playwright')
  }
  const xdg = env.XDG_CACHE_HOME?.trim()
  return join(xdg && xdg.length > 0 ? resolve(xdg) : join(home, '.cache'), 'ms-playwright')
}

function parsePlaywrightExecutable(
  executablePath: string | undefined,
  platform: NodeJS.Platform,
): { root: string; revision: number } | undefined {
  if (!executablePath) return undefined
  const parts = executablePath.split(/[\\/]+/).filter((part) => part.length > 0)
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const part = parts[index]
    if (part === undefined) continue
    const match = /^chromium(?:_headless_shell)?-(\d+)$/.exec(part)
    if (!match) continue
    const revision = Number(match[1])
    if (!Number.isSafeInteger(revision) || revision <= 0) continue
    const rootParts = parts.slice(0, index)
    if (rootParts.length === 0) return undefined
    const absolute = isAbsolute(executablePath)
    if (platform === 'win32') {
      // A drive letter or UNC prefix is part of the first segment; only unix roots need a leading slash.
      const unc = /^\\\\/.test(executablePath) ? '\\\\' : ''
      return { root: `${unc}${rootParts.join('\\')}`, revision }
    }
    return { root: `${absolute ? '/' : ''}${rootParts.join('/')}`, revision }
  }
  return undefined
}

function headlessShellBinaryPaths(root: string, dirName: string, platform: NodeJS.Platform): string[] {
  if (platform === 'win32') {
    return [
      join(root, dirName, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'),
      join(root, dirName, 'chrome-headless-shell-win32', 'chrome-headless-shell.exe'),
      join(root, dirName, 'chrome-win', 'headless_shell.exe'),
    ]
  }
  if (platform === 'darwin') {
    return [
      join(root, dirName, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'),
      join(root, dirName, 'chrome-headless-shell-mac-x64', 'chrome-headless-shell'),
      join(root, dirName, 'chrome-mac', 'headless_shell'),
    ]
  }
  return [
    join(root, dirName, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
    join(root, dirName, 'chrome-linux', 'headless_shell'),
  ]
}

function chromiumBinaryPaths(root: string, dirName: string, platform: NodeJS.Platform): string[] {
  if (platform === 'win32') {
    return [
      join(root, dirName, 'chrome-win64', 'chrome.exe'),
      join(root, dirName, 'chrome-win', 'chrome.exe'),
    ]
  }
  if (platform === 'darwin') {
    return [
      join(root, dirName, 'chrome-mac-arm64', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
      join(root, dirName, 'chrome-mac-x64', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
      join(root, dirName, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
    ]
  }
  return [join(root, dirName, 'chrome-linux64', 'chrome'), join(root, dirName, 'chrome-linux', 'chrome')]
}

function systemChromePaths(
  env: Readonly<Record<string, string | undefined>>,
  platform: NodeJS.Platform,
  home: string,
): string[] {
  if (platform === 'darwin') {
    return [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      join(home, 'Applications', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome'),
      join(home, 'Applications', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
    ]
  }
  if (platform === 'win32') {
    const roots = [
      env.ProgramFiles?.trim() || 'C:\\Program Files',
      env['ProgramFiles(x86)']?.trim() || 'C:\\Program Files (x86)',
      env.LOCALAPPDATA?.trim() || join(home, 'AppData', 'Local'),
    ]
    const paths: string[] = []
    for (const root of roots) {
      paths.push(
        join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        join(root, 'Chromium', 'Application', 'chrome.exe'),
        join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      )
    }
    return paths
  }
  return [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/opt/google/chrome/chrome',
    '/snap/bin/chromium',
    '/usr/bin/microsoft-edge',
    '/usr/bin/microsoft-edge-stable',
  ]
}

function listPlaywrightBrowserDirs(
  root: string | undefined,
  readdir: (path: string) => readonly string[],
): { name: string; revision: number; kind: 'headless-shell' | 'chromium' }[] {
  if (!root) return []
  const dirs: { name: string; revision: number; kind: 'headless-shell' | 'chromium' }[] = []
  for (const name of readdir(root)) {
    const headless = /^chromium_headless_shell-(\d+)$/.exec(name)
    if (headless) {
      const revision = Number(headless[1])
      if (Number.isSafeInteger(revision) && revision > 0) {
        dirs.push({ name, revision, kind: 'headless-shell' })
      }
      continue
    }
    const chromium = /^chromium-(\d+)$/.exec(name)
    if (chromium) {
      const revision = Number(chromium[1])
      if (Number.isSafeInteger(revision) && revision > 0) {
        dirs.push({ name, revision, kind: 'chromium' })
      }
    }
  }
  return dirs
}

/**
 * Discover candidate Chromium executables in preference order:
 * explicit env override, Playwright headless shell, Playwright Chromium,
 * `chromium.executablePath()`, then well-known system Chrome/Chromium/Edge
 * paths. The env override is authoritative: if it points nowhere, discovery
 * reports that instead of silently using another browser.
 * @param options - environment, platform, and filesystem probes (injectable for tests).
 * @returns existing executable candidates in preference order.
 */
export function resolveChromiumExecutables(options: ChromiumDiscoveryOptions = {}): ChromiumCandidate[] {
  const env = options.env ?? process.env
  const platform = options.platform ?? process.platform
  const home = options.homedir ?? osHomedir()
  const exists = options.exists ?? existsSync
  const readdir = options.readdir ?? safeReaddir

  const override = env[QA_CHROMIUM_ENV]?.trim()
  if (override) {
    if (!exists(override)) {
      throw new QaBrowserUnavailableError(
        `${QA_CHROMIUM_ENV} is set to ${JSON.stringify(override)}, but no executable exists there.`,
      )
    }
    return [{ path: override, source: 'env' }]
  }

  const expected = parsePlaywrightExecutable(options.playwrightExecutablePath, platform)
  const browsersRoot = resolveBrowsersRoot(env, platform, home, expected?.root)
  const dirs = listPlaywrightBrowserDirs(browsersRoot, readdir)
  const byRevision = new Map<number, { headless: string[]; chromium: string[] }>()
  for (const dir of dirs) {
    const entry = byRevision.get(dir.revision) ?? { headless: [], chromium: [] }
    if (dir.kind === 'headless-shell') entry.headless.push(dir.name)
    else entry.chromium.push(dir.name)
    byRevision.set(dir.revision, entry)
  }
  const revisions = [...byRevision.keys()].sort((a, b) => b - a)
  if (expected !== undefined && byRevision.has(expected.revision)) {
    const ordered = [expected.revision, ...revisions.filter((revision) => revision !== expected.revision)]
    revisions.splice(0, revisions.length, ...ordered)
  }

  const candidates: ChromiumCandidate[] = []
  const seen = new Set<string>()
  const add = (path: string, source: ChromiumCandidateSource): void => {
    if (!path || seen.has(path) || !exists(path)) return
    seen.add(path)
    candidates.push({ path, source })
  }
  for (const revision of revisions) {
    const entry = byRevision.get(revision)
    if (!entry || !browsersRoot) continue
    for (const name of entry.headless) {
      for (const path of headlessShellBinaryPaths(browsersRoot, name, platform)) add(path, 'playwright-headless-shell')
    }
    for (const name of entry.chromium) {
      for (const path of chromiumBinaryPaths(browsersRoot, name, platform)) add(path, 'playwright-chromium')
    }
  }
  if (options.playwrightExecutablePath) add(options.playwrightExecutablePath, 'playwright')
  for (const path of systemChromePaths(env, platform, home)) add(path, 'system')
  return candidates
}

interface PlaywrightChromium {
  executablePath(): string
  launch(options: {
    headless: boolean
    timeout?: number
    executablePath?: string
  }): Promise<unknown>
}

/**
 * Default launcher: resolve a Chromium executable and start headless Chromium
 * through `playwright-core`. Explicit `executablePath` and
 * `DSH_DESIGN_PREVIEW_CHROMIUM` are authoritative; otherwise candidates are
 * tried in order, ending with Playwright's own browser selection.
 */
export async function launchQaBrowser(options: QaLaunchOptions = {}): Promise<QaBrowser> {
  const env = options.env ?? process.env
  let chromium: PlaywrightChromium
  try {
    const playwright = (await import('playwright-core')) as unknown as { chromium: PlaywrightChromium }
    chromium = playwright.chromium
  } catch (error) {
    throw new QaBrowserUnavailableError(
      `design_preview_qa needs the playwright-core package to launch Chromium: ${compactError(error, 200)}`,
      { cause: error },
    )
  }
  let playwrightExecutablePath: string | undefined
  try {
    playwrightExecutablePath = chromium.executablePath()
  } catch {
    playwrightExecutablePath = undefined
  }

  const explicit = options.executablePath?.trim()
  const envOverride = env[QA_CHROMIUM_ENV]?.trim()
  let candidates: ChromiumCandidate[]
  if (explicit) {
    if (!existsSync(explicit)) {
      throw new QaBrowserUnavailableError(
        `design_preview_qa executablePath ${JSON.stringify(explicit)} does not exist.`,
      )
    }
    candidates = [{ path: explicit, source: 'env' }]
  } else {
    candidates = resolveChromiumExecutables({
      env,
      homedir: options.homedir,
      playwrightExecutablePath,
    })
  }

  const attempts: { path?: string; source: string }[] = candidates.map((candidate) => ({
    path: candidate.path,
    source: candidate.source,
  }))
  if (!explicit && !envOverride) attempts.push({ source: 'playwright-default' })

  const failures: string[] = []
  for (const attempt of attempts) {
    try {
      const browser = await chromium.launch({
        headless: true,
        timeout: Math.max(5_000, Math.min(options.timeoutMs ?? 20_000, 30_000)),
        ...(attempt.path ? { executablePath: attempt.path } : {}),
      })
      return browser as unknown as QaBrowser
    } catch (error) {
      failures.push(`${attempt.source}${attempt.path ? ` (${attempt.path})` : ''}: ${compactError(error, 400)}`)
    }
  }
  const detail = failures.length > 0 ? ` Attempts: ${failures.join('; ')}.` : ''
  throw new QaBrowserUnavailableError(
    `design_preview_qa could not launch Chromium.${detail} Install a Chromium build (for example \`npx playwright-core install chromium\`) or set ${QA_CHROMIUM_ENV} to a Chrome/Chromium executable.`,
  )
}

// ---- Page scripts ----------------------------------------------------------

function qaSchemeCss(theme: QaColorScheme): string {
  return `:root, :root * { color-scheme: ${theme} !important; }`
}

/**
 * Runs before any design script. It forces the used color scheme on the root
 * and every element, mirroring the preview bridge: authored `color-scheme:
 * light dark` would otherwise follow the host OS instead of the requested
 * theme, and `light-dark()` would resolve against the wrong scheme.
 */
function qaSchemeInitScript(theme: QaColorScheme): string {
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
})();`
}

/**
 * Runs after load: enforces the color scheme again, waits (bounded) for fonts
 * and images (including lazy ones), then measures overflow and image failures
 * in one pass. Layout numbers are rounded to CSS pixels.
 */
function qaInspectScript(theme: QaColorScheme, settleMs: number): string {
  const settle = Math.max(0, Math.round(settleMs))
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
})()`
}

interface QaInspectionRaw {
  innerWidth?: unknown
  scrollWidth?: unknown
  scrollHeight?: unknown
  offenderCount?: unknown
  offenders?: unknown
  imageFailureCount?: unknown
  imageFailures?: unknown
}

interface QaInspection {
  readonly innerWidth: number
  readonly scrollWidth: number
  readonly scrollHeight: number
  readonly offenderCount: number
  readonly offenders: readonly QaOverflowOffender[]
  readonly imageFailureCount: number
  readonly imageFailures: readonly QaImageFailure[]
}

function normalizeInspection(raw: unknown, viewport: QaViewport, workspace: string | undefined): QaInspection {
  const record: QaInspectionRaw = isRecord(raw) ? raw : {}
  const innerWidth = nonNegativeInteger(record.innerWidth) ?? viewport.width
  const scrollWidth = Math.max(innerWidth, nonNegativeInteger(record.scrollWidth) ?? innerWidth)
  const scrollHeight = Math.max(viewport.height, nonNegativeInteger(record.scrollHeight) ?? viewport.height)

  const offenders: QaOverflowOffender[] = []
  if (Array.isArray(record.offenders)) {
    for (const item of record.offenders) {
      if (!isRecord(item)) continue
      const selector = typeof item.selector === 'string' ? truncateText(item.selector, 100) : ''
      const right = nonNegativeInteger(item.right)
      const width = nonNegativeInteger(item.width)
      if (!selector || right === undefined || width === undefined) continue
      offenders.push({ selector, right, width })
      if (offenders.length >= MAX_OVERFLOW_OFFENDERS) break
    }
  }
  const rawOffenderCount = nonNegativeInteger(record.offenderCount) ?? offenders.length

  const imageFailures: QaImageFailure[] = []
  const seen = new Set<string>()
  if (Array.isArray(record.imageFailures)) {
    for (const item of record.imageFailures) {
      if (!isRecord(item)) continue
      let src = typeof item.src === 'string' ? item.src.trim() : ''
      if (!src) continue
      if (/^file:\/\//i.test(src)) src = displayResourceUrl(src, workspace)
      src = truncateText(src, MAX_URL_TEXT)
      const alt = typeof item.alt === 'string' && item.alt.length > 0 ? truncateText(item.alt, 120) : undefined
      const reason: QaImageFailureReason = item.reason === 'pending' ? 'pending' : 'failed'
      const key = `${src}\u0000${alt ?? ''}\u0000${reason}`
      if (seen.has(key)) continue
      seen.add(key)
      imageFailures.push({ src, ...(alt !== undefined ? { alt } : {}), reason })
      if (imageFailures.length >= MAX_IMAGE_FAILURES) break
    }
  }
  const rawImageFailureCount = nonNegativeInteger(record.imageFailureCount) ?? imageFailures.length

  return {
    innerWidth,
    scrollWidth,
    scrollHeight,
    offenderCount: Math.max(offenders.length, rawOffenderCount),
    offenders,
    imageFailureCount: Math.max(imageFailures.length, rawImageFailureCount),
    imageFailures,
  }
}

// ---- Accessibility normalization -------------------------------------------

interface QaAccessibilityRawRecord {
  contrastFailures?: unknown
  contrastCount?: unknown
  smallTargets?: unknown
  smallTargetCount?: unknown
  touchGuidance?: unknown
  imageAltIssues?: unknown
  imageAltCount?: unknown
  fontIssues?: unknown
  fontIssueCount?: unknown
}

/** A clean accessibility report, used for empty/fake inspections and tests. */
export function emptyAccessibilityReport(): QaAccessibilityReport {
  return {
    contrastFailures: [],
    smallTargets: [],
    imageAltIssues: [],
    fontIssues: [],
    touchGuidance: { minimum: QA_TARGET_SIZE_MIN, recommended: QA_TARGET_SIZE_TOUCH, underRecommended: 0 },
    counts: { contrastFailures: 0, smallTargets: 0, imageAltIssues: 0, fontIssues: 0 },
  }
}

function finiteNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  return Math.round(value * 100) / 100
}

function normalizeAccessibility(raw: unknown, workspace: string | undefined): QaAccessibilityReport {
  const record: QaAccessibilityRawRecord = isRecord(raw) ? (raw as QaAccessibilityRawRecord) : {}

  const contrastFailures: QaContrastFailure[] = []
  if (Array.isArray(record.contrastFailures)) {
    for (const item of record.contrastFailures) {
      if (!isRecord(item)) continue
      const selector = typeof item.selector === 'string' ? truncateText(item.selector, 100) : ''
      const text = typeof item.text === 'string' ? truncateText(collapseWhitespace(item.text), MAX_A11Y_TEXT) : ''
      const fg = typeof item.fg === 'string' ? item.fg : ''
      const bg = typeof item.bg === 'string' ? item.bg : ''
      const ratio = finiteNumber(item.ratio)
      const size = finiteNumber(item.size)
      const required = finiteNumber(item.required)
      const fontWeight = finiteNumber(item.fontWeight)
      if (!selector || !text || !fg || !bg || ratio === undefined || size === undefined || required === undefined || fontWeight === undefined) {
        continue
      }
      const large = item.large === true || (item.large !== false && required === QA_CONTRAST_AA_LARGE)
      contrastFailures.push({ selector, text, fg, bg, ratio, size, required, large, fontWeight })
      if (contrastFailures.length >= MAX_CONTRAST_FAILURES) break
    }
  }
  const contrastCount = Math.max(contrastFailures.length, nonNegativeInteger(record.contrastCount) ?? contrastFailures.length)

  const smallTargets: QaTargetSizeIssue[] = []
  if (Array.isArray(record.smallTargets)) {
    for (const item of record.smallTargets) {
      if (!isRecord(item)) continue
      const selector = typeof item.selector === 'string' ? truncateText(item.selector, 100) : ''
      const rectRaw = isRecord(item.rect) ? item.rect : undefined
      const x = rectRaw ? finiteNumber(rectRaw.x) : undefined
      const y = rectRaw ? finiteNumber(rectRaw.y) : undefined
      const width = rectRaw ? finiteNumber(rectRaw.width) : undefined
      const height = rectRaw ? finiteNumber(rectRaw.height) : undefined
      const threshold = finiteNumber(item.threshold) ?? QA_TARGET_SIZE_MIN
      if (!selector || x === undefined || y === undefined || width === undefined || height === undefined) continue
      const label = typeof item.label === 'string' && item.label.trim().length > 0 ? truncateText(collapseWhitespace(item.label), MAX_A11Y_TEXT) : undefined
      smallTargets.push({
        selector,
        ...(label !== undefined ? { label } : {}),
        rect: { x, y, width, height },
        threshold,
      })
      if (smallTargets.length >= MAX_SMALL_TARGETS) break
    }
  }
  const smallTargetCount = Math.max(smallTargets.length, nonNegativeInteger(record.smallTargetCount) ?? smallTargets.length)

  const touchRaw = isRecord(record.touchGuidance) ? record.touchGuidance : {}
  const touchGuidance: QaTouchGuidance = {
    minimum: nonNegativeInteger(touchRaw.minimum) ?? QA_TARGET_SIZE_MIN,
    recommended: nonNegativeInteger(touchRaw.recommended) ?? QA_TARGET_SIZE_TOUCH,
    underRecommended: nonNegativeInteger(touchRaw.underRecommended) ?? 0,
  }

  const imageAltIssues: QaImageAltIssue[] = []
  if (Array.isArray(record.imageAltIssues)) {
    for (const item of record.imageAltIssues) {
      if (!isRecord(item)) continue
      const kind = item.kind === 'missing-alt' || item.kind === 'empty-alt' || item.kind === 'linked-image' ? item.kind : undefined
      const selector = typeof item.selector === 'string' ? truncateText(item.selector, 100) : ''
      let src = typeof item.src === 'string' ? item.src.trim() : ''
      if (!kind || !selector || !src) continue
      if (/^file:\/\//i.test(src)) src = displayResourceUrl(src, workspace)
      src = truncateText(src, 160)
      const alt = typeof item.alt === 'string' ? truncateText(item.alt, 120) : undefined
      const reason = typeof item.reason === 'string' && item.reason.trim().length > 0 ? truncateText(collapseWhitespace(item.reason), 200) : kind
      imageAltIssues.push({ kind, selector, src, ...(alt !== undefined ? { alt } : {}), reason })
      if (imageAltIssues.length >= MAX_IMAGE_ALT_ISSUES) break
    }
  }
  const imageAltCount = Math.max(imageAltIssues.length, nonNegativeInteger(record.imageAltCount) ?? imageAltIssues.length)

  const fontIssues: QaFontIssue[] = []
  const seenFontIssues = new Set<string>()
  if (Array.isArray(record.fontIssues)) {
    for (const item of record.fontIssues) {
      if (!isRecord(item)) continue
      const kind = item.kind === 'load-failure' || item.kind === 'fallback' ? item.kind : undefined
      const family = typeof item.family === 'string' ? truncateText(collapseWhitespace(item.family), 120) : ''
      if (!kind || !family) continue
      const selector = typeof item.selector === 'string' && item.selector.length > 0 ? truncateText(item.selector, 100) : undefined
      const text = typeof item.text === 'string' && item.text.trim().length > 0 ? truncateText(collapseWhitespace(item.text), MAX_A11Y_TEXT) : undefined
      const fontFamily = typeof item.fontFamily === 'string' && item.fontFamily.length > 0 ? truncateText(collapseWhitespace(item.fontFamily), 160) : undefined
      const status = item.status === 'error' || item.status === 'loading' || item.status === 'unloaded' ? item.status : undefined
      const weight = typeof item.weight === 'string' && item.weight.length > 0 ? item.weight : undefined
      const style = typeof item.style === 'string' && item.style.length > 0 ? item.style : undefined
      const key = `${kind}\u0000${family.toLowerCase()}\u0000${selector ?? ''}\u0000${text ?? ''}\u0000${status ?? ''}`
      if (seenFontIssues.has(key)) continue
      seenFontIssues.add(key)
      fontIssues.push({
        kind,
        family,
        ...(selector !== undefined ? { selector } : {}),
        ...(text !== undefined ? { text } : {}),
        ...(fontFamily !== undefined ? { fontFamily } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(weight !== undefined ? { weight } : {}),
        ...(style !== undefined ? { style } : {}),
      })
      if (fontIssues.length >= MAX_FONT_ISSUES) break
    }
  }
  const fontIssueCount = Math.max(fontIssues.length, nonNegativeInteger(record.fontIssueCount) ?? fontIssues.length)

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
      fontIssues: fontIssueCount,
    },
  }
}

// ---- Renderer --------------------------------------------------------------

export interface QaRenderOptions {
  /** Absolute path to the design HTML file (relative paths resolve against `workspace` or cwd). */
  readonly path: string
  /** Report path; defaults to the workspace-relative path. */
  readonly displayPath?: string
  /** Workspace root used to shorten file URLs in reports. */
  readonly workspace?: string
  readonly viewport?: QaViewportPreset
  readonly theme?: QaColorScheme
  readonly fullPage?: boolean
  readonly timeoutMs?: number
  readonly settleMs?: number
  readonly signal?: AbortSignal
  /** Injectable browser launcher; defaults to Playwright Chromium discovery. */
  readonly launcher?: QaBrowserLauncher
  /** Explicit Chromium executable path passed to the default launcher. */
  readonly executablePath?: string
  readonly env?: Readonly<Record<string, string | undefined>>
  readonly homedir?: string
}

export interface QaRenderResult {
  readonly png: Uint8Array
  readonly pngWidth: number
  readonly pngHeight: number
  readonly viewport: QaViewport
  readonly theme: QaColorScheme
  readonly fullPage: boolean
  readonly pageHeight: number
  readonly ok: boolean
  readonly checks: QaChecks
  readonly accessibility: QaAccessibilityReport
}

function checksPass(checks: QaChecks): boolean {
  return (
    checks.counts.consoleErrors === 0 &&
    checks.counts.pageErrors === 0 &&
    checks.counts.brokenResources === 0 &&
    checks.counts.imageFailures === 0 &&
    !checks.horizontalOverflow.overflow &&
    !checks.loadTimedOut
  )
}

function accessibilityPass(report: QaAccessibilityReport): boolean {
  return (
    report.counts.contrastFailures === 0 &&
    report.counts.smallTargets === 0 &&
    report.counts.imageAltIssues === 0 &&
    report.counts.fontIssues === 0
  )
}

/**
 * Render one design file in headless Chromium, capture a PNG, and collect the
 * structural checks. Browser/context/page are always closed, including on
 * timeout, failure, or abort.
 * @param options - design path, viewport, theme, capture mode, and injectable launcher.
 * @returns PNG bytes, raster dimensions, page height, checks, and overall status.
 */
export async function renderDesignQa(options: QaRenderOptions): Promise<QaRenderResult> {
  const viewport = resolveQaViewport(options.viewport ?? 'desktop')
  const theme = resolveQaScheme(options.theme ?? 'light')
  const fullPage = options.fullPage === true
  const timeoutMs = Math.max(1, Math.round(options.timeoutMs ?? QA_DEFAULT_TIMEOUT_MS))
  const settleMs = Math.max(0, Math.round(options.settleMs ?? QA_DEFAULT_SETTLE_MS))
  const signal = options.signal
  const env = options.env ?? process.env
  const workspace = options.workspace
  const absolutePath = isAbsolute(options.path) ? options.path : resolve(workspace ?? process.cwd(), options.path)
  const displayPath = options.displayPath ?? (workspace ? relative(workspace, absolutePath).split(sep).join('/') : absolutePath)
  const fileUrl = pathToFileURL(absolutePath).href
  const launcher = options.launcher ?? launchQaBrowser

  throwIfAborted(signal)

  const consoleErrors: string[] = []
  const consoleSeen = new Set<string>()
  let consoleErrorCount = 0
  const addConsoleError = (message: QaConsoleMessage): void => {
    let raw = ''
    try {
      raw = typeof message?.text === 'function' ? String(message.text()) : ''
    } catch {
      raw = ''
    }
    const text = truncateText(collapseWhitespace(raw), MAX_ERROR_TEXT)
    if (!text) return
    let location = ''
    try {
      const loc = typeof message?.location === 'function' ? message.location() : undefined
      const url = typeof loc?.url === 'string' && loc.url.length > 0 ? displayResourceUrl(loc.url, workspace) : ''
      if (url.length > 0) {
        const line = typeof loc?.lineNumber === 'number' && loc.lineNumber > 0 ? `:${Math.round(loc.lineNumber)}` : ''
        location = ` (${url}${line})`
      }
    } catch {
      location = ''
    }
    const full = `${text}${location}`
    if (consoleSeen.has(full)) return
    consoleSeen.add(full)
    consoleErrorCount += 1
    if (consoleErrors.length < MAX_CONSOLE_ERRORS) consoleErrors.push(full)
  }

  const pageErrors: string[] = []
  const pageErrorSeen = new Set<string>()
  let pageErrorCount = 0
  const addPageError = (error: unknown): void => {
    const text = truncateText(collapseWhitespace(errorMessage(error)), MAX_ERROR_TEXT) || 'Unknown page error'
    if (pageErrorSeen.has(text)) return
    pageErrorSeen.add(text)
    pageErrorCount += 1
    if (pageErrors.length < MAX_PAGE_ERRORS) pageErrors.push(text)
  }

  const brokenResources: QaBrokenResource[] = []
  const brokenSeen = new Set<string>()
  let brokenCount = 0
  const addBrokenResource = (resource: QaBrokenResource): void => {
    const key = `${resource.url}\u0000${resource.reason}\u0000${resource.status ?? ''}`
    if (brokenSeen.has(key)) return
    brokenSeen.add(key)
    brokenCount += 1
    if (brokenResources.length < MAX_BROKEN_RESOURCES) brokenResources.push(resource)
  }

  let loadTimedOut = false
  let browser: QaBrowser | undefined
  let context: QaContext | undefined
  // Every resource that exists is enqueued for closing exactly once, so an
  // abort during launch still closes the browser once it arrives.
  const closingTasks: Promise<void>[] = []
  const enqueueClose = (close: () => Promise<unknown>): void => {
    closingTasks.push(
      (async () => {
        try {
          await close()
        } catch {
          // The browser may already be gone (abort or crash); closing is best-effort.
        }
      })(),
    )
  }
  const closeAll = async (): Promise<void> => {
    if (context) {
      const current = context
      context = undefined
      enqueueClose(() => current.close())
    }
    if (browser) {
      const current = browser
      browser = undefined
      enqueueClose(() => current.close())
    }
    await Promise.all(closingTasks)
  }
  const onAbort = (): void => {
    void closeAll()
  }
  signal?.addEventListener('abort', onAbort, { once: true })

  try {
    browser = await launcher({ timeoutMs, env, executablePath: options.executablePath, homedir: options.homedir })
    throwIfAborted(signal)
    context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      colorScheme: theme,
      deviceScaleFactor: 1,
    })
    throwIfAborted(signal)
    await context.addInitScript(qaSchemeInitScript(theme))
    throwIfAborted(signal)
    const page = await context.newPage()
    throwIfAborted(signal)
    page.on('console', (message) => {
      try {
        if (message.type() === 'error') addConsoleError(message)
      } catch {
        // Ignore malformed console events.
      }
    })
    page.on('pageerror', (error) => {
      try {
        addPageError(error)
      } catch {
        // Ignore malformed page-error events.
      }
    })
    page.on('requestfailed', (request) => {
      try {
        const url = displayResourceUrl(request.url(), workspace)
        if (!url) return
        const failure = typeof request.failure === 'function' ? request.failure() : null
        const reason = truncateText(collapseWhitespace(failure?.errorText ?? 'request failed'), MAX_ERROR_TEXT)
        const resourceType = typeof request.resourceType === 'function' ? request.resourceType() : undefined
        addBrokenResource({
          url,
          reason: reason || 'request failed',
          ...(resourceType ? { resourceType } : {}),
        })
      } catch {
        // Ignore malformed request events.
      }
    })
    page.on('response', (response) => {
      try {
        const status = response.status()
        if (typeof status !== 'number' || status < 400) return
        const url = displayResourceUrl(response.url(), workspace)
        if (!url) return
        let resourceType: string | undefined
        try {
          resourceType = typeof response.request === 'function' ? response.request()?.resourceType?.() : undefined
        } catch {
          resourceType = undefined
        }
        addBrokenResource({
          url,
          reason: `HTTP ${status}`,
          status,
          ...(resourceType ? { resourceType } : {}),
        })
      } catch {
        // Ignore malformed response events.
      }
    })
    try {
      await page.goto(fileUrl, { waitUntil: 'load', timeout: timeoutMs })
    } catch (error) {
      if (signal?.aborted) throw abortError(signal)
      if (isTimeoutError(error)) {
        loadTimedOut = true
      } else {
        throw new Error(`design_preview_qa could not load ${displayPath}: ${compactError(error, 400)}`)
      }
    }
    throwIfAborted(signal)
    await page.emulateMedia({ colorScheme: theme })
    throwIfAborted(signal)
    let inspectionRaw: unknown
    try {
      inspectionRaw = await page.evaluate<unknown>(qaInspectScript(theme, settleMs))
    } catch (error) {
      if (signal?.aborted) throw abortError(signal)
      throw new Error(`design_preview_qa could not inspect ${displayPath}: ${compactError(error, 400)}`)
    }
    throwIfAborted(signal)
    const inspection = normalizeInspection(inspectionRaw, viewport, workspace)
    const accessibility = normalizeAccessibility(
      isRecord(inspectionRaw) ? (inspectionRaw as { accessibility?: unknown }).accessibility : undefined,
      workspace,
    )

    const overflowPx = Math.max(0, inspection.scrollWidth - inspection.innerWidth)
    const overflow = overflowPx > 1
    const horizontalOverflow: QaHorizontalOverflow = {
      overflow,
      scrollWidth: inspection.scrollWidth,
      viewportWidth: inspection.innerWidth,
      overflowPx,
      offenders: overflow ? inspection.offenders.slice(0, MAX_OVERFLOW_OFFENDERS) : [],
    }
    const counts: QaCheckCounts = {
      consoleErrors: consoleErrorCount,
      pageErrors: pageErrorCount,
      brokenResources: brokenCount,
      imageFailures: inspection.imageFailureCount,
      overflowOffenders: overflow ? inspection.offenderCount : 0,
    }
    const checks: QaChecks = {
      consoleErrors,
      pageErrors,
      brokenResources,
      imageFailures: inspection.imageFailures,
      horizontalOverflow,
      loadTimedOut,
      counts,
    }

    let png: Uint8Array
    try {
      const captured = await page.screenshot({
        type: 'png',
        fullPage,
        animations: 'disabled',
        caret: 'hide',
        timeout: timeoutMs,
      })
      png = new Uint8Array(captured)
    } catch (error) {
      if (signal?.aborted) throw abortError(signal)
      throw new Error(`design_preview_qa could not capture ${displayPath}: ${compactError(error, 400)}`)
    }
    throwIfAborted(signal)
    const dimensions = pngDimensions(png) ?? {
      width: viewport.width,
      height: fullPage ? Math.max(viewport.height, inspection.scrollHeight) : viewport.height,
    }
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
      accessibility,
    }
  } catch (error) {
    if (signal?.aborted && !isAbortError(error)) throw abortError(signal)
    throw error
  } finally {
    signal?.removeEventListener('abort', onAbort)
    await closeAll()
  }
}

// ---- Fallback screenshot storage -------------------------------------------

/**
 * Resolve the host cache directory used when a screenshot cannot be attached:
 * `$DSH_HOME/cache/design-preview/qa`, or `~/.dsh/cache/design-preview/qa`.
 */
export function resolveQaCacheDir(
  env: Readonly<Record<string, string | undefined>> = process.env,
  homedir: string = osHomedir(),
): string {
  const configured = env.DSH_HOME?.trim()
  const home = configured && configured.length > 0 ? resolve(configured) : join(homedir, '.dsh')
  return join(home, 'cache', 'design-preview', 'qa')
}

function safeFileStem(displayPath: string): string {
  const base = basename(displayPath)
    .replace(/\.html?$/i, '')
    .replace(/\.design$/i, '')
  const cleaned = base
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return cleaned.length > 0 ? cleaned : 'design'
}

function screenshotName(displayPath: string, viewport: QaViewportPreset, theme: QaColorScheme): string {
  return `${safeFileStem(displayPath)}-${viewport}-${theme}.png`
}

export interface WriteQaFallbackPngInput {
  readonly png: Uint8Array
  /** Canonical design path, hashed into the file name so same-named designs do not collide. */
  readonly file: string
  readonly displayPath: string
  readonly viewport: QaViewportPreset
  readonly theme: QaColorScheme
  readonly cacheDir?: string
  readonly env?: Readonly<Record<string, string | undefined>>
  readonly homedir?: string
  readonly signal?: AbortSignal
}

/**
 * Save a PNG under the QA cache directory when it cannot be attached, falling
 * back to `os.tmpdir()/dsh-design-preview-qa` if that directory is not
 * writable.
 * @returns the absolute host path of the written file.
 */
export async function writeQaFallbackPng(input: WriteQaFallbackPngInput): Promise<string> {
  throwIfAborted(input.signal)
  const preferred = input.cacheDir ?? resolveQaCacheDir(input.env ?? process.env, input.homedir ?? osHomedir())
  const hash = createHash('sha1').update(input.file).digest('hex').slice(0, 8)
  const filename = `qa-${safeFileStem(input.displayPath)}-${input.viewport}-${input.theme}-${hash}.png`
  const directories = [preferred]
  const tempDirectory = join(osTmpdir(), 'dsh-design-preview-qa')
  if (tempDirectory !== preferred) directories.push(tempDirectory)
  let lastError: unknown
  for (const directory of directories) {
    const target = join(directory, filename)
    try {
      await mkdir(directory, { recursive: true })
      await writeFile(target, input.png)
      return target
    } catch (error) {
      lastError = error
    }
  }
  throw new Error(`could not save QA screenshot: ${compactError(lastError, 240)}`)
}

// ---- Tool value, summary, and ContentBlocks --------------------------------

function imageValueFromRef(ref: QaImageAttachmentRef | undefined): QaImageAttachmentValue | undefined {
  if (!ref || typeof ref !== 'object') return undefined
  if (typeof ref.attachmentId !== 'string' || ref.attachmentId.length === 0) return undefined
  if (!isQaImageMediaType(ref.mediaType)) return undefined
  const width = nonNegativeInteger(ref.width)
  const height = nonNegativeInteger(ref.height)
  const bytes = nonNegativeInteger(ref.bytes)
  if (width === undefined || height === undefined || bytes === undefined || width === 0 || height === 0) return undefined
  const name = typeof ref.name === 'string' && ref.name.length > 0 ? ref.name : undefined
  const original = ref.originalDimensions
  const originalWidth = original ? nonNegativeInteger(original.width) : undefined
  const originalHeight = original ? nonNegativeInteger(original.height) : undefined
  const originalDimensions =
    originalWidth !== undefined && originalHeight !== undefined && originalWidth > 0 && originalHeight > 0
      ? { width: originalWidth, height: originalHeight }
      : undefined
  return {
    attachmentId: ref.attachmentId,
    mediaType: ref.mediaType,
    bytes,
    width,
    height,
    ...(name !== undefined ? { name } : {}),
    ...(originalDimensions !== undefined ? { originalDimensions } : {}),
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`
}

function plural(count: number, singular: string, pluralWord = `${singular}s`): string {
  return count === 1 ? singular : pluralWord
}

/**
 * Build the bounded model-facing text report for one QA result. Lists show at
 * most the capped entries and name the total when entries were omitted.
 */
export function summarizeQa(value: QaToolValue): string {
  const checks = value.checks
  const counts = checks.counts
  // Historical values rendered before accessibility checks existed lack the section.
  const a11y = (value as { accessibility?: QaAccessibilityReport }).accessibility ?? emptyAccessibilityReport()
  const a11yCounts = a11y.counts
  const failures: string[] = []
  if (counts.consoleErrors > 0) failures.push(`${counts.consoleErrors} console ${plural(counts.consoleErrors, 'error')}`)
  if (counts.pageErrors > 0) failures.push(`${counts.pageErrors} uncaught ${plural(counts.pageErrors, 'error')}`)
  if (counts.brokenResources > 0) failures.push(`${counts.brokenResources} broken ${plural(counts.brokenResources, 'resource')}`)
  if (counts.imageFailures > 0) failures.push(`${counts.imageFailures} image load ${plural(counts.imageFailures, 'failure')}`)
  if (checks.horizontalOverflow.overflow) failures.push(`horizontal overflow ${checks.horizontalOverflow.overflowPx}px`)
  if (checks.loadTimedOut) failures.push('page load timed out')
  if (a11yCounts.contrastFailures > 0) failures.push(`${a11yCounts.contrastFailures} contrast ${plural(a11yCounts.contrastFailures, 'failure')}`)
  if (a11yCounts.smallTargets > 0) failures.push(`${a11yCounts.smallTargets} small ${plural(a11yCounts.smallTargets, 'target')}`)
  if (a11yCounts.imageAltIssues > 0) failures.push(`${a11yCounts.imageAltIssues} image alt ${plural(a11yCounts.imageAltIssues, 'issue')}`)
  if (a11yCounts.fontIssues > 0) failures.push(`${a11yCounts.fontIssues} font ${plural(a11yCounts.fontIssues, 'issue')}`)
  const mode = value.fullPage ? 'full page' : 'viewport'
  const lines: string[] = [
    `QA ${value.viewport} ${value.theme} ${value.width}x${value.height} (${mode}) of ${value.file}: ${
      value.ok ? 'all checks passed.' : `FAILED — ${failures.join('; ')}.`
    }`,
  ]

  const showList = (heading: string, total: number, items: readonly string[]): void => {
    if (total === 0) return
    const shown = items.length < total ? `showing ${items.length} of ${total}` : `${total}`
    lines.push(`${heading} (${shown}):`)
    for (const item of items) lines.push(`- ${item}`)
    if (total > items.length) lines.push(`- … and ${total - items.length} more`)
  }

  showList('Console errors', counts.consoleErrors, checks.consoleErrors)
  showList('Uncaught page errors', counts.pageErrors, checks.pageErrors)
  showList(
    'Broken resources',
    counts.brokenResources,
    checks.brokenResources.map((resource) => {
      const type = resource.resourceType ? ` [${resource.resourceType}]` : ''
      return `${resource.url}${type}: ${resource.reason}`
    }),
  )
  showList(
    'Image load failures',
    counts.imageFailures,
    checks.imageFailures.map((failure) => {
      const alt = failure.alt ? ` (alt: ${JSON.stringify(failure.alt)})` : ''
      return `${failure.src}${alt}: ${failure.reason === 'failed' ? 'failed to load' : 'still loading'}`
    }),
  )
  if (checks.horizontalOverflow.overflow) {
    const overflow = checks.horizontalOverflow
    lines.push(
      `Horizontal overflow: ${overflow.overflowPx}px (scrollWidth ${overflow.scrollWidth} > viewport ${overflow.viewportWidth}).`,
    )
    if (overflow.offenders.length > 0) {
      const shown =
        counts.overflowOffenders > overflow.offenders.length ? `showing ${overflow.offenders.length} of ${counts.overflowOffenders}` : `${counts.overflowOffenders}`
      lines.push(`Offending elements (${shown}):`)
      for (const offender of overflow.offenders) {
        lines.push(`- ${offender.selector}: right ${offender.right}px, width ${offender.width}px`)
      }
      if (counts.overflowOffenders > overflow.offenders.length) {
        lines.push(`- … and ${counts.overflowOffenders - overflow.offenders.length} more`)
      }
    }
  }
  if (checks.loadTimedOut) {
    lines.push('Page load did not finish before the timeout; checks may be incomplete.')
  }
  showList(
    'Contrast failures',
    a11yCounts.contrastFailures,
    a11y.contrastFailures.map((failure) => {
      const large = failure.large ? ' (large text)' : ''
      return `${failure.selector} ${JSON.stringify(failure.text)}: fg ${failure.fg} on bg ${failure.bg}, ratio ${failure.ratio}:1, size ${failure.size}px, required ${failure.required}:1${large}`
    }),
  )
  showList(
    'Small targets',
    a11yCounts.smallTargets,
    a11y.smallTargets.map((target) => {
      const label = target.label ? ` ${JSON.stringify(target.label)}` : ''
      return `${target.selector}${label}: ${target.rect.width}x${target.rect.height}px at (${target.rect.x}, ${target.rect.y}), minimum ${target.threshold}x${target.threshold}`
    }),
  )
  if (a11y.touchGuidance.underRecommended > 0) {
    const under = a11y.touchGuidance.underRecommended
    lines.push(
      `Touch guidance: ${a11y.touchGuidance.recommended}x${a11y.touchGuidance.recommended} CSS px is recommended for touch targets (WCAG 2.5.8 minimum is ${a11y.touchGuidance.minimum}x${a11y.touchGuidance.minimum}); ${under} interactive ${plural(under, 'target')} ${under === 1 ? 'is' : 'are'} below ${a11y.touchGuidance.recommended}px.`,
    )
  }
  showList(
    'Image alt issues',
    a11yCounts.imageAltIssues,
    a11y.imageAltIssues.map((issue) => `${issue.selector} (${issue.src || 'no src'}): ${issue.reason}`),
  )
  showList(
    'Font issues',
    a11yCounts.fontIssues,
    a11y.fontIssues.map((issue) => {
      if (issue.kind === 'load-failure') {
        const details = [issue.weight, issue.style].filter((part) => part !== undefined && part.length > 0).join(' ')
        return `font load failure ${JSON.stringify(issue.family)}${details ? ` (${details})` : ''}: ${issue.status ?? 'error'}`
      }
      const element = issue.selector ?? '(unknown element)'
      return `font fallback ${element} ${JSON.stringify(issue.text ?? '')}: ${JSON.stringify(issue.family)} is not loaded; computed font-family: ${issue.fontFamily ?? issue.family}`
    }),
  )
  if (
    a11yCounts.contrastFailures === 0 &&
    a11yCounts.smallTargets === 0 &&
    a11yCounts.imageAltIssues === 0 &&
    a11yCounts.fontIssues === 0
  ) {
    lines.push('Accessibility: contrast, target sizes, image alt, and fonts passed.')
  }
  const shot = `Screenshot: ${value.screenshot.width}x${value.screenshot.height} PNG, ${formatBytes(value.screenshot.bytes)}; page height ${value.pageHeight}px.`
  if (value.image) {
    lines.push(shot)
  } else if (value.imagePath) {
    const reason = value.note ? ` (${value.note})` : ''
    lines.push(`${shot} Not attached${reason}; PNG saved to ${value.imagePath}.`)
  } else {
    lines.push(`${shot} Not attached${value.note ? ` (${value.note})` : ''}.`)
  }
  return lines.join('\n')
}

/**
 * Project a validated tool value into DSH ContentBlocks: one text block with
 * the full check report, followed by the screenshot `ImageBlock` when the
 * attachment service stored it.
 */
export function renderQaContent(value: QaToolValue): QaContentBlock[] {
  const blocks: QaContentBlock[] = [{ type: 'text', text: summarizeQa(value) }]
  const image = value.image
  if (image) {
    blocks.push({
      type: 'image',
      attachment: {
        attachmentId: image.attachmentId,
        mediaType: image.mediaType,
        bytes: image.bytes,
        width: image.width,
        height: image.height,
        ...(image.name !== undefined ? { name: image.name } : {}),
        ...(image.originalDimensions !== undefined
          ? { originalDimensions: { width: image.originalDimensions.width, height: image.originalDimensions.height } }
          : {}),
      },
    })
  }
  return blocks
}

// ---- Tool registration -----------------------------------------------------

export interface QaToolDeps {
  /** Optional Host service lookup; defaults to the scope's `get`. */
  readonly getService?: (name: string) => unknown
  /** Injectable browser launcher (tests); defaults to Playwright Chromium discovery. */
  readonly launch?: QaBrowserLauncher
  /** Explicit Chromium executable path; defaults to `DSH_DESIGN_PREVIEW_CHROMIUM` or discovery. */
  readonly executablePath?: string
  /** Explicit session workspace root or resolver; defaults to `workingDirectory.ensure`. */
  readonly workspace?: string | ((exec: QaToolRunContext) => Promise<string | undefined> | string | undefined)
  /** Override the fallback screenshot cache directory (tests). */
  readonly cacheDir?: string
  readonly env?: Readonly<Record<string, string | undefined>>
  readonly homedir?: string
  /** Navigation and capture timeout in milliseconds. */
  readonly timeoutMs?: number
  /** Font and image settle budget in milliseconds. */
  readonly settleMs?: number
}

type QaServiceLookup = (name: string) => unknown

function asToolRegistry(value: unknown): QaToolRegistry | undefined {
  if (!isRecord(value) || typeof value.register !== 'function') return undefined
  return value as unknown as QaToolRegistry
}

function asAttachmentsService(value: unknown): QaAttachmentsService | undefined {
  if (!isRecord(value) || typeof value.saveImages !== 'function') return undefined
  return value as unknown as QaAttachmentsService
}

function asWorkingDirectoryService(value: unknown): QaWorkingDirectoryService | undefined {
  if (!isRecord(value) || typeof value.ensure !== 'function') return undefined
  return value as unknown as QaWorkingDirectoryService
}

function resolveRegistration(target: QaToolTarget): { registry: QaToolRegistry; lookup: QaServiceLookup } {
  if (!target || typeof target !== 'object') {
    throw new Error('design_preview_qa: registerQaTool needs a tools scope or tools registry')
  }
  const scope = target as QaToolScope
  // Read `get` on every lookup so a live Cordis context resolves current services.
  const lookup: QaServiceLookup = (name) => {
    if (typeof scope.get !== 'function') return undefined
    return scope.get(name)
  }
  // Prefer the scope's own `tools` service over any unrelated `register`
  // method a context object may carry.
  let nested: unknown
  try {
    nested = scope.tools
  } catch {
    nested = undefined
  }
  const fromProperty = asToolRegistry(nested)
  if (fromProperty) return { registry: fromProperty, lookup }
  if (typeof scope.get === 'function') {
    let viaGet: unknown
    try {
      viaGet = lookup('tools')
    } catch {
      viaGet = undefined
    }
    const fromGet = asToolRegistry(viaGet)
    if (fromGet) return { registry: fromGet, lookup }
  }
  const direct = asToolRegistry(target)
  if (direct) return { registry: direct, lookup }
  throw new Error(
    'design_preview_qa: no tools registry is available; call registerQaTool from a scope that injects the `tools` service',
  )
}

function sessionCwd(agent: QaAgentLike | undefined): string | undefined {
  if (!agent) return undefined
  try {
    const session = agent.session
    const header = typeof session?.requestHeader === 'function' ? session.requestHeader() : undefined
    const cwd = typeof header?.cwd === 'string' ? header.cwd : undefined
    return cwd && cwd.trim().length > 0 ? cwd : undefined
  } catch {
    return undefined
  }
}

async function resolveWorkspaceRoot(
  deps: QaToolDeps,
  exec: QaToolRunContext,
  lookup: QaServiceLookup,
): Promise<string> {
  if (typeof deps.workspace === 'string' && deps.workspace.trim().length > 0) {
    return resolve(deps.workspace)
  }
  if (typeof deps.workspace === 'function') {
    const provided = await deps.workspace(exec)
    if (typeof provided === 'string' && provided.trim().length > 0) return resolve(provided)
  }
  const agent = exec.agent
  const workingDirectory = asWorkingDirectoryService(lookup('workingDirectory'))
  if (workingDirectory && agent) {
    try {
      const cwd = await workingDirectory.ensure(agent, exec.signal)
      if (typeof cwd === 'string' && cwd.trim().length > 0) return resolve(cwd)
    } catch (error) {
      if (exec.signal?.aborted) throw error
      const header = sessionCwd(agent)
      if (header) return resolve(header)
      throw error
    }
  }
  const header = sessionCwd(agent)
  if (header) return resolve(header)
  return process.cwd()
}

/**
 * Create the `design_preview_qa` tool definition without registering it.
 * @param deps - optional service lookup, launcher, workspace, and timing overrides.
 * @returns a DSH-compatible tool definition.
 */
export function createQaTool(deps: QaToolDeps = {}): QaToolDefinition {
  const lookup: QaServiceLookup = deps.getService ?? (() => undefined)
  return {
    name: QA_TOOL_NAME,
    description: QA_TOOL_DESCRIPTION,
    parameters: QA_TOOL_PARAMETERS,
    output: {
      schema: QA_OUTPUT_SCHEMA,
      render: (_args, value) => renderQaContent(value as unknown as QaToolValue),
    },
    presentCall: (rawArgs) => {
      try {
        const args = validateQaArgs(rawArgs)
        return {
          card: 'generic',
          title: `QA screenshot ${args.path} (${args.viewport}, ${args.theme})`,
          kind: 'read',
          locations: [{ path: args.path }],
        }
      } catch {
        return undefined
      }
    },
    async execute(rawArgs, exec) {
      const args = validateQaArgs(rawArgs)
      const signal = exec.signal
      throwIfAborted(signal)
      const env = deps.env ?? process.env
      const workspace = await resolveWorkspaceRoot(deps, exec, lookup)
      throwIfAborted(signal)
      const file = await resolveDesignFile(args.path, workspace)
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
        homedir: deps.homedir,
      })
      throwIfAborted(signal)

      const screenshot: QaScreenshotInfo = {
        width: result.pngWidth,
        height: result.pngHeight,
        bytes: result.png.byteLength,
      }
      const name = screenshotName(file.displayPath, args.viewport, args.theme)
      let image: QaImageAttachmentValue | undefined
      let imagePath: string | undefined
      let note: string | undefined

      const attachments = asAttachmentsService(lookup('attachments'))
      if (attachments) {
        try {
          const refs = await attachments.saveImages([{ data: result.png, mediaType: 'image/png', name }])
          image = imageValueFromRef(refs[0])
          if (!image) note = 'attachment service returned no usable image reference'
        } catch (error) {
          if (signal?.aborted) throw abortError(signal)
          note = `image attachment failed: ${compactError(error, 200)}`
        }
      } else {
        note = 'attachment service unavailable'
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
          signal,
        })
      }

      const value: QaToolValue = {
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
        ...(image !== undefined ? { image } : {}),
        ...(imagePath !== undefined ? { imagePath } : {}),
        ...(note !== undefined ? { note } : {}),
      }
      return value
    },
  }
}

/**
 * Register `design_preview_qa` on a DSH tools registry.
 *
 * The first argument may be the injected Cordis scope (providing `tools` and
 * `get`), a `{ tools }` object, or the tools registry itself. Optional services
 * (`attachments`, `workingDirectory`) are resolved lazily on each call; when
 * `attachments` is absent or rejects the image, the tool returns the checks and
 * a host PNG path instead of an ImageBlock.
 * @param target - Cordis scope, `{ tools }`, or tools registry.
 * @param deps - optional service lookup, launcher, workspace, and timing overrides.
 * @returns the registry's exact unregister disposer.
 */
export function registerQaTool(target: QaToolTarget, deps: QaToolDeps = {}): () => void {
  const { registry, lookup } = resolveRegistration(target)
  const effective: QaToolDeps = { ...deps, getService: deps.getService ?? lookup }
  return registry.register(createQaTool(effective))
}
