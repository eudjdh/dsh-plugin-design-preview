import { describe, expect, it } from 'vitest'
import {
  addressBasename,
  commentKeyOf,
  fileAddressOf,
  isDesignPath,
  isHtmlFileAddress,
  parseFileAddress,
  revisionOf,
} from '../src/shared/address.ts'

describe('parseFileAddress', () => {
  it('parses a relative session path', () => {
    const ref = parseFileAddress('dsh-resource://file/session/s1/design/login.design.html')
    expect(ref).toEqual({
      sessionId: 's1',
      path: 'design/login.design.html',
      address: 'dsh-resource://file/session/s1/design/login.design.html',
    })
  })

  it('preserves a leading slash of an absolute path', () => {
    const ref = parseFileAddress('dsh-resource://file/session/s//etc/hosts')
    expect(ref?.path).toBe('/etc/hosts')
  })

  it('decodes encoded segments', () => {
    const ref = parseFileAddress('dsh-resource://file/session/s1/my%20designs/a%20b.design.html')
    expect(ref?.path).toBe('my designs/a b.design.html')
  })

  it('keeps a literal colon decoded', () => {
    const ref = parseFileAddress('dsh-resource://file/session/s1/C:/work/a.html')
    expect(ref?.path).toBe('C:/work/a.html')
  })

  it('rejects another scope, another scheme, and empty paths', () => {
    expect(parseFileAddress('dsh-resource://file/absolute/tmp/a.html')).toBeUndefined()
    expect(parseFileAddress('https://example.com/a.html')).toBeUndefined()
    expect(parseFileAddress('dsh-resource://file/session/s1/')).toBeUndefined()
  })
})

describe('basename and naming', () => {
  it('reads the decoded basename', () => {
    expect(addressBasename('dsh-resource://file/session/s1/a/b%20c.design.html')).toBe('b c.design.html')
  })

  it('detects the design suffix case-insensitively', () => {
    expect(isDesignPath('a/b.DESIGN.HTML')).toBe(true)
    expect(isDesignPath('a/b.html')).toBe(false)
  })

  it('accepts only html file addresses for the menu entry', () => {
    expect(isHtmlFileAddress('dsh-resource://file/session/s1/a/b.html')).toBe(true)
    expect(isHtmlFileAddress('dsh-resource://file/session/s1/a/b.css')).toBe(false)
    expect(isHtmlFileAddress('sidebar://guide')).toBe(false)
  })
})

describe('commentKeyOf', () => {
  it('prefers the absolute path so sessions share comments', () => {
    expect(commentKeyOf('/w/a.design.html', 'dsh-resource://x')).toBe('abs:/w/a.design.html')
    expect(commentKeyOf(undefined, 'dsh-resource://x')).toBe('addr:dsh-resource://x')
  })

  it('separates comments by content revision', () => {
    const v1 = revisionOf('<h1>v1</h1>')
    const v2 = revisionOf('<h1>v2</h1>')
    expect(v1).not.toBe(v2)
    expect(commentKeyOf('/w/a.design.html', 'x', v1)).toBe(`abs:/w/a.design.html#${v1}`)
    expect(commentKeyOf('/w/a.design.html', 'x', v1)).not.toBe(commentKeyOf('/w/a.design.html', 'x', v2))
    expect(commentKeyOf('/w/a.design.html', 'x')).toBe('abs:/w/a.design.html')
  })
})

describe('revisionOf', () => {
  it('is stable for identical text and changes with the content', () => {
    expect(revisionOf('<main>same</main>')).toBe(revisionOf('<main>same</main>'))
    expect(revisionOf('<main>v1</main>')).not.toBe(revisionOf('<main>v2</main>'))
  })
})

describe('fileAddressOf', () => {
  it('round-trips a relative path', () => {
    const address = fileAddressOf('s1', 'design/login.design.html')
    expect(address).toBe('dsh-resource://file/session/s1/design/login.design.html')
    expect(parseFileAddress(address)?.path).toBe('design/login.design.html')
  })

  it('round-trips an absolute path and encodes spaces', () => {
    const address = fileAddressOf('s1', '/home/tom/my designs/a b.design.html')
    expect(address).toContain('my%20designs')
    expect(parseFileAddress(address)).toEqual({
      sessionId: 's1',
      path: '/home/tom/my designs/a b.design.html',
      address,
    })
  })

  it('keeps a literal colon', () => {
    expect(parseFileAddress(fileAddressOf('s1', 'C:/work/a.html'))?.path).toBe('C:/work/a.html')
  })
})
