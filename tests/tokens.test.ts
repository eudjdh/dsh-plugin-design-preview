/**
 * Design-token tests: shared token parsing/derivation helpers, the frame
 * bridge collector/override controller, and the DesignTokens panel component
 * (design-system view, live editing and JSON export/import).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createElement } from 'react'
import type { ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'

import { isFrameMessage } from '../src/shared/protocol.ts'
import type { FrameMessage } from '../src/shared/protocol.ts'
import {
  DESIGN_SETTINGS_VERSION,
  deriveTweakTokens,
  exportTokensJson,
  humanizeTokenLabel,
  inferTokenKind,
  isColorTokenValue,
  isHexColor,
  isSafeTokenValue,
  isTweakTokenId,
  mergeDesignSettings,
  normalizeTokenVar,
  parseDataTokens,
  parseDesignSettings,
  parseTokensJson,
  parseTweakTokenId,
  serializeDesignSettings,
  tokenGroupOf,
  tokenSuffix,
} from '../src/shared/tokens.ts'
import type { DesignToken, TweakControl, TweakGroup } from '../src/shared/types.ts'
import { TOKEN_CHANGE_EVENT, isTokenId, setupTokens } from '../src/client/bridge/tokens.ts'
import type { Tokens, TweakBridge } from '../src/client/bridge/tokens.ts'
import { DesignTokens } from '../src/client/components/DesignTokens.tsx'
import type { DesignTokensProps } from '../src/client/components/DesignTokens.tsx'

// ---- shared helpers --------------------------------------------------------

describe('shared token helpers', () => {
  it('normalizes token keys to --dp-token-* custom properties', () => {
    expect(normalizeTokenVar('color-chart')).toBe('--dp-token-color-chart')
    expect(normalizeTokenVar('Color.Chart')).toBe('--dp-token-color-chart')
    expect(normalizeTokenVar('radius/md')).toBe('--dp-token-radius-md')
    expect(normalizeTokenVar('--dp-token-color-ok')).toBe('--dp-token-color-ok')
    expect(normalizeTokenVar('--brand-accent')).toBe('--brand-accent')
    expect(normalizeTokenVar('   ')).toBeNull()
    expect(normalizeTokenVar('---')).toBeNull()
    expect(normalizeTokenVar(`--bad value`)).toBeNull()
    expect(normalizeTokenVar('x'.repeat(200))).toBeNull()
    expect(tokenSuffix('--dp-token-color-ok')).toBe('color-ok')
    expect(tokenSuffix('--brand')).toBe('brand')
    expect(humanizeTokenLabel('--dp-token-color-ok')).toBe('Color Ok')
    expect(humanizeTokenLabel('--dp-token-radius-md')).toBe('Radius Md')
    expect(tokenGroupOf('--dp-token-color-ok')).toBe('color')
    expect(tokenGroupOf('tweak.t1.t1-1')).toBe('tweak')
  })

  it('infers token kinds from ids and values', () => {
    expect(inferTokenKind('--dp-token-color-ok', '#096b4b')).toBe('color')
    expect(inferTokenKind('--dp-token-color-ok', 'light-dark(#096b4b, #4bd6a4)')).toBe('color')
    expect(inferTokenKind('--dp-token-color-ok', 'color-mix(in srgb, red 20%, white)')).toBe('color')
    expect(inferTokenKind('--dp-token-shadow-card', '0 24px 50px -34px rgba(15, 20, 35, 0.5)')).toBe('shadow')
    expect(inferTokenKind('--dp-token-font-sans', 'Inter, sans-serif')).toBe('font')
    expect(inferTokenKind('--dp-token-radius-md', '18px')).toBe('length')
    expect(inferTokenKind('--dp-token-layout-max', '1340px')).toBe('length')
    expect(inferTokenKind('--dp-token-motion-fast', '0.15s')).toBe('value')
    expect(inferTokenKind('--dp-token-count', '12')).toBe('value')
    expect(isColorTokenValue('transparent')).toBe(true)
    expect(isColorTokenValue('oklch(0.7 0.1 200)')).toBe(true)
    expect(isColorTokenValue('18px')).toBe(false)
    expect(isHexColor('#16b8a6')).toBe(true)
    expect(isHexColor('light-dark(#fff, #111)')).toBe(false)
  })

  it('rejects token values that could break the managed style rule', () => {
    expect(isSafeTokenValue('#096b4b')).toBe(true)
    expect(isSafeTokenValue('0 24px 50px -34px rgba(15, 20, 35, 0.5)')).toBe(true)
    expect(isSafeTokenValue('color-mix(in srgb, var(--accent) 20%, transparent)')).toBe(true)
    expect(isSafeTokenValue('')).toBe(false)
    expect(isSafeTokenValue('red; color: blue')).toBe(false)
    expect(isSafeTokenValue('red}body{color:red')).toBe(false)
    expect(isSafeTokenValue('a\nb')).toBe(false)
    expect(isSafeTokenValue('</style><script>')).toBe(false)
    expect(isSafeTokenValue('x'.repeat(401))).toBe(false)
  })

  it('parses data-dp-tokens from JSON and key/value pairs', () => {
    expect(parseDataTokens('{"color-chart":"#16b8a6","shadow-card":"0 2px 4px black"}').entries).toEqual([
      { id: '--dp-token-color-chart', value: '#16b8a6' },
      { id: '--dp-token-shadow-card', value: '0 2px 4px black' },
    ])
    expect(parseDataTokens('color-accent=#6c5ce7; radius-sm: 4px\nmotion-fast=0.15s').entries).toEqual([
      { id: '--dp-token-color-accent', value: '#6c5ce7' },
      { id: '--dp-token-radius-sm', value: '4px' },
      { id: '--dp-token-motion-fast', value: '0.15s' },
    ])
    expect(parseDataTokens('{"--brand":"#fff","count":3}').entries).toEqual([
      { id: '--brand', value: '#fff' },
      { id: '--dp-token-count', value: '3' },
    ])
    expect(parseDataTokens('{"broken":').entries).toEqual([])
    expect(parseDataTokens('{"broken":').error).toBeDefined()
    expect(parseDataTokens('["not","an","object"]').entries).toEqual([])
    expect(parseDataTokens('').entries).toEqual([])
    expect(parseDataTokens('color-chart; bad=; =x').entries).toEqual([])
  })

  it('derives read-only tokens from visible Tweak controls', () => {
    const groups: TweakGroup[] = [
      {
        id: 't1',
        label: '主题',
        visible: true,
        controls: [
          { id: 't1-1', kind: 'color', label: '主题色', value: '#6c5ce7' },
          { id: 't1-2', kind: 'slider', label: '圆角', value: 18, min: 0, max: 28, step: 1, unit: 'px' },
          { id: 't1-3', kind: 'toggle', label: '动态', value: true },
          { id: 't1-4', kind: 'select', label: '图表', value: 'bar', options: [{ label: '柱状', value: 'bar' }] },
        ],
      },
      {
        id: 't2',
        label: '隐藏变体',
        visible: false,
        controls: [{ id: 't2-1', kind: 'color', label: '淡', value: '#fff' }],
      },
    ]
    // A runtime `reference` on a descriptor is picked up without changing the shared type.
    ;(groups[0]!.controls[0] as TweakControl & { reference?: string }).reference = '--accent'
    const tokens = deriveTweakTokens(groups)
    expect(tokens.map((token) => token.id)).toEqual(['tweak.t1.t1-1', 'tweak.t1.t1-2', 'tweak.t1.t1-3', 'tweak.t1.t1-4'])
    expect(tokens[0]).toMatchObject({ source: 'tweak', kind: 'color', group: '主题', label: '主题 / 主题色', var: '--accent' })
    expect(tokens[1]).toMatchObject({ kind: 'length', unit: 'px', value: 18 })
    expect(tokens[2]).toMatchObject({ kind: 'toggle', value: true })
    expect(tokens[3]).toMatchObject({ kind: 'select', value: 'bar' })
    expect(isTweakTokenId('tweak.t1.t1-1')).toBe(true)
    expect(isTweakTokenId('--dp-token-x')).toBe(false)
    expect(parseTweakTokenId('tweak.t1.t1-1')).toEqual({ groupId: 't1', controlId: 't1-1' })
    expect(parseTweakTokenId('tweak.bad')).toBeNull()
  })

  it('exports and imports the shared settings envelope', () => {
    const tokens: DesignToken[] = [
      { id: '--dp-token-color-ok', label: 'Color ok', value: '#096b4b', kind: 'color', source: 'css', group: 'color' },
      { id: '--dp-token-radius-md', label: 'Radius md', value: '18px', kind: 'length', source: 'css', group: 'radius' },
      { id: 'tweak.t1.t1-1', label: 'Theme / Accent', value: '#6c5ce7', kind: 'color', source: 'tweak', group: 'Theme' },
    ]
    const text = exportTokensJson(tokens)
    expect(text.endsWith('\n')).toBe(true)
    expect(JSON.parse(text)).toEqual({
      v: 1,
      tokens: { '--dp-token-color-ok': '#096b4b', '--dp-token-radius-md': '18px' },
    })
    expect(exportTokensJson({ '--dp-token-b': '2px', '--dp-token-a': '1px' })).toBe(
      `${JSON.stringify({ v: 1, tokens: { '--dp-token-a': '1px', '--dp-token-b': '2px' } }, null, 2)}\n`,
    )

    const parsed = parseDesignSettings(text)
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.tokens).toEqual([
        { id: '--dp-token-color-ok', value: '#096b4b' },
        { id: '--dp-token-radius-md', value: '18px' },
      ])
      expect(parsed.settings).toMatchObject({ v: 1, tokens: { '--dp-token-color-ok': '#096b4b' } })
    }

    const bare = parseTokensJson('{"color-ok":"#fff","--dp-token-radius-md":"8px"}')
    expect(bare.ok).toBe(true)
    if (bare.ok) {
      expect(bare.record).toEqual({ '--dp-token-color-ok': '#fff', '--dp-token-radius-md': '8px' })
    }
    const array = parseTokensJson('{"tokens":[{"id":"--dp-token-x","value":"2px"},{"id":"tweak.t1.t1-1","value":"#fff"}]}')
    expect(array.ok).toBe(true)
    if (array.ok) {
      // parseTokensJson rejects Tweak ids; parseDesignSettings keeps them.
      expect(array.tokens).toEqual([{ id: '--dp-token-x', value: '2px' }])
    }
    const settings = parseDesignSettings(
      '{"v":1,"tokens":{"--dp-token-x":"1px"},"tweaks":{"t1-1":"#fff"},"screen":"orders","state":"empty"}',
    )
    expect(settings.ok).toBe(true)
    if (settings.ok) {
      expect(settings.settings).toMatchObject({
        v: 1,
        tokens: { '--dp-token-x': '1px' },
        tweaks: { 't1-1': '#fff' },
        screen: 'orders',
        state: 'empty',
      })
    }
    expect(parseDesignSettings('not json').ok).toBe(false)
    expect(parseDesignSettings('[]').ok).toBe(false)
    expect(parseDesignSettings('{"tokens":"nope"}').ok).toBe(false)
    expect(parseDesignSettings('   ').ok).toBe(false)
    expect(parseDesignSettings('{"tokens":{"bad key!":"1px"}}').ok).toBe(true)
  })

  it('serializes and merges design settings', () => {
    const text = serializeDesignSettings({
      tokens: { '--dp-token-b': '2px', '--dp-token-a': '1px' },
      tweaks: { t1: { 't1-1': '#fff' } },
      screen: 'orders',
      state: 'empty',
    })
    expect(JSON.parse(text)).toEqual({
      v: DESIGN_SETTINGS_VERSION,
      tokens: { '--dp-token-a': '1px', '--dp-token-b': '2px' },
      tweaks: { t1: { 't1-1': '#fff' } },
      screen: 'orders',
      state: 'empty',
    })
    expect(text.endsWith('\n')).toBe(true)
    expect(mergeDesignSettings({ tokens: { '--dp-token-a': '1px' }, screen: 'dashboard' }, { tokens: { '--dp-token-b': '2px' }, state: 'empty' })).toEqual({
      v: 1,
      tokens: { '--dp-token-a': '1px', '--dp-token-b': '2px' },
      screen: 'dashboard',
      state: 'empty',
    })
  })
})

// ---- bridge tokens controller ---------------------------------------------

function tweakGroup(): TweakGroup {
  return {
    id: 't1',
    label: '主题',
    visible: true,
    controls: [
      { id: 't1-1', kind: 'color', label: '主题色', value: '#6c5ce7' },
      { id: 't1-2', kind: 'slider', label: '圆角', value: 18, min: 0, max: 28, step: 1, unit: 'px' },
      { id: 't1-3', kind: 'toggle', label: '动态', value: true },
    ],
  }
}

function fakeTweaks(): TweakBridge & { handleSet: ReturnType<typeof vi.fn>; setGroups(next: readonly TweakGroup[]): void } {
  let groups: readonly TweakGroup[] = [tweakGroup()]
  const handleSet = vi.fn((groupId: string, controlId: string, value: unknown) => {
    groups = groups.map((group) =>
      group.id === groupId
        ? {
            ...group,
            controls: group.controls.map((control) =>
              control.id === controlId ? ({ ...control, value } as TweakControl) : control,
            ),
          }
        : group,
    )
  })
  return {
    groups: () => groups,
    handleSet,
    setGroups(next: readonly TweakGroup[]) {
      groups = next
    },
  }
}

const controllers: Tokens[] = []
const cleanups: (() => void)[] = []

function track(tokens: Tokens): Tokens {
  controllers.push(tokens)
  return tokens
}

function setupTokenDom(): void {
  document.head.innerHTML = `<style>
    :root {
      --dp-token-color-ok: #096b4b;
      --dp-token-radius-md: 18px;
      --dp-token-font-sans: "Inter", sans-serif;
      --dp-token-shadow-card: 0 2px 4px rgba(0, 0, 0, 0.2);
      --not-a-token: 12px;
    }
  </style>`
  document.body.innerHTML = `<div id="app" data-dp-tokens='{"color-chart":"#16b8a6","motion-fast":"0.15s"}'></div>`
}

function tokenById(tokens: readonly DesignToken[], id: string): DesignToken | undefined {
  return tokens.find((token) => token.id === id)
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  document.head.innerHTML = ''
  document.body.innerHTML = ''
  document.documentElement.removeAttribute('style')
})

afterEach(() => {
  for (const tokens of controllers.splice(0)) tokens.destroy()
  for (const cleanup of cleanups.splice(0)) cleanup()
  document.head.innerHTML = ''
  document.body.innerHTML = ''
  document.documentElement.removeAttribute('style')
})

describe('setupTokens discovery and overrides', () => {
  it('collects CSS, data-dp-tokens, inline and Tweak tokens with metadata', () => {
    setupTokenDom()
    document.body.insertAdjacentHTML(
      'beforeend',
      `<style>@media all { :root { --dp-token-media-x: 8px; } }</style><div id="scoped" style="--dp-token-inline-x: 4px"></div>`,
    )
    const posts: FrameMessage[] = []
    const tweaks = fakeTweaks()
    const tokens = track(setupTokens({ post: (message) => posts.push(message), tweaks }))
    const list = tokens.state()

    expect(tokenById(list, '--dp-token-color-ok')).toMatchObject({
      source: 'css',
      kind: 'color',
      group: 'color',
      label: 'Color Ok',
      value: '#096b4b',
      var: '--dp-token-color-ok',
    })
    expect(tokenById(list, '--dp-token-radius-md')).toMatchObject({ kind: 'length', value: '18px', group: 'radius' })
    expect(tokenById(list, '--dp-token-font-sans')).toMatchObject({ kind: 'font' })
    expect(tokenById(list, '--dp-token-shadow-card')).toMatchObject({ kind: 'shadow' })
    expect(tokenById(list, '--dp-token-color-chart')).toMatchObject({ source: 'attribute', kind: 'color', value: '#16b8a6' })
    expect(tokenById(list, '--dp-token-motion-fast')).toMatchObject({ source: 'attribute', kind: 'value', value: '0.15s' })
    expect(tokenById(list, '--dp-token-media-x')).toMatchObject({ kind: 'length', value: '8px' })
    expect(tokenById(list, '--dp-token-inline-x')).toMatchObject({ kind: 'length', value: '4px' })
    expect(tokenById(list, '--not-a-token')).toBeUndefined()
    expect(tokenById(list, 'tweak.t1.t1-1')).toMatchObject({ source: 'tweak', kind: 'color', value: '#6c5ce7' })
    expect(tokenById(list, 'tweak.t1.t1-2')).toMatchObject({ source: 'tweak', kind: 'length', unit: 'px', value: 18 })

    // Attribute tokens are mirrored onto :root through the managed style element.
    const managed = document.querySelector('style[data-dsh-design-tokens]') as HTMLStyleElement | null
    expect(managed).not.toBeNull()
    expect(managed!.textContent).toContain('--dp-token-color-chart: #16b8a6 !important;')
    expect(getComputedStyle(document.documentElement).getPropertyValue('--dp-token-color-chart').trim()).toBe('#16b8a6')
    expect(getComputedStyle(document.documentElement).getPropertyValue('--dp-token-color-ok').trim()).toBe('#096b4b')
    // The managed style itself is not reported as an authored stylesheet.
    expect(list.filter((token) => token.source === 'css').some((token) => String(token.value).includes('important'))).toBe(false)
  })

  it('announces, overrides and resets CSS and attribute tokens', () => {
    setupTokenDom()
    const posts: FrameMessage[] = []
    const events: CustomEvent[] = []
    const onEvent = (event: Event) => events.push(event as CustomEvent)
    window.addEventListener(TOKEN_CHANGE_EVENT, onEvent)
    cleanups.push(() => window.removeEventListener(TOKEN_CHANGE_EVENT, onEvent))
    const tokens = track(setupTokens({ post: (message) => posts.push(message), tweaks: fakeTweaks() }))

    tokens.announce()
    expect(posts).toHaveLength(1)
    expect(posts[0]).toMatchObject({ v: 1, type: 'tokens' })
    expect(isFrameMessage(posts[0])).toBe(true)

    expect(tokens.set('--dp-token-color-ok', '#ff0000')).toBe(true)
    expect(events.at(-1)!.detail).toMatchObject({ source: 'token' })
    expect(tokenById(tokens.state(), '--dp-token-color-ok')).toMatchObject({ value: '#ff0000', source: 'css' })
    expect(getComputedStyle(document.documentElement).getPropertyValue('--dp-token-color-ok').trim()).toBe('#ff0000')

    // Editing a data-dp-tokens token keeps its attribute source.
    expect(tokens.set('--dp-token-color-chart', '#123456')).toBe(true)
    expect(tokenById(tokens.state(), '--dp-token-color-chart')).toMatchObject({ value: '#123456', source: 'attribute' })
    expect(getComputedStyle(document.documentElement).getPropertyValue('--dp-token-color-chart').trim()).toBe('#123456')

    // Imported tokens that the design never declared become CSS tokens.
    expect(tokens.set('--dp-token-imported-x', '3px')).toBe(true)
    expect(tokenById(tokens.state(), '--dp-token-imported-x')).toMatchObject({ value: '3px', source: 'css', kind: 'length' })

    const postCount = posts.length
    tokens.reset('--dp-token-color-ok')
    expect(posts.length).toBe(postCount + 1)
    expect(tokenById(tokens.state(), '--dp-token-color-ok')).toMatchObject({ value: '#096b4b' })
    expect(getComputedStyle(document.documentElement).getPropertyValue('--dp-token-color-ok').trim()).toBe('#096b4b')
    expect(tokenById(tokens.state(), '--dp-token-color-chart')?.value).toBe('#123456')

    tokens.reset()
    expect(tokenById(tokens.state(), '--dp-token-color-chart')).toMatchObject({ value: '#16b8a6', source: 'attribute' })
    expect(tokenById(tokens.state(), '--dp-token-imported-x')).toBeUndefined()
    expect(getComputedStyle(document.documentElement).getPropertyValue('--dp-token-color-chart').trim()).toBe('#16b8a6')
    expect(events.at(-1)!.detail).toMatchObject({ source: 'reset' })
  })

  it('validates ids and values, and applies batches atomically', () => {
    setupTokenDom()
    const posts: FrameMessage[] = []
    const tweaks = fakeTweaks()
    const tokens = track(setupTokens({ post: (message) => posts.push(message), tweaks }))

    expect(tokens.set('not-a-var', '#fff')).toBe(false)
    expect(tokens.set('--dp-token-color-ok', '')).toBe(false)
    expect(tokens.set('--dp-token-color-ok', 'red; color: blue')).toBe(false)
    expect(tokens.set('--dp-token-color-ok', 'red}body{')).toBe(false)
    expect(tokens.set('tweak.t1.t9-9', '#fff')).toBe(false)
    expect(tokens.state().find((token) => token.id === '--dp-token-color-ok')?.value).toBe('#096b4b')

    const before = posts.length
    expect(
      tokens.apply([
        { id: '--dp-token-color-ok', value: '#111111' },
        { id: '--dp-token-color-chart', value: '#222222' },
        { id: 'bad id', value: '#333333' },
        { id: '--dp-token-radius-md', value: 'bad;' },
        { id: 'tweak.t1.t1-1', value: '#444444' },
      ]),
    ).toBe(3)
    expect(posts.length).toBe(before + 1)
    expect(tweaks.handleSet).toHaveBeenCalledWith('t1', 't1-1', '#444444')
    expect(tokenById(tokens.state(), '--dp-token-color-ok')?.value).toBe('#111111')
    expect(tokenById(tokens.state(), '--dp-token-color-chart')?.value).toBe('#222222')

    expect(tokens.apply([{ id: 'bad', value: 'x' }])).toBe(0)
    expect(posts.length).toBe(before + 1)
  })

  it('routes Tweak-derived token edits through the Tweak registry with coerced values', () => {
    setupTokenDom()
    const tweaks = fakeTweaks()
    const tokens = track(setupTokens({ post: () => {}, tweaks }))
    expect(tokens.set('tweak.t1.t1-2', '24')).toBe(true)
    expect(tweaks.handleSet).toHaveBeenLastCalledWith('t1', 't1-2', 24)
    expect(tokens.set('tweak.t1.t1-3', 'false')).toBe(true)
    expect(tweaks.handleSet).toHaveBeenLastCalledWith('t1', 't1-3', false)
    expect(tokens.set('tweak.t1.t1-3', 'true')).toBe(true)
    expect(tweaks.handleSet).toHaveBeenLastCalledWith('t1', 't1-3', true)
    expect(tokens.set('tweak.t1.t1-2', 'not-a-number')).toBe(false)
    expect(tokenById(tokens.state(), 'tweak.t1.t1-2')?.value).toBe(24)
    // Reset never touches Tweak tokens.
    tokens.reset('tweak.t1.t1-2')
    expect(tweaks.handleSet).toHaveBeenCalledTimes(3)
  })

  it('refreshes on DOM/Tweak changes and posts only when the token list moved', () => {
    setupTokenDom()
    const posts: FrameMessage[] = []
    const tweaks = fakeTweaks()
    const tokens = track(setupTokens({ post: (message) => posts.push(message), tweaks }))
    tokens.refresh()
    expect(posts).toHaveLength(0)

    document.getElementById('app')!.setAttribute('data-dp-tokens', '{"color-chart":"#abcdef","space-md":"12px"}')
    tokens.refresh()
    expect(posts).toHaveLength(1)
    expect(tokenById(tokens.state(), '--dp-token-space-md')).toMatchObject({ value: '12px', source: 'attribute' })

    const updated: TweakGroup = {
      ...tweakGroup(),
      controls: tweakGroup().controls.map((control) =>
        control.id === 't1-1' ? ({ ...control, value: '#000000' } as unknown as TweakControl) : control,
      ),
    }
    tweaks.setGroups([updated])
    tokens.refresh()
    expect(posts).toHaveLength(2)
    expect(tokenById(tokens.state(), 'tweak.t1.t1-1')?.value).toBe('#000000')

    tokens.announce()
    expect(posts).toHaveLength(3)
  })

  it('parses key/value data-dp-tokens pairs and tolerates invalid JSON', () => {
    document.head.innerHTML = '<style>:root{--dp-token-color-ok:#096b4b;}</style>'
    document.body.innerHTML = '<div id="a" data-dp-tokens="color-accent=#6c5ce7; radius-sm: 4px"></div><div id="b" data-dp-tokens=\'{"broken":\'></div>'
    const tokens = track(setupTokens({ post: () => {}, tweaks: fakeTweaks() }))
    expect(tokenById(tokens.state(), '--dp-token-color-accent')).toMatchObject({ value: '#6c5ce7', source: 'attribute' })
    expect(tokenById(tokens.state(), '--dp-token-radius-sm')).toMatchObject({ value: '4px', source: 'attribute', kind: 'length' })
    expect(getComputedStyle(document.documentElement).getPropertyValue('--dp-token-radius-sm').trim()).toBe('4px')
    expect(tokenById(tokens.state(), '--dp-token-color-ok')).toBeDefined()
  })

  it('removes its managed style on destroy', () => {
    setupTokenDom()
    const tokens = setupTokens({ post: () => {}, tweaks: fakeTweaks() })
    expect(document.querySelector('style[data-dsh-design-tokens]')).not.toBeNull()
    tokens.destroy()
    expect(document.querySelector('style[data-dsh-design-tokens]')).toBeNull()
    expect(isTokenId('--dp-token-x')).toBe(true)
    expect(isTokenId('tweak.t1.t1-1')).toBe(true)
  })
})

// ---- DesignTokens panel ----------------------------------------------------

const sampleTokens: DesignToken[] = [
  {
    id: '--dp-token-color-ok',
    label: 'Color Ok',
    value: '#096b4b',
    kind: 'color',
    source: 'css',
    group: 'color',
    var: '--dp-token-color-ok',
  },
  {
    id: '--dp-token-color-chart',
    label: 'Color Chart',
    value: '#16b8a6',
    kind: 'color',
    source: 'attribute',
    group: 'color',
    var: '--dp-token-color-chart',
  },
  {
    id: '--dp-token-radius-md',
    label: 'Radius Md',
    value: '18px',
    kind: 'length',
    source: 'css',
    group: 'radius',
    var: '--dp-token-radius-md',
  },
  {
    id: 'tweak.t1.t1-1',
    label: '主题 / 主题色',
    value: '#6c5ce7',
    kind: 'color',
    source: 'tweak',
    group: '主题',
  },
]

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

function makeProps(overrides: Partial<DesignTokensProps> = {}): DesignTokensProps & { calls: Record<string, unknown[]> } {
  const calls: Record<string, unknown[]> = { set: [], apply: [], reset: [], close: [], refresh: [], import: [] }
  return {
    tokens: sampleTokens,
    language: 'zh',
    onSet: (id: string, value: string) => calls['set']!.push([id, value]),
    onApply: (tokens) => calls['apply']!.push(tokens),
    onReset: (id?: string) => calls['reset']!.push(id),
    onRefresh: () => calls['refresh']!.push(true),
    onClose: () => calls['close']!.push(true),
    calls,
    ...overrides,
  }
}

afterEach(() => {
  for (const { root, container } of mounted.splice(0)) {
    act(() => root.unmount())
    container.remove()
  }
})

describe('DesignTokens component', () => {
  it('renders the design-system view with source groups, swatches and read-only Tweak values', () => {
    const props = makeProps()
    const { container } = mount(createElement(DesignTokens, props))
    const panel = container.querySelector('[data-dp-tokens-panel]')!
    expect(panel).not.toBeNull()
    expect(panel.getAttribute('role')).toBe('dialog')
    expect(panel.getAttribute('aria-label')).toBe('设计令牌')
    expect(container.querySelector('[data-dp-tokens-count]')!.textContent).toBe('3')
    expect(Array.from(container.querySelectorAll('[data-dp-token-group]')).map((group) => group.getAttribute('data-dp-token-group'))).toEqual([
      'color',
      'radius',
    ])
    const okRow = container.querySelector('[data-dp-token="--dp-token-color-ok"]')!
    expect(okRow.getAttribute('data-dp-token-source')).toBe('css')
    expect(okRow.getAttribute('data-dp-token-kind')).toBe('color')
    expect(okRow.querySelector('[data-dp-token-swatch]')).not.toBeNull()
    expect(okRow.querySelector<HTMLInputElement>('[data-dp-token-input]')!.value).toBe('#096b4b')
    expect(okRow.querySelector<HTMLInputElement>('input[type=color]')).not.toBeNull()

    const radiusRow = container.querySelector('[data-dp-token="--dp-token-radius-md"]')!
    expect(radiusRow.querySelector('[data-dp-token-swatch]')).toBeNull()
    expect(radiusRow.querySelector('input[type=color]')).toBeNull()
    expect(radiusRow.querySelector<HTMLInputElement>('[data-dp-token-input]')!.value).toBe('18px')

    const tweakSection = container.querySelector('[data-dp-tokens-tweak]')!
    expect(tweakSection).not.toBeNull()
    const tweakRow = tweakSection.querySelector('[data-dp-token="tweak.t1.t1-1"]')!
    expect(tweakRow.getAttribute('data-dp-token-source')).toBe('tweak')
    expect(tweakRow.querySelector('[data-dp-token-input]')).toBeNull()
    expect(tweakRow.querySelector('[data-dp-token-readonly]')!.textContent).toBe('#6c5ce7')
  })

  it('commits token edits immediately, rejects unsafe values and clears drafts when echoed', () => {
    const props = makeProps()
    const { container, rerender } = mount(createElement(DesignTokens, props))
    const input = container.querySelector<HTMLInputElement>('[data-dp-token="--dp-token-color-ok"] [data-dp-token-input]')!
    typeInto(input, '#ff0000')
    expect(props.calls['set']).toEqual([['--dp-token-color-ok', '#ff0000']])
    expect(container.querySelector('[data-dp-tokens-status]')!.textContent).toBe('已更新令牌')
    expect(container.querySelector('[data-dp-tokens-status]')!.getAttribute('data-dp-tokens-status-tone')).toBe('info')

    // An echoed value clears the local draft; a rejected unsafe value stays local.
    rerender(createElement(DesignTokens, { ...props, tokens: sampleTokens.map((token) => (token.id === '--dp-token-color-ok' ? { ...token, value: '#ff0000' } : token)) }))
    expect(container.querySelector<HTMLInputElement>('[data-dp-token="--dp-token-color-ok"] [data-dp-token-input]')!.value).toBe('#ff0000')

    typeInto(input, 'red; color: blue')
    expect(props.calls['set']).toHaveLength(1)
    expect(container.querySelector('[data-dp-tokens-status]')!.textContent).toContain('令牌值不能包含')
    expect(container.querySelector('[data-dp-tokens-status]')!.getAttribute('data-dp-tokens-status-tone')).toBe('error')

    // Color picker input commits hex values too.
    const color = container.querySelector<HTMLInputElement>('[data-dp-token="--dp-token-color-chart"] input[type=color]')!
    expect(color).not.toBeNull()
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(color, '#00ff00')
      color.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(props.calls['set']).toContainEqual(['--dp-token-color-chart', '#00ff00'])
  })

  it('round-trips JSON: export, apply, invalid input and reset', () => {
    const props = makeProps()
    const { container } = mount(createElement(DesignTokens, props))
    const textarea = container.querySelector<HTMLTextAreaElement>('[data-dp-tokens-json]')!
    expect(JSON.parse(textarea.value)).toEqual({
      v: 1,
      tokens: { '--dp-token-color-chart': '#16b8a6', '--dp-token-color-ok': '#096b4b', '--dp-token-radius-md': '18px' },
    })

    // Valid JSON with a tweak block delegates to the Tweak studio.
    typeInto(textarea, JSON.stringify({ v: 1, tokens: { '--dp-token-color-ok': '#222222' }, tweaks: { 't1-1': '#333333' }, screen: 'orders' }))
    click(container.querySelector('[data-dp-token-action="apply-json"]')!)
    expect(props.calls['apply']).toEqual([[{ id: '--dp-token-color-ok', value: '#222222' }]])
    expect(container.querySelector('[data-dp-tokens-status]')!.textContent).toBe('已应用 1 个令牌')

    // Bare token map.
    typeInto(textarea, '{"color-ok":"#111111"}')
    click(container.querySelector('[data-dp-token-action="apply-json"]')!)
    expect(props.calls['apply']).toEqual([
      [{ id: '--dp-token-color-ok', value: '#222222' }],
      [{ id: '--dp-token-color-ok', value: '#111111' }],
    ])

    // Invalid JSON leaves the applied values untouched and reports an error.
    typeInto(textarea, '{broken')
    click(container.querySelector('[data-dp-token-action="apply-json"]')!)
    expect(props.calls['apply']).toHaveLength(2)
    const status = container.querySelector('[data-dp-tokens-status]')!
    expect(status.textContent).toContain('JSON 无效')
    expect(status.getAttribute('data-dp-tokens-status-tone')).toBe('error')

    // Export current tokens refreshes the textarea from live values.
    click(container.querySelector('[data-dp-token-action="export-json"]')!)
    expect(JSON.parse(textarea.value).tokens['--dp-token-color-ok']).toBe('#096b4b')
    expect(container.querySelector('[data-dp-tokens-status]')!.textContent).toBe('已刷新令牌')

    click(container.querySelector('[data-dp-token-action="reset-tokens"]')!)
    expect(props.calls['reset']).toEqual([undefined])
    expect(container.querySelector('[data-dp-tokens-status]')!.textContent).toBe('已重置令牌')

    click(container.querySelector('[data-dp-token-action="refresh"]')!)
    expect(props.calls['refresh']).toEqual([true])
    click(container.querySelector('[data-dp-token-action="close"]')!)
    expect(props.calls['close']).toEqual([true])
  })

  it('delegates a full imported settings object to onImportSettings', () => {
    const settings = { v: 1 as const, tokens: { '--dp-token-color-ok': '#333333' }, tweaks: { t1: { 't1-1': '#ffffff' } }, state: 'empty' }
    const calls: unknown[] = []
    const props = makeProps({ onImportSettings: (value) => calls.push(value) })
    const { container } = mount(createElement(DesignTokens, props))
    const textarea = container.querySelector<HTMLTextAreaElement>('[data-dp-tokens-json]')!
    typeInto(textarea, JSON.stringify(settings))
    click(container.querySelector('[data-dp-token-action="apply-json"]')!)
    expect(calls).toEqual([expect.objectContaining(settings)])
  })

  it('copies JSON with a clipboard fallback and reports failures', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    try {
      const props = makeProps()
      const { container } = mount(createElement(DesignTokens, props))
      await act(async () => {
        container.querySelector<HTMLButtonElement>('[data-dp-token-action="copy-json"]')!.click()
      })
      expect(writeText).toHaveBeenCalledTimes(1)
      expect(container.querySelector('[data-dp-tokens-status]')!.textContent).toBe('已复制 JSON')

      writeText.mockRejectedValueOnce(new Error('denied'))
      await act(async () => {
        container.querySelector<HTMLButtonElement>('[data-dp-token-action="copy-json"]')!.click()
      })
      const status = container.querySelector('[data-dp-tokens-status]')!
      expect(status.getAttribute('data-dp-tokens-status-tone')).toBe('error')
      expect(status.textContent).toContain('复制失败')
    } finally {
      delete (navigator as { clipboard?: unknown }).clipboard
    }
  })

  it('shows the empty hint, hides refresh without a handler and localizes to English', () => {
    const empty = mount(createElement(DesignTokens, makeProps({ tokens: [], onRefresh: undefined })))
    expect(empty.container.querySelector('.dp-empty-hint')!.textContent).toBe('这个设计没有声明设计令牌。')
    expect(empty.container.querySelector('[data-dp-token-action="refresh"]')).toBeNull()
    expect(empty.container.querySelector('[data-dp-tokens-tweak]')).toBeNull()

    const english = mount(createElement(DesignTokens, makeProps({ language: 'en' })))
    expect(english.container.querySelector('[data-dp-tokens-panel]')!.getAttribute('aria-label')).toBe('Design tokens')
    expect(english.container.querySelector('[data-dp-token-action="apply-json"]')!.textContent).toBe('Apply JSON')
    typeInto(english.container.querySelector<HTMLInputElement>('[data-dp-token="--dp-token-color-ok"] [data-dp-token-input]')!, '#000000')
    expect(english.container.querySelector('[data-dp-tokens-status]')!.textContent).toBe('Token updated')
  })

  it('syncs the JSON textarea with live tokens until the user edits it', () => {
    const props = makeProps()
    const { container, rerender } = mount(createElement(DesignTokens, props))
    const textarea = container.querySelector<HTMLTextAreaElement>('[data-dp-tokens-json]')!
    rerender(createElement(DesignTokens, { ...props, tokens: sampleTokens.map((token) => (token.id === '--dp-token-radius-md' ? { ...token, value: '8px' } : token)) }))
    expect(JSON.parse(textarea.value).tokens['--dp-token-radius-md']).toBe('8px')

    typeInto(textarea, '{"color-ok":"#000000"}')
    rerender(createElement(DesignTokens, { ...props, tokens: sampleTokens.map((token) => (token.id === '--dp-token-radius-md' ? { ...token, value: '6px' } : token)) }))
    expect(textarea.value).toBe('{"color-ok":"#000000"}')
  })
})
