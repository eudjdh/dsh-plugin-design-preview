/**
 * Stable element identity for annotations.
 *
 * A selector is only useful if it survives a file edit, so it is built from
 * the most stable anchor available (#id, a test id, a unique class, then a
 * structural path) and validated for uniqueness before it is accepted.
 */
import type { ElementSnapshot } from '../../shared/types.ts'
import { revisionOf } from '../../shared/address.ts'

const TEXT_PREVIEW_LENGTH = 80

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

export function stableSelector(element: Element): string | undefined {
  const id = element.getAttribute('id')
  const idSelector = id ? `[id="${id.replace(/["\\]/g, '\\$&')}"]` : undefined
  if (idSelector && idSelector.length <= 240 && unique(idSelector)) return idSelector
  const testId = testIdSelector(element)
  if (testId && testId.length <= 240 && unique(testId)) return testId
  return undefined
}

function fingerprint(text: string): string {
  return `${text.length}:${revisionOf(text)}`
}

function cleanText(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim()
}

function accessibleNameOf(element: Element): string {
  const labelledBy = element.getAttribute('aria-labelledby')?.trim().split(/\s+/) ?? []
  const references = cleanText(labelledBy.map((id) => element.ownerDocument.getElementById(id)?.textContent ?? '').join(' '))
  const label = 'labels' in element ? Array.from(element.labels as NodeListOf<HTMLLabelElement> ?? [])
    .map((item) => cleanText(item.textContent)).join(' ') : ''
  return references || cleanText(element.getAttribute('aria-label')) || label ||
    cleanText(element.getAttribute('alt')) || cleanText(element.getAttribute('title'))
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
  const text = cleanText(element.textContent)
  const anchor = stableSelector(element)
  const accessibleName = accessibleNameOf(element)
  return {
    tag: element.tagName.toLowerCase(),
    text: text.slice(0, TEXT_PREVIEW_LENGTH),
    ...(text.length > TEXT_PREVIEW_LENGTH ? { textFingerprint: fingerprint(text) } : {}),
    ...(anchor ? { anchor } : {}),
    ...(accessibleName.length > 0 && accessibleName.length <= 200 ? { accessibleName } : {}),
    classes: Array.from(element.classList).slice(0, 12),
    styles,
  }
}

/**
 * Resolve a stable anchor or a unique identity match in the current view.
 * @param selector - stored selector.
 * @param snapshot - facts captured at pick time.
 * @returns the element, or undefined when the design no longer matches.
 */
export function resolveElement(selector: string, snapshot?: ElementSnapshot): Element | undefined {
  const findUnique = (value: string): Element | undefined => {
    try {
      const matches = document.querySelectorAll(value)
      return matches.length === 1 ? matches[0] : undefined
    } catch {
      return undefined
    }
  }
  const direct = findUnique(selector)
  if (!snapshot) return direct
  const sameTag = (element: Element | undefined): element is Element =>
    element?.tagName.toLowerCase() === snapshot.tag
  const anchored = snapshot.anchor ? findUnique(snapshot.anchor) : undefined
  if (sameTag(anchored)) return anchored
  if (sameTag(direct) && !snapshot.anchor) {
    const legacyAnchor = stableSelector(direct)
    const id = direct.getAttribute('id')
    if (legacyAnchor && (selector === legacyAnchor || (id && selector === `#${escapeIdent(id)}`))) return direct
  }

  const candidates = Array.from(document.getElementsByTagName(snapshot.tag))
    .filter((candidate) => !candidate.closest('[data-variant][hidden]'))
  if (snapshot.accessibleName || snapshot.text) {
    const legacySummary = !snapshot.textFingerprint && snapshot.text.length === TEXT_PREVIEW_LENGTH
    const matches = candidates.filter((candidate) => {
      if (snapshot.accessibleName) return accessibleNameOf(candidate) === snapshot.accessibleName
      const text = cleanText(candidate.textContent)
      if (snapshot.textFingerprint) {
        return text.startsWith(snapshot.text) && fingerprint(text) === snapshot.textFingerprint
      }
      return legacySummary ? text.startsWith(snapshot.text) : text === snapshot.text
    })
    if (legacySummary && !snapshot.accessibleName) return matches.length === 1 && matches[0] === direct ? direct : undefined
    if (matches.length === 1) return matches[0]
    if (snapshot.classes.length > 0) {
      const byClass = matches.filter((candidate) => snapshot.classes.every((name) => candidate.classList.contains(name)))
      if (byClass.length === 1) return byClass[0]
    }
    return undefined
  }
  if (!sameTag(direct) || snapshot.classes.length === 0) return undefined
  const byClass = candidates.filter((candidate) => snapshot.classes.every((name) => candidate.classList.contains(name)))
  return byClass.length === 1 && byClass[0] === direct ? direct : undefined
}

/** The viewport rectangle of one element. */
export function rectOf(element: Element): { x: number; y: number; w: number; h: number } {
  const rect = element.getBoundingClientRect()
  return { x: rect.x, y: rect.y, w: rect.width, h: rect.height }
}
