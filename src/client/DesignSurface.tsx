/**
 * The design preview surface shared by the sidebar tab and the inline card.
 *
 * It owns only presentation: the toolbar, the device frame with the sandboxed
 * document, the comment sheet and the design-controls panel. The caller owns the
 * file loader (a resource address for the tab, a fence path for the card) and
 * passes the resulting document, the annotation state and the refresh binding.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { DESIGN_CSP } from './csp'
import { buildFrameDocument } from './frame-doc'
import { mergeArchivedComments, retrySavingComments } from './comments'
import { buildFeedback } from './feedback'
import { BRIDGE_CODE } from 'virtual:bridge'
import { BRIDGE_TIMEOUT_MS, MAX_COMMENTS, WIDGET_STORAGE_PREFIX } from '../shared/constants'
import { PROTOCOL_VERSION } from '../shared/protocol'
import type { PinTarget } from '../shared/protocol'
import type { AnnotateMode, ColorScheme, CommentView, DesignComment, DeviceId, Language, VariantState, WidgetState } from '../shared/types'
import { DEVICE_PRESETS } from '../shared/types'
import { useBridge } from './hooks/useBridge'
import type { BridgePick } from './hooks/useBridge'
import type { DesignDocument } from './hooks/useDesignDocument'
import { useComments, useColorScheme } from './hooks/useUiState'
import { setLanguage, useLanguage, useTranslate } from './i18n'
import type { DesignContext } from './platform'
import { copyFeedback, prefillMessage } from './prefill'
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
  /** Key used by versions that stored one comment list per file. */
  readonly legacyCommentKey: string
  /** File path written into the feedback message. */
  readonly feedbackPath: string
  /** Theme resolved from the slot's standard `useTheme` prop; falls back to body. */
  readonly scheme?: ColorScheme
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

/**
 * Render the preview surface.
 * @param props - document, annotation state, persistence key and optional host hooks.
 * @returns the surface element.
 */
export function DesignSurface(props: DesignSurfaceProps): ReactElement {
  const { ctx, sessionId, document, enabled, commentKey } = props
  const t = useTranslate()
  const language = useLanguage()
  const hostScheme = useColorScheme()

  const [device, setDevice] = useState<DeviceId>('fill')
  const [fit, setFit] = useState(true)
  const [zoom, setZoom] = useState(1)
  const [reviewView, setReviewView] = useState<CommentView | null>(null)
  const [reviewing, setReviewing] = useState(false)
  const scheme = reviewView?.scheme ?? props.scheme ?? hostScheme
  const [locateRequest, setLocateRequest] = useState<{ id: string } | null>(null)
  const [reselect, setReselect] = useState<{ id: string; key: string } | null>(null)
  const [panel, setPanel] = useState<Panel>(null)
  const [activeComment, setActiveComment] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const [sending, setSending] = useState(false)
  const [manualExport, setManualExport] = useState<string | null>(null)
  const [timedOutFrame, setTimedOutFrame] = useState<string | null>(null)
  const [stage, setStage] = useState({ w: 0, h: 0 })
  const stageRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  const [comments, setComments, unsaved] = useComments(commentKey)
  const [archivedComments] = useComments(props.legacyCommentKey)
  const closeComments = () => {
    setPanel(null)
    setManualExport(null)
    setReselect(null)
    props.onAnnotate(false)
  }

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

  const displayedDevice = reviewView?.device ?? device
  const displayedFit = reviewView?.fit ?? fit
  const displayedZoom = reviewView?.scale ?? zoom
  const preset = reviewView ?? DEVICE_PRESETS.find((candidate) => candidate.id === device) ?? DEVICE_PRESETS[0]!
  const fixed = preset.width > 0 && preset.height > 0
  const fitScale = fixed ? Math.max(0.25, Math.min(1, (stage.w - 48) / preset.width)) : 1
  const scale = fixed ? (displayedFit ? fitScale : displayedZoom) : 1
  const captureView = (variant?: string): CommentView => ({
    device: displayedDevice,
    width: iframeRef.current?.clientWidth ?? (fixed ? preset.width : Math.round(stage.w)),
    height: iframeRef.current?.clientHeight ?? (fixed ? preset.height : Math.round(stage.h)),
    scale,
    fit: displayedFit,
    scheme,
    ...(variant === undefined ? {} : { variant }),
  })

  const pinSignature = JSON.stringify(comments.map((comment) =>
    [comment.id, comment.selector, comment.view?.variant, comment.snapshot],
  ))
  const pinTargets = useMemo<PinTarget[]>(
    () => comments.map((comment) => ({
      id: comment.id,
      selector: comment.selector,
      snapshot: comment.snapshot,
      variant: comment.view?.variant,
    })),
    [pinSignature],
  )

  const frameSource = useMemo(() => document.canPreview && document.html !== null
    ? { html: document.html, commentKey, sessionId, revision: document.frameRevision }
    : null, [document.canPreview, document.html, commentKey, sessionId, document.frameRevision])
  const [frame, setFrame] = useState<{ source: NonNullable<typeof frameSource>; url: string } | null>(null)
  const frameUrl = frame?.source === frameSource ? frame.url : null
  const live = useRef({ scheme, language, annotate: props.annotate, pinTargets, key: commentKey })
  live.current = { scheme, language, annotate: props.annotate, pinTargets, key: commentKey }

  useEffect(() => {
    if (!frameSource) {
      setFrame(null)
      return
    }
    const current = live.current
    const payload = {
      v: 1,
      scheme: current.scheme,
      language: current.language,
      mode: current.annotate ? 'annotate' : 'browse',
      comments: current.pinTargets,
      widgetState: readWidgetState(current.key),
    }
    const html = buildFrameDocument({
      html: frameSource.html,
      bridgeCode: BRIDGE_CODE,
      payload,
      scheme: current.scheme,
      csp: DESIGN_CSP,
    })
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
    setFrame({ source: frameSource, url })
    return () => URL.revokeObjectURL(url)
  }, [frameSource])

  const mode: AnnotateMode = props.annotate ? 'annotate' : 'browse'

  const handlePick = (pick: BridgePick) => {
    if (!frameUrl || !props.annotate) return
    const target = reselect?.key === commentKey ? comments.find((comment) => comment.id === reselect.id) : undefined
    const comment: DesignComment = {
      id: target?.id ?? newCommentId(),
      kind: 'element',
      selector: pick.selector,
      snapshot: pick.snapshot,
      note: target?.note ?? '',
      createdAt: target?.createdAt ?? Date.now(),
      view: captureView(pick.variant),
      ...(pick.interaction ? { interaction: pick.interaction } : {}),
    }
    if (target) {
      setComments((previous) => previous.map((item) => item.id === target.id ? { ...comment, note: item.note } : item))
      setReselect(null)
      props.onAnnotate(false)
    } else {
      setComments((previous) => [...previous, comment].slice(-MAX_COMMENTS))
    }
    setActiveComment(comment.id)
    setPanel('comments')
  }

  const deliver = useCallback(
    async (text: string) => {
      const result: PrefillResult = await prefillMessage(ctx, sessionId, text)
      setToast({
        text: result === 'applied' ? t('send.sent') : result === 'copied' ? t('send.copied') : t('send.failed'),
        tone: result === 'failed' ? 'error' : 'info',
      })
      return result
    },
    [ctx, sessionId, t],
  )

  const bridge = useBridge(
    iframeRef,
    { scheme, language, mode, comments: pinTargets },
    {
      onPick: handlePick,
      onEscape: () => {
        setReselect(null)
        props.onAnnotate(false)
      },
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
      onWidgetState: (state: WidgetState) => {
        writeWidgetState(commentKey, state)
      },
    },
  )

  useLayoutEffect(() => {
    bridge.reset()
    setReviewView(null)
    setReviewing(false)
    setLocateRequest(null)
  }, [frameUrl, bridge.reset])

  const frameConnected = frameUrl !== null && bridge.state.connected

  useEffect(() => {
    if (!frameUrl || bridge.state.connected) return
    const timer = window.setTimeout(() => setTimedOutFrame(frameUrl), BRIDGE_TIMEOUT_MS)
    return () => window.clearTimeout(timer)
  }, [frameUrl, bridge.state.connected])

  useEffect(() => {
    if (!props.bindRefresh) return undefined
    return props.bindRefresh(document.reload)
  }, [props.bindRefresh, document.reload])

  const locate = (id: string) => {
    const target = comments.find((comment) => comment.id === id)
    if (!target) return
    setReviewView(target.view ?? null)
    setPanel('comments')
    setLocateRequest({ id })
  }

  useEffect(() => {
    if (!locateRequest || !frameConnected) return
    const target = comments.find((comment) => comment.id === locateRequest.id)
    if (target) {
      bridge.send({ v: PROTOCOL_VERSION, type: 'scroll-to', id: target.id, interaction: target.interaction })
      if (target.interaction || target.view) setReviewing(true)
    }
    setLocateRequest(null)
  }, [locateRequest, frameConnected, bridge.send, comments])

  const returnToPreview = () => {
    bridge.send({ v: PROTOCOL_VERSION, type: 'return-to-preview' })
    setLocateRequest(null)
    setReviewView(null)
    setReviewing(false)
  }

  const selectAgain = (id: string) => {
    const target = comments.find((comment) => comment.id === id)
    if (!target) return
    locate(id)
    setReselect({ id, key: commentKey })
    setPanel(null)
    props.onAnnotate(true)
  }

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

  const feedback = (): string => {
    const view = captureView(bridge.state.variant?.name)
    return buildFeedback({
      t,
      path: props.feedbackPath,
      viewport: `${view.width}×${view.height} (${Math.round(view.scale * 100)}%)`,
      scheme,
      variant: bridge.state.variant,
      tweaks: bridge.state.tweaks,
      comments,
      resolution: bridge.state.resolution,
    })
  }

  const exportComments = async () => {
    const text = feedback()
    if (await copyFeedback(text) === 'copied') {
      setManualExport(null)
      setToast({ text: t('send.copied'), tone: 'info' })
    } else {
      setManualExport(text)
    }
  }

  const send = async () => {
    if (comments.length === 0) {
      setToast({ text: t('send.nothing'), tone: 'error' })
      return
    }
    setSending(true)
    try {
      if ((await deliver(feedback())) !== 'failed') closeComments()
    } finally {
      setSending(false)
    }
  }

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
    if (document.error) {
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
        <div className="dp-empty dp-read-error">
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
        device={displayedDevice}
        onDevice={(next) => {
          returnToPreview()
          setDevice(next)
        }}
        fixed={fixed}
        fit={displayedFit}
        zoom={displayedZoom}
        onFit={() => {
          if (reviewView) setReviewView({ ...reviewView, fit: true })
          else setFit(true)
        }}
        onZoom={(next) => {
          if (reviewView) setReviewView({ ...reviewView, fit: false, scale: next })
          else {
            setFit(false)
            setZoom(next)
          }
        }}
        annotate={props.annotate}
        onAnnotate={() => {
          setReselect(null)
          props.onAnnotate(!props.annotate)
        }}
        canAnnotate={frameConnected}
        commentCount={comments.length}
        commentsOpen={panel === 'comments'}
        onToggleComments={() => (panel === 'comments' ? closeComments() : setPanel('comments'))}
        tweakCount={frameConnected ? visibleTweaks : 0}
        tweaksOpen={panel === 'tweaks'}
        onToggleTweaks={() => setPanel((current) => (current === 'tweaks' ? null : 'tweaks'))}
        variant={frameConnected ? variant : null}
        language={language}
        onLanguage={(next: Language) => setLanguage(next)}
        onReload={document.reload}
      />

      {reviewing ? (
        <div className="dp-banner">
          <span>{t('comments.savedView')}</span>
          <button type="button" className="dp-link-btn" onClick={returnToPreview}>
            {t('comments.followPreview')}
          </button>
        </div>
      ) : null}

      {bridge.state.relativeAssets && bridge.state.relativeAssets.count > 0 ? (
        <div className="dp-banner" role="status">
          <span>{t('status.relativeAssets', { count: bridge.state.relativeAssets.count })}</span>
          {bridge.state.relativeAssets.samples.length > 0 ? (
            <details className="dp-relative-assets">
              <summary>{t('status.assetDetails')}</summary>
              <ul>
                {bridge.state.relativeAssets.samples.map((path) => <li key={path}><code>{path}</code></li>)}
              </ul>
            </details>
          ) : null}
          {props.onOpenHtmlPreview ? (
            <button type="button" className="dp-link-btn" onClick={props.onOpenHtmlPreview}>
              {t('status.openInHtmlPreview')}
            </button>
          ) : null}
        </div>
      ) : null}

      {frameUrl && frameUrl === timedOutFrame && !bridge.state.connected ? (
        <div className="dp-banner is-error" role="status">
          <span>{t('status.bridgeTimeout')}</span>
          <button type="button" className="dp-link-btn" onClick={document.reload}>
            {t('empty.retry')}
          </button>
        </div>
      ) : null}

      {unsaved ? (
        <div className="dp-banner is-error" role="status">
          <span>{t('comments.unsaved')}</span>
          <button type="button" className="dp-link-btn" onClick={() => retrySavingComments(commentKey)}>
            {t('comments.retrySave')}
          </button>
          {comments.length > 0 ? (
            <button type="button" className="dp-link-btn" onClick={() => {
              setPanel('comments')
              void exportComments()
            }}>{t('comments.copyMarkdown')}</button>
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
              key={frameUrl}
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
        {frameConnected && props.annotate ? (
          <div className="dp-annotate-hint">
            {t(reselect?.key === commentKey ? 'comments.reselectHint' : 'annotate.hint')}
          </div>
        ) : null}
      </div>

      {panel === 'comments' ? (
        <CommentSheet
          t={t}
          comments={comments}
          archivedComments={enabled && document.status === 'ready' ? archivedComments : []}
          resolution={bridge.state.resolution}
          activeId={activeComment}
          canSend={comments.length > 0}
          sending={sending}
          canLocate={frameConnected}
          manualExport={manualExport}
          onSend={() => void send()}
          onCopy={() => void exportComments()}
          onNote={updateNote}
          onDelete={removeComment}
          onLocate={locate}
          onReselect={selectAgain}
          onImportArchive={() => setComments((current) => mergeArchivedComments(current, archivedComments))}
          onClose={closeComments}
        />
      ) : null}

      {panel === 'tweaks' && frameConnected ? (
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
