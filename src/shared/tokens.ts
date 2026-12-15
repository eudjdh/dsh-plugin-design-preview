/**
 * Design-token helpers shared by the frame bridge, the tokens panel and the
 * Tweak studio's JSON round-trip.
 *
 * A design declares tokens in three ways, all of which surface under the same
 * `--dp-token-*` custom-property ids:
 * - CSS: `:root { --dp-token-color-accent: #6c5ce7; }`
 * - attribute: `data-dp-tokens='{"color-chart":"#16b8a6"}'` (keys are normalized
 *   to `--dp-token-<kebab>` and mirrored onto `:root` by the bridge)
 * - Tweak: live `Tweak` control values, derived read-only as
 *   `tweak.<groupId>.<controlId>`
 *
 * This module is DOM-free so both the bridge and the React UI can share it.
 */
import type { DesignToken, DesignTokenKind, TweakControl, TweakGroup } from './types.ts'

export const DESIGN_SETTINGS_VERSION = 1 as const
export const TOKEN_VAR_PREFIX = '--dp-token-'
export const MAX_TOKENS = 256
export const MAX_TOKEN_ID_LENGTH = 160
export const MAX_TOKEN_VALUE_LENGTH = 400
export const MAX_TOKEN_LABEL_LENGTH = 200

/** JSON round-trip envelope shared by the tokens panel and the Tweak studio. */
export interface DesignSettings {
  readonly v: 1
  /** CSS-backed tokens keyed by `--dp-token-*` id. */
  readonly tokens?: Readonly<Record<string, string>>
  /** Tweak-studio payload; opaque here so either panel can carry it through. */
  readonly tweaks?: unknown
  readonly screen?: string
  readonly state?: string
  /** Forward-compatible extras; validators ignore unknown keys. */
  readonly [key: string]: unknown
}

export interface TokenEntry {
  readonly id: string
  readonly value: string
}

export interface ParsedTokens {
  readonly ok: true
  readonly tokens: readonly TokenEntry[]
  readonly record: Readonly<Record<string, string>>
  readonly settings: DesignSettings
}

export interface TokenParseError {
  readonly ok: false
  readonly error: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function primitiveText(value: unknown): string | null {
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'boolean') return String(value)
  return null
}

function slug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

/**
 * Normalize a token key to its CSS custom-property id.
 * `--dp-token-x` / `--x` stay as authored; `color.chart` becomes `--dp-token-color-chart`.
 * @returns the custom property name, or null when the key cannot be a token id.
 */
export function normalizeTokenVar(key: string): string | null {
  const trimmed = key.trim()
  if (trimmed.length === 0 || trimmed.length > MAX_TOKEN_ID_LENGTH) return null
  if (trimmed.startsWith('--')) {
    const name = trimmed.slice(2)
    return /^[A-Za-z0-9_-]+$/.test(name) && /[A-Za-z0-9]/.test(name) ? trimmed : null
  }
  const base = slug(trimmed)
  return base.length > 0 ? `${TOKEN_VAR_PREFIX}${base}` : null
}

/** The short id behind a `--dp-token-*` (or plain `--*`) custom property. */
export function tokenSuffix(id: string): string {
  if (id.startsWith(TOKEN_VAR_PREFIX)) return id.slice(TOKEN_VAR_PREFIX.length)
  if (id.startsWith('--')) return id.slice(2)
  return id
}

/**
 * Human label for a CSS/attribute token id.
 * `--dp-token-color-ok` → `Color ok`; `tweak.t1.t1-1` keeps the Tweak label.
 */
export function humanizeTokenLabel(id: string): string {
  const suffix = tokenSuffix(id)
  const words = suffix.split(/[-_./]+/).filter((part) => part.length > 0)
  if (words.length === 0) return id.slice(0, MAX_TOKEN_LABEL_LENGTH)
  const label = words.join(' ').replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
  return label.slice(0, MAX_TOKEN_LABEL_LENGTH)
}

/** Group heading from a token id: the first word of its suffix (`color`, `radius`). */
export function tokenGroupOf(id: string): string {
  if (id.startsWith('tweak.')) return 'tweak'
  const suffix = tokenSuffix(id)
  const first = suffix.split(/[-_./]+/).find((part) => part.length > 0) ?? 'general'
  return first.toLowerCase().slice(0, 40)
}

const COLOR_FUNCTIONS = /^(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark|device-cmyk)\(/i
const COLOR_NAMES = new Set([
  'transparent', 'currentcolor', 'white', 'black', 'red', 'green', 'blue', 'orange', 'yellow',
  'purple', 'gray', 'grey', 'silver', 'navy', 'teal', 'maroon', 'olive', 'lime', 'aqua', 'fuchsia',
])

/** Whether a token value looks like a CSS color (used for swatches and color inputs). */
export function isColorTokenValue(value: string): boolean {
  const text = value.trim()
  if (text.length === 0) return false
  if (text.startsWith('#')) return /^#(?:[0-9a-f]{3,8})$/i.test(text)
  if (COLOR_FUNCTIONS.test(text)) return true
  return COLOR_NAMES.has(text.toLowerCase())
}

/** Whether a value is a plain `#rrggbb` color the native color input can edit. */
export function isHexColor(value: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(value.trim())
}

/**
 * Reject token values that could break out of the bridge's managed `:root`
 * style rule (`;`, braces, newlines, or a closing style tag).
 */
export function isSafeTokenValue(value: string): boolean {
  return (
    value.length > 0 &&
    value.length <= MAX_TOKEN_VALUE_LENGTH &&
    !/[;{}\n\r]|<\/style/i.test(value)
  )
}

/** Infer a design-system token kind from its id and value. */
export function inferTokenKind(id: string, value: string | number | boolean): DesignTokenKind {
  const text = String(value).trim()
  const lower = id.toLowerCase()
  if (isColorTokenValue(text)) return 'color'
  if (/shadow|elevation/.test(lower)) return 'shadow'
  if (/font|typeface/.test(lower)) return 'font'
  if (/(?:duration|delay|motion|ease|transition)/.test(lower)) return 'value'
  if (
    /(?:radius|space|gap|pad|margin|inset|size|width|height|leading|tracking|layout|gutter|border-width|stroke)/.test(lower) ||
    /^-?\d*\.?\d+(?:px|rem|em|%|vh|vw|vmin|vmax|pt|ch|ex|fr)$/i.test(text)
  ) {
    return 'length'
  }
  return 'value'
}

/** Parse a `data-dp-tokens` attribute (JSON object or `key=value; key: value` pairs). */
export function parseDataTokens(text: string | null | undefined): {
  entries: readonly TokenEntry[]
  error?: string
} {
  const raw = (text ?? '').trim()
  if (raw.length === 0) return { entries: [] }
  const out = new Map<string, string>()
  if (raw.startsWith('{') || raw.startsWith('[')) {
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return { entries: [], error: 'Invalid JSON in data-dp-tokens' }
    }
    if (!isRecord(parsed)) return { entries: [], error: 'data-dp-tokens must be a JSON object' }
    for (const [key, value] of Object.entries(parsed)) {
      const id = normalizeTokenVar(key)
      const item = primitiveText(value)
      if (id === null || item === null || item.length > MAX_TOKEN_VALUE_LENGTH) continue
      if (out.size >= MAX_TOKENS) break
      out.set(id, item)
    }
    return { entries: [...out].map(([id, value]) => ({ id, value })) }
  }
  for (const chunk of raw.split(/[;\n]+/)) {
    const line = chunk.trim()
    if (line.length === 0 || line.startsWith('//')) continue
    const eq = line.indexOf('=')
    const colon = line.indexOf(':')
    const split = eq >= 0 ? eq : colon
    if (split <= 0) continue
    const id = normalizeTokenVar(line.slice(0, split))
    const value = line.slice(split + 1).trim()
    if (id === null || value.length === 0 || value.length > MAX_TOKEN_VALUE_LENGTH) continue
    if (out.size >= MAX_TOKENS) break
    out.set(id, value)
  }
  return { entries: [...out].map(([id, value]) => ({ id, value })) }
}

function tweakTokenKind(control: TweakControl, id: string): DesignTokenKind {
  switch (control.kind) {
    case 'color':
      return 'color'
    case 'toggle':
      return 'toggle'
    case 'select':
      return 'select'
    default: {
      if (control.unit !== undefined && /^(?:px|rem|em|%|vh|vw|vmin|vmax|pt|ch|ex)$/i.test(control.unit)) return 'length'
      return inferTokenKind(id, control.value)
    }
  }
}

/**
 * Derive read-only tokens from live Tweak controls.
 * Hidden carousel-variant groups are skipped, matching the Tweak panel.
 */
export function deriveTweakTokens(groups: readonly TweakGroup[]): DesignToken[] {
  const tokens: DesignToken[] = []
  for (const group of groups) {
    if (!group.visible) continue
    for (const control of group.controls) {
      if (tokens.length >= MAX_TOKENS) return tokens
      const id = `tweak.${group.id}.${control.id}`
      const reference = (control as { readonly reference?: unknown }).reference
      const label = `${group.label} / ${control.label}`.slice(0, MAX_TOKEN_LABEL_LENGTH)
      const token: DesignToken = {
        id,
        label,
        value: control.value,
        kind: tweakTokenKind(control, id),
        source: 'tweak',
        group: group.label,
        ...(typeof reference === 'string' && reference.startsWith('--') ? { var: reference } : {}),
        ...(control.kind === 'slider' && control.unit ? { unit: control.unit } : {}),
      }
      tokens.push(token)
    }
  }
  return tokens
}

/** Stable JSON text for the tokens panel's export textarea. */
export function exportTokensJson(tokens: readonly DesignToken[] | Readonly<Record<string, string>>): string {
  const record: Record<string, string> = {}
  if (Array.isArray(tokens)) {
    for (const token of tokens) {
      if (token.source === 'tweak') continue
      record[token.id] = String(token.value)
    }
  } else {
    for (const [id, value] of Object.entries(tokens)) record[id] = value
  }
  return serializeDesignSettings({ tokens: record })
}

/**
 * Serialize a shared design-settings envelope.
 * Both the tokens panel and the Tweak studio write `{v:1,tokens,tweaks,…}`.
 */
export function serializeDesignSettings(settings: Partial<DesignSettings>): string {
  const payload: Record<string, unknown> = { v: DESIGN_SETTINGS_VERSION }
  if (settings.tokens !== undefined) {
    const sorted: Record<string, string> = {}
    for (const id of Object.keys(settings.tokens).sort()) sorted[id] = settings.tokens[id]!
    payload['tokens'] = sorted
  }
  if (settings.tweaks !== undefined) payload['tweaks'] = settings.tweaks
  if (settings.screen !== undefined) payload['screen'] = settings.screen
  if (settings.state !== undefined) payload['state'] = settings.state
  return `${JSON.stringify(payload, null, 2)}\n`
}

/** Merge two settings envelopes; tokens merge key by key and a later screen/state wins. */
export function mergeDesignSettings(base: Partial<DesignSettings>, patch: Partial<DesignSettings>): DesignSettings {
  return {
    v: DESIGN_SETTINGS_VERSION,
    ...(base.tokens !== undefined || patch.tokens !== undefined
      ? { tokens: { ...(base.tokens ?? {}), ...(patch.tokens ?? {}) } }
      : {}),
    ...(patch.tweaks !== undefined ? { tweaks: patch.tweaks } : base.tweaks !== undefined ? { tweaks: base.tweaks } : {}),
    ...(patch.screen !== undefined ? { screen: patch.screen } : base.screen !== undefined ? { screen: base.screen } : {}),
    ...(patch.state !== undefined ? { state: patch.state } : base.state !== undefined ? { state: base.state } : {}),
  }
}

function tokenEntryFrom(id: unknown, value: unknown): TokenEntry | null {
  if (typeof id !== 'string' || id.trim().length === 0 || id.length > MAX_TOKEN_ID_LENGTH) return null
  const text = primitiveText(value)
  if (text === null || text.length > MAX_TOKEN_VALUE_LENGTH) return null
  if (id.startsWith('tweak.')) {
    return /^tweak\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(id) ? { id, value: text } : null
  }
  const normalized = normalizeTokenVar(id)
  return normalized === null ? null : { id: normalized, value: text }
}

/**
 * Parse a tokens/settings JSON document.
 * Accepts `{v,tokens:{…},tweaks?,screen?,state?}`, `{tokens:{…}}`,
 * `{tokens:[{id,value}]}`, and a bare `{ "<token id>": value }` map.
 */
export function parseDesignSettings(text: string): ParsedTokens | TokenParseError {
  const raw = text.trim()
  if (raw.length === 0) return { ok: false, error: 'Empty JSON' }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { ok: false, error: message.slice(0, 200) }
  }
  if (!isRecord(parsed)) return { ok: false, error: 'Root must be a JSON object' }

  const hasEnvelopeKeys = 'tokens' in parsed || 'tweaks' in parsed || 'screen' in parsed || 'state' in parsed || 'v' in parsed
  const entries = new Map<string, string>()
  let settingsTokens: unknown = undefined
  if ('tokens' in parsed) {
    settingsTokens = parsed['tokens']
    if (Array.isArray(settingsTokens)) {
      for (const item of settingsTokens) {
        if (!isRecord(item)) continue
        const entry = tokenEntryFrom(item['id'], item['value'])
        if (entry !== null && entries.size < MAX_TOKENS) entries.set(entry.id, entry.value)
      }
    } else if (isRecord(settingsTokens)) {
      for (const [id, value] of Object.entries(settingsTokens)) {
        const entry = tokenEntryFrom(id, value)
        if (entry !== null && entries.size < MAX_TOKENS) entries.set(entry.id, entry.value)
      }
    } else if (settingsTokens !== undefined) {
      return { ok: false, error: 'tokens must be an object or an array' }
    }
  } else if (!hasEnvelopeKeys) {
    for (const [id, value] of Object.entries(parsed)) {
      const entry = tokenEntryFrom(id, value)
      if (entry !== null && entries.size < MAX_TOKENS) entries.set(entry.id, entry.value)
    }
  }

  const record: Record<string, string> = {}
  for (const [id, value] of entries) record[id] = value
  const tweaks = 'tweaks' in parsed && parsed['tweaks'] !== undefined ? parsed['tweaks'] : undefined
  const screen = typeof parsed['screen'] === 'string' && parsed['screen'].length > 0 && parsed['screen'].length <= 120
    ? parsed['screen']
    : undefined
  const state = typeof parsed['state'] === 'string' && parsed['state'].length > 0 && parsed['state'].length <= 64
    ? parsed['state']
    : undefined
  const settings: DesignSettings = {
    v: DESIGN_SETTINGS_VERSION,
    tokens: record,
    ...(tweaks === undefined ? {} : { tweaks }),
    ...(screen === undefined ? {} : { screen }),
    ...(state === undefined ? {} : { state }),
  }
  return {
    ok: true,
    tokens: Object.entries(record).map(([id, value]) => ({ id, value })),
    record,
    settings,
  }
}

/** Parse a plain token map for `data-dp-tokens`-style JSON (`tweak.` ids rejected). */
export function parseTokensJson(text: string): ParsedTokens | TokenParseError {
  const parsed = parseDesignSettings(text)
  if (!parsed.ok) return parsed
  const tokens = parsed.tokens.filter((entry) => !entry.id.startsWith('tweak.'))
  const record: Record<string, string> = {}
  for (const entry of tokens) record[entry.id] = entry.value
  return { ok: true, tokens, record, settings: { ...parsed.settings, tokens: record } }
}

/** Whether a token id is a Tweak-derived token id. */
export function isTweakTokenId(id: string): boolean {
  return id.startsWith('tweak.')
}

/** Extract `{groupId, controlId}` from a `tweak.<groupId>.<controlId>` id. */
export function parseTweakTokenId(id: string): { groupId: string; controlId: string } | null {
  const match = /^tweak\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(id)
  return match === null ? null : { groupId: match[1]!, controlId: match[2]! }
}
