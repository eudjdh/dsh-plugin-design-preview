/**
 * The design preview surface shared by the sidebar tab and the inline card.
 *
 * Review-first layout: the preview is the hero, the compact header carries
 * title/version/device/theme/review state/agent note, a floating dock provides
 * the annotation tools, and comments/versions/agent notes open as surfaces
 * (bottom sheet on narrow panes, right rail on wide ones). The Tweak panel is
 * demoted to a secondary toolbar button. The legacy 0.4.0 annotation, locate,
 * reselect, archive-import, recovery and send/Markdown flows stay available on
 * the same `.dp-*` classes and labels.
 *
 * The surface owns presentation and the local draft; the host review loop is
 * reached through {@link useReviewSync} (the `design-preview` command), with
 * the local comment store as the offline fallback.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { DESIGN_CSP } from './csp'
import { buildFrameDocument } from './frame-doc'
import { mergeArchivedComments, retrySavingComments } from './comments'
import { buildFeedback } from './feedback'
import { BRIDGE_CODE } from 'virtual:bridge'
import { BRIDGE_TIMEOUT_MS, MAX_COMMENTS, WIDGET_STORAGE_PREFIX } from '../shared/constants'
import { revisionOf } from '../shared/address'
import { PROTOCOL_VERSION } from '../shared/protocol'
import type { PinTarget } from '../shared/protocol'
import type { AnnotateMode, ColorScheme, CommentView, DeviceId, Language, VariantState, WidgetState } from '../shared/types'
import { DEVICE_PRESETS } from '../shared/types'
import type { ReviewComment, ReviewShape, ReviewState } from '../shared/review'
import { useBridge } from './hooks/useBridge'
import type { BridgePick } from './hooks/useBridge'
import type { DesignDocument } from './hooks/useDesignDocument'
import { useComments, useColorScheme } from './hooks/useUiState'
import { useDesignDepth } from './hooks/useDesignDepth'
import { useReviewSync } from './hooks/useReviewSync'
import { setLanguage, useLanguage, useTranslate } from './i18n'
import type { DesignContext } from './platform'
import { copyFeedback, prefillMessage } from './prefill'
import type { PrefillResult } from './prefill'
import { AgentNotesSurface } from './components/AgentNotesSurface'
import { AnnotationDock } from './components/AnnotationDock'
import { AnnotationOverlay } from './components/AnnotationOverlay'
import { CommentSheet } from './components/CommentSheet'
import { DesignTokens } from './components/DesignTokens'
import { EvidencePreview, evidenceDocumentFor, renderableImage } from './components/EvidencePreview'
import type { EvidenceDocument } from './components/EvidencePreview'
import { Icon } from './components/Icon'
import { ReviewHeader } from './components/ReviewHeader'
import type { ReviewPanelKind, ReviewSurface } from './components/ReviewHeader'
import { ScreensNavigator } from './components/ScreensNavigator'
import { Toolbar } from './components/Toolbar'
import { TweakStudio } from './components/TweakStudio'
import { VersionsSurface } from './components/VersionsSurface'
import { MAX_SHAPES, appendShape, sameView } from './annotation'
import type { DrawTool, ShapeTool, Viewport } from './annotation'
import { shortcutAction } from './keyboard'
import {
  EMPTY_SNAPSHOT,
  VIEWPORT_SELECTOR,
  hasEvidence,
  latestAgentNote,
  newCommentId,
  restoreVersionComments,
  reviewStatusOf,
} from './review-model'
import type { EditableReviewComment } from './review-model'
import { commentDepthFields, depthLabels, viewDepthFields } from './screens'
import type { DepthViewFields } from './screens'
import type { DesignSettings } from '../shared/tokens'
import {
  applyTweakPayload,
  captureTweakInteraction,
  describeTweaks,
  designBasename,
  parseTweakSettings,
  readTweakUrl,
  urlPayloadMatchesDesign,
} from './tweak-studio'
import type { TweakSettingsExtras } from './tweak-studio'

/** Where the surface is mounted; the card wrapper owns its own height. */
export type DesignSurfaceSeat = 'tab' | 'card'

interface Toast {
  readonly text: string
  readonly tone: 'info' | 'error'
}

interface DraftState {
  readonly comment: EditableReviewComment
  readonly anchor: 'element' | 'viewport'
}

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
  /**
   * Workspace-relative design path; lets the review loop read the non-logging
   * mirror. An absolute path is accepted as a fallback when the root is unknown.
   */
  readonly workspacePath?: string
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

function draftMeaningful(draft: DraftState | null): draft is DraftState {
  return (
    draft !== null &&
    (draft.anchor === 'element' ||
      draft.comment.note.trim().length > 0 ||
      (draft.comment.shapes?.length ?? 0) > 0)
  )
}

const WATCH_MS = 90_000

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
  const [panel, setPanel] = useState<ReviewPanelKind>(null)
  const [activeComment, setActiveComment] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const [sending, setSending] = useState(false)
  const [manualExport, setManualExport] = useState<string | null>(null)
  const [timedOutFrame, setTimedOutFrame] = useState<string | null>(null)
  const [stage, setStage] = useState({ w: 0, h: 0 })
  const [tool, setTool] = useState<ShapeTool>('point')
  const [draft, setDraft] = useState<DraftState | null>(null)
  const [evidenceTarget, setEvidenceTarget] = useState<EditableReviewComment | null>(null)
  const [viewRevision, setViewRevision] = useState<string | null>(null)
  const [versionLoadingRevision, setVersionLoadingRevision] = useState<string | null>(null)
  const [versionError, setVersionError] = useState<string | null>(null)
  const [seenNoteId, setSeenNoteId] = useState<string | undefined>(undefined)
  const [watching, setWatching] = useState(false)
  const [hashTick, setHashTick] = useState(0)
  const [tokensOpen, setTokensOpen] = useState(false)
  const [externalTweakEpoch, setExternalTweakEpoch] = useState(0)
  const stageRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const watchTimerRef = useRef<number | null>(null)
  const knownLatestNoteRef = useRef<string | undefined>(undefined)
  const urlAppliedRef = useRef<string | null>(null)
  const depthFieldsRef = useRef<DepthViewFields>({})

  const [comments, setComments, unsaved] = useComments<EditableReviewComment>(commentKey)
  const [archivedComments] = useComments<EditableReviewComment>(props.legacyCommentKey)

  const revision = document.html === null ? undefined : revisionOf(document.html)
  const reviewPath = document.absolutePath ?? (props.feedbackPath.startsWith('dsh-resource://') ? undefined : props.feedbackPath)
  const reviewEnabled = enabled && document.html !== null && reviewPath !== undefined && reviewPath.length > 0 && revision !== undefined
  const designKey = designBasename(reviewPath ?? props.feedbackPath, designBasename(props.title, 'design'))

  const startWatching = useCallback((): void => {
    setWatching(true)
    if (watchTimerRef.current !== null) window.clearTimeout(watchTimerRef.current)
    watchTimerRef.current = window.setTimeout(() => {
      watchTimerRef.current = null
      setWatching(false)
    }, WATCH_MS)
  }, [])

  const review = useReviewSync({
    ctx,
    sessionId,
    designPath: reviewPath,
    workspacePath: props.workspacePath,
    revision,
    commentKey,
    comments,
    drafts: draft !== null ? 1 : 0,
    enabled: reviewEnabled,
    polling: panel !== null || draft !== null || watching,
  })

  const remote = review.remote
  const agentNotes = remote.agentNotes
  const versions = remote.versions
  const listening = remote.listening === true
  const latestNote = latestAgentNote(agentNotes, revision)
  const unreadNotes = latestNote !== undefined && seenNoteId !== latestNote.note.id && panel !== 'notes'
  const reviewStatus = reviewStatusOf({ comments, drafts: draft !== null ? 1 : 0, listening })
  const versionEntry = revision === undefined ? undefined : versions.find((entry) => entry.revision === revision)
  const currentVersion = (remote.revision === revision ? remote.version : undefined) ?? versionEntry?.version
  const versionLabel = currentVersion !== undefined ? `v${currentVersion}` : null
  const revisionLabel = revision === undefined ? null : revision.length > 8 ? revision.slice(0, 8) : revision

  // Track newly arrived agent notes so the header can show an unread dot.
  useEffect(() => {
    if (latestNote === undefined) return
    const id = latestNote.note.id
    if (knownLatestNoteRef.current === undefined) {
      knownLatestNoteRef.current = id
      setSeenNoteId(id)
      return
    }
    knownLatestNoteRef.current = id
  }, [latestNote])

  useEffect(() => {
    if (panel === 'notes' && latestNote !== undefined) setSeenNoteId(latestNote.note.id)
  }, [panel, latestNote])

  // While an agent is visibly listening, keep polling so its note/resolve lands.
  useEffect(() => {
    if (listening) startWatching()
  }, [listening, startWatching])

  useEffect(
    () => () => {
      if (watchTimerRef.current !== null) window.clearTimeout(watchTimerRef.current)
    },
    [],
  )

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
    ...depthFieldsRef.current,
  })

  const draftPin = draft !== null && draft.anchor === 'element' && draft.comment.selector !== VIEWPORT_SELECTOR
  const pinSignature = JSON.stringify([
    comments.map((comment) => [comment.id, comment.selector, comment.view?.variant, comment.view?.screen, comment.view?.state, comment.snapshot]),
    draftPin && draft !== null ? [draft.comment.id, draft.comment.selector, draft.comment.view?.variant, draft.comment.view?.screen, draft.comment.view?.state, draft.comment.snapshot] : null,
  ])
  const pinTargets = useMemo<PinTarget[]>(() => {
    const targets: PinTarget[] = comments.map((comment) => ({
      id: comment.id,
      selector: comment.selector,
      snapshot: comment.snapshot,
      variant: comment.view?.variant,
      ...commentDepthFields(comment),
    }))
    if (draft !== null && draftPin) {
      targets.push({
        id: draft.comment.id,
        selector: draft.comment.selector,
        snapshot: draft.comment.snapshot,
        variant: draft.comment.view?.variant,
        ...commentDepthFields(draft.comment),
      })
    }
    return targets
  }, [pinSignature])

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

  const commitDraft = useCallback((): EditableReviewComment | null => {
    if (draft === null || !draftMeaningful(draft)) {
      setDraft(null)
      return null
    }
    const comment: EditableReviewComment = { ...draft.comment, anchorKind: draft.anchor }
    setComments((previous) => {
      if (previous.some((item) => item.id === comment.id)) {
        return previous.map((item) => (item.id === comment.id ? comment : item))
      }
      return [...previous, comment].slice(-MAX_COMMENTS)
    })
    setDraft(null)
    return comment
  }, [draft, setComments])

  const closeComments = useCallback((): void => {
    if (draft !== null) commitDraft()
    setPanel(null)
    setManualExport(null)
    setReselect(null)
    setTool('point')
    setEvidenceTarget(null)
    setActiveComment(null)
    props.onAnnotate(false)
  }, [commitDraft, draft, props.onAnnotate])

  const handleMode = useCallback(
    (reviewOn: boolean): void => {
      if (reviewOn) {
        setReselect(null)
        props.onAnnotate(true)
        return
      }
      if (draft !== null) commitDraft()
      setTool('point')
      setReselect(null)
      props.onAnnotate(false)
    },
    [commitDraft, draft, props.onAnnotate],
  )

  const handlePick = (pick: BridgePick): void => {
    if (!frameUrl || !props.annotate) return
    const target = reselect?.key === commentKey ? comments.find((comment) => comment.id === reselect.id) : undefined
    const anchor = {
      selector: pick.selector,
      snapshot: pick.snapshot,
      view: captureView(pick.variant),
      anchorRect: pick.rect,
      anchorKind: 'element' as const,
      ...(pick.interaction ? { interaction: pick.interaction } : {}),
    }
    if (target) {
      // "Pick a new element": keep the note, thread, shapes and resolution, and
      // drop the old interaction unless the new pick captured one.
      const { interaction: _oldInteraction, ...rest } = target
      const updated: EditableReviewComment = { ...rest, ...anchor }
      setComments((previous) => previous.map((item) => (item.id === target.id ? updated : item)))
      setReselect(null)
      setActiveComment(target.id)
      setPanel('comments')
      setManualExport(null)
      props.onAnnotate(false)
      return
    }
    const base = draft?.comment
    let comment: EditableReviewComment
    if (base) {
      // Re-anchor a shape-first draft without losing its note or shapes.
      const { interaction: _oldInteraction, ...rest } = base
      comment = { ...rest, ...anchor }
    } else {
      comment = {
        id: newCommentId(),
        kind: 'element',
        note: '',
        createdAt: Date.now(),
        ...anchor,
      }
    }
    setDraft({ comment, anchor: 'element' })
    setActiveComment(comment.id)
    setPanel('comments')
    setManualExport(null)
  }

  const deliver = useCallback(
    async (text: string): Promise<PrefillResult> => {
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
        if (draft !== null) commitDraft()
        setTool('point')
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
  depthFieldsRef.current = viewDepthFields(bridge.state)
  const depth = useDesignDepth({ state: bridge.state, send: bridge.send })

  useLayoutEffect(() => {
    bridge.reset()
    setReviewView(null)
    setReviewing(false)
    setLocateRequest(null)
    setDraft(null)
    setTool('point')
    setEvidenceTarget(null)
    setViewRevision(null)
    setVersionError(null)
    setVersionLoadingRevision(null)
    setActiveComment(null)
    urlAppliedRef.current = null
    setTokensOpen(false)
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

  const addShape = useCallback(
    (shape: ReviewShape): void => {
      if (draft !== null && (draft.comment.shapes?.length ?? 0) >= MAX_SHAPES) {
        setToast({ text: t('shape.limit', { count: MAX_SHAPES }), tone: 'info' })
        return
      }
      let next: DraftState
      if (draft !== null) {
        next = { ...draft, comment: { ...draft.comment, shapes: appendShape(draft.comment.shapes, shape, MAX_SHAPES) } }
      } else {
        // Shape-first drafts record the live Tweak/widget state at draw time so
        // a later locate restores the look the comment was drawn against.
        const interaction = captureTweakInteraction(bridge.state.tweaks, readWidgetState(commentKey))
        next = {
          comment: {
            id: newCommentId(),
            kind: 'element',
            selector: VIEWPORT_SELECTOR,
            snapshot: EMPTY_SNAPSHOT,
            note: '',
            createdAt: Date.now(),
            view: captureView(bridge.state.variant?.name),
            anchorKind: 'viewport',
            shapes: [shape],
            ...(interaction === undefined ? {} : { interaction }),
          },
          anchor: 'viewport',
        }
      }
      setDraft(next)
      setActiveComment(next.comment.id)
      setPanel('comments')
      setManualExport(null)
      setReselect(null)
    },
    [draft, bridge.state.variant, bridge.state.tweaks, commentKey, t],
  )

  const undoShape = useCallback((): void => {
    if (draft === null) return
    const shapes = draft.comment.shapes ?? []
    if (shapes.length === 0) return
    setDraft({ ...draft, comment: { ...draft.comment, shapes: shapes.slice(0, -1) } })
  }, [draft])

  const discardDraft = useCallback((): void => {
    setDraft(null)
    setActiveComment((current) => (draft !== null && current === draft.comment.id ? null : current))
  }, [draft])

  const updateDraftNote = useCallback((note: string): void => {
    setDraft((current) => (current === null ? current : { ...current, comment: { ...current.comment, note } }))
  }, [])

  /**
   * Capture the live Tweak/widget state into the active draft or comment. The
   * binding keys come from the descriptor extras, so the existing locate
   * (`scroll-to`) path restores the values without a new frame message.
   */
  const captureCurrentTweaks = useCallback((): void => {
    const interaction = captureTweakInteraction(bridge.state.tweaks, readWidgetState(commentKey))
    if (interaction === undefined) {
      setToast({ text: t('tweaks.nothingToCapture'), tone: 'error' })
      return
    }
    if (draft !== null) {
      setDraft({ ...draft, comment: { ...draft.comment, interaction } })
      setToast({ text: t('tweaks.capturedTo', { target: t('tweaks.captureDraft') }), tone: 'info' })
      return
    }
    const target = activeComment === null ? undefined : comments.find((comment) => comment.id === activeComment)
    if (target === undefined) {
      setToast({ text: t('tweaks.captureMissingTarget'), tone: 'error' })
      return
    }
    const index = comments.findIndex((comment) => comment.id === target.id)
    setComments((previous) => previous.map((comment) => (comment.id === target.id ? { ...comment, interaction } : comment)))
    setToast({
      text: t('tweaks.capturedTo', { target: t('tweaks.captureComment', { number: index + 1 }) }),
      tone: 'info',
    })
  }, [activeComment, bridge.state.tweaks, commentKey, comments, draft, setComments, t])

  const locate = (id: string): void => {
    const target = draft !== null && draft.comment.id === id ? draft.comment : comments.find((comment) => comment.id === id)
    if (!target) return
    if (draft !== null) commitDraft()
    setActiveComment(target.id)
    setReviewView(target.view ?? null)
    setPanel('comments')
    setManualExport(null)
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

  // Shared Tweak links are encoded in the URL hash (#dp-tweak=...). Apply them
  // once the frame has posted its Tweak descriptors, again after a frame reload
  // and whenever the hash changes (e.g. the user pastes a shared link).
  useEffect(() => {
    const onUrlChange = (): void => setHashTick((value) => value + 1)
    window.addEventListener('hashchange', onUrlChange)
    window.addEventListener('dp-tweak-url', onUrlChange)
    return () => {
      window.removeEventListener('hashchange', onUrlChange)
      window.removeEventListener('dp-tweak-url', onUrlChange)
    }
  }, [])

  useEffect(() => {
    if (!frameConnected || bridge.state.tweaks.length === 0) return
    const read = readTweakUrl(window.location.href)
    if (read === null) {
      urlAppliedRef.current = null
      return
    }
    if (!urlPayloadMatchesDesign(read.payload, designKey)) return
    if (urlAppliedRef.current === read.raw) return
    const descriptors = describeTweaks(bridge.state.tweaks)
    const result = applyTweakPayload(descriptors, read.payload)
    if (result.applied === 0) {
      urlAppliedRef.current = read.raw
      return
    }
    urlAppliedRef.current = read.raw
    setExternalTweakEpoch((value) => value + 1)
    // Send every accepted value rather than only `updates`: the descriptor
    // snapshot can lag a just-reset frame by one echo, and a shared link must
    // win regardless.
    for (const [controlId, value] of Object.entries(result.values)) {
      const descriptor = descriptors.byId.get(controlId)
      if (descriptor === undefined) continue
      bridge.send({
        v: PROTOCOL_VERSION,
        type: 'tweak-set',
        groupId: descriptor.groupId,
        controlId,
        value,
      })
    }
    setToast({ text: t('tweaks.urlRestored', { count: result.applied }), tone: 'info' })
  }, [bridge.state.tweaks, bridge.send, designKey, frameConnected, hashTick, t])

  const returnToPreview = (): void => {
    if (draft !== null) commitDraft()
    bridge.send({ v: PROTOCOL_VERSION, type: 'return-to-preview' })
    setLocateRequest(null)
    setReviewView(null)
    setReviewing(false)
    setActiveComment(null)
  }

  const selectAgain = (id: string): void => {
    const target = comments.find((comment) => comment.id === id)
    if (!target) return
    if (draft !== null) commitDraft()
    locate(id)
    setReselect({ id, key: commentKey })
    setPanel(null)
    setManualExport(null)
    setTool('point')
    props.onAnnotate(true)
  }

  const updateNote = useCallback(
    (id: string, note: string): void => {
      if (draft !== null && draft.comment.id === id) {
        updateDraftNote(note)
        return
      }
      setComments((previous) => previous.map((comment) => (comment.id === id ? { ...comment, note } : comment)))
    },
    [draft, setComments, updateDraftNote],
  )

  const removeComment = useCallback(
    (id: string): void => {
      if (draft !== null && draft.comment.id === id) {
        discardDraft()
        return
      }
      setComments((previous) => previous.filter((comment) => comment.id !== id))
      setActiveComment((current) => (current === id ? null : current))
      setEvidenceTarget((current) => (current !== null && current.id === id ? null : current))
    },
    [draft, discardDraft, setComments],
  )

  const openEvidence = useCallback(
    (comment: EditableReviewComment): void => {
      if (!hasEvidence(comment) && renderableImage(comment.image) === undefined) {
        setToast({ text: t('shape.empty'), tone: 'error' })
        return
      }
      setEvidenceTarget(comment)
    },
    [t],
  )

  const openScreenshot = useCallback((): void => {
    const target =
      draft?.comment ??
      (activeComment !== null ? comments.find((comment) => comment.id === activeComment) : undefined) ??
      comments[comments.length - 1]
    if (target === undefined || (!hasEvidence(target) && renderableImage(target.image) === undefined)) {
      setToast({ text: t('shape.empty'), tone: 'error' })
      return
    }
    setEvidenceTarget(target)
  }, [activeComment, comments, draft, t])

  const handleReply = useCallback(
    async (id: string, text: string): Promise<boolean> => {
      if (draft !== null && draft.comment.id === id) return false
      const result = await review.reply(id, text)
      if (result === 'failed') {
        setToast({ text: t('error.reply'), tone: 'error' })
        return false
      }
      if (result === 'local') setToast({ text: t('review.savedLocally'), tone: 'info' })
      return true
    },
    [draft, review, t],
  )

  const handleResolve = useCallback(
    async (id: string, note: string, reopen: boolean): Promise<boolean> => {
      if (draft !== null && draft.comment.id === id) return false
      const result = await review.resolve([id], note, reopen)
      if (result === 'failed') {
        setToast({ text: t('error.resolve'), tone: 'error' })
        return false
      }
      if (result === 'local') setToast({ text: t('review.savedLocally'), tone: 'info' })
      return true
    },
    [draft, review, t],
  )

  const openVersion = useCallback(
    (target: string): void => {
      setViewRevision(target)
      setVersionError(null)
      setVersionLoadingRevision(target)
      void review.loadVersion(target).then((state) => {
        setVersionLoadingRevision((current) => (current === target ? null : current))
        if (state === null && target !== revision) setVersionError(t('error.version'))
      })
    },
    [review, revision, t],
  )

  const closePanel = useCallback((): void => {
    if (panel === 'comments') {
      closeComments()
      return
    }
    if (panel === 'tweaks' && draft !== null) {
      // Keep the in-progress draft visible after capturing Tweak state into it.
      setPanel('comments')
      return
    }
    setPanel(null)
    setViewRevision(null)
    setVersionError(null)
    setVersionLoadingRevision(null)
    setManualExport(null)
  }, [closeComments, draft, panel])

  const openSurface = useCallback(
    (surface: ReviewSurface): void => {
      if (panel === surface) {
        closePanel()
        return
      }
      if (draft !== null) commitDraft()
      setManualExport(null)
      if (surface === 'versions') {
        setViewRevision(null)
        setVersionError(null)
        setVersionLoadingRevision(null)
      }
      if (surface === 'notes' && latestNote !== undefined) setSeenNoteId(latestNote.note.id)
      setPanel(surface)
    },
    [closePanel, commitDraft, draft, latestNote, panel],
  )

  const toggleTweaks = useCallback((): void => {
    if (panel === 'tweaks') {
      setPanel(draft !== null ? 'comments' : null)
      return
    }
    setTokensOpen(false)
    setManualExport(null)
    setPanel('tweaks')
  }, [draft, panel])

  /** Apply tokens/screen/state carried by a shared settings JSON imported in the tokens panel. */
  const handleDepthSettingsImport = useCallback(
    (settings: DesignSettings): void => {
      if (settings.screen !== undefined) depth.showScreen(settings.screen)
      if (settings.state !== undefined) depth.setState(settings.state)
      if (settings.tokens !== undefined) {
        const entries = Object.entries(settings.tokens).map(([id, value]) => ({ id, value }))
        if (entries.length > 0) depth.applyTokens(entries)
      }
      const payload = parseTweakSettings(settings)
      if (payload !== null) {
        const result = applyTweakPayload(describeTweaks(bridge.state.tweaks), payload)
        for (const update of result.updates) {
          bridge.send({
            v: PROTOCOL_VERSION,
            type: 'tweak-set',
            groupId: update.groupId,
            controlId: update.controlId,
            value: update.value,
          })
        }
        if (result.applied > 0) {
          setToast({ text: t('tweaks.settingsImported', { count: result.applied }), tone: 'info' })
        }
      }
    },
    [bridge, depth, t],
  )

  /** Apply tokens/screen/state carried by a shared settings JSON imported in the Tweak studio. */
  const handleTweakSettingsImport = useCallback(
    (extras: TweakSettingsExtras): void => {
      if (extras.screen !== undefined) depth.showScreen(extras.screen)
      if (extras.state !== undefined) depth.setState(extras.state)
      if (extras.tokens !== undefined) {
        const entries = Object.entries(extras.tokens).map(([id, value]) => ({ id, value }))
        if (entries.length > 0) depth.applyTokens(entries)
      }
    },
    [depth],
  )

  const toggleTokens = useCallback((): void => {
    if (tokensOpen) {
      setTokensOpen(false)
      return
    }
    if (panel === 'tweaks') setPanel(draft !== null ? 'comments' : null)
    setTokensOpen(true)
  }, [draft, panel, tokensOpen])

  const handleReopenInVersion = useCallback(
    async (commentId: string): Promise<boolean> => {
      if (viewRevision === null) return false
      const result = await review.resolve([commentId], undefined, true, viewRevision)
      if (result !== 'synced') {
        setToast({ text: t('error.resolve'), tone: 'error' })
        return false
      }
      if (viewRevision === revision) await review.refresh()
      else await review.loadVersion(viewRevision)
      return true
    },
    [review, revision, t, viewRevision],
  )

  const handleRestoreVersion = useCallback(
    (state: ReviewState): void => {
      if (revision === undefined) return
      const result = restoreVersionComments(comments, state.comments, revision)
      if (result.restored === 0) {
        setToast({ text: t('versions.diffSame'), tone: 'info' })
        return
      }
      setComments((previous) => restoreVersionComments(previous, state.comments, revision).comments)
      setViewRevision(null)
      setPanel('comments')
      setActiveComment(null)
      setToast({ text: t('versions.restored', { count: result.restored }), tone: 'info' })
    },
    [comments, revision, setComments, t],
  )

  const feedbackFor = (list: readonly ReviewComment[]): string => {
    const view = captureView(bridge.state.variant?.name)
    return buildFeedback({
      t,
      path: props.feedbackPath,
      ...(revision === undefined ? {} : { revision }),
      viewport: `${view.width}×${view.height} (${Math.round(view.scale * 100)}%)`,
      scheme,
      variant: bridge.state.variant,
      tweaks: bridge.state.tweaks,
      comments: list,
      resolution: bridge.state.resolution,
    })
  }

  const exportComments = async (): Promise<void> => {
    const list: EditableReviewComment[] = draft !== null && !comments.some((comment) => comment.id === draft.comment.id)
      ? [...comments, draft.comment]
      : [...comments]
    const text = feedbackFor(list)
    if (await copyFeedback(text) === 'copied') {
      setManualExport(null)
      setToast({ text: t('send.copied'), tone: 'info' })
    } else {
      setManualExport(text)
    }
  }

  const send = async (): Promise<void> => {
    const draftComment = draftMeaningful(draft) ? draft.comment : null
    const outgoing: EditableReviewComment[] = [
      ...comments.filter((comment) => comment.resolved !== true && comment.id !== draftComment?.id),
      ...(draftComment ? [draftComment] : []),
    ]
    if (outgoing.length === 0) {
      setToast({ text: t(comments.length > 0 ? 'comments.allResolvedSend' : 'send.nothing'), tone: 'error' })
      return
    }
    setSending(true)
    try {
      const result = await deliver(feedbackFor(outgoing))
      if (result !== 'failed') {
        if (draftComment !== null) commitDraft()
        await review.syncNow()
        startWatching()
        closeComments()
      }
    } finally {
      setSending(false)
    }
  }

  // Review keyboard shortcuts; rebinding every render keeps handlers fresh.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const action = shortcutAction(event)
      if (action === null) return
      // The Tweak studio owns its own keys (undo/redo, Escape, focus trap);
      // only Escape falls through when focus is outside the studio.
      if ((panel === 'tweaks' || tokensOpen) && action !== 'escape') return
      if (action === 'escape') {
        event.preventDefault()
        if (tool !== 'point') {
          setTool('point')
          return
        }
        if (reselect !== null) {
          setReselect(null)
          props.onAnnotate(false)
          return
        }
        if (tokensOpen) {
          setTokensOpen(false)
          return
        }
        if (props.annotate) {
          handleMode(false)
          return
        }
        if (panel !== null) closePanel()
        return
      }
      if (action === 'toggle-review') {
        event.preventDefault()
        if (props.annotate) handleMode(false)
        else if (frameConnected) handleMode(true)
        return
      }
      if (action === 'comments') {
        event.preventDefault()
        openSurface('comments')
        return
      }
      if (action === 'versions') {
        event.preventDefault()
        openSurface('versions')
        return
      }
      if (action === 'notes') {
        event.preventDefault()
        openSurface('notes')
        return
      }
      if (action === 'screenshot') {
        event.preventDefault()
        openScreenshot()
        return
      }
      if (action === 'tool:point') {
        if (!props.annotate && !frameConnected) return
        event.preventDefault()
        if (!props.annotate) handleMode(true)
        setTool('point')
        return
      }
      const drawTool: DrawTool | null =
        action === 'tool:box' ? 'box' : action === 'tool:arrow' ? 'arrow' : action === 'tool:freehand' ? 'freehand' : null
      if (drawTool !== null) {
        if (!frameConnected) return
        event.preventDefault()
        if (!props.annotate) handleMode(true)
        setTool(drawTool)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [closePanel, frameConnected, handleMode, openScreenshot, openSurface, panel, props, reselect, tokensOpen, tool])

  const variant: VariantState | null = bridge.state.variant
  const visibleTweaks = bridge.state.tweaks.filter((group) => group.visible).length
  const currentView = captureView()
  const overlayViewport: Viewport = { width: Math.max(1, currentView.width), height: Math.max(1, currentView.height) }
  const locatedTarget = reviewView !== null && activeComment !== null
    ? comments.find((comment) => comment.id === activeComment)
    : undefined
  const showLocated = locatedTarget !== undefined && sameView(locatedTarget.view, currentView)
  const overlayShapes: readonly ReviewShape[] = draft !== null
    ? draft.comment.shapes ?? []
    : showLocated
      ? locatedTarget.shapes ?? []
      : []
  const overlayAnchorRect = draft !== null
    ? draft.comment.anchorRect
    : showLocated
      ? locatedTarget.anchorRect
      : undefined
  const overlayAnchorLabel = draft !== null && draft.anchor === 'element' && draft.comment.selector !== VIEWPORT_SELECTOR
    ? draft.comment.snapshot.accessibleName || draft.comment.snapshot.text || draft.comment.selector
    : undefined
  const overlayTool: DrawTool | null = props.annotate && frameConnected && tool !== 'point' ? tool : null
  // The Tweak popover occupies the same bottom-right area; hide the dock so
  // the two never overlap.
  const showDock = props.annotate && frameConnected && panel !== 'tweaks' && !tokensOpen
  const draftCount = draft !== null ? 1 : 0
  const evidenceDoc = useMemo<EvidenceDocument | null>(
    () => (evidenceTarget === null ? null : evidenceDocumentFor(evidenceTarget, { t, title: props.title, scheme })),
    [evidenceTarget, props.title, scheme, t],
  )
  const versionState: ReviewState | null = viewRevision === null
    ? null
    : viewRevision === revision
      ? {
          designPath: reviewPath ?? '',
          revision: revision ?? '',
          version: currentVersion ?? 0,
          comments,
          agentNotes,
          versions,
          listening,
          ...(remote.presence === undefined ? {} : { presence: remote.presence }),
          updatedAt: remote.updatedAt ?? 0,
        }
      : review.versionStates[viewRevision] ?? null
  const versionLoading = viewRevision !== null && versionState === null && versionLoadingRevision === viewRevision
  const commentBadge = comments.length + draftCount
  const sendableCount = comments.filter((comment) => comment.resolved !== true).length + (draftMeaningful(draft) ? 1 : 0)
  const captureTargetLabel = draft !== null
    ? t('tweaks.captureDraft')
    : activeComment !== null
      ? (() => {
          const index = comments.findIndex((comment) => comment.id === activeComment)
          return index >= 0 ? t('tweaks.captureComment', { number: index + 1 }) : null
        })()
      : null
  const tweakExtraSettings = useMemo<TweakSettingsExtras>(() => {
    const tokens: Record<string, string> = {}
    for (const token of bridge.state.tokens) {
      if (token.source === 'tweak') continue
      tokens[token.id] = String(token.value)
    }
    return {
      ...(Object.keys(tokens).length > 0 ? { tokens } : {}),
      ...depth.viewFields(),
    }
  }, [bridge.state.tokens, depth])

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

  const annotateHint = reselect?.key === commentKey
    ? t('comments.reselectHint')
    : tool === 'box'
      ? t('dock.hint.box')
      : tool === 'arrow'
        ? t('dock.hint.arrow')
        : tool === 'freehand'
          ? t('dock.hint.freehand')
          : t('dock.hint.point')

  return (
    <div className="dp-root" data-dpr-root data-dp-seat={props.seat} data-dp-panel={panel ?? 'none'}>
      <ReviewHeader
        t={t}
        title={props.title}
        showTitle={props.seat === 'tab'}
        device={displayedDevice}
        scheme={scheme}
        versionLabel={versionLabel}
        revisionLabel={revisionLabel}
        reviewStatus={reviewStatus}
        syncStatus={review.status}
        syncError={review.error}
        agentNote={latestNote}
        unreadNote={unreadNotes}
        annotate={props.annotate}
        canReview={frameConnected}
        panel={panel}
        commentCount={commentBadge}
        versionCount={versions.length}
        noteCount={agentNotes.length}
        onMode={handleMode}
        onToggleComments={() => openSurface('comments')}
        onOpenVersions={() => openSurface('versions')}
        onOpenNotes={() => openSurface('notes')}
        onRetrySync={review.retry}
      />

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
          if (draft !== null) commitDraft()
          if (reviewView) setReviewView({ ...reviewView, fit: true })
          else setFit(true)
        }}
        onZoom={(next) => {
          if (draft !== null) commitDraft()
          if (reviewView) setReviewView({ ...reviewView, fit: false, scale: next })
          else {
            setFit(false)
            setZoom(next)
          }
        }}
        tweakCount={frameConnected ? visibleTweaks : 0}
        tweaksOpen={panel === 'tweaks'}
        onToggleTweaks={toggleTweaks}
        variant={frameConnected ? variant : null}
        language={language}
        onLanguage={(next: Language) => setLanguage(next)}
        onReload={document.reload}
      />

      {frameConnected && depth.hasDepth ? (
        <div className="dp-depth" data-dp-depth="">
          <ScreensNavigator
            screens={depth.screens}
            states={depth.states}
            language={language}
            onShow={depth.showScreen}
            onBack={depth.back}
            onState={depth.setState}
          />
          {depth.tokens.length > 0 ? (
            <button
              type="button"
              className="dp-secondary dp-depth-tokens"
              data-dp-action="tokens"
              aria-expanded={tokensOpen}
              aria-haspopup="dialog"
              onClick={toggleTokens}
            >
              {depthLabels(language).tokens}
            </button>
          ) : null}
        </div>
      ) : null}

      {reviewing ? (
        <div className="dp-banner">
          <span>{t('comments.savedView')}</span>
          <button type="button" className="dp-link-btn" onClick={returnToPreview}>
            {t('comments.followPreview')}
          </button>
        </div>
      ) : null}

      {listening ? (
        <div className="dp-banner dp-agent-waiting" role="status" data-dp-agent-waiting="">
          <span className="dp-pulse-dot" aria-hidden="true" />
          <span>{t('review.agentWaiting')}</span>
          <span className="dp-banner-hint">{t('review.agentWaitingHint')}</span>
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

      <div className="dp-stage-wrap">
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
              <AnnotationOverlay
                viewport={overlayViewport}
                shapes={overlayShapes}
                {...(overlayAnchorRect === undefined ? {} : { anchorRect: overlayAnchorRect })}
                {...(overlayAnchorLabel === undefined ? {} : { anchorLabel: overlayAnchorLabel })}
                tool={overlayTool}
                maxShapes={MAX_SHAPES}
                onAddShape={addShape}
              />
            </div>
          ) : null}
        </div>
        {evidenceTarget !== null && evidenceDoc !== null ? (
          <EvidencePreview
            t={t}
            document={evidenceDoc}
            comment={evidenceTarget}
            onClose={() => setEvidenceTarget(null)}
            onToast={(text, tone) => setToast({ text, tone: tone ?? 'info' })}
          />
        ) : null}
      </div>

      {/*
        The dock is a direct child of `.dp-root` (the same containing block as
        the review sheets), so `min(46%, 380px)` resolves against one box for
        both the sheet height and the dock's offset above an open sheet.
      */}
      {showDock ? (
        <div className="dp-dock-wrap">
          <AnnotationDock
            t={t}
            tool={tool}
            onTool={(next) => setTool(next)}
            canDraw={frameConnected}
            shapeCount={draft?.comment.shapes?.length ?? 0}
            onUndo={undoShape}
            onScreenshot={openScreenshot}
            screenshotDisabled={draft === null && activeComment === null && comments.length === 0}
          />
          <div className="dp-annotate-hint" data-dp-hint={tool}>
            {annotateHint}
          </div>
        </div>
      ) : null}

      {panel === 'comments' ? (
        <CommentSheet
          t={t}
          comments={comments}
          archivedComments={enabled && document.status === 'ready' ? archivedComments : []}
          resolution={bridge.state.resolution}
          activeId={activeComment}
          canSend={sendableCount > 0}
          sending={sending}
          canLocate={frameConnected}
          manualExport={manualExport}
          draft={draft}
          title={props.title}
          scheme={scheme}
          listening={listening}
          onSend={() => void send()}
          onCopy={() => void exportComments()}
          onNote={updateNote}
          onDelete={removeComment}
          onLocate={locate}
          onReselect={selectAgain}
          onImportArchive={() => setComments((current) => mergeArchivedComments<EditableReviewComment>(current, archivedComments))}
          onClose={closeComments}
          onDraftNote={updateDraftNote}
          onDraftAdd={() => {
            commitDraft()
          }}
          onDraftDiscard={discardDraft}
          onDraftPickElement={() => {
            setTool('point')
            props.onAnnotate(true)
          }}
          onEvidence={openEvidence}
          onReply={handleReply}
          onResolve={handleResolve}
        />
      ) : null}

      {panel === 'versions' ? (
        <VersionsSurface
          t={t}
          currentRevision={revision ?? ''}
          currentComments={comments}
          currentAgentNotes={agentNotes}
          currentVersion={currentVersion}
          versions={versions}
          offline={review.status === 'offline'}
          viewRevision={viewRevision}
          versionState={versionState}
          versionLoading={versionLoading}
          versionError={versionError}
          onOpenVersion={openVersion}
          onBack={() => {
            setViewRevision(null)
            setVersionError(null)
            setVersionLoadingRevision(null)
          }}
          onRestore={handleRestoreVersion}
          onReopenComment={handleReopenInVersion}
          onClose={closePanel}
          onRetryVersion={() => {
            if (viewRevision !== null) openVersion(viewRevision)
          }}
        />
      ) : null}

      {panel === 'notes' ? (
        <AgentNotesSurface
          t={t}
          notes={agentNotes}
          currentRevision={revision ?? ''}
          versions={versions}
          comments={comments}
          latestId={latestNote?.note.id}
          loading={review.status === 'connecting'}
          offline={review.status === 'offline'}
          onClose={() => setPanel(null)}
          onRetry={review.retry}
        />
      ) : null}

      {panel === 'tweaks' && frameConnected ? (
        <TweakStudio
          t={t}
          groups={bridge.state.tweaks}
          designKey={designKey}
          variant={bridge.state.variant}
          captureTarget={captureTargetLabel}
          resetKey={`${frameUrl ?? commentKey}`}
          externalEpoch={externalTweakEpoch}
          extraSettings={tweakExtraSettings}
          onImportSettings={handleTweakSettingsImport}
          onSelectVariant={depth.selectVariant}
          onSet={(groupId, controlId, value) =>
            bridge.send({ v: PROTOCOL_VERSION, type: 'tweak-set', groupId, controlId, value })
          }
          onReset={(groupId) => bridge.send({ v: PROTOCOL_VERSION, type: 'tweak-reset', groupId })}
          onCapture={captureCurrentTweaks}
          onClose={closePanel}
          onToast={(text, tone) => setToast({ text, tone: tone ?? 'info' })}
        />
      ) : null}

      {tokensOpen && frameConnected ? (
        <DesignTokens
          tokens={depth.tokens}
          language={language}
          onSet={depth.setToken}
          onApply={depth.applyTokens}
          onReset={depth.resetTokens}
          onRefresh={depth.refresh}
          onClose={() => setTokensOpen(false)}
          onImportSettings={handleDepthSettingsImport}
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
