/** React bindings for comments, theme and the developer-tools preference. */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { DesignContext, ObservableSnapshot } from '../platform.ts'
import { developerToolsOf } from '../platform.ts'
import type { ColorScheme, DesignComment } from '../../shared/types.ts'
import { commentsSnapshot, hasUnsavedComments, setCommentsStore, subscribeComments } from '../comments.ts'

const EMPTY_COMMENTS: readonly DesignComment[] = []

/**
 * Comments for one persistence key, shared by every occurrence and browser tab.
 * The generic parameter lets the review UI keep its `ReviewComment` extensions
 * on the same local-first store as the 0.4.0 comment list.
 */
export function useComments<C extends DesignComment = DesignComment>(key: string): [
  readonly C[], Dispatch<SetStateAction<readonly C[]>>, boolean,
] {
  const subscribe = useCallback((listener: () => void) => subscribeComments(key, listener), [key])
  const snapshot = useCallback(() => commentsSnapshot<C>(key), [key])
  const comments = useSyncExternalStore(subscribe, snapshot, () => EMPTY_COMMENTS as readonly C[])
  const pending = useCallback(() => hasUnsavedComments(key), [key])
  const unsaved = useSyncExternalStore(subscribe, pending, () => false)
  const update = useCallback<Dispatch<SetStateAction<readonly C[]>>>(
    (action) => setCommentsStore<C>(key, action),
    [key],
  )
  return [comments, update, unsaved]
}

const noopUnsubscribe = (): void => {}

/** The application color scheme, read from the attribute the theme presenter toggles. */
export function useColorScheme(): ColorScheme {
  const read = (): ColorScheme =>
    typeof document !== 'undefined' && document.body?.hasAttribute('data-ds-dark-theme') === true ? 'dark' : 'light'
  const [scheme, setScheme] = useState<ColorScheme>(read)

  useEffect(() => {
    const body = document.body
    if (!body) return
    const observer = new MutationObserver(() => setScheme(read()))
    observer.observe(body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] })
    setScheme(read())
    return () => observer.disconnect()
  }, [])

  return scheme
}

/** Whether scripted previews are allowed by the shared developer-tools setting. */
export function useDeveloperTools(ctx: DesignContext): boolean {
  const enabled: ObservableSnapshot<boolean> | undefined = developerToolsOf(ctx)
  const subscribe = useCallback(
    (listener: () => void) => (enabled ? enabled.subscribe(listener) : noopUnsubscribe),
    [enabled],
  )
  const snapshot = useCallback(() => (enabled ? enabled.getSnapshot() : true), [enabled])
  return useSyncExternalStore(subscribe, snapshot, () => true)
}
