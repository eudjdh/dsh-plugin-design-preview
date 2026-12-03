/** Read design file bytes and keep them fresh as the resource version moves. */
import { useCallback, useEffect, useRef, useState } from 'react'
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
  readonly error: DocError | null
  readonly reload: () => void
  /** Host absolute path from the successful read; the stable key for comments. */
  readonly absolutePath?: string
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
  const [status, setStatus] = useState<DocStatus>('idle')
  const [html, setHtml] = useState<string | null>(null)
  const [error, setError] = useState<DocError | null>(null)
  const [absolutePath, setAbsolutePath] = useState<string | undefined>(undefined)
  const [revision, setRevision] = useState(0)
  const requestRef = useRef(0)

  useEffect(() => {
    if (!enabled) {
      setStatus('idle')
      return
    }
    const remote = workspaceFilesOf(ctx)
    if (remote === undefined) {
      setError({ code: 'no-remote', message: 'workspace files are unavailable' })
      setStatus('error')
      return
    }
    if (path === undefined || path.length === 0) {
      setError({ code: 'no-address', message: 'no file path' })
      setStatus('error')
      return
    }
    const request = ++requestRef.current
    const controller = new AbortController()
    setStatus('loading')
    setError(null)
    remote
      .readBytes(sessionId, path, {}, controller.signal)
      .then((result) => {
        if (request !== requestRef.current) return
        if (!result.ok) {
          setError({ code: result.error.code, message: result.error.message })
          setStatus('error')
          return
        }
        let text: string
        try {
          text = new TextDecoder('utf-8', { fatal: true }).decode(result.value.data)
        } catch {
          setError({ code: 'not-utf8', message: 'not valid UTF-8' })
          setStatus('error')
          return
        }
        setAbsolutePath(result.value.absolutePath)
        setHtml(text)
        setStatus('ready')
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted || request !== requestRef.current) return
        setError(describeError(cause))
        setStatus('error')
      })
    return () => controller.abort()
  }, [ctx, sessionId, path, version, enabled, revision])

  const reload = useCallback(() => setRevision((value) => value + 1), [])

  return { status, html, error, reload, absolutePath }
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
