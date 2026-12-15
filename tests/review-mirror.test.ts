/** The non-logging review mirror: path mapping, parsing, mirror-first reads. */
import { describe, expect, it, vi } from 'vitest'
import {
  createReviewTransport,
  parseReviewMirror,
  reviewMirrorPath,
} from '../src/client/review-client.ts'
import type { DesignContext } from '../src/client/platform.ts'
import type { ReviewComment, ReviewState, ReviewVersion } from '../src/shared/review.ts'

const designPath = '/data/workspace/designs/aurora-dashboard.design.html'
const revision = 'rev-1'

function comment(id: string): ReviewComment {
  return {
    id,
    kind: 'element',
    selector: `#${id}`,
    snapshot: { tag: 'button', text: 'Save', classes: ['primary'], styles: { color: 'red' } },
    note: 'Make it bigger',
    createdAt: 1000,
    revision,
    createdBy: 'user',
  }
}

function state(overrides: Partial<ReviewState> = {}): ReviewState {
  const version: ReviewVersion = {
    revision,
    version: 1,
    designPath,
    createdAt: 1000,
    commentCount: 1,
    resolvedCount: 0,
  }
  return {
    designPath,
    revision,
    version: 1,
    comments: [comment('c1')],
    agentNotes: [],
    versions: [version],
    updatedAt: 1000,
    ...overrides,
  }
}

function mirrorText(revisionState: ReviewState): string {
  return JSON.stringify({
    v: 1,
    designPath,
    versions: revisionState.versions,
    states: { [revisionState.revision]: revisionState },
  })
}

function mirrorContext(options: { mirror?: string; commandState?: ReviewState } = {}) {
  const readBytes = vi.fn(async () =>
    options.mirror === undefined
      ? { ok: false as const, error: { code: 'workspace-file/not-found', message: 'mirror missing' } }
      : {
          ok: true as const,
          value: {
            data: new TextEncoder().encode(options.mirror),
            absolutePath: designPath,
            version: 'v1',
            eof: true,
          },
        },
  )
  const execute = vi.fn(async (..._args: unknown[]) => ({
    ok: true as const,
    value: {
      result: {
        kind: 'success' as const,
        text: JSON.stringify({ ok: true, state: options.commandState ?? state() }),
      },
    },
  }))
  const ctx = {
    remote: {
      workspaceFiles: { readBytes },
      commands: { execute },
    },
  } as unknown as DesignContext
  return { ctx, readBytes, execute }
}

describe('review mirror', () => {
  it('maps workspace-relative design paths to the mirror path', () => {
    expect(reviewMirrorPath('designs/aurora-dashboard.design.html')).toBe(
      'designs/.design-preview/aurora-dashboard.design.html.review.json',
    )
    expect(reviewMirrorPath('aurora-dashboard.design.html')).toBe(
      '.design-preview/aurora-dashboard.design.html.review.json',
    )
    expect(reviewMirrorPath('./designs/a.design.html')).toBe(
      'designs/.design-preview/a.design.html.review.json',
    )
    expect(reviewMirrorPath('/abs/designs/a.design.html')).toBe(
      '/abs/designs/.design-preview/a.design.html.review.json',
    )
    expect(reviewMirrorPath('dsh-resource://x')).toBeUndefined()
  })

  it('parses a mirror and picks the requested or newest revision', () => {
    const requested = parseReviewMirror(mirrorText(state()), revision)
    expect(requested.ok).toBe(true)
    expect(requested.state?.comments[0]?.id).toBe('c1')
    const fallback = parseReviewMirror(mirrorText(state()), 'missing-rev')
    expect(fallback.ok).toBe(true)
    expect(fallback.state?.revision).toBe(revision)
    expect(parseReviewMirror('not json').ok).toBe(false)
    expect(parseReviewMirror(JSON.stringify({ v: 1, states: {} })).ok).toBe(false)
  })

  it('prefers the mirror over the command for state reads', async () => {
    const { ctx, readBytes, execute } = mirrorContext({ mirror: mirrorText(state()) })
    const transport = createReviewTransport(ctx, 'session-1', {
      workspacePath: 'designs/aurora-dashboard.design.html',
    })
    expect(transport?.available).toBe(true)
    const response = await transport!.request({ action: 'state', designPath, revision })
    expect(response.ok).toBe(true)
    expect(response.state?.comments[0]?.id).toBe('c1')
    expect(readBytes).toHaveBeenCalledWith(
      'session-1',
      'designs/.design-preview/aurora-dashboard.design.html.review.json',
      {},
      expect.any(AbortSignal),
    )
    expect(execute).not.toHaveBeenCalled()
  })

  it('falls back to the design-preview command when the mirror is missing', async () => {
    const { ctx, readBytes, execute } = mirrorContext({ commandState: state() })
    const transport = createReviewTransport(ctx, 'session-1', {
      workspacePath: 'designs/aurora-dashboard.design.html',
    })
    const response = await transport!.request({ action: 'state', designPath, revision })
    expect(response.ok).toBe(true)
    expect(readBytes).toHaveBeenCalledTimes(1)
    expect(execute).toHaveBeenCalledTimes(1)
    expect(String(execute.mock.calls[0]?.[1] ?? '')).toContain('/design-preview ')
  })

  it('uses the command directly when no workspace path is known', async () => {
    const { ctx, readBytes, execute } = mirrorContext({ mirror: mirrorText(state()) })
    const transport = createReviewTransport(ctx, 'session-1')
    const response = await transport!.request({ action: 'state', designPath, revision })
    expect(response.ok).toBe(true)
    expect(readBytes).not.toHaveBeenCalled()
    expect(execute).toHaveBeenCalledTimes(1)
  })

  it('keeps writes on the command even when the mirror is readable', async () => {
    const { ctx, readBytes, execute } = mirrorContext({ mirror: mirrorText(state()) })
    const transport = createReviewTransport(ctx, 'session-1', {
      workspacePath: 'designs/aurora-dashboard.design.html',
    })
    await transport!.request({
      action: 'resolve',
      designPath,
      revision,
      commentIds: ['c1'],
      note: 'fixed',
    })
    expect(readBytes).not.toHaveBeenCalled()
    expect(execute).toHaveBeenCalledTimes(1)
  })
})

describe('review sync loop guard', () => {
  it('does not schedule repeated syncs when mirror state equals the local comments', async () => {
    const { ReviewSyncController } = await import('../src/client/review-sync.ts')
    const hostState = state()
    let local: ReviewComment[] = hostState.comments.map((entry) => ({ ...entry }))
    const actions: string[] = []
    const transport = {
      available: true,
      async request(request: { action: string }) {
        actions.push(request.action)
        if (request.action === 'sync' || request.action === 'state') {
          return { ok: true as const, state: hostState }
        }
        return { ok: true as const, state: hostState }
      },
    }
    const controller = new ReviewSyncController({
      transport,
      designPath,
      revision,
      syncDelayMs: 20,
      callbacks: {
        getComments: () => local,
        setComments: (next) => {
          local = [...next]
        },
        onRemote: () => {},
        onStatus: () => {},
      },
    })
    controller.start()
    await new Promise((resolve) => setTimeout(resolve, 80))
    controller.setVisible(true)
    await new Promise((resolve) => setTimeout(resolve, 250))
    controller.stop()
    const syncs = actions.filter((action) => action === 'sync').length
    expect(syncs).toBe(0)
    expect(actions.filter((action) => action === 'presence').length).toBe(0)
  })
})

describe('review sync deletion race', () => {
  it('does not resurrect a deleted comment when the accepted sync still reports it', async () => {
    const { ReviewSyncController } = await import('../src/client/review-sync.ts')
    const hostState = state()
    const staleState = state({ comments: [comment('c1')] })
    let local: ReviewComment[] = hostState.comments.map((entry) => ({ ...entry }))
    const syncPayloads: ReviewComment[][] = []
    let staleSyncs = 1
    const transport = {
      available: true,
      async request(request: { action: string; comments?: readonly ReviewComment[] }) {
        if (request.action === 'state') return { ok: true as const, state: staleSyncs > 0 ? staleState : state({ comments: [] }) }
        if (request.action === 'sync') {
          syncPayloads.push([...(request.comments ?? [])])
          const resultState = staleSyncs > 0 ? staleState : state({ comments: [] })
          staleSyncs -= 1
          return { ok: true as const, state: resultState }
        }
        return { ok: true as const }
      },
    }
    const controller = new ReviewSyncController({
      transport,
      designPath,
      revision,
      syncDelayMs: 10,
      callbacks: {
        getComments: () => local,
        setComments: (next) => {
          local = [...next]
        },
        onRemote: () => {},
        onStatus: () => {},
      },
    })
    controller.start()
    await new Promise((resolve) => setTimeout(resolve, 60))
    local = []
    controller.localChanged(local)
    await new Promise((resolve) => setTimeout(resolve, 250))
    controller.stop()
    expect(syncPayloads.length).toBeGreaterThanOrEqual(1)
    expect(syncPayloads.every((payload) => payload.length === 0)).toBe(true)
    expect(local.length).toBe(0)
  })
})
