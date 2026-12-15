/**
 * `.viz-carousel` support.
 *
 * A design declares one compact carousel and the runtime supplies the
 * navigation: previous/next buttons, a counter and a named picker, all drawn in
 * a shadow root at the bottom center. Switching only toggles `hidden`, so each
 * variant keeps its DOM and local state.
 */
import type { PostFrame } from '../../shared/protocol.ts'
import type { Language, VariantState } from '../../shared/types.ts'
import { bridgeLabels } from './labels.ts'

const STYLE = `
  :host { all: initial; }
  .bar {
    position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%);
    display: flex; align-items: center; gap: 6px; padding: 5px 6px;
    background: rgba(17, 19, 24, 0.88); color: #f4f5f7; border-radius: 999px;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.28); backdrop-filter: blur(8px);
    font: 12px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
    pointer-events: auto; user-select: none;
  }
  button {
    all: unset; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center;
    width: 24px; height: 24px; border-radius: 999px; cursor: pointer; color: inherit;
    background: rgba(255, 255, 255, 0.12);
  }
  button:hover { background: rgba(255, 255, 255, 0.22); }
  button:disabled { opacity: 0.35; cursor: default; }
  .count { min-width: 34px; text-align: center; font-variant-numeric: tabular-nums; opacity: 0.9; }
  select {
    all: unset; box-sizing: border-box; cursor: pointer; color: inherit; padding: 2px 6px;
    border-radius: 999px; background: rgba(255, 255, 255, 0.12); font: inherit; max-width: 160px;
  }
  option { color: #111318; }
`

export interface Carousel {
  state(): VariantState | null
  select(name: string): boolean
  setLanguage(language: Language): void
  destroy(): void
}

function findCarousel(): { root: Element; variants: HTMLElement[] } | null {
  const root = document.querySelector('.viz-carousel')
  if (!root) return null
  const variants = Array.from(root.children).filter(
    (child): child is HTMLElement => child instanceof HTMLElement && child.hasAttribute('data-variant'),
  )
  return variants.length >= 2 ? { root, variants } : null
}

/**
 * Initialize the carousel controls when the design declares one.
 * @param post - frame-to-host sender.
 * @returns the carousel handle, or null when the design has no variants.
 */
export function setupCarousel(post: PostFrame, language: Language, onChange?: () => void): Carousel | null {
  const found = findCarousel()
  if (!found) return null
  const { root, variants } = found
  let index = Math.max(
    0,
    variants.findIndex((variant) => !variant.hidden),
  )

  const host = document.createElement('div')
  host.setAttribute('data-dsh-design-carousel', '')
  const shadow = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = STYLE
  const bar = document.createElement('div')
  bar.className = 'bar'
  bar.setAttribute('role', 'group')
  bar.setAttribute('aria-label', root.getAttribute('aria-label') ?? 'Design variants')
  const previousOverride = root.getAttribute('data-previous-label')
  const nextOverride = root.getAttribute('data-next-label')
  const rootLabel = root.getAttribute('aria-label')
  const previous = document.createElement('button')
  previous.type = 'button'
  previous.textContent = '‹'
  const next = document.createElement('button')
  next.type = 'button'
  next.textContent = '›'
  const count = document.createElement('span')
  count.className = 'count'
  const picker = document.createElement('select')
  for (const [position, variant] of variants.entries()) {
    const option = document.createElement('option')
    option.value = String(position)
    option.textContent = variant.getAttribute('data-variant') ?? `Variant ${position + 1}`
    picker.appendChild(option)
  }
  const applyLabels = (nextLanguage: Language): void => {
    const labels = bridgeLabels(nextLanguage)
    previous.setAttribute('aria-label', previousOverride ?? labels.previous)
    next.setAttribute('aria-label', nextOverride ?? labels.next)
    picker.setAttribute('aria-label', labels.variants)
    bar.setAttribute('aria-label', rootLabel ?? labels.designVariants)
  }
  applyLabels(language)
  bar.append(previous, count, picker, next)
  shadow.append(style, bar)
  document.documentElement.appendChild(host)

  const name = (position: number): string => variants[position]?.getAttribute('data-variant') ?? `Variant ${position + 1}`
  const names = (): string[] => variants.map((_, position) => name(position))

  const render = (): void => {
    variants.forEach((variant, position) => {
      variant.hidden = position !== index
    })
    count.textContent = `${index + 1} / ${variants.length}`
    picker.value = String(index)
    previous.disabled = index === 0
    next.disabled = index === variants.length - 1
  }

  const announce = (): void => {
    post({ v: 1, type: 'variant', variant: { count: variants.length, index, name: name(index), names: names() } })
  }

  const go = (nextIndex: number): void => {
    index = Math.min(variants.length - 1, Math.max(0, nextIndex))
    render()
    announce()
    onChange?.()
  }

  previous.addEventListener('click', () => go(index - 1))
  next.addEventListener('click', () => go(index + 1))
  picker.addEventListener('change', () => go(Number(picker.value)))

  render()
  announce()

  return {
    state: () => ({ count: variants.length, index, name: name(index), names: names() }),
    select(target) {
      const position = variants.findIndex((_, number) => name(number) === target)
      if (position < 0) return false
      if (position !== index) go(position)
      return true
    },
    setLanguage: applyLabels,
    destroy() {
      host.remove()
      variants.forEach((variant) => {
        variant.hidden = false
      })
    },
  }
}
