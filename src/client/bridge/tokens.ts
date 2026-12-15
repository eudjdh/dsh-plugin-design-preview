/**
 * Design-token discovery and live overrides.
 *
 * Tokens come from three sources and are reported under one `--dp-token-*`
 * namespace:
 * - CSS custom properties declared as `--dp-token-*` in any stylesheet or
 *   inline style attribute;
 * - `data-dp-tokens` on any element, as JSON (`{"color-chart":"#16b8a6"}`) or
 *   `key=value; key2=value2` pairs (keys normalize to `--dp-token-<kebab>`);
 *   the bridge mirrors them onto `:root` through one managed style element;
 * - live `Tweak` controls, derived read-only as `tweak.<groupId>.<controlId>`.
 *
 * Host overrides and the mirrored attribute tokens live in the managed
 * `data-dsh-design-tokens` style element, so they win over authored CSS without
 * touching the design's own markup. Resetting removes the overrides and the
 * authored values come back.
 */
import type { PostFrame } from '../../shared/protocol.ts'
import {
  MAX_TOKENS,
  MAX_TOKEN_LABEL_LENGTH,
  MAX_TOKEN_VALUE_LENGTH,
  TOKEN_VAR_PREFIX,
  deriveTweakTokens,
  humanizeTokenLabel,
  inferTokenKind,
  isSafeTokenValue,
  isTweakTokenId,
  parseDataTokens,
  parseTweakTokenId,
  tokenGroupOf,
} from '../../shared/tokens.ts'
import type { DesignToken, TokenValue, TweakGroup } from '../../shared/types.ts'

export const TOKEN_CHANGE_EVENT = 'dsh-design-tokens'

const TOKEN_ID_PATTERN = /^--(?=.*[A-Za-z0-9])[A-Za-z0-9_-]+$/
const TWEAK_ID_PATTERN = /^tweak\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/
const TOKEN_LABEL_MAX = MAX_TOKEN_LABEL_LENGTH
const TOKEN_VALUE_MAX = MAX_TOKEN_VALUE_LENGTH

export interface TweakBridge {
  groups(): readonly TweakGroup[]
  handleSet(groupId: string, controlId: string, value: unknown): void
}

export interface TokensOptions {
  readonly post: PostFrame
  readonly tweaks: TweakBridge
}

export interface Tokens {
  /** Last collected tokens (CSS + attribute + Tweak-derived). */
  state(): readonly DesignToken[]
  /** Repost the current tokens to a newly connected host. */
  announce(): void
  /** Override one token; returns false for an invalid id/value. */
  set(id: string, value: string): boolean
  /** Apply several overrides at once; returns how many were accepted. */
  apply(tokens: readonly TokenValue[]): number
  /** Clear one override, or every override when `id` is omitted. */
  reset(id?: string): void
  /** Re-collect after DOM/style/Tweak changes and repost when the list moved. */
  refresh(): void
  destroy(): void
}

/** Whether a token id is safe to place in the managed `:root` rule. */
export function isTokenId(id: string): boolean {
  return TOKEN_ID_PATTERN.test(id) || TWEAK_ID_PATTERN.test(id)
}

interface StyleLike {
  readonly length: number
  readonly cssText?: string
  [index: number]: string | undefined
  item?(index: number): string
  getPropertyValue?(property: string): string
}

function styleItem(style: StyleLike, index: number): string {
  const indexed = style[index]
  if (typeof indexed === 'string') return indexed
  if (typeof style.item === 'function') return style.item(index)
  return ''
}

function escapePattern(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Read one declaration, falling back to cssText for engines that drop `!important` values. */
function declaredValue(style: StyleLike, property: string): string {
  const direct = typeof style.getPropertyValue === 'function' ? style.getPropertyValue(property).trim() : ''
  if (direct.length > 0) return direct
  const cssText = style.cssText ?? ''
  const match = new RegExp(`${escapePattern(property)}\\s*:\\s*([^;]+)`).exec(cssText)
  return match ? match[1]!.replace(/\s*!important\s*$/i, '').trim() : ''
}

function walkRules(rules: CSSRuleList | undefined, out: Map<string, string>): void {
  if (!rules) return
  for (let index = 0; index < rules.length; index += 1) {
    const rule = rules[index] as CSSRule & { style?: StyleLike; cssRules?: CSSRuleList }
    if (rule.style) {
      const style = rule.style
      for (let position = 0; position < style.length; position += 1) {
        const property = styleItem(style, position)
        if (!property.startsWith(TOKEN_VAR_PREFIX) || !TOKEN_ID_PATTERN.test(property)) continue
        const value = declaredValue(style, property)
        if (value.length > 0 && value.length <= TOKEN_VALUE_MAX) out.set(property, value)
      }
    }
    if (rule.cssRules) walkRules(rule.cssRules, out)
  }
}

function readCssTokens(skip?: CSSStyleSheet | null): Map<string, string> {
  const out = new Map<string, string>()
  for (const sheet of Array.from(document.styleSheets)) {
    // jsdom has no `ownerNode`, so the managed sheet is skipped by identity too.
    if (skip !== undefined && skip !== null && sheet === skip) continue
    const owner = sheet.ownerNode
    if (owner instanceof Element && (owner.hasAttribute('data-dsh-design-tokens') || owner.hasAttribute('data-dsh-design-scheme'))) {
      continue
    }
    try {
      walkRules(sheet.cssRules, out)
    } catch {
      // Cross-origin stylesheets cannot be inspected; skip them.
    }
  }
  // Inline `style="--dp-token-*: …"` declarations count as authored tokens too.
  for (const element of Array.from(document.querySelectorAll<HTMLElement>('[style*="--dp-token-"]'))) {
    if (element.hasAttribute('data-dsh-design-tokens')) continue
    const raw = element.getAttribute('style') ?? ''
    for (const match of raw.matchAll(/(--dp-token-[A-Za-z0-9_-]+)\s*:\s*([^;]+)/g)) {
      const property = match[1]!
      const value = match[2]!.replace(/\s*!important\s*$/i, '').trim()
      if (!TOKEN_ID_PATTERN.test(property) || value.length === 0 || value.length > TOKEN_VALUE_MAX) continue
      out.set(property, value)
    }
  }
  return out
}

function readAttributeTokens(): Map<string, string> {
  const out = new Map<string, string>()
  for (const element of Array.from(document.querySelectorAll('[data-dp-tokens]'))) {
    const parsed = parseDataTokens(element.getAttribute('data-dp-tokens'))
    for (const entry of parsed.entries) {
      if (out.size >= MAX_TOKENS) return out
      out.set(entry.id, entry.value)
    }
  }
  return out
}

/**
 * Install the token controller.
 * @param options - frame sender and the Tweak registry for derived/read-write tokens.
 * @returns the tokens controller.
 */
export function setupTokens({ post, tweaks }: TokensOptions): Tokens {
  const overrides = new Map<string, string>()
  let attributeTokens = new Map<string, string>()
  let cssTokens = new Map<string, string>()
  let lastTokens: readonly DesignToken[] = []
  let lastSerialized = ''
  let managed: HTMLStyleElement | null = null

  const ensureManaged = (): HTMLStyleElement => {
    if (managed && managed.isConnected) return managed
    managed = document.createElement('style')
    managed.setAttribute('data-dsh-design-tokens', '')
    ;(document.head ?? document.documentElement).appendChild(managed)
    return managed
  }

  const syncManagedStyle = (): void => {
    const combined = new Map<string, string>()
    for (const [id, value] of attributeTokens) {
      if (TOKEN_ID_PATTERN.test(id) && isSafeTokenValue(value)) combined.set(id, value)
    }
    for (const [id, value] of overrides) {
      if (TOKEN_ID_PATTERN.test(id) && isSafeTokenValue(value)) combined.set(id, value)
    }
    const style = ensureManaged()
    style.textContent =
      combined.size === 0
        ? ''
        : `:root{${[...combined].map(([id, value]) => `${id}: ${value} !important;`).join(' ')}}`
  }

  const collect = (): readonly DesignToken[] => {
    cssTokens = readCssTokens(managed?.sheet ?? null)
    attributeTokens = readAttributeTokens()
    syncManagedStyle()
    const computed = window.getComputedStyle(document.documentElement)
    const names: string[] = []
    const seen = new Set<string>()
    const add = (id: string): void => {
      if (seen.has(id) || names.length >= MAX_TOKENS) return
      seen.add(id)
      names.push(id)
    }
    for (const id of cssTokens.keys()) add(id)
    for (const id of attributeTokens.keys()) add(id)
    for (const id of overrides.keys()) add(id)

    const tokens: DesignToken[] = []
    for (const id of names) {
      if (!TOKEN_ID_PATTERN.test(id)) continue
      const override = overrides.get(id)
      const fromAttribute = attributeTokens.get(id)
      const fromCss = cssTokens.get(id)
      const declared = override ?? fromAttribute ?? fromCss ?? ''
      if (declared.length === 0) continue
      const resolvedRaw = computed.getPropertyValue(id).trim()
      const resolved = resolvedRaw.length > 0 && resolvedRaw.length <= TOKEN_VALUE_MAX ? resolvedRaw : undefined
      const value = declared.length > TOKEN_VALUE_MAX ? declared.slice(0, TOKEN_VALUE_MAX) : declared
      const kind = inferTokenKind(id, resolved ?? value)
      tokens.push({
        id,
        label: humanizeTokenLabel(id).slice(0, TOKEN_LABEL_MAX),
        value,
        kind,
        source: fromAttribute !== undefined ? 'attribute' : 'css',
        group: tokenGroupOf(id),
        var: id,
        ...(resolved === undefined || resolved === value ? {} : { resolved }),
      })
    }

    for (const token of deriveTweakTokens(tweaks.groups())) {
      if (tokens.length >= MAX_TOKENS) break
      if (tokens.some((candidate) => candidate.id === token.id)) continue
      tokens.push(token)
    }
    return tokens
  }

  const serialized = (tokens: readonly DesignToken[]): string =>
    JSON.stringify(tokens.map((token) => [token.id, token.value, token.source, token.kind, token.resolved ?? '']))

  const publish = (force = false): void => {
    const tokens = collect()
    const nextSerialized = serialized(tokens)
    const changed = force || nextSerialized !== lastSerialized
    lastTokens = tokens
    lastSerialized = nextSerialized
    if (changed) post({ v: 1, type: 'tokens', tokens })
  }

  const dispatchTokens = (source: string): void => {
    window.dispatchEvent(new CustomEvent(TOKEN_CHANGE_EVENT, { detail: { tokens: lastTokens, source } }))
  }

  // Initial collection so capabilities and the first `tokens` message are ready.
  lastTokens = collect()
  lastSerialized = serialized(lastTokens)

  const applyOverride = (id: string, value: string): boolean => {
    if (!TOKEN_ID_PATTERN.test(id) || !isSafeTokenValue(value)) return false
    overrides.set(id, value)
    return true
  }

  const applyTweak = (id: string, value: string): boolean => {
    const parsed = parseTweakTokenId(id)
    if (!parsed) return false
    const control = tweaks
      .groups()
      .flatMap((group) => group.controls)
      .find((candidate) => candidate.id === parsed.controlId)
    if (control === undefined) return false
    let next: unknown = value
    if (control?.kind === 'toggle') next = value === 'true' || value === '1'
    else if (control?.kind === 'slider') next = Number(value)
    if (typeof next === 'number' && !Number.isFinite(next)) return false
    tweaks.handleSet(parsed.groupId, parsed.controlId, next)
    return true
  }

  return {
    state: () => lastTokens,
    announce() {
      lastTokens = collect()
      lastSerialized = serialized(lastTokens)
      post({ v: 1, type: 'tokens', tokens: lastTokens })
    },
    set(id, value) {
      if (!isTokenId(id) || !isSafeTokenValue(value)) return false
      if (isTweakTokenId(id)) {
        if (!applyTweak(id, value)) return false
      } else if (!applyOverride(id, value)) {
        return false
      }
      publish(true)
      dispatchTokens(isTweakTokenId(id) ? 'tweak' : 'token')
      return true
    },
    apply(tokens) {
      let applied = 0
      for (const token of tokens) {
        if (!isTokenId(token.id) || !isSafeTokenValue(token.value)) continue
        if (isTweakTokenId(token.id)) {
          if (applyTweak(token.id, token.value)) applied += 1
        } else if (applyOverride(token.id, token.value)) {
          applied += 1
        }
      }
      if (applied > 0) {
        publish(true)
        dispatchTokens('apply')
      }
      return applied
    },
    reset(id) {
      if (id === undefined) {
        if (overrides.size === 0) return
        overrides.clear()
      } else {
        if (isTweakTokenId(id) || !overrides.has(id)) return
        overrides.delete(id)
      }
      publish(true)
      dispatchTokens('reset')
    },
    refresh() {
      publish(false)
    },
    destroy() {
      managed?.remove()
      managed = null
      overrides.clear()
    },
  }
}
