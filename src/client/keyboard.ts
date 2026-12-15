/**
 * Keyboard shortcuts for the review surface.
 *
 * Shortcuts are single, unmodified keys so they never steal browser or OS
 * chords. They are ignored while the user types in a field or edits rich text,
 * and the handler is only attached while the design preview surface is open.
 */

export type ShortcutAction =
  | 'toggle-review'
  | 'comments'
  | 'versions'
  | 'notes'
  | 'tool:point'
  | 'tool:box'
  | 'tool:arrow'
  | 'tool:freehand'
  | 'screenshot'
  | 'escape'

export interface ShortcutInput {
  readonly key: string
  readonly ctrlKey?: boolean
  readonly metaKey?: boolean
  readonly altKey?: boolean
  readonly repeat?: boolean
  readonly target?: unknown
}

const SHORTCUTS: Readonly<Record<string, ShortcutAction>> = {
  r: 'toggle-review',
  c: 'comments',
  v: 'versions',
  n: 'notes',
  p: 'tool:point',
  b: 'tool:box',
  a: 'tool:arrow',
  f: 'tool:freehand',
  s: 'screenshot',
}

function isTypingTarget(target: unknown): boolean {
  if (typeof target !== 'object' || target === null) return false
  const element = target as { tagName?: unknown; isContentEditable?: unknown; getAttribute?: (name: string) => string | null }
  const tag = typeof element.tagName === 'string' ? element.tagName.toUpperCase() : ''
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (element.isContentEditable === true) return true
  if (typeof element.getAttribute === 'function') {
    const editable = element.getAttribute('contenteditable')
    if (editable !== null && editable !== 'false') return true
  }
  return false
}

/**
 * Map a keydown event-like object to a review action, or null when the event
 * should be ignored (typing, modifiers, auto-repeat or an unbound key).
 */
export function shortcutAction(input: ShortcutInput): ShortcutAction | null {
  if (input.ctrlKey === true || input.metaKey === true || input.altKey === true) return null
  if (input.repeat === true) return null
  const typing = isTypingTarget(input.target)
  if (input.key === 'Escape') return typing ? null : 'escape'
  if (input.key === '?' || input.key === '/') return null
  if (input.key.length !== 1) return null
  if (typing) return null
  return SHORTCUTS[input.key.toLowerCase()] ?? null
}

/** Human-readable shortcut hints for tooltips and the help row. */
export const SHORTCUT_HINTS = {
  review: 'R',
  comments: 'C',
  versions: 'V',
  notes: 'N',
  point: 'P',
  box: 'B',
  arrow: 'A',
  freehand: 'F',
  screenshot: 'S',
} as const
