import { describe, expect, it } from 'vitest'
import { isFrameMessage, isHostMessage, isInitMessage } from '../src/shared/protocol.ts'

const snapshot = { tag: 'button', text: 'Sign in', classes: ['cta'], styles: { display: 'block' } }
const rect = { x: 1, y: 2, w: 3, h: 4 }

describe('frame messages', () => {
  it('accepts hello, ready and pick', () => {
    expect(isFrameMessage({ v: 1, type: 'hello' })).toBe(true)
    expect(isFrameMessage({ v: 1, type: 'ready', capabilities: { tweaks: true, carousel: false } })).toBe(true)
    expect(isFrameMessage({ v: 1, type: 'pick', selector: '.cta', snapshot, rect })).toBe(true)
  })

  it('rejects wrong versions, unknown types and malformed picks', () => {
    expect(isFrameMessage({ v: 2, type: 'hello' })).toBe(false)
    expect(isFrameMessage({ v: 1, type: 'nope' })).toBe(false)
    expect(isFrameMessage({ v: 1, type: 'pick', selector: '.cta', snapshot: {}, rect })).toBe(false)
    expect(isFrameMessage({ v: 1, type: 'pick', selector: '.cta', snapshot, rect: { x: 0 } })).toBe(false)
  })

  it('bounds tweak groups and controls', () => {
    const group = { id: 't1', label: 'Player', visible: true, controls: [] }
    expect(isFrameMessage({ v: 1, type: 'tweaks', groups: [group] })).toBe(true)
    expect(isFrameMessage({ v: 1, type: 'tweaks', groups: [{ ...group, visible: 'yes' }] })).toBe(false)
    expect(
      isFrameMessage({
        v: 1,
        type: 'tweaks',
        groups: [{ ...group, controls: [{ id: 'c1', kind: 'slider', label: 'R', value: 1, min: 0, max: 2, step: 1 }] }],
      }),
    ).toBe(true)
    expect(
      isFrameMessage({
        v: 1,
        type: 'tweaks',
        groups: [{ ...group, controls: [{ id: 'c1', kind: 'slider', label: 'R', value: 1, min: 0 }] }],
      }),
    ).toBe(false)
  })

  it('rejects oversized asset samples', () => {
    expect(isFrameMessage({ v: 1, type: 'relative-assets', count: 1, samples: ['a.css'] })).toBe(true)
    expect(isFrameMessage({ v: 1, type: 'relative-assets', count: 1, samples: new Array(20).fill('a') })).toBe(false)
  })

  it('validates captured controls and widget state in both directions', () => {
    const interaction = {
      controls: [{ groupId: 't1', controlId: 't1-1', label: 'Orders / Status', value: 'refunded' }],
      widgetState: { tab: 'orders' },
    }
    const pick = { v: 1, type: 'pick', selector: '.cta', snapshot, rect }
    expect(isFrameMessage({ ...pick, interaction })).toBe(true)
    expect(isHostMessage({ v: 1, type: 'scroll-to', id: 'comment', interaction })).toBe(true)
    expect(isFrameMessage({ ...pick, interaction: { ...interaction, widgetState: { oversized: 'x'.repeat(20_000) } } })).toBe(false)
    const circular: { self?: unknown } = {}
    circular.self = circular
    expect(isFrameMessage({ v: 1, type: 'widget-state', state: circular })).toBe(false)
  })
})

describe('host messages', () => {
  it('accepts mode, theme, comments and control commands', () => {
    expect(isHostMessage({ v: 1, type: 'mode', mode: 'annotate' })).toBe(true)
    expect(isHostMessage({ v: 1, type: 'theme', scheme: 'dark' })).toBe(true)
    expect(isHostMessage({ v: 1, type: 'comments', comments: [{ id: 'c1', selector: '.a', snapshot }] })).toBe(true)
    expect(isHostMessage({ v: 1, type: 'tweak-set', groupId: 't', controlId: 'c', value: 3 })).toBe(true)
    expect(isHostMessage({ v: 1, type: 'tweak-reset', groupId: 't' })).toBe(true)
    expect(isHostMessage({ v: 1, type: 'language', language: 'zh' })).toBe(true)
  })

  it('rejects malformed values', () => {
    expect(isHostMessage({ v: 1, type: 'mode', mode: 'edit' })).toBe(false)
    expect(isHostMessage({ v: 1, type: 'comments', comments: [{ id: 1, selector: '.a' }] })).toBe(false)
    expect(isHostMessage({ v: 1, type: 'tweak-set', groupId: 't', controlId: 'c', value: {} })).toBe(false)
    expect(isHostMessage({ v: 1, type: 'language', language: 'fr' })).toBe(false)
  })
})

describe('init envelope', () => {
  it('accepts a full envelope and rejects a missing port shape', () => {
    expect(
      isInitMessage({ v: 1, type: 'init', scheme: 'light', language: 'zh', mode: 'browse', comments: [{ id: 'c1', selector: '.a' }] }),
    ).toBe(true)
    expect(isInitMessage({ v: 1, type: 'init', scheme: 'sepia', language: 'zh', mode: 'browse', comments: [] })).toBe(false)
    expect(isInitMessage({ v: 1, type: 'init', scheme: 'light', mode: 'browse', comments: [] })).toBe(false)
  })
})
