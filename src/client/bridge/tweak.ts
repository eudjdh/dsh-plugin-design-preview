/**
 * Codex-compatible `Tweak` object-binding helper.
 *
 * The design owns its state object; the helper only describes controls and
 * writes accepted values back before invoking `onChange`. Rendering the panel
 * is the host's job, so this file posts descriptors and applies commands.
 */
import { MAX_CAPTURED_CONTROLS } from '../../shared/constants.ts'
import type { CapturedControl, Language, TweakControl, TweakGroup } from '../../shared/types.ts'
import { bridgeLabels } from './labels.ts'
import { stableSelector } from './selector.ts'

export interface TweakOptions {
  readonly container: Element
  readonly onChange?: () => void
}

/**
 * Descriptor posted to the host. In addition to the shared `TweakControl`
 * shape it carries two client-only extras:
 * - `defaultValue`: the authored initial value, used by the Tweak studio to
 *   compare/show defaults and to reset without relying on hidden frame state;
 * - `bindingKey`: the same stable key `capture()` uses, so the host studio can
 *   build `CommentInteraction.controls` from descriptors and let `locate`
 *   restore them through the existing `scroll-to` path.
 * The protocol validator ignores unknown fields, and older consumers ignore
 * both extras.
 */
export type TweakControlDescriptor = TweakControl & {
  readonly defaultValue?: number | string | boolean
  readonly bindingKey?: string
}

interface ControlBinding {
  readonly id: string
  readonly kind: TweakControl['kind']
  readonly label: string
  readonly reference?: string
  readonly object: Record<string, unknown>
  readonly property: string
  readonly initial: unknown
  readonly min?: number
  readonly max?: number
  readonly step?: number
  readonly unit?: string
  readonly options?: readonly { readonly label: string; readonly value: string }[]
}

const MAX_CONTROLS = 12
const MAX_SELECT_OPTIONS = 12

let groupSeq = 0
let controlSeq = 0
let fallbackGroupLabel = bridgeLabels('zh').design

/** Switch the fallback group name used when a container has no aria-label. */
export function setTweakLanguage(language: Language): void {
  fallbackGroupLabel = bridgeLabels(language).design
}

function isVisible(container: Element): boolean {
  if (!container.isConnected) return false
  let current: Element | null = container
  while (current) {
    if (current instanceof HTMLElement && current.hasAttribute('data-variant') && current.hidden) return false
    current = current.parentElement
  }
  return true
}

function labelOf(container: Element): string {
  const aria = container.getAttribute('aria-label')?.trim()
  if (aria) return aria
  const id = container.getAttribute('id')
  return id && id.length > 0 ? id : fallbackGroupLabel
}

function coerce(binding: ControlBinding, value: unknown): unknown {
  switch (binding.kind) {
    case 'slider': {
      const numeric = Number(value)
      if (!Number.isFinite(numeric)) return binding.object[binding.property] ?? binding.initial
      const min = binding.min ?? -Infinity
      const max = binding.max ?? Infinity
      return Math.min(max, Math.max(min, numeric))
    }
    case 'toggle':
      return Boolean(value)
    case 'color':
    case 'select':
      return typeof value === 'string' ? value : String(value ?? '')
    default:
      return value
  }
}

class Tweak {
  readonly supported = true
  readonly id: string
  private readonly controls: ControlBinding[] = []

  constructor(
    private readonly options: TweakOptions,
    private readonly notify: () => void,
  ) {
    this.id = `t${++groupSeq}`
  }

  private add(
    kind: ControlBinding['kind'],
    object: Record<string, unknown>,
    property: string,
    fields: Omit<ControlBinding, 'id' | 'kind' | 'object' | 'property' | 'initial'>,
  ): void {
    if (this.controls.length >= MAX_CONTROLS) return
    if (typeof object !== 'object' || object === null) return
    this.controls.push({
      id: `${this.id}-${++controlSeq}`,
      kind,
      object,
      property,
      initial: object[property],
      ...fields,
    })
    this.notify()
  }

  addSlider(
    object: Record<string, unknown>,
    property: string,
    options: { label?: string; min?: number; max?: number; step?: number; unit?: string; reference?: string } = {},
  ): void {
    this.add('slider', object, property, {
      label: options.label ?? property,
      min: Number.isFinite(options.min) ? (options.min as number) : 0,
      max: Number.isFinite(options.max) ? (options.max as number) : 100,
      step: Number.isFinite(options.step) && (options.step as number) > 0 ? (options.step as number) : 1,
      ...(options.unit === undefined ? {} : { unit: options.unit }),
      ...(options.reference === undefined ? {} : { reference: options.reference }),
    })
  }

  addColorPicker(
    object: Record<string, unknown>,
    property: string,
    options: { label?: string; reference?: string } = {},
  ): void {
    this.add('color', object, property, {
      label: options.label ?? property,
      ...(options.reference === undefined ? {} : { reference: options.reference }),
    })
  }

  addToggle(
    object: Record<string, unknown>,
    property: string,
    options: { label?: string; reference?: string } = {},
  ): void {
    this.add('toggle', object, property, {
      label: options.label ?? property,
      ...(options.reference === undefined ? {} : { reference: options.reference }),
    })
  }

  addSelect(
    object: Record<string, unknown>,
    property: string,
    options: {
      options?: readonly (string | { label?: string; value: string })[]
      label?: string
      reference?: string
    } = {},
  ): void {
    const normalized = (options.options ?? [])
      .slice(0, MAX_SELECT_OPTIONS)
      .map((option) => (typeof option === 'string' ? { label: option, value: option } : { label: option.label ?? option.value, value: option.value }))
    this.add('select', object, property, {
      label: options.label ?? property,
      options: normalized,
      ...(options.reference === undefined ? {} : { reference: options.reference }),
    })
  }

  dispose(): void {
    registry.remove(this)
  }

  /** Build the current descriptor group, or undefined when nothing is bound. */
  snapshot(): TweakGroup | undefined {
    if (this.controls.length === 0) return undefined
    const container = this.options.container
    const identity = stableSelector(container) ?? container.getAttribute('aria-label')?.trim() ?? ''
    const variant = container.closest('[data-variant]')?.getAttribute('data-variant')
    const controls = this.controls.map((binding): TweakControlDescriptor => {
      const value = binding.object[binding.property]
      const base = { id: binding.id, label: binding.label }
      const bindingKey = JSON.stringify([
        variant, container.localName, identity, binding.kind, binding.property, binding.reference ?? '',
      ])
      const extras = bindingKey.length <= 1_200 ? { bindingKey } : {}
      switch (binding.kind) {
        case 'slider':
          return {
            ...base,
            kind: 'slider',
            value: typeof value === 'number' ? value : Number(value) || 0,
            min: binding.min ?? 0,
            max: binding.max ?? 100,
            step: binding.step ?? 1,
            defaultValue: typeof binding.initial === 'number' && Number.isFinite(binding.initial)
              ? binding.initial
              : Number(binding.initial) || 0,
            ...extras,
            ...(binding.unit === undefined ? {} : { unit: binding.unit }),
          }
        case 'toggle':
          return { ...base, kind: 'toggle', value: Boolean(value), defaultValue: Boolean(binding.initial), ...extras }
        case 'select':
          return {
            ...base,
            kind: 'select',
            value: String(value ?? ''),
            options: binding.options ?? [],
            defaultValue: String(binding.initial ?? ''),
            ...extras,
          }
        default:
          return {
            ...base,
            kind: 'color',
            value: String(value ?? '#000000'),
            defaultValue: String(binding.initial ?? '#000000'),
            ...extras,
          }
      }
    })
    return {
      id: this.id,
      label: labelOf(container),
      visible: isVisible(container),
      controls,
    }
  }

  set(controlId: string, value: unknown): boolean {
    const binding = this.controls.find((candidate) => candidate.id === controlId)
    if (!binding) return false
    binding.object[binding.property] = coerce(binding, value)
    this.runOnChange()
    return true
  }

  reset(): boolean {
    for (const binding of this.controls) binding.object[binding.property] = binding.initial
    this.runOnChange()
    return true
  }

  capture(): CapturedControl[] {
    if (!isVisible(this.options.container)) return []
    const group = this.snapshot()
    if (!group) return []
    const container = this.options.container
    const identity = stableSelector(container) ?? container.getAttribute('aria-label')?.trim() ?? ''
    const variant = container.closest('[data-variant]')?.getAttribute('data-variant')
    return group.controls.flatMap((control, index) => {
      const binding = this.controls[index]!
      const bindingKey = JSON.stringify([
        variant, container.localName, identity, binding.kind, binding.property, binding.reference ?? '',
      ])
      if (bindingKey.length > 1_200) return []
      return [{
        groupId: group.id,
        controlId: control.id,
        bindingKey,
        label: `${group.label} / ${control.label}`.slice(0, 200),
        value: control.value,
        ...(control.kind === 'slider' && control.unit ? { unit: control.unit.slice(0, 24) } : {}),
      }]
    })
  }

  restore(controls: readonly CapturedControl[]): void {
    let changed = false
    for (const control of controls) {
      const binding = this.controls.find((candidate) => candidate.id === control.controlId)
      if (!binding) continue
      const value = coerce(binding, control.value)
      if (Object.is(binding.object[binding.property], value)) continue
      binding.object[binding.property] = value
      changed = true
    }
    if (changed) this.runOnChange()
  }

  checkpoint(): () => void {
    const values = this.snapshot()?.controls ?? []
    return () => this.restore(values.map((control) => ({
      groupId: this.id, controlId: control.id, label: control.label, value: control.value,
    })))
  }

  private runOnChange(): void {
    try {
      this.options.onChange?.()
    } catch (error) {
      window.dispatchEvent(new CustomEvent('dsh-design-tweak-error', { detail: error }))
    }
    this.notify()
  }
}

class TweakRegistry {
  private readonly instances = new Set<Tweak>()

  constructor(private readonly notify: () => void) {}

  create(options: TweakOptions): Tweak {
    const tweak = new Tweak(options, this.notify)
    this.instances.add(tweak)
    return tweak
  }

  remove(tweak: Tweak): void {
    if (this.instances.delete(tweak)) this.notify()
  }

  groups(): TweakGroup[] {
    const groups: TweakGroup[] = []
    for (const tweak of this.instances) {
      const group = tweak.snapshot()
      if (group) groups.push(group)
    }
    return groups
  }

  capture(): CapturedControl[] {
    const controls = [...this.instances].flatMap((tweak) => tweak.capture())
    const keys = countBindings(controls)
    return controls
      .filter((control) => keys.get(control.bindingKey) === 1)
      .filter((control) => typeof control.value === 'number'
        ? Number.isFinite(control.value)
        : typeof control.value !== 'string' || control.value.length <= 200)
      .slice(0, MAX_CAPTURED_CONTROLS)
  }

  restore(controls: readonly CapturedControl[]): void {
    const current = [...this.instances].flatMap((tweak) => tweak.capture())
    const currentKeys = countBindings(current)
    const savedKeys = countBindings(controls)
    const matched = new Map<string, CapturedControl[]>()
    for (const control of current) {
      const key = control.bindingKey
      if (currentKeys.get(key) !== 1 || savedKeys.get(key) !== 1) continue
      const saved = controls.find((candidate) => candidate.bindingKey === key)!
      const group = matched.get(control.groupId) ?? []
      group.push({ ...control, value: saved.value })
      matched.set(control.groupId, group)
    }
    for (const tweak of this.instances) {
      const group = matched.get(tweak.id)
      if (group) tweak.restore(group)
    }
  }

  checkpoint(): () => void {
    const instances = [...this.instances].map((tweak) => ({ tweak, restore: tweak.checkpoint() }))
    return () => {
      for (const { tweak, restore } of instances) {
        if (this.instances.has(tweak)) restore()
      }
    }
  }

  handleSet(groupId: string, controlId: string, value: unknown): void {
    for (const tweak of this.instances) {
      if (tweak.id === groupId && tweak.set(controlId, value)) return
    }
  }

  handleReset(groupId: string): void {
    for (const tweak of this.instances) {
      if (tweak.id === groupId) {
        tweak.reset()
        return
      }
    }
  }
}

function countBindings(controls: readonly CapturedControl[]): Map<string | undefined, number> {
  const counts = new Map<string | undefined, number>()
  for (const { bindingKey } of controls) {
    if (bindingKey !== undefined) counts.set(bindingKey, (counts.get(bindingKey) ?? 0) + 1)
  }
  return counts
}

let registry: TweakRegistry = new TweakRegistry(() => {})

/**
 * Install `window.Tweak` before any design script runs.
 * @param notify - called when the descriptor set changes.
 * @returns the registry used by the message handler.
 */
export function installTweak(notify: () => void): TweakRegistry {
  groupSeq = 0
  controlSeq = 0
  registry = new TweakRegistry(notify)
  const factory = function TweakFactory(options: TweakOptions) {
    return registry.create(options)
  }
  ;(window as unknown as { Tweak?: unknown }).Tweak = factory
  return registry
}
