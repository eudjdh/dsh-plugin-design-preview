/**
 * `window.openai` compatibility shim.
 *
 * Codex visualizations call a small set of globals. The frame cannot persist
 * anything itself (an opaque origin has no storage), so widget state is kept in
 * memory here and mirrored by the host document.
 */
import type { PostFrame } from '../../shared/protocol.ts'
import { MAX_WIDGET_STATE_LENGTH } from '../../shared/constants.ts'
import type { ColorScheme, WidgetState } from '../../shared/types.ts'

interface FollowUpOptions {
  readonly prompt?: unknown
  readonly context?: unknown
  readonly title?: unknown
}

interface OpenAIGlobals {
  theme: ColorScheme
  visualizationTheme: ColorScheme
  visualizationStyleVariables: Record<string, string>
  widgetState: Record<string, unknown> | null
  statePersistence: string
  stateModelContext: string
  setWidgetState: (next: unknown) => Promise<void>
  sendFollowUpMessage: (options: FollowUpOptions) => Promise<void>
  openExternal: (options: { href?: unknown }) => void
}

export interface OpenAIShim {
  /** Apply a new scheme and republish the globals event. */
  sync(scheme: ColorScheme): void
  /** Apply a comment's state to this preview without replacing the saved session state. */
  restore(next: WidgetState): void
  /** The state currently held in memory. */
  state(): Record<string, unknown> | null
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function serializeState(value: unknown): Record<string, unknown> {
  if (!isPlainObject(value)) throw new TypeError('Widget state must be a JSON object')
  const serialized = JSON.stringify(value)
  if (serialized.length > MAX_WIDGET_STATE_LENGTH) throw new TypeError('Widget state must be at most 16 KiB')
  return JSON.parse(serialized) as Record<string, unknown>
}

/**
 * Install the shim before design scripts run.
 * @param post - frame-to-host sender.
 * @param initial - state restored by the host for this file.
 * @returns the shim, used to push theme changes.
 */
export function installOpenAI(post: PostFrame, initial: WidgetState): OpenAIShim {
  let state = initial

  const updateState = (next: WidgetState): void => {
    state = next
    openai.widgetState = next
    window.dispatchEvent(new CustomEvent('openai:set_globals', { detail: { globals: { widgetState: next } } }))
  }

  const openai: OpenAIGlobals = {
    theme: 'light',
    visualizationTheme: 'light',
    visualizationStyleVariables: {},
    widgetState: state,
    statePersistence: 'session',
    stateModelContext: 'none',
    async setWidgetState(next: unknown) {
      const serialized = serializeState(typeof next === 'function' ? (next as (previous: unknown) => unknown)(state) : next)
      post({ v: 1, type: 'widget-state', state: serialized })
      updateState(serialized)
    },
    async sendFollowUpMessage(options: FollowUpOptions) {
      const prompt = typeof options?.prompt === 'string' ? options.prompt : ''
      if (prompt.trim().length > 0) post({ v: 1, type: 'follow-up', prompt })
    },
    openExternal(options: { href?: unknown }) {
      if (typeof options?.href === 'string' && options.href.length > 0) {
        post({ v: 1, type: 'open-external', href: options.href })
      }
    },
  }

  const publish = (): void => {
    ;(window as unknown as { openai?: OpenAIGlobals }).openai = openai
  }
  publish()

  return {
    sync(scheme) {
      openai.theme = scheme
      openai.visualizationTheme = scheme
      publish()
      window.dispatchEvent(new CustomEvent('openai:set_globals', { detail: { globals: { theme: scheme, visualizationTheme: scheme } } }))
    },
    restore: updateState,
    state() {
      return state
    },
  }
}
