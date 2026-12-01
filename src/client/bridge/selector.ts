/**
 * Stable element identity for annotations.
 *
 * A selector is only useful if it survives a file edit, so it is built from
 * the most stable anchor available (#id, a test id, a unique class, then a
 * structural path) and validated for uniqueness before it is accepted.
 */
import type { ElementSnapshot } from '../../shared/types.ts'

const STYLE_KEYS = [
  'display',
  'position',
  'width',
  'height',
  'padding',
  'margin',
  'font-size',
  'font-weight',
  'line-height',
  'color',
  'background-color',
  'border',
  'border-radius',
  'gap',
  'flex-direction',
] as const

function unique(selector: string): boolean {
  try {
    return document.querySelectorAll(selector).length === 1
  } catch {
    return false
  }
}

function escapeIdent(value: string): string {
  try {
    return CSS.escape(value)
  } catch {
    return value.replace(/[^a-zA-Z0-9_-]/g, (character) => `\\${character}`)
  }
}

function classSelector(element: Element): string | undefined {
  const classes = Array.from(element.classList).filter((name) => /^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(name))
  if (classes.length === 0) return undefined
  const tag = element.tagName.toLowerCase()
  const whole = `.${classes.map(escapeIdent).join('.')}`
  if (unique(whole)) return whole
  const tagged = `${tag}${whole}`
  return unique(tagged) ? tagged : undefined
}

function testIdSelector(element: Element): string | undefined {
  for (const attribute of ['data-testid', 'data-test-id', 'data-test']) {
    const value = element.getAttribute(attribute)
    if (value) return `[${attribute}="${value.replace(/["\\]/g, '\\$&')}"]`
  }
  return undefined
}

function segment(element: Element): string {
  const tag = element.tagName.toLowerCase()
  const parent = element.parentElement
  if (!parent) return tag
  const sameTag = Array.from(parent.children).filter((child) => child.tagName === element.tagName)
  if (sameTag.length <= 1) return tag
  return `${tag}:nth-of-type(${sameTag.indexOf(element) + 1})`
}

/**
 * Build the most stable unique selector for an element.
 * @param element - target element.
 * @returns a selector that resolves to this element when possible.
 */
export function selectorFor(element: Element): string {
  const id = element.getAttribute('id')
  if (id && /^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(id)) {
    const candidate = `#${escapeIdent(id)}`
    if (unique(candidate)) return candidate
  }
  const testId = testIdSelector(element)
  if (testId && unique(testId)) return testId
  const byClass = classSelector(element)
  if (byClass) return byClass

  const parts: string[] = []
  let current: Element | null = element
  while (current && current !== document.body && current !== document.documentElement) {
    const anchored = current.getAttribute('id')
    if (anchored && /^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(anchored)) {
      const candidate = `#${escapeIdent(anchored)}`
      if (unique(candidate)) {
        parts.unshift(candidate)
        break
      }
    }
    const testIdOfCurrent = testIdSelector(current)
    if (testIdOfCurrent && unique(testIdOfCurrent)) {
      parts.unshift(testIdOfCurrent)
      break
    }
    parts.unshift(segment(current))
    current = current.parentElement
  }
  const path = parts.join(' > ')
  if (path.length > 0 && unique(path)) return path
  return parts.length > 0 ? `body > ${path}` : 'body'
}

/** A compact, human-readable description of one element. */
export function snapshotFor(element: Element): ElementSnapshot {
  const computed = window.getComputedStyle(element)
  const styles: Record<string, string> = {}
  for (const key of STYLE_KEYS) {
    const value = computed.getPropertyValue(key).trim()
    if (value.length > 0) styles[key] = value.length > 120 ? `${value.slice(0, 117)}…` : value
  }
  const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80)
  return {
    tag: element.tagName.toLowerCase(),
    text,
    classes: Array.from(element.classList).slice(0, 12),
    styles,
  }
}

/**
 * Resolve one stored selector, falling back to a text match of the same tag.
 * @param selector - stored selector.
 * @param snapshot - facts captured at pick time.
 * @returns the element, or undefined when the design no longer matches.
 */
export function resolveElement(selector: string, snapshot?: ElementSnapshot): Element | undefined {
  try {
    const found = document.querySelector(selector)
    if (found) return found
  } catch {
    // fall through to the snapshot heuristic
  }
  if (!snapshot) return undefined
  const candidates = Array.from(document.getElementsByTagName(snapshot.tag))
  return candidates.find((candidate) => (candidate.textContent ?? '').replace(/\s+/g, ' ').trim().startsWith(snapshot.text))
}

/** The viewport rectangle of one element. */
export function rectOf(element: Element): { x: number; y: number; w: number; h: number } {
  const rect = element.getBoundingClientRect()
  return { x: rect.x, y: rect.y, w: rect.width, h: rect.height }
}
