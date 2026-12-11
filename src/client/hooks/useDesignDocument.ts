/** Read design file bytes and keep them fresh as the resource version moves. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { DesignContext } from '../platform.ts'
import { workspaceFilesOf } from '../platform.ts'
import { parseFileAddress } from '../../shared/address.ts'

export type DocStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface DocError {
  readonly code?: string
  readonly message: string
}

export interface DesignDocument {
  readonly status: DocStatus
  readonly html: string | null
  /** Whether the last successful content may still be displayed. */
  readonly canPreview: boolean
  readonly error: DocError | null
  /** Advances only after a successful manual reload. */
  readonly frameRevision: number
  readonly refresh: () => void
  readonly reload: () => void
  /** Host absolute path from the successful read; the stable key for comments. */
  readonly absolutePath?: string
}

interface LoadedDesign {
  readonly html: string
  readonly absolutePath: string
  readonly frameRevision: number
}

function describeError(error: unknown): DocError {
  const record = error as { code?: unknown; message?: unknown } | null
  const code = typeof record?.code === 'string' ? record.code : undefined
  const message = typeof record?.message === 'string' && record.message.length > 0 ? record.message : 'read failed'
  return { code, message }
}

/**
 * Read one file path through the Session's workspace-files Remote.
 *
 * `undefined` or an empty path is not a file: an enabled hook reports it as an
 * error, while a disabled hook stays idle. The same state machine serves the
 * sidebar tab (an address parsed to a path) and the inline card (a fence path).
 *
 * @param ctx - client context carrying the workspace-files Remote.
 * @param sessionId - authorizing Session.
 * @param path - workspace-relative or absolute file path.
 * @param version - resource freshness token; a change triggers a re-read.
 * @param enabled - false keeps the document idle.
 * @returns the current document, its error, and a manual reload.
 */
function useBytesDocument(
  ctx: DesignContext,
  sessionId: string,
  path: string | undefined,
  version: string | undefined,
  enabled: boolean,
): DesignDocument {
  const target = useMemo(() => ({ ctx, sessionId, path }), [ctx, sessionId, path])
  const [result, setResult] = useState<{
    target: typeof target
    status: DocStatus
    loaded?: LoadedDesign
    error: DocError | null
  }>()
  const [read, setRead] = useState({ check: 0, reload: 0 })

  useEffect(() => {
    if (!enabled) return
    const fail = (error: DocError) => {
      setResult((previous) => ({
        target, status: 'error', error,
        loaded: previous?.target === target ? previous.loaded : undefined,
      }))
    }
    const remote = workspaceFilesOf(target.ctx)
    if (remote === undefined) {
      fail({ code: 'no-remote', message: 'workspace files are unavailable' })
      return
    }
    if (!target.path) {
      fail({ code: 'no-address', message: 'no file path' })
      return
    }
    const controller = new AbortController()
    setResult((previous) => previous?.target === target
      ? { ...previous, status: 'loading' }
      : { target, status: 'loading', error: null })
    remote
      .readBytes(target.sessionId, target.path, {}, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        if (!result.ok) {
          fail({ code: result.error.code, message: result.error.message })
          return
        }
        let text: string
        try {
          text = new TextDecoder('utf-8', { fatal: true }).decode(result.value.data)
        } catch {
          fail({ code: 'not-utf8', message: 'not valid UTF-8' })
          return
        }
        setResult({
          target, status: 'ready', error: null,
          loaded: { html: text, absolutePath: result.value.absolutePath, frameRevision: read.reload },
        })
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        fail(describeError(cause))
      })
    return () => controller.abort()
  }, [target, version, enabled, read])

  const refresh = useCallback(() => setRead((value) => ({ ...value, check: value.check + 1 })), [])
  const reload = useCallback(() => setRead((value) => ({ ...value, reload: value.reload + 1 })), [])

  // Ignore the former target immediately, even before the new effect starts.
  const current = result?.target === target ? result : undefined
  return {
    status: enabled ? current?.status ?? 'loading' : 'idle',
    html: current?.loaded?.html ?? null,
    canPreview: enabled && current?.loaded !== undefined && current.error === null,
    error: current?.error ?? null,
    frameRevision: current?.loaded?.frameRevision ?? 0,
    absolutePath: current?.loaded?.absolutePath,
    refresh,
    reload,
  }
}

/**
 * Load one design document from a `dsh-resource://file/...` address.
 * @param ctx - client context carrying the workspace-files Remote.
 * @param sessionId - authorizing Session.
 * @param address - complete file resource address.
 * @param version - resource freshness token; a change triggers a re-read.
 * @param enabled - false keeps the document idle (script policy off).
 * @returns the current document, its error, and a manual reload.
 */
export function useDesignDocument(
  ctx: DesignContext,
  sessionId: string,
  address: string,
  version: string | undefined,
  enabled: boolean,
): DesignDocument {
  const ref = parseFileAddress(address)
  return useBytesDocument(ctx, sessionId, ref?.path, version, enabled)
}

/**
 * Load one design document from a workspace path (an inline card's fence).
 * @param ctx - client context carrying the workspace-files Remote.
 * @param sessionId - authorizing Session.
 * @param path - workspace-relative or absolute file path.
 * @param version - resource freshness token; a change triggers a re-read.
 * @param enabled - false keeps the document idle (script policy off or no target).
 * @returns the current document, its error, and a manual reload.
 */
export function useDesignPathDocument(
  ctx: DesignContext,
  sessionId: string,
  path: string,
  version: string | undefined,
  enabled: boolean,
): DesignDocument {
  return useBytesDocument(ctx, sessionId, path.length > 0 ? path : undefined, version, enabled)
}
