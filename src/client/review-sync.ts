/**
 * Browser <-> host review synchronization.
 *
 * The local comment store stays authoritative for instant editing and offline
 * use; this controller mirrors it into the host review store through the
 * `design-preview` command and merges host-managed state (threads, resolutions,
 * agent notes, versions, presence, listening) back into the local list.
 *
 * Every host operation is serialized through one queue so a poll can never
 * apply an older state over a just-acknowledged action. A sync pre-reads the
 * host state before replacing the revision's list (the host `sync` action
 * replaces), so an agent reply or resolution written a moment earlier is not
 * lost. Paths and revisions match the browser's comment key, and the local
 * store remains the fallback whenever the command is unavailable or fails.
 */
import type { ReviewComment, ReviewRequest, ReviewResponse, ReviewState } from '../shared/review.ts'
import type { ReviewTransport } from './review-client.ts'
import {
  applyLocalReply,
  applyLocalResolution,
  localResolutionOverride,
  mergeReviewComments,
  signatureOf,
} from './review-model.ts'

export type SyncStatus = 'connecting' | 'online' | 'offline'

/** Outcome of a user action: synced to the host, applied locally, or rejected. */
export type ReviewActionResult = 'synced' | 'local' | 'failed'

export interface ReviewRemoteInfo {
  readonly revision?: string
  readonly version?: number
  readonly comments: readonly ReviewComment[]
  readonly agentNotes: ReviewState['agentNotes']
  readonly versions: ReviewState['versions']
  readonly presence?: ReviewState['presence']
  readonly listening?: boolean
  readonly updatedAt?: number
}

export const EMPTY_REMOTE_INFO: ReviewRemoteInfo = {
  comments: [],
  agentNotes: [],
  versions: [],
}

export interface ReviewSyncCallbacks {
  /** The current local comment list (always read fresh). */
  getComments(): readonly ReviewComment[]
  /** Replace the local comment list. */
  setComments(next: readonly ReviewComment[]): void
  /** Host-managed state changed (comments/notes/versions/presence/listening). */
  onRemote(info: ReviewRemoteInfo): void
  /** Connection state changed. */
  onStatus(status: SyncStatus, error?: string): void
}

export interface ReviewSyncOptions {
  readonly transport: ReviewTransport | undefined
  readonly designPath: string
  readonly revision: string
  readonly callbacks: ReviewSyncCallbacks
  readonly pollMs?: number
  readonly syncDelayMs?: number
  readonly presenceDelayMs?: number
  readonly polling?: boolean
}

const DEFAULT_POLL_MS = 3_000
const DEFAULT_SYNC_DELAY_MS = 320
const DEFAULT_PRESENCE_DELAY_MS = 500

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** The sync controller; the React hook in `hooks/useReviewSync.ts` owns one per revision. */
export class ReviewSyncController {
  private readonly transport: ReviewTransport | undefined
  private readonly designPath: string
  private readonly revision: string
  private readonly callbacks: ReviewSyncCallbacks
  private readonly pollMs: number
  private readonly syncDelayMs: number
  private readonly presenceDelayMs: number

  private local: readonly ReviewComment[]
  private remote: ReviewRemoteInfo = EMPTY_REMOTE_INFO
  private remoteState: ReviewState | undefined
  private status: SyncStatus = 'connecting'
  private lastError: string | undefined
  /** Signature of the comment list the host last reported or accepted. */
  private hostSig: string | undefined
  /** Locally deleted ids that a stale poll must not resurrect. */
  private readonly tombstones = new Set<string>()
  /** Offline resolve/reopen results that the host has not accepted yet. */
  private readonly pendingResolve = new Map<string, Partial<ReviewComment>>()

  private chain: Promise<unknown> = Promise.resolve()
  private inFlight = 0
  private syncTimer: ReturnType<typeof setTimeout> | undefined
  private presenceTimer: ReturnType<typeof setTimeout> | undefined
  private pollTimer: ReturnType<typeof setInterval> | undefined
  private stopped = false
  private started = false
  private polling = false
  private pageVisible = true
  private drafts = 0

  constructor(options: ReviewSyncOptions) {
    this.transport = options.transport
    this.designPath = options.designPath
    this.revision = options.revision
    this.callbacks = options.callbacks
    this.pollMs = options.pollMs ?? DEFAULT_POLL_MS
    this.syncDelayMs = options.syncDelayMs ?? DEFAULT_SYNC_DELAY_MS
    this.presenceDelayMs = options.presenceDelayMs ?? DEFAULT_PRESENCE_DELAY_MS
    this.local = options.callbacks.getComments()
    this.polling = options.polling === true
  }

  /** Begin polling and read the host state once. */
  start(): void {
    if (this.started || this.stopped) return
    this.started = true
    if (!this.transport) {
      this.markOffline('review service unavailable')
      return
    }
    if (this.polling) {
      this.pollTimer = setInterval(() => {
        if (this.stopped || this.inFlight > 0 || !this.pageVisible) return
        void this.refresh()
      }, this.pollMs)
    }
    void this.refresh()
    this.schedulePresence()
  }

  /**
   * Enable/disable periodic polling. The surface polls while a review panel is
   * open, a draft exists, an agent is listening or shortly after feedback is
   * sent; idle previews only read state on mount/focus. (Each command execution
   * is logged by DSH as a chat command node, so idle polling is deliberately
   * avoided.)
   */
  setPolling(active: boolean): void {
    if (this.stopped || this.polling === active) return
    this.polling = active
    if (active) {
      if (this.transport && this.pollTimer === undefined) {
        this.pollTimer = setInterval(() => {
          if (this.stopped || this.inFlight > 0 || !this.pageVisible) return
          void this.refresh()
        }, this.pollMs)
      }
      this.schedulePresence()
      if (this.started && this.transport) void this.refresh()
    } else if (this.pollTimer !== undefined) {
      clearInterval(this.pollTimer)
      this.pollTimer = undefined
    }
  }

  /** Stop timers; in-flight responses are ignored afterwards. */
  stop(): void {
    if (this.stopped) return
    const shouldFlush =
      this.transport !== undefined &&
      this.hostSig !== undefined &&
      this.started &&
      !this.agrees(this.callbacks.getComments())
    this.stopped = true
    if (this.pollTimer !== undefined) clearInterval(this.pollTimer)
    if (this.syncTimer !== undefined) clearTimeout(this.syncTimer)
    if (this.presenceTimer !== undefined) clearTimeout(this.presenceTimer)
    this.pollTimer = undefined
    this.syncTimer = undefined
    this.presenceTimer = undefined
    // Best-effort final push: when a revision change or unmount interrupts a
    // debounced sync, a local edit or deletion must still reach the host (a
    // later revisit merges host state back, which would otherwise resurrect a
    // just-deleted comment).
    if (shouldFlush) void this.flushOnStop()
  }

  /** Update the reported presence and schedule a debounced presence write. */
  setPresence(input: { readonly drafts: number; readonly visible?: boolean }): void {
    this.drafts = Math.max(0, Math.trunc(input.drafts))
    if (input.visible !== undefined) this.pageVisible = input.visible
    this.schedulePresence()
  }

  /** Track page visibility; becoming visible refreshes immediately. */
  setVisible(visible: boolean): void {
    this.pageVisible = visible
    if (this.stopped) return
    if (visible && this.started && this.transport) void this.refresh()
    this.schedulePresence()
  }

  /** React to a local comment-store change (add, note, shape, delete, restore). */
  localChanged(next: readonly ReviewComment[]): void {
    if (this.stopped) return
    const previousIds = new Set(this.local.map((comment) => comment.id))
    const nextIds = new Set(next.map((comment) => comment.id))
    for (const id of previousIds) if (!nextIds.has(id)) this.tombstones.add(id)
    for (const id of nextIds) if (!previousIds.has(id)) this.tombstones.delete(id)
    this.local = next
    if (!this.transport) return
    // An empty local list before the first read may simply mean the host still
    // holds comments from another browser/session; let the initial state merge.
    if (next.length === 0 && this.hostSig === undefined) return
    if (this.agrees(next)) return
    this.schedulePush()
  }

  /** Read the host state now (focus, open, manual retry). */
  refresh(): Promise<'online' | 'offline'> {
    if (this.stopped) return Promise.resolve('offline')
    return this.enqueue(() => this.refreshUnsafe())
  }

  /** Push the local list to the host now; used by "Send feedback". */
  syncNow(): Promise<'synced' | 'local'> {
    if (this.stopped) return Promise.resolve('local')
    return this.enqueue(() => this.pushUnsafe())
  }

  /** Append a user reply to one comment thread. */
  reply(commentId: string, text: string, revision = this.revision): Promise<ReviewActionResult> {
    if (this.stopped) return Promise.resolve('failed')
    return this.enqueue(() => this.replyUnsafe(commentId, text, revision))
  }

  /** Resolve or reopen comments, with an optional note. */
  resolve(
    commentIds: readonly string[],
    note?: string,
    reopen = false,
    revision = this.revision,
  ): Promise<ReviewActionResult> {
    if (this.stopped) return Promise.resolve('failed')
    return this.enqueue(() => this.resolveUnsafe(commentIds, note, reopen, revision))
  }

  /** Read one revision's state for the version history/diff view. */
  loadVersion(revision: string): Promise<ReviewState | null> {
    if (this.stopped) return Promise.resolve(null)
    return this.enqueue(() => this.loadVersionUnsafe(revision))
  }

  // ---- internals -----------------------------------------------------------

  /** Push the latest local list once after stop, without callbacks or retries. */
  private async flushOnStop(): Promise<void> {
    if (!this.transport) return
    try {
      const pre = await this.request({ action: 'state', designPath: this.designPath, revision: this.revision })
      let remoteComments: readonly ReviewComment[] =
        this.remoteState?.revision === this.revision ? this.remoteState.comments : this.remote.comments
      if (pre.ok && pre.state) remoteComments = pre.state.comments
      const local = this.callbacks.getComments()
      if (local.length === 0 && this.hostSig === undefined) return
      if (signatureOf(local) === signatureOf(remoteComments) && this.tombstones.size === 0 && this.pendingResolve.size === 0) return
      const payload = mergeReviewComments(local, remoteComments, {
        tombstones: this.tombstones,
        overrides: this.pendingResolve,
      })
      await this.request({
        action: 'sync',
        designPath: this.designPath,
        revision: this.revision,
        comments: payload,
      })
    } catch {
      // The local store already holds the edit; polling will reconcile later.
    }
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    this.inFlight += 1
    const run = this.chain.then(operation, operation)
    this.chain = run.then(
      () => undefined,
      () => undefined,
    )
    return run.finally(() => {
      this.inFlight -= 1
    })
  }

  private agrees(comments: readonly ReviewComment[]): boolean {
    return this.tombstones.size === 0 && this.pendingResolve.size === 0 && signatureOf(comments) === this.hostSig
  }

  private async request(request: ReviewRequest): Promise<ReviewResponse> {
    if (!this.transport) return { ok: false, error: 'review service unavailable' }
    try {
      return await this.transport.request(request)
    } catch (error) {
      return { ok: false, error: errorMessage(error) }
    }
  }

  private markOnline(): void {
    if (this.stopped) return
    if (this.status === 'online' && this.lastError === undefined) return
    this.status = 'online'
    this.lastError = undefined
    this.callbacks.onStatus('online')
  }

  private markOffline(error: string): void {
    if (this.stopped) return
    const message = error.length > 0 ? error : 'review service unavailable'
    if (this.status === 'offline' && this.lastError === message) return
    this.status = 'offline'
    this.lastError = message
    this.callbacks.onStatus('offline', message)
  }

  private remoteInfoOf(state: ReviewState): ReviewRemoteInfo {
    return {
      revision: state.revision,
      version: state.version,
      comments: state.comments,
      agentNotes: state.agentNotes,
      versions: state.versions,
      presence: state.presence,
      listening: state.listening,
      updatedAt: state.updatedAt,
    }
  }

  /**
   * Merge one host state into the local list and publish the host metadata.
   * Local editable fields and offline replies are preserved; host-managed
   * fields and resolutions win unless a local override is pending.
   */
  private applyRemoteState(state: ReviewState): void {
    if (this.stopped || state.revision !== this.revision) return
    const currentLocal = this.callbacks.getComments()
    this.local = currentLocal
    const filtered = state.comments.filter((comment) => !this.tombstones.has(comment.id))
    const merged = mergeReviewComments(currentLocal, filtered, {
      tombstones: this.tombstones,
      overrides: this.pendingResolve,
    })
    this.hostSig = signatureOf(state.comments)
    this.remoteState = state
    this.remote = this.remoteInfoOf(state)
    this.callbacks.onRemote(this.remote)
    if (signatureOf(merged) !== signatureOf(currentLocal)) {
      this.local = merged
      this.callbacks.setComments(merged)
    }
    if (!this.agrees(merged)) this.schedulePush()
  }

  private schedulePush(): void {
    if (this.stopped || !this.transport) return
    if (this.syncTimer !== undefined) clearTimeout(this.syncTimer)
    this.syncTimer = setTimeout(() => {
      this.syncTimer = undefined
      void this.push()
    }, this.syncDelayMs)
  }

  private schedulePresence(): void {
    if (this.stopped || !this.transport) return
    if (!this.polling && this.drafts === 0) return
    if (this.presenceTimer !== undefined) clearTimeout(this.presenceTimer)
    this.presenceTimer = setTimeout(() => {
      this.presenceTimer = undefined
      void this.presence()
    }, this.presenceDelayMs)
  }

  private async refreshUnsafe(): Promise<'online' | 'offline'> {
    if (this.stopped) return 'offline'
    if (!this.transport) {
      this.markOffline('review service unavailable')
      return 'offline'
    }
    const response = await this.request({ action: 'state', designPath: this.designPath, revision: this.revision })
    if (this.stopped) return 'offline'
    if (!response.ok) {
      this.markOffline(response.error ?? 'review state unavailable')
      return 'offline'
    }
    this.markOnline()
    if (response.state) {
      this.applyRemoteState(response.state)
    } else if (response.versions) {
      this.remote = { ...this.remote, versions: response.versions }
      this.callbacks.onRemote(this.remote)
    }
    return 'online'
  }

  private async pushUnsafe(): Promise<'synced' | 'local'> {
    if (this.stopped) return 'local'
    if (!this.transport) return 'local'
    const initial = this.callbacks.getComments()
    this.local = initial
    if (this.agrees(initial)) return 'synced'

    // The host's `sync` replaces the revision's list: read first so agent
    // replies/resolutions written since the last poll are merged, not dropped.
    const pre = await this.request({ action: 'state', designPath: this.designPath, revision: this.revision })
    if (this.stopped) return 'local'
    let remoteComments: readonly ReviewComment[] =
      this.remoteState?.revision === this.revision ? this.remoteState.comments : this.remote.comments
    if (pre.ok && pre.state) {
      remoteComments = pre.state.comments
      this.applyRemoteState(pre.state)
    }

    const localNow = this.callbacks.getComments()
    this.local = localNow
    const payload = mergeReviewComments(localNow, remoteComments, {
      tombstones: this.tombstones,
      overrides: this.pendingResolve,
    })
    const result = await this.request({
      action: 'sync',
      designPath: this.designPath,
      revision: this.revision,
      comments: payload,
    })
    if (this.stopped) return 'local'
    if (!result.ok) {
      this.markOffline(result.error ?? 'review sync failed')
      return 'local'
    }
    this.markOnline()
    if (result.state) {
      this.applyRemoteState(result.state)
    } else {
      this.hostSig = signatureOf(payload)
    }
    // Keep tombstones/overrides for ids the host still reports (e.g. a poll
    // racing the accepted sync): a stale state must not resurrect a deletion.
    // Drop only the ids the accepted sync result no longer contains.
    const remoteIds = new Set((result.state?.comments ?? payload).map((comment) => comment.id))
    for (const id of [...this.tombstones]) if (!remoteIds.has(id)) this.tombstones.delete(id)
    for (const id of [...this.pendingResolve.keys()]) if (!remoteIds.has(id)) this.pendingResolve.delete(id)
    const after = this.callbacks.getComments()
    if (!this.agrees(after)) this.schedulePush()
    return 'synced'
  }

  private push(): Promise<'synced' | 'local'> {
    return this.enqueue(() => this.pushUnsafe())
  }

  private presence(): Promise<void> {
    return this.enqueue(async () => {
      if (this.stopped) return
      if (!this.transport) {
        this.markOffline('review service unavailable')
        return
      }
      const response = await this.request({
        action: 'presence',
        designPath: this.designPath,
        revision: this.revision,
        viewers: 1,
        visible: this.pageVisible,
        drafts: this.drafts,
      })
      if (this.stopped) return
      if (!response.ok) {
        this.markOffline(response.error ?? 'review presence failed')
        return
      }
      this.markOnline()
      if (response.state) this.applyRemoteState(response.state)
    })
  }

  private async replyUnsafe(commentId: string, text: string, revision: string): Promise<ReviewActionResult> {
    if (this.stopped) return 'failed'
    const body = text.trim()
    if (body.length === 0) return 'failed'
    if (revision !== this.revision) {
      if (!this.transport) return 'failed'
      const response = await this.request({
        action: 'thread',
        designPath: this.designPath,
        revision,
        commentId,
        text: body,
      })
      if (this.stopped) return 'failed'
      if (!response.ok) {
        this.markOffline(response.error ?? 'reply failed')
        return 'failed'
      }
      this.markOnline()
      return 'synced'
    }
    if (!this.transport) {
      this.applyLocalReply(commentId, body)
      return 'local'
    }
    const local = this.callbacks.getComments()
    const known = new Set(
      (this.remoteState?.revision === this.revision ? this.remoteState.comments : this.remote.comments).map((comment) => comment.id),
    )
    if (!known.has(commentId) || !this.agrees(local)) {
      const pushed = await this.pushUnsafe()
      if (this.stopped) return 'failed'
      if (pushed === 'local') {
        this.applyLocalReply(commentId, body)
        return 'local'
      }
    }
    const response = await this.request({
      action: 'thread',
      designPath: this.designPath,
      revision: this.revision,
      commentId,
      text: body,
    })
    if (this.stopped) return 'failed'
    if (!response.ok) {
      this.applyLocalReply(commentId, body)
      this.markOffline(response.error ?? 'reply failed')
      return 'local'
    }
    this.markOnline()
    if (response.state) this.applyRemoteState(response.state)
    return 'synced'
  }

  private async resolveUnsafe(
    commentIds: readonly string[],
    note: string | undefined,
    reopen: boolean,
    revision: string,
  ): Promise<ReviewActionResult> {
    if (this.stopped) return 'failed'
    if (commentIds.length === 0) return 'failed'
    const trimmed = note?.trim()
    if (revision !== this.revision) {
      if (!this.transport) return 'failed'
      const response = await this.request({
        action: 'resolve',
        designPath: this.designPath,
        revision,
        commentIds: [...commentIds],
        ...(trimmed ? { note: trimmed } : {}),
        ...(reopen ? { reopen: true } : {}),
      })
      if (this.stopped) return 'failed'
      if (!response.ok) {
        this.markOffline(response.error ?? 'resolve failed')
        return 'failed'
      }
      this.markOnline()
      return 'synced'
    }
    if (!this.transport) {
      this.applyLocalResolution(commentIds, note, reopen)
      return 'local'
    }
    const local = this.callbacks.getComments()
    const known = new Set(
      (this.remoteState?.revision === this.revision ? this.remoteState.comments : this.remote.comments).map((comment) => comment.id),
    )
    if (commentIds.some((id) => !known.has(id)) || !this.agrees(local)) {
      const pushed = await this.pushUnsafe()
      if (this.stopped) return 'failed'
      if (pushed === 'local') {
        this.applyLocalResolution(commentIds, note, reopen)
        return 'local'
      }
    }
    const response = await this.request({
      action: 'resolve',
      designPath: this.designPath,
      revision: this.revision,
      commentIds: [...commentIds],
      ...(trimmed ? { note: trimmed } : {}),
      ...(reopen ? { reopen: true } : {}),
    })
    if (this.stopped) return 'failed'
    if (!response.ok) {
      this.applyLocalResolution(commentIds, note, reopen)
      this.markOffline(response.error ?? 'resolve failed')
      return 'local'
    }
    this.markOnline()
    let state = response.state
    const noteFailures: string[] = []
    if (reopen && trimmed) {
      // The host clears `resolvedNote` on reopen, so a reopen note is appended
      // as a thread reply (the durable place for it).
      for (const id of commentIds) {
        const follow = await this.request({
          action: 'thread',
          designPath: this.designPath,
          revision: this.revision,
          commentId: id,
          text: trimmed,
        })
        if (this.stopped) return 'failed'
        if (follow.ok && follow.state) state = follow.state
        else noteFailures.push(id)
      }
    }
    if (state) {
      for (const id of commentIds) this.pendingResolve.delete(id)
      this.applyRemoteState(state)
    }
    if (noteFailures.length > 0) {
      let current = this.callbacks.getComments()
      for (const id of noteFailures) current = applyLocalReply(current, id, trimmed!, 'user')
      this.local = current
      this.callbacks.setComments(current)
      this.schedulePush()
      return 'local'
    }
    return 'synced'
  }

  private applyLocalResolution(commentIds: readonly string[], note: string | undefined, reopen: boolean): void {
    const now = Date.now()
    const current = this.callbacks.getComments()
    const next = applyLocalResolution(current, commentIds, { note, reopen, by: 'user', now })
    const override = localResolutionOverride({ note, reopen, by: 'user', now })
    for (const id of commentIds) this.pendingResolve.set(id, override)
    if (signatureOf(next) !== signatureOf(current)) {
      this.local = next
      this.callbacks.setComments(next)
    }
    if (this.transport) this.schedulePush()
  }

  private applyLocalReply(commentId: string, body: string): void {
    const current = this.callbacks.getComments()
    const next = applyLocalReply(current, commentId, body, 'user')
    if (signatureOf(next) === signatureOf(current)) return
    this.local = next
    this.callbacks.setComments(next)
    if (this.transport) this.schedulePush()
  }

  private async loadVersionUnsafe(revision: string): Promise<ReviewState | null> {
    if (this.stopped) return null
    if (!this.transport) return revision === this.revision ? this.remoteState ?? null : null
    if (revision === this.revision) {
      await this.refreshUnsafe()
      return this.remoteState ?? null
    }
    const response = await this.request({ action: 'state', designPath: this.designPath, revision })
    if (this.stopped) return null
    if (!response.ok) {
      this.markOffline(response.error ?? 'version unavailable')
      return null
    }
    this.markOnline()
    return response.state ?? null
  }
}
