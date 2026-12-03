import { describe, expect, it } from 'vitest'
import { parseDesignFence } from '../src/client/fence.ts'

describe('parseDesignFence', () => {
  it('reads a bare path', () => {
    expect(parseDesignFence('  fixtures/basic.design.html\n')).toEqual({
      path: 'fixtures/basic.design.html',
    })
  })

  it('reads key lines and keeps a title', () => {
    expect(parseDesignFence('path: design/a.html\ntitle: Login\nheight: 560')).toEqual({
      path: 'design/a.html',
      title: 'Login',
      height: 560,
    })
  })

  it('reads a JSON body', () => {
    expect(parseDesignFence('{"path":"a.html","title":"A","height":500}')).toEqual({
      path: 'a.html',
      title: 'A',
      height: 500,
    })
  })

  it('clamps the height', () => {
    expect(parseDesignFence('path: a.html\nheight: 100')?.height).toBe(360)
    expect(parseDesignFence('path: a.html\nheight: 5000')?.height).toBe(900)
  })

  it('strips surrounding quotes and accepts htm/uppercase', () => {
    expect(parseDesignFence('"my design.HTM"')?.path).toBe('my design.HTM')
    expect(parseDesignFence('path: "a b.design.html"')?.path).toBe('a b.design.html')
  })

  it('rejects empty, non-html, oversized and HTML bodies', () => {
    expect(parseDesignFence('')).toBeNull()
    expect(parseDesignFence('not a file')).toBeNull()
    expect(parseDesignFence('styles/a.css')).toBeNull()
    expect(parseDesignFence('<html><body>hi</body></html>')).toBeNull()
    expect(parseDesignFence('a'.repeat(5000))).toBeNull()
    expect(parseDesignFence('{"path":"a.css"}')).toBeNull()
  })

  it('ignores an empty title and a non-numeric height', () => {
    expect(parseDesignFence('path: a.html\ntitle:\nheight: tall')).toEqual({ path: 'a.html' })
  })
})
