/**
 * Tweak studio tests: pure helpers (validation/clamping, JSON/URL round-trip,
 * history, compare, capture) and the TweakStudio component (undo/redo, dual
 * inputs, reset, JSON/URL/compare sections, capture, focus/keyboard).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createElement } from 'react'
import type { ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'

import { translate } from '../src/client/i18n.ts'
import {
  TWEAK_COALESCE_MS,
  applyTweakPayload,
  buildTweakPayload,
  buildTweakUrl,
  captureTweakInteraction,
  capturedControlsFromGroups,
  changedFromDefaults,
  clearTweakUrl,
  decodeTweakPayload,
  defaultTweakValues,
  describeTweaks,
  designBasename,
  diffTweakValues,
  encodeTweakPayload,
  exportTweakDocument,
  initialHistory,
  normalizeColor,
  normalizeTweakValue,
  parseTweakJson,
  parseTweakSettings,
  readTweakUrl,
  recordHistory,
  redoHistory,
  stringifyTweakJson,
  tweakFileName,
  tweakOptionLabel,
  tweakValuesEqual,
  undoHistory,
  urlPayloadMatchesDesign,
} from '../src/client/tweak-studio.ts'
import type { TweakDescriptor, TweakDescriptorSet, TweakPayload } from '../src/client/tweak-studio.ts'
import type { TweakGroup } from '../src/shared/types.ts'
import { TweakStudio } from '../src/client/components/TweakStudio.tsx'
import type { TweakStudioProps } from '../src/client/components/TweakStudio.tsx'
import { TweakPopover } from '../src/client/components/TweakPopover.tsx'

const t = (key: string, params?: Record<string, unknown>): string => translate('en', key, params)

function groups(overrides: { radius?: number; accent?: string; spark?: boolean; chart?: string; rows?: number; status?: string } = {}): TweakGroup[] {
  return [
    {
      id: 't1',
      label: 'Look',
      visible: true,
      controls: [
        {
          id: 't1-1',
          kind: 'slider',
          label: 'Radius',
          value: overrides.radius ?? 18,
          min: 0,
          max: 40,
          step: 1,
          unit: 'px',
          defaultValue: 18,
          bindingKey: 'key-radius',
        },
        {
          id: 't1-2',
          kind: 'color',
          label: 'Accent',
          value: overrides.accent ?? '#7c3aed',
          defaultValue: '#7c3aed',
          bindingKey: 'key-accent',
        },
        {
          id: 't1-3',
          kind: 'toggle',
          label: 'Spark',
          value: overrides.spark ?? true,
          defaultValue: true,
          bindingKey: 'key-spark',
        },
        {
          id: 't1-4',
          kind: 'select',
          label: 'Chart',
          value: overrides.chart ?? 'area',
          options: [
            { label: 'Area', value: 'area' },
            { label: 'Bar', value: 'bar' },
          ],
          defaultValue: 'area',
          bindingKey: 'key-chart',
        },
      ] as unknown as TweakGroup['controls'],
    },
    {
      id: 't2',
      label: 'Orders',
      visible: true,
      controls: [
        {
          id: 't2-1',
          kind: 'slider',
          label: 'Rows',
          value: overrides.rows ?? 4,
          min: 2,
          max: 8,
          step: 1,
          defaultValue: 4,
          bindingKey: 'key-rows',
        },
        {
          id: 't2-2',
          kind: 'select',
          label: 'Status',
          value: overrides.status ?? 'all',
          options: [
            { label: 'All', value: 'all' },
            { label: 'Refunded', value: 'refunded' },
          ],
          defaultValue: 'all',
          bindingKey: 'key-status',
        },
      ] as unknown as TweakGroup['controls'],
    },
    {
      id: 't3',
      label: 'Hidden variant',
      visible: false,
      controls: [
        {
          id: 't3-1',
          kind: 'slider',
          label: 'Hidden',
          value: 5,
          min: 0,
          max: 10,
          step: 1,
          defaultValue: 5,
          bindingKey: 'key-hidden',
        },
      ] as unknown as TweakGroup['controls'],
    },
  ]
}

function descriptors(overrides: Parameters<typeof groups>[0] = {}): TweakDescriptorSet {
  return describeTweaks(groups(overrides))
}

// ---- pure helpers ----------------------------------------------------------

describe('Tweak descriptor normalisation', () => {
  it('flattens groups, normalises colours and keeps authored defaults', () => {
    const set = describeTweaks(groups({ accent: '#ABC' }))
    expect(set.list.map((entry) => entry.controlId)).toEqual(['t1-1', 't1-2', 't1-3', 't1-4', 't2-1', 't2-2', 't3-1'])
    const accent = set.byId.get('t1-2')!
    expect(accent.value).toBe('#aabbcc')
    expect(accent.defaultValue).toBe('#7c3aed')
    expect(accent.bindingKey).toBe('key-accent')
    const radius = set.byId.get('t1-1')!
    expect(radius).toMatchObject({ min: 0, max: 40, step: 1, unit: 'px', defaultValue: 18 })
    expect(set.byGroup.get('t1')?.map((entry) => entry.controlId)).toEqual(['t1-1', 't1-2', 't1-3', 't1-4'])
    expect(set.groups.map((group) => [group.id, group.visible])).toEqual([['t1', true], ['t2', true], ['t3', false]])
    expect(defaultTweakValues(set)).toEqual({ 't1-1': 18, 't1-2': '#7c3aed', 't1-3': true, 't1-4': 'area', 't2-1': 4, 't2-2': 'all', 't3-1': 5 })
  })

  it('normalises and clamps raw values, rejecting invalid ones', () => {
    const set = descriptors()
    const radius = set.byId.get('t1-1')!
    expect(normalizeTweakValue(radius, 25)).toEqual({ value: 25, normalized: false })
    expect(normalizeTweakValue(radius, '30')).toEqual({ value: 30, normalized: false })
    expect(normalizeTweakValue(radius, 99)).toEqual({ value: 40, normalized: true })
    expect(normalizeTweakValue(radius, -5)).toEqual({ value: 0, normalized: true })
    expect(normalizeTweakValue(radius, 'abc')).toBeUndefined()
    expect(normalizeTweakValue(radius, true)).toBeUndefined()
    expect(normalizeTweakValue(radius, null)).toBeUndefined()

    const accent = set.byId.get('t1-2')!
    expect(normalizeColor('#AbC')).toBe('#aabbcc')
    expect(normalizeColor('ff0000')).toBe('#ff0000')
    expect(normalizeColor('red')).toBeUndefined()
    expect(normalizeTweakValue(accent, '#FFF')).toEqual({ value: '#ffffff', normalized: true })
    expect(normalizeTweakValue(accent, '#112233')).toEqual({ value: '#112233', normalized: false })
    expect(normalizeTweakValue(accent, 42)).toBeUndefined()

    const spark = set.byId.get('t1-3')!
    expect(normalizeTweakValue(spark, false)).toEqual({ value: false, normalized: false })
    expect(normalizeTweakValue(spark, 'false')).toBeUndefined()
    const chart = set.byId.get('t1-4')!
    expect(normalizeTweakValue(chart, 'bar')).toEqual({ value: 'bar', normalized: false })
    expect(normalizeTweakValue(chart, 'pie')).toBeUndefined()
    expect(normalizeTweakValue(chart, true)).toBeUndefined()
    expect(tweakOptionLabel(chart, 'bar')).toBe('Bar')
    expect(tweakOptionLabel(chart, 'nope')).toBe('nope')
  })

  it('applies a payload with clamping, unknown/invalid accounting and changed updates', () => {
    const set = descriptors()
    const result = applyTweakPayload(set, {
      v: 1,
      c: { 't1-1': 99, 't1-2': '#FFF', 't1-3': false, 't1-4': 'pie', 't2-1': '6', nope: 1 },
    })
    expect(result.values).toEqual({ 't1-1': 40, 't1-2': '#ffffff', 't1-3': false, 't2-1': 6 })
    expect(result.applied).toBe(4)
    expect(result.clamped).toBe(2)
    expect(result.unknown).toEqual(['nope'])
    expect(result.invalid).toEqual(['t1-4'])
    expect(result.ignored).toBe(2)
    expect(result.updates).toEqual([
      { groupId: 't1', controlId: 't1-1', value: 40 },
      { groupId: 't1', controlId: 't1-2', value: '#ffffff' },
      { groupId: 't1', controlId: 't1-3', value: false },
      { groupId: 't2', controlId: 't2-1', value: 6 },
    ])
  })

  it('diffs values and reports changes from defaults', () => {
    const set = descriptors()
    const defaults = defaultTweakValues(set)
    expect(changedFromDefaults(set, defaults)).toEqual([])
    const changed = { ...defaults, 't1-1': 26, 't1-2': '#000000' }
    expect(changedFromDefaults(set, changed).map((entry) => entry.controlId)).toEqual(['t1-1', 't1-2'])
    expect(diffTweakValues(set, defaults, changed)).toEqual([
      { groupId: 't1', controlId: 't1-1', value: 26 },
      { groupId: 't1', controlId: 't1-2', value: '#000000' },
    ])
    expect(tweakValuesEqual({ a: 1 }, { a: 1 })).toBe(true)
    expect(tweakValuesEqual({ a: 1 }, { a: 2 })).toBe(false)
    expect(tweakValuesEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false)
  })
})

describe('Tweak JSON round-trip', () => {
  it('exports the shared settings envelope and parses it back with extras', () => {
    const set = descriptors({ radius: 26 })
    const values = { ...defaultTweakValues(set), 't1-1': 26, 't1-2': '#ff0000' }
    const text = stringifyTweakJson(set, values, 'aurora-dashboard.design.html', {
      tokens: { '--dp-token-color-accent': '#ff0000' },
      screen: 'overview',
      state: 'hover',
    })
    const parsed = JSON.parse(text)
    expect(parsed).toMatchObject({
      version: 1,
      v: 1,
      design: 'aurora-dashboard.design.html',
      tokens: { '--dp-token-color-accent': '#ff0000' },
      screen: 'overview',
      state: 'hover',
      controls: { 't1-1': 26, 't1-2': '#ff0000', 't1-3': true, 't1-4': 'area', 't2-1': 4, 't2-2': 'all', 't3-1': 5 },
      tweaks: { 't1-1': 26, 't1-2': '#ff0000', 't1-3': true, 't1-4': 'area', 't2-1': 4, 't2-2': 'all', 't3-1': 5 },
    })
    const round = parseTweakJson(text)
    expect(round.ok).toBe(true)
    if (!round.ok) return
    expect(round.payload).toEqual({
      v: 1,
      d: 'aurora-dashboard.design.html',
      c: { 't1-1': 26, 't1-2': '#ff0000', 't1-3': true, 't1-4': 'area', 't2-1': 4, 't2-2': 'all', 't3-1': 5 },
    })
    expect(round.extras).toEqual({
      tokens: { '--dp-token-color-accent': '#ff0000' },
      screen: 'overview',
      state: 'hover',
    })
  })

  it('accepts legacy, compact and nested tweak payloads; rejects malformed input', () => {
    const legacy = parseTweakJson(JSON.stringify({ version: 1, design: 'x.design.html', controls: { 't1-1': 20 } }))
    expect(legacy).toMatchObject({ ok: true, payload: { v: 1, d: 'x.design.html', c: { 't1-1': 20 } } })
    const compact = parseTweakJson(JSON.stringify({ v: 1, d: 'x.design.html', c: { 't1-1': 22 } }))
    expect(compact).toMatchObject({ ok: true, payload: { v: 1, d: 'x.design.html', c: { 't1-1': 22 } } })
    const nested = parseTweakJson(JSON.stringify({ v: 1, tweaks: { controls: { 't1-1': 24 }, design: 'y.design.html' } }))
    expect(nested).toMatchObject({ ok: true, payload: { v: 1, d: 'y.design.html', c: { 't1-1': 24 } } })
    expect(parseTweakJson('{nope')).toEqual({ ok: false, error: 'invalid-json' })
    expect(parseTweakJson('[]')).toEqual({ ok: false, error: 'invalid-shape' })
    expect(parseTweakJson(JSON.stringify({ v: 2, tweaks: { 't1-1': 1 } }))).toEqual({ ok: false, error: 'unsupported-version' })
    expect(parseTweakJson(JSON.stringify({ v: 1, tokens: { '--dp-token-x': '#fff' } }))).toEqual({ ok: false, error: 'invalid-shape' })
    expect(parseTweakJson('')).toEqual({ ok: false, error: 'invalid-json' })
  })

  it('extracts tweaks from a shared DesignSettings object for cross-panel import', () => {
    expect(parseTweakSettings({ tweaks: { 't1-1': 21, 't1-2': '#ABC' } })).toEqual({
      v: 1,
      c: { 't1-1': 21, 't1-2': '#ABC' },
    })
    expect(parseTweakSettings({ tweaks: { controls: { 't1-1': 21 } } })).toEqual({ v: 1, c: { 't1-1': 21 } })
    expect(parseTweakSettings({ tokens: { '--dp-token-x': '#fff' } })).toBeNull()
    expect(parseTweakSettings({})).toBeNull()
  })

  it('exportTweakDocument omits empty design/extras and keeps defaults', () => {
    const set = descriptors()
    const doc = exportTweakDocument(set, defaultTweakValues(set))
    expect(doc.version).toBe(1)
    expect(doc.v).toBe(1)
    expect(doc.design).toBeUndefined()
    expect(doc.tokens).toBeUndefined()
    expect(doc.controls['t1-1']).toBe(18)
    expect(doc.tweaks['t1-1']).toBe(18)
  })
})

describe('Tweak URL encoding', () => {
  const payload: TweakPayload = { v: 1, d: 'aurora-dashboard.design.html', c: { 't1-1': 26, 't1-2': '#ff0000' } }

  it('builds changed-only compact payloads scoped to the design', () => {
    const set = descriptors({ radius: 26 })
    const values = { ...defaultTweakValues(set), 't1-1': 26, 't1-2': '#ff0000' }
    expect(buildTweakPayload(set, values, { design: 'aurora-dashboard.design.html', changedOnly: true })).toEqual({
      v: 1,
      d: 'aurora-dashboard.design.html',
      c: { 't1-1': 26, 't1-2': '#ff0000' },
    })
    expect(buildTweakPayload(set, defaultTweakValues(set), { changedOnly: true })).toEqual({ v: 1, c: {} })
    expect(buildTweakPayload(set, values, { changedOnly: false }).c['t1-3']).toBe(true)
  })

  it('round-trips base64url payloads, including unicode design names', () => {
    const encoded = encodeTweakPayload({ v: 1, d: '登录页.design.html', c: { 't1-1': 26, 't1-4': 'bar' } })
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(decodeTweakPayload(encoded)).toEqual({ v: 1, d: '登录页.design.html', c: { 't1-1': 26, 't1-4': 'bar' } })
    expect(decodeTweakPayload(JSON.stringify({ v: 1, c: { 't1-1': 20 } }))).toEqual({ v: 1, c: { 't1-1': 20 } })
    expect(decodeTweakPayload(encodeURIComponent(JSON.stringify({ v: 1, c: { 't1-1': 21 } })))).toEqual({ v: 1, c: { 't1-1': 21 } })
  })

  it('handles long, truncated, partial and non-primitive payloads safely', () => {
    expect(decodeTweakPayload('')).toBeNull()
    expect(decodeTweakPayload('not-base64-$$')).toBeNull()
    expect(decodeTweakPayload(encodeTweakPayload(payload).slice(0, 12))).toBeNull()
    expect(decodeTweakPayload('eyJ2IjoxLCJjIjp7')).toBeNull()
    expect(decodeTweakPayload(JSON.stringify({ v: 1, c: { 't1-1': { nested: true }, 't1-2': '#fff', bad: [1] } }))).toEqual({
      v: 1,
      c: { 't1-2': '#fff' },
    })
    expect(decodeTweakPayload(JSON.stringify({ v: 1, c: 'nope' }))).toBeNull()
    expect(decodeTweakPayload(JSON.stringify({ v: 2, c: {} }))).toBeNull()
  })

  it('writes the payload to the hash while preserving query and other hash params', () => {
    const built = buildTweakUrl('https://dsh.example/?token=t#keep=1&dp-tweak=old', payload)
    expect(built.ok).toBe(true)
    const url = new URL(built.url)
    expect(url.search).toBe('?token=t')
    expect(url.hash).toContain('keep=1')
    expect(url.hash).not.toContain('dp-tweak=old')
    const read = readTweakUrl(built.url)
    expect(read?.source).toBe('hash')
    expect(read?.payload).toEqual(payload)
    expect(read?.raw).toBe(encodeTweakPayload(payload))

    // Replacing the same link is idempotent.
    expect(buildTweakUrl(built.url, payload).url).toBe(built.url)
  })

  it('clears the payload and preserves everything else', () => {
    const built = buildTweakUrl('https://dsh.example/path?token=t&dp-tweak=query#keep=1', payload).url
    const cleared = clearTweakUrl(built)
    const url = new URL(cleared)
    expect(url.searchParams.get('dp-tweak')).toBeNull()
    expect(url.hash).toBe('#keep=1')
    expect(url.searchParams.get('token')).toBe('t')
    expect(clearTweakUrl('https://dsh.example/')).toBe('https://dsh.example/')
  })

  it('reads a query fallback and ignores mismatched or malformed values', () => {
    const encoded = encodeTweakPayload(payload)
    const fromQuery = readTweakUrl(`https://dsh.example/?dp-tweak=${encoded}&token=t`)
    expect(fromQuery?.source).toBe('query')
    expect(fromQuery?.payload).toEqual(payload)
    expect(readTweakUrl('https://dsh.example/?dp-tweak=broken')).toBeNull()
    expect(readTweakUrl('https://dsh.example/#dp-tweak=broken')).toBeNull()
    expect(readTweakUrl('https://dsh.example/')).toBeNull()
    expect(urlPayloadMatchesDesign(payload, 'aurora-dashboard.design.html')).toBe(true)
    expect(urlPayloadMatchesDesign(payload, 'other.design.html')).toBe(false)
    expect(urlPayloadMatchesDesign({ v: 1, c: {} }, 'other.design.html')).toBe(true)
    expect(urlPayloadMatchesDesign(payload, undefined)).toBe(true)
  })

  it('refuses URLs whose encoded payload is too long and sanitises file names', () => {
    const huge: TweakPayload = { v: 1, c: {} }
    for (let index = 0; index < 400; index += 1) {
      ;(huge.c as Record<string, unknown>)[`k${index}`] = `value-${index}-${'x'.repeat(20)}`
    }
    const built = buildTweakUrl('https://dsh.example/', huge)
    expect(built.ok).toBe(false)
    expect(built.reason).toBe('too-long')
    expect(built.url).toBe('https://dsh.example/')
    expect(buildTweakUrl('not a url', payload).ok).toBe(false)

    expect(designBasename('/ws/designs/aurora-dashboard.design.html')).toBe('aurora-dashboard.design.html')
    expect(designBasename('dsh-resource://file/session/s/designs/a%20b.design.html')).toBe('a b.design.html')
    expect(designBasename(undefined, 'fallback')).toBe('fallback')
    expect(tweakFileName('aurora-dashboard.design.html')).toBe('aurora-dashboard-tweaks.json')
    expect(tweakFileName('登录页.design.html')).toBe('design-tweaks.json')
    expect(tweakFileName(undefined)).toBe('design-tweaks.json')
  })
})

describe('Tweak undo/redo history', () => {
  const base = { a: 1, b: 'x' }

  it('coalesces repeated changes from the same source within the window', () => {
    let history = initialHistory(base)
    const now = 1_000
    history = recordHistory(history, { ...base, a: 2 }, { coalesceKey: 'slider:a', now })
    history = recordHistory(history, { ...base, a: 3 }, { coalesceKey: 'slider:a', now: now + 100 })
    history = recordHistory(history, { ...base, a: 4 }, { coalesceKey: 'slider:a', now: now + 200 })
    expect(history.entries).toHaveLength(2)
    expect(history.entries[1]).toEqual({ a: 4, b: 'x' })
    expect(history.index).toBe(1)

    // A different control or a pause starts a new step.
    history = recordHistory(history, { a: 4, b: 'y' }, { coalesceKey: 'select:b', now: now + 300 })
    history = recordHistory(history, { a: 5, b: 'y' }, { coalesceKey: 'slider:a', now: now + 1_000 })
    expect(history.entries).toHaveLength(4)
    expect(history.index).toBe(3)
  })

  it('walks undo and redo, truncates the future after a new change and caps entries', () => {
    let history = initialHistory(base)
    history = recordHistory(history, { ...base, a: 2 }, { now: 2_000 })
    history = recordHistory(history, { ...base, a: 3 }, { now: 2_100 })
    const undo1 = undoHistory(history)
    expect(undo1.values).toEqual({ ...base, a: 2 })
    const undo2 = undoHistory(undo1.history)
    expect(undo2.values).toEqual(base)
    expect(undoHistory(undo2.history).values).toBeUndefined()
    const redo1 = redoHistory(undo2.history)
    expect(redo1.values).toEqual({ ...base, a: 2 })
    expect(redoHistory(redo1.history).values).toEqual({ ...base, a: 3 })
    expect(redoHistory({ ...history, index: 2 }).values).toBeUndefined()

    const truncated = recordHistory(undo2.history, { ...base, a: 9 }, { now: 2_200 })
    expect(truncated.entries.map((entry) => entry.a)).toEqual([1, 9])
    expect(truncated.index).toBe(1)

    let capped = initialHistory({ n: 0 })
    for (let index = 1; index <= 10; index += 1) {
      capped = recordHistory(capped, { n: index }, { now: 10_000 + index * 1_000, limit: 4 })
    }
    expect(capped.entries.map((entry) => entry.n)).toEqual([7, 8, 9, 10])
    expect(capped.index).toBe(3)
    // Same-state writes are no-ops.
    expect(recordHistory(capped, { n: 10 }, { now: 99_000 })).toBe(capped)
  })
})

describe('Tweak capture from descriptors', () => {
  it('matches the frame capture shape and filters hidden/ambiguous controls', () => {
    const set = describeTweaks(groups({ radius: 22 }))
    const controls = capturedControlsFromGroups(groups({ radius: 22 }))
    expect(controls.map((control) => control.controlId)).toEqual(['t1-1', 't1-2', 't1-3', 't1-4', 't2-1', 't2-2'])
    expect(controls[0]).toMatchObject({ bindingKey: 'key-radius', label: 'Look / Radius', value: 22, unit: 'px' })
    const interaction = captureTweakInteraction(groups({ radius: 22 }), { filter: 'marked' })
    expect(interaction?.controls).toEqual(controls)
    expect(interaction?.widgetState).toEqual({ filter: 'marked' })
    expect(captureTweakInteraction([], null)).toBeUndefined()
    expect(captureTweakInteraction([], {})).toBeUndefined()

    // Duplicate binding keys are ambiguous and dropped, mirroring TweakRegistry.capture().
    const duplicated = groups()
    const first = duplicated[0]!.controls[0] as unknown as Record<string, unknown>
    first['bindingKey'] = 'dup'
    const clone = { ...(duplicated[0]!.controls[2] as unknown as Record<string, unknown>), bindingKey: 'dup' }
    ;(duplicated[0]!.controls as unknown as Record<string, unknown>[]).push(clone)
    const filtered = capturedControlsFromGroups(duplicated)
    expect(filtered.some((control) => control.bindingKey === 'dup')).toBe(false)
    expect(filtered).toHaveLength(5)
    expect(set.list).toHaveLength(7)
  })
})

// ---- component tests -------------------------------------------------------

const mounted: { root: Root; container: HTMLDivElement }[] = []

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

function byAction(container: ParentNode, action: string): HTMLButtonElement {
  const element = container.querySelector<HTMLButtonElement>(`[data-dp-action="${action}"]`)
  if (!element) throw new Error(`action not found: ${action}`)
  return element
}

function click(element: Element | null): void {
  if (!element) throw new Error('cannot click null')
  act(() => {
    ;(element as HTMLElement).click()
  })
}

function changeValue(element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string): void {
  const proto = element instanceof HTMLSelectElement
    ? HTMLSelectElement.prototype
    : element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
  act(() => {
    setter?.call(element, value)
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  })
}

function studioProps(overrides: Partial<TweakStudioProps> = {}): TweakStudioProps {
  return {
    t,
    groups: groups(),
    designKey: 'aurora-dashboard.design.html',
    variant: { count: 2, index: 0, name: 'Compact' },
    captureTarget: null,
    onSet: vi.fn(),
    onReset: vi.fn(),
    onCapture: vi.fn(),
    onClose: vi.fn(),
    onToast: vi.fn(),
    copyText: vi.fn(async () => true),
    ...overrides,
  }
}

function input<T extends HTMLElement>(container: ParentNode, selector: string): T {
  const element = container.querySelector<T>(selector)
  if (!element) throw new Error(`element not found: ${selector}`)
  return element
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  window.history.replaceState(null, '', '/')
})

afterEach(() => {
  for (const { root, container } of mounted.splice(0)) {
    act(() => root.unmount())
    container.remove()
  }
  window.history.replaceState(null, '', '/')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('TweakStudio rendering and controls', () => {
  it('keeps legacy control order and input types while adding dual range/number sliders', () => {
    const { container } = mount(createElement(TweakStudio, studioProps()))
    expect(container.querySelector('.dp-tweaks')).not.toBeNull()
    expect(container.querySelectorAll('.dp-tweak-group')).toHaveLength(2)
    expect(container.querySelector('.dp-tweak-head h4')?.textContent).toBe('Look')
    const ranges = container.querySelectorAll<HTMLInputElement>('input[type=range]')
    expect(ranges).toHaveLength(2)
    expect(ranges[0]?.getAttribute('data-dp-tweak-range')).toBe('t1-1')
    expect(ranges[0]?.value).toBe('18')
    expect(container.querySelectorAll('input[type=color]')).toHaveLength(1)
    expect(container.querySelector('input[type=color]')?.getAttribute('data-dp-tweak-color')).toBe('t1-2')
    expect(container.querySelectorAll('input[type=checkbox]')).toHaveLength(1)
    const selects = [...container.querySelectorAll<HTMLSelectElement>('select')]
    expect(selects.map((select) => select.getAttribute('data-dp-tweak-select'))).toEqual(['t1-4', 't2-2'])
    expect(selects[0]?.value).toBe('area')
    expect(input<HTMLInputElement>(container, '[data-dp-tweak-number="t1-1"]').value).toBe('18')
    expect(input<HTMLInputElement>(container, '[data-dp-tweak-hex="t1-2"]').value).toBe('#7c3aed')
    expect(byAction(container, 'undo').disabled).toBe(true)
    expect(byAction(container, 'redo').disabled).toBe(true)
    expect(byAction(container, 'capture').disabled).toBe(true)
    expect(container.querySelector('[data-dp-tweak-count]')?.getAttribute('data-dp-tweak-count')).toBe('7')
    expect(container.querySelector('[data-dp-tweak-changed]')?.getAttribute('data-dp-tweak-changed')).toBe('0')
    expect(container.querySelector('[data-dp-history-index]')?.getAttribute('data-dp-history-length')).toBe('1')
    expect(container.querySelector('[data-dp-capture-target]')?.getAttribute('data-dp-capture-target')).toBe('')
  })

  it('applies range, number, color, hex, toggle and select changes with normalisation', () => {
    const props = studioProps()
    const { container } = mount(createElement(TweakStudio, props))
    const onSet = props.onSet as ReturnType<typeof vi.fn>

    changeValue(input<HTMLInputElement>(container, '[data-dp-tweak-range="t1-1"]'), '26')
    expect(onSet).toHaveBeenLastCalledWith('t1', 't1-1', 26)
    expect(input<HTMLInputElement>(container, '[data-dp-tweak-number="t1-1"]').value).toBe('26')

    changeValue(input<HTMLInputElement>(container, '[data-dp-tweak-number="t1-1"]'), '99')
    expect(onSet).toHaveBeenLastCalledWith('t1', 't1-1', 40)
    expect(input<HTMLInputElement>(container, '[data-dp-tweak-range="t1-1"]').value).toBe('40')

    changeValue(input<HTMLInputElement>(container, '[data-dp-tweak-color="t1-2"]'), '#112233')
    expect(onSet).toHaveBeenLastCalledWith('t1', 't1-2', '#112233')
    const hex = input<HTMLInputElement>(container, '[data-dp-tweak-hex="t1-2"]')
    expect(hex.value).toBe('#112233')
    changeValue(hex, '#ABC')
    expect(onSet).toHaveBeenLastCalledWith('t1', 't1-2', '#aabbcc')
    const calls = onSet.mock.calls.length
    changeValue(hex, 'nope')
    expect(onSet.mock.calls.length).toBe(calls)
    expect(hex.classList.contains('is-invalid')).toBe(true)
    act(() => {
      hex.focus()
      hex.blur()
    })
    expect(hex.value).toBe('#aabbcc')
    expect(hex.classList.contains('is-invalid')).toBe(false)

    click(input<HTMLInputElement>(container, '[data-dp-tweak-toggle="t1-3"]'))
    expect(onSet).toHaveBeenLastCalledWith('t1', 't1-3', false)
    changeValue(input<HTMLSelectElement>(container, '[data-dp-tweak-select="t1-4"]'), 'bar')
    expect(onSet).toHaveBeenLastCalledWith('t1', 't1-4', 'bar')
    expect(container.querySelector('[data-dp-tweak-changed]')?.getAttribute('data-dp-tweak-changed')).toBe('4')
  })

  it('coalesces slider drags into one undo step and supports buttons and keyboard shortcuts', () => {
    const props = studioProps()
    const { container } = mount(createElement(TweakStudio, props))
    const onSet = props.onSet as ReturnType<typeof vi.fn>
    const range = input<HTMLInputElement>(container, '[data-dp-tweak-range="t1-1"]')
    changeValue(range, '20')
    changeValue(range, '24')
    changeValue(range, '26')
    expect(container.querySelector('[data-dp-history-index]')?.getAttribute('data-dp-history-length')).toBe('2')
    expect(byAction(container, 'undo').disabled).toBe(false)
    expect(range.value).toBe('26')

    click(byAction(container, 'undo'))
    expect(range.value).toBe('18')
    expect(onSet).toHaveBeenLastCalledWith('t1', 't1-1', 18)
    expect(byAction(container, 'redo').disabled).toBe(false)
    expect(byAction(container, 'undo').disabled).toBe(true)
    click(byAction(container, 'redo'))
    expect(range.value).toBe('26')
    expect(onSet).toHaveBeenLastCalledWith('t1', 't1-1', 26)

    // Undo/redo keyboard shortcuts.
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }))
    })
    expect(range.value).toBe('18')
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, shiftKey: true, bubbles: true }))
    })
    expect(range.value).toBe('26')
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true, bubbles: true }))
    })
    expect(range.value).toBe('18')
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true, bubbles: true }))
    })
    expect(range.value).toBe('26')

    // A pause starts a new step instead of coalescing.
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date(1_000_000))
      changeValue(range, '28')
      vi.setSystemTime(new Date(1_000_000 + TWEAK_COALESCE_MS + 50))
      changeValue(range, '30')
      expect(container.querySelector('[data-dp-history-index]')?.getAttribute('data-dp-history-length')).toBe('4')
    } finally {
      vi.useRealTimers()
    }
  })

  it('ignores undo shortcuts while typing in a text field', () => {
    const props = studioProps()
    const { container } = mount(createElement(TweakStudio, props))
    const range = input<HTMLInputElement>(container, '[data-dp-tweak-range="t1-1"]')
    changeValue(range, '26')
    click(byAction(container, 'json'))
    const textarea = input<HTMLTextAreaElement>(container, '[data-dp-tweak-json-text]')
    act(() => {
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }))
    })
    expect(range.value).toBe('26')
  })

  it('resets a group and all groups to authored defaults', () => {
    const props = studioProps()
    const { container } = mount(createElement(TweakStudio, props))
    const onReset = props.onReset as ReturnType<typeof vi.fn>
    changeValue(input<HTMLInputElement>(container, '[data-dp-tweak-range="t1-1"]'), '30')
    changeValue(input<HTMLInputElement>(container, '[data-dp-tweak-range="t2-1"]'), '7')
    expect(container.querySelector('[data-dp-tweak-changed]')?.getAttribute('data-dp-tweak-changed')).toBe('2')

    click(container.querySelector('[data-dp-action="reset-group"][data-dp-group="t1"]'))
    expect(onReset).toHaveBeenLastCalledWith('t1')
    expect(input<HTMLInputElement>(container, '[data-dp-tweak-range="t1-1"]').value).toBe('18')
    expect(input<HTMLInputElement>(container, '[data-dp-tweak-range="t2-1"]').value).toBe('7')
    expect(container.querySelector('[data-dp-tweak-changed]')?.getAttribute('data-dp-tweak-changed')).toBe('1')

    onReset.mockClear()
    click(byAction(container, 'reset-all'))
    expect(onReset.mock.calls.map((call) => call[0])).toEqual(['t1', 't2', 't3'])
    expect(container.querySelector('[data-dp-tweak-changed]')?.getAttribute('data-dp-tweak-changed')).toBe('0')
    expect(input<HTMLInputElement>(container, '[data-dp-tweak-range="t2-1"]').value).toBe('4')
  })

  it('compares against defaults, previews defaults and restores the saved state', () => {
    const props = studioProps()
    const { container } = mount(createElement(TweakStudio, props))
    const onSet = props.onSet as ReturnType<typeof vi.fn>
    const range = input<HTMLInputElement>(container, '[data-dp-tweak-range="t1-1"]')
    changeValue(range, '26')
    click(byAction(container, 'compare'))
    expect(container.querySelector('[data-dp-section="compare"]')).not.toBeNull()
    expect(container.querySelector('[data-dp-diff-item="t1-1"]')?.textContent).toContain('18px')
    expect(container.querySelector('[data-dp-diff-item="t1-1"]')?.textContent).toContain('26px')

    click(byAction(container, 'show-defaults'))
    expect(container.querySelector('[data-dp-preview-banner]')).not.toBeNull()
    expect(container.querySelector('[data-dp-preview-defaults="true"]')).not.toBeNull()
    expect(range.disabled).toBe(true)
    expect(onSet).toHaveBeenLastCalledWith('t1', 't1-1', 18)
    expect(container.querySelector('[data-dp-tweak-changed]')?.getAttribute('data-dp-tweak-changed')).toBe('1')
    expect(byAction(container, 'show-defaults').textContent).toBe('Back to current')

    click(byAction(container, 'preview-exit'))
    expect(container.querySelector('[data-dp-preview-banner]')).toBeNull()
    expect(range.disabled).toBe(false)
    expect(range.value).toBe('26')
    expect(onSet).toHaveBeenLastCalledWith('t1', 't1-1', 26)
  })

  it('restores the saved state when unmounted while previewing defaults', () => {
    const props = studioProps()
    const { container } = mount(createElement(TweakStudio, props))
    const onSet = props.onSet as ReturnType<typeof vi.fn>
    changeValue(input<HTMLInputElement>(container, '[data-dp-tweak-range="t1-1"]'), '26')
    click(byAction(container, 'compare'))
    click(byAction(container, 'show-defaults'))
    expect(onSet).toHaveBeenLastCalledWith('t1', 't1-1', 18)
    act(() => {
      mounted.pop()!.root.unmount()
      container.remove()
    })
    expect(onSet).toHaveBeenLastCalledWith('t1', 't1-1', 26)
  })

  it('captures an A/B snapshot and compares it with the live state', () => {
    const props = studioProps()
    const { container } = mount(createElement(TweakStudio, props))
    const onSet = props.onSet as ReturnType<typeof vi.fn>
    const range = input<HTMLInputElement>(container, '[data-dp-tweak-range="t1-1"]')
    changeValue(range, '26')
    click(byAction(container, 'compare'))
    click(byAction(container, 'capture-a'))
    expect(byAction(container, 'apply-a').disabled).toBe(false)
    expect(container.querySelector('[data-dp-snapshot-a]')?.textContent).toContain('Compact')
    changeValue(range, '32')
    expect(container.querySelector('[data-dp-diff-ab-item="t1-1"]')?.textContent).toContain('26px')
    expect(container.querySelector('[data-dp-diff-ab-item="t1-1"]')?.textContent).toContain('32px')
    click(byAction(container, 'apply-a'))
    expect(range.value).toBe('26')
    expect(onSet).toHaveBeenLastCalledWith('t1', 't1-1', 26)
    click(byAction(container, 'clear-a'))
    expect(container.querySelector('[data-dp-snapshot-a]')).toBeNull()
    expect(byAction(container, 'apply-a').disabled).toBe(true)
  })

  it('invokes the capture callback and shows the active target', () => {
    const props = studioProps({ captureTarget: 'Draft' })
    const { container } = mount(createElement(TweakStudio, props))
    expect(byAction(container, 'capture').disabled).toBe(false)
    expect(container.querySelector('[data-dp-capture-target]')?.getAttribute('data-dp-capture-target')).toBe('Draft')
    expect(container.querySelector('[data-dp-capture-target]')?.textContent).toContain('Draft')
    click(byAction(container, 'capture'))
    expect(props.onCapture).toHaveBeenCalledOnce()
  })

  it('offers carousel variant chips in compare and restores the captured A variant on apply', () => {
    const onSelectVariant = vi.fn()
    const props = studioProps({
      variant: { count: 2, index: 0, name: 'Compact', names: ['Compact', 'Editorial'] },
      onSelectVariant,
    })
    const { container } = mount(createElement(TweakStudio, props))
    changeValue(input<HTMLInputElement>(container, '[data-dp-tweak-range="t1-1"]'), '26')
    click(byAction(container, 'compare'))
    const chips = [...container.querySelectorAll<HTMLButtonElement>('[data-dp-variant-option]')]
    expect(chips.map((chip) => chip.getAttribute('data-dp-variant-option'))).toEqual(['Compact', 'Editorial'])
    expect(chips[0]?.getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelector('[data-dp-tweak-variant-current="Compact"]')).not.toBeNull()
    click(chips[1]!)
    expect(onSelectVariant).toHaveBeenCalledWith('Editorial')
    click(byAction(container, 'capture-a'))
    expect(container.querySelector('[data-dp-snapshot-a]')?.textContent).toContain('Compact')
    click(byAction(container, 'apply-a'))
    expect(onSelectVariant).toHaveBeenLastCalledWith('Compact')
    expect(props.onSet).toHaveBeenLastCalledWith('t1', 't1-1', 26)
  })
})

describe('TweakStudio JSON, URL and share sections', () => {
  it('exports shared settings JSON, applies imports with clamping and reports ignored entries', () => {
    const props = studioProps({
      extraSettings: { tokens: { '--dp-token-color-accent': '#7c3aed' }, screen: 'overview' },
      onImportSettings: vi.fn(),
    })
    const { container } = mount(createElement(TweakStudio, props))
    const onSet = props.onSet as ReturnType<typeof vi.fn>
    click(byAction(container, 'json'))
    const textarea = input<HTMLTextAreaElement>(container, '[data-dp-tweak-json-text]')
    const exported = JSON.parse(textarea.value)
    expect(exported).toMatchObject({
      version: 1,
      v: 1,
      design: 'aurora-dashboard.design.html',
      tokens: { '--dp-token-color-accent': '#7c3aed' },
      screen: 'overview',
      controls: { 't1-1': 18, 't1-2': '#7c3aed', 't1-3': true, 't1-4': 'area', 't2-1': 4, 't2-2': 'all', 't3-1': 5 },
      tweaks: { 't1-1': 18, 't1-2': '#7c3aed', 't1-3': true, 't1-4': 'area', 't2-1': 4, 't2-2': 'all', 't3-1': 5 },
    })

    changeValue(input<HTMLInputElement>(container, '[data-dp-tweak-range="t1-1"]'), '26')
    expect(JSON.parse(textarea.value).tweaks['t1-1']).toBe(26)

    const importText = JSON.stringify({
      v: 1,
      tokens: { '--dp-token-color-accent': '#ff0000' },
      state: 'hover',
      tweaks: { 't1-1': 999, 't1-2': '#ABC', 't1-3': false, 't1-4': 'pie', unknown: 1 },
    })
    changeValue(textarea, importText)
    click(byAction(container, 'apply-json'))
    expect(onSet).toHaveBeenCalledWith('t1', 't1-1', 40)
    expect(onSet).toHaveBeenCalledWith('t1', 't1-2', '#aabbcc')
    expect(onSet).toHaveBeenCalledWith('t1', 't1-3', false)
    expect(onSet).not.toHaveBeenCalledWith('t1', 't1-4', 'pie')
    expect(container.querySelector('[data-dp-json-message]')?.textContent).toBe('Applied 3 values, ignored 2.')
    expect(props.onImportSettings).toHaveBeenCalledWith({
      tokens: { '--dp-token-color-accent': '#ff0000' },
      state: 'hover',
    })
    expect(container.querySelector('[data-dp-tweak-changed]')?.getAttribute('data-dp-tweak-changed')).toBe('3')
    expect(container.querySelector('[data-dp-history-index]')?.getAttribute('data-dp-history-length')).toBe('3')
    expect(JSON.parse(textarea.value).tweaks['t1-1']).toBe(40)

    changeValue(textarea, '{broken')
    click(byAction(container, 'apply-json'))
    expect(container.querySelector('[data-dp-json-message]')?.textContent).toBe('Invalid JSON.')
    changeValue(textarea, JSON.stringify({ v: 2, tweaks: { 't1-1': 1 } }))
    click(byAction(container, 'apply-json'))
    expect(container.querySelector('[data-dp-json-message]')?.textContent).toBe('Unsupported JSON version.')
    changeValue(textarea, JSON.stringify({ v: 1, tweaks: { nope: 1 } }))
    click(byAction(container, 'apply-json'))
    expect(container.querySelector('[data-dp-json-message]')?.textContent).toBe('No matching controls in this JSON.')
  })

  it('copies and downloads JSON and refreshes the text', async () => {
    const props = studioProps()
    const { container } = mount(createElement(TweakStudio, props))
    click(byAction(container, 'json'))
    const copy = props.copyText as ReturnType<typeof vi.fn>
    await act(async () => {
      click(byAction(container, 'copy-json'))
      await Promise.resolve()
    })
    expect(copy).toHaveBeenCalledOnce()
    const copied = copy.mock.calls[0]?.[0] as string
    expect(JSON.parse(copied).tweaks['t1-1']).toBe(18)
    expect(container.querySelector('[data-dp-json-message]')?.textContent).toBe('JSON copied')
    expect(props.onToast).toHaveBeenCalledWith('JSON copied', 'info')

    let created = 0
    vi.stubGlobal('URL', Object.assign(URL, {
      createObjectURL: vi.fn(() => {
        created += 1
        return 'blob:test'
      }),
      revokeObjectURL: vi.fn(),
    }))
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    click(byAction(container, 'download-json'))
    expect(created).toBe(1)
    expect(clickSpy).toHaveBeenCalledOnce()
    expect(container.querySelector('[data-dp-json-message]')?.textContent).toContain('aurora-dashboard-tweaks.json')

    const textarea = input<HTMLTextAreaElement>(container, '[data-dp-tweak-json-text]')
    changeValue(textarea, '{"v":1,"tweaks":{"t1-1":1}}')
    click(byAction(container, 'refresh-json'))
    expect(JSON.parse(textarea.value).tweaks['t1-1']).toBe(18)

    vi.stubGlobal('URL', Object.assign(URL, {
      createObjectURL: vi.fn(() => {
        throw new Error('no blob support')
      }),
      revokeObjectURL: vi.fn(),
    }))
    click(byAction(container, 'download-json'))
    expect(container.querySelector('[data-dp-json-message]')?.textContent).toContain('Could not copy')
  })

  it('builds a shareable hash link, writes it to history, copies it and clears it', async () => {
    window.history.replaceState(null, '', '/designs/aurora-dashboard.design.html?token=t#keep=1')
    const props = studioProps()
    const { container } = mount(createElement(TweakStudio, props))
    const copy = props.copyText as ReturnType<typeof vi.fn>
    changeValue(input<HTMLInputElement>(container, '[data-dp-tweak-range="t1-1"]'), '26')
    click(byAction(container, 'url'))
    const urlInput = input<HTMLInputElement>(container, '[data-dp-tweak-url]')
    expect(urlInput.value).toContain('#keep=1&dp-tweak=')
    const read = readTweakUrl(urlInput.value)
    expect(read?.payload).toEqual({ v: 1, d: 'aurora-dashboard.design.html', c: { 't1-1': 26 } })

    await act(async () => {
      click(byAction(container, 'copy-link'))
      await Promise.resolve()
    })
    expect(copy).toHaveBeenCalledWith(urlInput.value)
    expect(window.location.hash).toContain('keep=1')
    expect(window.location.hash).toContain('dp-tweak=')
    expect(container.querySelector('[data-dp-url-message]')?.textContent).toBe('Link copied and added to the address bar')

    click(byAction(container, 'clear-link'))
    expect(window.location.hash).toBe('#keep=1')
    expect(container.querySelector('[data-dp-url-message]')?.textContent).toBe('Removed the Tweak state from the URL')
    expect(input<HTMLInputElement>(container, '[data-dp-tweak-url]').value).toContain('dp-tweak=')
  })

  it('reports clipboard failures and selects the link for manual copying', async () => {
    const props = studioProps({ copyText: vi.fn(async () => false) })
    const { container } = mount(createElement(TweakStudio, props))
    click(byAction(container, 'url'))
    await act(async () => {
      click(byAction(container, 'copy-link'))
      await Promise.resolve()
    })
    expect(container.querySelector('[data-dp-url-message]')?.textContent).toBe('Could not copy; select the link manually.')
    expect(document.activeElement).toBe(input<HTMLInputElement>(container, '[data-dp-tweak-url]'))
  })
})

describe('TweakStudio accessibility and wrapper', () => {
  it('focuses the dialog, traps Tab, closes on Escape and restores focus', () => {
    const trigger = document.createElement('button')
    trigger.textContent = 'Open studio'
    document.body.append(trigger)
    trigger.focus()
    const originalRects = HTMLElement.prototype.getClientRects
    HTMLElement.prototype.getClientRects = function getClientRects() {
      return [{ width: 10, height: 10, top: 0, left: 0, right: 10, bottom: 10, x: 0, y: 0, toJSON: () => ({}) }] as unknown as DOMRectList
    }
    try {
      const props = studioProps()
      const { container } = mount(createElement(TweakStudio, props))
      const panel = container.querySelector<HTMLElement>('[data-dp-tweak-studio]')!
      expect(document.activeElement).toBe(panel)
      const focusable = [...panel.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])')]
      const first = focusable[0]!
      const last = focusable[focusable.length - 1]!
      last.focus()
      act(() => {
        last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
      })
      expect(document.activeElement).toBe(first)
      act(() => {
        first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }))
      })
      expect(document.activeElement).toBe(last)

      act(() => {
        panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      })
      expect(props.onClose).toHaveBeenCalledOnce()

      act(() => {
        mounted.pop()!.root.unmount()
        container.remove()
      })
      expect(document.activeElement).toBe(trigger)
    } finally {
      HTMLElement.prototype.getClientRects = originalRects
      trigger.remove()
    }
  })

  it('renders through the legacy TweakPopover wrapper', () => {
    const { container } = mount(createElement(TweakPopover, { t, groups: groups(), onSet: vi.fn(), onReset: vi.fn(), onClose: vi.fn() }))
    expect(container.querySelector('.dp-tweaks')).not.toBeNull()
    expect(container.querySelectorAll('input[type=range]')).toHaveLength(2)
  })
})

describe('TweakStudio external URL restore after reset-all', () => {
  it('restores values and keeps other hash params when the URL section stays open', () => {
    window.history.replaceState(null, '', '/designs/aurora-dashboard.design.html')
    const props = studioProps()
    const { container, rerender } = mount(createElement(TweakStudio, props))
    click(byAction(container, 'url'))
    // Change two controls so the live-synced hash carries them.
    changeValue(input<HTMLInputElement>(container, '[data-dp-tweak-range="t1-1"]'), '10')
    changeValue(input<HTMLInputElement>(container, '[data-dp-tweak-hex="t1-2"]'), '#00aa88')
    // Reset everything, then let the frame echo the defaults.
    click(byAction(container, 'reset-all'))
    rerender(createElement(TweakStudio, props))
    expect(container.querySelector('[data-dp-tweak-changed]')?.getAttribute('data-dp-tweak-changed')).toBe('0')
    expect(window.location.hash).toContain('dp-tweak=')
    // A shared link is pasted while the URL section is open: keep=1 plus a payload
    // whose values differ from the current (default) state.
    const restored = groups({ radius: 10, accent: '#00aa88' })
    const restoredValues = { ...defaultTweakValues(descriptors()), 't1-1': 10, 't1-2': '#00aa88' }
    const payload = buildTweakPayload(descriptors(), restoredValues, {
      design: 'aurora-dashboard.design.html',
      changedOnly: true,
    })
    window.location.hash = `keep=1&dp-tweak=${encodeTweakPayload(payload)}`
    // The surface bumps externalEpoch when it applies a shared link; pending
    // overrides from the reset must not mask the restored values.
    rerender(createElement(TweakStudio, { ...props, groups: restored, externalEpoch: 1 }))
    expect(container.querySelector('[data-dp-tweak-changed]')?.getAttribute('data-dp-tweak-changed')).toBe('2')
    expect(input<HTMLInputElement>(container, '[data-dp-tweak-range="t1-1"]').value).toBe('10')
    expect(input<HTMLInputElement>(container, '[data-dp-tweak-hex="t1-2"]').value).toBe('#00aa88')
    expect(window.location.hash).toContain('keep=1')
    expect(window.location.hash).toContain('dp-tweak=')
    expect(readTweakUrl(window.location.href)?.payload.c).toEqual({ 't1-1': 10, 't1-2': '#00aa88' })
  })
})
