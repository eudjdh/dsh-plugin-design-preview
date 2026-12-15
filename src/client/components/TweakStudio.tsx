/**
 * Tweak studio: a lookdev-like panel over the host-rendered `Tweak` controls.
 *
 * The design's state objects stay in the frame; the studio edits them through
 * `tweak-set` / `tweak-reset` messages and keeps a local pending overlay so a
 * controlled range/color/number input never snaps back under the pointer while
 * the echo is in flight. On top of the 0.4.0 controls it adds:
 * - undo/redo with coalesced slider/number/hex drags (Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z);
 * - reset-all and per-group reset (legacy `复位` label preserved);
 * - dual range + number sliders, color picker + hex input;
 * - JSON export/import (copy, download, file, apply; clamped/validated);
 * - URL share link encoded in the hash (`#dp-tweak=<base64url>`);
 * - compare against authored defaults (diff + show-defaults preview) and an
 *   A/B snapshot comparison for variants;
 * - capturing the current Tweak state into the active comment/draft.
 *
 * Legacy e2e selectors are kept: `.dp-tweaks`, `.dp-tweak-group`,
 * `.dp-tweak-head`, `.dp-control`, `input[type=range|color|checkbox]`, `select`
 * (only control selects), `复位`, `.dp-sheet-head`, close button `关闭`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, ReactElement } from 'react'
import type { TweakGroup, VariantState } from '../../shared/types.ts'
import type { Translate } from '../platform.ts'
import {
  TWEAK_COALESCE_MS,
  applyTweakPayload,
  buildTweakPayload,
  buildTweakUrl,
  changedFromDefaults,
  clearTweakUrl,
  coalesceKeyFor,
  currentTweakValues,
  defaultTweakValues,
  describeTweaks,
  diffTweakValues,
  initialHistory,
  normalizeColor,
  normalizeTweakValue,
  parseTweakJson,
  recordHistory,
  redoHistory,
  stringifyTweakJson,
  tweakFileName,
  tweakOptionLabel,
  tweakValuesEqual,
  undoHistory,
} from '../tweak-studio.ts'
import type {
  TweakApplyResult,
  TweakDescriptor,
  TweakDescriptorSet,
  TweakHistory,
  TweakJsonError,
  TweakSettingsExtras,
  TweakUpdate,
  TweakValue,
  TweakValues,
} from '../tweak-studio.ts'
import { Icon } from './Icon.tsx'

type Section = 'json' | 'url' | 'compare' | null
type ChangeSource = 'range' | 'number' | 'hex' | 'color' | 'toggle' | 'select'
type Message = { readonly text: string; readonly tone: 'info' | 'error' }

interface PendingOverride {
  readonly value: TweakValue
  readonly at: number
}

export interface TweakStudioProps {
  readonly t: Translate
  readonly groups: readonly TweakGroup[]
  /** Design basename; scopes the share URL and names the JSON file. */
  readonly designKey?: string
  /** Current carousel variant, for A/B compare context. */
  readonly variant?: VariantState | null
  /** Label of the active draft/comment target for "capture into comment". */
  readonly captureTarget?: string | null
  /** Changing this clears history (e.g. frame reloaded for another revision). */
  readonly resetKey?: string
  /**
   * Bumped by the surface when Tweak state changed outside the studio (shared
   * URL restore, locate). Drops pending local overrides so external values win
   * immediately instead of waiting for the stale-override timeout.
   */
  readonly externalEpoch?: number
  readonly onSet: (groupId: string, controlId: string, value: TweakValue) => void
  readonly onReset: (groupId: string) => void
  readonly onCapture?: () => void
  /** Switch the carousel variant (used when applying an A snapshot captured on another variant). */
  readonly onSelectVariant?: (variant: string) => void
  readonly onClose: () => void
  readonly onToast?: (text: string, tone?: 'info' | 'error') => void
  /** Clipboard writer; overridable in tests. */
  readonly copyText?: (text: string) => Promise<boolean>
  /** Tokens/screen/state carried through the shared settings JSON export. */
  readonly extraSettings?: TweakSettingsExtras
  /** Receives tokens/screen/state when an imported shared settings JSON carries them. */
  readonly onImportSettings?: (extras: TweakSettingsExtras) => void
}

async function defaultCopyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to the manual-copy fallback.
  }
  return false
}

function downloadTextFile(filename: string, text: string): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.rel = 'noopener'
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    return true
  } catch {
    return false
  }
}

function formatValue(t: Translate, descriptor: TweakDescriptor, value: TweakValue): string {
  switch (descriptor.kind) {
    case 'slider':
      return `${String(value)}${descriptor.unit ?? ''}`
    case 'toggle':
      return value ? t('tweaks.on') : t('tweaks.off')
    case 'select':
      return tweakOptionLabel(descriptor, value)
    default:
      return String(value)
  }
}

function controlValueText(t: Translate, descriptor: TweakDescriptor, value: TweakValue): string {
  return `${descriptor.groupLabel} / ${descriptor.label}: ${formatValue(t, descriptor, value)}`
}

// ---- one control row -------------------------------------------------------

function ControlRow({
  t,
  descriptor,
  value,
  disabled,
  onChange,
}: {
  readonly t: Translate
  readonly descriptor: TweakDescriptor
  readonly value: TweakValue
  readonly disabled: boolean
  readonly onChange: (descriptor: TweakDescriptor, raw: unknown, source: ChangeSource) => boolean
}): ReactElement {
  const id = `${descriptor.groupId}-${descriptor.controlId}`
  const [draft, setDraft] = useState<string | null>(null)
  const [hexDraft, setHexDraft] = useState<string | null>(null)

  switch (descriptor.kind) {
    case 'slider': {
      const numeric = Number(value)
      const shown = Number.isFinite(numeric) ? numeric : (descriptor.min ?? 0)
      const display = draft ?? String(shown)
      return (
        <div className="dp-control dp-tweak-control" data-dp-control={descriptor.controlId} data-dp-control-kind="slider">
          <div className="dp-control-label">
            <label htmlFor={`${id}-range`}>{descriptor.label}</label>
            <span className="dp-tweak-number-wrap">
              <input
                className="dp-tweak-number"
                data-dp-tweak-number={descriptor.controlId}
                type="number"
                min={descriptor.min}
                max={descriptor.max}
                step={descriptor.step}
                value={display}
                disabled={disabled}
                aria-label={`${descriptor.label} ${t('tweaks.numberLabel')}`}
                onChange={(event) => {
                  const raw = event.target.value
                  setDraft(raw)
                  if (raw.trim().length === 0) return
                  const parsed = Number(raw)
                  if (Number.isFinite(parsed)) onChange(descriptor, parsed, 'number')
                }}
                onBlur={() => {
                  setDraft(null)
                  if (draft !== null && draft.trim().length > 0) {
                    const parsed = Number(draft)
                    if (Number.isFinite(parsed)) onChange(descriptor, parsed, 'number')
                  }
                }}
              />
              {descriptor.unit !== undefined && descriptor.unit.length > 0 ? (
                <span className="dp-control-value">{descriptor.unit}</span>
              ) : null}
            </span>
          </div>
          <input
            id={`${id}-range`}
            className="dp-tweak-range"
            data-dp-tweak-range={descriptor.controlId}
            type="range"
            min={descriptor.min}
            max={descriptor.max}
            step={descriptor.step}
            value={shown}
            disabled={disabled}
            aria-label={descriptor.label}
            onChange={(event) => onChange(descriptor, Number(event.target.value), 'range')}
          />
        </div>
      )
    }
    case 'color': {
      const shown = String(value)
      const hexShown = hexDraft ?? shown
      const invalid = hexDraft !== null && normalizeColor(hexDraft) === undefined
      return (
        <div className="dp-control dp-control-row dp-tweak-control" data-dp-control={descriptor.controlId} data-dp-control-kind="color">
          <label className="dp-control-label" htmlFor={`${id}-color`}>
            {descriptor.label}
          </label>
          <span className="dp-color">
            <input
              id={`${id}-color`}
              data-dp-tweak-color={descriptor.controlId}
              type="color"
              value={/^#[0-9a-f]{6}$/.test(shown) ? shown : '#000000'}
              disabled={disabled}
              aria-label={descriptor.label}
              onChange={(event) => {
                setHexDraft(null)
                onChange(descriptor, event.target.value, 'color')
              }}
            />
            <input
              className={`dp-tweak-hex${invalid ? ' is-invalid' : ''}`}
              data-dp-tweak-hex={descriptor.controlId}
              type="text"
              value={hexShown}
              maxLength={7}
              spellCheck={false}
              disabled={disabled}
              aria-label={`${descriptor.label} ${t('tweaks.hexLabel')}`}
              aria-invalid={invalid ? 'true' : undefined}
              onChange={(event) => {
                const raw = event.target.value
                setHexDraft(raw)
                const normalized = normalizeColor(raw)
                if (normalized !== undefined) onChange(descriptor, normalized, 'hex')
              }}
              onBlur={() => setHexDraft(null)}
            />
          </span>
        </div>
      )
    }
    case 'toggle':
      return (
        <div className="dp-control dp-control-row dp-tweak-control" data-dp-control={descriptor.controlId} data-dp-control-kind="toggle">
          <label className="dp-control-label" htmlFor={`${id}-toggle`}>
            {descriptor.label}
          </label>
          <input
            id={`${id}-toggle`}
            data-dp-tweak-toggle={descriptor.controlId}
            type="checkbox"
            checked={Boolean(value)}
            disabled={disabled}
            onChange={(event) => onChange(descriptor, event.target.checked, 'toggle')}
          />
        </div>
      )
    case 'select':
      return (
        <div className="dp-control dp-control-row dp-tweak-control" data-dp-control={descriptor.controlId} data-dp-control-kind="select">
          <label className="dp-control-label" htmlFor={`${id}-select`}>
            {descriptor.label}
          </label>
          <select
            id={`${id}-select`}
            data-dp-tweak-select={descriptor.controlId}
            value={String(value)}
            disabled={disabled}
            onChange={(event) => onChange(descriptor, event.target.value, 'select')}
          >
            {(descriptor.options ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      )
  }
}

// ---- main studio -----------------------------------------------------------

/**
 * Render the Tweak studio.
 * @param props - descriptors, capture target and callbacks.
 * @returns the studio element.
 */
export function TweakStudio(props: TweakStudioProps): ReactElement {
  const { t, groups, designKey } = props
  const descriptors = useMemo(() => describeTweaks(groups), [groups])
  const visibleGroups = useMemo(
    () => groups.filter((group) => group.visible && group.controls.length > 0),
    [groups],
  )
  const controlIdsKey = useMemo(() => descriptors.list.map((descriptor) => descriptor.controlId).join(','), [descriptors])

  const [pending, setPending] = useState<Record<string, PendingOverride>>({})
  const [historyState, setHistoryState] = useState<TweakHistory>({ entries: [], index: 0, lastAt: 0 })
  const [section, setSection] = useState<Section>(null)
  const [previewSaved, setPreviewSaved] = useState<TweakValues | null>(null)
  const [snapshotA, setSnapshotA] = useState<{ readonly values: TweakValues; readonly variant?: string } | null>(null)
  const [jsonText, setJsonText] = useState('')
  const [jsonDirty, setJsonDirty] = useState(false)
  const [jsonMessage, setJsonMessage] = useState<Message | null>(null)
  const [urlMessage, setUrlMessage] = useState<Message | null>(null)
  const [urlEpoch, setUrlEpoch] = useState(0)

  const panelRef = useRef<HTMLElement>(null)
  const urlInputRef = useRef<HTMLInputElement>(null)
  const previousFocusRef = useRef<Element | null>(null)
  const pendingRef = useRef<Record<string, PendingOverride>>({})
  const historyRef = useRef<TweakHistory>({ entries: [], index: 0, lastAt: 0 })
  const descriptorsRef = useRef<TweakDescriptorSet>(descriptors)
  const valuesRef = useRef<Record<string, TweakValue>>({})
  const previewSavedRef = useRef<TweakValues | null>(null)
  const historyKeyRef = useRef<string>('__unset__')
  const resetKeyRef = useRef<string>('__unset__')
  const externalEpochRef = useRef<number>(props.externalEpoch ?? 0)
  const onSetRef = useRef(props.onSet)
  const onResetRef = useRef(props.onReset)
  const onCaptureRef = useRef(props.onCapture)
  const onCloseRef = useRef(props.onClose)
  const onToastRef = useRef(props.onToast)
  const copyTextRef = useRef(props.copyText)
  const onImportSettingsRef = useRef(props.onImportSettings)
  const undoRef = useRef<() => boolean>(() => false)
  const redoRef = useRef<() => boolean>(() => false)

  const pendingValues = useMemo(() => {
    const overrides: Record<string, TweakValue> = {}
    for (const [controlId, override] of Object.entries(pending)) overrides[controlId] = override.value
    return overrides
  }, [pending])
  const values = useMemo(() => currentTweakValues(descriptors, pendingValues), [descriptors, pendingValues])

  descriptorsRef.current = descriptors
  valuesRef.current = values
  onSetRef.current = props.onSet
  onResetRef.current = props.onReset
  onCaptureRef.current = props.onCapture
  onCloseRef.current = props.onClose
  onToastRef.current = props.onToast
  copyTextRef.current = props.copyText
  onImportSettingsRef.current = props.onImportSettings
  const extraSettings = props.extraSettings

  const commitHistory = useCallback((next: TweakHistory): void => {
    historyRef.current = next
    setHistoryState(next)
  }, [])

  // Reconcile the local pending overlay with the frame echo. Matching values
  // are cleared immediately; stale mismatches (external restores) age out.
  const reconcilePending = useCallback((dropOld: boolean): void => {
    const previous = pendingRef.current
    const ids = Object.keys(previous)
    if (ids.length === 0) return
    const now = Date.now()
    let changed = false
    const next = { ...previous }
    for (const controlId of ids) {
      const override = previous[controlId]!
      const descriptor = descriptorsRef.current.byId.get(controlId)
      if (descriptor === undefined || Object.is(descriptor.value, override.value) || (dropOld && now - override.at > TWEAK_COALESCE_MS + 200)) {
        delete next[controlId]
        changed = true
      }
    }
    if (!changed) return
    pendingRef.current = next
    setPending(next)
  }, [])

  useEffect(() => {
    reconcilePending(false)
  }, [descriptors, reconcilePending])

  useEffect(() => {
    if (Object.keys(pending).length === 0) return undefined
    const timer = window.setTimeout(() => reconcilePending(true), 900)
    return () => window.clearTimeout(timer)
  }, [pending, reconcilePending])

  useEffect(() => {
    const epoch = props.externalEpoch ?? 0
    if (epoch === externalEpochRef.current) return
    externalEpochRef.current = epoch
    pendingRef.current = {}
    setPending({})
  }, [props.externalEpoch])

  // History initialisation on a new descriptor set/reset key, plus rebasing
  // when values changed outside the studio (URL restore, locate, frame reload).
  useEffect(() => {
    if (controlIdsKey !== historyKeyRef.current || (props.resetKey ?? '') !== resetKeyRef.current) {
      historyKeyRef.current = controlIdsKey
      resetKeyRef.current = props.resetKey ?? ''
      const baseline = currentTweakValues(descriptorsRef.current, {})
      pendingRef.current = {}
      valuesRef.current = baseline
      setPending({})
      commitHistory(initialHistory(baseline))
      previewSavedRef.current = null
      setPreviewSaved(null)
      setSnapshotA(null)
      setJsonDirty(false)
      return
    }
    if (previewSavedRef.current !== null) return
    const history = historyRef.current
    if (history.entries.length === 0) return
    if (Object.keys(pendingRef.current).length > 0) return
    const current = history.entries[Math.min(history.index, history.entries.length - 1)]
    if (current !== undefined && tweakValuesEqual(current, values)) return
    commitHistory(initialHistory(values))
  }, [controlIdsKey, props.resetKey, values, commitHistory])

  // JSON text follows the current state until the user edits it.
  useEffect(() => {
    if (section !== 'json' || jsonDirty) return
    setJsonText(stringifyTweakJson(descriptors, values, designKey, extraSettings))
  }, [section, jsonDirty, descriptors, values, designKey, extraSettings])

  // Focus handling: focus the dialog on open and restore the trigger on close.
  useEffect(() => {
    previousFocusRef.current = document.activeElement
    panelRef.current?.focus?.()
    return () => {
      const previous = previousFocusRef.current as HTMLElement | null
      const active = document.activeElement
      if (previous !== null && (active === null || active === document.body || panelRef.current?.contains(active) === true)) {
        previous.focus?.()
      }
    }
  }, [])

  // Restore the pre-preview values if the studio closes while showing defaults.
  useEffect(
    () => () => {
      const saved = previewSavedRef.current
      if (saved === null) return
      previewSavedRef.current = null
      for (const descriptor of descriptorsRef.current.list) {
        const target = saved[descriptor.controlId] ?? descriptor.defaultValue
        if (!Object.is(descriptor.value, target)) onSetRef.current(descriptor.groupId, descriptor.controlId, target)
      }
    },
    [],
  )

  const setPendingFor = useCallback((targets: Readonly<Record<string, TweakValue>>): void => {
    const now = Date.now()
    const next = { ...pendingRef.current }
    for (const [controlId, value] of Object.entries(targets)) next[controlId] = { value, at: now }
    pendingRef.current = next
    setPending(next)
  }, [])

  const applyTarget = useCallback(
    (target: TweakValues, options: { readonly record?: boolean } = {}): number => {
      const set = descriptorsRef.current
      const current = valuesRef.current
      const nextValues: Record<string, TweakValue> = {}
      const updates: TweakUpdate[] = []
      for (const descriptor of set.list) {
        const value = target[descriptor.controlId] ?? current[descriptor.controlId] ?? descriptor.defaultValue
        nextValues[descriptor.controlId] = value
        if (!Object.is(value, current[descriptor.controlId] ?? descriptor.defaultValue)) {
          updates.push({ groupId: descriptor.groupId, controlId: descriptor.controlId, value })
        }
      }
      if (updates.length === 0) return 0
      setPendingFor(Object.fromEntries(updates.map((update) => [update.controlId, update.value])))
      valuesRef.current = nextValues
      if (options.record !== false) commitHistory(recordHistory(historyRef.current, nextValues))
      for (const update of updates) onSetRef.current(update.groupId, update.controlId, update.value)
      return updates.length
    },
    [commitHistory, setPendingFor],
  )

  const change = useCallback(
    (descriptor: TweakDescriptor, raw: unknown, source: ChangeSource): boolean => {
      if (previewSavedRef.current !== null) return false
      const normalized = normalizeTweakValue(descriptor, raw)
      if (normalized === undefined) return false
      const value = normalized.value
      const current = valuesRef.current
      if (Object.is(value, current[descriptor.controlId])) return true
      const now = Date.now()
      const nextPending = { ...pendingRef.current, [descriptor.controlId]: { value, at: now } }
      pendingRef.current = nextPending
      setPending(nextPending)
      const nextValues = { ...current, [descriptor.controlId]: value }
      valuesRef.current = nextValues
      commitHistory(
        recordHistory(historyRef.current, nextValues, {
          coalesceKey: coalesceKeyFor(descriptor, source),
          now,
        }),
      )
      onSetRef.current(descriptor.groupId, descriptor.controlId, value)
      return true
    },
    [commitHistory],
  )

  const undo = useCallback((): boolean => {
    if (previewSavedRef.current !== null) return false
    const step = undoHistory(historyRef.current)
    if (step.values === undefined) return false
    commitHistory(step.history)
    applyTarget(step.values, { record: false })
    return true
  }, [applyTarget, commitHistory])

  const redo = useCallback((): boolean => {
    if (previewSavedRef.current !== null) return false
    const step = redoHistory(historyRef.current)
    if (step.values === undefined) return false
    commitHistory(step.history)
    applyTarget(step.values, { record: false })
    return true
  }, [applyTarget, commitHistory])

  undoRef.current = undo
  redoRef.current = redo

  const resetGroup = useCallback(
    (groupId: string): void => {
      if (previewSavedRef.current !== null) return
      const set = descriptorsRef.current
      const controls = set.byGroup.get(groupId) ?? []
      if (controls.length === 0) {
        onResetRef.current(groupId)
        return
      }
      const target: Record<string, TweakValue> = { ...valuesRef.current }
      for (const descriptor of controls) target[descriptor.controlId] = descriptor.defaultValue
      setPendingFor(Object.fromEntries(controls.map((descriptor) => [descriptor.controlId, descriptor.defaultValue])))
      valuesRef.current = target
      commitHistory(recordHistory(historyRef.current, target))
      onResetRef.current(groupId)
    },
    [commitHistory, setPendingFor],
  )

  const resetAll = useCallback((): void => {
    if (previewSavedRef.current !== null) return
    const set = descriptorsRef.current
    const defaults = defaultTweakValues(set)
    const target: Record<string, TweakValue> = { ...valuesRef.current, ...defaults }
    setPendingFor(defaults)
    valuesRef.current = target
    commitHistory(recordHistory(historyRef.current, target))
    for (const group of set.groups) {
      if (group.controlIds.length > 0) onResetRef.current(group.id)
    }
  }, [commitHistory, setPendingFor])

  const togglePreviewDefaults = useCallback((): void => {
    if (previewSavedRef.current !== null) {
      const saved = previewSavedRef.current
      previewSavedRef.current = null
      setPreviewSaved(null)
      applyTarget(saved, { record: false })
      return
    }
    const saved = { ...valuesRef.current }
    previewSavedRef.current = saved
    setPreviewSaved(saved)
    setSection('compare')
    const set = descriptorsRef.current
    const defaults = defaultTweakValues(set)
    const updates: TweakUpdate[] = []
    const nextValues: Record<string, TweakValue> = {}
    for (const descriptor of set.list) {
      const value = defaults[descriptor.controlId] ?? descriptor.defaultValue
      nextValues[descriptor.controlId] = value
      if (!Object.is(value, valuesRef.current[descriptor.controlId] ?? descriptor.defaultValue)) {
        updates.push({ groupId: descriptor.groupId, controlId: descriptor.controlId, value })
      }
    }
    setPendingFor(Object.fromEntries(updates.map((update) => [update.controlId, update.value])))
    valuesRef.current = nextValues
    for (const update of updates) onSetRef.current(update.groupId, update.controlId, update.value)
  }, [applyTarget, setPendingFor])

  const previewing = previewSaved !== null
  const effectiveValues = previewing && previewSaved !== null ? previewSaved : values
  const changedCount = useMemo(() => changedFromDefaults(descriptors, effectiveValues).length, [descriptors, effectiveValues])
  const diffs = useMemo(() => changedFromDefaults(descriptors, effectiveValues), [descriptors, effectiveValues])
  const abDiffs = useMemo(
    () => (snapshotA === null ? [] : diffTweakValues(descriptors, snapshotA.values, effectiveValues)),
    [descriptors, snapshotA, effectiveValues],
  )

  // ---- JSON ----------------------------------------------------------------

  const jsonErrorText = useCallback(
    (error: TweakJsonError): string =>
      error === 'unsupported-version'
        ? t('tweaks.jsonUnsupported')
        : error === 'invalid-shape'
          ? t('tweaks.jsonInvalidShape')
          : t('tweaks.jsonInvalid'),
    [t],
  )

  const applyJsonText = useCallback(
    (text: string): boolean => {
      if (previewSavedRef.current !== null) return false
      const parsed = parseTweakJson(text)
      if (!parsed.ok) {
        setJsonMessage({ text: jsonErrorText(parsed.error), tone: 'error' })
        return false
      }
      const result: TweakApplyResult = applyTweakPayload(descriptorsRef.current, parsed.payload)
      if (result.applied === 0) {
        setJsonMessage({ text: t('tweaks.jsonNothing'), tone: 'error' })
        return false
      }
      if (
        onImportSettingsRef.current !== undefined &&
        (parsed.extras.tokens !== undefined || parsed.extras.screen !== undefined || parsed.extras.state !== undefined)
      ) {
        onImportSettingsRef.current(parsed.extras)
      }
      const target = { ...valuesRef.current, ...result.values }
      applyTarget(target, { record: true })
      setJsonMessage({
        text: t('tweaks.jsonApplied', { applied: result.applied, ignored: result.ignored }),
        tone: result.ignored > 0 ? 'info' : 'info',
      })
      return true
    },
    [applyTarget, jsonErrorText, t],
  )

  const copyJson = useCallback(async (): Promise<void> => {
    const text = stringifyTweakJson(descriptorsRef.current, valuesRef.current, designKey, extraSettings)
    const copied = await (copyTextRef.current ?? defaultCopyText)(text)
    setJsonMessage({ text: copied ? t('tweaks.jsonCopied') : t('tweaks.jsonCopyFailed'), tone: copied ? 'info' : 'error' })
    if (copied) onToastRef.current?.(t('tweaks.jsonCopied'), 'info')
  }, [designKey, extraSettings, t])

  const downloadJson = useCallback((): void => {
    const text = stringifyTweakJson(descriptorsRef.current, valuesRef.current, designKey, extraSettings)
    const name = tweakFileName(designKey)
    if (downloadTextFile(name, text)) {
      setJsonMessage({ text: t('tweaks.jsonDownloaded', { name }), tone: 'info' })
    } else {
      setJsonMessage({ text: t('tweaks.jsonCopyFailed'), tone: 'error' })
    }
  }, [designKey, extraSettings, t])

  const importJsonFile = useCallback(
    async (file: File): Promise<void> => {
      let text: string
      try {
        text = await file.text()
      } catch {
        setJsonMessage({ text: t('tweaks.jsonInvalid'), tone: 'error' })
        return
      }
      setJsonText(text)
      setJsonDirty(false)
      const ok = applyJsonText(text)
      if (ok) {
        // Keep the applied document in the textarea; the effect refreshes it on the next state.
        setJsonText(stringifyTweakJson(descriptorsRef.current, { ...valuesRef.current }, designKey, extraSettings))
      }
    },
    [applyJsonText, designKey, extraSettings, t],
  )

  // ---- URL -----------------------------------------------------------------

  const urlPayload = useMemo(
    () => buildTweakPayload(descriptors, effectiveValues, { design: designKey, changedOnly: true }),
    [descriptors, effectiveValues, designKey],
  )
  const urlBuild = useMemo(
    () => buildTweakUrl(typeof window === 'undefined' ? '' : window.location.href, urlPayload),
    [urlPayload, urlEpoch],
  )
  // While the URL section is open the address bar stays in sync with the
  // current state, so the displayed link is always the current URL. External
  // hash changes (shared link pasted/restored) keep other hash params intact.
  useEffect(() => {
    if (section !== 'url' || previewing) return
    const payload = buildTweakPayload(descriptorsRef.current, valuesRef.current, { design: designKey, changedOnly: true })
    const built = buildTweakUrl(window.location.href, payload)
    if (!built.ok || built.url === window.location.href) return
    try {
      window.history.replaceState(null, '', built.url)
    } catch {
      return
    }
    setUrlEpoch((value) => value + 1)
  }, [section, previewing, designKey, urlPayload])

  const copyLink = useCallback(async (): Promise<void> => {
    const payload = buildTweakPayload(descriptorsRef.current, valuesRef.current, { design: designKey, changedOnly: true })
    const built = buildTweakUrl(window.location.href, payload)
    if (!built.ok) {
      setUrlMessage({ text: t('tweaks.linkTooLong'), tone: 'error' })
      return
    }
    if (window.location.href !== built.url) {
      try {
        window.history.replaceState(null, '', built.url)
      } catch {
        // The link is still usable even when history cannot be updated.
      }
      window.dispatchEvent(new Event('dp-tweak-url'))
      setUrlEpoch((value) => value + 1)
    }
    const copied = await (copyTextRef.current ?? defaultCopyText)(built.url)
    setUrlMessage({ text: copied ? t('tweaks.linkCopied') : t('tweaks.linkCopyFailed'), tone: copied ? 'info' : 'error' })
    if (!copied) {
      urlInputRef.current?.focus()
      urlInputRef.current?.select()
    }
  }, [designKey, t])

  const clearLink = useCallback((): void => {
    const cleared = clearTweakUrl(window.location.href)
    try {
      window.history.replaceState(null, '', cleared)
    } catch {
      // Nothing else to clean up if history is unavailable.
    }
    window.dispatchEvent(new Event('dp-tweak-url'))
    setUrlEpoch((value) => value + 1)
    setUrlMessage({ text: t('tweaks.linkCleared'), tone: 'info' })
  }, [t])

  // ---- compare / capture ---------------------------------------------------

  const captureA = useCallback((): void => {
    setSnapshotA({
      values: { ...valuesRef.current },
      ...(props.variant?.name === undefined ? {} : { variant: props.variant.name }),
    })
    setSection('compare')
    onToastRef.current?.(t('tweaks.capturedA'), 'info')
  }, [props.variant, t])

  const applyA = useCallback((): void => {
    if (snapshotA === null) return
    setSection('compare')
    if (snapshotA.variant !== undefined) props.onSelectVariant?.(snapshotA.variant)
    applyTarget(snapshotA.values, { record: true })
  }, [applyTarget, props.onSelectVariant, snapshotA])

  const clearA = useCallback((): void => {
    setSnapshotA(null)
  }, [])

  // ---- sections / keyboard / focus ----------------------------------------

  const toggleSection = useCallback(
    (next: Exclude<Section, null>): void => {
      if (previewSavedRef.current !== null && next !== 'compare') return
      if (section === next) {
        setSection(null)
        return
      }
      if (next === 'json') {
        setJsonDirty(false)
        setJsonMessage(null)
        setJsonText(stringifyTweakJson(descriptorsRef.current, valuesRef.current, designKey, extraSettings))
      } else if (next === 'url') {
        setUrlMessage(null)
        const payload = buildTweakPayload(descriptorsRef.current, valuesRef.current, { design: designKey, changedOnly: true })
        const built = buildTweakUrl(window.location.href, payload)
        if (built.ok && built.url !== window.location.href) {
          try {
            window.history.replaceState(null, '', built.url)
          } catch {
            // Keep the display-only link when history is unavailable.
          }
          setUrlEpoch((value) => value + 1)
        }
      }
      setSection(next)
    },
    [designKey, extraSettings, section],
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return
      const target = event.target as HTMLElement | null
      const tag = target?.tagName ?? ''
      if (target?.isContentEditable === true) return
      if (tag === 'TEXTAREA' || tag === 'SELECT') return
      if (tag === 'INPUT') {
        const type = (target as HTMLInputElement).type
        if (!['range', 'number', 'checkbox', 'color', 'file'].includes(type)) return
      }
      const key = event.key.toLowerCase()
      if (key === 'z' && !event.shiftKey) {
        if (undoRef.current()) {
          event.preventDefault()
          event.stopPropagation()
        }
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        if (redoRef.current()) {
          event.preventDefault()
          event.stopPropagation()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const onPanelKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onCloseRef.current()
      return
    }
    if (event.key !== 'Tab') return
    const panel = panelRef.current
    if (!panel) return
    const focusable = [...panel.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    )].filter((element) => element.getClientRects().length > 0)
    if (focusable.length === 0) {
      event.preventDefault()
      return
    }
    const first = focusable[0]!
    const last = focusable[focusable.length - 1]!
    const active = document.activeElement
    if (event.shiftKey && (active === first || active === panel)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const historyIndex = historyState.index
  const historyLength = historyState.entries.length
  const canUndo = !previewing && historyLength > 0 && historyIndex > 0
  const canRedo = !previewing && historyLength > 0 && historyIndex < historyLength - 1
  const captureTarget = props.captureTarget ?? null
  const canCapture = !previewing && captureTarget !== null && props.onCapture !== undefined
  const variantName = props.variant?.name

  return (
    <section
      ref={panelRef}
      className="dp-tweaks dp-tweak-studio"
      aria-label={t('tweaks.title')}
      role="dialog"
      data-dp-tweak-studio=""
      data-dp-preview-defaults={previewing ? 'true' : undefined}
      data-dp-tweak-section={section ?? 'none'}
      tabIndex={-1}
      onKeyDown={onPanelKeyDown}
    >
      <header className="dp-sheet-head dp-tweak-studio-head">
        <span className="dp-sheet-title">{t('tweaks.title')}</span>
        <span className="dp-tweak-meta" data-dp-tweak-meta="">
          <span data-dp-tweak-count={String(descriptors.list.length)}>
            {t('tweaks.controlCount', { count: descriptors.list.length })}
          </span>
          <span data-dp-tweak-changed={String(changedCount)}>
            {t('tweaks.changedCount', { count: changedCount })}
          </span>
          <span
            data-dp-history-index={String(historyIndex)}
            data-dp-history-length={String(historyLength)}
            title={t('tweaks.historyHint')}
          >
            {t('tweaks.historyStep', { index: Math.min(historyIndex + 1, Math.max(1, historyLength)), total: Math.max(1, historyLength) })}
          </span>
        </span>
        <div className="dp-tweak-head-actions">
          <button
            type="button"
            className="dp-icon-btn dp-tweak-undo"
            data-dp-action="undo"
            aria-label={t('tweaks.undo')}
            aria-keyshortcuts="Control+Z Meta+Z"
            title={`${t('tweaks.undo')} (Ctrl/⌘+Z)`}
            disabled={!canUndo}
            onClick={undo}
          >
            <Icon name="undo" size={14} />
          </button>
          <button
            type="button"
            className="dp-icon-btn dp-tweak-redo"
            data-dp-action="redo"
            aria-label={t('tweaks.redo')}
            aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"
            title={`${t('tweaks.redo')} (Shift+Ctrl/⌘+Z)`}
            disabled={!canRedo}
            onClick={redo}
          >
            <Icon name="reopen" size={14} />
          </button>
          <button
            type="button"
            className="dp-secondary dp-tweak-reset-all"
            data-dp-action="reset-all"
            aria-label={t('tweaks.resetAll')}
            disabled={previewing}
            onClick={resetAll}
          >
            {t('tweaks.resetAll')}
          </button>
          <button
            type="button"
            className="dp-secondary dp-tweak-capture"
            data-dp-action="capture"
            disabled={!canCapture}
            title={captureTarget === null ? t('tweaks.captureNoTarget') : t('tweaks.captureTitle', { target: captureTarget })}
            onClick={() => onCaptureRef.current?.()}
          >
            <Icon name="camera" size={12} />
            {t('tweaks.capture')}
          </button>
          <button
            type="button"
            className="dp-icon-btn"
            data-dp-action="close-studio"
            aria-label={t('common.close')}
            onClick={() => onCloseRef.current()}
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      </header>

      <div className="dp-tweak-toolbar" role="group" aria-label={t('tweaks.tools')}>
        <button
          type="button"
          className={`dp-tweak-tool${section === 'json' ? ' is-active' : ''}`}
          data-dp-action="json"
          aria-expanded={section === 'json'}
          aria-pressed={section === 'json'}
          disabled={previewing}
          onClick={() => toggleSection('json')}
        >
          {t('tweaks.json')}
        </button>
        <button
          type="button"
          className={`dp-tweak-tool${section === 'url' ? ' is-active' : ''}`}
          data-dp-action="url"
          aria-expanded={section === 'url'}
          aria-pressed={section === 'url'}
          disabled={previewing}
          onClick={() => toggleSection('url')}
        >
          {t('tweaks.url')}
        </button>
        <button
          type="button"
          className={`dp-tweak-tool${section === 'compare' ? ' is-active' : ''}`}
          data-dp-action="compare"
          aria-expanded={section === 'compare'}
          aria-pressed={section === 'compare'}
          onClick={() => toggleSection('compare')}
        >
          {t('tweaks.compare')}
        </button>
        <span className="dp-tweak-spacer" />
        <span
          className={`dp-tweak-capture-target${captureTarget === null ? ' is-empty' : ''}`}
          data-dp-capture-target={captureTarget ?? ''}
          title={captureTarget === null ? t('tweaks.captureNoTarget') : t('tweaks.captureTitle', { target: captureTarget })}
        >
          {captureTarget === null ? t('tweaks.noCaptureTarget') : t('tweaks.captureTarget', { target: captureTarget })}
        </span>
      </div>

      <div className="dp-tweak-body">
        {previewing ? (
          <div className="dp-tweak-preview-banner" role="status" data-dp-preview-banner="">
            <span>{t('tweaks.previewDefaultsHint')}</span>
            <button type="button" className="dp-link-btn" data-dp-action="preview-exit" onClick={togglePreviewDefaults}>
              {t('tweaks.showCurrent')}
            </button>
          </div>
        ) : null}

        {section === 'json' ? (
          <div className="dp-tweak-section" data-dp-section="json">
            <div className="dp-tweak-section-head">
              <h4>{t('tweaks.jsonTitle')}</h4>
              <p>{t('tweaks.jsonHint')}</p>
            </div>
            <textarea
              className="dp-tweak-json-text"
              data-dp-tweak-json-text=""
              aria-label={t('tweaks.jsonLabel')}
              value={jsonText}
              rows={7}
              spellCheck={false}
              readOnly={previewing}
              onChange={(event) => {
                setJsonText(event.target.value)
                setJsonDirty(true)
                setJsonMessage(null)
              }}
            />
            <div className="dp-tweak-row">
              <button
                type="button"
                className="dp-secondary"
                data-dp-action="copy-json"
                disabled={previewing}
                onClick={() => void copyJson()}
              >
                {t('tweaks.copyJson')}
              </button>
              <button
                type="button"
                className="dp-secondary"
                data-dp-action="download-json"
                disabled={previewing}
                onClick={downloadJson}
              >
                {t('tweaks.downloadJson')}
              </button>
              <label className={`dp-secondary dp-tweak-file${previewing ? ' is-disabled' : ''}`}>
                <span>{t('tweaks.importFile')}</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  data-dp-tweak-json-file=""
                  aria-label={t('tweaks.importFileLabel')}
                  disabled={previewing}
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file !== undefined) void importJsonFile(file)
                  }}
                />
              </label>
              <button
                type="button"
                className="dp-secondary dp-tweak-apply-json"
                data-dp-action="apply-json"
                disabled={previewing}
                onClick={() => {
                  const ok = applyJsonText(jsonText)
                  if (ok) {
                    setJsonDirty(false)
                    setJsonText(stringifyTweakJson(descriptorsRef.current, valuesRef.current, designKey, extraSettings))
                  }
                }}
              >
                {t('tweaks.applyJson')}
              </button>
              <button
                type="button"
                className="dp-link-btn"
                data-dp-action="refresh-json"
                disabled={previewing}
                onClick={() => {
                  setJsonDirty(false)
                  setJsonMessage(null)
                  setJsonText(stringifyTweakJson(descriptorsRef.current, valuesRef.current, designKey, extraSettings))
                }}
              >
                {t('tweaks.refreshJson')}
              </button>
            </div>
            {jsonMessage !== null ? (
              <p className={`dp-tweak-message${jsonMessage.tone === 'error' ? ' is-error' : ''}`} role="status" data-dp-json-message="">
                {jsonMessage.text}
              </p>
            ) : null}
          </div>
        ) : null}

        {section === 'url' ? (
          <div className="dp-tweak-section" data-dp-section="url">
            <div className="dp-tweak-section-head">
              <h4>{t('tweaks.urlTitle')}</h4>
              <p>{t('tweaks.urlHint')}</p>
            </div>
            <input
              ref={urlInputRef}
              className="dp-tweak-url"
              data-dp-tweak-url=""
              type="text"
              readOnly
              aria-label={t('tweaks.linkLabel')}
              value={urlBuild.ok ? urlBuild.url : ''}
              placeholder={urlBuild.ok ? undefined : t('tweaks.linkTooLong')}
              onFocus={(event) => event.currentTarget.select()}
            />
            <div className="dp-tweak-row">
              <button
                type="button"
                className="dp-secondary"
                data-dp-action="copy-link"
                disabled={!urlBuild.ok || previewing}
                onClick={() => void copyLink()}
              >
                <Icon name="copy" size={12} />
                {t('tweaks.copyLink')}
              </button>
              <button
                type="button"
                className="dp-secondary"
                data-dp-action="clear-link"
                disabled={previewing}
                onClick={clearLink}
              >
                {t('tweaks.clearLink')}
              </button>
              {variantName !== undefined && variantName.length > 0 ? (
                <span className="dp-tweak-variant-note" data-dp-tweak-variant={variantName}>
                  {t('tweaks.variantCurrent', { variant: variantName })}
                </span>
              ) : null}
            </div>
            {!urlBuild.ok ? (
              <p className="dp-tweak-message is-error" role="status" data-dp-url-message="">
                {t('tweaks.linkTooLong')}
              </p>
            ) : urlMessage !== null ? (
              <p className={`dp-tweak-message${urlMessage.tone === 'error' ? ' is-error' : ''}`} role="status" data-dp-url-message="">
                {urlMessage.text}
              </p>
            ) : null}
          </div>
        ) : null}

        {section === 'compare' ? (
          <div className="dp-tweak-section" data-dp-section="compare">
            <div className="dp-tweak-section-head">
              <h4>{t('tweaks.compareTitle')}</h4>
              <p>
                {diffs.length === 0
                  ? t('tweaks.compareSame')
                  : t('tweaks.compareSummary', { changed: diffs.length, total: descriptors.list.length })}
              </p>
              {variantName !== undefined && variantName.length > 0 ? (
                <p className="dp-tweak-variant-note" data-dp-tweak-variant-current={variantName}>
                  {t('tweaks.variantCurrent', { variant: variantName })}
                </p>
              ) : null}
            </div>
            {props.variant?.names !== undefined && props.variant.names.length > 1 && props.onSelectVariant !== undefined ? (
              <div className="dp-tweak-variant-bar" data-dp-variant-bar="" role="group" aria-label={t('tweaks.variantLabel')}>
                <span className="dp-tweak-variant-label">{t('tweaks.variantLabel')}</span>
                <div className="dp-tweak-variant-chips">
                  {props.variant.names.map((name) => {
                    const active = name === variantName
                    return (
                      <button
                        key={name}
                        type="button"
                        className={`dp-tweak-variant-chip${active ? ' is-active' : ''}`}
                        data-dp-variant-option={name}
                        aria-pressed={active}
                        disabled={previewing}
                        onClick={() => props.onSelectVariant?.(name)}
                      >
                        {name}
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}
            {props.variant?.names !== undefined && props.variant.names.length > 1 ? (
              <p className="dp-tweak-hint">{t('tweaks.variantCompareHint')}</p>
            ) : null}
            <div className="dp-tweak-row">
              <button
                type="button"
                className="dp-secondary dp-tweak-show-defaults"
                data-dp-action="show-defaults"
                aria-pressed={previewing}
                onClick={togglePreviewDefaults}
              >
                {previewing ? t('tweaks.showCurrent') : t('tweaks.showDefaults')}
              </button>
              <button type="button" className="dp-secondary" data-dp-action="capture-a" disabled={previewing} onClick={captureA}>
                {t('tweaks.captureA')}
              </button>
              <button type="button" className="dp-secondary" data-dp-action="apply-a" disabled={snapshotA === null || previewing} onClick={applyA}>
                {t('tweaks.applyA')}
              </button>
              <button type="button" className="dp-link-btn" data-dp-action="clear-a" disabled={snapshotA === null} onClick={clearA}>
                {t('tweaks.clearA')}
              </button>
            </div>
            {diffs.length > 0 ? (
              <div className="dp-tweak-diff" data-dp-compare-diff="">
                <div className="dp-tweak-diff-head">
                  <span>{t('tweaks.defaultValue')}</span>
                  <span>{t('tweaks.currentValue')}</span>
                </div>
                <ul className="dp-tweak-diff-list">
                  {diffs.map((descriptor) => {
                    const current = effectiveValues[descriptor.controlId] ?? descriptor.defaultValue
                    return (
                      <li key={descriptor.controlId} className="dp-tweak-diff-item" data-dp-diff-item={descriptor.controlId}>
                        <span className="dp-tweak-diff-label">{descriptor.groupLabel} / {descriptor.label}</span>
                        <span className="dp-tweak-diff-default" data-dp-diff-default={String(descriptor.defaultValue)}>
                          {formatValue(t, descriptor, descriptor.defaultValue)}
                        </span>
                        <span className="dp-tweak-diff-arrow" aria-hidden="true">→</span>
                        <span className="dp-tweak-diff-current" data-dp-diff-current={String(current)}>
                          {formatValue(t, descriptor, current)}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : null}
            {snapshotA !== null ? (
              <div className="dp-tweak-diff" data-dp-snapshot-a="">
                <div className="dp-tweak-section-head">
                  <h4>
                    {snapshotA.variant === undefined
                      ? t('tweaks.snapshotAPlain')
                      : t('tweaks.snapshotA', { variant: ` ${snapshotA.variant}` })}
                  </h4>
                  <p>{abDiffs.length === 0 ? t('tweaks.compareABSame') : t('tweaks.compareAB', { changed: abDiffs.length })}</p>
                </div>
                {abDiffs.length > 0 ? (
                  <ul className="dp-tweak-diff-list">
                    {abDiffs.map((update) => {
                      const descriptor = descriptors.byId.get(update.controlId)
                      if (descriptor === undefined) return null
                      const aValue = snapshotA.values[update.controlId] ?? descriptor.defaultValue
                      return (
                        <li key={update.controlId} className="dp-tweak-diff-item" data-dp-diff-ab-item={update.controlId}>
                          <span className="dp-tweak-diff-label">{descriptor.groupLabel} / {descriptor.label}</span>
                          <span className="dp-tweak-diff-default">{formatValue(t, descriptor, aValue)}</span>
                          <span className="dp-tweak-diff-arrow" aria-hidden="true">→</span>
                          <span className="dp-tweak-diff-current">{formatValue(t, descriptor, update.value)}</span>
                        </li>
                      )
                    })}
                  </ul>
                ) : null}
              </div>
            ) : (
              <p className="dp-tweak-hint">{t('tweaks.snapshotAHint')}</p>
            )}
          </div>
        ) : null}

        {visibleGroups.length === 0 ? (
          <p className="dp-empty-hint">{t('tweaks.empty')}</p>
        ) : (
          visibleGroups.map((group) => (
            <div key={group.id} className="dp-tweak-group" data-dp-tweak-group={group.id}>
              <div className="dp-tweak-head">
                <h4>{group.label}</h4>
                <button
                  type="button"
                  className="dp-link-btn dp-tweak-reset"
                  data-dp-action="reset-group"
                  data-dp-group={group.id}
                  disabled={previewing}
                  onClick={() => resetGroup(group.id)}
                >
                  {t('tweaks.reset')}
                </button>
              </div>
              {group.controls.map((control) => {
                const descriptor = descriptors.byId.get(control.id)
                if (descriptor === undefined) return null
                return (
                  <ControlRow
                    key={control.id}
                    t={t}
                    descriptor={descriptor}
                    value={values[control.id] ?? descriptor.defaultValue}
                    disabled={previewing}
                    onChange={change}
                  />
                )
              })}
            </div>
          ))
        )}
      </div>
    </section>
  )
}
