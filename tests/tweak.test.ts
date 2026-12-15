import { describe, expect, it } from 'vitest'
import { installTweak } from '../src/client/bridge/tweak.ts'

describe('Tweak state restore', () => {
  it('restores the same binding after controls are registered in a different order', () => {
    document.body.innerHTML = '<section id="orders"></section>'
    const container = document.querySelector('section')!
    const original = installTweak(() => {})
    original.create({ container }).addSlider({ density: 4 }, 'density', { label: 'Density' })
    const saved = original.capture()

    const reopened = installTweak(() => {})
    const state = { rowHeight: 1, density: 2 }
    const controls = reopened.create({ container })
    controls.addSlider(state, 'rowHeight', { label: 'Row height' })
    controls.addSlider(state, 'density', { label: 'Density' })
    reopened.restore(saved)
    expect(state).toEqual({ rowHeight: 1, density: 4 })
  })

  it('skips ambiguous bindings and old snapshots without a stable binding key', () => {
    document.body.innerHTML = '<section id="orders"></section>'
    const container = document.querySelector('section')!
    const original = installTweak(() => {})
    original.create({ container }).addSlider({ density: 4 }, 'density')
    const saved = original.capture()

    const reopened = installTweak(() => {})
    const state = { density: 2 }
    const duplicate = { density: 3 }
    reopened.create({ container }).addSlider(state, 'density')
    reopened.restore(saved.map((control) => ({ ...control, bindingKey: undefined })))
    expect(state.density).toBe(2)
    reopened.create({ container }).addSlider(duplicate, 'density')
    reopened.restore(saved)
    expect([state.density, duplicate.density]).toEqual([2, 3])
  })
})

import { isFrameMessage } from '../src/shared/protocol.ts'
import {
  captureTweakInteraction,
  capturedControlsFromGroups,
  describeTweaks,
} from '../src/client/tweak-studio.ts'
import type { CapturedControl } from '../src/shared/types.ts'

describe('Tweak descriptors and review capture', () => {
  function setup() {
    document.body.innerHTML = '<section id="studio" aria-label="Studio"></section>'
    const container = document.querySelector('section')!
    const state = { radius: 18, accent: '#7c3aed', spark: true, chart: 'area' }
    const registry = installTweak(() => {})
    const tweak = registry.create({ container })
    tweak.addSlider(state, 'radius', { label: 'Radius', min: 0, max: 40, step: 1, unit: 'px' })
    tweak.addColorPicker(state, 'accent', { label: 'Accent' })
    tweak.addToggle(state, 'spark', { label: 'Spark' })
    tweak.addSelect(state, 'chart', { label: 'Chart', options: ['area', 'bar'] })
    return { registry, tweak, state, container }
  }

  it('publishes authored defaults and stable binding keys alongside live values', () => {
    const { registry, state } = setup()
    const before = registry.groups()[0]!.controls as unknown as Array<Record<string, unknown>>
    expect(before.map((control) => control['defaultValue'])).toEqual([18, '#7c3aed', true, 'area'])
    expect(before.every((control) => typeof control['bindingKey'] === 'string')).toBe(true)
    expect(isFrameMessage({ v: 1, type: 'tweaks', groups: registry.groups() })).toBe(true)

    state.radius = 30
    state.accent = '#ff0000'
    state.spark = false
    state.chart = 'bar'
    const after = registry.groups()[0]!.controls as unknown as Array<Record<string, unknown>>
    expect(after.map((control) => control['value'])).toEqual([30, '#ff0000', false, 'bar'])
    expect(after.map((control) => control['defaultValue'])).toEqual([18, '#7c3aed', true, 'area'])
    expect(after.map((control) => control['bindingKey'])).toEqual(before.map((control) => control['bindingKey']))

    const descriptors = describeTweaks(registry.groups())
    expect(descriptors.list.map((descriptor) => descriptor.defaultValue)).toEqual([18, '#7c3aed', true, 'area'])
    expect(descriptors.list.map((descriptor) => descriptor.value)).toEqual([30, '#ff0000', false, 'bar'])
    expect(descriptors.list.every((descriptor) => descriptor.bindingKey !== undefined)).toBe(true)
  })

  it('builds review capture controls that match the frame capture exactly', () => {
    const { registry, state } = setup()
    state.radius = 27
    const interaction = captureTweakInteraction(registry.groups(), { filter: 'marked' })
    expect(interaction).toBeDefined()
    expect(interaction?.controls).toEqual(registry.capture())
    expect(interaction?.controls.map((control: CapturedControl) => control.label)).toEqual([
      'Studio / Radius',
      'Studio / Accent',
      'Studio / Spark',
      'Studio / Chart',
    ])
    expect(interaction?.controls[0]).toMatchObject({ value: 27, unit: 'px' })
    expect(interaction?.widgetState).toEqual({ filter: 'marked' })
    expect(capturedControlsFromGroups(registry.groups())).toEqual(registry.capture())
  })

  it('restores captured controls through the existing binding-key restore path', () => {
    const { registry, state } = setup()
    state.radius = 22
    state.chart = 'bar'
    const interaction = captureTweakInteraction(registry.groups(), null)!
    state.radius = 39
    state.accent = '#000000'
    state.spark = false
    state.chart = 'area'
    registry.restore(interaction.controls)
    expect(state).toEqual({ radius: 22, accent: '#7c3aed', spark: true, chart: 'bar' })
  })

  it('reset restores authored defaults and hidden variant groups are not captured', () => {
    document.body.innerHTML = '<div data-variant="A"><section id="a" aria-label="A"></section></div><div data-variant="B" hidden><section id="b" aria-label="B"></section></div>'
    const state = { radius: 12, accent: '#123456' }
    const registry = installTweak(() => {})
    const a = registry.create({ container: document.querySelector('#a')! })
    a.addSlider(state, 'radius', { label: 'Radius', min: 0, max: 40, step: 1 })
    a.addColorPicker(state, 'accent', { label: 'Accent' })
    const b = registry.create({ container: document.querySelector('#b')! })
    b.addSlider(state, 'radius', { label: 'Radius', min: 0, max: 40, step: 1 })
    b.addColorPicker(state, 'accent', { label: 'Accent' })

    const groups = registry.groups()
    expect(groups.map((group) => group.visible)).toEqual([true, false])
    expect(capturedControlsFromGroups(groups)).toEqual(registry.capture())
    expect(capturedControlsFromGroups(groups)).toHaveLength(2)

    registry.handleSet(groups[0]!.id, groups[0]!.controls[0]!.id, 33)
    expect(state.radius).toBe(33)
    registry.handleReset(groups[0]!.id)
    expect(state).toEqual({ radius: 12, accent: '#123456' })
  })

  it('returns no interaction for a design without Tweak or widget state', () => {
    expect(captureTweakInteraction([], null)).toBeUndefined()
    expect(captureTweakInteraction([], {})).toBeUndefined()
    expect(captureTweakInteraction([], { filter: 'x' })).toEqual({ controls: [], widgetState: { filter: 'x' } })
  })
})
