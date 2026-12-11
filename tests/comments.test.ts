import { beforeEach, describe, expect, it, vi } from 'vitest'
import { commentsSnapshot, hasUnsavedComments, loadComments, mergeArchivedComments, retrySavingComments, setCommentsStore, subscribeComments } from '../src/client/comments.ts'
import { MAX_COMMENTS } from '../src/shared/constants.ts'
import type { DesignComment } from '../src/shared/types.ts'

const sample: DesignComment = {
  id: 'c1',
  kind: 'element',
  selector: 'button.cta',
  snapshot: { tag: 'button', text: 'Sign in', classes: ['cta'], styles: { display: 'block' } },
  note: 'make it wider',
  createdAt: 10,
}

describe('comment storage', () => {
  beforeEach(() => window.localStorage.clear())

  it('round-trips comments per key', () => {
    setCommentsStore('abs:/a.design.html', [sample])
    expect(loadComments('abs:/a.design.html')).toEqual([sample])
    expect(loadComments('abs:/b.design.html')).toEqual([])
  })

  it('ignores malformed entries and a corrupt document', () => {
    window.localStorage.setItem('dsh.designPreview.comments:abs:/x', JSON.stringify({ v: 1, comments: [sample, { id: 3 }] }))
    expect(loadComments('abs:/x')).toEqual([sample])
    window.localStorage.setItem('dsh.designPreview.comments:abs:/y', '{not json')
    expect(loadComments('abs:/y')).toEqual([])
  })

  it('loads valid comments after an individual storage key fails to decode', () => {
    const key = 'abs:/malformed-key.design.html#v1'
    const prefix = `dsh.designPreview.comment:${encodeURIComponent(key)}:`
    window.localStorage.setItem(prefix + '%broken', '{}')
    window.localStorage.setItem(prefix + sample.id, JSON.stringify(sample))
    expect(loadComments(key)).toEqual([sample])

    const next = { ...sample, id: 'c2', createdAt: 20 }
    setCommentsStore(key, (comments) => [...comments, next])
    expect(commentsSnapshot(key)).toEqual([sample, next])
    expect(loadComments(key)).toEqual([sample, next])
    expect(hasUnsavedComments(key)).toBe(false)
  })

  it('reports edits held in memory and persists them again when storage recovers', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    try {
      setCommentsStore('abs:/z', [sample])
      expect(commentsSnapshot('abs:/z')).toEqual([sample])
      expect(hasUnsavedComments('abs:/z')).toBe(true)
      expect(loadComments('abs:/z')).toEqual([])
    } finally {
      spy.mockRestore()
    }
    retrySavingComments('abs:/z')
    expect(hasUnsavedComments('abs:/z')).toBe(false)
    expect(loadComments('abs:/z')).toEqual([sample])
  })

  it('merges writes and deletions by ID even if another tab change has not been delivered', () => {
    const key = 'abs:/shared.design.html#rev'
    const otherId = 'c2'
    const storage = window.localStorage
    const itemKey = (id: string) => `dsh.designPreview.comment:${encodeURIComponent(key)}:${id}`
    const legacy = { ...sample, id: 'legacy' }
    storage.setItem(`dsh.designPreview.comments:${key}`, JSON.stringify({ v: 1, comments: [legacy] }))
    setCommentsStore(key, (previous) => [...previous, sample])
    const other = { ...sample, id: otherId, note: 'written in another tab' }

    // This write has reached storage, but the editing tab still has its old snapshot.
    storage.setItem(itemKey(otherId), JSON.stringify(other))
    const edited = { ...sample, note: 'edited locally' }
    setCommentsStore(key, (previous) => previous.map((comment) => comment.id === sample.id ? edited : comment))
    expect(loadComments(key)).toEqual([edited, other, legacy])

    storage.setItem(itemKey(otherId), 'null')
    setCommentsStore(key, (previous) => previous.filter(({ id }) => id !== 'legacy'))
    window.dispatchEvent(new StorageEvent('storage', { key: itemKey(otherId), newValue: JSON.stringify(other), storageArea: storage }))
    expect(commentsSnapshot(key)).toEqual([edited])
    expect(loadComments(key)).toEqual([edited])
  })
})

describe('in-page comment store', () => {
  it('shares one list between subscribers of the same key', () => {
    const seen: unknown[] = []
    const off = subscribeComments('abs:/shared', () => seen.push(commentsSnapshot('abs:/shared')))
    setCommentsStore('abs:/shared', [sample])
    setCommentsStore('abs:/shared', (previous) => [...previous, { ...sample, id: 'c2' }])
    off()
    expect(seen.length).toBe(2)
    expect((seen[1] as typeof sample[]).length).toBe(2)
  })

  it('leaves other keys alone', () => {
    setCommentsStore('abs:/one', [sample])
    expect(commentsSnapshot('abs:/two')).toEqual([])
  })
})

describe('legacy comment import', () => {
  it('keeps edited comments and imports each missing archived comment once', () => {
    const current = [{ ...sample, note: 'edited for the current revision' }]
    const missing = { ...sample, id: 'archived' }
    const archived = [sample, missing, missing]
    expect(mergeArchivedComments(current, archived)).toEqual([...current, missing])
    expect(archived).toEqual([sample, missing, missing])
  })

  it('keeps existing comments when there is only room for part of the archive', () => {
    const current = Array.from({ length: MAX_COMMENTS - 1 }, (_, index) => ({ ...sample, id: `current-${index}` }))
    const archived = [sample, { ...sample, id: 'overflow' }]
    expect(mergeArchivedComments(current, archived)).toEqual([...current, sample])
  })
})
