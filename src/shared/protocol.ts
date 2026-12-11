/**
 * The MessagePort protocol between the host document and the sandboxed frame.
 *
 * Both ends validate every message they accept: the frame is an opaque origin
 * that runs untrusted design scripts, so a message is a claim, never a
 * capability. Shapes are flat and bounded; arrays are capped.
 */
import type {
  AnnotateMode,
  ColorScheme,
  CommentInteraction,
  DesignComment,
  ElementSnapshot,
  FrameCapabilities,
  Language,
  Rect,
  TweakGroup,
  VariantState,
  WidgetState,
} from './types.ts'
import { MAX_CAPTURED_CONTROLS, MAX_WIDGET_STATE_LENGTH } from './constants.ts'

export const PROTOCOL_VERSION = 1 as const

/** Sender used by the frame side. */
export type PostFrame = (message: FrameMessage) => void

export type FrameMessage =
  /** First contact; the host answers with a MessagePort. */
  | { v: 1; type: 'hello' }
  | { v: 1; type: 'ready'; capabilities: FrameCapabilities }
  | { v: 1; type: 'pick'; selector: string; snapshot: ElementSnapshot; rect: Rect; variant?: string; interaction?: CommentInteraction }
  | { v: 1; type: 'escape' }
  | { v: 1; type: 'tweaks'; groups: readonly TweakGroup[] }
  | { v: 1; type: 'variant'; variant: VariantState }
  | { v: 1; type: 'relative-assets'; count: number; samples: readonly string[] }
  | { v: 1; type: 'error'; message: string }
  | { v: 1; type: 'follow-up'; prompt: string }
  | { v: 1; type: 'open-external'; href: string }
  | { v: 1; type: 'widget-state'; state: WidgetState }
  | { v: 1; type: 'resolved'; results: readonly { readonly id: string; readonly ok: boolean; readonly rect?: Rect }[] }

export type HostMessage =
  | { v: 1; type: 'mode'; mode: AnnotateMode }
  | { v: 1; type: 'theme'; scheme: ColorScheme }
  | { v: 1; type: 'comments'; comments: readonly PinTarget[] }
  | { v: 1; type: 'scroll-to'; id: string; interaction?: CommentInteraction }
  | { v: 1; type: 'return-to-preview' }
  | { v: 1; type: 'flash'; selector: string }
  | { v: 1; type: 'tweak-set'; groupId: string; controlId: string; value: number | string | boolean }
  | { v: 1; type: 'tweak-reset'; groupId: string }
  | { v: 1; type: 'language'; language: Language }

export interface InitMessage {
  readonly v: 1
  readonly type: 'init'
  readonly scheme: ColorScheme
  readonly language: Language
  readonly mode: AnnotateMode
  readonly comments: readonly PinTarget[]
}

/** A comment as the frame needs it: identity, selector, and the pick snapshot. */
export interface PinTarget {
  readonly id: string
  readonly selector: string
  readonly snapshot?: ElementSnapshot
  readonly variant?: string
}

const MAX_TEXT = 200_000
const MAX_ARRAY = 2_000

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isString(value: unknown, max = MAX_TEXT): value is string {
  return typeof value === 'string' && value.length <= max
}

function isPinTarget(value: unknown): value is PinTarget {
  return (
    isRecord(value) &&
    isString(value['id'], 200) &&
    isString(value['selector'], 4_000) &&
    (value['snapshot'] === undefined || isSnapshot(value['snapshot'])) &&
    (value['variant'] === undefined || isString(value['variant'], 200))
  )
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isRect(value: unknown): value is Rect {
  return (
    isRecord(value) &&
    isFiniteNumber(value['x']) &&
    isFiniteNumber(value['y']) &&
    isFiniteNumber(value['w']) &&
    isFiniteNumber(value['h'])
  )
}

export function isSnapshot(value: unknown): value is ElementSnapshot {
  if (!isRecord(value)) return false
  const styles = value['styles']
  if (!isRecord(styles)) return false
  const entries = Object.entries(styles)
  if (entries.length > 64) return false
  if (!entries.every(([key, style]) => key.length <= 80 && isString(style, 2_000))) return false
  const classes = value['classes']
  return (
    isString(value['tag'], 80) &&
    isString(value['text'], 2_000) &&
    (value['textFingerprint'] === undefined || isString(value['textFingerprint'], 40)) &&
    (value['anchor'] === undefined || isString(value['anchor'], 240)) &&
    (value['accessibleName'] === undefined || isString(value['accessibleName'], 200)) &&
    Array.isArray(classes) &&
    classes.length <= 64 &&
    classes.every((item) => isString(item, 200))
  )
}

export function isWidgetState(value: unknown): value is WidgetState {
  if (value === null) return true
  if (!isRecord(value)) return false
  try {
    return JSON.stringify(value).length <= MAX_WIDGET_STATE_LENGTH
  } catch {
    return false
  }
}

export function isCommentInteraction(value: unknown): value is CommentInteraction {
  if (!isRecord(value) || !isWidgetState(value['widgetState'])) return false
  const controls = value['controls']
  return Array.isArray(controls) && controls.length <= MAX_CAPTURED_CONTROLS && controls.every((control) =>
    isRecord(control) &&
    isString(control['groupId'], 120) &&
    isString(control['controlId'], 120) &&
    (control['bindingKey'] === undefined || isString(control['bindingKey'], 1_200)) &&
    isString(control['label'], 200) &&
    (isFiniteNumber(control['value']) || isString(control['value'], 200) || typeof control['value'] === 'boolean') &&
    (control['unit'] === undefined || isString(control['unit'], 24)),
  )
}

function isTweakControl(value: unknown): boolean {
  if (!isRecord(value)) return false
  const kind = value['kind']
  if (!isString(value['id'], 120) || !isString(value['label'], 200)) return false
  if (kind === 'slider') {
    return (
      isFiniteNumber(value['value']) &&
      isFiniteNumber(value['min']) &&
      isFiniteNumber(value['max']) &&
      isFiniteNumber(value['step']) &&
      (value['unit'] === undefined || isString(value['unit'], 24))
    )
  }
  if (kind === 'color') return isString(value['value'], 80)
  if (kind === 'toggle') return typeof value['value'] === 'boolean'
  if (kind === 'select') {
    const options = value['options']
    return (
      isString(value['value'], 200) &&
      Array.isArray(options) &&
      options.length <= 64 &&
      options.every((option) => isRecord(option) && isString(option['label'], 200) && isString(option['value'], 200))
    )
  }
  return false
}

/**
 * Validate one message from the frame.
 * @param value - structured-clone value received on the model side.
 * @returns whether the value is a protocol message with bounded fields.
 */
export function isFrameMessage(value: unknown): value is FrameMessage {
  if (!isRecord(value) || value['v'] !== PROTOCOL_VERSION) return false
  switch (value['type']) {
    case 'hello':
      return true
    case 'ready': {
      const capabilities = value['capabilities']
      return (
        isRecord(capabilities) &&
        typeof capabilities['tweaks'] === 'boolean' &&
        typeof capabilities['carousel'] === 'boolean'
      )
    }
    case 'pick':
      return (
        isString(value['selector']) &&
        isSnapshot(value['snapshot']) &&
        isRect(value['rect']) &&
        (value['variant'] === undefined || isString(value['variant'], 200)) &&
        (value['interaction'] === undefined || isCommentInteraction(value['interaction']))
      )
    case 'escape':
      return true
    case 'tweaks': {
      const groups = value['groups']
      return (
        Array.isArray(groups) &&
        groups.length <= 32 &&
        groups.every(
          (group) =>
            isRecord(group) &&
            isString(group['id'], 120) &&
            isString(group['label'], 200) &&
            typeof group['visible'] === 'boolean' &&
            Array.isArray(group['controls']) &&
            group['controls'].length <= 24 &&
            group['controls'].every(isTweakControl),
        )
      )
    }
    case 'variant': {
      const variant = value['variant']
      return (
        isRecord(variant) &&
        Number.isInteger(variant['count']) &&
        Number.isInteger(variant['index']) &&
        isString(variant['name'], 200)
      )
    }
    case 'relative-assets': {
      const samples = value['samples']
      return (
        Number.isInteger(value['count']) &&
        Array.isArray(samples) &&
        samples.length <= 8 &&
        samples.every((sample) => isString(sample, 300))
      )
    }
    case 'error':
      return isString(value['message'], 4_000)
    case 'follow-up':
      return isString(value['prompt'], 20_000)
    case 'open-external':
      return isString(value['href'], 2_000)
    case 'widget-state':
      return isWidgetState(value['state'])
    case 'resolved': {
      const results = value['results']
      return (
        Array.isArray(results) &&
        results.length <= MAX_ARRAY &&
        results.every(
          (result) =>
            isRecord(result) &&
            isString(result['id'], 200) &&
            typeof result['ok'] === 'boolean' &&
            (result['rect'] === undefined || isRect(result['rect'])),
        )
      )
    }
    default:
      return false
  }
}

/**
 * Validate one message from the host before the frame acts on it.
 * @param value - structured-clone value received on the frame side.
 * @returns whether the value is a protocol message with bounded fields.
 */
export function isHostMessage(value: unknown): value is HostMessage {
  if (!isRecord(value) || value['v'] !== PROTOCOL_VERSION) return false
  switch (value['type']) {
    case 'mode':
      return value['mode'] === 'browse' || value['mode'] === 'annotate'
    case 'theme':
      return value['scheme'] === 'light' || value['scheme'] === 'dark'
    case 'comments': {
      const comments = value['comments']
      return (
        Array.isArray(comments) &&
        comments.length <= MAX_ARRAY &&
        comments.every(isPinTarget)
      )
    }
    case 'scroll-to':
      return isString(value['id'], 200) && (value['interaction'] === undefined || isCommentInteraction(value['interaction']))
    case 'return-to-preview':
      return true
    case 'flash':
      return isString(value['selector'], 4_000)
    case 'tweak-set': {
      const field = value['value']
      return (
        isString(value['groupId'], 120) &&
        isString(value['controlId'], 120) &&
        (typeof field === 'number' || typeof field === 'string' || typeof field === 'boolean')
      )
    }
    case 'tweak-reset':
      return isString(value['groupId'], 120)
    case 'language':
      return value['language'] === 'zh' || value['language'] === 'en'
    default:
      return false
  }
}

/**
 * Validate the init envelope that carries the MessagePort.
 * @param value - window message payload.
 * @returns whether it is an init message.
 */
export function isInitMessage(value: unknown): value is InitMessage {
  if (!isRecord(value) || value['v'] !== PROTOCOL_VERSION || value['type'] !== 'init') return false
  return (
    (value['scheme'] === 'light' || value['scheme'] === 'dark') &&
    (value['language'] === 'zh' || value['language'] === 'en') &&
    (value['mode'] === 'browse' || value['mode'] === 'annotate') &&
    Array.isArray(value['comments']) &&
    value['comments'].length <= MAX_ARRAY &&
    value['comments'].every(isPinTarget)
  )
}
