/**
 * File-resource addresses and the design-file naming convention.
 *
 * An address is `dsh-resource://file/session/<sessionId>/<path>`; every id and
 * path segment is component-encoded with `:` kept literal, and leading slashes
 * of an absolute path are preserved as empty segments. We parse rather than
 * import `@deepseek-ai/dsh-util-workspace-path` because that package is not a
 * platform module and bundling it would couple the client to a package version.
 */

export interface FileRef {
  /** Authorizing Session identity. */
  readonly sessionId: string
  /** Decoded path, relative or absolute (leading slashes preserved). */
  readonly path: string
  /** The original, still-encoded address. */
  readonly address: string
}

const FILE_PREFIX = 'dsh-resource://file/'

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

/**
 * Parse a `file` resource address.
 * @param address - candidate address.
 * @returns the Session, decoded path, and address; undefined for another scheme or scope.
 */
export function parseFileAddress(address: string): FileRef | undefined {
  if (!address.startsWith(FILE_PREFIX)) return undefined
  const rest = address.slice(FILE_PREFIX.length)
  const segments = rest.split('/')
  if (segments[0] !== 'session' || segments.length < 3) return undefined
  const sessionId = decodeSegment(segments[1] ?? '')
  if (sessionId.length === 0) return undefined
  const path = segments.slice(2).map(decodeSegment).join('/')
  if (path.length === 0) return undefined
  return { sessionId, path, address }
}

function encodeSegment(segment: string): string {
  return encodeURIComponent(segment).replace(/%3A/gi, ':')
}

/**
 * Build a `file` resource address for a Session and a workspace or absolute path.
 * @param sessionId - authorizing Session identity.
 * @param path - path to encode; leading slashes become empty segments.
 * @returns the `dsh-resource://file/...` address.
 */
export function fileAddressOf(sessionId: string, path: string): string {
  return `${FILE_PREFIX}session/${encodeSegment(sessionId)}/${path.split('/').map(encodeSegment).join('/')}`
}

/** Basename of a raw address, decoded for display. */
export function addressBasename(address: string): string {
  const clean = address.split(/[?#]/, 1)[0] ?? address
  const slash = clean.lastIndexOf('/')
  return decodeSegment(clean.slice(slash + 1))
}

/** Whether a path uses the design-document suffix (`*.design.html`). */
export function isDesignPath(path: string): boolean {
  return /\.design\.html$/i.test(path)
}

/** Whether a raw address names an HTML file that the menu item can hand to this preview. */
export function isHtmlFileAddress(address: string): boolean {
  const ref = parseFileAddress(address)
  return ref !== undefined && /\.html?$/i.test(ref.path)
}

/**
 * Short, stable revision tag for a document's text.
 *
 * Comments are keyed by file **and** revision: reviewing v1 and then editing
 * the same file must not carry stale pins into v2. FNV-1a is enough here — the
 * tag only has to change when the content changes, not resist collisions.
 */
export function revisionOf(text: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}

/**
 * Stable persistence key for one version of a file: the Host absolute path when
 * known, otherwise the address, plus the content revision when available.
 *
 * Keeping it independent of the Session id means the same workspace file shares
 * comments across Sessions; including the revision means a new file version
 * starts a clean review instead of inheriting the previous layout's pins.
 */
export function commentKeyOf(absolutePath: string | undefined, address: string, revision?: string): string {
  const base = absolutePath !== undefined && absolutePath.length > 0 ? `abs:${absolutePath}` : `addr:${address}`
  return revision !== undefined && revision.length > 0 ? `${base}#${revision}` : base
}
