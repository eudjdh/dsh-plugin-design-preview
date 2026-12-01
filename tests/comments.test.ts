import { beforeEach, describe, expect, it } from 'vitest'
import { commentsSnapshot, loadComments, setCommentsStore, storeComments, subscribeComments } from '../src/client/comments.ts'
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
    storeComments('abs:/a.design.html', [sample])
    expect(loadComments('abs:/a.design.html')).toEqual([sample])
    expect(loadComments('abs:/b.design.html')).toEqual([])
  })

  it('ignores malformed entries and a corrupt document', () => {
    window.localStorage.setItem('dsh.designPreview.comments:abs:/x', JSON.stringify({ v: 1, comments: [sample, { id: 3 }] }))
    expect(loadComments('abs:/x')).toEqual([sample])
    window.localStorage.setItem('dsh.designPreview.comments:abs:/y', '{not json')
    expect(loadComments('abs:/y')).toEqual([])
  })

  it('survives a disabled storage backend', () => {
    const original = window.localStorage.setItem.bind(window.localStorage)
    window.localStorage.setItem = () => {
      throw new Error('quota')
    }
    expect(() => storeComments('abs:/z', [sample])).not.toThrow()
    window.localStorage.setItem = original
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
