/**
 * Theme synchronization inside the sandboxed document.
 *
 * The application theme reaches a framed design through three channels:
 * `color-scheme` (which drives `light-dark()` and form controls), the
 * `data-dsh-theme` attribute, and a patched `matchMedia`. CSS media queries
 * cannot be overridden by any host, so a design that writes its dark theme as
 * `@media (prefers-color-scheme)` still follows the operating system.
 */
import type { ColorScheme } from '../../shared/types.ts'

/** A minimal MediaQueryList whose `matches` follows the injected scheme. */
class SchemeQuery extends EventTarget {
  onchange: ((this: MediaQueryList, event: MediaQueryListEvent) => unknown) | null = null
  private lastMatches: boolean

  constructor(
    readonly media: string,
    private readonly wantsDark: boolean,
    private readonly readScheme: () => ColorScheme,
  ) {
    super()
    this.lastMatches = this.compute()
  }

  get matches(): boolean {
    return this.compute()
  }

  private compute(): boolean {
    return this.readScheme() === (this.wantsDark ? 'dark' : 'light')
  }

  addListener(callback: ((event: MediaQueryListEvent) => unknown) | null): void {
    if (callback) this.addEventListener('change', callback as EventListener)
  }

  removeListener(callback: ((event: MediaQueryListEvent) => unknown) | null): void {
    if (callback) this.removeEventListener('change', callback as EventListener)
  }

  /** Re-evaluate and notify only when the answer flipped. */
  refresh(): void {
    const next = this.compute()
    if (next === this.lastMatches) return
    this.lastMatches = next
    const event = new Event('change') as MediaQueryListEvent
    this.dispatchEvent(event)
    this.onchange?.call(this as unknown as MediaQueryList, event)
  }
}

let scheme: ColorScheme = 'light'
const queries = new Set<SchemeQuery>()
let schemeStyle: HTMLStyleElement | null = null
const nativeMatchMedia = window.matchMedia.bind(window)

/**
 * Replace `matchMedia` for color-scheme queries only; every other query is the
 * native implementation. Runs before any design script because the bridge is
 * the first script in the document.
 */
export function installSchemeQueries(readScheme: () => ColorScheme): void {
  window.matchMedia = ((query: string) => {
    const wantsDark = /prefers-color-scheme\s*:\s*dark/i.test(query)
    const wantsLight = /prefers-color-scheme\s*:\s*light/i.test(query)
    if (!wantsDark && !wantsLight) return nativeMatchMedia(query)
    const mediaQuery = new SchemeQuery(query, wantsDark, readScheme)
    queries.add(mediaQuery)
    return mediaQuery as unknown as MediaQueryList
  }) as typeof window.matchMedia
}

/**
 * Force the used color scheme on every element. `light-dark()` resolves
 * against the used scheme, so without this an authored
 * `color-scheme: light dark` would follow the operating system instead of the
 * application theme. The preview is a controlled surface: the app theme wins.
 */
function forceColorScheme(next: ColorScheme): void {
  if (!schemeStyle) {
    schemeStyle = document.createElement('style')
    schemeStyle.setAttribute('data-dsh-design-scheme', '')
    ;(document.head ?? document.documentElement).appendChild(schemeStyle)
  }
  schemeStyle.textContent = `:root, :root * { color-scheme: ${next} !important; }`
}

/** Apply one scheme to the document and every patched query. */
export function applyScheme(next: ColorScheme): void {
  scheme = next
  const root = document.documentElement
  root.style.colorScheme = next
  root.setAttribute('data-dsh-theme', next)
  forceColorScheme(next)
  for (const query of queries) query.refresh()
  window.dispatchEvent(new CustomEvent('dsh-design-theme', { detail: { scheme: next } }))
}

/** The scheme currently applied. */
export function currentScheme(): ColorScheme {
  return scheme
}
