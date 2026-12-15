/**
 * The design preview tab body.
 *
 * The tab owns the file resource and the live-update policy: the preview pauses
 * a newer version while the user annotates, then offers a reload. Presentation
 * itself lives in {@link DesignSurface}, shared with the inline card.
 */
import { useCallback, useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { commentKeyOf, parseFileAddress, revisionOf } from '../shared/address'
import { DesignSurface } from './DesignSurface'
import { sessionWorkspaceRoot, workspaceRelativePath } from './design-path'
import { useDesignDocument } from './hooks/useDesignDocument'
import { useColorScheme, useDeveloperTools } from './hooks/useUiState'
import type { DesignContext } from './platform'
import type { DesignTabProps } from './types'

/**
 * Build the tab component for one plugin context.
 * @param ctx - client context.
 * @returns the React component registered as the tab body.
 */
export function makeDesignTab(ctx: DesignContext): (props: DesignTabProps) => ReactElement {
  return function DesignTab(props: DesignTabProps): ReactElement {
    const { sessionId } = props
    const { tab } = props.useTabInfo()
    const info = props.useResource(tab.contentId)
    const file = parseFileAddress(tab.contentId)
    const version = info.value?.version
    const enabled = useDeveloperTools(ctx)
    const domScheme = useColorScheme()
    const scheme = props.useTheme?.((snapshot) => snapshot.active.colorScheme) ?? domScheme
    // The tab address carries the absolute path; the review mirror is read
    // relative to the Session's workspace root. `useSessions` is a standard
    // slot prop, so the root is available without adding a DSH import.
    const useSessions = props.useSessions
    const workspaceRoot = useSessions === undefined ? undefined : useSessions((state) => sessionWorkspaceRoot(state, sessionId))
    const [annotate, setAnnotate] = useState(false)

    const appliedVersion = useRef<string | undefined>(undefined)
    if (!annotate) appliedVersion.current = version
    const suspended = annotate
    const docVersion = suspended ? appliedVersion.current : version
    const document = useDesignDocument(ctx, sessionId, tab.contentId, docVersion, enabled)

    // Include the loaded content in the key so a new file version starts a
    // clean comment list; 'pending' keeps the loading frame from borrowing the
    // previous version's comments.
    const revision = useMemo(() => document.html === null ? 'pending' : revisionOf(document.html), [document.html])
    const absolutePath = document.absolutePath ?? info.value?.absolutePath
    const commentKey = commentKeyOf(absolutePath, tab.contentId, revision)
    const legacyCommentKey = commentKeyOf(absolutePath, tab.contentId)
    const updateAvailable = suspended && version !== appliedVersion.current
    const rawWorkspacePath = file?.path ?? parseFileAddress(tab.contentId)?.path
    const workspacePath = workspaceRelativePath(rawWorkspacePath, workspaceRoot)

    const bindRefresh = useCallback(
      (reload: () => void) => tab.actions.bindCommands({ refresh: reload }),
      [tab.actions],
    )

    const openInHtmlPreview = useCallback(() => {
      ctx.sidebarRight.openResource(tab.contentId, { kind: 'text' })
    }, [ctx, tab.contentId])

    return (
      <DesignSurface
        ctx={ctx}
        sessionId={sessionId}
        title={tab.title}
        document={document}
        enabled={enabled}
        annotate={annotate}
        onAnnotate={setAnnotate}
        updateAvailable={updateAvailable}
        commentKey={commentKey}
        legacyCommentKey={legacyCommentKey}
        feedbackPath={document.absolutePath ?? file?.path ?? tab.contentId}
        workspacePath={workspacePath}
        scheme={scheme}
        seat="tab"
        bindRefresh={bindRefresh}
        onOpenHtmlPreview={openInHtmlPreview}
      />
    )
  }
}
