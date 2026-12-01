import { beforeEach, describe, expect, it } from 'vitest'
import { resolveElement, selectorFor, snapshotFor } from '../src/client/bridge/selector.ts'

describe('selectorFor', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('prefers a unique id', () => {
    document.body.innerHTML = '<section id="hero"><button>Go</button></section>'
    expect(selectorFor(document.querySelector('section')!)).toBe('#hero')
  })

  it('uses a unique class', () => {
    document.body.innerHTML = '<button class="cta">Go</button><button class="ghost">No</button>'
    const selector = selectorFor(document.querySelector('.cta')!)
    expect(document.querySelectorAll(selector).length).toBe(1)
    expect(selector).toContain('.cta')
  })

  it('falls back to a structural path for duplicates', () => {
    document.body.innerHTML = '<div><button>A</button><button>B</button></div>'
    const buttons = document.querySelectorAll('button')
    const selector = selectorFor(buttons[1]!)
    expect(document.querySelectorAll(selector).length).toBe(1)
    expect(document.querySelector(selector)).toBe(buttons[1])
  })

  it('produces a unique selector inside a list', () => {
    document.body.innerHTML = '<ul><li>A</li><li>B</li><li>C</li></ul>'
    const items = document.querySelectorAll('li')
    const selector = selectorFor(items[2]!)
    expect(document.querySelectorAll(selector).length).toBe(1)
    expect(document.querySelector(selector)).toBe(items[2])
  })
})

describe('snapshotFor', () => {
  it('records tag, text, classes and curated styles', () => {
    document.body.innerHTML = '<button class="cta primary" style="display:block">Sign in</button>'
    const snapshot = snapshotFor(document.querySelector('button')!)
    expect(snapshot.tag).toBe('button')
    expect(snapshot.text).toBe('Sign in')
    expect(snapshot.classes).toEqual(['cta', 'primary'])
    expect(snapshot.styles['display']).toBe('block')
  })
})

describe('resolveElement', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('resolves the stored selector first', () => {
    document.body.innerHTML = '<button class="cta">Sign in</button>'
    expect(resolveElement('.cta')?.textContent).toBe('Sign in')
  })

  it('falls back to the same tag and leading text when the selector drifted', () => {
    document.body.innerHTML = '<button class="cta renamed">Sign in now</button>'
    const snapshot = { tag: 'button', text: 'Sign in', classes: ['cta'], styles: {} }
    expect(resolveElement('.missing', snapshot)?.textContent).toBe('Sign in now')
  })

  it('returns undefined when nothing matches', () => {
    document.body.innerHTML = '<div>other</div>'
    expect(resolveElement('.missing', { tag: 'button', text: 'Sign in', classes: [], styles: {} })).toBeUndefined()
  })
})
