/**
 * Component test for the inline card's fence shell.
 *
 * The real document loader and preview surface are mocked so the test covers
 * the fence parsing call, the streaming/invalid fallback, the card header,
 * expand, open-in-sidebar and focus reload without a browser or a DSH host.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createElement } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { DESIGN_KIND } from '../src/shared/constants.ts'
import { fileAddressOf, revisionOf } from '../src/shared/address.ts'
import { makeDesignFence } from '../src/client/DesignCard.tsx'
import type { DesignFenceProps } from '../src/client/DesignCard.tsx'
import type { DesignContext } from '../src/client/platform.ts'

const surfaceProps = vi.hoisted(() => ({
  current: null as null | { commentKey: string; feedbackPath: string; seat: string; scheme?: string },
}))

const documentState = vi.hoisted(() => ({
  value: {
    status: 'ready' as const,
    canPreview: true,
    html: '<!doctype html><html></html>',
    error: null,
    frameRevision: 0,
    refresh: vi.fn(),
    reload: vi.fn(),
    absolutePath: '/ws/design/a.design.html',
  },
}))

vi.mock('../src/client/DesignSurface.tsx', () => ({
  DesignSurface: (props: { commentKey: string; feedbackPath: string; seat: string; scheme?: string }) => {
    surfaceProps.current = props
    return null
  },
}))

vi.mock('../src/client/hooks/useDesignDocument.ts', () => ({
  useDesignPathDocument: () => documentState.value,
}))

vi.mock('../src/client/hooks/useUiState.ts', () => ({
  useDeveloperTools: () => true,
  useColorScheme: () => 'light',
}))

vi.mock('../src/client/i18n.ts', () => ({
  useTranslate: () => (key: string) => key,
}))

const openResource = vi.fn()
const ctx = { sidebarRight: { openResource } } as unknown as DesignContext
const Fence = makeDesignFence(ctx) as unknown as ComponentType<DesignFenceProps>

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  surfaceProps.current = null
  openResource.mockReset()
  documentState.value.reload.mockReset()
  documentState.value.refresh.mockReset()
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

function render(code: string, extra: Partial<DesignFenceProps> = {}): void {
  act(() => {
    root.render(createElement(Fence, { sessionId: 's1', code, ...extra }))
  })
}

function card(): Element | null {
  return container.querySelector('[data-dpr-card]')
}

describe('inline design fence', () => {
  it('keeps the plain code block while streaming', () => {
    render('a.design.html', { streaming: true, children: createElement('span', null, 'code') })
    expect(card()).toBeNull()
    expect(container.textContent).toContain('code')
    expect(surfaceProps.current).toBeNull()
  })

  it('keeps the plain code block for an invalid body', () => {
    render('not a design file', { children: createElement('code', null, 'not a design file') })
    expect(card()).toBeNull()
    expect(container.textContent).toContain('not a design file')
  })

  it('renders the card and hands the surface the file identity', () => {
    render('path: a.design.html\ntitle: Login')
    expect(card()).not.toBeNull()
    expect(container.textContent).toContain('Login')
    expect(container.textContent).toContain('a.design.html')
    expect(surfaceProps.current).toMatchObject({
      commentKey: `abs:/ws/design/a.design.html#${revisionOf(documentState.value.html)}`,
      feedbackPath: '/ws/design/a.design.html',
      seat: 'card',
    })
  })

  it('expands and collapses the card', () => {
    render('a.design.html')
    const button = [...container.querySelectorAll('button')].find((candidate) =>
      candidate.textContent?.includes('card.expand'),
    )
    expect(button).toBeDefined()
    act(() => {
      button?.click()
    })
    expect(card()?.classList.contains('is-expanded')).toBe(true)
    expect(container.textContent).toContain('card.collapse')
  })

  it('opens the same file in the sidebar tab', () => {
    render('a.design.html')
    const button = container.querySelector('button[aria-label="card.openTab"]')
    expect(button).not.toBeNull()
    act(() => {
      ;(button as HTMLButtonElement).click()
    })
    expect(openResource).toHaveBeenCalledWith(fileAddressOf('s1', '/ws/design/a.design.html'), {
      kind: DESIGN_KIND,
    })
  })

  it('reloads a settled card when the window regains focus', () => {
    render('a.design.html')
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    expect(documentState.value.refresh).toHaveBeenCalledTimes(1)
    expect(documentState.value.reload).not.toHaveBeenCalled()
  })
})
