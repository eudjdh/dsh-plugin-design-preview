/**
 * The Codex-style review loop for one design: threaded comments, the agent's
 * notes, version history, presence and the snapshot needed to locate a comment
 * later. Shared by the Host service (tools/commands), the browser UI and the
 * frame bridge; no module here may import DSH or React.
 */
import type { ColorScheme, CommentInteraction, DesignComment, DeviceId, Rect } from './types.ts'
import { MAX_COMMENTS } from './constants.ts'

export type ReviewAuthor = 'user' | 'agent'

export interface Point {
  readonly x: number
  readonly y: number
}

/** A drawn annotation, stored relative to the preview viewport's CSS pixels. */
export type ReviewShape =
  | { readonly kind: 'box'; readonly rect: Rect; readonly color?: string }
  | { readonly kind: 'arrow'; readonly from: Point; readonly to: Point; readonly color?: string }
  | { readonly kind: 'freehand'; readonly points: readonly Point[]; readonly color?: string }

export interface ReviewReply {
  readonly id: string
  readonly author: ReviewAuthor
  readonly text: string
  readonly createdAt: number
}

/** A comment with its thread, resolution and optional drawn evidence. */
export interface ReviewComment extends DesignComment {
  /** Drawn boxes/arrows/freehand, relative to the captured viewport. */
  readonly shapes?: readonly ReviewShape[]
  readonly thread?: readonly ReviewReply[]
  readonly resolved?: boolean
  readonly resolvedAt?: number
  readonly resolvedBy?: ReviewAuthor
  readonly resolvedNote?: string
  readonly createdBy?: ReviewAuthor
  /** Content revision this comment was written against. */
  readonly revision?: string
  /** Host attachment id of the rendered annotation image, when one exists. */
  readonly image?: string
}

/** An agent-written note attached to one revision, optionally resolving comments. */
export interface ReviewAgentNote {
  readonly id: string
  readonly text: string
  readonly createdAt: number
  readonly revision: string
  readonly resolvedCommentIds?: readonly string[]
}

export interface ReviewPresence {
  readonly viewers: number
  readonly visible: boolean
  readonly drafts: number
  readonly revision?: string
  readonly updatedAt: number
}

export interface ReviewVersion {
  readonly revision: string
  readonly version: number
  readonly designPath: string
  readonly createdAt: number
  readonly commentCount: number
  readonly resolvedCount: number
}

/** Everything the host knows about one revision of one design. */
export interface ReviewState {
  readonly designPath: string
  readonly revision: string
  readonly version: number
  readonly comments: readonly ReviewComment[]
  readonly agentNotes: readonly ReviewAgentNote[]
  readonly versions: readonly ReviewVersion[]
  readonly presence?: ReviewPresence
  /** True while an agent tool is waiting for new comments. */
  readonly listening?: boolean
  readonly updatedAt: number
}

/** The browser's per-revision write: its comments and (optionally) presence. */
export interface ReviewSync {
  readonly designPath: string
  readonly revision: string
  readonly comments: readonly ReviewComment[]
}

/** One request, serialized into the `design-preview` session command or a tool. */
export type ReviewRequest =
  | { readonly action: 'state'; readonly designPath: string; readonly revision?: string }
  | { readonly action: 'sync'; readonly designPath: string; readonly revision: string; readonly comments: readonly ReviewComment[] }
  | { readonly action: 'thread'; readonly designPath: string; readonly revision: string; readonly commentId: string; readonly text: string }
  | {
      readonly action: 'resolve'
      readonly designPath: string
      readonly revision: string
      readonly commentIds: readonly string[]
      readonly note?: string
      readonly reopen?: boolean
    }
  | {
      readonly action: 'note'
      readonly designPath: string
      readonly revision: string
      readonly text: string
      readonly resolvedCommentIds?: readonly string[]
    }
  | { readonly action: 'presence'; readonly designPath: string; readonly revision?: string; readonly viewers: number; readonly visible: boolean; readonly drafts: number }
  | { readonly action: 'versions'; readonly designPath: string }
  | { readonly action: 'wait'; readonly designPath: string; readonly revision?: string; readonly afterCommentId?: string; readonly timeoutMs?: number }

export interface ReviewResponse {
  readonly ok: boolean
  readonly state?: ReviewState
  readonly versions?: readonly ReviewVersion[]
  /** Server/agent written replies and notes not yet echoed in `state`. */
  readonly comments?: readonly ReviewComment[]
  readonly error?: string
}

/** Maximum comments/threads each payload may carry. */
export const MAX_REVIEW_COMMENTS = MAX_COMMENTS
export const MAX_REVIEW_THREAD = 40

/** The agent tool's actions, exposed through one `design_preview` tool. */
export type AgentReviewAction = 'read' | 'wait' | 'resolve' | 'reply' | 'note' | 'versions'

export const AGENT_REVIEW_ACTIONS: readonly AgentReviewAction[] = ['read', 'wait', 'resolve', 'reply', 'note', 'versions']

/** Keep a comment's shapes bounded and finite before persisting them. */
export function sanitizeReviewComment(value: ReviewComment): ReviewComment {
  const shapes = Array.isArray(value.shapes) ? value.shapes.slice(0, 40).filter(isReviewShape) : undefined
  const thread = Array.isArray(value.thread) ? value.thread.slice(-MAX_REVIEW_THREAD) : undefined
  return {
    ...value,
    ...(shapes === undefined || shapes.length === 0 ? {} : { shapes }),
    ...(thread === undefined || thread.length === 0 ? {} : { thread }),
  }
}

function isReviewShape(value: unknown): value is ReviewShape {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  if (record['kind'] === 'box') {
    const rect = record['rect'] as Partial<Rect> | undefined
    return (
      typeof rect === 'object' &&
      rect !== null &&
      typeof rect.x === 'number' &&
      typeof rect.y === 'number' &&
      typeof rect.w === 'number' &&
      typeof rect.h === 'number'
    )
  }
  if (record['kind'] === 'arrow') {
    return isPoint(record['from']) && isPoint(record['to'])
  }
  if (record['kind'] === 'freehand') {
    const points = record['points']
    return Array.isArray(points) && points.length <= 500 && points.every(isPoint)
  }
  return false
}

function isPoint(value: unknown): value is Point {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return typeof record['x'] === 'number' && typeof record['y'] === 'number'
}

/** The frame view a comment was written in; used to restore it on locate. */
export interface ReviewTarget {
  readonly view?: {
    readonly device: DeviceId
    readonly width: number
    readonly height: number
    readonly scale: number
    readonly fit: boolean
    readonly scheme: ColorScheme
    readonly variant?: string
  }
  readonly interaction?: CommentInteraction
}
