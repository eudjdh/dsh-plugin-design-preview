/**
 * Comment pins and selector re-anchoring.
 *
 * The host stores comments; the frame owns geometry. Every time comments
 * change, or the document scrolls, the frame resolves each stored selector,
 * redraws pins and reports which comments still match.
 */
import type { PinTarget, PostFrame } from '../../shared/protocol.ts'
import type { Rect } from '../../shared/types.ts'
import type { Overlay } from './overlay.ts'
import { rectOf, resolveElement } from './selector.ts'

export interface Pins {
  set(comments: readonly PinTarget[]): void
  /** Reposition after scroll, resize or a variant switch. */
  refresh(): void
  destroy(): void
}

export interface PinOptions {
  /** Active screen id, when the design declares screens. */
  readonly screenOf?: () => string | undefined
  /** Whether a screen id is still declared (comments on removed screens resolve). */
  readonly hasScreen?: (id: string) => boolean
}

/**
 * Create the pin controller.
 * @param overlay - overlay that draws the pins.
 * @param post - frame-to-host sender.
 * @param variantOf - name of the currently visible carousel variant.
 * @param options - active-screen hooks so comments on other artboards stay valid.
 * @returns the controller.
 */
export function createPins(
  overlay: Overlay,
  post: PostFrame,
  variantOf: () => string | undefined,
  options: PinOptions = {},
): Pins {
  let comments: readonly PinTarget[] = []
  const positions = new Map<string, Rect>()
  let frame = 0

  const draw = (): void => {
    const items: { id: string; index: number; rect: Rect }[] = []
    const results: { id: string; ok: boolean; rect?: Rect }[] = []
    const variant = variantOf()
    const screen = options.screenOf?.()
    comments.forEach((comment, index) => {
      if (comment.variant !== undefined && comment.variant !== variant) return
      // A comment written on another artboard is neither visible nor stale.
      if (comment.screen !== undefined && screen !== undefined && comment.screen !== screen) {
        if (options.hasScreen?.(comment.screen) === true) return
      }
      const element = resolveElement(comment.selector, comment.snapshot)
      if (!element) {
        results.push({ id: comment.id, ok: false })
        positions.delete(comment.id)
        return
      }
      const rect = rectOf(element)
      if (rect.w === 0 && rect.h === 0) {
        // A zero-sized box usually means the element sits in a hidden carousel variant.
        results.push({ id: comment.id, ok: true })
        return
      }
      positions.set(comment.id, rect)
      items.push({ id: comment.id, index: index + 1, rect })
      results.push({ id: comment.id, ok: true, rect })
    })
    overlay.pins(items)
    post({ v: 1, type: 'resolved', results })
  }

  const refresh = (): void => {
    window.cancelAnimationFrame(frame)
    frame = window.requestAnimationFrame(draw)
  }

  const onScroll = (): void => refresh()
  window.addEventListener('scroll', onScroll, { capture: true, passive: true })
  window.addEventListener('resize', onScroll, { passive: true })

  return {
    set(next) {
      comments = next
      refresh()
    },
    refresh,
    destroy() {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
      window.cancelAnimationFrame(frame)
      overlay.pins([])
    },
  }
}
