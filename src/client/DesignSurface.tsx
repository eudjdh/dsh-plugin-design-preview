/**
 * The design preview surface shared by the sidebar tab and the inline card.
 *
 * It owns only presentation: the toolbar, the device frame with the sandboxed
 * document, the comment sheet and the design-controls panel. The caller owns the
 * file loader (a resource address for the tab, a fence path for the card) and
 * passes the resulting document, the annotation state and the refresh binding.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { DESIGN_CSP } from './csp'
import { buildFrameDocument } from './frame-doc'
import { buildFeedback } from './feedback'
import { BRIDGE_CODE } from 'virtual:bridge'
import { MAX_COMMENTS, WIDGET_STORAGE_PREFIX } from '../shared/constants'
import { PROTOCOL_VERSION } from '../shared/protocol'
import type { PinTarget } from '../shared/protocol'
import type { AnnotateMode, DesignComment, DeviceId, Language, VariantState } from '../shared/types'
import { DEVICE_PRESETS } from '../shared/types'
import { useBridge } from './hooks/useBridge'
import type { BridgePick } from './hooks/useBridge'
import type { DesignDocument } from './hooks/useDesignDocument'
import { useComments, useColorScheme } from './hooks/useUiState'
import { setLanguage, useLanguage, useTranslate } from './i18n'
import type { DesignContext } from './platform'
import { prefillMessage } from './prefill'
import type { PrefillResult } from './prefill'
import { CommentSheet } from './components/CommentSheet'
import { Icon } from './components/Icon'
import { Toolbar } from './components/Toolbar'
import { TweakPopover } from './components/TweakPopover'

type Panel = 'comments' | 'tweaks' | null

interface Toast {
  readonly text: string
  readonly tone: 'info' | 'error'
}

/** Where the surface is mounted; the card wrapper owns its own height. */
export type DesignSurfaceSeat = 'tab' | 'card'

export interface DesignSurfaceProps {
  /** Client context carrying the conversation and sidebar services. */
  readonly ctx: DesignContext
  /** Session authorizing file reads and feedback prefill. */
  readonly sessionId: string
  /** Accessible title for the sandboxed frame. */
  readonly title: string
  /** Loaded document and its manual reload. */
  readonly document: DesignDocument
  /** Developer-tools setting; false renders the script-policy notice. */
  readonly enabled: boolean
  /** Annotation mode, owned by the caller so live updates can pause. */
  readonly annotate: boolean
  /** Toggle annotation mode. */
  readonly onAnnotate: (next: boolean) => void
  /** Whether a newer file version is waiting behind the annotation pause. */
  readonly updateAvailable: boolean
  /** Comment persistence key (absolute path when known). */
  readonly commentKey: string
  /** File path written into the feedback message. */
  readonly feedbackPath: string
  /** Which surface is hosting the preview. */
  readonly seat: DesignSurfaceSeat
  /** Optional tab command binding so the host Refresh action reloads the file. */
  readonly bindRefresh?: (reload: () => void) => () => void
  /** Optional fallback into the built-in HTML preview. */
  readonly onOpenHtmlPreview?: () => void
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
 * Render the preview surface.
 * @param props - document, annotation state, persistence key and optional host hooks.
 * @returns the surface element.
 */
export function DesignSurface(props: DesignSurfaceProps): ReactElement {
  const { ctx, sessionId, document, enabled, commentKey } = props
  const t = useTranslate()
  const language = useLanguage()
  const scheme = useColorScheme()

  const [device, setDevice] = useState<DeviceId>('fill')
  const [fit, setFit] = useState(true)
  const [zoom, setZoom] = useState(1)
  const [panel, setPanel] = useState<Panel>(null)
  const [activeComment, setActiveComment] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const [sending, setSending] = useState(false)
  const [stage, setStage] = useState({ w: 0, h: 0 })
  const stageRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  const [comments, setComments] = useComments(commentKey)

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
  const live = useRef({ scheme, language, annotate: props.annotate, comments, key: commentKey })
  live.current = { scheme, language, annotate: props.annotate, comments, key: commentKey }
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

  const mode: AnnotateMode = props.annotate ? 'annotate' : 'browse'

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
      onEscape: () => props.onAnnotate(false),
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
        writeWidgetState(commentKey, state)
      },
    },
  )

  useEffect(() => {
    bridge.reset()
    // The frame document was replaced; its new bridge will say hello again.
  }, [frameUrl, bridge.reset])

  useEffect(() => {
    if (!props.bindRefresh) return undefined
    return props.bindRefresh(document.reload)
  }, [props.bindRefresh, document.reload])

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
        path: props.feedbackPath,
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
      // Sending ends the review pass: leave annotation mode so the next click
      // on the design interacts with it instead of opening another pin.
      props.onAnnotate(false)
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
    preset.height,
    preset.width,
    props.feedbackPath,
    props.onAnnotate,
    scale,
    scheme,
    t,
  ])

  const variant: VariantState | null = bridge.state.variant
  const visibleTweaks = bridge.state.tweaks.filter((group) => group.visible).length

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
            {props.onOpenHtmlPreview ? (
              <button type="button" className="dp-secondary" onClick={props.onOpenHtmlPreview}>
                {t('status.openInHtmlPreview')}
              </button>
            ) : null}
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
    <div className="dp-root" data-dpr-root data-dp-seat={props.seat}>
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
        annotate={props.annotate}
        onAnnotate={() => props.onAnnotate(!props.annotate)}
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
          {props.onOpenHtmlPreview ? (
            <button type="button" className="dp-link-btn" onClick={props.onOpenHtmlPreview}>
              {t('status.openInHtmlPreview')}
            </button>
          ) : null}
        </div>
      ) : null}

      {bridge.state.scriptError ? (
        <div className="dp-banner is-error" role="status" title={bridge.state.scriptError}>
          <span>{t('status.scriptError')}</span>
          <code>{bridge.state.scriptError.slice(0, 120)}</code>
        </div>
      ) : null}

      {props.updateAvailable ? (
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
              title={props.title}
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
        {props.annotate ? <div className="dp-annotate-hint">{t('annotate.hint')}</div> : null}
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
