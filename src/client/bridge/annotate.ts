/**
 * Annotation mode inside the frame.
 *
 * The overlay never covers the document: listeners run at window capture so
 * the design keeps scrolling, and hover hit-testing uses `elementFromPoint`.
 * Only while annotation mode is on do we consume the pointer events that would
 * otherwise activate the design's own controls.
 */
import type { PostFrame } from '../../shared/protocol.ts'
import type { AnnotateMode } from '../../shared/types.ts'
import type { Overlay } from './overlay.ts'
import { rectOf, selectorFor, snapshotFor } from './selector.ts'

export interface AnnotateOptions {
  readonly overlay: Overlay
  readonly post: PostFrame
}

export interface Annotate {
  setMode(mode: AnnotateMode): void
  mode(): AnnotateMode
  destroy(): void
}

function isOwnUi(element: Element | null): boolean {
  if (!element) return true
  return element.closest('[data-dsh-design-overlay], [data-dsh-design-carousel]') !== null
}

function describe(element: Element): string {
  const tag = element.tagName.toLowerCase()
  const id = element.getAttribute('id')
  const classes = Array.from(element.classList).slice(0, 2)
  return `${tag}${id ? `#${id}` : ''}${classes.length > 0 ? `.${classes.join('.')}` : ''}`
}

/**
 * Install annotation listeners.
 * @param options - overlay and frame sender.
 * @returns the mode controller.
 */
export function createAnnotation({ overlay, post }: AnnotateOptions): Annotate {
  let active: AnnotateMode = 'browse'
  let hoverFrame = 0
  let lastTarget: Element | null = null

  const setMode = (mode: AnnotateMode): void => {
    active = mode
    lastTarget = null
    window.cancelAnimationFrame(hoverFrame)
    overlay.outline(null)
    document.documentElement.style.cursor = mode === 'annotate' ? 'crosshair' : ''
  }

  const hit = (clientX: number, clientY: number): Element | null => {
    const element = document.elementFromPoint(clientX, clientY)
    return isOwnUi(element) ? null : element
  }

  const onPointerMove = (event: PointerEvent): void => {
    if (active !== 'annotate') return
    const target = hit(event.clientX, event.clientY)
    if (target === lastTarget) return
    lastTarget = target
    window.cancelAnimationFrame(hoverFrame)
    hoverFrame = window.requestAnimationFrame(() => {
      if (!target) {
        overlay.outline(null)
        return
      }
      overlay.outline(rectOf(target), describe(target))
    })
  }

  const onPointerDown = (event: PointerEvent): void => {
    if (active !== 'annotate') return
    const target = hit(event.clientX, event.clientY)
    if (!target) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  const onClick = (event: MouseEvent): void => {
    if (active !== 'annotate') return
    const target = hit(event.clientX, event.clientY)
    if (!target) return
    event.preventDefault()
    event.stopImmediatePropagation()
    const rect = rectOf(target)
    overlay.flash(rect)
    post({
      v: 1,
      type: 'pick',
      selector: selectorFor(target),
      snapshot: snapshotFor(target),
      rect,
    })
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    if (active !== 'annotate' || event.key !== 'Escape') return
    event.preventDefault()
    event.stopImmediatePropagation()
    setMode('browse')
    post({ v: 1, type: 'escape' })
  }

  const onScroll = (): void => {
    lastTarget = null
    overlay.outline(null)
  }

  window.addEventListener('pointermove', onPointerMove, { capture: true, passive: true })
  window.addEventListener('pointerdown', onPointerDown, true)
  window.addEventListener('click', onClick, true)
  window.addEventListener('keydown', onKeyDown, true)
  window.addEventListener('scroll', onScroll, { capture: true, passive: true })
  window.addEventListener('resize', onScroll, { passive: true })

  return {
    setMode,
    mode: () => active,
    destroy() {
      window.removeEventListener('pointermove', onPointerMove, true)
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('click', onClick, true)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
      window.cancelAnimationFrame(hoverFrame)
    },
  }
}
