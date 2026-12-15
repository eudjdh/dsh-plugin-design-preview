/**
 * Browser side of the host review loop.
 *
 * The host registers one `design-preview` session command whose handler takes
 * a JSON `ReviewRequest` and returns a JSON `ReviewResponse` as the command
 * result text (see `src/host/review.ts`). The browser calls it through the DSH
 * `ctx.remote.commands.execute` Remote. This module isolates that wire format
 * so the sync controller and tests never depend on the command envelope.
 */
import type {
  ReviewAgentNote,
  ReviewComment,
  ReviewRequest,
  ReviewResponse,
  ReviewState,
  ReviewVersion,
} from '../shared/review.ts'
import type { DesignContext } from './platform.ts'
import type { CommandsRemote } from './platform.ts'
import { workspaceFilesOf } from './platform.ts'

export interface ReviewTransport {
  readonly available: boolean
  /** Send one protocol request; never throws (failures become `{ ok: false }`). */
  request(request: ReviewRequest, signal?: AbortSignal): Promise<ReviewResponse>
}

export interface ReviewTransportOptions {
  /**
   * Workspace-relative design path. When set, state/version reads try the
   * workspace mirror first (`<designDir>/.design-preview/<name>.review.json`)
   * over workspaceFiles, so polling never logs a chat command row.
   */
  readonly workspacePath?: string
}

/**
 * Path of the design's review mirror. Accepts a workspace-relative path
 * (preferred: the mirror is still workspace-visible through the tab) or an
 * absolute design path (safety net: readBytes accepts absolute paths and the
 * host writes the mirror next to the absolute design key).
 */
export function reviewMirrorPath(workspacePath: string): string | undefined {
  if (workspacePath.startsWith('dsh-resource://')) return undefined
  const absolute = workspacePath.startsWith('/')
  const normalized = workspacePath.replace(/\\/g, '/')
  const relative = absolute ? normalized.replace(/^\/+/, '') : normalized.replace(/^\.\//, '')
  if (!relative) return undefined
  const index = relative.lastIndexOf('/')
  const dir = index >= 0 ? relative.slice(0, index) : ''
  const base = index >= 0 ? relative.slice(index + 1) : relative
  return `${absolute ? '/' : ''}${dir ? `${dir}/` : ''}.design-preview/${base}.review.json`
}

/**
 * Decode the host-written mirror (`{ v, designPath, versions, states }`).
 * Missing revisions fall back to the newest real one; a malformed mirror is
 * reported as `{ ok: false }` so the transport can use the command instead.
 */
export function parseReviewMirror(text: string, revision?: string): ReviewResponse {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: 'invalid review mirror' }
  }
  if (!isRecord(parsed) || parsed['v'] !== 1 || !isRecord(parsed['states'])) {
    return { ok: false, error: 'invalid review mirror' }
  }
  const versions = Array.isArray(parsed['versions']) && parsed['versions'].every(isReviewVersion)
    ? (parsed['versions'] as ReviewVersion[])
    : []
  const states = parsed['states']
  const pick = (key: string | undefined): ReviewState | undefined => {
    if (key === undefined || !isRecord(states[key]) || !isReviewState(states[key])) return undefined
    return { ...(states[key] as ReviewState), versions }
  }
  let state = revision !== undefined ? pick(revision) : undefined
  if (state === undefined) {
    const latest = [...versions].sort((a, b) => b.version - a.version)[0]
    state = pick(latest?.revision)
  }
  if (state === undefined) state = pick(Object.keys(states).filter((key) => key !== 'current').at(-1))
  if (state === undefined) return { ok: false, error: 'review mirror has no state' }
  return { ok: true, state, versions }
}

/** The exact command line the host handler parses. */
export function reviewCommandLine(request: ReviewRequest): string {
  return `/design-preview ${JSON.stringify(request)}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isReviewVersion(value: unknown): value is ReviewVersion {
  if (!isRecord(value)) return false
  return (
    typeof value['revision'] === 'string' &&
    typeof value['version'] === 'number' &&
    typeof value['designPath'] === 'string' &&
    typeof value['createdAt'] === 'number' &&
    typeof value['commentCount'] === 'number' &&
    typeof value['resolvedCount'] === 'number'
  )
}

function isReviewState(value: unknown): value is ReviewState {
  if (!isRecord(value)) return false
  return (
    typeof value['designPath'] === 'string' &&
    typeof value['revision'] === 'string' &&
    typeof value['version'] === 'number' &&
    Array.isArray(value['comments']) &&
    Array.isArray(value['agentNotes']) &&
    Array.isArray(value['versions']) &&
    typeof value['updatedAt'] === 'number'
  )
}

/**
 * Decode the command result text into a `ReviewResponse`. An error outcome or
 * malformed payload becomes `{ ok: false, error }` so callers can fall back to
 * local storage without throwing.
 */
export function parseReviewResponseText(text: string | undefined, kind: 'success' | 'error'): ReviewResponse {
  const raw = text?.trim() ?? ''
  if (raw.length === 0) {
    return { ok: false, error: kind === 'error' ? 'design-preview command failed' : 'empty review response' }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, error: raw.slice(0, 500) }
  }
  if (!isRecord(parsed)) return { ok: false, error: 'invalid review response' }
  if (parsed['ok'] === false) {
    return { ok: false, error: typeof parsed['error'] === 'string' && parsed['error'].length > 0 ? parsed['error'] : 'review request failed' }
  }
  if (parsed['ok'] !== true) return { ok: false, error: 'invalid review response' }

  const response: {
    ok: true
    state?: ReviewState
    versions?: readonly ReviewVersion[]
    comments?: readonly ReviewComment[]
  } = { ok: true }
  if (parsed['state'] !== undefined) {
    if (!isReviewState(parsed['state'])) return { ok: false, error: 'invalid review state' }
    response.state = parsed['state']
  }
  if (parsed['versions'] !== undefined) {
    if (!Array.isArray(parsed['versions']) || !parsed['versions'].every(isReviewVersion)) {
      return { ok: false, error: 'invalid review versions' }
    }
    response.versions = parsed['versions']
  }
  if (parsed['comments'] !== undefined) {
    if (!Array.isArray(parsed['comments'])) return { ok: false, error: 'invalid review comments' }
    response.comments = parsed['comments'] as ReviewComment[]
  }
  if (kind === 'error' && response.state === undefined && response.versions === undefined && response.comments === undefined) {
    return { ok: false, error: raw.slice(0, 500) }
  }
  return response
}

/**
 * Build the command-backed transport for a session, or undefined when the
 * profile has no callable commands service (the UI then stays local-only).
 */
export function createReviewTransport(
  ctx: DesignContext,
  sessionId: string,
  options: ReviewTransportOptions = {},
): ReviewTransport | undefined {
  const commands = commandsOf(ctx)
  if (!commands || typeof commands.execute !== 'function') return undefined
  const mirrorPath = options.workspacePath ? reviewMirrorPath(options.workspacePath) : undefined
  const readMirror = async (
    request: Extract<ReviewRequest, { action: 'state' | 'versions' }>,
    signal?: AbortSignal,
  ): Promise<ReviewResponse | undefined> => {
    if (mirrorPath === undefined) return undefined
    const files = workspaceFilesOf(ctx)
    if (!files || typeof files.readBytes !== 'function') return undefined
    try {
      const result = await files.readBytes(sessionId, mirrorPath, {}, signal ?? new AbortController().signal)
      if (!result.ok) return undefined
      const text = new TextDecoder('utf-8', { fatal: true }).decode(result.value.data)
      if (request.action === 'versions') {
        const parsed = parseReviewMirror(text)
        return parsed.ok ? { ok: true, versions: parsed.versions ?? [] } : undefined
      }
      return parseReviewMirror(text, request.revision)
    } catch {
      return undefined
    }
  }
  return {
    available: true,
    async request(request, signal) {
      if (request.action === 'state' || request.action === 'versions') {
        const mirrored = await readMirror(request, signal)
        if (mirrored !== undefined && mirrored.ok) return mirrored
      }
      try {
        const result = await commands.execute(sessionId, reviewCommandLine(request), [], signal)
        if (!result.ok) {
          return { ok: false, error: result.error.message || result.error.code || 'review command failed' }
        }
        const execution = result.value
        if (!execution) return { ok: false, error: 'design-preview command is not available' }
        const outcome = execution.result
        if (!outcome) return { ok: false, error: 'design-preview command returned no result' }
        return parseReviewResponseText(outcome.text, outcome.kind)
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) }
      }
    },
  }
}

/**
 * Read the `remote.commands` namespace.
 *
 * Cordis gates `ctx.remote.commands` access on the plugin declaring
 * `'remote.commands'` in its `inject` list. The platform helpers in this
 * plugin use the ungated `ctx.get(name)` lookup for optional services, so the
 * review UI first tries the typed property and then falls back to the same
 * lookup. Either way a profile without the commands service simply yields
 * undefined and the surface stays local-only.
 */
function commandsOf(ctx: DesignContext): CommandsRemote | undefined {
  try {
    const commands = (ctx as { readonly remote?: { readonly commands?: CommandsRemote } }).remote?.commands
    if (commands !== undefined) return commands
  } catch {
    // Not listed in this plugin's inject; use the un-gated lookup below.
  }
  try {
    if (typeof ctx.get !== 'function') return undefined
    const commands = ctx.get('remote.commands') as CommandsRemote | undefined
    return commands !== undefined && typeof commands.execute === 'function' ? commands : undefined
  } catch {
    return undefined
  }
}

/** Merge `ReviewResponse.comments` (server-written replies) into a state-like shape. */
export function remoteNotesOf(notes: readonly ReviewAgentNote[] | undefined): readonly ReviewAgentNote[] {
  return notes ?? []
}
