/**
 * Assemble the sandboxed document that hosts one design file.
 *
 * A design is either a fragment (Codex-style mockups omit html/head/body) or a
 * complete document. Both end up as one string loaded through a Blob URL, so
 * the design never joins the application document. The bridge runs before any
 * design script, which is what lets it patch `matchMedia` and install `Tweak`
 * and `window.openai` before the design looks for them.
 */
import type { ColorScheme } from '../shared/types.ts'

export interface FrameDocInput {
  /** Design markup, fragment or complete document. */
  readonly html: string
  /** Bridge source; embedded as its own script before the design. */
  readonly bridgeCode: string
  /** Small initialization payload exposed as `window.__DSH_DESIGN_PAYLOAD__`. */
  readonly payload: unknown
  readonly scheme: ColorScheme
  /** CSP delivered as a meta element. */
  readonly csp: string
}

const FULL_DOCUMENT = /<!doctype\s+html|<html[\s>]/i

/**
 * Baseline CSS for design-depth markup, delivered before the design parses so
 * screens the author marked `hidden` never flash on load. It only targets the
 * bridge-owned screen attribute, so authored CSS is otherwise untouched.
 */
export const DESIGN_DEPTH_BASE_STYLE =
  '[data-dp-screen][hidden]{display:none!important}' +
  '[data-dp-screen]{scroll-margin-top:0}'

export function isFullDocument(html: string): boolean {
  return FULL_DOCUMENT.test(html)
}

function escapeJsonForScript(value: unknown): string {
  return JSON.stringify(value ?? null)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

function escapeCloseTag(source: string): string {
  return source.replace(/<\/script/gi, '<\\/script')
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
}

function payloadScript(payload: unknown): string {
  return `<script>window.__DSH_DESIGN_PAYLOAD__=${escapeJsonForScript(payload)};</script>`
}

function bridgeScript(bridgeCode: string): string {
  return `<script>${escapeCloseTag(bridgeCode)}</script>`
}

/**
 * Build the document string for one design.
 * @param input - design markup and bridge assets.
 * @returns a complete HTML document safe to load from a Blob URL.
 */
export function buildFrameDocument(input: FrameDocInput): string {
  const { html, bridgeCode, payload, scheme, csp } = input
  const meta =
    `<meta charset="utf-8">` +
    `<meta http-equiv="Content-Security-Policy" content="${escapeAttribute(csp)}">` +
    `<meta name="color-scheme" content="${scheme}">` +
    `<style>:root{color-scheme:${scheme}}</style>` +
    `<style data-dsh-design-base>${DESIGN_DEPTH_BASE_STYLE}</style>` +
    payloadScript(payload) +
    bridgeScript(bridgeCode)

  if (!isFullDocument(html)) {
    return `<!doctype html><html><head>${meta}</head><body>${html}</body></html>`
  }

  const parsed = new DOMParser().parseFromString(html, 'text/html')
  for (const existing of Array.from(parsed.querySelectorAll('meta[http-equiv]'))) {
    if ((existing.getAttribute('http-equiv') ?? '').toLowerCase() === 'content-security-policy') existing.remove()
  }
  const head = parsed.head ?? parsed.documentElement
  const holder = parsed.createElement('div')
  holder.innerHTML = meta
  const nodes = Array.from(holder.childNodes)
  const first = head.firstChild
  for (const node of nodes) head.insertBefore(node, first)
  return `<!doctype html>${parsed.documentElement.outerHTML}`
}

/**
 * Extract the relative asset references a design would need from disk.
 * @param html - design markup.
 * @returns at most eight sample references and the total count.
 */
export function relativeAssetSamples(html: string): { count: number; samples: string[] } {
  const found: string[] = []
  const pattern = /<(?:script|link|img|source|video|audio)\b[^>]*?\b(?:src|href)\s*=\s*("([^"]*)"|'([^']*)')/gi
  let match: RegExpExecArray | null
  while ((match = pattern.exec(html)) !== null) {
    const url = (match[2] ?? match[3] ?? '').trim()
    if (url.length === 0) continue
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|data:)/i.test(url)) continue
    found.push(url)
    if (found.length >= 200) break
  }
  return { count: found.length, samples: found.slice(0, 8) }
}
