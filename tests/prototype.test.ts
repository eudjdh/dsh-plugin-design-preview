/**
 * Click-through prototype tests: `data-dp-goto` / `a[href="#screen"]` click
 * interception, prototype history/back, annotation-mode guards, hash and
 * programmatic requests, scroll layout and design-event contracts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isFrameMessage } from '../src/shared/protocol.ts'
import type { FrameMessage } from '../src/shared/protocol.ts'
import {
  SCREEN_CHANGE_EVENT,
  SCREEN_REQUEST_EVENT,
  setupScreens,
} from '../src/client/bridge/screens.ts'
import type { ScreenShowSource, Screens } from '../src/client/bridge/screens.ts'
import type { AnnotateMode } from '../src/shared/types.ts'

const controllers: Screens[] = []
const cleanups: (() => void)[] = []

function track(screens: Screens): Screens {
  controllers.push(screens)
  return screens
}

function listen(type: string, handler: (event: Event) => void, capture = false): void {
  window.addEventListener(type, handler, capture)
  cleanups.push(() => window.removeEventListener(type, handler, capture))
}

function mountFixture(html: string, mode: () => AnnotateMode = () => 'browse', extra: Partial<Parameters<typeof setupScreens>[0]> = {}) {
  document.body.innerHTML = html
  const posts: FrameMessage[] = []
  const screens = track(setupScreens({ post: (message) => posts.push(message), mode, ...extra }))
  return { screens, posts }
}

function fireClick(element: Element, init: MouseEventInit = {}): MouseEvent {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...init })
  element.dispatchEvent(event)
  return event
}

function activeScreen(root: ParentNode = document): string | null {
  return root.querySelector<HTMLElement>('[data-dp-screen][data-dp-screen-active="true"]')?.getAttribute('data-dp-screen') ?? null
}

function visibleScreens(root: ParentNode = document): string[] {
  return Array.from(root.querySelectorAll<HTMLElement>('[data-dp-screen]'))
    .filter((element) => !element.hidden)
    .map((element) => element.getAttribute('data-dp-screen') ?? '')
}

const FLOW = `
  <div id="app" data-dp-screens="switch">
    <nav>
      <a id="nav-home" href="#dashboard" data-dp-goto="dashboard">Home</a>
      <a id="nav-orders" href="#orders" data-dp-goto="orders">Orders</a>
      <a id="nav-analytics" href="#analytics">Analytics</a>
    </nav>
    <main data-dp-screen="dashboard" data-dp-screen-label="Dashboard">
      <button id="open-orders" type="button" data-dp-goto="orders">Open orders</button>
      <a id="inline-analytics" href="#analytics" data-dp-goto="analytics"><span id="inline-label">Analytics</span></a>
    </main>
    <main data-dp-screen="orders" data-dp-screen-label="Orders" hidden>
      <button id="to-analytics" type="button" data-dp-goto="analytics">Analytics</button>
      <button id="to-home" type="button" data-dp-goto="dashboard">Home</button>
    </main>
    <main data-dp-screen="analytics" data-dp-screen-label="Analytics" hidden>
      <button id="to-orders" type="button" data-dp-goto="orders">Orders</button>
    </main>
  </div>`

beforeEach(() => {
  document.body.innerHTML = ''
  window.history.replaceState(null, '', '/')
})

afterEach(() => {
  for (const screens of controllers.splice(0)) screens.destroy()
  for (const cleanup of cleanups.splice(0)) cleanup()
  document.body.innerHTML = ''
})

describe('click-through prototype flow', () => {
  it('walks dashboard → orders → analytics and back with prototype history', () => {
    document.body.innerHTML = FLOW
    const posts: FrameMessage[] = []
    const events: CustomEvent[] = []
    const onEvent = (event: Event) => events.push(event as CustomEvent)
    listen(SCREEN_CHANGE_EVENT, onEvent)
    const screens = track(setupScreens({ post: (message) => posts.push(message), mode: () => 'browse' }))

    expect(activeScreen()).toBe('dashboard')
    // Link from inside a screen.
    const first = fireClick(document.getElementById('open-orders')!)
    expect(first.defaultPrevented).toBe(true)
    expect(activeScreen()).toBe('orders')
    expect(visibleScreens()).toEqual(['orders'])
    expect(screens.state()!.history).toEqual(['dashboard', 'orders'])

    // Second hop.
    expect(fireClick(document.getElementById('to-analytics')!).defaultPrevented).toBe(true)
    expect(activeScreen()).toBe('analytics')
    expect(screens.state()!.history).toEqual(['dashboard', 'orders', 'analytics'])

    // Host back button pops history twice.
    expect(screens.back()).toBe(true)
    expect(activeScreen()).toBe('orders')
    expect(screens.back()).toBe(true)
    expect(activeScreen()).toBe('dashboard')
    expect(screens.back()).toBe(false)

    expect(events.map((event) => [event.detail.screen, event.detail.previous, event.detail.source])).toEqual([
      ['dashboard', null, 'init'],
      ['orders', 'dashboard', 'goto'],
      ['analytics', 'orders', 'goto'],
      ['orders', 'analytics', 'back'],
      ['dashboard', 'orders', 'back'],
    ])
    const screensMessages = posts.filter((message) => message.type === 'screens')
    expect(screensMessages.map((message) => (message.type === 'screens' ? message.active : null))).toEqual([
      'orders',
      'analytics',
      'orders',
      'dashboard',
    ])
    expect(isFrameMessage(screensMessages.at(-1))).toBe(true)
  })

  it('routes cleanly from host screen-show through in-frame links and back again', () => {
    const { screens } = mountFixture(FLOW)
    expect(screens.show('orders', { source: 'host' })).toBe(true)
    expect(activeScreen()).toBe('orders')
    fireClick(document.getElementById('to-analytics')!)
    expect(activeScreen()).toBe('analytics')
    expect(screens.state()!.history).toEqual(['dashboard', 'orders', 'analytics'])
    expect(screens.back()).toBe(true)
    expect(activeScreen()).toBe('orders')
    expect(screens.back()).toBe(true)
    expect(activeScreen()).toBe('dashboard')
  })

  it('prefers an explicit data-dp-goto over the hash, and falls back to the hash on blank values', () => {
    document.body.innerHTML = `
      <div data-dp-screens="switch">
        <a id="both" href="#orders" data-dp-goto="analytics">Both</a>
        <a id="blank" href="#orders" data-dp-goto="  ">Blank</a>
        <a id="non-anchor" data-dp-goto="orders"><span id="nested">Nested</span></a>
        <main data-dp-screen="dashboard"><h1>D</h1></main>
        <main data-dp-screen="orders" hidden><h1>O</h1></main>
        <main data-dp-screen="analytics" hidden><h1>A</h1></main>
      </div>`
    const posts: FrameMessage[] = []
    const s = track(setupScreens({ post: (message) => posts.push(message), mode: () => 'browse' }))

    fireClick(document.getElementById('both')!)
    expect(s.state()!.active).toBe('analytics')

    // Blank explicit attribute falls through to the anchor hash.
    const blank = fireClick(document.getElementById('blank')!)
    expect(blank.defaultPrevented).toBe(true)
    expect(s.state()!.active).toBe('orders')

    // Nested trigger inside a non-anchor element.
    const nested = fireClick(document.getElementById('nested')!)
    expect(nested.defaultPrevented).toBe(true)
    expect(s.state()!.active).toBe('orders')
    expect(s.state()!.history).toEqual(['dashboard', 'analytics', 'orders'])
  })
})

describe('prototype links preserve design actions and annotation mode', () => {
  it('lets the design’s own click listeners run after navigation', () => {
    const { screens } = mountFixture(FLOW)
    let own = 0
    const button = document.getElementById('open-orders')!
    button.addEventListener('click', () => {
      own += 1
    })
    const event = fireClick(button)
    expect(event.defaultPrevented).toBe(true)
    expect(own).toBe(1)
    expect(screens.state()!.active).toBe('orders')
  })

  it('does not intercept ordinary buttons or links', () => {
    const { screens } = mountFixture(`
      <div data-dp-screens="switch">
        <button id="plain" type="button">Plain</button>
        <a id="external" href="https://example.com">External</a>
        <a id="hash-other" href="#elsewhere">Other</a>
        <main data-dp-screen="home"><h1>Home</h1></main>
        <main data-dp-screen="orders" hidden><h1>Orders</h1></main>
      </div>`)
    const plain = fireClick(document.getElementById('plain')!)
    expect(plain.defaultPrevented).toBe(false)
    let externalSawPrevented = true
    const external = document.getElementById('external')!
    external.addEventListener('click', (event) => {
      externalSawPrevented = event.defaultPrevented
      event.preventDefault()
    })
    fireClick(external)
    expect(externalSawPrevented).toBe(false)
    const other = fireClick(document.getElementById('hash-other')!)
    expect(other.defaultPrevented).toBe(false)
    expect(screens.state()!.active).toBe('home')
  })

  it('leaves clicks to annotation mode, including links with data-dp-goto', () => {
    let mode: AnnotateMode = 'annotate'
    const { screens } = mountFixture(FLOW, () => mode)
    // Simulate the annotation overlay: it captures the click first, prevents
    // the default and stops propagation so the link is picked, not followed.
    let picks = 0
    const annotate = (event: Event) => {
      const target = event.target instanceof Element ? event.target.closest('[data-dp-goto], a[href]') : null
      if (!target) return
      picks += 1
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    window.addEventListener('click', annotate, true)
    cleanups.push(() => window.removeEventListener('click', annotate, true))

    const event = fireClick(document.getElementById('inline-label')!)
    expect(picks).toBe(1)
    expect(event.defaultPrevented).toBe(true)
    expect(screens.state()!.active).toBe('dashboard')
    expect(visibleScreens()).toEqual(['dashboard'])

    // Leaving annotation mode restores prototype behavior.
    mode = 'browse'
    window.removeEventListener('click', annotate, true)
    fireClick(document.getElementById('inline-label')!)
    expect(screens.state()!.active).toBe('analytics')
  })

  it('ignores modified clicks so the browser can keep its own gesture', () => {
    const { screens } = mountFixture(FLOW)
    const event = fireClick(document.getElementById('open-orders')!, { ctrlKey: true })
    expect(event.defaultPrevented).toBe(false)
    expect(screens.state()!.active).toBe('dashboard')
    fireClick(document.getElementById('open-orders')!, { shiftKey: true })
    expect(screens.state()!.active).toBe('dashboard')
  })
})

describe('prototype history edge cases', () => {
  it('supports host navigation pushing history and locate navigation replacing it', () => {
    const { screens } = mountFixture(FLOW)
    screens.show('orders', { source: 'host' })
    expect(screens.state()!.history).toEqual(['dashboard', 'orders'])
    // Locating a comment on another screen should not grow the trail.
    screens.show('analytics', { push: false, source: 'locate' })
    expect(screens.state()!.history).toEqual(['dashboard', 'analytics'])
    expect(screens.back()).toBe(true)
    expect(screens.state()!.active).toBe('dashboard')
  })

  it('restores screen and history together with a checkpoint (return-to-preview)', () => {
    const { screens } = mountFixture(FLOW)
    screens.show('orders', { source: 'host' })
    const restore = screens.checkpoint()
    screens.show('analytics', { source: 'host' })
    expect(activeScreen()).toBe('analytics')
    restore()
    expect(activeScreen()).toBe('orders')
    expect(screens.state()!.history).toEqual(['dashboard', 'orders'])
    expect(visibleScreens()).toEqual(['orders'])
  })

  it('does not duplicate history when re-selecting the current screen', () => {
    const { screens } = mountFixture(FLOW)
    screens.show('orders')
    screens.show('orders')
    screens.show('orders', { source: 'host' })
    expect(screens.state()!.history).toEqual(['dashboard', 'orders'])
  })

  it('handles a screen disappearing from history and request-driven back', () => {
    const { screens } = mountFixture(FLOW)
    screens.show('orders')
    screens.show('analytics')
    document.querySelector('[data-dp-screen="orders"]')!.remove()
    screens.refresh()
    expect(screens.state()!.active).toBe('analytics')
    window.dispatchEvent(new CustomEvent(SCREEN_REQUEST_EVENT, { detail: { action: 'back' } }))
    expect(screens.state()!.active).toBe('dashboard')
  })
})

describe('prototype events, hashes and scroll layouts', () => {
  it('shows screens requested by hashchange and by a custom request event', () => {
    const { screens } = mountFixture(FLOW)
    window.history.replaceState(null, '', '/#orders')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    expect(screens.state()!.active).toBe('orders')
    expect(screens.state()!.history).toEqual(['dashboard', 'orders'])

    window.dispatchEvent(new CustomEvent(SCREEN_REQUEST_EVENT, { detail: 'analytics' }))
    expect(screens.state()!.active).toBe('analytics')
    window.dispatchEvent(new CustomEvent(SCREEN_REQUEST_EVENT, { detail: { screen: 'dashboard' } }))
    expect(screens.state()!.active).toBe('dashboard')
    window.dispatchEvent(new CustomEvent(SCREEN_REQUEST_EVENT, { detail: { screen: 'missing' } }))
    expect(screens.state()!.active).toBe('dashboard')
  })

  it('treats data-dp-goto="__back" as prototype back', () => {
    const { screens } = mountFixture(`
      <div data-dp-screens="switch">
        <main data-dp-screen="a"><button id="to-b" type="button" data-dp-goto="b">B</button></main>
        <main data-dp-screen="b" hidden><button id="to-c" type="button" data-dp-goto="c">C</button></main>
        <main data-dp-screen="c" hidden><button id="back" type="button" data-dp-goto="__back">Back</button></main>
      </div>`)
    fireClick(document.getElementById('to-b')!)
    expect(screens.state()!.active).toBe('b')
    fireClick(document.getElementById('to-c')!)
    expect(screens.state()!.active).toBe('c')
    fireClick(document.getElementById('back')!)
    expect(screens.state()!.active).toBe('b')
    expect(screens.state()!.history).toEqual(['a', 'b'])
  })

  it('scrolls artboards into view in scroll layout and resets scroll in switch layout', () => {
    document.body.innerHTML = `
      <div data-dp-screens="scroll">
        <section data-dp-screen="one" data-dp-screen-label="One">one</section>
        <section data-dp-screen="two" data-dp-screen-label="Two">two</section>
        <a id="jump" href="#two">Jump</a>
      </div>`
    const scrolled: { target: string; options: unknown }[] = []
    for (const section of Array.from(document.querySelectorAll<HTMLElement>('[data-dp-screen]'))) {
      section.scrollIntoView = ((options: unknown) => {
        scrolled.push({ target: section.getAttribute('data-dp-screen') ?? '', options })
      }) as Element['scrollIntoView']
    }
    const posts: FrameMessage[] = []
    const screens = track(setupScreens({ post: (message) => posts.push(message), mode: () => 'browse' }))
    expect(screens.state()!.layout).toBe('scroll')
    expect(visibleScreens()).toEqual(['one', 'two'])
    scrolled.length = 0
    fireClick(document.getElementById('jump')!)
    expect(screens.state()!.active).toBe('two')
    expect(scrolled.some((entry) => entry.target === 'two')).toBe(true)
    expect(visibleScreens()).toEqual(['one', 'two'])
    expect(posts.at(-1)).toMatchObject({ type: 'screens', layout: 'scroll', active: 'two' })

    // Switch-mode navigation resets the document scroll position.
    document.body.innerHTML = `
      <div data-dp-screens="switch">
        <main data-dp-screen="a"><button id="go-b" type="button" data-dp-goto="b">B</button></main>
        <main data-dp-screen="b" hidden><h1>B</h1></main>
      </div>`
    const switchScreens = track(setupScreens({ post: () => {}, mode: () => 'browse' }))
    document.documentElement.scrollTop = 240
    fireClick(document.getElementById('go-b')!)
    expect(switchScreens.state()!.active).toBe('b')
    expect(document.documentElement.scrollTop).toBe(0)
  })

  it('leaves non-screen hash links for the design and cancels jumps only for real screens', () => {
    const { screens } = mountFixture(`
      <div data-dp-screens="switch">
        <a id="real" href="#orders">Real</a>
        <a id="fake" href="#details">Fake</a>
        <main data-dp-screen="home"><h1>Home</h1></main>
        <main data-dp-screen="orders" hidden><h1>Orders</h1></main>
      </div>`)
    const fake = fireClick(document.getElementById('fake')!)
    expect(fake.defaultPrevented).toBe(false)
    expect(screens.state()!.active).toBe('home')
    const real = fireClick(document.getElementById('real')!)
    expect(real.defaultPrevented).toBe(true)
    expect(screens.state()!.active).toBe('orders')
  })

  it('emits source metadata for every navigation path', () => {
    const { screens } = mountFixture(FLOW)
    const sources: ScreenShowSource[] = []
    const onEvent = (event: Event) => sources.push((event as CustomEvent).detail.source as ScreenShowSource)
    listen(SCREEN_CHANGE_EVENT, onEvent)
    fireClick(document.getElementById('open-orders')!)
    screens.show('analytics', { source: 'host' })
    screens.show('dashboard', { push: false, source: 'locate' })
    screens.back()
    window.dispatchEvent(new CustomEvent(SCREEN_REQUEST_EVENT, { detail: 'analytics' }))
    window.dispatchEvent(new CustomEvent(SCREEN_REQUEST_EVENT, { detail: { action: 'back' } }))
    expect(sources).toEqual(['goto', 'host', 'locate', 'back', 'request', 'back'])
  })
})
