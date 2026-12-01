/**
 * Content Security Policy for the sandboxed design document.
 *
 * `connect-src 'none'` is the important line: a design may load scripts and
 * styles from the allowlisted CDNs, but it cannot open XHR/WebSocket channels.
 * Keep every allowlist in this one file so a release only has to review it here.
 */

const SCRIPT_SOURCES = [
  "'unsafe-inline'",
  "'unsafe-eval'",
  'https://cdn.tailwindcss.com',
  'https://cdn.jsdelivr.net',
  'https://unpkg.com',
  'https://esm.sh',
]

const STYLE_SOURCES = [
  "'unsafe-inline'",
  'https://fonts.googleapis.com',
  'https://cdn.jsdelivr.net',
  'https://unpkg.com',
]

/** The CSP delivered as a meta element before any design script runs. */
export const DESIGN_CSP = [
  "default-src 'none'",
  `script-src ${SCRIPT_SOURCES.join(' ')}`,
  `style-src ${STYLE_SOURCES.join(' ')}`,
  'font-src https://fonts.gstatic.com data:',
  'img-src data: blob: https:',
  'media-src data: blob: https:',
  "connect-src 'none'",
  "frame-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ')

/** Whether a URL is relative (and therefore points at a sibling file we do not load). */
export function isRelativeAssetUrl(url: string): boolean {
  const trimmed = url.trim()
  if (trimmed.length === 0) return false
  if (trimmed.startsWith('#')) return false
  return !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(trimmed)
}
