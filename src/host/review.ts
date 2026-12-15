/**
 * Host half of the review loop.
 *
 * One operation, two callers (see the DSH `user-actions` reference):
 *   - the browser calls the `design-preview` session command through
 *     `ctx.remote.commands.execute`;
 *   - the agent calls the `design_preview` tool.
 * Both land in {@link ReviewStore}; the store is the single source of truth
 * for comments, threads, resolutions, agent notes, versions and presence.
 *
 * The store lives under `$DSH_HOME/cache/design-preview/reviews.json` so it
 * survives a browser refresh and a Host restart; the browser keeps a local
 * copy for offline use.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import type {
  AgentReviewAction,
  ReviewAgentNote,
  ReviewComment,
  ReviewPresence,
  ReviewReply,
  ReviewRequest,
  ReviewResponse,
  ReviewState,
  ReviewVersion,
} from '../shared/review.ts'
import { MAX_REVIEW_COMMENTS, sanitizeReviewComment } from '../shared/review.ts'

interface StoredDesign {
  /** Per-content-revision states: comments + notes + presence. */
  states: Record<string, ReviewState>
  versions: ReviewVersion[]
}

interface StoredFile {
  v: 1
  designs: Record<string, StoredDesign>
}

type Waiter = {
  baseline: string
  resolve: (state: ReviewState) => void
  timer: ReturnType<typeof setTimeout>
  signal?: AbortSignal
  onAbort?: () => void
}

const MAX_VERSION_HISTORY = 40

function dshHome(): string {
  return process.env.DSH_HOME ?? join(homedir(), '.dsh')
}

function storePath(): string {
  return join(dshHome(), 'cache', 'design-preview', 'reviews.json')
}

/** Where the browser-readable review mirror lives: next to the design. */
export function reviewMirrorPath(designPath: string): string {
  const normalized = normalizePath(designPath)
  return join(dirname(normalized), '.design-preview', `${basename(normalized)}.review.json`)
}

function normalizePath(path: string): string {
  return path.replace(/^file:\/\//, '').replace(/\\/g, '/')
}

function emptyState(designPath: string, revision: string, version: number): ReviewState {
  return {
    designPath,
    revision,
    version,
    comments: [],
    agentNotes: [],
    versions: [],
    updatedAt: Date.now(),
  }
}

/** DSH validates tool output as lossless JSON: no `undefined` fields may leak. */
function jsonSafe<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function signatureOf(state: ReviewState): string {
  return [
    state.comments.length,
    state.comments.filter((comment) => comment.resolved === true).length,
    state.comments.reduce((count, comment) => count + (comment.thread?.length ?? 0), 0),
    state.agentNotes.length,
  ].join('|')
}

function versionOf(state: ReviewState): ReviewVersion {
  return {
    revision: state.revision,
    version: state.version,
    designPath: state.designPath,
    createdAt: state.updatedAt,
    commentCount: state.comments.length,
    resolvedCount: state.comments.filter((comment) => comment.resolved === true).length,
  }
}

function nextVersionNumber(versions: readonly ReviewVersion[]): number {
  return versions.reduce((highest, entry) => Math.max(highest, entry.version), 0) + 1
}

/**
 * The stateful review store. Methods are synchronous, the wait is the only
 * promise; the tool's execute can await it without holding any locks.
 */
export class ReviewStore {
  private readonly file: string
  private saved: StoredFile = { v: 1, designs: {} }
  private loaded = false
  private readonly waiters = new Map<string, Waiter[]>()

  constructor(file = storePath()) {
    this.file = file
  }

  /** Read (and cache) the persisted store. */
  private load(): StoredFile {
    if (this.loaded) return this.saved
    this.loaded = true
    try {
      if (existsSync(this.file)) {
        const parsed = JSON.parse(readFileSync(this.file, 'utf8')) as Partial<StoredFile>
        if (parsed && parsed.v === 1 && parsed.designs && typeof parsed.designs === 'object') {
          this.saved = { v: 1, designs: parsed.designs as Record<string, StoredDesign> }
        }
      }
    } catch {
      // A corrupt cache must not take the Host down: start with an empty store.
      this.saved = { v: 1, designs: {} }
    }
    return this.saved
  }

  private persist(): void {
    try {
      mkdirSync(dirname(this.file), { recursive: true })
      const temporary = `${this.file}.${process.pid}.tmp`
      writeFileSync(temporary, `${JSON.stringify(this.saved)}\n`, 'utf8')
      renameSync(temporary, this.file)
    } catch {
      // The cache is best-effort; the in-memory state still serves this Host.
    }
  }

  /**
   * Best-effort workspace mirror next to the design. The browser reads this
   * file over workspaceFiles instead of polling the `design-preview` command,
   * so agent notes/resolutions arrive without chat command rows. The canonical
   * store remains the DSH-home JSON; a failed mirror never fails an operation.
   */
  private mirror(designKey: string): void {
    if (process.env.DSH_DESIGN_PREVIEW_MIRROR === '0') return
    if (!designKey.startsWith('/')) return
    const entry = this.load().designs[designKey]
    if (!entry) return
    try {
      const target = reviewMirrorPath(designKey)
      mkdirSync(dirname(target), { recursive: true })
      const temporary = `${target}.${process.pid}.tmp`
      const payload = { v: 1, designPath: designKey, versions: entry.versions, states: entry.states }
      writeFileSync(temporary, `${JSON.stringify(payload)}\n`, 'utf8')
      renameSync(temporary, target)
    } catch {
      // The workspace mirror is best-effort; the cache and command remain canonical.
    }
  }

  private design(designPath: string): StoredDesign {
    const file = this.load()
    const key = this.resolveDesignKey(designPath)
    let entry = file.designs[key]
    if (!entry) {
      entry = { states: {}, versions: [] }
      file.designs[key] = entry
    }
    return entry
  }

  /**
   * Resolve a workspace-relative or absolute design path to the key the
   * browser synced under. The browser sends `document.absolutePath`, while the
   * agent is told to pass the workspace path; both must reach the same state.
   */
  private resolveDesignKey(designPath: string): string {
    const normalized = normalizePath(designPath)
    const designs = this.load().designs
    if (designs[normalized]) return normalized
    const relative = normalized.replace(/^\.\//, '')
    if (!normalized.startsWith('/')) {
      const suffix = `/${relative}`
      const matches = Object.keys(designs).filter((key) => key.endsWith(suffix))
      if (matches.length === 1) return matches[0]!
      if (matches.length > 1) {
        const newest = matches
          .map((key) => ({ key, version: designs[key]?.versions.at(-1)?.version ?? 0 }))
          .sort((a, b) => b.version - a.version)[0]
        return newest?.key ?? normalized
      }
    }
    const base = relative.split('/').at(-1)
    if (base) {
      const matches = Object.keys(designs).filter((key) => key.endsWith(`/${base}`))
      if (matches.length === 1) return matches[0]!
    }
    return normalized
  }

  /** The newest real revision of a design; never the legacy `current` placeholder. */
  private latestRevision(design: StoredDesign): string | undefined {
    const latest = [...design.versions].sort((a, b) => b.version - a.version)[0]
    if (latest && design.states[latest.revision]) return latest.revision
    return Object.keys(design.states).filter((key) => key !== 'current').at(-1)
  }

  private state(rawDesignPath: string, revision?: string): ReviewState {
    const designPath = this.resolveDesignKey(rawDesignPath)
    const design = this.design(designPath)
    const key = revision && revision !== 'current' ? revision : this.latestRevision(design) ?? 'current'
    let state = design.states[key]
    if (!state) {
      state = emptyState(designPath, key, nextVersionNumber(design.versions))
      design.states[key] = state
    }
    if (design.versions.length === 0 || !design.versions.some((entry) => entry.revision === state.revision)) {
      design.versions.push(versionOf(state))
      design.versions = design.versions.slice(-MAX_VERSION_HISTORY)
      this.persist()
      this.mirror(designPath)
    }
    return { ...state, versions: design.versions }
  }

  private update(state: ReviewState, patch: Partial<ReviewState>): ReviewState {
    const design = this.design(state.designPath)
    const next: ReviewState = { ...state, ...patch, updatedAt: Date.now(), versions: design.versions }
    design.states[state.revision] = next
    const index = design.versions.findIndex((entry) => entry.revision === next.revision)
    const version = versionOf(next)
    if (index >= 0) design.versions[index] = version
    else design.versions.push(version)
    design.versions = design.versions.slice(-MAX_VERSION_HISTORY)
    this.persist()
    this.mirror(state.designPath)
    return { ...next, versions: design.versions }
  }

  /** All known revisions for a design, newest first. */
  versions(designPath: string): ReviewVersion[] {
    return [...this.design(designPath).versions].sort((a, b) => b.version - a.version)
  }

  /** Read the latest (or a specific) revision state. */
  read(designPath: string, revision?: string): ReviewState {
    return this.state(designPath, revision)
  }

  /** Replace the browser's comment list for one revision. */
  sync(designPath: string, revision: string, comments: readonly ReviewComment[]): ReviewState {
    const current = this.state(designPath, revision)
    const nextComments = comments.slice(-MAX_REVIEW_COMMENTS).map((comment) => sanitizeReviewComment({
      ...comment,
      revision,
      createdBy: comment.createdBy ?? 'user',
    }))
    const next = this.update(current, { comments: nextComments })
    this.notify(designPath)
    return next
  }

  /** Append a user/agent reply to an existing comment thread. */
  reply(designPath: string, revision: string | undefined, commentId: string, text: string, author: 'user' | 'agent' = 'user'): ReviewState {
    const current = this.state(designPath, revision)
    const body = text.trim().slice(0, 8_000)
    if (!body) return current
    const reply: ReviewReply = { id: `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, author, text: body, createdAt: Date.now() }
    const next = this.update(current, {
      comments: current.comments.map((comment) =>
        comment.id === commentId ? { ...comment, thread: [...(comment.thread ?? []), reply] } : comment,
      ),
    })
    this.notify(designPath)
    return next
  }

  /** Resolve (or reopen) comments, recording who did it and an optional note. */
  resolve(designPath: string, revision: string | undefined, commentIds: readonly string[], note?: string, reopen = false, by: 'user' | 'agent' = 'user'): ReviewState {
    const current = this.state(designPath, revision)
    const ids = new Set(commentIds)
    const at = Date.now()
    const next = this.update(current, {
      comments: current.comments.map((comment) => {
        if (!ids.has(comment.id)) return comment
        if (reopen) {
          const { resolvedAt, resolvedBy, resolvedNote, ...rest } = comment
          void resolvedAt
          void resolvedBy
          void resolvedNote
          return { ...rest, resolved: false }
        }
        const trimmed = note?.trim().slice(0, 2_000)
        return { ...comment, resolved: true, resolvedAt: at, resolvedBy: by, ...(trimmed ? { resolvedNote: trimmed } : {}) }
      }),
    })
    this.notify(designPath)
    return next
  }

  /** Record an agent note; optionally resolve the comments it addresses. */
  note(designPath: string, revision: string | undefined, text: string, resolvedCommentIds: readonly string[] = []): ReviewState {
    const current = this.state(designPath, revision)
    const body = text.trim().slice(0, 8_000)
    if (!body) return current
    const note: ReviewAgentNote = {
      id: `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      text: body,
      createdAt: Date.now(),
      revision: current.revision,
      ...(resolvedCommentIds.length > 0 ? { resolvedCommentIds } : {}),
    }
    let state = this.update(current, { agentNotes: [...current.agentNotes, note].slice(-80) })
    if (resolvedCommentIds.length > 0) {
      state = this.resolve(designPath, revision, resolvedCommentIds, body.split('\n')[0]?.slice(0, 2_000), false, 'agent')
    }
    return state
  }

  /** Presence is counts only; the host never stores draft content. */
  presence(designPath: string, revision: string | undefined, presence: Omit<ReviewPresence, 'updatedAt' | 'revision'>): ReviewState {
    const current = this.state(designPath, revision)
    return this.update(current, {
      presence: { ...presence, revision: current.revision, updatedAt: Date.now() },
    })
  }

  /** Mark whether an agent is currently waiting for comments. */
  listening(designPath: string, value: boolean): void {
    const state = this.state(designPath)
    this.update(state, { listening: value })
  }

  /**
   * Resolve when a newer revision of the comment list arrives (or on timeout).
   * The tool calls this so the user's next "Send feedback" wakes the agent.
   */
  wait(designPath: string, revision: string | undefined, timeoutMs: number, signal?: AbortSignal): Promise<ReviewState> {
    const current = this.state(designPath, revision)
    const normalized = this.resolveDesignKey(designPath)
    return new Promise((resolveState) => {
      const key = normalized
      const waiter: Waiter = {
        baseline: signatureOf(current),
        resolve: (state) => {
          cleanup()
          resolveState(state)
        },
        timer: setTimeout(() => {
          cleanup()
          resolveState(this.state(designPath, revision))
        }, Math.max(0, timeoutMs)),
        signal,
      }
      const cleanup = () => {
        const list = this.waiters.get(key)
        if (list) {
          const index = list.indexOf(waiter)
          if (index >= 0) list.splice(index, 1)
          if (list.length === 0) this.waiters.delete(key)
        }
        if (signal && waiter.onAbort) signal.removeEventListener('abort', waiter.onAbort)
      }
      waiter.onAbort = () => {
        cleanup()
        resolveState(this.state(designPath, revision))
      }
      if (signal?.aborted) {
        resolveState(current)
        return
      }
      signal?.addEventListener('abort', waiter.onAbort, { once: true })
      const list = this.waiters.get(key) ?? []
      list.push(waiter)
      this.waiters.set(key, list)
    })
  }

  private notify(designPath: string): void {
    const list = this.waiters.get(this.resolveDesignKey(designPath))
    if (!list || list.length === 0) return
    const state = this.state(designPath)
    const signature = signatureOf(state)
    for (const waiter of [...list]) {
      if (signature !== waiter.baseline) waiter.resolve(state)
    }
  }

  /** The shared operation entry point used by the command and the tool. */
  handle(request: ReviewRequest): ReviewResponse {
    try {
      switch (request.action) {
        case 'state':
          return { ok: true, state: this.state(request.designPath, request.revision) }
        case 'versions':
          return { ok: true, versions: this.versions(request.designPath) }
        case 'sync':
          return { ok: true, state: this.sync(request.designPath, request.revision, request.comments) }
        case 'thread':
          return { ok: true, state: this.reply(request.designPath, request.revision, request.commentId, request.text) }
        case 'resolve':
          return {
            ok: true,
            state: this.resolve(request.designPath, request.revision, request.commentIds, request.note, request.reopen),
          }
        case 'note':
          return { ok: true, state: this.note(request.designPath, request.revision, request.text, request.resolvedCommentIds) }
        case 'presence':
          return {
            ok: true,
            state: this.presence(request.designPath, request.revision, {
              viewers: request.viewers,
              visible: request.visible,
              drafts: request.drafts,
            }),
          }
        case 'wait':
          return { ok: true, state: this.state(request.designPath, request.revision) }
        default:
          return { ok: false, error: 'Unknown review action.' }
      }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  }

  /** Reap timers, mostly for tests. */
  dispose(): void {
    for (const list of this.waiters.values()) {
      for (const waiter of list) {
        clearTimeout(waiter.timer)
        waiter.signal?.removeEventListener('abort', waiter.onAbort ?? (() => {}))
      }
    }
    this.waiters.clear()
  }
}

/** A single store per Host process; tests construct their own with a temp file. */
let singleton: ReviewStore | undefined

export function reviewStore(): ReviewStore {
  singleton ??= new ReviewStore()
  return singleton
}

// ---- Structural DSH registries (the Host plugin's public shape) ------------

export interface ReviewToolContext {
  readonly agent?: { readonly id?: string }
  readonly signal?: AbortSignal
}

export interface ReviewToolDefinition {
  readonly name: string
  readonly description: string
  readonly parameters: Record<string, unknown>
  readonly execute: (args: Record<string, unknown>, context: ReviewToolContext) => Promise<unknown> | unknown
  readonly output?: {
    readonly schema?: Record<string, unknown>
    readonly render?: (args: Record<string, unknown>, value: unknown) => readonly Record<string, unknown>[]
  }
}

export interface ReviewToolRegistry {
  register(tool: ReviewToolDefinition): () => void
}

export interface ReviewCommandRegistry {
  register(definition: {
    readonly name: string
    readonly description: string
    readonly input?: { readonly hint?: string; readonly attachments?: boolean }
    readonly handler: (invocation: { readonly rawInput?: string; readonly agent?: { readonly id?: string } }) => unknown
  }): () => void
}

type ReviewArgs = {
  action?: AgentReviewAction
  designPath?: string
  revision?: string
  commentId?: string
  commentIds?: string[]
  text?: string
  note?: string
  timeoutMs?: number
  reopen?: boolean
}

const textResult = (value: unknown): readonly Record<string, unknown>[] => [
  { type: 'text', text: JSON.stringify(value) },
]

/** Register the `design_preview` agent tool on a Host tools registry. */
export function registerReviewTool(tools: ReviewToolRegistry, store = reviewStore()): () => void {
  return tools.register({
    name: 'design_preview',
    description:
      'Read, wait for, reply to and resolve comments in the DSH design preview review loop. Use action=read first; action=wait blocks for the user\'s next feedback; action=resolve marks addressed comments done with a short note. Always call action=note with what changed after editing the design, so the user sees the agent\'s response in the review panel.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['read', 'wait', 'resolve', 'reply', 'note', 'versions'],
          description: 'Review operation.',
        },
        designPath: { type: 'string', description: 'Workspace path of the design file.' },
        revision: { type: 'string', description: 'Content revision; omit for the latest.' },
        commentId: { type: 'string', description: 'Comment to reply to (action=reply).' },
        commentIds: { type: 'array', items: { type: 'string' }, description: 'Comments to resolve/reopen.' },
        text: { type: 'string', description: 'Reply or agent note text.' },
        note: { type: 'string', description: 'Resolution note.' },
        reopen: { type: 'boolean', description: 'Reopen resolved comments instead of resolving.' },
        timeoutMs: { type: 'number', description: 'Wait timeout for action=wait (default 120000).' },
      },
      required: ['action', 'designPath'],
      additionalProperties: false,
    },
    execute: async (rawArgs, context) => {
      const args = rawArgs as ReviewArgs
      const designPath = args.designPath
      if (!designPath) return { ok: false, error: 'designPath is required.' }
      const action = args.action ?? 'read'
      let state
      switch (action) {
        case 'read':
          return jsonSafe({ ok: true, state: store.read(designPath, args.revision) })
        case 'versions':
          return jsonSafe({ ok: true, versions: store.versions(designPath) })
        case 'wait': {
          store.listening(designPath, true)
          try {
            const waited = await store.wait(designPath, args.revision, Math.min(Math.max(args.timeoutMs ?? 120_000, 1_000), 600_000), context.signal)
            return jsonSafe({ ok: true, state: waited, waiting: false })
          } finally {
            store.listening(designPath, false)
          }
        }
        case 'resolve':
          state = store.resolve(designPath, args.revision, args.commentIds ?? [], args.note, args.reopen === true, 'agent')
          return jsonSafe({ ok: true, state })
        case 'reply': {
          if (!args.commentId) return { ok: false, error: 'commentId is required for action=reply.' }
          state = store.reply(designPath, args.revision, args.commentId, args.text ?? '', 'agent')
          return jsonSafe({ ok: true, state })
        }
        case 'note':
          state = store.note(designPath, args.revision, args.text ?? '', args.commentIds ?? [])
          return jsonSafe({ ok: true, state })
        default:
          return { ok: false, error: `Unknown action: ${String(action)}` }
      }
    },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => textResult(value),
    },
  })
}

/** Register the `design-preview` session command for the browser UI. */
export function registerReviewCommand(commands: ReviewCommandRegistry, store = reviewStore()): () => void {
  return commands.register({
    name: 'design-preview',
    description: 'Read or update the design preview review state (used by the Design Preview UI).',
    input: { hint: '{"action":"state","designPath":"designs/x.design.html"}' },
    handler: (invocation) => {
      const raw = invocation.rawInput?.trim() ?? ''
      let request: ReviewRequest
      try {
        request = JSON.parse(raw) as ReviewRequest
      } catch {
        return { kind: 'error', text: 'design-preview: invalid JSON request' }
      }
      const response = store.handle(request)
      return { kind: response.ok ? 'success' : 'error', text: JSON.stringify(response) }
    },
  })
}
