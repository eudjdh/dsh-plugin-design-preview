/**
 * The design preview tab body.
 *
 * Owns the whole pane: a floating toolbar, the device frame with the sandboxed
 * document, the comment sheet and the design-controls panel. File loading and
 * refresh come from the `file` resource; the frame is replaced only when the
 * bytes change.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { DESIGN_CSP } from './csp'
import { buildFrameDocument } from './frame-doc'
import { buildFeedback } from './feedback'
import { BRIDGE_CODE } from 'virtual:bridge'
import { commentKeyOf, parseFileAddress } from '../shared/address'
import { MAX_COMMENTS, WIDGET_STORAGE_PREFIX } from '../shared/constants'
import { PROTOCOL_VERSION } from '../shared/protocol'
import type { PinTarget } from '../shared/protocol'
import type { AnnotateMode, DesignComment, DeviceId, Language, VariantState } from '../shared/types'
import { DEVICE_PRESETS } from '../shared/types'
import { useBridge } from './hooks/useBridge'
import type { BridgePick } from './hooks/useBridge'
import { useComments, useColorScheme, useDeveloperTools } from './hooks/useUiState'
import { useDesignDocument } from './hooks/useDesignDocument'
import { setLanguage, useLanguage, useTranslate } from './i18n'
import type { DesignContext } from './platform'
import { prefillMessage } from './prefill'
import type { PrefillResult } from './prefill'
import type { DesignTabProps } from './types'
import { CommentSheet } from './components/CommentSheet'
import { Icon } from './components/Icon'
import { Toolbar } from './components/Toolbar'
import { TweakPopover } from './components/TweakPopover'

type Panel = 'comments' | 'tweaks' | null

interface Toast {
  readonly text: string
  readonly tone: 'info' | 'error'
}

function readWidgetState(key: string): Record<string, unknown> | null {
  try {
    const raw = window.sessionStorage.getItem(`${WIDGET_STORAGE_PREFIX}${key}`)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function writeWidgetState(key: string, state: unknown): void {
  try {
    window.sessionStorage.setItem(`${WIDGET_STORAGE_PREFIX}${key}`, JSON.stringify(state ?? null))
  } catch {
    // Session storage is optional; the shim also keeps state in memory.
  }
}

function newCommentId(): string {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

function viewportLabel(device: DeviceId, width: number, height: number, scale: number): string {
  const preset = DEVICE_PRESETS.find((candidate) => candidate.id === device)
  const label = preset && preset.width > 0 ? `${preset.width}×${preset.height}` : `${width}×${height}`
  return `${label} (${Math.round(scale * 100)}%)`
}

/**
 * Build the tab component for one plugin context.
 * @param ctx - client context.
 * @returns the React component registered as the tab body.
 */
export function makeDesignTab(ctx: DesignContext): (props: DesignTabProps) => ReactElement {
  return function DesignTab(props: DesignTabProps): ReactElement {
    const { sessionId } = props
    const t = useTranslate()
    const language = useLanguage()
    const { tab } = props.useTabInfo()
    const info = props.useResource(tab.contentId)
    const file = parseFileAddress(tab.contentId)
    const version = info.value?.version
    const enabled = useDeveloperTools(ctx)
    const scheme = useColorScheme()

    const [device, setDevice] = useState<DeviceId>('fill')
    const [fit, setFit] = useState(true)
    const [zoom, setZoom] = useState(1)
    const [annotate, setAnnotate] = useState(false)
    const [panel, setPanel] = useState<Panel>(null)
    const [activeComment, setActiveComment] = useState<string | null>(null)
    const [toast, setToast] = useState<Toast | null>(null)
    const [sending, setSending] = useState(false)
    const [stage, setStage] = useState({ w: 0, h: 0 })
    const stageRef = useRef<HTMLDivElement>(null)
    const iframeRef = useRef<HTMLIFrameElement>(null)

    const appliedVersion = useRef<string | undefined>(undefined)
    if (!annotate) appliedVersion.current = version
    const suspended = annotate
    const docVersion = suspended ? appliedVersion.current : version
    const document = useDesignDocument(ctx, sessionId, tab.contentId, docVersion, enabled)

    const key = commentKeyOf(info.value?.absolutePath, tab.contentId)
    const [comments, setComments] = useComments(key)

    useEffect(() => {
      if (!toast) return
      const timer = window.setTimeout(() => setToast(null), 3600)
      return () => window.clearTimeout(timer)
    }, [toast])

    useEffect(() => {
      const element = stageRef.current
      if (!element) return
      const observer = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect
        if (rect) setStage({ w: rect.width, h: rect.height })
      })
      observer.observe(element)
      return () => observer.disconnect()
    }, [])

    const preset = DEVICE_PRESETS.find((candidate) => candidate.id === device) ?? DEVICE_PRESETS[0]!
    const fixed = device !== 'fill'
    const fitScale = fixed ? Math.max(0.25, Math.min(1, (stage.w - 48) / preset.width)) : 1
    const scale = fixed ? (fit ? fitScale : zoom) : 1

    const [frameUrl, setFrameUrl] = useState<string | null>(null)
    const live = useRef({ scheme, language, annotate, comments, key })
    live.current = { scheme, language, annotate, comments, key }
    const urls = useRef(new Set<string>())

    useEffect(() => {
      if (!enabled || !document.html) {
        setFrameUrl(null)
        return
      }
      const current = live.current
      const payload = {
        v: 1,
        scheme: current.scheme,
        language: current.language,
        mode: current.annotate ? 'annotate' : 'browse',
        comments: current.comments.map((comment) => ({
          id: comment.id,
          selector: comment.selector,
          snapshot: comment.snapshot,
        })),
        widgetState: readWidgetState(current.key),
      }
      const html = buildFrameDocument({
        html: document.html,
        bridgeCode: BRIDGE_CODE,
        payload,
        scheme: current.scheme,
        csp: DESIGN_CSP,
      })
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
      urls.current.add(url)
      setFrameUrl((previous) => {
        if (previous) {
          window.setTimeout(() => {
            URL.revokeObjectURL(previous)
            urls.current.delete(previous)
          }, 5_000)
        }
        return url
      })
    }, [document.html, enabled])

    useEffect(
      () => () => {
        for (const url of urls.current) URL.revokeObjectURL(url)
        urls.current.clear()
      },
      [],
    )

    const pinSignature = comments.map((comment) => `${comment.id}:${comment.selector}`).join('\u0000')
    const pinTargets = useMemo<PinTarget[]>(
      () => comments.map((comment) => ({ id: comment.id, selector: comment.selector, snapshot: comment.snapshot })),
      [pinSignature],
    )

    const mode: AnnotateMode = annotate ? 'annotate' : 'browse'

    const handlePick = useCallback(
      (pick: BridgePick) => {
        const comment: DesignComment = {
          id: newCommentId(),
          kind: 'element',
          selector: pick.selector,
          snapshot: pick.snapshot,
          note: '',
          createdAt: Date.now(),
        }
        setComments((previous) => [...previous, comment].slice(-MAX_COMMENTS))
        setActiveComment(comment.id)
        setPanel('comments')
      },
      [setComments],
    )

    const deliver = useCallback(
      async (text: string) => {
        const result: PrefillResult = await prefillMessage(ctx, sessionId, text)
        setToast({
          text: result === 'applied' ? t('send.sent') : result === 'copied' ? t('send.copied') : t('send.failed'),
          tone: result === 'failed' ? 'error' : 'info',
        })
      },
      [ctx, sessionId, t],
    )

    const bridge = useBridge(
      iframeRef,
      { scheme, language, mode, comments: pinTargets },
      {
        onPick: handlePick,
        onEscape: () => setAnnotate(false),
        onFollowUp: (prompt) => {
          void deliver(prompt)
        },
        onOpenExternal: (href) => {
          try {
            const url = new URL(href)
            if (url.protocol === 'http:' || url.protocol === 'https:') {
              window.open(url.href, '_blank', 'noopener,noreferrer')
            }
          } catch {
            // Ignore malformed hrefs from the sandbox.
          }
        },
        onWidgetState: (state) => {
          writeWidgetState(key, state)
        },
      },
    )

    useEffect(() => {
      bridge.reset()
      // The frame document was replaced; its new bridge will say hello again.
    }, [frameUrl, bridge.reset])

    useEffect(() => {
      return tab.actions.bindCommands({ refresh: document.reload })
    }, [tab.actions, document.reload])

    const locate = useCallback(
      (id: string) => {
        setPanel('comments')
        bridge.send({ v: PROTOCOL_VERSION, type: 'scroll-to', id })
      },
      [bridge],
    )

    const updateNote = useCallback(
      (id: string, note: string) => {
        setComments((previous) => previous.map((comment) => (comment.id === id ? { ...comment, note } : comment)))
      },
      [setComments],
    )

    const removeComment = useCallback(
      (id: string) => {
        setComments((previous) => previous.filter((comment) => comment.id !== id))
        setActiveComment((current) => (current === id ? null : current))
      },
      [setComments],
    )

    const send = useCallback(async () => {
      if (comments.length === 0) {
        setToast({ text: t('send.nothing'), tone: 'error' })
        return
      }
      setSending(true)
      try {
        const text = buildFeedback({
          t,
          path: file?.path ?? tab.contentId,
          viewport: viewportLabel(
            device,
            iframeRef.current?.clientWidth ?? (fixed ? preset.width : Math.round(stage.w)),
            iframeRef.current?.clientHeight ?? (fixed ? preset.height : Math.round(stage.h)),
            scale,
          ),
          scheme,
          variant: bridge.state.variant,
          tweaks: bridge.state.tweaks,
          comments,
          resolution: bridge.state.resolution,
        })
        await deliver(text)
      } finally {
        setSending(false)
      }
    }, [
      bridge.state.resolution,
      bridge.state.tweaks,
      bridge.state.variant,
      comments,
      deliver,
      device,
      file?.path,
      preset.height,
      preset.width,
      scale,
      scheme,
      t,
      tab.contentId,
    ])

    const openInTextPreview = useCallback(() => {
      ctx.sidebarRight.openResource(tab.contentId, { kind: 'text' })
    }, [ctx, tab.contentId])

    const variant: VariantState | null = bridge.state.variant
    const visibleTweaks = bridge.state.tweaks.filter((group) => group.visible).length
    const updateAvailable = suspended && version !== appliedVersion.current

    const placeholder = ((): ReactElement | null => {
      if (!enabled) {
        return (
          <div className="dp-empty">
            <Icon name="warning" size={20} />
            <p>{t('empty.scriptsDisabled')}</p>
          </div>
        )
      }
      if (document.status === 'error') {
        const code = document.error?.code
        const message =
          code === 'not-utf8'
            ? t('empty.notUtf8')
            : code === 'workspace-file/too-large'
              ? t('empty.tooLarge')
              : code === 'workspace-file/not-found'
                ? t('empty.gone')
                : t('empty.readFailed')
        return (
          <div className="dp-empty">
            <Icon name="warning" size={20} />
            <p>{message}</p>
            {code ? <code className="dp-empty-code">{code}</code> : null}
            <div className="dp-empty-actions">
              <button type="button" className="dp-secondary" onClick={document.reload}>
                {t('empty.retry')}
              </button>
              <button type="button" className="dp-secondary" onClick={openInTextPreview}>
                {t('status.openInHtmlPreview')}
              </button>
            </div>
          </div>
        )
      }
      if (!frameUrl) {
        return (
          <div className="dp-empty">
            <span className="dp-spinner" aria-hidden="true" />
            <p>{t('status.loading')}</p>
          </div>
        )
      }
      return null
    })()

      return (
      <div className="dp-root" data-dpr-root>
        <Toolbar
          t={t}
          device={device}
          onDevice={setDevice}
          fit={fit}
          zoom={zoom}
          onFit={() => setFit(true)}
          onZoom={(next) => {
            setFit(false)
            setZoom(next)
          }}
          annotate={annotate}
          onAnnotate={() => setAnnotate((value) => !value)}
          commentCount={comments.length}
          commentsOpen={panel === 'comments'}
          onToggleComments={() => setPanel((current) => (current === 'comments' ? null : 'comments'))}
          tweakCount={visibleTweaks}
          tweaksOpen={panel === 'tweaks'}
          onToggleTweaks={() => setPanel((current) => (current === 'tweaks' ? null : 'tweaks'))}
          variant={variant}
          language={language}
          onLanguage={(next: Language) => setLanguage(next)}
          onReload={document.reload}
        />

        {bridge.state.relativeAssets && bridge.state.relativeAssets.count > 0 ? (
          <div className="dp-banner" role="status">
            <span>{t('status.relativeAssets', { count: bridge.state.relativeAssets.count })}</span>
            <button type="button" className="dp-link-btn" onClick={openInTextPreview}>
              {t('status.openInHtmlPreview')}
            </button>
          </div>
        ) : null}

        {bridge.state.scriptError ? (
          <div className="dp-banner is-error" role="status" title={bridge.state.scriptError}>
            <span>{t('status.scriptError')}</span>
            <code>{bridge.state.scriptError.slice(0, 120)}</code>
          </div>
        ) : null}

        {updateAvailable ? (
          <div className="dp-banner" role="status">
            <span>{t('status.updateAvailable')}</span>
            <button type="button" className="dp-link-btn" onClick={document.reload}>
              {t('status.reload')}
            </button>
          </div>
        ) : null}

        <div className="dp-stage" ref={stageRef}>
          {placeholder}
          {frameUrl ? (
            <div
              className="dp-frame-wrap"
              style={
                fixed
                  ? { width: `${preset.width * scale}px`, height: `${preset.height * scale}px` }
                  : { width: '100%', height: '100%' }
              }
            >
              <iframe
                ref={iframeRef}
                className="dp-frame"
                title={tab.title}
                sandbox="allow-scripts"
                src={frameUrl}
                style={
                  fixed
                    ? {
                        width: `${preset.width}px`,
                        height: `${preset.height}px`,
                        transform: `scale(${scale})`,
                        transformOrigin: 'top left',
                      }
                    : { width: '100%', height: '100%' }
                }
              />
            </div>
          ) : null}
          {annotate ? <div className="dp-annotate-hint">{t('annotate.hint')}</div> : null}
        </div>

        {panel === 'comments' ? (
          <CommentSheet
            t={t}
            comments={comments}
            resolution={bridge.state.resolution}
            activeId={activeComment}
            canSend={comments.length > 0}
            sending={sending}
            onSend={() => void send()}
            onNote={updateNote}
            onDelete={removeComment}
            onLocate={locate}
            onClose={() => setPanel(null)}
          />
        ) : null}

        {panel === 'tweaks' ? (
          <TweakPopover
            t={t}
            groups={bridge.state.tweaks}
            onSet={(groupId, controlId, value) =>
              bridge.send({ v: PROTOCOL_VERSION, type: 'tweak-set', groupId, controlId, value })
            }
            onReset={(groupId) => bridge.send({ v: PROTOCOL_VERSION, type: 'tweak-reset', groupId })}
            onClose={() => setPanel(null)}
          />
        ) : null}

        {toast ? (
          <div className={`dp-toast${toast.tone === 'error' ? ' is-error' : ''}`} role="status">
            {toast.text}
          </div>
        ) : null}
      </div>
    )
  }
}
