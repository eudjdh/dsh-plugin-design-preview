/**
 * Pure review-loop model for the browser.
 *
 * The host store (see `src/host/review.ts`) is the shared source of truth for
 * threads, resolutions, agent notes, versions and presence. The browser keeps a
 * local copy in the 0.4.0 comment store for instant editing and offline use;
 * these helpers merge the two without losing either side, compute the review
 * status, diff versions for the history view and restore open comments from an
 * earlier revision.
 */
import type {
  Point,
  ReviewAgentNote,
  ReviewAuthor,
  ReviewComment,
  ReviewReply,
  ReviewShape,
  ReviewState,
} from '../shared/review.ts'
import { MAX_REVIEW_COMMENTS, MAX_REVIEW_THREAD } from '../shared/review.ts'
import type { DesignComment, ElementSnapshot, Rect } from '../shared/types.ts'
import { MAX_SHAPES, isDrawableShape } from './annotation.ts'

/** A comment stored locally; `anchorRect`/`anchorKind` are client evidence extras. */
export interface EditableReviewComment extends ReviewComment {
  /** Bounding box of the pointed element, in the captured viewport's CSS pixels. */
  readonly anchorRect?: Rect
  /** Whether the comment points at an element or an arbitrary viewport area. */
  readonly anchorKind?: 'element' | 'viewport'
}

export type ReviewCommentList = readonly EditableReviewComment[]

export const VIEWPORT_SELECTOR = 'body'
export const EMPTY_SNAPSHOT: ElementSnapshot = { tag: 'body', text: '', classes: [], styles: {} }

const EXTRA_KEYS = [
  'shapes',
  'thread',
  'resolved',
  'resolvedAt',
  'resolvedBy',
  'resolvedNote',
  'createdBy',
  'revision',
  'image',
  'anchorRect',
  'anchorKind',
] as const

// ---- validation / normalization -------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isPoint(value: unknown): value is Point {
  return isRecord(value) && isFiniteNumber(value['x']) && isFiniteNumber(value['y'])
}

function isRect(value: unknown): value is Rect {
  return (
    isRecord(value) &&
    isFiniteNumber(value['x']) &&
    isFiniteNumber(value['y']) &&
    isFiniteNumber(value['w']) &&
    isFiniteNumber(value['h'])
  )
}

function isAuthor(value: unknown): value is ReviewAuthor {
  return value === 'user' || value === 'agent'
}

function isShape(value: unknown): value is ReviewShape {
  if (!isRecord(value)) return false
  if (value['color'] !== undefined && !(typeof value['color'] === 'string' && value['color'].length <= 60)) return false
  switch (value['kind']) {
    case 'box':
      return isRect(value['rect'])
    case 'arrow':
      return isPoint(value['from']) && isPoint(value['to'])
    case 'freehand': {
      const points = value['points']
      return Array.isArray(points) && points.length <= 500 && points.every(isPoint)
    }
    default:
      return false
  }
}

function normalizeShape(shape: ReviewShape): ReviewShape {
  switch (shape.kind) {
    case 'box':
      return {
        ...shape,
        rect: {
          x: Math.round(shape.rect.x),
          y: Math.round(shape.rect.y),
          w: Math.round(Math.abs(shape.rect.w)),
          h: Math.round(Math.abs(shape.rect.h)),
        },
      }
    case 'arrow':
      return {
        ...shape,
        from: { x: Math.round(shape.from.x), y: Math.round(shape.from.y) },
        to: { x: Math.round(shape.to.x), y: Math.round(shape.to.y) },
      }
    case 'freehand':
      return {
        ...shape,
        points: shape.points.slice(0, 500).map((point) => ({ x: Math.round(point.x), y: Math.round(point.y) })),
      }
  }
}

function isReply(value: unknown): value is ReviewReply {
  return (
    isRecord(value) &&
    typeof value['id'] === 'string' &&
    value['id'].length > 0 &&
    isAuthor(value['author']) &&
    typeof value['text'] === 'string' &&
    isFiniteNumber(value['createdAt'])
  )
}

/**
 * Keep only valid review extras on a stored comment. Invalid extras are
 * dropped rather than rejecting the whole comment, so an older or damaged
 * thread can never lose the user's note. Plain 0.4.0 comments pass through
 * unchanged.
 */
export function sanitizeCommentExtras<T extends DesignComment>(value: T): T {
  const record = value as unknown as Record<string, unknown>
  const touched = EXTRA_KEYS.some((key) => Object.hasOwn(record, key))
  if (!touched) return value

  const clean: Record<string, unknown> = { ...record }
  for (const key of EXTRA_KEYS) delete clean[key]

  const shapes = Array.isArray(record['shapes'])
    ? (record['shapes'] as unknown[]).filter(isShape).slice(0, MAX_SHAPES).map(normalizeShape)
    : []
  if (shapes.length > 0) clean['shapes'] = shapes
  const thread = Array.isArray(record['thread'])
    ? (record['thread'] as unknown[]).filter(isReply).slice(-MAX_REVIEW_THREAD)
    : []
  if (thread.length > 0) clean['thread'] = thread
  if (typeof record['resolved'] === 'boolean') clean['resolved'] = record['resolved']
  if (isFiniteNumber(record['resolvedAt'])) clean['resolvedAt'] = record['resolvedAt']
  if (isAuthor(record['resolvedBy'])) clean['resolvedBy'] = record['resolvedBy']
  if (typeof record['resolvedNote'] === 'string' && record['resolvedNote'].length > 0) clean['resolvedNote'] = record['resolvedNote'].slice(0, 2_000)
  if (isAuthor(record['createdBy'])) clean['createdBy'] = record['createdBy']
  if (typeof record['revision'] === 'string' && record['revision'].length > 0) clean['revision'] = record['revision'].slice(0, 200)
  if (typeof record['image'] === 'string' && record['image'].length > 0) clean['image'] = record['image'].slice(0, 4_000)
  if (isRect(record['anchorRect'])) {
    clean['anchorRect'] = {
      x: Math.round(record['anchorRect'].x),
      y: Math.round(record['anchorRect'].y),
      w: Math.round(Math.abs(record['anchorRect'].w)),
      h: Math.round(Math.abs(record['anchorRect'].h)),
    }
  }
  if (record['anchorKind'] === 'element' || record['anchorKind'] === 'viewport') clean['anchorKind'] = record['anchorKind']
  return clean as T
}

// ---- ids -------------------------------------------------------------------

/** Fresh comment/draft id; short, timestamp-prefixed and browser-unique. */
export function newCommentId(): string {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

export function newReplyId(): string {
  return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

// ---- signatures / ordering -------------------------------------------------

/**
 * Content signature used to decide whether the browser and host agree.
 * Client-only evidence geometry (`anchorRect`/`anchorKind`) is excluded so a
 * host that drops unknown fields cannot cause an endless sync loop.
 */
export function signatureOf(comments: readonly ReviewComment[]): string {
  return JSON.stringify(
    comments.map((comment) => [
      comment.id,
      comment.selector,
      comment.snapshot,
      comment.note,
      comment.createdAt,
      comment.view,
      comment.interaction,
      comment.shapes,
      comment.resolved === true,
      comment.resolvedAt,
      comment.resolvedBy,
      comment.resolvedNote,
      (comment.thread ?? []).map((reply) => [reply.id, reply.author, reply.text, reply.createdAt]),
      comment.revision,
      comment.image,
      comment.createdBy,
    ]),
  )
}

function compareComments(left: ReviewComment, right: ReviewComment): number {
  return left.createdAt - right.createdAt || left.id.localeCompare(right.id)
}

/** Combine two reply lists by id; local-only (offline) replies survive a merge. */
export function unionReplies(
  remote: readonly ReviewReply[] | undefined,
  local: readonly ReviewReply[] | undefined,
): ReviewReply[] {
  const byId = new Map<string, ReviewReply>()
  for (const reply of remote ?? []) byId.set(reply.id, reply)
  for (const reply of local ?? []) {
    const existing = byId.get(reply.id)
    // Prefer the host copy for a shared id; add replies only the local side has.
    if (!existing) byId.set(reply.id, reply)
  }
  return [...byId.values()]
    // Stable sort by time: replies written in the same millisecond keep their
    // insertion order (host replies first, then local-only replies).
    .sort((left, right) => left.createdAt - right.createdAt)
    .slice(-MAX_REVIEW_THREAD)
}

/** Per-id local resolution overrides for offline resolve/reopen actions. */
export type ResolutionOverrides = ReadonlyMap<string, Partial<ReviewComment>>

function applyOverrides(comment: EditableReviewComment, overrides: ResolutionOverrides | undefined): EditableReviewComment {
  if (!overrides) return comment
  const override = overrides.get(comment.id)
  if (!override) return comment
  const next: Record<string, unknown> = { ...comment }
  for (const [key, value] of Object.entries(override)) {
    if (value === undefined) delete next[key]
    else next[key] = value
  }
  return next as unknown as EditableReviewComment
}

export interface MergeOptions {
  /** Locally deleted ids that must not be resurrected by a poll. */
  readonly tombstones?: ReadonlySet<string>
  /** Offline resolve/reopen results that have not reached the host yet. */
  readonly overrides?: ResolutionOverrides
}

/**
 * Merge the host's state into the local list.
 *
 * - Comments only the local side knows (unsynced edits, offline work) survive.
 * - Comments only the host knows (another browser, restored state) are added.
 * - For shared comments, the user's editable content (note, selector, shapes,
 *   view, interaction, anchor rect) stays local while host-managed fields
 *   (thread, resolved state, image, revision, author) come from the host.
 * - Thread replies are unioned so an offline reply is never dropped.
 * - Tombstoned ids stay deleted; pending resolution overrides win locally.
 */
export function mergeReviewComments(
  local: readonly ReviewComment[],
  remote: readonly ReviewComment[],
  options: MergeOptions = {},
): EditableReviewComment[] {
  const tombstones = options.tombstones ?? new Set<string>()
  const overrides = options.overrides
  const remoteById = new Map(remote.filter((comment) => !tombstones.has(comment.id)).map((comment) => [comment.id, comment]))
  const merged = new Map<string, EditableReviewComment>()

  for (const comment of local) {
    if (tombstones.has(comment.id)) continue
    const remoteComment = remoteById.get(comment.id)
    merged.set(comment.id, remoteComment ? mergeShared(comment as EditableReviewComment, remoteComment, overrides) : applyOverrides(comment as EditableReviewComment, overrides))
  }
  for (const comment of remote) {
    if (tombstones.has(comment.id) || merged.has(comment.id)) continue
    merged.set(comment.id, applyOverrides(comment as EditableReviewComment, overrides))
  }
  return [...merged.values()].sort(compareComments)
}

function mergeShared(
  local: EditableReviewComment,
  remote: EditableReviewComment,
  overrides: ResolutionOverrides | undefined,
): EditableReviewComment {
  const merged: EditableReviewComment = {
    ...remote,
    id: local.id,
    kind: local.kind,
    selector: local.selector,
    snapshot: local.snapshot,
    note: local.note,
    createdAt: local.createdAt,
    ...(local.view !== undefined ? { view: local.view } : remote.view !== undefined ? { view: remote.view } : {}),
    ...(local.interaction !== undefined
      ? { interaction: local.interaction }
      : remote.interaction !== undefined
        ? { interaction: remote.interaction }
        : {}),
    ...(local.shapes !== undefined ? { shapes: local.shapes } : remote.shapes !== undefined ? { shapes: remote.shapes } : {}),
    ...(local.anchorRect !== undefined
      ? { anchorRect: local.anchorRect }
      : remote.anchorRect !== undefined
        ? { anchorRect: remote.anchorRect }
        : {}),
    ...(local.anchorKind !== undefined
      ? { anchorKind: local.anchorKind }
      : remote.anchorKind !== undefined
        ? { anchorKind: remote.anchorKind }
        : {}),
    thread: unionReplies(remote.thread, local.thread),
  }
  return applyOverrides(merged, overrides)
}

/** The payload sent to `sync`, merging remote-only comments back in. */
export function mergeForSync(
  local: readonly ReviewComment[],
  remote: readonly ReviewComment[],
  options: MergeOptions = {},
): EditableReviewComment[] {
  return mergeReviewComments(local, remote, options)
}

// ---- local mutations -------------------------------------------------------

/** Append one reply locally (offline fallback and tests). */
export function applyLocalReply(
  comments: ReviewCommentList,
  commentId: string,
  text: string,
  author: ReviewAuthor = 'user',
  now = Date.now(),
): EditableReviewComment[] {
  const body = text.trim()
  if (!body) return [...comments]
  const reply: ReviewReply = { id: newReplyId(), author, text: body, createdAt: now }
  return comments.map((comment) =>
    comment.id === commentId
      ? { ...(comment as EditableReviewComment), thread: unionReplies(comment.thread, [reply]) }
      : (comment as EditableReviewComment),
  )
}

export interface LocalResolutionOptions {
  readonly note?: string
  readonly reopen?: boolean
  readonly by?: ReviewAuthor
  readonly now?: number
}

/**
 * Resolve or reopen comments locally. A reopen with a note appends the note as
 * a user reply (the host clears `resolvedNote` on reopen, so the thread is the
 * durable place for it).
 */
export function applyLocalResolution(
  comments: ReviewCommentList,
  ids: readonly string[],
  options: LocalResolutionOptions = {},
): EditableReviewComment[] {
  const selected = new Set(ids)
  const now = options.now ?? Date.now()
  const reopen = options.reopen === true
  const by = options.by ?? 'user'
  const note = options.note?.trim()
  return comments.map((comment) => {
    if (!selected.has(comment.id)) return comment as EditableReviewComment
    if (reopen) {
      const {
        resolved: _resolved,
        resolvedAt: _resolvedAt,
        resolvedBy: _resolvedBy,
        resolvedNote: _resolvedNote,
        ...rest
      } = comment as EditableReviewComment
      const reopened: EditableReviewComment = { ...rest, resolved: false }
      if (!note) return reopened
      const reply: ReviewReply = { id: newReplyId(), author: by, text: note, createdAt: now }
      // Append explicitly so the reopen note is always the newest reply even
      // when it shares a millisecond with an earlier reply.
      return { ...reopened, thread: [...(reopened.thread ?? []), reply].slice(-MAX_REVIEW_THREAD) }
    }
    return {
      ...(comment as EditableReviewComment),
      resolved: true,
      resolvedAt: now,
      resolvedBy: by,
      ...(note ? { resolvedNote: note } : {}),
    }
  })
}

/** The override record kept for an offline resolution until the host accepts it. */
export function localResolutionOverride(
  options: LocalResolutionOptions = {},
): Partial<ReviewComment> {
  const now = options.now ?? Date.now()
  const note = options.note?.trim()
  if (options.reopen === true) return { resolved: false, resolvedAt: undefined, resolvedBy: undefined, resolvedNote: undefined }
  return {
    resolved: true,
    resolvedAt: now,
    resolvedBy: options.by ?? 'user',
    ...(note ? { resolvedNote: note } : {}),
  }
}

// ---- agent notes -----------------------------------------------------------

export function mergeAgentNotes(
  local: readonly ReviewAgentNote[],
  remote: readonly ReviewAgentNote[],
  max = 80,
): ReviewAgentNote[] {
  const byId = new Map<string, ReviewAgentNote>()
  for (const note of local) byId.set(note.id, note)
  for (const note of remote) byId.set(note.id, note)
  return [...byId.values()].sort((left, right) => left.createdAt - right.createdAt || left.id.localeCompare(right.id)).slice(-max)
}

/** Latest agent note, preferring the current revision; falls back to the newest note. */
export function latestAgentNote(
  notes: readonly ReviewAgentNote[] | undefined,
  revision?: string,
): { readonly note: ReviewAgentNote; readonly matchesRevision: boolean } | undefined {
  if (!notes || notes.length === 0) return undefined
  const sorted = [...notes].sort((left, right) => right.createdAt - left.createdAt || right.id.localeCompare(left.id))
  const match = revision === undefined ? sorted[0] : sorted.find((note) => note.revision === revision)
  if (match) return { note: match, matchesRevision: revision === undefined || match.revision === revision }
  const fallback = sorted[0]
  return fallback ? { note: fallback, matchesRevision: false } : undefined
}

// ---- review status ---------------------------------------------------------

export type ReviewStateKind = 'empty' | 'drafting' | 'in-review' | 'resolved' | 'agent-waiting'

export interface ReviewStatus {
  readonly kind: ReviewStateKind
  readonly key: string
  readonly open: number
  readonly resolved: number
  readonly total: number
  readonly drafts: number
  readonly listening: boolean
}

export interface ReviewStatusInput {
  readonly comments: readonly ReviewComment[]
  readonly drafts?: number
  readonly listening?: boolean
}

/** Summarize where the review stands for the compact header pill. */
export function reviewStatusOf(input: ReviewStatusInput): ReviewStatus {
  const drafts = input.drafts ?? 0
  const listening = input.listening === true
  let resolved = 0
  let open = 0
  for (const comment of input.comments) {
    if (comment.resolved === true) resolved += 1
    else open += 1
  }
  const total = input.comments.length
  let kind: ReviewStateKind
  if (listening) kind = 'agent-waiting'
  else if (drafts > 0) kind = 'drafting'
  else if (total === 0) kind = 'empty'
  else if (open === 0) kind = 'resolved'
  else kind = 'in-review'
  return { kind, key: `review.state.${kind === 'in-review' ? 'inReview' : kind === 'agent-waiting' ? 'agentWaiting' : kind}`, open, resolved, total, drafts, listening }
}

// ---- version diff / restore -------------------------------------------------

export interface ReviewDiff {
  /** Comments present in the current revision but not in the older one. */
  readonly added: readonly ReviewComment[]
  /** Open comments from the older revision that are not in the current one. */
  readonly removed: readonly ReviewComment[]
  /** Comments resolved since the older revision. */
  readonly resolved: readonly ReviewComment[]
  /** Comments reopened since the older revision. */
  readonly reopened: readonly ReviewComment[]
  /** Comments that gained thread replies since the older revision. */
  readonly replied: readonly { readonly comment: ReviewComment; readonly replies: number }[]
  /** Comments whose note text changed since the older revision. */
  readonly edited: readonly ReviewComment[]
  /** Agent notes written since the older revision. */
  readonly notes: readonly ReviewAgentNote[]
  /** True when the two snapshots carry no changes at all. */
  readonly empty: boolean
}

type ReviewSnapshot = Pick<ReviewState, 'comments' | 'agentNotes'>

/**
 * Compare a version's snapshot with the current one. Comments are matched by
 * id first (a restored comment keeps a new id, so selector/text matching is the
 * fallback) so reopened/cloned comments still produce meaningful transitions.
 */
export function diffReviews(base: ReviewSnapshot, current: ReviewSnapshot): ReviewDiff {
  const currentById = new Map(current.comments.map((comment) => [comment.id, comment]))
  const used = new Set<string>()
  const pairs: [ReviewComment, ReviewComment][] = []
  const removed: ReviewComment[] = []

  for (const comment of base.comments) {
    const match = currentById.get(comment.id)
    if (match) {
      pairs.push([comment, match])
      used.add(match.id)
    }
  }
  for (const comment of base.comments) {
    if (pairs.some(([left]) => left.id === comment.id)) continue
    const candidates = current.comments.filter((candidate) => !used.has(candidate.id))
    const match =
      candidates.find((candidate) => candidate.selector === comment.selector && candidate.snapshot.text === comment.snapshot.text) ??
      candidates.find((candidate) => candidate.selector === comment.selector && candidate.note === comment.note)
    if (match) {
      pairs.push([comment, match])
      used.add(match.id)
    } else if (comment.resolved !== true) {
      // Resolved comments from an older revision are history, not open work
      // that is missing from the current revision.
      removed.push(comment)
    }
  }

  const added = current.comments.filter((comment) => !used.has(comment.id))
  const resolved: ReviewComment[] = []
  const reopened: ReviewComment[] = []
  const replied: { comment: ReviewComment; replies: number }[] = []
  const edited: ReviewComment[] = []
  for (const [before, after] of pairs) {
    if (before.resolved !== true && after.resolved === true) resolved.push(after)
    if (before.resolved === true && after.resolved !== true) reopened.push(after)
    const delta = (after.thread?.length ?? 0) - (before.thread?.length ?? 0)
    if (delta > 0) replied.push({ comment: after, replies: delta })
    if (before.note.trim() !== after.note.trim()) edited.push(after)
  }
  const baseNotes = new Set(base.agentNotes.map((note) => note.id))
  const notes = current.agentNotes.filter((note) => !baseNotes.has(note.id))
  const empty =
    added.length === 0 &&
    removed.length === 0 &&
    resolved.length === 0 &&
    reopened.length === 0 &&
    replied.length === 0 &&
    edited.length === 0 &&
    notes.length === 0
  return { added, removed, resolved, reopened, replied, edited, notes, empty }
}

export interface RestoreResult {
  readonly comments: EditableReviewComment[]
  readonly restored: number
}

/**
 * Bring an older revision's open comments into the current revision. Comments
 * already present (same id, or same selector + element text + note) are skipped
 * so repeated restores are idempotent.
 */
export function restoreVersionComments(
  current: ReviewCommentList,
  older: readonly ReviewComment[],
  revision: string,
  max = MAX_REVIEW_COMMENTS,
): RestoreResult {
  if (current.length >= max || older.length === 0) return { comments: [...current], restored: 0 }
  const ids = new Set(current.map((comment) => comment.id))
  const keys = new Set(
    current.map((comment) => `${comment.selector}\u0000${comment.snapshot.text}\u0000${comment.note.trim()}`),
  )
  const next = [...current]
  let restored = 0
  for (const comment of older) {
    if (next.length >= max) break
    if (comment.resolved === true) continue
    if (ids.has(comment.id)) continue
    const key = `${comment.selector}\u0000${comment.snapshot.text}\u0000${comment.note.trim()}`
    if (keys.has(key)) continue
    const {
      resolved: _resolved,
      resolvedAt: _resolvedAt,
      resolvedBy: _resolvedBy,
      resolvedNote: _resolvedNote,
      ...rest
    } = comment as EditableReviewComment
    next.push({ ...rest, id: newCommentId(), revision, resolved: false })
    ids.add(comment.id)
    keys.add(key)
    restored += 1
  }
  return { comments: next.sort(compareComments), restored }
}

/** Open-comment count helpers used by headers and surfaces. */
export function countOpen(comments: readonly ReviewComment[]): number {
  let open = 0
  for (const comment of comments) if (comment.resolved !== true) open += 1
  return open
}

export function countResolved(comments: readonly ReviewComment[]): number {
  return comments.length - countOpen(comments)
}

/** Whether a stored comment has any drawn evidence (shapes or an element box). */
export function hasEvidence(comment: { readonly shapes?: readonly ReviewShape[]; readonly anchorRect?: Rect }): boolean {
  return (comment.shapes?.length ?? 0) > 0 || comment.anchorRect !== undefined
}

/** Shapes on a comment, guaranteed drawable, for overlays and evidence. */
export function evidenceShapesOf(comment: Pick<ReviewComment, 'shapes'>): readonly ReviewShape[] {
  return (comment.shapes ?? []).filter(isDrawableShape)
}
