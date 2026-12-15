/**
 * Design-system / design-tokens panel.
 *
 * Shows the tokens declared by the design (CSS `--dp-token-*` properties,
 * `data-dp-tokens` entries, and live read-only Tweak values), edits them live
 * through the frame bridge, and round-trips the whole set as JSON.
 *
 * Editing a token input sends `token-set` immediately (so a Playwright `fill`
 * takes effect without a blur). JSON import accepts the panel's own
 * `{v:1,tokens:{…}}` export, a bare token map, `{tokens:[{id,value}]}`, or a
 * shared `DesignSettings` object from the Tweak studio; a `tweaks` key is
 * handed to `onImportSettings` when provided.
 */
import { useEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { exportTokensJson, isHexColor, isSafeTokenValue, parseDesignSettings } from '../../shared/tokens.ts'
import type { DesignSettings } from '../../shared/tokens.ts'
import type { DesignToken, Language, TokenValue } from '../../shared/types.ts'
import { depthLabels, editableTokens, groupedTokens, tweakTokens } from '../screens.ts'
import type { DepthLabels } from '../screens.ts'
import { Icon } from './Icon.tsx'

export interface DesignTokensProps {
  readonly tokens: readonly DesignToken[]
  readonly language?: Language
  readonly labels?: DepthLabels
  /** Override one token (`--dp-token-*` or `tweak.<group>.<control>`). */
  readonly onSet: (id: string, value: string) => void
  /** Apply a batch of token overrides (JSON import). */
  readonly onApply: (tokens: readonly TokenValue[]) => void
  /** Clear one token override, or every override when omitted. */
  readonly onReset: (id?: string) => void
  readonly onRefresh?: () => void
  readonly onClose: () => void
  /** Receives a full shared settings object when the imported JSON carries `tweaks`. */
  readonly onImportSettings?: (settings: DesignSettings) => void
}

interface Status {
  readonly text: string
  readonly tone: 'info' | 'error'
}

function fill(template: string, params: Record<string, string>): string {
  let text = template
  for (const [name, value] of Object.entries(params)) text = text.replaceAll(`{${name}}`, value)
  return text
}

async function copyToClipboard(text: string, textarea: HTMLTextAreaElement | null): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to the textarea fallback.
  }
  if (textarea) {
    try {
      textarea.focus()
      textarea.select()
      if (typeof document.execCommand === 'function' && document.execCommand('copy')) return true
    } catch {
      // Ignore; the caller reports a manual copy hint.
    }
  }
  return false
}

export function DesignTokens(props: DesignTokensProps): ReactElement {
  const { tokens, onSet, onApply, onReset, onRefresh, onClose, onImportSettings } = props
  const labels = props.labels ?? depthLabels(props.language ?? 'zh')
  const editable = editableTokens(tokens)
  const tweakList = tweakTokens(tokens)
  const groups = groupedTokens(editable)

  const [draft, setDraft] = useState<Record<string, string>>({})
  const [jsonText, setJsonText] = useState(() => exportTokensJson(tokens))
  const [jsonDirty, setJsonDirty] = useState(false)
  const [status, setStatus] = useState<Status | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Keep the JSON textarea in step with live token values until the user edits it.
  useEffect(() => {
    if (jsonDirty) return
    setJsonText(exportTokensJson(tokens))
  }, [tokens, jsonDirty])

  // Drop local drafts once the frame echoes the same value (or the token is gone).
  useEffect(() => {
    setDraft((previous) => {
      const keys = Object.keys(previous)
      if (keys.length === 0) return previous
      let changed = false
      const next = { ...previous }
      for (const id of keys) {
        const token = tokens.find((candidate) => candidate.id === id)
        if (token === undefined || String(token.value) === next[id]) {
          delete next[id]
          changed = true
        }
      }
      return changed ? next : previous
    })
  }, [tokens])

  const commit = (id: string, value: string): void => {
    if (!isSafeTokenValue(value)) {
      setStatus({ text: labels.statusUnsafeValue, tone: 'error' })
      return
    }
    onSet(id, value)
    setStatus({ text: labels.statusUpdated, tone: 'info' })
  }

  const onDraft = (id: string, value: string): void => {
    setDraft((previous) => ({ ...previous, [id]: value }))
    if (value.trim().length === 0) return
    const token = tokens.find((candidate) => candidate.id === id)
    if (token !== undefined && String(token.value) === value) return
    commit(id, value)
  }

  const exportJson = (): void => {
    setJsonText(exportTokensJson(tokens))
    setJsonDirty(false)
    setStatus({ text: labels.statusRefreshed, tone: 'info' })
  }

  const applyJson = (): void => {
    const parsed = parseDesignSettings(jsonText)
    if (!parsed.ok) {
      setStatus({ text: fill(labels.statusInvalid, { detail: parsed.error }), tone: 'error' })
      return
    }
    const values: TokenValue[] = parsed.tokens.map((entry) => ({ id: entry.id, value: entry.value }))
    if (values.length > 0) onApply(values)
    if (parsed.settings.tweaks !== undefined && onImportSettings !== undefined) {
      onImportSettings(parsed.settings)
    }
    setDraft({})
    setJsonDirty(false)
    setStatus({ text: fill(labels.statusApplied, { count: String(values.length) }), tone: 'info' })
  }

  const copyJson = async (): Promise<void> => {
    const ok = await copyToClipboard(jsonText, textareaRef.current)
    setStatus({ text: ok ? labels.statusCopied : labels.copyFailed, tone: ok ? 'info' : 'error' })
  }

  const resetTokens = (): void => {
    setDraft({})
    setJsonDirty(false)
    onReset()
    setStatus({ text: labels.statusReset, tone: 'info' })
  }

  const refreshTokens = (): void => {
    setDraft({})
    setJsonDirty(false)
    onRefresh?.()
    setStatus({ text: labels.statusRefreshed, tone: 'info' })
  }

  return (
    <section className="dp-tokens" data-dp-tokens-panel="" role="dialog" aria-label={labels.tokens}>
      <header className="dp-sheet-head">
        <span className="dp-sheet-title">{labels.tokens}</span>
        <span className="dp-sheet-count" data-dp-tokens-count="">
          {editable.length}
        </span>
        <button
          type="button"
          className="dp-icon-btn"
          data-dp-token-action="close"
          aria-label={labels.close}
          title={labels.close}
          onClick={onClose}
        >
          <Icon name="close" size={14} />
        </button>
      </header>
      <div className="dp-tokens-body">
        {editable.length === 0 ? (
          <p className="dp-empty-hint">{labels.empty}</p>
        ) : (
          <div data-dp-tokens-groups="">
            {groups.map((group) => (
              <section key={group.group} className="dp-token-group" data-dp-token-group={group.group}>
                <h4>{group.group}</h4>
                {group.tokens.map((token) => {
                  const shown = draft[token.id] ?? String(token.value)
                  const swatch = token.resolved ?? String(token.value)
                  const colorInput = token.kind === 'color' && isHexColor(shown)
                  return (
                    <div
                      key={token.id}
                      className="dp-token-row"
                      data-dp-token={token.id}
                      data-dp-token-source={token.source}
                      data-dp-token-kind={token.kind}
                    >
                      {token.kind === 'color' ? (
                        <span
                          className="dp-token-swatch"
                          data-dp-token-swatch=""
                          style={{ background: swatch }}
                          aria-hidden="true"
                        />
                      ) : null}
                      <span className="dp-token-meta">
                        <span className="dp-token-label">{token.label}</span>
                        <code className="dp-token-var">{token.var ?? token.id}</code>
                      </span>
                      {colorInput ? (
                        <input
                          type="color"
                          className="dp-token-color"
                          aria-label={`${labels.tokenValue}: ${token.label}`}
                          value={shown.toLowerCase()}
                          onChange={(event) => {
                            setDraft((previous) => {
                              const next = { ...previous }
                              delete next[token.id]
                              return next
                            })
                            commit(token.id, event.target.value)
                          }}
                        />
                      ) : null}
                      <input
                        type="text"
                        className="dp-token-input"
                        data-dp-token-input=""
                        aria-label={`${labels.tokenValue}: ${token.label} (${token.id})`}
                        spellCheck={false}
                        value={shown}
                        onChange={(event) => onDraft(token.id, event.target.value)}
                      />
                    </div>
                  )
                })}
              </section>
            ))}
          </div>
        )}

        {tweakList.length > 0 ? (
          <section className="dp-token-group dp-token-tweaks" data-dp-tokens-tweak="">
            <h4>{labels.tweakValues}</h4>
            {tweakList.map((token) => (
              <div
                key={token.id}
                className="dp-token-row"
                data-dp-token={token.id}
                data-dp-token-source="tweak"
                data-dp-token-kind={token.kind}
              >
                {token.kind === 'color' ? (
                  <span
                    className="dp-token-swatch"
                    data-dp-token-swatch=""
                    style={{ background: String(token.resolved ?? token.value) }}
                    aria-hidden="true"
                  />
                ) : null}
                <span className="dp-token-meta">
                  <span className="dp-token-label">{token.label}</span>
                  <code className="dp-token-var">{token.var ?? token.id}</code>
                </span>
                <code className="dp-token-readonly" data-dp-token-readonly="">
                  {String(token.value)}
                  {token.unit ?? ''}
                </code>
              </div>
            ))}
          </section>
        ) : null}

        <details className="dp-tokens-json" data-dp-tokens-json-section="" open>
          <summary>{labels.json}</summary>
          <label className="dp-tokens-json-label">
            <span>{labels.jsonLabel}</span>
            <textarea
              ref={textareaRef}
              data-dp-tokens-json=""
              aria-label={labels.jsonLabel}
              spellCheck={false}
              rows={10}
              value={jsonText}
              onChange={(event) => {
                setJsonText(event.target.value)
                setJsonDirty(true)
                setStatus(null)
              }}
            />
          </label>
          <div className="dp-tokens-actions">
            <button type="button" className="dp-secondary" data-dp-token-action="copy-json" onClick={() => void copyJson()}>
              {labels.copyJson}
            </button>
            <button type="button" className="dp-secondary" data-dp-token-action="apply-json" onClick={applyJson}>
              {labels.applyJson}
            </button>
            <button type="button" className="dp-secondary" data-dp-token-action="export-json" onClick={exportJson}>
              {labels.exportJson}
            </button>
            <button type="button" className="dp-secondary" data-dp-token-action="reset-tokens" onClick={resetTokens}>
              {labels.resetTokens}
            </button>
            {onRefresh !== undefined ? (
              <button type="button" className="dp-secondary" data-dp-token-action="refresh" onClick={refreshTokens}>
                {labels.refresh}
              </button>
            ) : null}
          </div>
        </details>

        {status !== null ? (
          <p
            className={`dp-tokens-status${status.tone === 'error' ? ' is-error' : ''}`}
            data-dp-tokens-status=""
            data-dp-tokens-status-tone={status.tone}
            role="status"
          >
            {status.text}
          </p>
        ) : null}
      </div>
    </section>
  )
}
