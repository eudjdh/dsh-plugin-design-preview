/**
 * Review UI tests: pure review model/annotation/evidence/keyboard helpers, the
 * command transport and sync controller (host fallback semantics), the review
 * components and one hook integration over a fake `design-preview` host.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createElement } from 'react'
import type { ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'

import { translate } from '../src/client/i18n.ts'
import { buildFeedback } from '../src/client/feedback.ts'
import { commentsSnapshot, loadComments, setCommentsStore } from '../src/client/comments.ts'
import { useComments } from '../src/client/hooks/useUiState.ts'
import { useReviewSync } from '../src/client/hooks/useReviewSync.ts'
import {
  applyLocalReply,
  applyLocalResolution,
  diffReviews,
  latestAgentNote,
  localResolutionOverride,
  mergeAgentNotes,
  mergeForSync,
  mergeReviewComments,
  restoreVersionComments,
  reviewStatusOf,
  sanitizeCommentExtras,
  signatureOf,
  unionReplies,
} from '../src/client/review-model.ts'
import type { EditableReviewComment } from '../src/client/review-model.ts'
import {
  SHAPE_COLOR,
  appendShape,
  clampShape,
  describeShapes,
  isDrawableShape,
  makeArrow,
  makeBox,
  makeFreehand,
  pointFromClient,
  sameView,
  viewportOf,
} from '../src/client/annotation.ts'
import { shortcutAction } from '../src/client/keyboard.ts'
import {
  buildAnnotatedSvg,
  downloadSvgEvidence,
  evidenceFileStem,
  renderAnnotatedPng,
  svgDataUrl,
  xmlEscape,
} from '../src/client/evidence.ts'
import { createReviewTransport, parseReviewResponseText, reviewCommandLine } from '../src/client/review-client.ts'
import type { ReviewTransport } from '../src/client/review-client.ts'
import { EMPTY_REMOTE_INFO, ReviewSyncController } from '../src/client/review-sync.ts'
import type { ReviewRemoteInfo, ReviewSyncCallbacks, SyncStatus } from '../src/client/review-sync.ts'
import type {
  ReviewAgentNote,
  ReviewComment,
  ReviewReply,
  ReviewRequest,
  ReviewResponse,
  ReviewState,
  ReviewVersion,
} from '../src/shared/review.ts'
import type { DesignContext } from '../src/client/platform.ts'

import { AgentNotesSurface } from '../src/client/components/AgentNotesSurface.tsx'
import { AnnotationDock } from '../src/client/components/AnnotationDock.tsx'
import { AnnotationOverlay } from '../src/client/components/AnnotationOverlay.tsx'
import { CommentCard } from '../src/client/components/CommentCard.tsx'
import { CommentSheet } from '../src/client/components/CommentSheet.tsx'
import type { CommentSheetProps } from '../src/client/components/CommentSheet.tsx'
import { DraftCard } from '../src/client/components/DraftCard.tsx'
import { EvidencePreview, evidenceDocumentFor } from '../src/client/components/EvidencePreview.tsx'
import { ReviewHeader } from '../src/client/components/ReviewHeader.tsx'
import type { ReviewHeaderProps } from '../src/client/components/ReviewHeader.tsx'
import { ReviewPanel } from '../src/client/components/ReviewPanel.tsx'
import { Toolbar } from '../src/client/components/Toolbar.tsx'
import { VersionsSurface } from '../src/client/components/VersionsSurface.tsx'
import type { VersionsSurfaceProps } from '../src/client/components/VersionsSurface.tsx'

const t = (key: string, params?: Record<string, unknown>): string => translate('en', key, params)

// ---- fixtures --------------------------------------------------------------

function comment(overrides: Partial<EditableReviewComment> = {}): EditableReviewComment {
  return {
    id: 'c1',
    kind: 'element',
    selector: '#save',
    snapshot: { tag: 'button', text: 'Save', classes: ['primary'], styles: { color: 'red' } },
    note: 'Make it bigger',
    createdAt: 1_000,
    view: { device: 'desktop', width: 1280, height: 800, scale: 1, fit: true, scheme: 'light' },
    createdBy: 'user',
    ...overrides,
  }
}

function reply(overrides: Partial<ReviewReply> = {}): ReviewReply {
  return { id: 'r1', author: 'agent', text: 'Done in v2', createdAt: 2_000, ...overrides }
}

function note(overrides: Partial<ReviewAgentNote> = {}): ReviewAgentNote {
  return { id: 'n1', text: 'I fixed the button.', createdAt: 3_000, revision: 'r1', ...overrides }
}

function state(overrides: Partial<ReviewState> = {}): ReviewState {
  return {
    designPath: 'designs/a.design.html',
    revision: 'r1',
    version: 1,
    comments: [],
    agentNotes: [],
    versions: [],
    updatedAt: 10_000,
    ...overrides,
  }
}

function version(overrides: Partial<ReviewVersion> = {}): ReviewVersion {
  return {
    revision: 'r1',
    version: 1,
    designPath: 'designs/a.design.html',
    createdAt: 1_000,
    commentCount: 1,
    resolvedCount: 0,
    ...overrides,
  }
}

// ---- DOM helpers -----------------------------------------------------------

const mounted: { root: Root; container: HTMLDivElement }[] = []

function mount(element: ReactElement): { container: HTMLDivElement; rerender: (next: ReactElement) => void } {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => {
    root.render(element)
  })
  mounted.push({ root, container })
  return {
    container,
    rerender(next: ReactElement) {
      act(() => root.render(next))
    },
  }
}

function buttonByLabel(container: ParentNode, label: string): HTMLButtonElement {
  const button = [...container.querySelectorAll('button')].find((el) => el.getAttribute('aria-label') === label)
  if (!button) throw new Error(`button not found by label: ${label}`)
  return button as HTMLButtonElement
}

function buttonByText(container: ParentNode, text: string): HTMLButtonElement {
  const button = [...container.querySelectorAll('button')].find((el) => (el.textContent ?? '').includes(text))
  if (!button) throw new Error(`button not found by text: ${text}`)
  return button as HTMLButtonElement
}

function click(element: Element): void {
  act(() => {
    ;(element as HTMLElement).click()
  })
}

function typeInto(element: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
  act(() => {
    setter?.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function flush(waitMs = 8): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, waitMs))
  })
}

async function waitFor(check: () => boolean, timeoutMs = 1_500): Promise<void> {
  const started = Date.now()
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error('waitFor timed out')
    await flush(5)
  }
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  window.localStorage.clear()
})

afterEach(() => {
  for (const { root, container } of mounted.splice(0)) {
    act(() => root.unmount())
    container.remove()
  }
  for (const controller of controllers.splice(0)) controller.stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const controllers: ReviewSyncController[] = []

// ---- fake host / transport -------------------------------------------------

class FakeTransport implements ReviewTransport {
  readonly available = true
  requests: ReviewRequest[] = []
  state: ReviewState
  versionStates: Record<string, ReviewState> = {}
  fail = false

  constructor(initial: ReviewState) {
    this.state = initial
  }

  async request(req: ReviewRequest): Promise<ReviewResponse> {
    this.requests.push(req)
    if (this.fail) return { ok: false, error: 'offline' }
    switch (req.action) {
      case 'state': {
        if (req.revision !== undefined && this.versionStates[req.revision] !== undefined) {
          return { ok: true, state: this.versionStates[req.revision]! }
        }
        if (req.revision !== undefined && req.revision !== this.state.revision) {
          return { ok: true, state: { ...this.state, revision: req.revision, comments: [], agentNotes: [] } }
        }
        return { ok: true, state: this.state }
      }
      case 'versions':
        return { ok: true, versions: this.state.versions }
      case 'sync':
        this.state = { ...this.state, revision: req.revision, comments: req.comments, updatedAt: this.state.updatedAt + 1 }
        return { ok: true, state: this.state }
      case 'thread': {
        const entry: ReviewReply = { id: `r${this.state.updatedAt + 1}`, author: 'user', text: req.text, createdAt: 5_000 }
        this.state = {
          ...this.state,
          updatedAt: this.state.updatedAt + 1,
          comments: this.state.comments.map((item) =>
            item.id === req.commentId ? { ...item, thread: [...(item.thread ?? []), entry] } : item,
          ),
        }
        return { ok: true, state: this.state }
      }
      case 'resolve': {
        const at = 6_000
        this.state = {
          ...this.state,
          updatedAt: this.state.updatedAt + 1,
          comments: this.state.comments.map((item) => {
            if (!req.commentIds.includes(item.id)) return item
            if (req.reopen === true) {
              const { resolved: _r, resolvedAt: _a, resolvedBy: _b, resolvedNote: _n, ...rest } = item
              return { ...rest, resolved: false }
            }
            return {
              ...item,
              resolved: true,
              resolvedAt: at,
              resolvedBy: 'user',
              ...(req.note === undefined ? {} : { resolvedNote: req.note }),
            }
          }),
        }
        return { ok: true, state: this.state }
      }
      case 'presence':
        this.state = {
          ...this.state,
          updatedAt: this.state.updatedAt + 1,
          presence: { viewers: req.viewers, visible: req.visible, drafts: req.drafts, revision: req.revision, updatedAt: 7_000 },
        }
        return { ok: true, state: this.state }
      case 'note':
        return { ok: true, state: this.state }
      case 'wait':
        return { ok: true, state: this.state }
    }
  }
}

function memoryCallbacks(initial: readonly ReviewComment[] = []): {
  callbacks: ReviewSyncCallbacks
  get: () => readonly ReviewComment[]
  set: (next: readonly ReviewComment[]) => void
  remotes: ReviewRemoteInfo[]
  statuses: { status: SyncStatus; error?: string }[]
} {
  let current: readonly ReviewComment[] = initial
  const remotes: ReviewRemoteInfo[] = []
  const statuses: { status: SyncStatus; error?: string }[] = []
  return {
    callbacks: {
      getComments: () => current,
      setComments: (next) => {
        current = next
      },
      onRemote: (info) => remotes.push(info),
      onStatus: (status, error) => statuses.push({ status, ...(error === undefined ? {} : { error }) }),
    },
    get: () => current,
    set: (next) => {
      current = next
    },
    remotes,
    statuses,
  }
}

function makeController(
  transport: ReviewTransport | undefined,
  local: readonly ReviewComment[],
  options: { polling?: boolean; pollMs?: number; syncDelayMs?: number; presenceDelayMs?: number } = {},
): { controller: ReviewSyncController; mem: ReturnType<typeof memoryCallbacks>; transport: FakeTransport | undefined } {
  const mem = memoryCallbacks(local)
  const controller = new ReviewSyncController({
    transport,
    designPath: 'designs/a.design.html',
    revision: 'r1',
    callbacks: mem.callbacks,
    polling: options.polling ?? true,
    pollMs: options.pollMs ?? 60_000,
    syncDelayMs: options.syncDelayMs ?? 1,
    presenceDelayMs: options.presenceDelayMs ?? 1,
  })
  controllers.push(controller)
  return { controller, mem, transport: transport as FakeTransport | undefined }
}

// ============================================================================
// Review model
// ============================================================================

describe('review model: merging and local mutations', () => {
  it('keeps local editable fields and takes host threads/resolutions for shared comments', () => {
    const local = [
      comment({ id: 'c1', note: 'local note', shapes: [{ kind: 'box', rect: { x: 1, y: 2, w: 30, h: 40 } }], anchorRect: { x: 1, y: 2, w: 30, h: 40 }, anchorKind: 'element' }),
      comment({ id: 'local-only', note: 'unsynced' }),
    ]
    const remote = [
      comment({ id: 'c1', note: 'stale host note', thread: [reply()], resolved: true, resolvedAt: 9, resolvedBy: 'agent', resolvedNote: 'fixed' }),
      comment({ id: 'remote-only', note: 'from another tab', createdAt: 500 }),
    ]
    const merged = mergeReviewComments(local, remote)
    expect(merged.map((entry) => entry.id)).toEqual(['remote-only', 'c1', 'local-only'])
    const shared = merged.find((entry) => entry.id === 'c1')!
    expect(shared.note).toBe('local note')
    expect(shared.shapes).toEqual(local[0]!.shapes)
    expect(shared.anchorRect).toEqual({ x: 1, y: 2, w: 30, h: 40 })
    expect(shared.thread).toEqual([reply()])
    expect(shared.resolved).toBe(true)
    expect(shared.resolvedBy).toBe('agent')
    expect(shared.resolvedNote).toBe('fixed')
    expect(merged.find((entry) => entry.id === 'local-only')?.note).toBe('unsynced')
  })

  it('unions replies by id so an offline reply survives a merge', () => {
    const localReply = reply({ id: 'local-r', author: 'user', text: 'from offline', createdAt: 2_500 })
    const merged = mergeReviewComments(
      [comment({ thread: [localReply] })],
      [comment({ thread: [reply()] })],
    )
    expect(merged[0]?.thread?.map((entry) => entry.id)).toEqual(['r1', 'local-r'])
    expect(unionReplies([reply()], [localReply, reply()])).toHaveLength(2)
  })

  it('resurrects nothing from tombstones and lets pending overrides win', () => {
    const overrides = new Map<string, Partial<ReviewComment>>([
      ['c1', localResolutionOverride({ note: 'offline fixed', reopen: false, now: 7_000 })],
    ])
    const merged = mergeReviewComments(
      [comment({ id: 'c1' })],
      [comment({ id: 'c1', resolved: false }), comment({ id: 'c2' })],
      { tombstones: new Set(['c2']), overrides },
    )
    expect(merged.map((entry) => entry.id)).toEqual(['c1'])
    expect(merged[0]).toMatchObject({ resolved: true, resolvedBy: 'user', resolvedNote: 'offline fixed', resolvedAt: 7_000 })
  })

  it('builds sync payloads that keep remote-only comments', () => {
    const payload = mergeForSync([comment({ id: 'c1', note: 'edited' })], [comment({ id: 'c1', note: 'old' }), comment({ id: 'c2' })])
    expect(payload.map((entry) => entry.id)).toEqual(['c1', 'c2'])
    expect(payload.find((entry) => entry.id === 'c1')?.note).toBe('edited')
  })

  it('applies local replies and resolve/reopen, appending a reopen note to the thread', () => {
    const afterReply = applyLocalReply([comment()], 'c1', '  hello  ', 'user', 2_000)
    expect(afterReply[0]?.thread).toEqual([{ id: expect.any(String), author: 'user', text: 'hello', createdAt: 2_000 }])

    const resolved = applyLocalResolution([comment()], ['c1'], { note: 'done', now: 3_000 })
    expect(resolved[0]).toMatchObject({ resolved: true, resolvedAt: 3_000, resolvedBy: 'user', resolvedNote: 'done' })

    const reopened = applyLocalResolution(resolved, ['c1'], { note: 'still off', reopen: true, now: 4_000 })
    expect(reopened[0]?.resolved).toBe(false)
    expect(reopened[0]?.resolvedNote).toBeUndefined()
    expect(reopened[0]?.thread?.at(-1)).toMatchObject({ author: 'user', text: 'still off', createdAt: 4_000 })

    const plainReopen = applyLocalResolution(resolved, ['c1'], { reopen: true, now: 4_000 })
    expect(plainReopen[0]?.resolved).toBe(false)
    expect(plainReopen[0]?.thread).toBeUndefined()
  })

  it('merges agent notes by id and prefers the current revision for the latest note', () => {
    const old = note({ id: 'n1', revision: 'r1', createdAt: 1_000 })
    const current = note({ id: 'n2', revision: 'r2', createdAt: 2_000 })
    const merged = mergeAgentNotes([old], [old, current])
    expect(merged.map((entry) => entry.id)).toEqual(['n1', 'n2'])
    expect(latestAgentNote(merged, 'r2')).toEqual({ note: current, matchesRevision: true })
    expect(latestAgentNote(merged, 'r1')).toEqual({ note: old, matchesRevision: true })
    expect(latestAgentNote(merged, 'r3')).toEqual({ note: current, matchesRevision: false })
    expect(latestAgentNote([], 'r1')).toBeUndefined()
  })

  it('keeps valid review extras and drops malformed ones without losing the note', () => {
    const valid = sanitizeCommentExtras({
      ...comment(),
      shapes: [{ kind: 'box', rect: { x: 1, y: 2, w: 3, h: 4 } }, { kind: 'bogus' }],
      thread: [{ id: 'r1', author: 'agent', text: 'ok', createdAt: 2 }],
      resolved: true,
      resolvedAt: 3,
      resolvedBy: 'agent',
      resolvedNote: 'done',
      revision: 'r1',
      anchorRect: { x: 5, y: 6, w: 7, h: 8 },
      anchorKind: 'element',
      image: 'att-1',
    } as unknown as EditableReviewComment)
    expect(valid.shapes).toHaveLength(1)
    expect(valid.thread).toHaveLength(1)
    expect(valid).toMatchObject({ resolved: true, resolvedBy: 'agent', anchorKind: 'element', image: 'att-1' })

    const damaged = sanitizeCommentExtras({
      ...comment({ note: 'keep me' }),
      shapes: [{ kind: 'arrow', from: { x: 0, y: 0 } }],
      thread: [{ id: 3 }],
      resolved: 'yes',
      anchorRect: { x: 1 },
      anchorKind: 'weird',
    } as unknown as EditableReviewComment)
    expect(damaged.note).toBe('keep me')
    expect(damaged.shapes).toBeUndefined()
    expect(damaged.thread).toBeUndefined()
    expect(damaged.resolved).toBeUndefined()
    expect(damaged.anchorRect).toBeUndefined()
    expect(damaged.anchorKind).toBeUndefined()
  })

  it('round-trips review extras through the local comment store and strips invalid extras on load', () => {
    const key = 'abs:/ws/review-store.design.html#rev'
    const stored = comment({
      id: 'c1',
      note: 'threaded',
      shapes: [{ kind: 'arrow', from: { x: 1, y: 2 }, to: { x: 30, y: 40 }, color: SHAPE_COLOR }],
      thread: [reply()],
      resolved: false,
      revision: 'rev',
      anchorRect: { x: 4, y: 5, w: 6, h: 7 },
      anchorKind: 'element',
    })
    setCommentsStore(key, [stored])
    const loaded = loadComments<EditableReviewComment>(key)
    expect(loaded).toEqual([stored])
    expect(loaded[0]?.thread?.[0]?.text).toBe('Done in v2')
    expect(loaded[0]?.shapes?.[0]?.kind).toBe('arrow')

    window.localStorage.setItem(
      `dsh.designPreview.comment:${encodeURIComponent(key)}:broken`,
      JSON.stringify({ ...comment({ id: 'broken', note: 'salvage note' }), shapes: 'nope', thread: [{ id: 1 }], resolved: 'maybe' }),
    )
    const reloaded = loadComments<EditableReviewComment>(key)
    const broken = reloaded.find((entry) => entry.id === 'broken')
    expect(broken?.note).toBe('salvage note')
    expect(broken?.shapes).toBeUndefined()
    expect(broken?.thread).toBeUndefined()
    expect(broken?.resolved).toBeUndefined()
  })

  it('ignores client-only evidence geometry in the sync signature but tracks notes/shapes/threads', () => {
    const base = [comment()]
    expect(signatureOf([comment({ anchorRect: { x: 1, y: 2, w: 3, h: 4 }, anchorKind: 'element' })])).toBe(signatureOf(base))
    expect(signatureOf([comment({ note: 'changed' })])).not.toBe(signatureOf(base))
    expect(signatureOf([comment({ shapes: [{ kind: 'box', rect: { x: 0, y: 0, w: 5, h: 5 } }] })])).not.toBe(signatureOf(base))
    expect(signatureOf([comment({ thread: [reply()] })])).not.toBe(signatureOf(base))
  })
})

describe('review model: status, version diff and restore', () => {
  it('summarizes the review state for the header pill', () => {
    expect(reviewStatusOf({ comments: [] }).kind).toBe('empty')
    expect(reviewStatusOf({ comments: [], drafts: 1 }).kind).toBe('drafting')
    expect(reviewStatusOf({ comments: [comment()] }).kind).toBe('in-review')
    expect(reviewStatusOf({ comments: [comment({ resolved: true })] }).kind).toBe('resolved')
    const waiting = reviewStatusOf({ comments: [comment(), comment({ id: 'c2', resolved: true })], drafts: 1, listening: true })
    expect(waiting).toMatchObject({ kind: 'agent-waiting', open: 1, resolved: 1, total: 2, drafts: 1, listening: true, key: 'review.state.agentWaiting' })
  })

  it('diffs a past version against the current review', () => {
    const baseComments = [
      comment({ id: 'c1', selector: '#one', note: 'one' }),
      comment({ id: 'c2', selector: '#two', note: 'two' }),
      comment({ id: 'c3', selector: '#three', note: 'three', resolved: true }),
    ]
    const currentComments = [
      comment({ id: 'c1', selector: '#one', note: 'one edited', resolved: true, resolvedBy: 'agent' }),
      comment({ id: 'c2', selector: '#two', note: 'two', thread: [reply()] }),
      comment({ id: 'c4', selector: '#four', note: 'four' }),
    ]
    const base = { comments: baseComments, agentNotes: [note({ id: 'n1' })] }
    const current = { comments: currentComments, agentNotes: [note({ id: 'n1' }), note({ id: 'n2', text: 'new note' })] }
    const diff = diffReviews(base, current)
    expect(diff.empty).toBe(false)
    expect(diff.added.map((entry) => entry.id)).toEqual(['c4'])
    // c3 was resolved in the older version, so it is history rather than missing open work.
    expect(diff.removed).toEqual([])
    expect(diff.resolved.map((entry) => entry.id)).toEqual(['c1'])
    expect(diff.replied).toEqual([{ comment: expect.objectContaining({ id: 'c2' }), replies: 1 }])
    expect(diff.edited.map((entry) => entry.id)).toEqual(['c1'])
    expect(diff.notes.map((entry) => entry.id)).toEqual(['n2'])
    expect(diff.reopened).toEqual([])
  })

  it('reports reopened and removed open comments, and a no-change diff', () => {
    const base = { comments: [comment({ id: 'c1', resolved: true }), comment({ id: 'c2', selector: '#gone' })], agentNotes: [] }
    const current = { comments: [comment({ id: 'c1', resolved: false })], agentNotes: [] }
    const diff = diffReviews(base, current)
    expect(diff.reopened.map((entry) => entry.id)).toEqual(['c1'])
    expect(diff.removed.map((entry) => entry.id)).toEqual(['c2'])
    expect(diffReviews(current, current).empty).toBe(true)
  })

  it('matches comments restored under a new id by selector and text', () => {
    const base = { comments: [comment({ id: 'old', resolved: false })], agentNotes: [] }
    const current = { comments: [comment({ id: 'fresh', resolved: true })], agentNotes: [] }
    const diff = diffReviews(base, current)
    expect(diff.removed).toEqual([])
    expect(diff.resolved.map((entry) => entry.id)).toEqual(['fresh'])
  })

  it('restores only open, missing comments into the current revision idempotently', () => {
    const current = [comment({ id: 'c1', revision: 'r2' })]
    const older = [
      comment({ id: 'c1', revision: 'r1' }),
      comment({ id: 'c2', revision: 'r1', selector: '#old', note: 'carry me', resolved: false }),
      comment({ id: 'c3', revision: 'r1', selector: '#done', resolved: true }),
    ]
    const restored = restoreVersionComments(current, older, 'r2')
    expect(restored.restored).toBe(1)
    expect(restored.comments).toHaveLength(2)
    const copied = restored.comments.find((entry) => entry.selector === '#old')!
    expect(copied.id).not.toBe('c2')
    expect(copied.revision).toBe('r2')
    expect(copied.resolved).toBe(false)
    expect(copied.note).toBe('carry me')
    // Running again adds nothing.
    expect(restoreVersionComments(restored.comments, older, 'r2').restored).toBe(0)
  })
})

// ============================================================================
// Annotation geometry, keyboard and evidence helpers
// ============================================================================

describe('annotation geometry', () => {
  it('maps scaled pointer positions to viewport CSS pixels and clamps them', () => {
    const viewport = { width: 400, height: 200 }
    const rect = { left: 100, top: 50, width: 200, height: 100 }
    expect(pointFromClient(150, 100, rect, viewport)).toEqual({ x: 100, y: 100 })
    expect(pointFromClient(250, 150, rect, viewport)).toEqual({ x: 300, y: 200 })
    expect(pointFromClient(-50, -50, rect, viewport)).toEqual({ x: 0, y: 0 })
    expect(pointFromClient(999, 999, rect, viewport)).toEqual({ x: 400, y: 200 })
    expect(pointFromClient(50, 50, { left: 0, top: 0, width: 0, height: 0 }, viewport)).toEqual({ x: 50, y: 50 })
  })

  it('builds normalized shapes and rejects tiny drags', () => {
    expect(makeBox({ x: 30, y: 40 }, { x: 10, y: 20 })).toMatchObject({ kind: 'box', rect: { x: 10, y: 20, w: 20, h: 20 }, color: SHAPE_COLOR })
    expect(makeArrow({ x: 0, y: 0 }, { x: 10, y: 0 })).toMatchObject({ kind: 'arrow', from: { x: 0, y: 0 }, to: { x: 10, y: 0 } })
    const freehand = makeFreehand(Array.from({ length: 600 }, (_, index) => ({ x: index, y: index })))
    expect(freehand.points).toHaveLength(500)
    expect(isDrawableShape(makeBox({ x: 0, y: 0 }, { x: 1, y: 1 }))).toBe(false)
    expect(isDrawableShape(makeBox({ x: 0, y: 0 }, { x: 20, y: 20 }))).toBe(true)
    expect(isDrawableShape(makeArrow({ x: 0, y: 0 }, { x: 10, y: 0 }))).toBe(true)
    expect(isDrawableShape(makeFreehand([{ x: 0, y: 0 }]))).toBe(false)
    expect(isDrawableShape(makeFreehand([{ x: 0, y: 0 }, { x: 10, y: 0 }]))).toBe(true)
  })

  it('clamps shapes into the viewport, caps appended shapes and describes them', () => {
    const viewport = { width: 100, height: 100 }
    expect(clampShape(makeBox({ x: -10, y: -10 }, { x: 150, y: 140 }), viewport)).toMatchObject({ rect: { x: 0, y: 0, w: 100, h: 100 } })
    expect(clampShape(makeArrow({ x: -20, y: 0 }, { x: 200, y: 10 }), viewport)).toMatchObject({ from: { x: 0, y: 0 }, to: { x: 100, y: 10 } })
    const many = appendShape(Array.from({ length: 40 }, () => makeBox({ x: 0, y: 0 }, { x: 10, y: 10 })), makeBox({ x: 1, y: 1 }, { x: 9, y: 9 }))
    expect(many).toHaveLength(40)
    expect(describeShapes(t, [makeBox({ x: 0, y: 0 }, { x: 10, y: 10 }), makeArrow({ x: 0, y: 0 }, { x: 10, y: 0 }), makeArrow({ x: 0, y: 0 }, { x: 10, y: 0 })])).toBe('Box ×1 · Arrow ×2')
    expect(describeShapes(t, undefined)).toBe('')
  })

  it('compares captured views by device/size/zoom/theme/variant', () => {
    const view = comment().view!
    expect(viewportOf(view)).toEqual({ width: 1280, height: 800 })
    expect(sameView(view, { ...view })).toBe(true)
    expect(sameView(view, { ...view, variant: 'Editorial' })).toBe(false)
    expect(sameView(null, view)).toBe(false)
    expect(viewportOf(undefined)).toEqual({ width: 1, height: 1 })
  })
})

describe('keyboard shortcuts', () => {
  it('maps unmodified single keys to review actions', () => {
    expect(shortcutAction({ key: 'r' })).toBe('toggle-review')
    expect(shortcutAction({ key: 'C' })).toBe('comments')
    expect(shortcutAction({ key: 'v' })).toBe('versions')
    expect(shortcutAction({ key: 'n' })).toBe('notes')
    expect(shortcutAction({ key: 'p' })).toBe('tool:point')
    expect(shortcutAction({ key: 'b' })).toBe('tool:box')
    expect(shortcutAction({ key: 'a' })).toBe('tool:arrow')
    expect(shortcutAction({ key: 'f' })).toBe('tool:freehand')
    expect(shortcutAction({ key: 's' })).toBe('screenshot')
    expect(shortcutAction({ key: 'Escape' })).toBe('escape')
  })

  it('ignores typing, modifier chords, repeat and unbound keys', () => {
    expect(shortcutAction({ key: 'r', target: { tagName: 'TEXTAREA' } })).toBeNull()
    expect(shortcutAction({ key: 'r', target: { tagName: 'INPUT' } })).toBeNull()
    expect(shortcutAction({ key: 'r', target: { tagName: 'DIV', isContentEditable: true } })).toBeNull()
    expect(shortcutAction({ key: 'Escape', target: { tagName: 'INPUT' } })).toBeNull()
    expect(shortcutAction({ key: 'r', ctrlKey: true })).toBeNull()
    expect(shortcutAction({ key: 'r', metaKey: true })).toBeNull()
    expect(shortcutAction({ key: 'r', altKey: true })).toBeNull()
    expect(shortcutAction({ key: 'r', repeat: true })).toBeNull()
    expect(shortcutAction({ key: 'x' })).toBeNull()
    expect(shortcutAction({ key: 'Enter' })).toBeNull()
  })
})

describe('annotated evidence SVG', () => {
  it('renders the element box and each shape in viewport coordinates', () => {
    const svg = buildAnnotatedSvg({
      width: 400,
      height: 300,
      shapes: [
        makeBox({ x: 10, y: 20 }, { x: 110, y: 80 }),
        makeArrow({ x: 20, y: 30 }, { x: 120, y: 90 }),
        makeFreehand([{ x: 1, y: 2 }, { x: 3, y: 4 }, { x: 5, y: 6 }]),
      ],
      anchorRect: { x: 40, y: 50, w: 120, h: 60 },
      scheme: 'light',
      title: 'Aurora <Dashboard>',
      subtitle: '1280×800 (100%) · Light',
      elementLabel: 'Element #save',
      footer: 'Evidence',
    })
    expect(svg).toContain('viewBox="0 0 400 300"')
    expect(svg).toContain('width="400" height="300"')
    expect(svg).toContain('stroke-dasharray="6 4"')
    expect(svg).toContain('width="100" height="60"')
    expect(svg).toContain('polygon points="120,90')
    expect(svg).toContain('polyline points="1,2 3,4 5,6"')
    expect(svg).toContain('Aurora &lt;Dashboard&gt;')
    expect(svg).toContain('Element #save')
    expect(svg).toContain('Evidence')
    expect(svg).not.toContain('<Dashboard>')
    expect(xmlEscape(`a&b<c>"d"'e'`)).toBe('a&amp;b&lt;c&gt;&quot;d&quot;&apos;e&apos;')
  })

  it('uses a dark palette for dark views and includes a header even without shapes', () => {
    const svg = buildAnnotatedSvg({ width: 320, height: 240, shapes: [], scheme: 'dark', title: 'Dark' })
    expect(svg).toContain('fill="#15171c"')
    expect(svg).toContain('Dark')
    expect(svgDataUrl(svg).startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)
  })

  it('derives documents from a comment view and sanitizes file stems', () => {
    const doc = evidenceDocumentFor(
      comment({ selector: '#cta', snapshot: { tag: 'button', text: 'Sign in', classes: [], styles: {} }, anchorRect: { x: 5, y: 6, w: 20, h: 10 }, shapes: [makeBox({ x: 1, y: 1 }, { x: 20, y: 20 })] }),
      { t, title: 'Aurora', scheme: 'light' },
    )
    expect(doc.width).toBe(1280)
    expect(doc.height).toBe(800)
    expect(doc.subtitle).toContain('1280×800')
    expect(doc.svg).toContain('Element #cta')
    expect(doc.svg).toContain('&quot;Sign in&quot;')
    expect(evidenceFileStem('Aurora 星图 · 运营看板')).toBe('Aurora')
    expect(evidenceFileStem('designs/login.design.html')).toBe('designs-login')
    expect(evidenceFileStem('///')).toBe('design-evidence')
  })

  it('downloads the SVG through a temporary anchor and reports rasterization limits', async () => {
    let clicked: HTMLAnchorElement | undefined
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked = this
    })
    expect(downloadSvgEvidence('a.svg', '<svg/>')).toBe(true)
    expect(clickSpy).toHaveBeenCalledOnce()
    expect(clicked?.download).toBe('a.svg')

    class FakeImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        this.onload?.()
      }
    }
    vi.stubGlobal('Image', FakeImage)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    expect(await renderAnnotatedPng('<svg/>', 10, 10)).toBeNull()
  })
})

// ============================================================================
// Command transport and sync controller
// ============================================================================

describe('review command transport', () => {
  it('builds the /design-preview JSON command line', () => {
    expect(reviewCommandLine({ action: 'state', designPath: 'designs/a.design.html', revision: 'r1' })).toBe(
      '/design-preview {"action":"state","designPath":"designs/a.design.html","revision":"r1"}',
    )
  })

  it('parses success and error command results', () => {
    const response = parseReviewResponseText(JSON.stringify({ ok: true, state: state(), comments: [] }), 'success')
    expect(response.ok).toBe(true)
    expect(response.state?.revision).toBe('r1')
    expect(parseReviewResponseText(JSON.stringify({ ok: false, error: 'boom' }), 'error')).toEqual({ ok: false, error: 'boom' })
    expect(parseReviewResponseText('design-preview: invalid JSON request', 'error')).toEqual({
      ok: false,
      error: 'design-preview: invalid JSON request',
    })
    expect(parseReviewResponseText('{not json', 'success')).toMatchObject({ ok: false })
    expect(parseReviewResponseText(JSON.stringify({ ok: true, state: { revision: 3 } }), 'success')).toEqual({
      ok: false,
      error: 'invalid review state',
    })
    expect(parseReviewResponseText('', 'success')).toEqual({ ok: false, error: 'empty review response' })
    expect(parseReviewResponseText(JSON.stringify({ ok: true, versions: [{ revision: 'r1' }] }), 'success')).toEqual({
      ok: false,
      error: 'invalid review versions',
    })
  })

  it('returns undefined without a commands service', () => {
    expect(createReviewTransport({ remote: {} } as unknown as DesignContext, 's1')).toBeUndefined()
  })

  it('executes the command and decodes the JSON response', async () => {
    const execute = vi.fn(async () => ({
      ok: true as const,
      value: { result: { kind: 'success' as const, text: JSON.stringify({ ok: true, state: state() }) } },
    }))
    const ctx = { remote: { commands: { execute } } } as unknown as DesignContext
    const transport = createReviewTransport(ctx, 's1')
    expect(transport?.available).toBe(true)
    const result = await transport!.request({ action: 'state', designPath: 'designs/a.design.html', revision: 'r1' })
    expect(execute).toHaveBeenCalledWith(
      's1',
      '/design-preview {"action":"state","designPath":"designs/a.design.html","revision":"r1"}',
      [],
      undefined,
    )
    expect(result.ok).toBe(true)
  })

  it('turns Remote failures, missing executions and thrown errors into { ok: false }', async () => {
    const failure = createReviewTransport(
      { remote: { commands: { execute: async () => ({ ok: false as const, error: { code: 'E', message: 'no session' } }) } } } as unknown as DesignContext,
      's1',
    )!
    expect(await failure.request({ action: 'state', designPath: 'a' })).toEqual({ ok: false, error: 'no session' })

    const missing = createReviewTransport(
      { remote: { commands: { execute: async () => ({ ok: true as const, value: undefined }) } } } as unknown as DesignContext,
      's1',
    )!
    expect(await missing.request({ action: 'state', designPath: 'a' })).toMatchObject({ ok: false })

    const throwing = createReviewTransport(
      { remote: { commands: { execute: async () => { throw new Error('transport down') } } } } as unknown as DesignContext,
      's1',
    )!
    expect(await throwing.request({ action: 'state', designPath: 'a' })).toEqual({ ok: false, error: 'transport down' })
  })
})

describe('review sync controller', () => {
  it('reads host state on start, merges it into local comments and pushes local-only work', async () => {
    const host = new FakeTransport(
      state({
        comments: [
          comment({ id: 'c1', note: 'host stale', thread: [reply()], resolved: false }),
          comment({ id: 'c3', note: 'remote only', createdAt: 3_000 }),
        ],
        agentNotes: [note()],
        versions: [version()],
        listening: true,
      }),
    )
    const local = [comment({ id: 'c1', note: 'local note' }), comment({ id: 'c2', note: 'unsynced', createdAt: 2_000 })]
    const { controller, mem } = makeController(host, local)
    controller.start()
    await waitFor(() => mem.statuses.some((entry) => entry.status === 'online'))
    await waitFor(() => host.requests.some((entry) => entry.action === 'sync'))

    const merged = mem.get()
    expect(merged.map((entry) => entry.id)).toEqual(['c1', 'c2', 'c3'])
    const c1 = merged.find((entry) => entry.id === 'c1')!
    expect(c1.note).toBe('local note')
    expect(c1.thread).toEqual([reply()])
    expect(host.state.comments.map((entry) => entry.id)).toEqual(['c1', 'c2', 'c3'])
    expect(host.state.comments.find((entry) => entry.id === 'c1')?.note).toBe('local note')
    expect(host.state.comments.find((entry) => entry.id === 'c1')?.thread).toEqual([reply()])
    const lastRemote = mem.remotes.at(-1)!
    expect(lastRemote.agentNotes).toHaveLength(1)
    expect(lastRemote.listening).toBe(true)
    expect(lastRemote.versions).toHaveLength(1)

    // Once synced, polling/scheduling does not keep rewriting the host.
    const count = host.requests.length
    await flush(30)
    expect(host.requests.length).toBe(count)
  })

  it('keeps an agent reply that arrived between a local edit and the sync pre-read', async () => {
    const host = new FakeTransport(state({ comments: [comment()] }))
    const { controller, mem } = makeController(host, [comment()])
    controller.start()
    await waitFor(() => mem.statuses.some((entry) => entry.status === 'online'))
    await flush(20)
    host.requests.length = 0

    mem.set([comment({ note: 'edited note' })])
    controller.localChanged(mem.get())
    host.state = {
      ...host.state,
      comments: [{ ...comment(), thread: [reply({ text: 'agent reply during edit' })] }],
    }
    await waitFor(() => host.requests.some((entry) => entry.action === 'sync'))
    const synced = host.state.comments[0]!
    expect(synced.note).toBe('edited note')
    expect(synced.thread?.[0]?.text).toBe('agent reply during edit')
    expect(mem.get()[0]?.thread?.[0]?.text).toBe('agent reply during edit')
  })

  it('applies host replies, resolutions, notes and listening updates when refreshed', async () => {
    const host = new FakeTransport(state({ comments: [comment()] }))
    const { controller, mem } = makeController(host, [comment()])
    controller.start()
    await waitFor(() => mem.statuses.some((entry) => entry.status === 'online'))
    await flush(20)

    host.state = {
      ...host.state,
      updatedAt: 20_000,
      listening: true,
      agentNotes: [note({ text: 'I fixed it' })],
      comments: [
        comment({
          thread: [reply({ text: 'Fixed, please check' })],
          resolved: true,
          resolvedAt: 21_000,
          resolvedBy: 'agent',
          resolvedNote: 'I fixed it',
        }),
      ],
    }
    await controller.refresh()
    const merged = mem.get()[0]!
    expect(merged.thread?.[0]?.text).toBe('Fixed, please check')
    expect(merged.resolved).toBe(true)
    expect(merged.resolvedBy).toBe('agent')
    expect(merged.resolvedNote).toBe('I fixed it')
    const remote = mem.remotes.at(-1)!
    expect(remote.agentNotes[0]?.text).toBe('I fixed it')
    expect(remote.listening).toBe(true)
  })

  it('threads replies and resolves/reopens with a note through host actions', async () => {
    const host = new FakeTransport(state({ comments: [comment()] }))
    const { controller, mem } = makeController(host, [comment()])
    controller.start()
    await waitFor(() => mem.statuses.some((entry) => entry.status === 'online'))
    await flush(20)

    expect(await controller.reply('c1', 'Please also fix the label')).toBe('synced')
    expect(host.requests.filter((entry) => entry.action === 'thread')).toHaveLength(1)
    expect(mem.get()[0]?.thread?.at(-1)?.text).toBe('Please also fix the label')

    expect(await controller.resolve(['c1'], '  done  ', false)).toBe('synced')
    const resolveRequest = host.requests.filter((entry) => entry.action === 'resolve').at(-1)!
    expect(resolveRequest).toMatchObject({ action: 'resolve', commentIds: ['c1'], note: 'done' })
    expect(mem.get()[0]).toMatchObject({ resolved: true, resolvedBy: 'user', resolvedNote: 'done' })

    expect(await controller.resolve(['c1'], 'still broken', true)).toBe('synced')
    const threadCalls = host.requests.filter((entry) => entry.action === 'thread')
    expect(threadCalls).toHaveLength(2)
    const reopened = mem.get()[0]!
    expect(reopened.resolved).toBe(false)
    expect(reopened.resolvedNote).toBeUndefined()
    expect(reopened.thread?.at(-1)?.text).toBe('still broken')
    const reopenRequest = host.requests.filter((entry) => entry.action === 'resolve').at(-1)!
    expect(reopenRequest).toMatchObject({ action: 'resolve', reopen: true, note: 'still broken' })
  })

  it('applies replies and resolutions locally when the review service is unavailable', async () => {
    const { controller, mem } = makeController(undefined, [comment()])
    controller.start()
    await waitFor(() => mem.statuses.some((entry) => entry.status === 'offline'))
    expect(mem.statuses.at(-1)?.status).toBe('offline')

    expect(await controller.reply('c1', 'offline reply')).toBe('local')
    expect(mem.get()[0]?.thread?.[0]).toMatchObject({ author: 'user', text: 'offline reply' })

    expect(await controller.resolve(['c1'], 'offline fixed', false)).toBe('local')
    expect(mem.get()[0]).toMatchObject({ resolved: true, resolvedBy: 'user', resolvedNote: 'offline fixed' })

    expect(await controller.resolve(['c1'], 'reopen note', true)).toBe('local')
    expect(mem.get()[0]?.resolved).toBe(false)
    expect(mem.get()[0]?.thread?.at(-1)?.text).toBe('reopen note')
  })

  it('keeps offline edits and pushes them once the host recovers', async () => {
    const host = new FakeTransport(state({ comments: [comment()] }))
    const { controller, mem } = makeController(host, [comment()])
    controller.start()
    await waitFor(() => mem.statuses.some((entry) => entry.status === 'online'))
    await flush(20)

    host.fail = true
    mem.set([comment({ note: 'offline edit', shapes: [makeBox({ x: 0, y: 0 }, { x: 10, y: 10 })] })])
    controller.localChanged(mem.get())
    await waitFor(() => mem.statuses.at(-1)?.status === 'offline')
    expect(mem.get()[0]?.note).toBe('offline edit')

    host.fail = false
    host.state = { ...host.state, comments: [{ ...comment(), thread: [reply({ text: 'host reply' })] }] }
    await controller.refresh()
    await waitFor(() => host.state.comments[0]?.note === 'offline edit')
    expect(host.state.comments[0]?.thread?.[0]?.text).toBe('host reply')
    expect(mem.get()[0]?.note).toBe('offline edit')
    expect(mem.get()[0]?.shapes).toHaveLength(1)
    expect(mem.statuses.at(-1)?.status).toBe('online')
  })

  it('keeps an offline resolution and pushes it as a pending override after reconnecting', async () => {
    const host = new FakeTransport(state({ comments: [comment()] }))
    const { controller, mem } = makeController(host, [comment()])
    controller.start()
    await waitFor(() => mem.statuses.some((entry) => entry.status === 'online'))
    await flush(20)

    host.fail = true
    expect(await controller.resolve(['c1'], 'resolved offline', false)).toBe('local')
    expect(mem.get()[0]).toMatchObject({ resolved: true, resolvedNote: 'resolved offline' })

    host.fail = false
    await controller.refresh()
    expect(mem.get()[0]?.resolved).toBe(true)
    await waitFor(() => host.state.comments[0]?.resolved === true)
    expect(host.state.comments[0]?.resolvedNote).toBe('resolved offline')
    expect(mem.get()[0]?.resolved).toBe(true)
  })

  it('does not resurrect a locally deleted comment from a stale poll before the sync lands', async () => {
    const host = new FakeTransport(state({ comments: [comment({ id: 'c1' }), comment({ id: 'c2', selector: '#two', createdAt: 2_000 })] }))
    const { controller, mem } = makeController(host, [comment({ id: 'c1' }), comment({ id: 'c2', selector: '#two', createdAt: 2_000 })])
    controller.start()
    await waitFor(() => mem.statuses.some((entry) => entry.status === 'online'))
    await flush(20)

    host.fail = true
    mem.set([comment({ id: 'c1' })])
    controller.localChanged(mem.get())
    await waitFor(() => mem.statuses.at(-1)?.status === 'offline')

    host.fail = false
    await controller.refresh()
    expect(mem.get().map((entry) => entry.id)).toEqual(['c1'])
    await waitFor(() => host.state.comments.map((entry) => entry.id).join(',') === 'c1')
    expect(mem.get().map((entry) => entry.id)).toEqual(['c1'])
  })

  it('reports presence with draft counts and applies the host state', async () => {
    const host = new FakeTransport(state({ comments: [comment()] }))
    const { controller, mem } = makeController(host, [comment()])
    controller.start()
    await waitFor(() => mem.statuses.some((entry) => entry.status === 'online'))

    controller.setPresence({ drafts: 2, visible: false })
    await waitFor(() => host.requests.some((entry) => entry.action === 'presence' && entry.drafts === 2))
    const presence = host.requests.filter((entry) => entry.action === 'presence').at(-1)!
    expect(presence).toMatchObject({ viewers: 1, visible: false, drafts: 2, revision: 'r1' })
    await waitFor(() => mem.remotes.at(-1)?.presence?.drafts === 2)
    expect(mem.get()[0]?.note).toBe('Make it bigger')
  })

  it('loads a past version state and reports failures', async () => {
    const host = new FakeTransport(state({ comments: [comment()], versions: [version({ revision: 'r1', version: 1 }), version({ revision: 'r0', version: 2 })] }))
    host.versionStates['r0'] = state({ revision: 'r0', version: 2, comments: [comment({ id: 'old', revision: 'r0' })] })
    const { controller, mem } = makeController(host, [comment()])
    controller.start()
    await waitFor(() => mem.statuses.some((entry) => entry.status === 'online'))

    const old = await controller.loadVersion('r0')
    expect(old?.revision).toBe('r0')
    expect(old?.comments[0]?.id).toBe('old')

    host.fail = true
    expect(await controller.loadVersion('r-missing')).toBeNull()
    expect(mem.statuses.at(-1)?.status).toBe('offline')
  })

  it('polls only while polling is enabled and refreshes immediately when enabled', async () => {
    const host = new FakeTransport(state({ comments: [comment()] }))
    const { controller, mem } = makeController(host, [comment()], { polling: false, pollMs: 15 })
    controller.start()
    await waitFor(() => mem.statuses.some((entry) => entry.status === 'online'))
    const initial = host.requests.filter((entry) => entry.action === 'state').length
    await flush(50)
    expect(host.requests.filter((entry) => entry.action === 'state').length).toBe(initial)

    controller.setPolling(true)
    await waitFor(() => host.requests.filter((entry) => entry.action === 'state').length > initial)
    await flush(60)
    const polling = host.requests.filter((entry) => entry.action === 'state').length
    expect(polling).toBeGreaterThan(initial + 1)

    controller.setPolling(false)
    await flush(10)
    const stopped = host.requests.filter((entry) => entry.action === 'state').length
    await flush(50)
    expect(host.requests.filter((entry) => entry.action === 'state').length).toBe(stopped)
  })

  it('flushes a pending edit/deletion when the surface stops (revision change or unmount)', async () => {
    const host = new FakeTransport(state({ comments: [comment({ id: 'c1' }), comment({ id: 'c2', selector: '#two', createdAt: 2_000 })] }))
    const { controller, mem } = makeController(host, [comment({ id: 'c1' }), comment({ id: 'c2', selector: '#two', createdAt: 2_000 })])
    controller.start()
    await waitFor(() => mem.statuses.some((entry) => entry.status === 'online'))
    await flush(20)

    // Delete c2 and stop immediately: the debounced sync never runs normally.
    mem.set([comment({ id: 'c1', note: 'edited before leaving' })])
    controller.localChanged(mem.get())
    controller.stop()
    await waitFor(() => host.state.comments.length === 1 && host.state.comments[0]?.note === 'edited before leaving')
    expect(host.state.comments.map((entry) => entry.id)).toEqual(['c1'])
  })
})

describe('useReviewSync hook over a fake design-preview command', () => {
  it('reads state on mount, merges agent data, syncs edits and refreshes on focus', async () => {
    const key = `abs:/ws/hook-${Math.random().toString(36).slice(2)}.design.html#rev-hook`
    const local = comment({ id: 'c1', note: 'local note', revision: 'rev-hook' })
    const hostComment = comment({
      id: 'c1',
      note: 'host note',
      revision: 'rev-hook',
      thread: [reply({ text: 'agent reply on mount' })],
    })
    const host = new FakeTransport(
      state({
        designPath: 'designs/hook.design.html',
        revision: 'rev-hook',
        comments: [hostComment],
        agentNotes: [note({ id: 'n1', revision: 'rev-hook', text: 'first note' })],
        listening: true,
      }),
    )
    const requests: ReviewRequest[] = []
    const execute = async (sessionId: string, line: string, attachments?: readonly unknown[]) => {
      expect(sessionId).toBe('s1')
      expect(attachments).toEqual([])
      const request = JSON.parse(line.slice('/design-preview '.length)) as ReviewRequest
      requests.push(request)
      const response = await host.request(request)
      return {
        ok: true as const,
        value: { result: { kind: response.ok ? ('success' as const) : ('error' as const), text: JSON.stringify(response) } },
      }
    }
    const ctx = { remote: { commands: { execute } } } as unknown as DesignContext
    setCommentsStore<EditableReviewComment>(key, [local])

    function Harness(): ReactElement {
      const [comments] = useComments<EditableReviewComment>(key)
      const api = useReviewSync({
        ctx,
        sessionId: 's1',
        designPath: 'designs/hook.design.html',
        revision: 'rev-hook',
        commentKey: key,
        comments,
        drafts: 0,
        enabled: true,
        polling: true,
        pollMs: 60_000,
        syncDelayMs: 1,
        presenceDelayMs: 1,
      })
      return createElement(
        'div',
        {
          'data-status': api.status,
          'data-notes': api.remote.agentNotes.length,
          'data-listening': api.remote.listening === true ? '1' : '0',
          'data-comments': comments
            .map((entry) => `${entry.id}:${entry.note}:${entry.resolved === true ? 'r' : 'o'}:${entry.thread?.length ?? 0}`)
            .join('|'),
        },
        null,
      )
    }

    const { container } = mount(createElement(Harness))
    await waitFor(() => container.querySelector('[data-status="online"]') !== null)
    expect(container.querySelector('[data-listening="1"]')).not.toBeNull()
    expect(container.querySelector('[data-notes="1"]')).not.toBeNull()
    expect(container.querySelector('[data-comments]')?.getAttribute('data-comments')).toContain('c1:local note:o:1')
    expect(commentsSnapshot<EditableReviewComment>(key)[0]?.thread?.[0]?.text).toBe('agent reply on mount')

    // The local note (which differs from the host) is pushed automatically.
    await waitFor(() => host.requests.some((entry) => entry.action === 'sync'))
    await waitFor(() => host.state.comments[0]?.note === 'local note')
    expect(host.state.comments[0]?.thread?.[0]?.text).toBe('agent reply on mount')

    // An agent resolution + note arrives on the next focus refresh.
    host.state = {
      ...host.state,
      updatedAt: 30_000,
      listening: false,
      agentNotes: [...host.state.agentNotes, note({ id: 'n2', revision: 'rev-hook', text: 'second note' })],
      comments: [{ ...hostComment, note: 'local note', resolved: true, resolvedBy: 'agent', resolvedAt: 31_000 }],
    }
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await waitFor(() => container.querySelector('[data-notes="2"]') !== null)
    await waitFor(() => (container.querySelector('[data-comments]')?.getAttribute('data-comments') ?? '').includes('c1:local note:r:1'))
    expect(requests.filter((entry) => entry.action === 'state').length).toBeGreaterThanOrEqual(2)
  })
})

// ============================================================================
// Components
// ============================================================================

function headerProps(overrides: Partial<ReviewHeaderProps> = {}): ReviewHeaderProps {
  const comments = [comment()]
  return {
    t,
    title: 'Aurora',
    showTitle: true,
    device: 'desktop',
    scheme: 'light',
    versionLabel: 'v2',
    revisionLabel: 'rev12345',
    reviewStatus: reviewStatusOf({ comments }),
    syncStatus: 'online',
    syncError: undefined,
    agentNote: undefined,
    unreadNote: false,
    annotate: false,
    canReview: true,
    panel: null,
    commentCount: 1,
    versionCount: 2,
    noteCount: 0,
    onMode: vi.fn(),
    onToggleComments: vi.fn(),
    onOpenVersions: vi.fn(),
    onOpenNotes: vi.fn(),
    onRetrySync: vi.fn(),
    ...overrides,
  }
}

function dockProps(overrides: Partial<Parameters<typeof AnnotationDock>[0]> = {}): Parameters<typeof AnnotationDock>[0] {
  return {
    t,
    tool: 'point',
    onTool: vi.fn(),
    canDraw: true,
    shapeCount: 0,
    onUndo: vi.fn(),
    onScreenshot: vi.fn(),
    screenshotDisabled: false,
    ...overrides,
  }
}

function cardProps(overrides: Partial<Parameters<typeof CommentCard>[0]> = {}): Parameters<typeof CommentCard>[0] {
  return {
    t,
    comment: comment(),
    index: 0,
    active: false,
    stale: false,
    canLocate: true,
    title: 'Aurora',
    scheme: 'light',
    onNote: vi.fn(),
    onDelete: vi.fn(),
    onLocate: vi.fn(),
    onReselect: vi.fn(),
    onEvidence: vi.fn(),
    onReply: vi.fn(async () => true),
    onResolve: vi.fn(async () => true),
    ...overrides,
  }
}

function sheetProps(overrides: Partial<CommentSheetProps> = {}): CommentSheetProps {
  return {
    t,
    comments: [],
    archivedComments: [],
    resolution: {},
    activeId: null,
    canSend: false,
    sending: false,
    canLocate: true,
    manualExport: null,
    draft: null,
    title: 'Aurora',
    scheme: 'light',
    listening: false,
    onSend: vi.fn(),
    onCopy: vi.fn(),
    onNote: vi.fn(),
    onDelete: vi.fn(),
    onLocate: vi.fn(),
    onReselect: vi.fn(),
    onImportArchive: vi.fn(),
    onClose: vi.fn(),
    onDraftNote: vi.fn(),
    onDraftAdd: vi.fn(),
    onDraftDiscard: vi.fn(),
    onDraftPickElement: vi.fn(),
    onEvidence: vi.fn(),
    onReply: vi.fn(async () => true),
    onResolve: vi.fn(async () => true),
    ...overrides,
  }
}

function versionsProps(overrides: Partial<VersionsSurfaceProps> = {}): VersionsSurfaceProps {
  return {
    t,
    currentRevision: 'r2',
    currentComments: [comment({ id: 'c1', revision: 'r2' })],
    currentAgentNotes: [],
    currentVersion: 2,
    versions: [version({ revision: 'r2', version: 2 }), version({ revision: 'r1', version: 1, commentCount: 2 })],
    offline: false,
    viewRevision: null,
    versionState: null,
    versionLoading: false,
    versionError: null,
    onOpenVersion: vi.fn(),
    onBack: vi.fn(),
    onRestore: vi.fn(),
    onReopenComment: vi.fn(async () => true),
    onClose: vi.fn(),
    onRetryVersion: vi.fn(),
    ...overrides,
  }
}

describe('ReviewHeader', () => {
  it('renders title, version, device/theme, review state, agent note and mode switch', () => {
    const props = headerProps({
      agentNote: { note: note({ text: 'I fixed the CTA and spacing.' }), matchesRevision: true },
      unreadNote: true,
      annotate: false,
    })
    const { container } = mount(createElement(ReviewHeader, props))
    expect(container.querySelector('.dp-header-title')?.textContent).toBe('Aurora')
    expect(container.querySelector('[data-dp-version-chip]')?.textContent).toContain('v2')
    expect(container.querySelector('[data-dp-context]')?.textContent).toContain('Desktop · Light')
    expect(container.querySelector('.dp-review-state')?.getAttribute('data-dp-state')).toBe('in-review')
    expect(container.querySelector('.dp-review-state')?.textContent).toContain('In review')
    expect(container.querySelector('.dp-review-state')?.textContent).toContain('1 open · 0 resolved')
    expect(container.querySelector('[data-dp-agent-note-latest]')?.textContent).toContain('I fixed the CTA and spacing.')
    expect(container.querySelector('[data-dp-agent-note-latest]')?.classList.contains('is-unread')).toBe(true)
    expect(container.querySelector('.dp-unread-dot')).not.toBeNull()

    const review = buttonByLabel(container, 'Review')
    const interaction = buttonByLabel(container, 'Interaction')
    expect(review.getAttribute('aria-pressed')).toBe('false')
    expect(interaction.getAttribute('aria-pressed')).toBe('true')
    expect(review.getAttribute('aria-keyshortcuts')).toBe('R')
    click(review)
    expect(props.onMode).toHaveBeenCalledWith(true)
    click(interaction)
    expect(props.onMode).toHaveBeenCalledWith(false)
  })

  it('exposes one comments button with the legacy exact label and toggles the surfaces', () => {
    const props = headerProps({ panel: 'comments' })
    const { container } = mount(createElement(ReviewHeader, props))
    const comments = buttonByLabel(container, 'Comments')
    expect(comments.getAttribute('aria-pressed')).toBe('true')
    expect(comments.getAttribute('aria-label')).toBe('Comments')
    expect(container.querySelectorAll('button[aria-label="Comments"]')).toHaveLength(1)
    click(comments)
    expect(props.onToggleComments).toHaveBeenCalledOnce()
    click(buttonByLabel(container, 'Versions'))
    expect(props.onOpenVersions).toHaveBeenCalledOnce()
    click(buttonByLabel(container, 'Agent notes'))
    expect(props.onOpenNotes).toHaveBeenCalledOnce()
  })

  it('disables Review mode when the bridge is disconnected and shows the offline retry', () => {
    const props = headerProps({ syncStatus: 'offline', canReview: false, reviewStatus: reviewStatusOf({ comments: [] }) })
    const { container } = mount(createElement(ReviewHeader, props))
    expect(buttonByLabel(container, 'Review').disabled).toBe(true)
    expect(container.querySelector('[data-dp-sync="offline"]')?.textContent).toContain('Local only')
    click(buttonByLabel(container, 'Retry sync'))
    expect(props.onRetrySync).toHaveBeenCalledOnce()
    expect(container.querySelector('[data-dp-agent-note-empty]')?.textContent).toBe('No agent note yet')
  })

  it('shows connecting and online sync states and hides the title in inline cards', () => {
    const connecting = mount(createElement(ReviewHeader, headerProps({ syncStatus: 'connecting', showTitle: false })))
    expect(connecting.container.querySelector('[data-dp-sync="connecting"]')?.textContent).toContain('Connecting')
    expect(connecting.container.querySelector('.dp-header-title')).toBeNull()
    const online = mount(createElement(ReviewHeader, headerProps({ syncStatus: 'online' })))
    expect(online.container.querySelector('[data-dp-sync="online"]')?.textContent).toContain('Synced')
  })
})

describe('AnnotationDock', () => {
  it('renders Point/Box/Arrow/Freehand/Screenshot tools with pressed state and shortcuts', () => {
    const props = dockProps({ tool: 'box', shapeCount: 2 })
    const { container } = mount(createElement(AnnotationDock, props))
    expect(container.querySelector('[data-dp-dock]')).not.toBeNull()
    expect(container.querySelectorAll('[data-dp-tool]')).toHaveLength(5)
    expect(container.querySelectorAll('.dp-dock-group [data-dp-tool]')).toHaveLength(4)
    const box = buttonByLabel(container, 'Box')
    expect(box.getAttribute('aria-pressed')).toBe('true')
    expect(box.getAttribute('aria-keyshortcuts')).toBe('B')
    click(buttonByLabel(container, 'Arrow'))
    expect(props.onTool).toHaveBeenCalledWith('arrow')
    click(buttonByLabel(container, 'Freehand'))
    expect(props.onTool).toHaveBeenCalledWith('freehand')
    click(buttonByLabel(container, 'Point at element'))
    expect(props.onTool).toHaveBeenCalledWith('point')
    click(buttonByLabel(container, 'Undo shape'))
    expect(props.onUndo).toHaveBeenCalledOnce()
    click(buttonByLabel(container, 'Screenshot / annotated image'))
    expect(props.onScreenshot).toHaveBeenCalledOnce()
  })

  it('disables undo without shapes and respects canDraw/screenshotDisabled', () => {
    const { container } = mount(
      createElement(AnnotationDock, dockProps({ shapeCount: 0, canDraw: false, screenshotDisabled: true })),
    )
    expect(buttonByLabel(container, 'Undo shape').disabled).toBe(true)
    expect(buttonByLabel(container, 'Box').disabled).toBe(true)
    expect(buttonByLabel(container, 'Screenshot / annotated image').disabled).toBe(true)
  })
})

describe('AnnotationOverlay', () => {
  let layer: HTMLDivElement

  function mountOverlay(overrides: Partial<Parameters<typeof AnnotationOverlay>[0]> = {}) {
    const onAddShape = vi.fn()
    const props: Parameters<typeof AnnotationOverlay>[0] = {
      viewport: { width: 400, height: 200 },
      shapes: [],
      tool: 'box',
      onAddShape,
      ...overrides,
    }
    const { container } = mount(createElement(AnnotationOverlay, props))
    const mountedLayer = container.querySelector<HTMLDivElement>('.dp-shape-layer')!
    mountedLayer.getBoundingClientRect = () =>
      ({ left: 100, top: 50, width: 200, height: 100, right: 300, bottom: 150, x: 100, y: 50, toJSON: () => ({}) }) as DOMRect
    return { container, layer: mountedLayer, onAddShape, props }
  }

  function pointer(type: string, clientX: number, clientY: number): void {
    act(() => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 })
      layer.dispatchEvent(event)
    })
  }

  it('draws a box from pointer drags and maps it to viewport CSS pixels', () => {
    const mountedOverlay = mountOverlay({ tool: 'box' })
    layer = mountedOverlay.layer
    pointer('pointerdown', 150, 100)
    pointer('pointermove', 250, 150)
    pointer('pointerup', 250, 150)
    expect(mountedOverlay.onAddShape).toHaveBeenCalledOnce()
    expect(mountedOverlay.onAddShape.mock.calls[0]?.[0]).toMatchObject({
      kind: 'box',
      rect: { x: 100, y: 100, w: 200, h: 100 },
    })
  })

  it('draws an arrow and a freehand stroke, and ignores tiny drags', () => {
    const arrow = mountOverlay({ tool: 'arrow' })
    layer = arrow.layer
    pointer('pointerdown', 150, 100)
    pointer('pointermove', 250, 150)
    pointer('pointerup', 250, 150)
    expect(arrow.onAddShape.mock.calls[0]?.[0]).toMatchObject({ kind: 'arrow', from: { x: 100, y: 100 }, to: { x: 300, y: 200 } })

    const free = mountOverlay({ tool: 'freehand' })
    layer = free.layer
    pointer('pointerdown', 150, 100)
    pointer('pointermove', 200, 100)
    pointer('pointermove', 250, 150)
    pointer('pointerup', 250, 150)
    const shape = free.onAddShape.mock.calls[0]?.[0]
    expect(shape?.kind).toBe('freehand')
    if (shape?.kind === 'freehand') expect(shape.points.length).toBeGreaterThanOrEqual(2)

    const tiny = mountOverlay({ tool: 'box' })
    layer = tiny.layer
    pointer('pointerdown', 150, 100)
    pointer('pointermove', 151, 101)
    pointer('pointerup', 151, 101)
    expect(tiny.onAddShape).not.toHaveBeenCalled()
  })

  it('renders stored shapes and the anchor as a non-interactive layer', () => {
    const { container } = mountOverlay({
      tool: null,
      shapes: [
        makeBox({ x: 10, y: 10 }, { x: 60, y: 40 }),
        makeArrow({ x: 10, y: 50 }, { x: 80, y: 90 }),
        makeFreehand([{ x: 1, y: 2 }, { x: 8, y: 9 }]),
      ],
      anchorRect: { x: 20, y: 20, w: 100, h: 50 },
      anchorLabel: '#save',
    })
    const layer = container.querySelector('.dp-shape-layer')!
    expect(layer.classList.contains('is-drawing')).toBe(false)
    expect(container.querySelector('[data-shape="box"]')).not.toBeNull()
    expect(container.querySelector('[data-shape="arrow"]')).not.toBeNull()
    expect(container.querySelector('[data-shape="freehand"]')).not.toBeNull()
    expect(container.querySelector('[data-dp-anchor]')).not.toBeNull()
    expect(container.querySelector('.dp-shape-anchor-label')?.textContent).toBe('#save')
  })

  it('renders nothing for a non-interactive empty layer', () => {
    const { container } = mount(createElement(AnnotationOverlay, { viewport: { width: 10, height: 10 }, shapes: [], tool: null, onAddShape: vi.fn() }))
    expect(container.querySelector('.dp-shape-layer')).toBeNull()
  })
})

describe('CommentCard threads, resolve and evidence', () => {
  it('shows a thread with author chips and submits a reply', async () => {
    const props = cardProps({
      comment: comment({ thread: [reply({ author: 'agent', text: 'Done in v2' }), { id: 'r2', author: 'user', text: 'Still tight', createdAt: 2_100 }] }),
    })
    const { container } = mount(createElement(CommentCard, props))
    const replies = container.querySelectorAll('.dp-thread-reply')
    expect(replies).toHaveLength(2)
    expect(replies[0]?.getAttribute('data-author')).toBe('agent')
    expect(replies[0]?.querySelector('.dp-reply-author')?.textContent).toBe('Agent')
    expect(replies[0]?.querySelector('.dp-reply-text')?.textContent).toBe('Done in v2')
    expect(replies[1]?.querySelector('.dp-reply-author')?.textContent).toBe('You')
    expect(container.textContent).toContain('Agent replied')

    const input = container.querySelector<HTMLInputElement>('.dp-reply-input')!
    typeInto(input, '  Please also fix the label  ')
    await act(async () => {
      container.querySelector('form.dp-reply-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
    })
    expect(props.onReply).toHaveBeenCalledWith('c1', 'Please also fix the label')
    expect(input.value).toBe('')
  })

  it('resolves with a note and reopens a resolved comment with a note', async () => {
    const open = cardProps()
    const first = mount(createElement(CommentCard, open))
    click(first.container.querySelector('.dp-resolve')!)
    const noteInput = first.container.querySelector<HTMLInputElement>('.dp-resolve-note')!
    expect(noteInput).not.toBeNull()
    typeInto(noteInput, 'Fixed the spacing')
    await act(async () => {
      first.container.querySelector('form.dp-resolve-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
    })
    expect(open.onResolve).toHaveBeenCalledWith('c1', 'Fixed the spacing', false)
    expect(first.container.querySelector('.dp-resolve-form')).toBeNull()

    const resolvedProps = cardProps({
      comment: comment({ resolved: true, resolvedAt: 9_000, resolvedBy: 'agent', resolvedNote: 'I fixed it' }),
    })
    const second = mount(createElement(CommentCard, resolvedProps))
    expect(second.container.querySelector('[data-dp-resolved]')?.textContent).toContain('Resolved by Agent')
    expect(second.container.querySelector('.dp-resolved-note')?.textContent).toContain('I fixed it')
    click(second.container.querySelector('.dp-reopen')!)
    typeInto(second.container.querySelector<HTMLInputElement>('.dp-resolve-note')!, 'Not on mobile')
    await act(async () => {
      second.container.querySelector('form.dp-resolve-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
    })
    expect(resolvedProps.onResolve).toHaveBeenCalledWith('c1', 'Not on mobile', true)
  })

  it('preserves note editing, locate, reselect, delete and evidence actions', () => {
    const props = cardProps({
      stale: true,
      comment: comment({
        note: 'keep',
        shapes: [makeBox({ x: 1, y: 2 }, { x: 40, y: 50 })],
        anchorRect: { x: 1, y: 2, w: 39, h: 48 },
      }),
    })
    const { container } = mount(createElement(CommentCard, props))
    typeInto(container.querySelector<HTMLTextAreaElement>('.dp-comment-note')!, 'new note')
    expect(props.onNote).toHaveBeenCalledWith('c1', 'new note')
    expect(container.querySelector('.dp-stale')?.textContent).toBe('Could not uniquely locate the element in this view.')
    click(buttonByText(container, 'Pick a new element'))
    expect(props.onReselect).toHaveBeenCalledWith('c1')
    click(buttonByText(container, 'Delete comment'))
    expect(props.onDelete).toHaveBeenCalledWith('c1')
    click(buttonByText(container, 'Show in design'))
    expect(props.onLocate).toHaveBeenCalledWith('c1')
    expect(container.querySelector('.dp-shape-summary')?.textContent).toBe('Box ×1')
    click(container.querySelector('.dp-evidence-thumb')!)
    expect(props.onEvidence).toHaveBeenCalledOnce()
  })

  it('shows a host attachment id as a chip and a renderable image as evidence', () => {
    const chip = mount(createElement(CommentCard, cardProps({ comment: comment({ image: 'att-42' }) })))
    expect(chip.container.querySelector('.dp-comment-attachment')?.textContent).toContain('att-42')
    expect(chip.container.querySelector('.dp-evidence-thumb')).toBeNull()
    const image = mount(createElement(CommentCard, cardProps({ comment: comment({ image: 'data:image/png;base64,AAAA' }) })))
    expect(image.container.querySelector('.dp-evidence-thumb img')?.getAttribute('src')).toBe('data:image/png;base64,AAAA')
  })
})

describe('DraftCard and CommentSheet', () => {
  it('offers Add, Discard and Pick an element on the draft without a resolve/delete flow', () => {
    const draft = {
      comment: comment({
        id: 'draft1',
        note: 'draft note',
        selector: 'body',
        snapshot: { tag: 'body', text: '', classes: [], styles: {} },
        shapes: [makeBox({ x: 10, y: 10 }, { x: 80, y: 60 })],
        anchorKind: 'viewport',
      }),
      anchor: 'viewport' as const,
    }
    const props = {
      t,
      comment: draft.comment,
      anchor: draft.anchor,
      index: 0,
      active: true,
      canLocate: true,
      title: 'Aurora',
      scheme: 'light' as const,
      onNote: vi.fn(),
      onLocate: vi.fn(),
      onAdd: vi.fn(),
      onDiscard: vi.fn(),
      onPickElement: vi.fn(),
      onEvidence: vi.fn(),
    }
    const { container } = mount(createElement(DraftCard, props))
    expect(container.querySelector('.dp-comment.is-draft')).not.toBeNull()
    expect(container.textContent).toContain('Viewport annotation')
    expect(container.textContent).toContain('Draft')
    expect(container.querySelector('.dp-shape-summary')?.textContent).toBe('Box ×1')
    expect(container.querySelector('.dp-comment-note')).not.toBeNull()
    expect(container.querySelector('.dp-resolve')).toBeNull()
    click(buttonByText(container, 'Pick an element'))
    expect(props.onPickElement).toHaveBeenCalledOnce()
    click(container.querySelector('.dp-draft-add')!)
    expect(props.onAdd).toHaveBeenCalledOnce()
    click(container.querySelector('.dp-draft-discard')!)
    expect(props.onDiscard).toHaveBeenCalledOnce()
    click(container.querySelector('.dp-evidence-thumb')!)
    expect(props.onEvidence).toHaveBeenCalledOnce()
  })

  it('renders comments, draft, filters, archive, manual export and footer actions', () => {
    const draft = { comment: comment({ id: 'd1', note: 'draft', anchorKind: 'element' }), anchor: 'element' as const }
    const props = sheetProps({
      comments: [
        comment({ id: 'c1', note: 'open note', selector: '#one' }),
        comment({ id: 'c2', note: 'done note', selector: '#two', resolved: true }),
      ],
      archivedComments: [comment({ id: 'legacy', selector: '#legacy', note: 'old note' })],
      resolution: { c1: false },
      draft,
      canSend: true,
      manualExport: 'MARKDOWN',
      listening: true,
    })
    const { container } = mount(createElement(CommentSheet, props))
    expect(container.querySelector('.dp-sheet')).not.toBeNull()
    expect(container.querySelectorAll('.dp-comment')).toHaveLength(3)
    expect(container.querySelector('.dp-comment.is-draft')).not.toBeNull()
    expect(container.querySelector('.dp-agent-waiting-inline')).not.toBeNull()
    expect(container.querySelector('.dp-stale')).not.toBeNull()
    expect(container.querySelector('.dp-comment-archive summary')?.textContent).toBe('Archived comments (1)')
    expect(container.querySelector<HTMLTextAreaElement>('textarea[aria-label="Comment Markdown"]')?.value).toBe('MARKDOWN')
    expect(container.querySelector('.dp-sheet-foot')?.textContent).toContain('2 open comments will be sent')

    click(container.querySelector('[data-dp-filter="resolved"]')!)
    expect(container.querySelectorAll('.dp-comment')).toHaveLength(1)
    expect(container.querySelector('.dp-comment.is-draft')).toBeNull()
    click(container.querySelector('[data-dp-filter="open"]')!)
    expect(container.querySelectorAll('.dp-comment')).toHaveLength(2)

    click(buttonByText(container, 'Import to this version (1)'))
    expect(props.onImportArchive).toHaveBeenCalledOnce()
    click(buttonByText(container, 'Copy Markdown'))
    expect(props.onCopy).toHaveBeenCalledOnce()
    click(buttonByText(container, 'Send to chat'))
    expect(props.onSend).toHaveBeenCalledOnce()
    click(buttonByLabel(container, 'Close'))
    expect(props.onClose).toHaveBeenCalledOnce()
  })

  it('shows the empty state and routes draft note/add/discard callbacks', () => {
    const empty = mount(createElement(CommentSheet, sheetProps({ comments: [] })))
    expect(empty.container.querySelector('.dp-empty-hint')?.textContent).toContain('No comments yet')
    expect(empty.container.querySelector('.dp-sheet .dp-send')).not.toBeNull()

    const draft = { comment: comment({ id: 'd1', selector: 'body', anchorKind: 'viewport', snapshot: { tag: 'body', text: '', classes: [], styles: {} } }), anchor: 'viewport' as const }
    const props = sheetProps({ draft, canSend: true })
    const { container } = mount(createElement(CommentSheet, props))
    typeInto(container.querySelector<HTMLTextAreaElement>('.dp-comment-note')!, 'draft text')
    expect(props.onDraftNote).toHaveBeenCalledWith('draft text')
    click(container.querySelector('.dp-draft-add')!)
    expect(props.onDraftAdd).toHaveBeenCalledOnce()
    click(container.querySelector('.dp-draft-discard')!)
    expect(props.onDraftDiscard).toHaveBeenCalledOnce()
    click(buttonByLabel(container, 'Show in design'))
    expect(props.onLocate).toHaveBeenCalledWith('d1')
  })
})

describe('VersionsSurface', () => {
  it('lists versions with the current one marked and opens a version', () => {
    const props = versionsProps()
    const { container } = mount(createElement(VersionsSurface, props))
    const rows = container.querySelectorAll('.dp-version-row')
    expect(rows).toHaveLength(2)
    expect(rows[0]?.getAttribute('data-current')).toBe('true')
    expect(rows[0]?.textContent).toContain('v2')
    expect(rows[0]?.textContent).toContain('Current')
    expect(rows[1]?.getAttribute('data-current')).toBe('false')
    expect(rows[1]?.textContent).toContain('v1')
    click(container.querySelector('[data-dp-version-open="r1"]')!)
    expect(props.onOpenVersion).toHaveBeenCalledWith('r1')
    click(buttonByLabel(container, 'Close'))
    expect(props.onClose).toHaveBeenCalledOnce()
  })

  it('shows a version diff, restores open comments and reopens resolved ones', async () => {
    const base = state({
      revision: 'r1',
      version: 1,
      comments: [
        comment({ id: 'c1', selector: '#one', note: 'one' }),
        comment({ id: 'c4', selector: '#four', note: 'carry me', revision: 'r1' }),
        comment({ id: 'c2', selector: '#two', note: 'done', resolved: true }),
      ],
      agentNotes: [note({ id: 'n-old', revision: 'r1' })],
    })
    const props = versionsProps({
      currentComments: [
        comment({ id: 'c1', selector: '#one', note: 'one edited', resolved: true, revision: 'r2' }),
        comment({ id: 'c5', selector: '#new', note: 'new one', revision: 'r2', createdAt: 5_000 }),
      ],
      currentAgentNotes: [],
      viewRevision: 'r1',
      versionState: base,
      versions: [version({ revision: 'r2', version: 2 }), version({ revision: 'r1', version: 1, commentCount: 3 })],
    })
    const { container } = mount(createElement(VersionsSurface, props))
    expect(container.querySelector('.dp-version-detail')).not.toBeNull()
    expect(container.querySelector('.dp-version-banner-label')?.textContent).toContain('Viewing v1 (read-only)')
    expect(container.querySelector('.dp-version-diff')).not.toBeNull()
    expect(container.querySelector('[data-diff-group="added"]')?.textContent).toContain('1 added in current')
    expect(container.querySelector('[data-diff-group="removed"]')?.textContent).toContain('#four')
    expect(container.querySelector('[data-diff-group="resolved"]')?.textContent).toContain('#one')
    expect(container.querySelector('.dp-version-comments')?.textContent).toContain('carry me')

    click(container.querySelector('.dp-version-restore')!)
    expect(props.onRestore).toHaveBeenCalledOnce()
    expect(props.onRestore).toHaveBeenCalledWith(base)

    await act(async () => {
      ;(container.querySelector('.dp-version-reopen') as HTMLButtonElement).click()
      await Promise.resolve()
    })
    expect(props.onReopenComment).toHaveBeenCalledWith('c2')

    click(container.querySelector('.dp-version-back')!)
    expect(props.onBack).toHaveBeenCalledOnce()
  })

  it('renders loading, error and offline states', () => {
    const loading = mount(createElement(VersionsSurface, versionsProps({ viewRevision: 'r1', versionLoading: true })))
    expect(loading.container.querySelector('.dp-version-loading')?.textContent).toContain('Loading version')
    const error = mount(createElement(VersionsSurface, versionsProps({ viewRevision: 'r1', versionError: 'Could not load that version.' })))
    expect(error.container.querySelector('.dp-version-error')?.textContent).toContain('Could not load that version.')
    click(error.container.querySelector('.dp-version-retry')!)
    const offline = mount(createElement(VersionsSurface, versionsProps({ offline: true })))
    expect(offline.container.querySelector('.dp-offline-note')?.textContent).toContain('Version history needs the review service')
  })
})

describe('AgentNotesSurface', () => {
  it('lists notes newest first with revision/latest/resolved context', () => {
    const notes = [
      note({ id: 'n1', revision: 'r1', text: 'old note', createdAt: 1_000 }),
      note({ id: 'n2', revision: 'r2', text: 'current note', createdAt: 3_000, resolvedCommentIds: ['c1', 'missing'] }),
      note({ id: 'n3', revision: 'r2', text: 'latest note', createdAt: 4_000 }),
    ]
    const { container } = mount(
      createElement(AgentNotesSurface, {
        t,
        notes,
        currentRevision: 'r2',
        versions: [version({ revision: 'r2', version: 2 }), version({ revision: 'r1', version: 1 })],
        comments: [comment({ id: 'c1', selector: '#cta' })],
        latestId: 'n3',
        loading: false,
        offline: false,
        onClose: vi.fn(),
        onRetry: vi.fn(),
      }),
    )
    const items = container.querySelectorAll('.dp-agent-note')
    expect(items).toHaveLength(3)
    expect(items[0]?.getAttribute('data-note-id')).toBe('n3')
    expect(items[0]?.textContent).toContain('Latest')
    expect(items[0]?.textContent).toContain('v2')
    expect(items[1]?.textContent).toContain('current note')
    expect(items[1]?.textContent).toContain('Resolved 2 comments')
    expect(items[1]?.textContent).toContain('#cta')
    expect(items[2]?.getAttribute('data-current-revision')).toBe('false')
    expect(items[2]?.textContent).toContain('old note')
  })

  it('renders empty, loading and offline states with retry', () => {
    const empty = mount(
      createElement(AgentNotesSurface, {
        t,
        notes: [],
        currentRevision: 'r2',
        versions: [],
        comments: [],
        latestId: undefined,
        loading: false,
        offline: false,
        onClose: vi.fn(),
        onRetry: vi.fn(),
      }),
    )
    expect(empty.container.querySelector('.dp-empty-hint')?.textContent).toContain('No agent notes yet')
    const loading = mount(
      createElement(AgentNotesSurface, {
        t,
        notes: [],
        currentRevision: 'r2',
        versions: [],
        comments: [],
        latestId: undefined,
        loading: true,
        offline: false,
        onClose: vi.fn(),
        onRetry: vi.fn(),
      }),
    )
    expect(loading.container.querySelector('.dp-notes-loading')?.textContent).toContain('Loading notes')
    const onRetry = vi.fn()
    const offline = mount(
      createElement(AgentNotesSurface, {
        t,
        notes: [],
        currentRevision: 'r2',
        versions: [],
        comments: [],
        latestId: undefined,
        loading: false,
        offline: true,
        onClose: vi.fn(),
        onRetry,
      }),
    )
    expect(offline.container.querySelector('.dp-offline-note')?.textContent).toContain('Agent notes need the review service')
    click(buttonByText(offline.container, 'Retry'))
    expect(onRetry).toHaveBeenCalledOnce()
  })
})

describe('EvidencePreview and ReviewPanel', () => {
  function evidenceSetup() {
    const target = comment({
      selector: '#save',
      shapes: [makeBox({ x: 10, y: 10 }, { x: 80, y: 50 }), makeArrow({ x: 20, y: 20 }, { x: 90, y: 60 })],
      anchorRect: { x: 12, y: 14, w: 90, h: 40 },
      anchorKind: 'element',
    })
    const doc = evidenceDocumentFor(target, { t, title: 'Aurora', scheme: 'light' })
    return { target, doc }
  }

  it('shows the annotated SVG, downloads it and closes on Escape or backdrop', () => {
    const { target, doc } = evidenceSetup()
    const onToast = vi.fn()
    const onClose = vi.fn()
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const { container } = mount(
      createElement(EvidencePreview, { t, document: doc, comment: target, onClose, onToast }),
    )
    const dialog = container.querySelector('[role="dialog"]')
    expect(dialog?.getAttribute('aria-label')).toBe('Screenshot / annotated image')
    const image = container.querySelector<HTMLImageElement>('[data-dp-evidence-image]')!
    expect(image.getAttribute('src')).toMatch(/^data:image\/svg\+xml;charset=utf-8,/)
    expect(container.textContent).toContain('The preview runs in a sandbox')
    expect(container.textContent).toContain('Element #save')

    click(container.querySelector('.dp-evidence-download-svg')!)
    expect(clickSpy).toHaveBeenCalledOnce()
    expect(onToast).toHaveBeenCalledWith(expect.stringContaining('Downloaded'))

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(onClose).toHaveBeenCalledOnce()

    act(() => {
      ;(container.querySelector('[data-dp-evidence-backdrop]') as HTMLElement).dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true }),
      )
    })
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('reports PNG/copy limitations without throwing', async () => {
    const { target, doc } = evidenceSetup()
    class FakeImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        this.onload?.()
      }
    }
    vi.stubGlobal('Image', FakeImage)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const { container } = mount(
      createElement(EvidencePreview, { t, document: doc, comment: target, onClose: vi.fn() }),
    )
    await act(async () => {
      ;(container.querySelector('.dp-evidence-download-png') as HTMLButtonElement).click()
      await new Promise((resolve) => setTimeout(resolve, 5))
    })
    expect(container.querySelector('.dp-evidence-message')?.textContent).toContain('PNG rasterization is unavailable')

    await act(async () => {
      ;(container.querySelector('.dp-evidence-copy') as HTMLButtonElement).click()
      await new Promise((resolve) => setTimeout(resolve, 5))
    })
    expect(container.querySelector('.dp-evidence-message')?.textContent).toContain('Could not copy the image')
  })

  it('ReviewPanel renders its title, count, children, footer and close button', () => {
    const onClose = vi.fn()
    const { container } = mount(
      createElement(ReviewPanel, {
        t,
        surface: 'notes',
        title: 'Agent notes',
        count: '2',
        onClose,
        footer: createElement('div', { className: 'custom-footer' }, 'footer'),
        children: createElement('p', { className: 'custom-child' }, 'body'),
      }),
    )
    expect(container.querySelector('.dp-sheet')?.getAttribute('data-dp-surface')).toBe('notes')
    expect(container.querySelector('.dp-sheet-title')?.textContent).toBe('Agent notes')
    expect(container.querySelector('.dp-sheet-count')?.textContent).toBe('2')
    expect(container.querySelector('.custom-child')?.textContent).toBe('body')
    expect(container.querySelector('.custom-footer')?.textContent).toBe('footer')
    click(buttonByLabel(container, 'Close'))
    expect(onClose).toHaveBeenCalledOnce()
  })
})

describe('Toolbar compatibility and feedback evidence', () => {
  it('keeps the 0.4.0 toolbar controls and labels while annotation/comments moved to the header', () => {
    const props = {
      t,
      device: 'desktop' as const,
      onDevice: vi.fn(),
      fixed: true,
      fit: false,
      zoom: 0.75,
      onFit: vi.fn(),
      onZoom: vi.fn(),
      tweakCount: 3,
      tweaksOpen: false,
      onToggleTweaks: vi.fn(),
      variant: { count: 2, index: 0, name: 'Compact' },
      language: 'zh' as const,
      onLanguage: vi.fn(),
      onReload: vi.fn(),
    }
    const { container } = mount(createElement(Toolbar, props))
    expect(container.querySelector('.dp-toolbar')).not.toBeNull()
    expect(container.querySelector('.dp-toolbar .dp-send')).toBeNull()
    expect(container.querySelector('.dp-variant')?.textContent).toBe('Compact')
    click(buttonByLabel(container, 'Mobile'))
    expect(props.onDevice).toHaveBeenCalledWith('mobile')
    click(buttonByLabel(container, 'Fit to width'))
    expect(props.onFit).toHaveBeenCalledOnce()
    click(buttonByLabel(container, 'Reload'))
    expect(props.onReload).toHaveBeenCalledOnce()
    click(buttonByLabel(container, 'Design controls'))
    expect(props.onToggleTweaks).toHaveBeenCalledOnce()
    expect(container.querySelector('.dp-lang')).not.toBeNull()
    expect([...container.querySelectorAll('button')].some((button) => button.getAttribute('aria-label') === 'Review')).toBe(false)
  })

  it('includes revision, evidence, threads and resolution in the Markdown feedback', () => {
    const text = buildFeedback({
      t,
      path: 'designs/a.design.html',
      revision: 'r1',
      viewport: '1280×800 (100%)',
      scheme: 'light',
      variant: null,
      tweaks: [],
      comments: [
        comment({
          note: 'Align the CTA',
          shapes: [makeBox({ x: 1, y: 2 }, { x: 20, y: 30 }), makeArrow({ x: 5, y: 5 }, { x: 40, y: 40 })],
          thread: [reply({ text: 'Done in v2' }), { id: 'r2', author: 'user', text: 'Still tight', createdAt: 2_500 }],
          resolved: true,
          resolvedBy: 'agent',
          resolvedNote: 'Fixed',
        }),
      ],
      resolution: {},
    })
    expect(text).toContain('Revision: r1')
    expect(text).toContain('Status: Resolved by Agent — Note: Fixed')
    expect(text).toContain('Drawn evidence: Box box (1,2,19,28); Arrow arrow (5,5)->(40,40)')
    expect(text).toContain('Replies:')
    expect(text).toContain('- Agent: Done in v2')
    expect(text).toContain('- You: Still tight')
  })
})
