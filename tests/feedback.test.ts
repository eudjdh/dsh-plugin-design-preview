import { describe, expect, it } from 'vitest'
import { buildFeedback } from '../src/client/feedback.ts'
import { en, zh } from '../src/client/locales.ts'
import type { DesignComment, TweakGroup } from '../src/shared/types.ts'

const t = (key: string, params?: Record<string, unknown>): string => {
  let text = (en as Record<string, string>)[key] ?? key
  for (const [name, value] of Object.entries(params ?? {})) text = text.replaceAll(`{${name}}`, String(value))
  return text
}

const comment = (id: string, note: string): DesignComment => ({
  id,
  kind: 'element',
  selector: `.${id}`,
  snapshot: { tag: 'button', text: 'Sign in', classes: [id], styles: { display: 'block' } },
  note,
  createdAt: 1,
})

const groups: TweakGroup[] = [
  {
    id: 't1',
    label: 'Player',
    visible: true,
    controls: [
      { id: 'c1', kind: 'slider', label: 'Radius', value: 18, min: 0, max: 40, step: 1, unit: 'px' },
      { id: 'c2', kind: 'toggle', label: 'Playing', value: true },
    ],
  },
]

describe('buildFeedback', () => {
  it('uses the singular header and lists one comment', () => {
    const text = buildFeedback({
      t,
      path: 'design/a.design.html',
      viewport: '390×844 (85%)',
      scheme: 'dark',
      variant: { count: 1, index: 0, name: 'Compact' },
      tweaks: [],
      comments: [comment('cta', 'make it full width')],
      resolution: {},
    })
    expect(text).toContain('I left 1 comment')
    expect(text).not.toContain('Variant')
    expect(text).toContain('File: `design/a.design.html`')
    expect(text).toContain('Viewport: 390×844 (85%), Theme: dark')
    expect(text).toContain('1. `.cta` ("Sign in")')
    expect(text).toContain('Comment: make it full width')
    expect(text).toContain('Observed styles: display=block')
  })

  it('uses the plural header, variant and control values', () => {
    const text = buildFeedback({
      t,
      path: 'b.design.html',
      viewport: '1280×800 (100%)',
      scheme: 'light',
      variant: { count: 3, index: 1, name: 'Editorial' },
      tweaks: groups,
      comments: [comment('a', 'one'), comment('b', '')],
      resolution: { b: false },
    })
    expect(text).toContain('I left 2 comments')
    expect(text).toContain('Variant: Editorial')
    expect(text).toContain('Radius=18px; Playing=on')
    expect(text).toContain('(no comment text)')
    expect(text).toContain('`.b` ("Sign in") ⚠')
  })

  it('has every English key translated', () => {
    for (const key of Object.keys(en)) {
      expect(zh[key as keyof typeof zh], key).toBeTruthy()
    }
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort())
  })

  it('reports each comment’s captured view across devices and variants', () => {
    const text = buildFeedback({
      t,
      path: 'versions/login.design.html',
      viewport: '900×500 (100%)',
      scheme: 'light',
      variant: { count: 2, index: 1, name: 'Sending variant' },
      tweaks: [],
      comments: [
        {
          ...comment('a', 'mobile action'),
          view: { device: 'mobile', width: 390, height: 844, scale: 1, fit: true, scheme: 'dark', variant: 'Compact' },
          interaction: {
            controls: [{ groupId: 't1', controlId: 't1-1', label: 'Orders / Status', value: 'refunded' }],
            widgetState: { data: 'private widget data' },
          },
        },
        { ...comment('b', 'desktop action'), view: { device: 'desktop', width: 1280, height: 800, scale: 0.75, fit: false, scheme: 'light', variant: 'Editorial' } },
      ],
      resolution: {},
    })
    expect(text).toContain('View when marked: 390×844 (100%) · Dark · Compact')
    expect(text).toContain('View when marked: 1280×800 (75%) · Light · Editorial')
    expect(text).toContain('Design controls when marked: Orders / Status=refunded')
    expect(text).not.toContain('private widget data')
    expect(text).not.toContain('Sending variant')
  })

  it('lists identical settings once and preserves different settings on their own comments', () => {
    const status = { groupId: 'orders', controlId: 'status', label: 'Orders / Status', value: 'refunded' }
    const radius = { groupId: 'player', controlId: 'radius', label: 'Player / Radius', value: 18, unit: 'px' }
    const text = buildFeedback({
      t,
      path: 'design.html',
      viewport: '390×844',
      scheme: 'light',
      variant: null,
      tweaks: [],
      comments: [
        { ...comment('first', 'one'), interaction: { controls: [status, radius], widgetState: null } },
        { ...comment('second', 'two'), interaction: { controls: [radius, status], widgetState: { filter: 'local' } } },
        { ...comment('third', 'three'), interaction: { controls: [{ ...status, value: 'paid' }], widgetState: null } },
      ],
      resolution: {},
    })
    expect(text.match(/Orders \/ Status=refunded/g)).toHaveLength(1)
    expect(text.match(/Design controls when marked: Settings 1/g)).toHaveLength(2)
    expect(text).toContain('Design controls when marked (Settings 1): Orders / Status=refunded; Player / Radius=18px')
    expect(text).toMatch(/3\. .*\n   - Design controls when marked: Orders \/ Status=paid/)
    expect(text).not.toContain('filter')
  })
})
