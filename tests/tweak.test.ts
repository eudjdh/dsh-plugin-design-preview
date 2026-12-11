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
