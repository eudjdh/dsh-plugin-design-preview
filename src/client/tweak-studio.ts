/**
 * Pure model for the Tweak studio.
 *
 * The frame keeps the authored state objects; the studio works on descriptor
 * snapshots (`TweakGroup[]`) and records changes as plain control-id → value
 * maps. This module owns everything that can be unit-tested without React or a
 * frame: descriptor normalisation, clamping/validation, JSON and URL
 * round-trips, undo/redo history, defaults/A-B compare and building the review
 * capture (`CommentInteraction`) from descriptors.
 *
 * Descriptor extras: `defaultValue` and `bindingKey` are client-side fields on
 * Tweak controls posted by `src/client/bridge/tweak.ts`; shared types stay
 * untouched and older consumers ignore them.
 */
import { MAX_CAPTURED_CONTROLS } from '../shared/constants.ts'
import type {
  CapturedControl,
  CommentInteraction,
  TweakControl,
  TweakGroup,
  WidgetState,
} from '../shared/types.ts'

export type TweakValue = number | string | boolean
export type TweakValues = Readonly<Record<string, TweakValue>>

/** Extended Tweak control descriptor (client-side extras, see module doc). */
export type StudioTweakControl = TweakControl & {
  readonly defaultValue?: TweakValue
  readonly bindingKey?: string
}

export type StudioTweakGroup = Omit<TweakGroup, 'controls'> & {
  readonly controls: readonly StudioTweakControl[]
}

export interface TweakDescriptor {
  readonly groupId: string
  readonly groupLabel: string
  readonly groupVisible: boolean
  readonly controlId: string
  readonly label: string
  readonly kind: TweakControl['kind']
  /** Current authored value, normalised (numbers finite, colours lowercase #rrggbb). */
  readonly value: TweakValue
  /** Authored default used for compare/reset/show-defaults. */
  readonly defaultValue: TweakValue
  readonly min?: number
  readonly max?: number
  readonly step?: number
  readonly unit?: string
  readonly options?: readonly { readonly label: string; readonly value: string }[]
  readonly bindingKey?: string
}

export interface TweakGroupInfo {
  readonly id: string
  readonly label: string
  readonly visible: boolean
  readonly controlIds: readonly string[]
}

export interface TweakDescriptorSet {
  readonly list: readonly TweakDescriptor[]
  readonly byId: ReadonlyMap<string, TweakDescriptor>
  readonly byGroup: ReadonlyMap<string, readonly TweakDescriptor[]>
  readonly groups: readonly TweakGroupInfo[]
}

// ---- validation / normalisation -------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/**
 * Normalise a colour to lowercase `#rrggbb`. Accepts `#rgb`, `#rrggbb` and the
 * same forms without `#` (the hex input is forgiving); returns undefined for
 * anything else.
 */
export function normalizeColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  let hex = value.trim().toLowerCase()
  if (hex.length === 0) return undefined
  if (!hex.startsWith('#')) hex = `#${hex}`
  if (/^#[0-9a-f]{3}$/.test(hex)) {
    hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
  }
  return /^#[0-9a-f]{6}$/.test(hex) ? hex : undefined
}

export interface NormalizedTweakValue {
  readonly value: TweakValue
  readonly normalized: boolean
}

/**
 * Validate one raw value against its descriptor. Sliders clamp to min/max,
 * colours normalise to `#rrggbb`, toggles require a boolean and selects require
 * one of the declared option values. Returns undefined when the value must be
 * rejected (callers ignore rejected entries).
 */
export function normalizeTweakValue(descriptor: TweakDescriptor, raw: unknown): NormalizedTweakValue | undefined {
  switch (descriptor.kind) {
    case 'slider': {
      let numeric: number
      if (typeof raw === 'number') numeric = raw
      else if (typeof raw === 'string' && raw.trim().length > 0) numeric = Number(raw)
      else return undefined
      if (!Number.isFinite(numeric)) return undefined
      const min = descriptor.min ?? 0
      const max = descriptor.max ?? 100
      const value = Math.min(max, Math.max(min, numeric))
      return { value, normalized: value !== numeric }
    }
    case 'color': {
      const normalized = normalizeColor(raw)
      if (normalized === undefined) return undefined
      return {
        value: normalized,
        normalized: typeof raw !== 'string' || raw.trim().toLowerCase() !== normalized,
      }
    }
    case 'toggle':
      return typeof raw === 'boolean' ? { value: raw, normalized: false } : undefined
    case 'select': {
      if (typeof raw !== 'string') return undefined
      const option = (descriptor.options ?? []).find((entry) => entry.value === raw)
      if (!option) return undefined
      return { value: raw, normalized: false }
    }
  }
}

function numericOr(value: unknown, fallback: number): number {
  if (isFiniteNumber(value)) return value
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

/** Build one descriptor (normalised current value + authored default). */
export function describeControl(group: TweakGroup, control: TweakControl): TweakDescriptor {
  const extended = control as StudioTweakControl
  const base = {
    groupId: group.id,
    groupLabel: group.label,
    groupVisible: group.visible,
    controlId: control.id,
    label: control.label,
    ...(extended.bindingKey === undefined ? {} : { bindingKey: extended.bindingKey }),
  }
  switch (control.kind) {
    case 'slider': {
      const min = isFiniteNumber(control.min) ? control.min : 0
      const max = isFiniteNumber(control.max) ? control.max : 100
      const step = isFiniteNumber(control.step) && control.step > 0 ? control.step : 1
      const value = numericOr(control.value, min)
      const defaultValue = numericOr(extended.defaultValue, value)
      return {
        ...base,
        kind: 'slider',
        value,
        defaultValue,
        min,
        max,
        step,
        ...(control.unit === undefined ? {} : { unit: control.unit }),
      }
    }
    case 'toggle': {
      const value = Boolean(control.value)
      const defaultValue = extended.defaultValue === undefined ? value : Boolean(extended.defaultValue)
      return { ...base, kind: 'toggle', value, defaultValue }
    }
    case 'color': {
      const value = normalizeColor(control.value) ?? String(control.value ?? '#000000')
      const defaultValue = normalizeColor(extended.defaultValue) ?? value
      return { ...base, kind: 'color', value, defaultValue }
    }
    case 'select': {
      const options = Array.isArray(control.options)
        ? control.options.slice(0, 64).map((option) => ({ label: String(option.label), value: String(option.value) }))
        : []
      const value = String(control.value ?? '')
      const defaultValue = extended.defaultValue === undefined ? value : String(extended.defaultValue)
      return { ...base, kind: 'select', value, defaultValue, options }
    }
  }
}

/** Flatten Tweak groups into descriptors + lookup maps. */
export function describeTweaks(groups: readonly TweakGroup[]): TweakDescriptorSet {
  const list: TweakDescriptor[] = []
  const byId = new Map<string, TweakDescriptor>()
  const byGroup = new Map<string, TweakDescriptor[]>()
  const groupInfo: TweakGroupInfo[] = []
  for (const group of groups) {
    const descriptors: TweakDescriptor[] = []
    for (const control of group.controls) {
      const descriptor = describeControl(group, control)
      descriptors.push(descriptor)
      list.push(descriptor)
      byId.set(descriptor.controlId, descriptor)
    }
    byGroup.set(group.id, descriptors)
    groupInfo.push({
      id: group.id,
      label: group.label,
      visible: group.visible,
      controlIds: descriptors.map((descriptor) => descriptor.controlId),
    })
  }
  return { list, byId, byGroup, groups: groupInfo }
}

/** Authored defaults for every known control. */
export function defaultTweakValues(descriptors: TweakDescriptorSet): Record<string, TweakValue> {
  const values: Record<string, TweakValue> = {}
  for (const descriptor of descriptors.list) values[descriptor.controlId] = descriptor.defaultValue
  return values
}

/** Current values = descriptor values with local pending overrides applied. */
export function currentTweakValues(
  descriptors: TweakDescriptorSet,
  overrides?: Readonly<Record<string, TweakValue>>,
): Record<string, TweakValue> {
  const values: Record<string, TweakValue> = {}
  for (const descriptor of descriptors.list) {
    values[descriptor.controlId] = overrides?.[descriptor.controlId] ?? descriptor.value
  }
  return values
}

export function tweakValuesEqual(left: TweakValues | undefined, right: TweakValues | undefined): boolean {
  if (left === right) return true
  if (left === undefined || right === undefined) return false
  const leftKeys = Object.keys(left)
  const rightKeys = Object.keys(right)
  if (leftKeys.length !== rightKeys.length) return false
  return leftKeys.every((key) => Object.is(left[key], right[key]))
}

export interface TweakUpdate {
  readonly groupId: string
  readonly controlId: string
  readonly value: TweakValue
}

/** Updates needed to move from one value map to another (defaults fill gaps). */
export function diffTweakValues(
  descriptors: TweakDescriptorSet,
  from: TweakValues,
  to: TweakValues,
): TweakUpdate[] {
  const updates: TweakUpdate[] = []
  for (const descriptor of descriptors.list) {
    const current = from[descriptor.controlId] ?? descriptor.defaultValue
    const target = to[descriptor.controlId] ?? descriptor.defaultValue
    if (Object.is(current, target)) continue
    updates.push({ groupId: descriptor.groupId, controlId: descriptor.controlId, value: target })
  }
  return updates
}

/** Descriptors whose current value differs from the authored default. */
export function changedFromDefaults(
  descriptors: TweakDescriptorSet,
  values: TweakValues,
): TweakDescriptor[] {
  return descriptors.list.filter(
    (descriptor) => !Object.is(values[descriptor.controlId] ?? descriptor.defaultValue, descriptor.defaultValue),
  )
}

/** Human label for a select value (falls back to the raw value). */
export function tweakOptionLabel(descriptor: TweakDescriptor, value: TweakValue): string {
  if (descriptor.kind !== 'select') return String(value)
  return (descriptor.options ?? []).find((option) => option.value === value)?.label ?? String(value)
}

// ---- JSON / URL round-trip -------------------------------------------------

/** Compact wire shape shared by JSON import/export and the URL hash. */
export interface TweakPayload {
  readonly v: 1
  /** Design basename; lets a shared URL only apply to the design it came from. */
  readonly d?: string
  /** Control id → raw value (validated/clamped on apply). */
  readonly c: Readonly<Record<string, unknown>>
}

export interface TweakApplyResult {
  /** Accepted, normalised values keyed by control id. */
  readonly values: Record<string, TweakValue>
  /** Accepted values that differ from the current descriptor values. */
  readonly updates: readonly TweakUpdate[]
  readonly applied: number
  readonly ignored: number
  readonly clamped: number
  readonly unknown: readonly string[]
  readonly invalid: readonly string[]
}

/**
 * Validate, clamp and normalise a payload against the current descriptors.
 * Unknown control ids and invalid values are ignored and reported; clamped or
 * normalised values (slider range, colour case/expansion) are counted.
 */
export function applyTweakPayload(descriptors: TweakDescriptorSet, payload: TweakPayload): TweakApplyResult {
  const values: Record<string, TweakValue> = {}
  const updates: TweakUpdate[] = []
  const unknown: string[] = []
  const invalid: string[] = []
  let applied = 0
  let clamped = 0
  for (const [controlId, raw] of Object.entries(payload.c)) {
    const descriptor = descriptors.byId.get(controlId)
    if (descriptor === undefined) {
      unknown.push(controlId)
      continue
    }
    const normalized = normalizeTweakValue(descriptor, raw)
    if (normalized === undefined) {
      invalid.push(controlId)
      continue
    }
    values[controlId] = normalized.value
    applied += 1
    if (normalized.normalized) clamped += 1
    if (!Object.is(normalized.value, descriptor.value)) {
      updates.push({ groupId: descriptor.groupId, controlId, value: normalized.value })
    }
  }
  return { values, updates, applied, ignored: unknown.length + invalid.length, clamped, unknown, invalid }
}

function currentValuesFrom(descriptors: TweakDescriptorSet, values: TweakValues): Record<string, TweakValue> {
  const out: Record<string, TweakValue> = {}
  for (const descriptor of descriptors.list) {
    out[descriptor.controlId] = values[descriptor.controlId] ?? descriptor.defaultValue
  }
  return out
}

/** Compact payload for the URL (changed values only by default) or full state. */
export function buildTweakPayload(
  descriptors: TweakDescriptorSet,
  values: TweakValues,
  options: { readonly design?: string; readonly changedOnly?: boolean } = {},
): TweakPayload {
  const all = currentValuesFrom(descriptors, values)
  const c: Record<string, TweakValue> = {}
  for (const descriptor of descriptors.list) {
    const value = all[descriptor.controlId]!
    if (options.changedOnly === true && Object.is(value, descriptor.defaultValue)) continue
    c[descriptor.controlId] = value
  }
  const design = options.design?.trim()
  return {
    v: 1,
    ...(design === undefined || design.length === 0 ? {} : { d: design.slice(0, 200) }),
    c,
  }
}

/**
 * Extra shared-setting sections carried through the Tweak JSON alongside the
 * Tweak values, so `{v:1, tokens?, tweaks, screen?, state?}` round-trips
 * between the Tweak studio and the design-tokens panel (see `shared/tokens.ts`).
 */
export interface TweakSettingsExtras {
  readonly tokens?: Readonly<Record<string, string>>
  readonly screen?: string
  readonly state?: string
}

/**
 * Readable JSON document exported by the Tweak studio. It is both the legacy
 * readable shape (`version` + `controls`) and a shared `DesignSettings`
 * envelope (`v: 1` + `tweaks`) with optional tokens/screen/state extras, so
 * the same file round-trips through the Tweak studio and the tokens panel.
 */
export interface TweakJsonDocument extends TweakSettingsExtras {
  readonly version: 1
  readonly v: 1
  readonly design?: string
  /** Tweak control id → current value (readable alias). */
  readonly controls: Record<string, TweakValue>
  /** Tweak control id → current value (shared DesignSettings alias). */
  readonly tweaks: Record<string, TweakValue>
}

export function exportTweakDocument(
  descriptors: TweakDescriptorSet,
  values: TweakValues,
  design?: string,
  extras: TweakSettingsExtras = {},
): TweakJsonDocument {
  const tokens = sanitizeTokensRecord(extras.tokens)
  const controls = currentValuesFrom(descriptors, values)
  return {
    version: 1,
    v: 1,
    ...(design === undefined || design.length === 0 ? {} : { design: design.slice(0, 200) }),
    ...(tokens === undefined ? {} : { tokens }),
    controls,
    tweaks: { ...controls },
    ...(extras.screen === undefined || extras.screen.length === 0 ? {} : { screen: extras.screen.slice(0, 120) }),
    ...(extras.state === undefined || extras.state.length === 0 ? {} : { state: extras.state.slice(0, 64) }),
  }
}

function sanitizeTokensRecord(value: unknown): Record<string, string> | undefined {
  if (!isRecord(value)) return undefined
  const tokens: Record<string, string> = {}
  let count = 0
  for (const [key, raw] of Object.entries(value)) {
    if (count >= 256) break
    if (key.length === 0 || key.length > 160) continue
    if (typeof raw === 'string') tokens[key] = raw.slice(0, 400)
    else if (typeof raw === 'number' && Number.isFinite(raw)) tokens[key] = String(raw)
    else if (typeof raw === 'boolean') tokens[key] = String(raw)
    else continue
    count += 1
  }
  return Object.keys(tokens).length > 0 ? tokens : undefined
}

/** Pretty JSON text for copy/download and the studio textarea. */
export function stringifyTweakJson(
  descriptors: TweakDescriptorSet,
  values: TweakValues,
  design?: string,
  extras: TweakSettingsExtras = {},
): string {
  return `${JSON.stringify(exportTweakDocument(descriptors, values, design, extras), null, 2)}\n`
}

export type TweakJsonError = 'invalid-json' | 'invalid-shape' | 'unsupported-version'
export type TweakJsonParseResult =
  | { readonly ok: true; readonly payload: TweakPayload; readonly extras: TweakSettingsExtras }
  | { readonly ok: false; readonly error: TweakJsonError }

const MAX_PAYLOAD_ENTRIES = 500
const MAX_JSON_TEXT = 200_000

function tweakControlsOf(record: Record<string, unknown>): Record<string, unknown> | undefined {
  const nested = record['controls'] ?? record['c']
  if (isRecord(nested)) return nested
  // Shared DesignSettings: `tweaks` may be a flat control map or a nested payload.
  const tweaks = record['tweaks']
  if (isRecord(tweaks)) {
    const inner = tweaks['controls'] ?? tweaks['c']
    if (isRecord(inner)) return inner
    return tweaks
  }
  return undefined
}

function extrasOf(record: Record<string, unknown>): TweakSettingsExtras {
  const tokens = sanitizeTokensRecord(record['tokens'])
  const screen = typeof record['screen'] === 'string' && record['screen'].trim().length > 0
    ? record['screen'].trim().slice(0, 120)
    : undefined
  const state = typeof record['state'] === 'string' && record['state'].trim().length > 0
    ? record['state'].trim().slice(0, 64)
    : undefined
  return {
    ...(tokens === undefined ? {} : { tokens }),
    ...(screen === undefined ? {} : { screen }),
    ...(state === undefined ? {} : { state }),
  }
}

/**
 * Parse an imported JSON document. Accepts:
 * - the studio's shared-settings export `{v:1, design?, tokens?, tweaks:{...}, screen?, state?}`;
 * - `{version:1, design?, controls:{...}}` or `{v:1, d?, c:{...}}` (compact);
 * - a bare `{tweaks:{controls:{...}}}` payload.
 * Unknown top-level fields are ignored; tokens/screen/state are returned as
 * extras so the caller can hand them to the design-depth panel.
 */
export function parseTweakJson(text: string): TweakJsonParseResult {
  const raw = text.trim()
  if (raw.length === 0 || raw.length > MAX_JSON_TEXT) return { ok: false, error: 'invalid-json' }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, error: 'invalid-json' }
  }
  if (!isRecord(parsed)) return { ok: false, error: 'invalid-shape' }
  const version = parsed['version'] ?? parsed['v']
  if (version !== undefined && version !== 1) return { ok: false, error: 'unsupported-version' }
  const controlsRaw = tweakControlsOf(parsed)
  if (!isRecord(controlsRaw)) return { ok: false, error: 'invalid-shape' }
  const entries = Object.entries(controlsRaw)
  if (entries.length > MAX_PAYLOAD_ENTRIES) return { ok: false, error: 'invalid-shape' }
  const tweaksRecord = isRecord(parsed['tweaks']) ? parsed['tweaks'] : undefined
  const designRaw = parsed['design'] ?? parsed['d'] ?? tweaksRecord?.['design'] ?? tweaksRecord?.['d']
  const design = typeof designRaw === 'string' && designRaw.trim().length > 0 ? designRaw.trim().slice(0, 200) : undefined
  return {
    ok: true,
    payload: {
      v: 1,
      ...(design === undefined ? {} : { d: design }),
      c: Object.fromEntries(entries),
    },
    extras: extrasOf(parsed),
  }
}

/**
 * Extract Tweak values from a shared `DesignSettings` object (the tokens panel
 * delegates a full settings import here when it carries `tweaks`).
 */
export function parseTweakSettings(settings: { readonly tweaks?: unknown; readonly [key: string]: unknown }): TweakPayload | null {
  if (settings.tweaks === undefined) return null
  const fake: Record<string, unknown> = { v: 1, tweaks: settings.tweaks }
  const controls = tweakControlsOf(fake)
  if (!isRecord(controls)) return null
  const entries = Object.entries(controls)
  if (entries.length > MAX_PAYLOAD_ENTRIES) return null
  const nested = isRecord(settings.tweaks) ? settings.tweaks : {}
  const designRaw = nested['design'] ?? nested['d']
  const design = typeof designRaw === 'string' && designRaw.trim().length > 0 ? designRaw.trim().slice(0, 200) : undefined
  return { v: 1, ...(design === undefined ? {} : { d: design }), c: Object.fromEntries(entries) }
}

// ---- URL encoding ----------------------------------------------------------

/** Hash/query parameter carrying the shared Tweak state. */
export const TWEAK_URL_PARAM = 'dp-tweak'
/** Refuse to write URLs longer than this; JSON export is the fallback. */
export const MAX_TWEAK_URL_PAYLOAD = 4096

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlDecode(value: string): Uint8Array | undefined {
  try {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/')
    const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4))
    return Uint8Array.from(binary, (character) => character.charCodeAt(0))
  } catch {
    return undefined
  }
}

/** Encode a payload as unpadded base64url UTF-8 JSON. */
export function encodeTweakPayload(payload: TweakPayload): string {
  const compact = {
    v: 1,
    ...(payload.d === undefined || payload.d.length === 0 ? {} : { d: payload.d }),
    c: payload.c,
  }
  return base64UrlEncode(new TextEncoder().encode(JSON.stringify(compact)))
}

function sanitizePayload(value: unknown): TweakPayload | null {
  if (!isRecord(value)) return null
  const version = value['v'] ?? value['version']
  if (version !== undefined && version !== 1) return null
  const controls = value['c'] ?? value['controls']
  if (!isRecord(controls)) return null
  const entries = Object.entries(controls)
  if (entries.length > MAX_PAYLOAD_ENTRIES) return null
  const c: Record<string, unknown> = {}
  for (const [key, raw] of entries) {
    if (key.length === 0 || key.length > 200) continue
    if (typeof raw === 'boolean' || isFiniteNumber(raw)) c[key] = raw
    else if (typeof raw === 'string' && raw.length <= 500) c[key] = raw
    // Non-primitive payload values are dropped rather than trusted from a URL.
  }
  const designRaw = value['d'] ?? value['design']
  const design = typeof designRaw === 'string' && designRaw.trim().length > 0 ? designRaw.trim().slice(0, 200) : undefined
  return { v: 1, ...(design === undefined ? {} : { d: design }), c }
}

/**
 * Decode a URL payload. Accepts base64url JSON (what `encodeTweakPayload`
 * produces), URL-encoded JSON and raw JSON; malformed or truncated input
 * returns null instead of throwing.
 */
export function decodeTweakPayload(encoded: string): TweakPayload | null {
  const raw = encoded.trim()
  if (raw.length === 0 || raw.length > MAX_TWEAK_URL_PAYLOAD * 3) return null
  let json: string
  if (raw.startsWith('{') || raw.startsWith('%7B') || raw.startsWith('%7b')) {
    try {
      json = decodeURIComponent(raw)
    } catch {
      return null
    }
  } else {
    const bytes = base64UrlDecode(raw)
    if (bytes === undefined) return null
    try {
      json = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      return null
    }
  }
  if (json.length > MAX_JSON_TEXT) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return null
  }
  return sanitizePayload(parsed)
}

export interface TweakUrlBuild {
  readonly ok: boolean
  readonly url: string
  readonly reason?: 'too-long' | 'invalid-url'
}

/**
 * Write the payload into the URL hash as `#dp-tweak=<encoded>`, preserving any
 * other query/hash parameters and removing an older `dp-tweak`. The hash is
 * used because DSH's Web app does not route on it and it is never sent to the
 * server.
 */
export function buildTweakUrl(href: string, payload: TweakPayload): TweakUrlBuild {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return { ok: false, url: href, reason: 'invalid-url' }
  }
  const encoded = encodeTweakPayload(payload)
  if (encoded.length > MAX_TWEAK_URL_PAYLOAD) return { ok: false, url: href, reason: 'too-long' }
  const hash = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash
  const parts = hash
    .split('&')
    .filter((part) => part.length > 0 && !part.startsWith(`${TWEAK_URL_PARAM}=`))
  parts.push(`${TWEAK_URL_PARAM}=${encoded}`)
  url.hash = parts.join('&')
  url.searchParams.delete(TWEAK_URL_PARAM)
  return { ok: true, url: url.href }
}

/** Remove any Tweak payload from a URL's hash and query, preserving the rest. */
export function clearTweakUrl(href: string): string {
  try {
    const url = new URL(href)
    const hash = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash
    const parts = hash
      .split('&')
      .filter((part) => part.length > 0 && !part.startsWith(`${TWEAK_URL_PARAM}=`))
    url.hash = parts.join('&')
    url.searchParams.delete(TWEAK_URL_PARAM)
    return url.href
  } catch {
    return href
  }
}

export interface TweakUrlRead {
  readonly payload: TweakPayload
  readonly raw: string
  readonly source: 'hash' | 'query'
}

/** Read a shared payload from the hash (preferred) or query string. */
export function readTweakUrl(href: string): TweakUrlRead | null {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return null
  }
  const hash = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash
  for (const part of hash.split('&')) {
    const separator = part.indexOf('=')
    if (separator < 0) continue
    if (part.slice(0, separator) !== TWEAK_URL_PARAM) continue
    let raw = part.slice(separator + 1)
    try {
      raw = decodeURIComponent(raw)
    } catch {
      // Keep the raw value; the decoder tolerates malformed input.
    }
    const payload = decodeTweakPayload(raw)
    if (payload !== null) return { payload, raw, source: 'hash' }
    return null
  }
  const query = url.searchParams.get(TWEAK_URL_PARAM)
  if (query !== null) {
    const payload = decodeTweakPayload(query)
    if (payload !== null) return { payload, raw: query, source: 'query' }
  }
  return null
}

/** Whether a shared payload applies to the given design basename. */
export function urlPayloadMatchesDesign(payload: TweakPayload, designKey: string | undefined): boolean {
  if (payload.d === undefined || payload.d.length === 0) return true
  if (designKey === undefined || designKey.length === 0) return true
  return payload.d === designKey
}

/** Basename of a file path, decoded; used as the URL design scope and JSON label. */
export function designBasename(path: string | undefined, fallback = ''): string {
  if (path === undefined) return fallback
  const clean = path.split(/[?#]/, 1)[0] ?? path
  const slash = Math.max(clean.lastIndexOf('/'), clean.lastIndexOf('\\'))
  const name = clean.slice(slash + 1)
  try {
    return decodeURIComponent(name) || fallback
  } catch {
    return name || fallback
  }
}

/** File name used for JSON download (`<design-stem>-tweaks.json`). */
export function tweakFileName(design: string | undefined): string {
  const base = designBasename(design, 'design')
  const stem = base
    .replace(/\.design\.html?$/i, '')
    .replace(/\.html?$/i, '')
    .replace(/[^\w.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `${stem.length > 0 ? stem : 'design'}-tweaks.json`
}

// ---- undo/redo history -----------------------------------------------------

export const TWEAK_HISTORY_LIMIT = 100
/** Slider/hex/number changes within this window coalesce into one step. */
export const TWEAK_COALESCE_MS = 600

export interface TweakHistory {
  readonly entries: readonly TweakValues[]
  readonly index: number
  readonly lastKey?: string
  readonly lastAt: number
}

export function initialHistory(values: TweakValues): TweakHistory {
  return { entries: [values], index: 0, lastAt: 0 }
}

export interface RecordHistoryOptions {
  readonly coalesceKey?: string
  readonly now?: number
  readonly limit?: number
}

/**
 * Record a new state. A source that passes the same `coalesceKey` within
 * `TWEAK_COALESCE_MS` (slider drag, typing a number/hex) updates the current
 * step instead of pushing a new one, so one drag is one undo step.
 */
export function recordHistory(
  history: TweakHistory,
  next: TweakValues,
  options: RecordHistoryOptions = {},
): TweakHistory {
  const now = options.now ?? Date.now()
  const limit = options.limit ?? TWEAK_HISTORY_LIMIT
  const coalesceKey = options.coalesceKey
  if (history.entries.length === 0) {
    return { entries: [next], index: 0, ...(coalesceKey === undefined ? {} : { lastKey: coalesceKey }), lastAt: now }
  }
  const index = Math.min(Math.max(history.index, 0), history.entries.length - 1)
  const current = history.entries[index]!
  if (
    coalesceKey !== undefined &&
    history.lastKey === coalesceKey &&
    index > 0 &&
    index === history.entries.length - 1 &&
    now - history.lastAt <= TWEAK_COALESCE_MS
  ) {
    if (tweakValuesEqual(current, next)) return { ...history, index, lastKey: coalesceKey, lastAt: now }
    const entries = [...history.entries]
    entries[index] = next
    return { entries, index, lastKey: coalesceKey, lastAt: now }
  }
  if (tweakValuesEqual(current, next)) return history
  const entries = [...history.entries.slice(0, index + 1), next]
  const capped = entries.length > limit ? entries.slice(entries.length - limit) : entries
  return { entries: capped, index: capped.length - 1, ...(coalesceKey === undefined ? {} : { lastKey: coalesceKey }), lastAt: now }
}

export interface HistoryStep {
  readonly history: TweakHistory
  readonly values: TweakValues | undefined
}

export function undoHistory(history: TweakHistory): HistoryStep {
  if (history.entries.length === 0 || history.index <= 0) return { history, values: undefined }
  const index = history.index - 1
  return { history: { entries: history.entries, index, lastAt: 0 }, values: history.entries[index] }
}

export function redoHistory(history: TweakHistory): HistoryStep {
  if (history.entries.length === 0 || history.index >= history.entries.length - 1) return { history, values: undefined }
  const index = history.index + 1
  return { history: { entries: history.entries, index, lastAt: 0 }, values: history.entries[index] }
}

// ---- review capture --------------------------------------------------------

/**
 * Build `CommentInteraction.controls` from the current descriptors, mirroring
 * `TweakRegistry.capture()` (visible groups only, ambiguous binding keys
 * dropped, bounded values and count). `bindingKey` comes from the descriptor
 * extras so `locate` can restore the values through the existing `scroll-to`
 * path without a new frame message.
 */
export function capturedControlsFromGroups(groups: readonly TweakGroup[]): CapturedControl[] {
  const controls: CapturedControl[] = []
  for (const group of groups) {
    if (group.visible === false) continue
    for (const control of group.controls) {
      const extended = control as StudioTweakControl
      if (extended.bindingKey !== undefined && extended.bindingKey.length > 1_200) continue
      const value = control.value
      if (typeof value === 'number' ? !Number.isFinite(value) : typeof value === 'string' && value.length > 200) continue
      controls.push({
        groupId: group.id,
        controlId: control.id,
        ...(extended.bindingKey === undefined ? {} : { bindingKey: extended.bindingKey }),
        label: `${group.label} / ${control.label}`.slice(0, 200),
        value,
        ...(control.kind === 'slider' && control.unit !== undefined ? { unit: control.unit.slice(0, 24) } : {}),
      })
    }
  }
  const counts = new Map<string, number>()
  for (const control of controls) {
    if (control.bindingKey === undefined) continue
    counts.set(control.bindingKey, (counts.get(control.bindingKey) ?? 0) + 1)
  }
  return controls
    .filter((control) => control.bindingKey === undefined || counts.get(control.bindingKey) === 1)
    .slice(0, MAX_CAPTURED_CONTROLS)
}

/**
 * Snapshot the current Tweak state (and the widget state when present) for a
 * review comment/draft. Returns undefined when neither has any content, so the
 * caller can omit an empty interaction from shape-only drafts.
 */
export function captureTweakInteraction(
  groups: readonly TweakGroup[],
  widgetState: WidgetState | undefined,
): CommentInteraction | undefined {
  const controls = capturedControlsFromGroups(groups)
  const state: WidgetState = widgetState ?? null
  const hasWidgetState = state !== null && Object.keys(state).length > 0
  if (controls.length === 0 && !hasWidgetState) return undefined
  return { controls, widgetState: state }
}

/** Duration/key used for coalescing a control change into one history step. */
export function coalesceKeyFor(descriptor: TweakDescriptor, source: 'range' | 'number' | 'hex' | 'color' | 'toggle' | 'select'): string | undefined {
  switch (source) {
    case 'range':
    case 'number':
      return descriptor.kind === 'slider' ? `slider:${descriptor.controlId}` : undefined
    case 'hex':
    case 'color':
      return descriptor.kind === 'color' ? `color:${descriptor.controlId}` : undefined
    default:
      return undefined
  }
}

export { isRecord as isTweakRecord }
