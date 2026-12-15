/**
 * React binding for the host review loop.
 *
 * One controller exists per (design path, content revision) while the surface
 * is mounted and enabled. It reads state on open/focus/visibility, polls for
 * agent notes and resolutions, pushes local edits, reports drafts as presence
 * and falls back to the local comment store when the host command is missing
 * or fails.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReviewComment, ReviewState } from '../../shared/review.ts'
import type { DesignContext } from '../platform.ts'
import { commentsSnapshot, setCommentsStore } from '../comments.ts'
import { createReviewTransport } from '../review-client.ts'
import type { ReviewTransport } from '../review-client.ts'
import { EMPTY_REMOTE_INFO, ReviewSyncController } from '../review-sync.ts'
import type { ReviewActionResult, ReviewRemoteInfo, SyncStatus } from '../review-sync.ts'

export interface UseReviewSyncOptions {
  readonly ctx: DesignContext
  readonly sessionId: string
  /** Host review key: the design file path (absolute when known). */
  readonly designPath: string | undefined
  /** Workspace-relative design path; enables the non-logging mirror read. */
  readonly workspacePath?: string
  /** Content revision tag; undefined while the document is loading. */
  readonly revision: string | undefined
  /** Local comment store key for this revision. */
  readonly commentKey: string
  /** Current local comments (the store's snapshot). */
  readonly comments: readonly ReviewComment[]
  /** Number of uncommitted drafts, reported via presence. */
  readonly drafts: number
  readonly enabled: boolean
  /** Whether to poll while mounted (open review surface, draft, listening, post-send watch). */
  readonly polling?: boolean
  readonly pollMs?: number
  readonly syncDelayMs?: number
  readonly presenceDelayMs?: number
}

export interface ReviewSyncApi {
  readonly status: SyncStatus
  readonly error: string | undefined
  readonly remote: ReviewRemoteInfo
  readonly versionStates: Readonly<Record<string, ReviewState | undefined>>
  readonly reply: (commentId: string, text: string, revision?: string) => Promise<ReviewActionResult>
  readonly resolve: (
    commentIds: readonly string[],
    note?: string,
    reopen?: boolean,
    revision?: string,
  ) => Promise<ReviewActionResult>
  readonly loadVersion: (revision: string) => Promise<ReviewState | null>
  readonly syncNow: () => Promise<'synced' | 'local'>
  readonly refresh: () => Promise<'online' | 'offline'>
  readonly retry: () => void
}

/**
 * Subscribe one review surface to the host review store.
 * @param options - identity, local store key and polling cadence.
 * @returns host-managed state plus action bindings.
 */
export function useReviewSync(options: UseReviewSyncOptions): ReviewSyncApi {
  const {
    ctx,
    sessionId,
    designPath,
    workspacePath,
    revision,
    commentKey,
    comments,
    drafts,
    enabled,
    polling = true,
    pollMs = 3_000,
    syncDelayMs = 320,
    presenceDelayMs = 500,
  } = options

  const transport = useMemo<ReviewTransport | undefined>(
    () => createReviewTransport(ctx, sessionId, { workspacePath }),
    [ctx, sessionId, workspacePath],
  )

  const [status, setStatus] = useState<SyncStatus>('connecting')
  const [error, setError] = useState<string | undefined>(undefined)
  const [remote, setRemote] = useState<ReviewRemoteInfo>(EMPTY_REMOTE_INFO)
  const [versionStates, setVersionStates] = useState<Record<string, ReviewState | undefined>>({})
  const controllerRef = useRef<ReviewSyncController | null>(null)
  const draftsRef = useRef(drafts)
  draftsRef.current = drafts
  const pollingRef = useRef(polling)
  pollingRef.current = polling

  const active = enabled && designPath !== undefined && designPath.length > 0 && revision !== undefined && revision.length > 0

  useEffect(() => {
    setVersionStates({})
    if (!active || designPath === undefined || revision === undefined) {
      controllerRef.current?.stop()
      controllerRef.current = null
      setStatus('offline')
      setError(undefined)
      setRemote(EMPTY_REMOTE_INFO)
      return undefined
    }
    setStatus('connecting')
    setError(undefined)
    setRemote(EMPTY_REMOTE_INFO)
    const controller = new ReviewSyncController({
      transport,
      designPath,
      revision,
      pollMs,
      syncDelayMs,
      presenceDelayMs,
      polling: pollingRef.current,
      callbacks: {
        getComments: () => commentsSnapshot<ReviewComment>(commentKey),
        setComments: (next) => setCommentsStore<ReviewComment>(commentKey, next),
        onRemote: (info) => setRemote(info),
        onStatus: (next, message) => {
          setStatus(next)
          setError(message)
        },
      },
    })
    controllerRef.current = controller
    controller.start()
    controller.setPresence({
      drafts: draftsRef.current,
      visible: typeof document === 'undefined' || document.visibilityState !== 'hidden',
    })

    const onFocus = (): void => {
      controller.setVisible(true)
      void controller.refresh()
    }
    const onVisibility = (): void => {
      controller.setVisible(typeof document === 'undefined' || document.visibilityState !== 'hidden')
    }
    window.addEventListener('focus', onFocus)
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('focus', onFocus)
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
      controller.stop()
      if (controllerRef.current === controller) controllerRef.current = null
    }
  }, [active, transport, designPath, revision, commentKey, pollMs, syncDelayMs, presenceDelayMs])

  // Push local edits (notes, shapes, deletes, committed drafts) to the host.
  useEffect(() => {
    controllerRef.current?.localChanged(comments)
  }, [comments])

  // Poll only while the user is actively reviewing or an agent is responding.
  useEffect(() => {
    controllerRef.current?.setPolling(polling)
  }, [polling])

  // Report draft count / visibility so the agent and other viewers see activity.
  useEffect(() => {
    controllerRef.current?.setPresence({
      drafts,
      visible: typeof document === 'undefined' || document.visibilityState !== 'hidden',
    })
  }, [drafts])

  const reply = useCallback(async (commentId: string, text: string, targetRevision?: string): Promise<ReviewActionResult> => {
    const controller = controllerRef.current
    if (!controller) return 'failed'
    return controller.reply(commentId, text, targetRevision)
  }, [])

  const resolve = useCallback(
    async (
      commentIds: readonly string[],
      note?: string,
      reopen = false,
      targetRevision?: string,
    ): Promise<ReviewActionResult> => {
      const controller = controllerRef.current
      if (!controller) return 'failed'
      return controller.resolve(commentIds, note, reopen, targetRevision)
    },
    [],
  )

  const loadVersion = useCallback(async (targetRevision: string): Promise<ReviewState | null> => {
    const controller = controllerRef.current
    if (!controller) return null
    const state = await controller.loadVersion(targetRevision)
    if (state) setVersionStates((previous) => ({ ...previous, [targetRevision]: state }))
    return state
  }, [])

  const syncNow = useCallback(async (): Promise<'synced' | 'local'> => {
    const controller = controllerRef.current
    if (!controller) return 'local'
    return controller.syncNow()
  }, [])

  const refresh = useCallback(async (): Promise<'online' | 'offline'> => {
    const controller = controllerRef.current
    if (!controller) return 'offline'
    return controller.refresh()
  }, [])

  const retry = useCallback((): void => {
    void controllerRef.current?.refresh()
  }, [])

  return { status, error, remote, versionStates, reply, resolve, loadVersion, syncNow, refresh, retry }
}
