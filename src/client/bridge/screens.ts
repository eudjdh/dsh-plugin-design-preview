/**
 * Multi-screen / artboard support and click-through prototypes.
 *
 * A design declares screens with `data-dp-screen="<id>"` (plus an optional
 * `data-dp-screen-label`). The layout comes from `data-dp-screens` on any
 * ancestor/root:
 * - `switch` (default): one screen is visible; inactive screens get `hidden`.
 * - `scroll`: every artboard stays laid out and the active one is scrolled
 *   into view (a stacked artboard canvas).
 *
 * Prototype links (`data-dp-goto="<id>"` or `a[href="#<id>"]`) are intercepted
 * only in browse/interaction mode: annotation mode consumes the click first so
 * a reviewer can pin a link without navigating. A captured click never stops
 * the design's own listeners, and `dsh-design-screen` tells the design which
 * screen became active.
 */
import type { PostFrame } from '../../shared/protocol.ts'
import type { AnnotateMode, DesignScreen, ScreensLayout, ScreensState } from '../../shared/types.ts'

export const SCREEN_CHANGE_EVENT = 'dsh-design-screen'
export const SCREEN_REQUEST_EVENT = 'dsh-design-screen-request'

const MAX_SCREENS = 64
const MAX_HISTORY = 64
const MAX_ID_LENGTH = 120
const MAX_LABEL_LENGTH = 200
const BACK_TARGET = '__back'

export type ScreenShowSource =
  | 'init'
  | 'goto'
  | 'hash'
  | 'host'
  | 'back'
  | 'request'
  | 'locate'
  | 'variant'
  | 'restore'
  | 'refresh'

export interface ScreensOptions {
  readonly post: PostFrame
  /** Current annotation mode; prototype clicks are ignored while annotating. */
  readonly mode: () => AnnotateMode
  /** Name of the visible carousel variant, when the design has one. */
  readonly variantOf?: () => string | undefined
  /** Switch the carousel to the variant that owns the target screen. */
  readonly selectVariant?: (variant: string) => boolean
  /** Called after the active screen, layout or history changes. */
  readonly onChange?: () => void
}

export interface ScreenShowOptions {
  /** Push onto prototype history (default true); false replaces the current entry. */
  readonly push?: boolean
  readonly source?: ScreenShowSource
}

export interface Screens {
  /** Current screens state, or null when the design declares no screens. */
  state(): ScreensState | null
  /** Whether a screen id is declared. */
  has(id: string): boolean
  /** Show a screen; resolves the variant that owns it first when needed. */
  show(id: string, options?: ScreenShowOptions): boolean
  /** Go back in prototype history; returns false when there is nowhere to go. */
  back(): boolean
  /** Snapshot active/history so a locate operation can be reverted. */
  checkpoint(): () => void
  /** Re-discover screens (DOM changed, variant switched) and repost when moved. */
  refresh(): void
  /** Re-align the active screen after a carousel variant switch. */
  syncVariant(): void
  /** Repost the current state to a newly connected host. */
  announce(): void
  destroy(): void
}

interface ScreenEntry {
  readonly id: string
  readonly label: string
  readonly element: HTMLElement
  readonly variant?: string
}

interface Discovered {
  readonly layout: ScreensLayout
  readonly entries: readonly ScreenEntry[]
}

function cleanText(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim()
}

function truncate(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value
}

function readLayout(): ScreensLayout {
  const holder = document.querySelector('[data-dp-screens]')
  return holder?.getAttribute('data-dp-screens')?.trim().toLowerCase() === 'scroll' ? 'scroll' : 'switch'
}

function variantOfElement(element: Element): string | undefined {
  const holder = element.closest('[data-variant]')
  const name = holder?.getAttribute('data-variant')?.trim()
  return name && name.length > 0 ? name : undefined
}

function labelOf(element: HTMLElement, id: string): string {
  const explicit = cleanText(element.getAttribute('data-dp-screen-label') ?? element.getAttribute('data-dp-screen-title'))
  if (explicit.length > 0) return truncate(explicit, MAX_LABEL_LENGTH)
  const aria = cleanText(element.getAttribute('aria-label'))
  if (aria.length > 0) return truncate(aria, MAX_LABEL_LENGTH)
  const heading = element.querySelector('h1, h2, h3, [data-dp-screen-heading]')
  const headingText = cleanText(heading?.textContent)
  if (headingText.length > 0) return truncate(headingText, MAX_LABEL_LENGTH)
  return truncate(id, MAX_LABEL_LENGTH)
}

function discover(): Discovered | null {
  const elements = Array.from(document.querySelectorAll<HTMLElement>('[data-dp-screen]'))
  if (elements.length === 0) return null
  const entries: ScreenEntry[] = []
  const used = new Set<string>()
  for (const element of elements) {
    if (entries.length >= MAX_SCREENS) break
    const raw = truncate(cleanText(element.getAttribute('data-dp-screen')), MAX_ID_LENGTH)
    let id = raw.length > 0 && !/\s/.test(raw) ? raw : `screen-${entries.length + 1}`
    if (used.has(id)) {
      let suffix = 2
      while (used.has(`${id}-${suffix}`)) suffix += 1
      id = `${id}-${suffix}`
    }
    used.add(id)
    const variant = variantOfElement(element)
    entries.push({
      id,
      label: labelOf(element, id),
      element,
      ...(variant === undefined ? {} : { variant }),
    })
  }
  if (entries.length === 0) return null
  return { layout: readLayout(), entries }
}

function hiddenVariant(element: Element): boolean {
  const holder = element.closest('[data-variant]')
  if (!(holder instanceof HTMLElement)) return false
  return holder.hidden
}

function pickInitial(entries: readonly ScreenEntry[]): string {
  const hash = (() => {
    try {
      const raw = window.location.hash.replace(/^#/, '')
      return raw.length > 0 ? decodeURIComponent(raw) : ''
    } catch {
      return ''
    }
  })()
  if (hash.length > 0 && entries.some((entry) => entry.id === hash)) return hash
  const authored = entries.find((entry) => entry.element.getAttribute('data-dp-screen-active') === 'true')
  if (authored) return authored.id
  const visible = entries.find((entry) => !entry.element.hidden && !hiddenVariant(entry.element))
  return (visible ?? entries[0]!).id
}

/**
 * Install the screens/prototype controller.
 * @param options - frame sender, annotation mode and variant hooks.
 * @returns the screens controller.
 */
export function setupScreens(options: ScreensOptions): Screens {
  const { post, mode, variantOf, selectVariant, onChange } = options
  let discovered: Discovered | null = discover()
  let active: string | null = null
  let history: string[] = []
  let suppressVariantSync = false
  let lastSerialized = ''

  const serialized = (): string =>
    discovered && active !== null
      ? JSON.stringify({
          layout: discovered.layout,
          screens: discovered.entries.map((entry, index) => ({ id: entry.id, label: entry.label, index })),
          active,
          history,
        })
      : ''

  const publicScreens = (): DesignScreen[] =>
    (discovered?.entries ?? []).map((entry, index) => ({ id: entry.id, label: entry.label, index }))

  const current = (): ScreensState | null =>
    discovered && active !== null
      ? { layout: discovered.layout, screens: publicScreens(), active, history: [...history] }
      : null

  const entryOf = (id: string | null): ScreenEntry | undefined =>
    id === null ? undefined : discovered?.entries.find((entry) => entry.id === id)

  const postScreens = (): void => {
    const snapshot = current()
    lastSerialized = serialized()
    if (snapshot) {
      post({ v: 1, type: 'screens', ...snapshot })
    } else {
      post({ v: 1, type: 'screens', layout: 'switch', screens: [], active: null, history: [] })
    }
  }

  const resetScroll = (): void => {
    // Setting scrollTop avoids jsdom's unimplemented window.scrollTo and works
    // in every browser for the document scroller.
    document.documentElement.scrollTop = 0
    if (document.body) document.body.scrollTop = 0
  }

  const scrollIntoView = (element: HTMLElement, smooth: boolean): void => {
    if (typeof element.scrollIntoView !== 'function') return
    try {
      element.scrollIntoView({ block: 'start', inline: 'nearest', behavior: smooth ? 'smooth' : 'auto' })
    } catch {
      // Older engines reject the options object; a plain call still scrolls.
      try {
        element.scrollIntoView()
      } catch {
        // Ignore; the active marker is still correct.
      }
    }
  }

  /** Apply visibility, active markers and scrolling for the current state. */
  const apply = (smooth: boolean): void => {
    if (!discovered || active === null) return
    for (const entry of discovered.entries) {
      const isActive = entry.id === active
      entry.element.setAttribute('data-dp-screen-active', isActive ? 'true' : 'false')
      entry.element.hidden = discovered.layout === 'switch' ? !isActive : false
    }
    if (discovered.layout === 'scroll') {
      const entry = entryOf(active)
      if (entry) scrollIntoView(entry.element, smooth)
    } else {
      resetScroll()
    }
  }

  const dispatchChange = (screen: string, previous: string | null, source: ScreenShowSource): void => {
    window.dispatchEvent(
      new CustomEvent(SCREEN_CHANGE_EVENT, {
        detail: { screen, previous, source, history: [...history] },
      }),
    )
  }

  const commit = (next: string, previous: string | null, source: ScreenShowSource, smooth = false): void => {
    active = next
    apply(smooth)
    postScreens()
    if (previous !== next) dispatchChange(next, previous, source)
    onChange?.()
  }

  /** Ensure the carousel shows the variant that owns the target screen. */
  const ensureVariant = (entry: ScreenEntry): void => {
    if (entry.variant === undefined || !selectVariant) return
    if (variantOf?.() === entry.variant) return
    suppressVariantSync = true
    try {
      selectVariant(entry.variant)
    } finally {
      suppressVariantSync = false
    }
  }

  const show = (id: string, showOptions: ScreenShowOptions = {}): boolean => {
    if (!discovered) return false
    const entry = entryOf(id)
    if (!entry) return false
    const push = showOptions.push !== false
    const source = showOptions.source ?? 'host'
    const previous = active
    ensureVariant(entry)
    if (discovered.layout === 'scroll') {
      // In scroll layout the active marker moves even when re-selecting.
      if (previous === id) {
        apply(true)
        return true
      }
    }
    if (push) {
      if (previous !== id) {
        history = [...history, id].slice(-MAX_HISTORY)
      }
    } else if (history.length === 0) {
      history = [id]
    } else {
      history = [...history.slice(0, -1), id]
    }
    if (previous === id) {
      // Re-selecting the active screen is a no-op for history; repost if the
      // layout or screen attributes changed underneath us.
      apply(source !== 'locate' && source !== 'refresh')
      if (serialized() !== lastSerialized) postScreens()
      return true
    }
    commit(id, previous, source, source === 'goto' || source === 'host' || source === 'back' || source === 'request')
    return true
  }

  const back = (): boolean => {
    if (!discovered || history.length <= 1) return false
    let target: string | null = null
    let nextHistory = history.slice(0, -1)
    while (nextHistory.length > 0) {
      const candidate = nextHistory[nextHistory.length - 1]!
      if (entryOf(candidate)) {
        target = candidate
        break
      }
      nextHistory = nextHistory.slice(0, -1)
    }
    if (target === null) {
      history = nextHistory
      return false
    }
    const previous = active
    history = nextHistory
    const entry = entryOf(target)
    if (entry) ensureVariant(entry)
    commit(target, previous, 'back', true)
    return true
  }

  // Initial discovery: adopt an authored/hash default without dispatching.
  if (discovered) {
    active = pickInitial(discovered.entries)
    history = [active]
    apply(false)
    lastSerialized = serialized()
    // Let the design sync its own navigation chrome with the resolved initial
    // screen (which may come from the URL hash or a hidden authored default).
    window.dispatchEvent(
      new CustomEvent(SCREEN_CHANGE_EVENT, {
        detail: { screen: active, previous: null, source: 'init', history: [...history] },
      }),
    )
  }

  const parseIdTarget = (element: Element | null): { id: string; element: Element } | null => {
    if (!element) return null
    const explicit = element.closest('[data-dp-goto]')
    if (explicit) {
      const raw = cleanText(explicit.getAttribute('data-dp-goto'))
      if (raw.length > 0) return { id: raw.slice(0, MAX_ID_LENGTH + 8), element: explicit }
    }
    const anchor = element.closest('a[href]')
    if (!anchor) return null
    const href = anchor.getAttribute('href') ?? ''
    if (!href.startsWith('#')) return null
    let id = href.slice(1).trim()
    try {
      id = decodeURIComponent(id)
    } catch {
      // Keep the raw fragment when it is not valid percent-encoding.
    }
    return id.length > 0 ? { id: id.slice(0, MAX_ID_LENGTH + 8), element: anchor } : null
  }

  const onClick = (event: MouseEvent): void => {
    if (mode() !== 'browse') return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const target =
      event.target instanceof Element
        ? event.target
        : event.target instanceof Node
          ? event.target.parentElement
          : null
    const found = parseIdTarget(target)
    if (!found) return
    const { id } = found
    if (id === BACK_TARGET) {
      event.preventDefault()
      back()
      return
    }
    if (!entryOf(id)) return
    event.preventDefault()
    // Do not stop propagation: the design's own listener may also react, and
    // `dsh-design-screen` lets it update anything the bridge does not own.
    show(id, { push: true, source: 'goto' })
  }

  const onHash = (): void => {
    if (mode() !== 'browse') return
    let id = window.location.hash.replace(/^#/, '').trim()
    try {
      id = decodeURIComponent(id)
    } catch {
      // Keep raw fragment.
    }
    if (id.length === 0 || !entryOf(id)) return
    show(id, { push: true, source: 'hash' })
  }

  const onRequest = (event: Event): void => {
    const detail = (event as CustomEvent<unknown>).detail
    if (typeof detail === 'string') {
      if (detail === BACK_TARGET || detail === 'back') back()
      else show(detail, { push: true, source: 'request' })
      return
    }
    if (typeof detail !== 'object' || detail === null) return
    const record = detail as { screen?: unknown; action?: unknown }
    if (record.action === 'back' || record.screen === BACK_TARGET) {
      back()
      return
    }
    if (typeof record.screen === 'string' && record.screen.length > 0) {
      show(record.screen, { push: true, source: 'request' })
    }
  }

  const refresh = (): void => {
    const next = discover()
    if (next === null) {
      if (discovered === null) return
      const wasActive = active
      discovered = null
      active = null
      history = []
      postScreens()
      if (wasActive !== null) dispatchChange('', wasActive, 'refresh')
      return
    }
    const previousActive = active
    const previousLayout = discovered?.layout ?? null
    const previousEntries = discovered?.entries ?? []
    discovered = next
    const known = new Set(next.entries.map((entry) => entry.id))
    history = history.filter((id) => known.has(id))
    let resolvedActive: string =
      previousActive !== null && known.has(previousActive) ? previousActive : pickInitial(next.entries)
    if (!known.has(resolvedActive)) resolvedActive = next.entries[0]!.id
    if (previousActive !== resolvedActive) {
      if (history.length === 0 || history[history.length - 1] !== resolvedActive) {
        history = [...history, resolvedActive].slice(-MAX_HISTORY)
      }
    } else if (history.length === 0) {
      history = [resolvedActive]
    }
    const layoutChanged = previousLayout !== next.layout
    const entriesChanged =
      previousEntries.length !== next.entries.length ||
      previousEntries.some((entry, index) => entry.id !== next.entries[index]?.id || entry.label !== next.entries[index]?.label)
    const activeChanged = previousActive !== resolvedActive
    active = resolvedActive
    if (layoutChanged || entriesChanged || activeChanged || serialized() !== lastSerialized) {
      apply(false)
      postScreens()
      if (activeChanged) dispatchChange(resolvedActive, previousActive, 'refresh')
      onChange?.()
    }
  }

  const syncVariant = (): void => {
    if (suppressVariantSync || !discovered || active === null) return
    const entry = entryOf(active)
    if (!entry || entry.variant === undefined) return
    if (!hiddenVariant(entry.element) && variantOf?.() === entry.variant) return
    // Bridge-owned `hidden` marks inactive screens, so visibility here is
    // decided by the carousel variant only.
    const visible = discovered.entries.find((candidate) => !hiddenVariant(candidate.element))
    if (!visible || visible.id === active) return
    const previous = active
    active = visible.id
    history = [...history.slice(0, -1), visible.id]
    apply(false)
    postScreens()
    dispatchChange(visible.id, previous, 'variant')
    onChange?.()
  }

  const checkpoint = (): (() => void) => {
    const savedActive = active
    const savedHistory = [...history]
    return () => {
      if (!discovered || savedActive === null) return
      if (!entryOf(savedActive)) return
      const previous = active
      active = savedActive
      history = savedHistory.filter((id) => entryOf(id) !== undefined)
      if (history.length === 0) history = [savedActive]
      if (history[history.length - 1] !== savedActive) history = [...history, savedActive].slice(-MAX_HISTORY)
      apply(false)
      postScreens()
      if (previous !== savedActive) dispatchChange(savedActive, previous, 'restore')
      onChange?.()
    }
  }

  window.addEventListener('click', onClick, true)
  window.addEventListener('hashchange', onHash)
  window.addEventListener(SCREEN_REQUEST_EVENT, onRequest)

  return {
    state: current,
    has: (id) => entryOf(id) !== undefined,
    show,
    back,
    checkpoint,
    refresh,
    syncVariant,
    announce: postScreens,
    destroy() {
      window.removeEventListener('click', onClick, true)
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener(SCREEN_REQUEST_EVENT, onRequest)
    },
  }
}
