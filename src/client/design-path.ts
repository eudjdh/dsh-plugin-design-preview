/**
 * Client-side design-path helpers for the review mirror.
 *
 * DSH file addresses carry the **absolute** path (see `fileAddressFor`), while
 * the host's workspace review mirror is written next to the design and the
 * browser reads it through `workspaceFiles` as a workspace-relative path. The
 * Session's working directory is available to tab bodies through the standard
 * `useSessions` selector, so the tab can strip the workspace root before
 * handing the path to the review transport.
 *
 * These helpers are pure and structural: they accept the narrow slice of
 * DSH's `SessionListState` we need, without bundling the DSH client packages.
 */

/** One row of DSH's Session list, as far as the working directory is concerned. */
export interface SessionDirectoryRowLike {
  readonly cwd?: string
  readonly projectionValues?: Readonly<Record<string, unknown>>
}

/** Narrow structural view of DSH's `SessionListState`. */
export interface SessionListLike {
  readonly byId?: Readonly<Record<string, SessionDirectoryRowLike>>
  readonly projectionsBySession?: Readonly<Record<string, { readonly values?: Readonly<Record<string, unknown>> }>>
}

/** Selector hook shape provided to slot components as `useSessions`. */
export type UseSessionsLike = <T>(selector: (state: SessionListLike) => T) => T

function projectedString(values: Readonly<Record<string, unknown>> | undefined): string | undefined {
  if (values === undefined) return undefined
  const value = values['workingDirectory']
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

/**
 * Read one Session's working directory from a `useSessions` snapshot.
 * Mirrors `selectSessionDirectory` from DSH's session controller.
 * @param state - Session list snapshot; undefined while the hook has no value.
 * @param sessionId - authorizing Session.
 * @returns the workspace root, or undefined when unknown.
 */
export function sessionWorkspaceRoot(state: SessionListLike | undefined, sessionId: string): string | undefined {
  if (state === undefined) return undefined
  const row = state.byId?.[sessionId]
  return (
    projectedString(state.projectionsBySession?.[sessionId]?.values) ??
    projectedString(row?.projectionValues) ??
    (typeof row?.cwd === 'string' && row.cwd.length > 0 ? row.cwd : undefined)
  )
}

function isAbsolutePath(path: string): boolean {
  return path.startsWith('/') || /^[A-Za-z]:\//.test(path) || path.startsWith('//')
}

/**
 * Turn a design path into the workspace-relative spelling the review mirror
 * expects. Relative paths pass through unchanged; an absolute path under the
 * workspace root has the root stripped. When the root is unknown (or the path
 * lies outside it) the absolute path is returned so a transport with absolute
 * support can still read the mirror.
 * @param path - absolute or workspace-relative design path.
 * @param workspaceRoot - Session working directory, when known.
 * @returns workspace-relative path (or the unchanged absolute fallback); undefined for an empty path.
 */
export function workspaceRelativePath(path: string | undefined, workspaceRoot: string | undefined): string | undefined {
  if (path === undefined || path.length === 0) return undefined
  const normalized = path.replace(/\\/g, '/')
  if (!isAbsolutePath(normalized)) {
    const relative = normalized.replace(/^\.\//, '')
    return relative.length > 0 ? relative : undefined
  }
  if (workspaceRoot === undefined || workspaceRoot.length === 0) return normalized
  const root = workspaceRoot.replace(/\\/g, '/').replace(/\/+$/, '')
  if (root.length === 0) return normalized
  if (normalized === root) return undefined
  if (normalized.startsWith(`${root}/`)) {
    const relative = normalized.slice(root.length + 1)
    return relative.length > 0 ? relative : undefined
  }
  return normalized
}
