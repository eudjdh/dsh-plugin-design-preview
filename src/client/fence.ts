/**
 * Parse the body of a `design-preview` Markdown fence.
 *
 * The fence names one workspace HTML file. Accepted bodies:
 *
 *   fixtures/login.design.html
 *
 *   path: fixtures/login.design.html
 *   title: Login
 *   height: 560
 *
 * or the same keys as a JSON object. Unknown or invalid bodies return null, so
 * the chat keeps showing the plain code block instead of a broken card.
 */

const MAX_FENCE_CHARS = 4096
const MAX_PATH_CHARS = 1024
const MIN_HEIGHT = 360
const MAX_HEIGHT = 900

export interface DesignFenceTarget {
  /** Workspace-relative or absolute HTML path. */
  readonly path: string
  /** Optional card title; the file name is the fallback. */
  readonly title?: string
  /** Optional card height in CSS pixels, clamped to a usable range. */
  readonly height?: number
}

function clampHeight(value: number): number {
  return Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, Math.round(value)))
}

function cleanPath(value: string): string {
  let path = value.trim()
  if ((path.startsWith('"') && path.endsWith('"')) || (path.startsWith("'") && path.endsWith("'"))) {
    path = path.slice(1, -1).trim()
  }
  return path
}

function isHtmlPath(path: string): boolean {
  if (path.length === 0 || path.length > MAX_PATH_CHARS) return false
  if (path.includes('\0') || path.includes('\n') || path.includes('\r')) return false
  return /\.html?$/i.test(path)
}

function fromJson(text: string): DesignFenceTarget | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  const path = typeof record['path'] === 'string' ? cleanPath(record['path']) : ''
  if (!isHtmlPath(path)) return null
  const rawTitle = record['title']
  const title = typeof rawTitle === 'string' && rawTitle.trim().length > 0 ? rawTitle.trim() : undefined
  const rawHeight = record['height']
  const height =
    typeof rawHeight === 'number' && Number.isFinite(rawHeight) ? clampHeight(rawHeight) : undefined
  return { path, ...(title === undefined ? {} : { title }), ...(height === undefined ? {} : { height }) }
}

/**
 * Parse one fence body.
 * @param code - the fence's raw text (the path plus optional `title`/`height`).
 * @returns the target, or null when the body does not name an HTML file.
 */
export function parseDesignFence(code: string): DesignFenceTarget | null {
  const text = code.trim()
  if (text.length === 0 || text.length > MAX_FENCE_CHARS) return null
  if (text.startsWith('{')) return fromJson(text)

  let path = ''
  let title: string | undefined
  let height: number | undefined
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line.length === 0) continue
    const match = /^(path|title|height)\s*[:=]\s*(.*)$/i.exec(line)
    if (match) {
      const value = match[2] ?? ''
      switch (match[1]?.toLowerCase()) {
        case 'path':
          path = cleanPath(value)
          break
        case 'title': {
          const trimmed = value.trim()
          title = trimmed.length > 0 ? trimmed : undefined
          break
        }
        case 'height': {
          const parsed = Number(value)
          if (value.trim().length > 0 && Number.isFinite(parsed)) height = clampHeight(parsed)
          break
        }
      }
      continue
    }
    if (path.length === 0) path = cleanPath(line)
  }
  if (!isHtmlPath(path)) return null
  return { path, ...(title === undefined ? {} : { title }), ...(height === undefined ? {} : { height }) }
}
