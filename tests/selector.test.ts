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

  it('prefers a unique exact match when a structural selector or a text prefix points elsewhere', () => {
    document.body.innerHTML = '<button>Export archived rows</button><button>Export</button>'
    const snapshot = { tag: 'button', text: 'Export', classes: [], styles: {} }
    expect(resolveElement('button:nth-of-type(1)', snapshot)?.textContent).toBe('Export')
  })

  it('uses accessible names for icon controls and declines empty or ambiguous matches', () => {
    document.body.innerHTML = '<span id="close-label">Close</span><button aria-label="Open"></button><button aria-labelledby="close-label"></button>'
    const target = document.querySelector('button[aria-labelledby]')!
    const snapshot = snapshotFor(target)
    expect(snapshot.accessibleName).toBe('Close')
    expect(resolveElement('.removed', snapshot)).toBe(target)
    expect(resolveElement('.removed', { ...snapshot, accessibleName: undefined })).toBeUndefined()
    document.body.insertAdjacentHTML('beforeend', '<button aria-label="Close"></button>')
    expect(resolveElement('.removed', snapshot)).toBeUndefined()
  })

  it('retains stable identity when a target’s label changes', () => {
    document.body.innerHTML = '<button data-testid="cta">Start</button>'
    const button = document.querySelector('button')!
    const snapshot = snapshotFor(button)
    button.textContent = 'Stop'
    expect(resolveElement('.removed', snapshot)).toBe(button)
  })

  it('distinguishes long paragraphs with the same visible summary', () => {
    const prefix = 'a'.repeat(80)
    document.body.innerHTML = `<p>${prefix} first</p><p>${prefix} second</p>`
    const first = document.querySelector('p')!
    const snapshot = snapshotFor(first)
    expect(resolveElement(selectorFor(first), snapshot)).toBe(first)
    expect(resolveElement('p:nth-of-type(2)', snapshot)).toBe(first)
    expect(resolveElement(selectorFor(first), { ...snapshot, textFingerprint: undefined })).toBeUndefined()
  })

  it('locates an old truncated snapshot only if the stored selector agrees', () => {
    document.body.innerHTML = `<p>${'a'.repeat(90)}</p>`
    const paragraph = document.querySelector('p')!
    const snapshot = { ...snapshotFor(paragraph), textFingerprint: undefined }
    expect(resolveElement(selectorFor(paragraph), snapshot)).toBe(paragraph)
    expect(resolveElement('.missing', snapshot)).toBeUndefined()
  })

  it('returns undefined when nothing matches', () => {
    document.body.innerHTML = '<div>other</div>'
    expect(resolveElement('.missing', { tag: 'button', text: 'Sign in', classes: [], styles: {} })).toBeUndefined()
  })
})
