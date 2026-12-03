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
 * Stable persistence key for a file: the Host absolute path when known,
 * otherwise the address. Keeping it independent of the Session id means the
 * same workspace file shares comments across Sessions.
 */
export function commentKeyOf(absolutePath: string | undefined, address: string): string {
  return absolutePath !== undefined && absolutePath.length > 0 ? `abs:${absolutePath}` : `addr:${address}`
}
