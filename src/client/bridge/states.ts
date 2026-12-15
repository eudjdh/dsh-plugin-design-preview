/**
 * Component-state support (`data-dp-states`).
 *
 * A design declares the states it can render on its root:
 *
 *   <div id="app" data-dp-states="default,loading,empty,error">
 *
 * The bridge owns `data-dp-state` on that root and toggles it from the host
 * selector, dispatching `dsh-design-state` so the design can re-render. A
 * design may also request a state itself by dispatching
 * `dsh-design-state-request` (`detail: 'empty'` or `{ state: 'empty' }`).
 */
import type { PostFrame } from '../../shared/protocol.ts'
import type { DesignStatesState } from '../../shared/types.ts'

export const STATE_CHANGE_EVENT = 'dsh-design-state'
export const STATE_REQUEST_EVENT = 'dsh-design-state-request'

const MAX_STATES = 32
const MAX_STATE_LENGTH = 64

export interface StatesOptions {
  readonly post: PostFrame
  /** Called after a successful state switch (used to refresh pins/tokens). */
  readonly onChange?: (state: DesignStatesState) => void
}

export interface States {
  /** Current state discovery, or null when the design declares no states. */
  state(): DesignStatesState | null
  /** Repost the current discovery to a newly connected host. */
  announce(): void
  /** Switch to a declared state; returns false for an unknown or duplicate value. */
  set(next: string): boolean
  /** Re-discover `[data-dp-states]` after DOM changes and repost when it moved. */
  refresh(): void
  destroy(): void
}

interface Discovered {
  readonly root: HTMLElement
  readonly states: readonly string[]
}

function parseStates(text: string | null): string[] {
  const out: string[] = []
  for (const raw of (text ?? '').split(/[,\s]+/)) {
    const value = raw.trim()
    if (value.length === 0 || value.length > MAX_STATE_LENGTH) continue
    if (out.includes(value)) continue
    if (out.length >= MAX_STATES) break
    out.push(value)
  }
  return out
}

function discover(): Discovered | null {
  const root = document.querySelector<HTMLElement>('[data-dp-states]')
  if (!root) return null
  const states = parseStates(root.getAttribute('data-dp-states'))
  return states.length > 0 ? { root, states } : null
}

/**
 * Install the component-state controller.
 * @param options - frame sender and change callback.
 * @returns the state controller.
 */
export function setupStates({ post, onChange }: StatesOptions): States {
  let discovered: Discovered | null = discover()
  let active: string | null = null
  let attachedRoot: HTMLElement | null = null

  const postState = (): void => {
    if (!discovered || active === null) return
    post({ v: 1, type: 'states', states: discovered.states, active })
  }

  const current = (): DesignStatesState | null =>
    discovered && active !== null ? { states: discovered.states, active } : null

  const writeAttribute = (root: HTMLElement, value: string): void => {
    if (root.getAttribute('data-dp-state') !== value) root.setAttribute('data-dp-state', value)
  }

  /** Apply an authored state without dispatching a change event. */
  const adopt = (root: HTMLElement, states: readonly string[], preferred?: string | null): string => {
    const authored = root.getAttribute('data-dp-state')
    const next =
      preferred !== undefined && preferred !== null && states.includes(preferred)
        ? preferred
        : authored !== null && states.includes(authored)
          ? authored
          : states[0]!
    writeAttribute(root, next)
    return next
  }

  const apply = (next: string, source: 'host' | 'request' | 'refresh'): boolean => {
    if (!discovered || !discovered.states.includes(next)) return false
    const previous = active
    if (previous === next && discovered.root.getAttribute('data-dp-state') === next) return true
    active = next
    writeAttribute(discovered.root, next)
    if (previous !== next) {
      discovered.root.dispatchEvent(
        new CustomEvent(STATE_CHANGE_EVENT, {
          bubbles: true,
          detail: { state: next, previous, source },
        }),
      )
    }
    postState()
    const snapshot = current()
    if (snapshot) onChange?.(snapshot)
    return true
  }

  const refresh = (): void => {
    const found = discover()
    const previousRoot = discovered?.root ?? null
    const previousStates = discovered?.states ?? []
    if (found === null) {
      discovered = null
      active = null
      attachedRoot = null
      return
    }
    discovered = found
    attachedRoot = found.root
    const sameList =
      previousRoot === found.root &&
      previousStates.length === found.states.length &&
      previousStates.every((state, index) => state === found.states[index])
    const next = adopt(found.root, found.states, sameList ? active : null)
    const changed = active !== next || !sameList
    active = next
    if (changed) {
      postState()
      const snapshot = current()
      if (snapshot) onChange?.(snapshot)
    }
  }

  // Initial discovery applies the authored/default state before the handshake.
  if (discovered) {
    attachedRoot = discovered.root
    active = adopt(discovered.root, discovered.states)
  }

  const onRequest = (event: Event): void => {
    const detail = (event as CustomEvent<unknown>).detail
    const requested =
      typeof detail === 'string'
        ? detail
        : typeof detail === 'object' && detail !== null && typeof (detail as { state?: unknown }).state === 'string'
          ? ((detail as { state: string }).state)
          : null
    if (requested !== null) apply(requested, 'request')
  }
  window.addEventListener(STATE_REQUEST_EVENT, onRequest)

  return {
    state: current,
    announce: postState,
    set: (next) => apply(next, 'host'),
    refresh,
    destroy() {
      window.removeEventListener(STATE_REQUEST_EVENT, onRequest)
      if (attachedRoot) attachedRoot = null
    },
  }
}
