/**
 * In-frame overlay for hover outlines, annotation pins and locate flashes.
 *
 * The overlay host is a `pointer-events: none` fixed layer inside a shadow
 * root, so design CSS can neither style it nor intercept its parts. It is
 * appended to the document element as soon as the bridge runs; every position
 * is a viewport rectangle read from the live DOM.
 */
import type { Rect } from '../../shared/types.ts'

const STYLE = `
  :host { all: initial; }
  .outline {
    position: absolute; box-sizing: border-box; border-radius: 2px;
    border: 1.5px solid #5b8def; background: rgba(91, 141, 239, 0.12);
    pointer-events: none; display: none;
  }
  .outline[data-mode="flash"] { border-color: #e05d5d; background: rgba(224, 93, 93, 0.15); }
  .label {
    position: absolute; max-width: 280px; overflow: hidden; text-overflow: ellipsis;
    white-space: nowrap; padding: 2px 6px; border-radius: 4px;
    background: #111318; color: #f4f5f7; font: 11px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
    pointer-events: none; display: none;
  }
  .pins { position: absolute; inset: 0; pointer-events: none; }
  .pin {
    position: absolute; width: 20px; height: 20px; border-radius: 999px;
    background: #7c3aed; color: #fff; font: 600 11px/20px system-ui, sans-serif;
    text-align: center; transform: translate(-50%, -50%);
    box-shadow: 0 0 0 2px rgba(255,255,255,.85), 0 2px 6px rgba(0,0,0,.35);
  }
  .pin[data-stale="true"] { background: #8b8f98; }
`

export interface PinItem {
  readonly id: string
  readonly index: number
  readonly rect: Rect
}

export interface Overlay {
  outline(rect: Rect | null, label?: string): void
  flash(rect: Rect): void
  pins(items: readonly PinItem[]): void
  destroy(): void
}

function place(element: HTMLElement, rect: Rect): void {
  element.style.left = `${rect.x}px`
  element.style.top = `${rect.y}px`
  element.style.width = `${rect.w}px`
  element.style.height = `${rect.h}px`
}

/**
 * Create the overlay layer.
 * @returns the overlay handle used by the bridge modules.
 */
export function createOverlay(): Overlay {
  const host = document.createElement('div')
  host.setAttribute('data-dsh-design-overlay', '')
  host.style.cssText =
    'all:initial;position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483647;pointer-events:none;contain:layout style;'
  const shadow = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = STYLE
  const outline = document.createElement('div')
  outline.className = 'outline'
  const label = document.createElement('div')
  label.className = 'label'
  const pins = document.createElement('div')
  pins.className = 'pins'
  shadow.append(style, outline, label, pins)
  document.documentElement.appendChild(host)

  let flashTimer = 0
  const pinElements = new Map<string, HTMLDivElement>()

  return {
    outline(rect, text) {
      if (!rect) {
        outline.style.display = 'none'
        label.style.display = 'none'
        return
      }
      place(outline, rect)
      outline.style.display = 'block'
      outline.dataset['mode'] = 'hover'
      if (text) {
        label.textContent = text
        label.style.display = 'block'
        const top = rect.y > 26 ? rect.y - 22 : rect.y + rect.h + 4
        label.style.left = `${Math.max(0, rect.x)}px`
        label.style.top = `${top}px`
      } else {
        label.style.display = 'none'
      }
    },
    flash(rect) {
      place(outline, rect)
      outline.style.display = 'block'
      outline.dataset['mode'] = 'flash'
      window.clearTimeout(flashTimer)
      flashTimer = window.setTimeout(() => {
        outline.style.display = 'none'
      }, 1400)
    },
    pins(items) {
      const live = new Set(items.map((item) => item.id))
      for (const [id, element] of pinElements) {
        if (!live.has(id)) {
          element.remove()
          pinElements.delete(id)
        }
      }
      for (const item of items) {
        let element = pinElements.get(item.id)
        if (!element) {
          element = document.createElement('div')
          element.className = 'pin'
          pins.appendChild(element)
          pinElements.set(item.id, element)
        }
        element.textContent = String(item.index)
        element.style.display = 'block'
        element.style.left = `${item.rect.x + item.rect.w - 6}px`
        element.style.top = `${item.rect.y + 6}px`
        element.dataset['stale'] = 'false'
      }
    },
    destroy() {
      window.clearTimeout(flashTimer)
      host.remove()
    },
  }
}
