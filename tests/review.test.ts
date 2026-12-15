/** Host review loop: the store, the session command and the agent tool. */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ReviewStore,
  registerReviewCommand,
  registerReviewTool,
  reviewMirrorPath,
} from '../src/host/review.ts'
import type {
  ReviewCommandRegistry,
  ReviewToolDefinition,
  ReviewToolRegistry,
} from '../src/host/review.ts'
import type { ReviewComment, ReviewState } from '../src/shared/review.ts'

const designPath = 'designs/example.design.html'
const revision = 'rev-1'

function comment(id: string, note = 'Make this bigger'): ReviewComment {
  return {
    id,
    kind: 'element',
    selector: `#${id}`,
    snapshot: { tag: 'button', text: 'Save', classes: ['primary'], styles: { color: 'red' } },
    note,
    createdAt: 1000,
    view: { device: 'desktop', width: 1280, height: 800, scale: 1, fit: true, scheme: 'light' },
    createdBy: 'user',
  }
}

describe('ReviewStore', () => {
  let dir: string
  let store: ReviewStore

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'design-review-'))
    store = new ReviewStore(join(dir, 'reviews.json'))
  })

  afterEach(() => {
    store.dispose()
    rmSync(dir, { recursive: true, force: true })
  })

  it('syncs comments for a revision and reports versions', () => {
    const state = store.sync(designPath, revision, [comment('c1'), comment('c2')])
    expect(state.comments).toHaveLength(2)
    expect(state.revision).toBe(revision)
    expect(store.versions(designPath).map((entry) => entry.revision)).toEqual([revision])
    expect(store.versions(designPath)[0]?.commentCount).toBe(2)
  })

  it('threads a reply and distinguishes user/agent authors', () => {
    store.sync(designPath, revision, [comment('c1')])
    const state = store.reply(designPath, revision, 'c1', 'Done, see v2', 'agent')
    expect(state.comments[0]?.thread?.[0]).toMatchObject({ author: 'agent', text: 'Done, see v2' })
  })

  it('resolves with a note and reopens', () => {
    store.sync(designPath, revision, [comment('c1')])
    const resolved = store.resolve(designPath, revision, ['c1'], 'Fixed in v2')
    expect(resolved.comments[0]).toMatchObject({ resolved: true })
    expect(resolved.comments[0]?.resolvedBy).toBe('user')
    expect(resolved.comments[0]?.resolvedNote).toBe('Fixed in v2')
    const reopened = store.resolve(designPath, revision, ['c1'], undefined, true)
    expect(reopened.comments[0]?.resolved).toBe(false)
  })

  it('records an agent note and resolves the addressed comments', () => {
    store.sync(designPath, revision, [comment('c1'), comment('c2')])
    const state = store.note(designPath, revision, 'I fixed the button and the spacing.', ['c1'])
    expect(state.agentNotes).toHaveLength(1)
    expect(state.agentNotes[0]?.text).toBe('I fixed the button and the spacing.')
    expect(state.comments.find((entry) => entry.id === 'c1')?.resolved).toBe(true)
    expect(state.comments.find((entry) => entry.id === 'c2')?.resolved).toBeFalsy()
  })

  it('mirrors the design review state next to the design', () => {
    const design = join(dir, 'workspace', 'designs', 'aurora-dashboard.design.html')
    store.sync(design, revision, [comment('c1')])
    store.note(design, revision, 'v2 ready')
    const mirror = reviewMirrorPath(design)
    expect(existsSync(mirror)).toBe(true)
    const parsed = JSON.parse(readFileSync(mirror, 'utf8')) as {
      v: number
      designPath: string
      states: Record<string, ReviewState>
      versions: unknown[]
    }
    expect(parsed.v).toBe(1)
    expect(parsed.designPath).toBe(design)
    expect(parsed.states[revision]?.comments[0]?.id).toBe('c1')
    expect(parsed.states[revision]?.agentNotes[0]?.text).toBe('v2 ready')
  })

  it('can disable mirroring with DSH_DESIGN_PREVIEW_MIRROR=0', () => {
    const design = join(dir, 'workspace', 'designs', 'off.design.html')
    const previous = process.env.DSH_DESIGN_PREVIEW_MIRROR
    process.env.DSH_DESIGN_PREVIEW_MIRROR = '0'
    try {
      store.sync(design, revision, [comment('c1')])
      expect(existsSync(reviewMirrorPath(design))).toBe(false)
    } finally {
      if (previous === undefined) delete process.env.DSH_DESIGN_PREVIEW_MIRROR
      else process.env.DSH_DESIGN_PREVIEW_MIRROR = previous
    }
  })

  it('persists across a new store instance', () => {
    store.sync(designPath, revision, [comment('c1')])
    store.note(designPath, revision, 'v2 is ready')
    const second = new ReviewStore(join(dir, 'reviews.json'))
    const state = second.read(designPath, revision)
    expect(state.comments).toHaveLength(1)
    expect(state.agentNotes[0]?.text).toBe('v2 is ready')
    second.dispose()
  })

  it('wakes wait() on new comments and not on an unchanged sync', async () => {
    store.sync(designPath, revision, [comment('c1')])
    const controller = new AbortController()
    let settled = false
    const waiting = store.wait(designPath, revision, 5_000, controller.signal).then((state) => {
      settled = true
      return state
    })
    store.sync(designPath, revision, [comment('c1')])
    await Promise.resolve()
    expect(settled).toBe(false)
    store.sync(designPath, revision, [comment('c1'), comment('c2')])
    const state = await waiting
    expect(state.comments).toHaveLength(2)
    controller.abort()
  })

  it('times out with the current state', async () => {
    store.sync(designPath, revision, [comment('c1')])
    const state = await store.wait(designPath, revision, 20)
    expect(state.comments).toHaveLength(1)
  })

  it('records presence without draft content', () => {
    store.sync(designPath, revision, [comment('c1')])
    const state = store.presence(designPath, revision, { viewers: 1, visible: true, drafts: 2 })
    expect(state.presence).toMatchObject({ viewers: 1, visible: true, drafts: 2 })
  })

  it('handles state/sync/versions requests on the shared entry point', () => {
    const synced = store.handle({ action: 'sync', designPath, revision, comments: [comment('c1')] })
    expect(synced.ok).toBe(true)
    const read = store.handle({ action: 'state', designPath, revision })
    expect(read.state?.comments).toHaveLength(1)
    const versions = store.handle({ action: 'versions', designPath })
    expect(versions.versions).toHaveLength(1)
  })
})

describe('design_preview agent tool', () => {
  let dir: string
  let store: ReviewStore
  let definition: ReviewToolDefinition | undefined

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'design-review-tool-'))
    store = new ReviewStore(join(dir, 'reviews.json'))
    definition = undefined
  })

  afterEach(() => {
    store.dispose()
    rmSync(dir, { recursive: true, force: true })
  })

  function register(): ReviewToolDefinition {
    const registry: ReviewToolRegistry = {
      register(tool) {
        definition = tool
        return () => {
          definition = undefined
        }
      },
    }
    registerReviewTool(registry, store)
    if (!definition) throw new Error('tool was not registered')
    return definition
  }

  it('registers design_preview and reads the state', async () => {
    const tool = register()
    expect(tool.name).toBe('design_preview')
    store.sync(designPath, revision, [comment('c1')])
    const result = (await tool.execute({ action: 'read', designPath }, {})) as {
      ok: boolean
      state?: ReviewState
    }
    expect(result.ok).toBe(true)
    expect(result.state?.comments).toHaveLength(1)
  })

  it('resolves and notes through the tool', async () => {
    const tool = register()
    store.sync(designPath, revision, [comment('c1')])
    const noted = (await tool.execute(
      { action: 'note', designPath, revision, text: 'Fixed', commentIds: ['c1'] },
      {},
    )) as { ok: boolean; state?: ReviewState }
    expect(noted.ok).toBe(true)
    expect(noted.state?.agentNotes[0]?.text).toBe('Fixed')
    expect(noted.state?.comments[0]?.resolved).toBe(true)
  })

  it('waits for the next comment', async () => {
    const tool = register()
    store.sync(designPath, revision, [comment('c1')])
    const pending = tool.execute(
      { action: 'wait', designPath, revision, timeoutMs: 2_000 },
      { signal: new AbortController().signal },
    ) as Promise<{ ok: boolean; state?: ReviewState }>
    store.sync(designPath, revision, [comment('c1'), comment('c2')])
    const { state } = await pending
    expect(state?.comments).toHaveLength(2)
  })

  it('targets the latest real revision when revision is omitted', async () => {
    const tool = register()
    const abs = '/tmp/workspace/documents/aurora-dashboard.design.html'
    store.sync(abs, 'rev-1', [comment('c1')])
    const noted = (await tool.execute({ action: 'note', designPath: abs, text: 'Fixed' }, {})) as {
      ok: boolean
      state?: ReviewState
    }
    expect(noted.state?.revision).toBe('rev-1')
    expect(noted.state?.agentNotes[0]?.text).toBe('Fixed')
    expect(store.versions(abs).map((entry) => entry.revision)).toEqual(['rev-1'])
  })

  it('resolves a workspace-relative path to the browser absolute key', async () => {
    const tool = register()
    const abs = '/tmp/workspace/documents/aurora-dashboard.design.html'
    store.sync(abs, 'rev-1', [comment('c1')])
    const read = (await tool.execute(
      { action: 'read', designPath: 'designs/aurora-dashboard.design.html' },
      {},
    )) as { ok: boolean; state?: ReviewState }
    expect(read.state?.revision).toBe('rev-1')
    expect(read.state?.comments).toHaveLength(1)
    expect(read.state?.designPath).toBe(abs)
    const noted = (await tool.execute(
      { action: 'note', designPath: 'aurora-dashboard.design.html', text: 'Done', commentIds: ['c1'] },
      {},
    )) as { ok: boolean; state?: ReviewState }
    expect(noted.state?.revision).toBe('rev-1')
    expect(noted.state?.comments[0]?.resolved).toBe(true)
  })

  it('returns lossless JSON after reopen/read/note', async () => {
    const tool = register()
    store.sync(designPath, revision, [comment('c1')])
    await tool.execute({ action: 'resolve', designPath, revision, commentIds: ['c1'], reopen: true }, {})
    const read = (await tool.execute({ action: 'read', designPath, revision }, {})) as {
      state: ReviewState
    }
    expect(JSON.parse(JSON.stringify(read))).toEqual(read)
    expect('resolvedAt' in read.state.comments[0]!).toBe(false)
    expect('resolvedNote' in read.state.comments[0]!).toBe(false)
    const noted = (await tool.execute(
      { action: 'note', designPath, revision, text: 'Reopened and fixed' },
      {},
    )) as { state: ReviewState }
    expect(JSON.parse(JSON.stringify(noted))).toEqual(noted)
  })

  it('rejects a missing designPath', async () => {
    const tool = register()
    const result = (await tool.execute({ action: 'read' }, {})) as { ok: boolean; error?: string }
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/designPath/)
  })
})

describe('design-preview session command', () => {
  let dir: string
  let store: ReviewStore
  let command:
    | {
        handler: (invocation: { rawInput?: string }) => unknown
      }
    | undefined

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'design-review-command-'))
    store = new ReviewStore(join(dir, 'reviews.json'))
    command = undefined
  })

  afterEach(() => {
    store.dispose()
    rmSync(dir, { recursive: true, force: true })
  })

  function register(): NonNullable<typeof command> {
    const registry: ReviewCommandRegistry = {
      register(definition) {
        command = definition
        return () => {
          command = undefined
        }
      },
    }
    registerReviewCommand(registry, store)
    if (!command) throw new Error('command was not registered')
    return command
  }

  it('returns the state as JSON in the success result text', () => {
    const registered = register()
    store.sync(designPath, revision, [comment('c1')])
    const raw = registered.handler({
      rawInput: JSON.stringify({ action: 'state', designPath, revision }),
    }) as { kind: string; text: string }
    expect(raw.kind).toBe('success')
    const response = JSON.parse(raw.text) as { ok: boolean; state: ReviewState }
    expect(response.ok).toBe(true)
    expect(response.state.comments[0]?.id).toBe('c1')
  })

  it('reports invalid JSON as an error', () => {
    const registered = register()
    const raw = registered.handler({ rawInput: 'not json' }) as { kind: string; text: string }
    expect(raw.kind).toBe('error')
    expect(raw.text).toMatch(/invalid JSON/)
  })
})
