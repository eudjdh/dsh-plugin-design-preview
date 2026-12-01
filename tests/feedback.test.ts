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
})
