/**
 * Design-depth host/protocol/component tests: screens/artboards, the
 * component-state controller, the new protocol messages, host-side helpers and
 * the ScreensNavigator / StateSelector / DesignDepth components and hook.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createElement } from 'react'
import type { ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'

import { isFrameMessage, isHostMessage, isInitMessage } from '../src/shared/protocol.ts'
import type { FrameMessage, HostMessage, PinTarget } from '../src/shared/protocol.ts'
import { SCREEN_CHANGE_EVENT, SCREEN_REQUEST_EVENT, setupScreens } from '../src/client/bridge/screens.ts'
import type { Screens } from '../src/client/bridge/screens.ts'
import { STATE_CHANGE_EVENT, STATE_REQUEST_EVENT, setupStates } from '../src/client/bridge/states.ts'
import type { States } from '../src/client/bridge/states.ts'
import type { DesignStatesState, DesignToken, ScreensState } from '../src/shared/types.ts'
import type { BridgeState } from '../src/client/hooks/useBridge.ts'
import { useDesignDepth } from '../src/client/hooks/useDesignDepth.ts'
import type { DesignDepthController } from '../src/client/hooks/useDesignDepth.ts'
import {
  commentDepthFields,
  depthLabels,
  editableTokens,
  groupedTokens,
  hasDesignDepth,
  screenBackMessage,
  screenLabel,
  screenNavigation,
  screenShowMessage,
  stateSetMessage,
  tokenResetMessage,
  tokenSetMessage,
  tokensApplyMessage,
  tokensRequestMessage,
  tweakTokens,
  variantSelectMessage,
  viewDepthFields,
} from '../src/client/screens.ts'
import { DesignDepth, ScreensNavigator, StateSelector } from '../src/client/components/ScreensNavigator.tsx'

// ---- DOM helpers -----------------------------------------------------------

const mounted: { root: Root; container: HTMLDivElement }[] = []
const cleanups: (() => void)[] = []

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

function selectValue(element: HTMLSelectElement, value: string): void {
  act(() => {
    element.value = value
    element.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

function ctrlClick(element: Element, init: MouseEventInit = {}): MouseEvent {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...init })
  act(() => {
    element.dispatchEvent(event)
  })
  return event
}

const screenDom = (): void => {
  document.body.innerHTML = `
    <div id="app" data-dp-screens="switch">
      <a id="go-orders" href="#orders" data-dp-goto="orders"><span id="go-orders-label">Orders</span></a>
      <a id="hash-analytics" href="#analytics">Analytics</a>
      <a id="external" href="https://example.com/x">External</a>
      <a id="hash-other" href="#not-a-screen">Other</a>
      <button id="back" type="button" data-dp-goto="__back">Back</button>
      <main data-dp-screen="dashboard" data-dp-screen-label="Overview" data-dp-screen-active="true"><h1>Dash</h1></main>
      <main data-dp-screen="orders" data-dp-screen-label="Orders" hidden><h1>Orders</h1></main>
      <main data-dp-screen="analytics" hidden><h2>Analytics</h2></main>
    </div>`
}

const stateDom = (): void => {
  document.body.innerHTML = '<div id="state-app" data-dp-states="default,loading,empty,error"></div>'
}

function screensOf(dom: ParentNode = document): string[] {
  return Array.from(dom.querySelectorAll<HTMLElement>('[data-dp-screen]'))
    .filter((element) => !element.hidden)
    .map((element) => element.getAttribute('data-dp-screen') ?? '')
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  document.body.innerHTML = ''
  window.history.replaceState(null, '', '/')
})

afterEach(() => {
  while (mounted.length > 0) {
    const entry = mounted.pop()!
    act(() => entry.root.unmount())
    entry.container.remove()
  }
  while (cleanups.length > 0) cleanups.pop()!()
  document.body.innerHTML = ''
})

// ---- Screens bridge controller --------------------------------------------

describe('setupScreens discovery', () => {
  it('discovers screens, labels, initial visibility and the init event', () => {
    screenDom()
    const events: CustomEvent[] = []
    const onEvent = (event: Event) => events.push(event as CustomEvent)
    window.addEventListener(SCREEN_CHANGE_EVENT, onEvent)
    cleanups.push(() => window.removeEventListener(SCREEN_CHANGE_EVENT, onEvent))
    const posts: FrameMessage[] = []
    const screens = setupScreens({ post: (message) => posts.push(message), mode: () => 'browse' })
    cleanups.push(() => screens.destroy())

    expect(screens.state()).toEqual({
      layout: 'switch',
      screens: [
        { id: 'dashboard', label: 'Overview', index: 0 },
        { id: 'orders', label: 'Orders', index: 1 },
        { id: 'analytics', label: 'Analytics', index: 2 },
      ],
      active: 'dashboard',
      history: ['dashboard'],
    })
    expect(screensOf()).toEqual(['dashboard'])
    expect(document.querySelector('[data-dp-screen="dashboard"]')!.getAttribute('data-dp-screen-active')).toBe('true')
    expect(document.querySelector('[data-dp-screen="orders"]')!.getAttribute('data-dp-screen-active')).toBe('false')
    expect(events).toHaveLength(1)
    expect(events[0]!.detail).toMatchObject({ screen: 'dashboard', previous: null, source: 'init', history: ['dashboard'] })
    expect(posts).toHaveLength(0)
    expect(screens.has('orders')).toBe(true)
    expect(screens.has('nope')).toBe(false)
  })

  it('dedupes ids, auto-ids blanks and falls back through aria-label and headings', () => {
    document.body.innerHTML = `
      <div data-dp-screens="switch">
        <section data-dp-screen="a" data-dp-screen-label="Alpha"><h1>Ignored</h1></section>
        <section data-dp-screen="a" aria-label="Second A"></section>
        <section data-dp-screen=""><h2>Heading Label</h2></section>
        <section data-dp-screen="orders"><h1>Orders</h1></section>
      </div>`
    const screens = setupScreens({ post: () => {}, mode: () => 'browse' })
    cleanups.push(() => screens.destroy())
    expect(screens.state()!.screens.map((screen) => [screen.id, screen.label])).toEqual([
      ['a', 'Alpha'],
      ['a-2', 'Second A'],
      ['screen-3', 'Heading Label'],
      ['orders', 'Orders'],
    ])
  })

  it('honors an authored active screen even when it starts hidden', () => {
    document.body.innerHTML = `
      <div data-dp-screens="switch">
        <main data-dp-screen="a" hidden></main>
        <main data-dp-screen="b" data-dp-screen-active="true" hidden></main>
      </div>`
    const screens = setupScreens({ post: () => {}, mode: () => 'browse' })
    cleanups.push(() => screens.destroy())
    expect(screens.state()!.active).toBe('b')
    expect(screensOf()).toEqual(['b'])
  })

  it('honors a matching URL hash at load', () => {
    screenDom()
    window.history.replaceState(null, '', '/#orders')
    const events: CustomEvent[] = []
    const onEvent = (event: Event) => events.push(event as CustomEvent)
    window.addEventListener(SCREEN_CHANGE_EVENT, onEvent)
    cleanups.push(() => window.removeEventListener(SCREEN_CHANGE_EVENT, onEvent))
    const screens = setupScreens({ post: () => {}, mode: () => 'browse' })
    cleanups.push(() => screens.destroy())
    expect(screens.state()).toMatchObject({ active: 'orders', history: ['orders'] })
    expect(screensOf()).toEqual(['orders'])
    expect(events[0]!.detail).toMatchObject({ screen: 'orders', source: 'init' })
  })

  it('returns null when the design declares no screens', () => {
    document.body.innerHTML = '<div id="plain">plain</div>'
    const screens = setupScreens({ post: () => {}, mode: () => 'browse' })
    cleanups.push(() => screens.destroy())
    expect(screens.state()).toBeNull()
    expect(screens.show('x')).toBe(false)
    expect(screens.back()).toBe(false)
  })
})

describe('setupScreens navigation and history', () => {
  it('shows screens, posts state, toggles visibility and pushes history', () => {
    screenDom()
    const posts: FrameMessage[] = []
    const events: CustomEvent[] = []
    const onEvent = (event: Event) => events.push(event as CustomEvent)
    window.addEventListener(SCREEN_CHANGE_EVENT, onEvent)
    cleanups.push(() => window.removeEventListener(SCREEN_CHANGE_EVENT, onEvent))
    const screens = setupScreens({ post: (message) => posts.push(message), mode: () => 'browse' })
    cleanups.push(() => screens.destroy())

    expect(screens.show('orders')).toBe(true)
    expect(screens.state()).toMatchObject({ active: 'orders', history: ['dashboard', 'orders'] })
    expect(screensOf()).toEqual(['orders'])
    expect(posts.at(-1)).toMatchObject({ v: 1, type: 'screens', active: 'orders', history: ['dashboard', 'orders'] })
    expect(events.at(-1)!.detail).toMatchObject({ screen: 'orders', previous: 'dashboard', source: 'host' })

    // Re-selecting the active screen must not duplicate history or re-post.
    const postCount = posts.length
    const eventCount = events.length
    expect(screens.show('orders')).toBe(true)
    expect(screens.state()!.history).toEqual(['dashboard', 'orders'])
    expect(posts.length).toBe(postCount)
    expect(events.length).toBe(eventCount)

    expect(screens.show('analytics')).toBe(true)
    expect(screens.state()).toMatchObject({ active: 'analytics', history: ['dashboard', 'orders', 'analytics'] })
    expect(screensOf()).toEqual(['analytics'])

    expect(screens.back()).toBe(true)
    expect(screens.state()).toMatchObject({ active: 'orders', history: ['dashboard', 'orders'] })
    expect(events.at(-1)!.detail).toMatchObject({ screen: 'orders', previous: 'analytics', source: 'back' })
    expect(screens.back()).toBe(true)
    expect(screens.state()).toMatchObject({ active: 'dashboard', history: ['dashboard'] })
    expect(screens.back()).toBe(false)
    expect(screens.show('nope')).toBe(false)
    expect(screens.state()!.active).toBe('dashboard')
  })

  it('replaces the history tail for non-pushing locate navigation and restores checkpoints', () => {
    screenDom()
    const screens = setupScreens({ post: () => {}, mode: () => 'browse' })
    cleanups.push(() => screens.destroy())
    screens.show('orders')
    expect(screens.state()).toMatchObject({ active: 'orders', history: ['dashboard', 'orders'] })
    const restore = screens.checkpoint()
    screens.show('analytics', { push: false, source: 'locate' })
    expect(screens.state()).toMatchObject({ active: 'analytics', history: ['dashboard', 'analytics'] })
    restore()
    expect(screens.state()).toMatchObject({ active: 'orders', history: ['dashboard', 'orders'] })
    expect(screensOf()).toEqual(['orders'])
  })

  it('refreshes after DOM changes, keeps the active screen and drops removed ones', () => {
    screenDom()
    const posts: FrameMessage[] = []
    const screens = setupScreens({ post: (message) => posts.push(message), mode: () => 'browse' })
    cleanups.push(() => screens.destroy())
    screens.show('orders')
    const before = posts.length
    screens.refresh()
    expect(posts.length).toBe(before)
    expect(screens.state()!.screens).toHaveLength(3)

    document.querySelector('[data-dp-screen="orders"]')!.remove()
    screens.refresh()
    expect(screens.state()!.screens.map((screen) => screen.id)).toEqual(['dashboard', 'analytics'])
    expect(screens.state()!.active).toBe('dashboard')
    expect(screens.state()!.history).toEqual(['dashboard'])
    expect(posts.at(-1)).toMatchObject({ type: 'screens', active: 'dashboard' })

    document.body.innerHTML = '<div id="plain">gone</div>'
    screens.refresh()
    expect(screens.state()).toBeNull()
    expect(posts.at(-1)).toMatchObject({ type: 'screens', screens: [], active: null, history: [] })
  })

  it('represents the active screen in scroll layout and scrolls the chosen artboard into view', () => {
    document.body.innerHTML = `
      <div data-dp-screens="scroll">
        <section data-dp-screen="a">a</section>
        <section data-dp-screen="b">b</section>
      </div>`
    const scrolled: unknown[] = []
    document.querySelector('[data-dp-screen="b"]')!.scrollIntoView = ((options: unknown) => {
      scrolled.push(options)
    }) as Element['scrollIntoView']
    const screens = setupScreens({ post: () => {}, mode: () => 'browse' })
    cleanups.push(() => screens.destroy())
    expect(screens.state()).toMatchObject({ layout: 'scroll', active: 'a' })
    expect(screensOf()).toEqual(['a', 'b'])
    expect(screens.show('b')).toBe(true)
    expect(screensOf()).toEqual(['a', 'b'])
    expect(scrolled.length).toBeGreaterThan(0)
    expect(screens.state()!.active).toBe('b')
    // Re-selecting in scroll layout scrolls again without pushing history.
    const history = screens.state()!.history
    screens.show('b')
    expect(screens.state()!.history).toEqual(history)
    expect(scrolled.length).toBeGreaterThan(1)
  })
})

describe('prototype clicks and design events', () => {
  it('intercepts data-dp-goto (including nested children) and hash links without stopping design listeners', () => {
    screenDom()
    const screens = setupScreens({ post: () => {}, mode: () => 'browse' })
    cleanups.push(() => screens.destroy())
    let own = 0
    document.getElementById('go-orders')!.addEventListener('click', () => {
      own += 1
    })
    const first = ctrlClick(document.getElementById('go-orders-label')!)
    expect(first.defaultPrevented).toBe(true)
    expect(screens.state()!.active).toBe('orders')
    expect(own).toBe(1)
    expect(screens.state()!.history).toEqual(['dashboard', 'orders'])

    const second = ctrlClick(document.getElementById('hash-analytics')!)
    expect(second.defaultPrevented).toBe(true)
    expect(screens.state()!.active).toBe('analytics')

    // Unknown hashes and external links are left to the browser.
    const other = ctrlClick(document.getElementById('hash-other')!)
    expect(other.defaultPrevented).toBe(false)
    expect(screens.state()!.active).toBe('analytics')
    // Prevent the test document from actually navigating away; the bridge's
    // own seal on the event is what we assert.
    let externalSawPrevented = true
    const external = document.getElementById('external')!
    external.addEventListener('click', (event) => {
      externalSawPrevented = event.defaultPrevented
      event.preventDefault()
    })
    ctrlClick(external)
    expect(externalSawPrevented).toBe(false)

    // Modified clicks are a browser gesture, not prototype navigation.
    const modified = ctrlClick(document.getElementById('go-orders')!, { ctrlKey: true })
    expect(modified.defaultPrevented).toBe(false)
    expect(screens.state()!.active).toBe('analytics')

    // data-dp-goto="__back" pops prototype history.
    ctrlClick(document.getElementById('back')!)
    expect(screens.state()!.active).toBe('orders')
  })

  it('does not navigate while annotating and lets an annotation capture handler win first', () => {
    screenDom()
    let mode: 'browse' | 'annotate' = 'annotate'
    const screens = setupScreens({ post: () => {}, mode: () => mode })
    cleanups.push(() => screens.destroy())
    const event = ctrlClick(document.getElementById('go-orders')!)
    expect(screens.state()!.active).toBe('dashboard')
    expect(event.defaultPrevented).toBe(false)
    mode = 'browse'
    ctrlClick(document.getElementById('go-orders')!)
    expect(screens.state()!.active).toBe('orders')
  })

  it('yields to a capture listener registered before it (annotation mode)', () => {
    screenDom()
    let captured = 0
    const blocker = (event: Event) => {
      captured += 1
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    window.addEventListener('click', blocker, true)
    cleanups.push(() => window.removeEventListener('click', blocker, true))
    const screens = setupScreens({ post: () => {}, mode: () => 'browse' })
    cleanups.push(() => screens.destroy())
    ctrlClick(document.getElementById('go-orders')!)
    expect(captured).toBe(1)
    expect(screens.state()!.active).toBe('dashboard')
  })

  it('handles programmatic screen requests, hash changes and back requests', () => {
    screenDom()
    const screens = setupScreens({ post: () => {}, mode: () => 'browse' })
    cleanups.push(() => screens.destroy())
    window.dispatchEvent(new CustomEvent(SCREEN_REQUEST_EVENT, { detail: 'orders' }))
    expect(screens.state()!.active).toBe('orders')
    window.dispatchEvent(new CustomEvent(SCREEN_REQUEST_EVENT, { detail: { screen: 'analytics' } }))
    expect(screens.state()!.active).toBe('analytics')
    window.dispatchEvent(new CustomEvent(SCREEN_REQUEST_EVENT, { detail: { action: 'back' } }))
    expect(screens.state()!.active).toBe('orders')
    window.dispatchEvent(new CustomEvent(SCREEN_REQUEST_EVENT, { detail: 'not-a-screen' }))
    expect(screens.state()!.active).toBe('orders')

    window.history.replaceState(null, '', '/#analytics')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    expect(screens.state()!.active).toBe('analytics')
    expect(screens.state()!.history.at(-1)).toBe('analytics')
  })

  it('selects the owning carousel variant on show and realigns when the variant changes', () => {
    document.body.innerHTML = `
      <div data-dp-screens="switch">
        <div class="viz-carousel">
          <section data-variant="Compact"><main data-dp-screen="compact-home" data-dp-screen-label="Compact"><h1>C</h1></main></section>
          <section data-variant="Editorial" hidden><main data-dp-screen="editorial-home" data-dp-screen-label="Editorial"><h1>E</h1></main></section>
        </div>
      </div>`
    let currentVariant = 'Compact'
    const variants = Array.from(document.querySelectorAll<HTMLElement>('[data-variant]'))
    const selectVariant = (name: string): boolean => {
      if (!variants.some((variant) => variant.getAttribute('data-variant') === name)) return false
      currentVariant = name
      variants.forEach((variant) => {
        variant.hidden = variant.getAttribute('data-variant') !== name
      })
      return true
    }
    const screens = setupScreens({
      post: () => {},
      mode: () => 'browse',
      variantOf: () => currentVariant,
      selectVariant,
    })
    cleanups.push(() => screens.destroy())
    expect(screens.state()!.active).toBe('compact-home')
    screens.show('editorial-home')
    expect(currentVariant).toBe('Editorial')
    expect(screens.state()!.active).toBe('editorial-home')
    expect(screensOf()).toEqual(['editorial-home'])

    // Variant switched outside the bridge: syncVariant moves to that variant's screen.
    selectVariant('Compact')
    screens.syncVariant()
    expect(screens.state()!.active).toBe('compact-home')
    expect(screensOf()).toEqual(['compact-home'])
  })

  it('stops intercepting after destroy', () => {
    screenDom()
    const screens = setupScreens({ post: () => {}, mode: () => 'browse' })
    screens.destroy()
    ctrlClick(document.getElementById('go-orders')!)
    expect(screensOf()).toEqual(['dashboard'])
  })
})

// ---- Component states controller ------------------------------------------

describe('setupStates', () => {
  it('discovers states, applies the default and switches with events', () => {
    stateDom()
    const root = document.getElementById('state-app')!
    const posts: FrameMessage[] = []
    const events: CustomEvent[] = []
    const onEvent = (event: Event) => events.push(event as CustomEvent)
    root.addEventListener(STATE_CHANGE_EVENT, onEvent)
    cleanups.push(() => root.removeEventListener(STATE_CHANGE_EVENT, onEvent))
    const states = setupStates({ post: (message) => posts.push(message) })
    cleanups.push(() => states.destroy())

    expect(states.state()).toEqual({ states: ['default', 'loading', 'empty', 'error'], active: 'default' })
    expect(root.getAttribute('data-dp-state')).toBe('default')
    expect(events).toHaveLength(0)

    expect(states.set('empty')).toBe(true)
    expect(root.getAttribute('data-dp-state')).toBe('empty')
    expect(events).toHaveLength(1)
    expect(events[0]!.detail).toMatchObject({ state: 'empty', previous: 'default', source: 'host' })
    expect(posts.at(-1)).toEqual({ v: 1, type: 'states', states: ['default', 'loading', 'empty', 'error'], active: 'empty' })

    const before = events.length
    expect(states.set('empty')).toBe(true)
    expect(events.length).toBe(before)
    expect(states.set('bogus')).toBe(false)
    expect(root.getAttribute('data-dp-state')).toBe('empty')
  })

  it('honors an authored state and programmatic state requests', () => {
    document.body.innerHTML = '<div id="state-app" data-dp-states="default,loading,error" data-dp-state="loading"></div>'
    const root = document.getElementById('state-app')!
    const states = setupStates({ post: () => {} })
    cleanups.push(() => states.destroy())
    expect(states.state()).toMatchObject({ active: 'loading' })
    window.dispatchEvent(new CustomEvent(STATE_REQUEST_EVENT, { detail: 'error' }))
    expect(states.state()!.active).toBe('error')
    window.dispatchEvent(new CustomEvent(STATE_REQUEST_EVENT, { detail: { state: 'default' } }))
    expect(states.state()!.active).toBe('default')
    window.dispatchEvent(new CustomEvent(STATE_REQUEST_EVENT, { detail: 'nope' }))
    expect(states.state()!.active).toBe('default')
  })

  it('refreshes after state lists change and calls back on changes', () => {
    stateDom()
    const root = document.getElementById('state-app')!
    const onChange = vi.fn()
    const states = setupStates({ post: () => {}, onChange })
    cleanups.push(() => states.destroy())
    root.setAttribute('data-dp-states', 'idle,busy')
    states.refresh()
    expect(states.state()).toEqual({ states: ['idle', 'busy'], active: 'idle' })
    expect(root.getAttribute('data-dp-state')).toBe('idle')
    expect(onChange).toHaveBeenCalled()
  })

  it('returns null without a declaration and can announce an empty discovery', () => {
    document.body.innerHTML = '<div></div>'
    const posts: FrameMessage[] = []
    const states = setupStates({ post: (message) => posts.push(message) })
    cleanups.push(() => states.destroy())
    expect(states.state()).toBeNull()
    expect(states.set('x')).toBe(false)
    states.announce()
    expect(posts).toHaveLength(0)
  })
})

// ---- Protocol --------------------------------------------------------------

describe('design-depth protocol messages', () => {
  const token = {
    id: '--dp-token-color-ok',
    label: 'Color ok',
    value: '#096b4b',
    kind: 'color',
    source: 'css',
    group: 'color',
    var: '--dp-token-color-ok',
  }
  const screen = { id: 'orders', label: 'Orders', index: 1 }

  it('accepts screens, states and tokens frame messages', () => {
    expect(
      isFrameMessage({ v: 1, type: 'screens', layout: 'switch', screens: [screen], active: 'orders', history: ['dashboard', 'orders'] }),
    ).toBe(true)
    expect(isFrameMessage({ v: 1, type: 'screens', layout: 'scroll', screens: [], active: null, history: [] })).toBe(true)
    expect(isFrameMessage({ v: 1, type: 'states', states: ['default', 'empty'], active: 'empty' })).toBe(true)
    expect(isFrameMessage({ v: 1, type: 'tokens', tokens: [token, { ...token, id: 'tweak.t1.t1-1', label: 'Tweak', value: 12, kind: 'value', source: 'tweak' }] })).toBe(true)
    expect(isFrameMessage({ v: 1, type: 'variant', variant: { count: 2, index: 0, name: 'Compact', names: ['Compact', 'Editorial'] } })).toBe(true)
    expect(isFrameMessage({ v: 1, type: 'variant', variant: { count: 2, index: 0, name: 'Compact', names: [1] } })).toBe(false)
  })

  it('rejects malformed or oversized depth payloads', () => {
    expect(isFrameMessage({ v: 1, type: 'screens', layout: 'tabs', screens: [], active: null, history: [] })).toBe(false)
    expect(isFrameMessage({ v: 1, type: 'screens', layout: 'switch', screens: [{ id: 'a', label: 'A' }], active: 'a', history: [] })).toBe(false)
    expect(isFrameMessage({ v: 1, type: 'screens', layout: 'switch', screens: new Array(65).fill(screen), active: 'orders', history: [] })).toBe(false)
    expect(isFrameMessage({ v: 1, type: 'screens', layout: 'switch', screens: [screen], active: 'orders', history: new Array(65).fill('x') })).toBe(false)
    expect(isFrameMessage({ v: 1, type: 'states', states: ['a', ''], active: 'a' })).toBe(false)
    expect(isFrameMessage({ v: 1, type: 'states', states: new Array(33).fill('x'), active: 'x' })).toBe(false)
    expect(isFrameMessage({ v: 1, type: 'states', states: ['a'], active: 'b' })).toBe(false)
    expect(isFrameMessage({ v: 1, type: 'tokens', tokens: [{ ...token, id: 'bad id' }] })).toBe(false)
    expect(isFrameMessage({ v: 1, type: 'tokens', tokens: [{ ...token, kind: 'mystery' }] })).toBe(false)
    expect(isFrameMessage({ v: 1, type: 'tokens', tokens: [{ ...token, source: 'magic' }] })).toBe(false)
    expect(isFrameMessage({ v: 1, type: 'tokens', tokens: new Array(257).fill(token) })).toBe(false)
  })

  it('accepts screen/state fields on picks, capabilities and init comments', () => {
    const snapshot = { tag: 'a', text: 'Orders', classes: [], styles: {} }
    const rect = { x: 1, y: 2, w: 3, h: 4 }
    expect(isFrameMessage({ v: 1, type: 'pick', selector: '#a', snapshot, rect, screen: 'orders', state: 'empty' })).toBe(true)
    expect(isFrameMessage({ v: 1, type: 'pick', selector: '#a', snapshot, rect, screen: 1 })).toBe(false)
    expect(
      isFrameMessage({ v: 1, type: 'ready', capabilities: { tweaks: true, carousel: false, screens: true, states: true, tokens: true } }),
    ).toBe(true)
    expect(isFrameMessage({ v: 1, type: 'ready', capabilities: { tweaks: true, carousel: false, screens: 'yes' } })).toBe(false)
    const comment: PinTarget = { id: 'c1', selector: '#a', screen: 'orders', state: 'empty' }
    expect(isInitMessage({ v: 1, type: 'init', scheme: 'light', language: 'zh', mode: 'browse', comments: [comment] })).toBe(true)
    expect(isInitMessage({ v: 1, type: 'init', scheme: 'light', language: 'zh', mode: 'browse', comments: [{ ...comment, screen: 4 }] })).toBe(false)
    expect(isHostMessage({ v: 1, type: 'scroll-to', id: 'c1', interaction: { controls: [], widgetState: null } })).toBe(true)
  })

  it('validates host-to-frame depth commands', () => {
    expect(isHostMessage(screenShowMessage('orders'))).toBe(true)
    expect(isHostMessage(screenBackMessage())).toBe(true)
    expect(isHostMessage(stateSetMessage('empty'))).toBe(true)
    expect(isHostMessage(tokenSetMessage('--dp-token-x', '#fff'))).toBe(true)
    expect(isHostMessage(tokenSetMessage('tweak.t1.t1-2', 'bar'))).toBe(true)
    expect(isHostMessage(tokensApplyMessage([{ id: '--dp-token-x', value: '#fff' }]))).toBe(true)
    expect(isHostMessage(tokenResetMessage())).toBe(true)
    expect(isHostMessage(tokenResetMessage('--dp-token-x'))).toBe(true)
    expect(isHostMessage(tokensRequestMessage())).toBe(true)
    expect(isHostMessage(variantSelectMessage('Editorial'))).toBe(true)

    expect(isHostMessage({ v: 1, type: 'screen-show', screen: '' })).toBe(false)
    expect(isHostMessage({ v: 1, type: 'screen-show', screen: 'x'.repeat(121) })).toBe(false)
    expect(isHostMessage({ v: 1, type: 'state-set', state: '' })).toBe(false)
    expect(isHostMessage({ v: 1, type: 'token-set', id: 'not-a-var', value: '#fff' })).toBe(false)
    expect(isHostMessage({ v: 1, type: 'token-set', id: '--dp-token-x', value: 'red; color: blue' })).toBe(false)
    expect(isHostMessage({ v: 1, type: 'token-set', id: '--dp-token-x', value: 'red}body{display:none' })).toBe(false)
    expect(isHostMessage({ v: 1, type: 'token-set', id: '--dp-token-x', value: 'a\nb' })).toBe(false)
    expect(isHostMessage({ v: 1, type: 'tokens-apply', tokens: new Array(129).fill({ id: '--dp-token-x', value: '1px' }) })).toBe(false)
    expect(isHostMessage({ v: 1, type: 'tokens-apply', tokens: [{ id: '--dp-token-x', value: 'bad;' }] })).toBe(false)
    expect(isHostMessage({ v: 1, type: 'token-reset', id: 'bad' })).toBe(false)
    expect(isHostMessage({ v: 1, type: 'variant-select', variant: '' })).toBe(false)
  })
})

// ---- Host helpers ----------------------------------------------------------

describe('host design-depth helpers', () => {
  const screens: ScreensState = {
    layout: 'switch',
    screens: [
      { id: 'dashboard', label: '总览', index: 0 },
      { id: 'orders', label: '订单', index: 1 },
      { id: 'analytics', label: '分析', index: 2 },
    ],
    active: 'orders',
    history: ['dashboard', 'orders'],
  }
  const states: DesignStatesState = { states: ['default', 'empty'], active: 'default' }
  const tokens: DesignToken[] = [
    { id: '--dp-token-color-ok', label: 'Color ok', value: '#096b4b', kind: 'color', source: 'css', group: 'color' },
    { id: '--dp-token-radius-md', label: 'Radius md', value: '18px', kind: 'length', source: 'css', group: 'radius' },
    { id: '--dp-token-color-chart', label: 'Color chart', value: '#16b8a6', kind: 'color', source: 'attribute', group: 'color' },
    { id: 'tweak.t1.t1-1', label: 'Theme / Accent', value: '#6c5ce7', kind: 'color', source: 'tweak', group: 'Theme' },
  ]

  it('derives comment view fields and pin-target extras', () => {
    expect(viewDepthFields({ screens, states })).toEqual({ screen: 'orders', state: 'default' })
    expect(viewDepthFields({ screens: { ...screens, active: null }, states: null })).toEqual({})
    expect(commentDepthFields({ view: { screen: 'orders', state: 'empty' } })).toEqual({ screen: 'orders', state: 'empty' })
    expect(commentDepthFields({ view: {} })).toEqual({})
    expect(commentDepthFields({ view: { screen: '', state: 3 as unknown as string } })).toEqual({})
    expect(commentDepthFields({})).toEqual({})
  })

  it('computes screen navigation state', () => {
    expect(screenNavigation(null)).toEqual({ index: -1, count: 0, active: null, canBack: false, previous: null, next: null })
    expect(screenNavigation(screens)).toEqual({ index: 1, count: 3, active: 'orders', canBack: true, previous: 'dashboard', next: 'analytics' })
    expect(screenNavigation({ ...screens, active: 'dashboard', history: ['dashboard'] })).toMatchObject({
      index: 0,
      canBack: false,
      previous: null,
      next: 'orders',
    })
    expect(screenNavigation({ ...screens, active: 'analytics' })).toMatchObject({ index: 2, next: null, previous: 'orders' })
    expect(screenNavigation({ ...screens, active: 'missing' })).toMatchObject({ index: 0, active: 'dashboard' })
    expect(screenLabel(screens, 'orders')).toBe('订单')
    expect(screenLabel(screens, 'unknown')).toBe('unknown')
    expect(screenLabel(null, 'orders')).toBeNull()
  })

  it('builds typed host messages', () => {
    expect(screenShowMessage('orders')).toEqual({ v: 1, type: 'screen-show', screen: 'orders' })
    expect(screenBackMessage()).toEqual({ v: 1, type: 'screen-back' })
    expect(stateSetMessage('empty')).toEqual({ v: 1, type: 'state-set', state: 'empty' })
    expect(tokenSetMessage('--dp-token-x', '1px')).toEqual({ v: 1, type: 'token-set', id: '--dp-token-x', value: '1px' })
    expect(tokenResetMessage('--dp-token-x')).toEqual({ v: 1, type: 'token-reset', id: '--dp-token-x' })
    expect(tokenResetMessage()).toEqual({ v: 1, type: 'token-reset' })
    expect(tokensApplyMessage([{ id: '--dp-token-x', value: '1px' }])).toEqual({
      v: 1,
      type: 'tokens-apply',
      tokens: [{ id: '--dp-token-x', value: '1px' }],
    })
    expect(tokensRequestMessage()).toEqual({ v: 1, type: 'tokens-request' })
    expect(variantSelectMessage('Editorial')).toEqual({ v: 1, type: 'variant-select', variant: 'Editorial' })
  })

  it('groups tokens and separates editable from Tweak-derived values', () => {
    expect(editableTokens(tokens).map((token) => token.id)).toEqual(['--dp-token-color-ok', '--dp-token-radius-md', '--dp-token-color-chart'])
    expect(tweakTokens(tokens).map((token) => token.id)).toEqual(['tweak.t1.t1-1'])
    expect(groupedTokens(tokens).map((group) => [group.group, group.tokens.map((token) => token.id)])).toEqual([
      ['color', ['--dp-token-color-ok', '--dp-token-color-chart']],
      ['radius', ['--dp-token-radius-md']],
      ['Theme', ['tweak.t1.t1-1']],
    ])
    expect(hasDesignDepth({ screens: null, states: null, tokens: [] })).toBe(false)
    expect(hasDesignDepth({ screens: null, states, tokens: [] })).toBe(true)
    expect(hasDesignDepth({ screens, states: null, tokens: [] })).toBe(true)
    expect(hasDesignDepth({ screens: null, states: null, tokens })).toBe(true)
    expect(depthLabels('zh').tokens).toBe('设计令牌')
    expect(depthLabels('en').tokens).toBe('Design tokens')
    expect(depthLabels('zh').statusApplied).toContain('{count}')
  })
})

// ---- Components ------------------------------------------------------------

function makeBridgeState(overrides: Partial<BridgeState> = {}): BridgeState {
  return {
    connected: true,
    capabilities: { tweaks: true, carousel: false, screens: true, tokens: true, states: true },
    tweaks: [],
    variant: null,
    screens: null,
    states: null,
    tokens: [],
    relativeAssets: null,
    scriptError: null,
    resolution: {},
    ...overrides,
  }
}

const sampleScreens: ScreensState = {
  layout: 'switch',
  screens: [
    { id: 'dashboard', label: '总览', index: 0 },
    { id: 'orders', label: '订单', index: 1 },
    { id: 'analytics', label: '分析', index: 2 },
  ],
  active: 'orders',
  history: ['dashboard', 'orders'],
}

const sampleStates: DesignStatesState = { states: ['default', 'loading', 'empty'], active: 'default' }

const sampleTokens: DesignToken[] = [
  {
    id: '--dp-token-color-ok',
    label: 'Color ok',
    value: '#096b4b',
    kind: 'color',
    source: 'css',
    group: 'color',
    var: '--dp-token-color-ok',
  },
  {
    id: '--dp-token-color-chart',
    label: 'Color chart',
    value: '#16b8a6',
    kind: 'color',
    source: 'attribute',
    group: 'color',
    var: '--dp-token-color-chart',
  },
  {
    id: '--dp-token-radius-md',
    label: 'Radius md',
    value: '18px',
    kind: 'length',
    source: 'css',
    group: 'radius',
    var: '--dp-token-radius-md',
  },
  {
    id: 'tweak.t1.t1-1',
    label: 'Theme / Accent',
    value: '#6c5ce7',
    kind: 'color',
    source: 'tweak',
    group: 'Theme',
  },
]

describe('ScreensNavigator and StateSelector', () => {
  it('renders the screen list, active state, count and navigation buttons', () => {
    const calls: { show: string[]; back: number; state: string[] } = { show: [], back: 0, state: [] }
    const { container } = mount(
      createElement(ScreensNavigator, {
        screens: sampleScreens,
        states: sampleStates,
        language: 'zh',
        onShow: (id: string) => calls.show.push(id),
        onBack: () => {
          calls.back += 1
        },
        onState: (state: string) => calls.state.push(state),
      }),
    )
    const root = container.querySelector<HTMLElement>('[data-dp-screens]')!
    expect(root).not.toBeNull()
    expect(root.getAttribute('data-dp-screen-active')).toBe('orders')
    expect(root.getAttribute('data-dp-screens-layout')).toBe('switch')
    expect(root.getAttribute('aria-label')).toBe('屏幕')
    const items = Array.from(container.querySelectorAll<HTMLButtonElement>('[data-dp-screen-item]'))
    expect(items.map((item) => item.getAttribute('data-dp-screen-item'))).toEqual(['dashboard', 'orders', 'analytics'])
    expect(items.map((item) => item.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false'])
    expect(items[1]!.getAttribute('data-dp-screen-active')).toBe('true')
    expect(container.querySelector('[data-dp-screen-count]')!.textContent).toBe('2 / 3')
    const back = container.querySelector<HTMLButtonElement>('[data-dp-screen-back]')!
    const previous = container.querySelector<HTMLButtonElement>('[data-dp-screen-prev]')!
    const next = container.querySelector<HTMLButtonElement>('[data-dp-screen-next]')!
    expect(back.disabled).toBe(false)
    expect(previous.disabled).toBe(false)
    expect(next.disabled).toBe(false)

    click(items[2]!)
    expect(calls.show).toEqual(['analytics'])
    click(next)
    expect(calls.show).toEqual(['analytics', 'analytics'])
    click(previous)
    expect(calls.show).toEqual(['analytics', 'analytics', 'dashboard'])
    click(back)
    expect(calls.back).toBe(1)

    const stateRoot = container.querySelector<HTMLElement>('[data-dp-states-selector]')!
    expect(stateRoot.getAttribute('data-dp-state-active')).toBe('default')
    const select = container.querySelector<HTMLSelectElement>('[data-dp-state-select]')!
    expect(Array.from(select.options).map((option) => option.value)).toEqual(['default', 'loading', 'empty'])
    selectValue(select, 'empty')
    expect(calls.state).toEqual(['empty'])
  })

  it('disables back, previous and next at the edges and localizes labels', () => {
    const first = mount(
      createElement(ScreensNavigator, {
        screens: { ...sampleScreens, active: 'dashboard', history: ['dashboard'] },
        language: 'en',
        onShow: () => {},
        onBack: () => {},
      }),
    )
    const container = first.container
    expect(container.querySelector<HTMLButtonElement>('[data-dp-screen-back]')!.disabled).toBe(true)
    expect(container.querySelector<HTMLButtonElement>('[data-dp-screen-prev]')!.disabled).toBe(true)
    expect(container.querySelector<HTMLButtonElement>('[data-dp-screen-next]')!.disabled).toBe(false)
    expect(container.querySelector('[data-dp-screen-count]')!.textContent).toBe('1 / 3')
    expect(container.querySelector('[data-dp-screens]')!.getAttribute('aria-label')).toBe('Screens')
    expect(container.querySelector('[data-dp-screen-back]')!.getAttribute('aria-label')).toBe('Back to previous screen')

    const last = mount(
      createElement(ScreensNavigator, {
        screens: { ...sampleScreens, active: 'analytics', history: ['dashboard', 'orders', 'analytics'] },
        onShow: () => {},
        onBack: () => {},
      }),
    )
    expect(last.container.querySelector<HTMLButtonElement>('[data-dp-screen-next]')!.disabled).toBe(true)
    expect(last.container.querySelector<HTMLButtonElement>('[data-dp-screen-prev]')!.disabled).toBe(false)
    expect(last.container.querySelector('[data-dp-screen-count]')!.textContent).toBe('3 / 3')
  })

  it('renders nothing for designs without screens or states', () => {
    const empty = mount(createElement(ScreensNavigator, { screens: null, onShow: () => {}, onBack: () => {} }))
    expect(empty.container.innerHTML).toBe('')
    const emptyState = mount(createElement(StateSelector, { states: null, onState: () => {} }))
    expect(emptyState.container.innerHTML).toBe('')
    const statesOnly = mount(
      createElement(ScreensNavigator, {
        screens: null,
        states: sampleStates,
        onShow: () => {},
        onBack: () => {},
        onState: () => {},
      }),
    )
    expect(statesOnly.container.querySelector('[data-dp-screens]')).toBeNull()
    expect(statesOnly.container.querySelector('[data-dp-states-selector]')).not.toBeNull()
    const screensOnly = mount(
      createElement(ScreensNavigator, { screens: sampleScreens, states: sampleStates, onShow: () => {}, onBack: () => {} }),
    )
    expect(screensOnly.container.querySelector('[data-dp-states-selector]')).toBeNull()
  })
})

describe('useDesignDepth and the DesignDepth composite', () => {
  it('sends typed messages from the hook and exposes view fields', () => {
    let controller: DesignDepthController | null = null
    const send = vi.fn()
    const bridge = { state: makeBridgeState({ screens: sampleScreens, states: sampleStates, tokens: sampleTokens }), send }
    const Probe = (): null => {
      controller = useDesignDepth(bridge)
      return null
    }
    mount(createElement(Probe))
    expect(controller).not.toBeNull()
    expect(controller!.navigation).toMatchObject({ index: 1, count: 3, canBack: true, previous: 'dashboard', next: 'analytics' })
    expect(controller!.hasDepth).toBe(true)
    expect(controller!.viewFields()).toEqual({ screen: 'orders', state: 'default' })

    controller!.showScreen('analytics')
    controller!.back()
    controller!.next()
    controller!.previous()
    controller!.setState('empty')
    controller!.setToken('--dp-token-color-ok', '#ff0000')
    controller!.applyTokens([{ id: '--dp-token-x', value: '1px' }])
    controller!.resetTokens('--dp-token-x')
    controller!.resetTokens()
    controller!.refresh()
    controller!.selectVariant('Editorial')
    expect(send.mock.calls.map((call) => call[0])).toEqual([
      { v: 1, type: 'screen-show', screen: 'analytics' },
      { v: 1, type: 'screen-back' },
      { v: 1, type: 'screen-show', screen: 'analytics' },
      { v: 1, type: 'screen-show', screen: 'dashboard' },
      { v: 1, type: 'state-set', state: 'empty' },
      { v: 1, type: 'token-set', id: '--dp-token-color-ok', value: '#ff0000' },
      { v: 1, type: 'tokens-apply', tokens: [{ id: '--dp-token-x', value: '1px' }] },
      { v: 1, type: 'token-reset', id: '--dp-token-x' },
      { v: 1, type: 'token-reset' },
      { v: 1, type: 'tokens-request' },
      { v: 1, type: 'variant-select', variant: 'Editorial' },
    ])
  })

  it('renders the composite bar and opens the tokens panel', () => {
    const send = vi.fn()
    const bridge = { state: makeBridgeState({ screens: sampleScreens, states: sampleStates, tokens: sampleTokens }), send }
    const { container } = mount(createElement(DesignDepth, { bridge, language: 'zh' }))
    expect(container.querySelector('[data-dp-screens]')).not.toBeNull()
    expect(container.querySelector('[data-dp-action="tokens"]')).not.toBeNull()
    expect(container.querySelector('[data-dp-tokens-panel]')).toBeNull()

    click(container.querySelector('[data-dp-screen-item="analytics"]')!)
    expect(send.mock.calls.at(-1)![0]).toEqual({ v: 1, type: 'screen-show', screen: 'analytics' })

    selectValue(container.querySelector('[data-dp-state-select]')!, 'empty')
    expect(send.mock.calls.at(-1)![0]).toEqual({ v: 1, type: 'state-set', state: 'empty' })

    click(container.querySelector('[data-dp-action="tokens"]')!)
    const panel = container.querySelector<HTMLElement>('[data-dp-tokens-panel]')!
    expect(panel).not.toBeNull()
    expect(container.querySelector('[data-dp-action="tokens"]')!.getAttribute('aria-expanded')).toBe('true')

    const okInput = panel.querySelector<HTMLInputElement>('[data-dp-token="--dp-token-color-ok"] [data-dp-token-input]')!
    typeInto(okInput, '#ff0000')
    expect(send.mock.calls.at(-1)![0]).toEqual({ v: 1, type: 'token-set', id: '--dp-token-color-ok', value: '#ff0000' })

    click(panel.querySelector('[data-dp-token-action="close"]')!)
    expect(container.querySelector('[data-dp-tokens-panel]')).toBeNull()
    expect(container.querySelector('[data-dp-action="tokens"]')!.getAttribute('aria-expanded')).toBe('false')
  })

  it('renders nothing when the bridge exposes no depth data', () => {
    const send = vi.fn()
    const bridge = { state: makeBridgeState(), send }
    const { container } = mount(createElement(DesignDepth, { bridge }))
    expect(container.innerHTML).toBe('')
  })
})
