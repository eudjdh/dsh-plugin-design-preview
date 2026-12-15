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

export interface ReviewTransport {
  readonly available: boolean
  /** Send one protocol request; never throws (failures become `{ ok: false }`). */
  request(request: ReviewRequest, signal?: AbortSignal): Promise<ReviewResponse>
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
export function createReviewTransport(ctx: DesignContext, sessionId: string): ReviewTransport | undefined {
  const commands = commandsOf(ctx)
  if (!commands || typeof commands.execute !== 'function') return undefined
  return {
    available: true,
    async request(request, signal) {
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
