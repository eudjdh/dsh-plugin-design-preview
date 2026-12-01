/** Read the design file bytes and keep them fresh as the resource version moves. */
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
}

function describeError(error: unknown): DocError {
  const record = error as { code?: unknown; message?: unknown } | null
  const code = typeof record?.code === 'string' ? record.code : undefined
  const message = typeof record?.message === 'string' && record.message.length > 0 ? record.message : 'read failed'
  return { code, message }
}

/**
 * Load one design document.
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
  const [status, setStatus] = useState<DocStatus>('idle')
  const [html, setHtml] = useState<string | null>(null)
  const [error, setError] = useState<DocError | null>(null)
  const [revision, setRevision] = useState(0)
  const requestRef = useRef(0)

  useEffect(() => {
    if (!enabled) {
      setStatus('idle')
      return
    }
    const ref = parseFileAddress(address)
    const remote = workspaceFilesOf(ctx)
    if (!ref || !remote) {
      setError({ code: 'no-remote', message: 'workspace files are unavailable' })
      setStatus('error')
      return
    }
    const request = ++requestRef.current
    const controller = new AbortController()
    setStatus('loading')
    setError(null)
    remote
      .readBytes(sessionId, ref.path, {}, controller.signal)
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
        setHtml(text)
        setStatus('ready')
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted || request !== requestRef.current) return
        setError(describeError(cause))
        setStatus('error')
      })
    return () => controller.abort()
  }, [ctx, sessionId, address, version, enabled, revision])

  const reload = useCallback(() => setRevision((value) => value + 1), [])

  return { status, html, error, reload }
}
