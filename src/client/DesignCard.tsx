/**
 * Inline design card for a `design-preview` Markdown fence.
 *
 * The assistant writes the design file and then appends a fence naming its
 * workspace path; this component loads that file in the current Session and
 * renders the shared {@link DesignSurface} inside the message. The card keeps
 * the conversation intact and remains part of the reply's Markdown, so reload,
 * resume and fork restore it from the Session log.
 */
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { commentKeyOf, fileAddressOf, revisionOf } from '../shared/address'
import { DESIGN_KIND } from '../shared/constants'
import { DesignSurface } from './DesignSurface'
import { Icon } from './components/Icon'
import { parseDesignFence } from './fence'
import { useDesignPathDocument } from './hooks/useDesignDocument'
import { useColorScheme, useDeveloperTools } from './hooks/useUiState'
import { useTranslate } from './i18n'
import type { DesignContext, UseTheme } from './platform'

/** Props the Chat fence HOC passes to the card, plus the Session identity. */
export interface DesignFenceProps {
  /** Fence language; unused, kept for the slot's dispatch contract. */
  readonly lang?: string
  /** Raw fence body: the path plus optional `title`/`height`. */
  readonly code: string
  /** True while the message is still streaming; the plain code block shows then. */
  readonly streaming?: boolean
  /** The default code block, rendered while streaming or for an invalid body. */
  readonly children?: ReactNode
  /** Session that authorizes the file read. */
  readonly sessionId: string
  /** Standard theme hook supplied by the DSH 0.3 slot runtime. */
  readonly useTheme?: UseTheme
}

function basename(path: string): string {
  const clean = path.split(/[?#]/, 1)[0] ?? path
  const slash = clean.lastIndexOf('/')
  const name = clean.slice(slash + 1)
  return name.length > 0 ? name : clean
}

/**
 * Build the fence component for one plugin context.
 * @param ctx - client context carrying the sidebar and conversation services.
 * @returns the React component registered for the `design-preview` language.
 */
export function makeDesignFence(ctx: DesignContext): (props: DesignFenceProps) => ReactNode {
  return function DesignFence(props: DesignFenceProps): ReactNode {
    const t = useTranslate()
    const parsed = useMemo(
      () => (props.streaming === true ? null : parseDesignFence(props.code)),
      [props.code, props.streaming],
    )
    const enabled = useDeveloperTools(ctx)
    const domScheme = useColorScheme()
    const scheme = props.useTheme?.((snapshot) => snapshot.active.colorScheme) ?? domScheme
    const [annotate, setAnnotate] = useState(false)
    const [expanded, setExpanded] = useState(false)
    const document = useDesignPathDocument(
      ctx,
      props.sessionId,
      parsed?.path ?? '',
      undefined,
      enabled && parsed !== null,
    )
    const path = parsed?.path ?? ''
    const absolutePath = document.absolutePath
    const commentKey = useMemo(
      () =>
        commentKeyOf(
          absolutePath,
          `fence:${path}`,
          document.html === null ? 'pending' : revisionOf(document.html),
        ),
      [absolutePath, document.html, path],
    )
    const address = useMemo(
      () => (absolutePath === undefined ? undefined : fileAddressOf(props.sessionId, absolutePath)),
      [absolutePath, props.sessionId],
    )
    const openInHtmlPreview = useMemo(
      () => (address === undefined ? undefined : () => ctx.sidebarRight.openResource(address, { kind: 'text' })),
      [address, ctx],
    )
    const openInTab = useMemo(
      () => (address === undefined ? undefined : () => ctx.sidebarRight.openResource(address, { kind: DESIGN_KIND })),
      [address, ctx],
    )

    useEffect(() => {
      if (annotate || parsed === null || props.streaming === true) return undefined
      const onFocus = () => document.refresh()
      window.addEventListener('focus', onFocus)
      return () => window.removeEventListener('focus', onFocus)
    }, [annotate, document.refresh, parsed, props.streaming])

    if (props.streaming === true || parsed === null) return props.children ?? null

    const title = parsed.title ?? basename(parsed.path)
    const height = !expanded && parsed.height !== undefined ? { height: `${parsed.height}px` } : undefined
    return (
      <figure className={`dp-card${expanded ? ' is-expanded' : ''}`} style={height} data-dpr-card aria-label={title}>
        <figcaption className="dp-card-head">
          <Icon name="desktop" size={14} />
          <span className="dp-card-title">{title}</span>
          <span className="dp-card-path" title={parsed.path}>
            {parsed.path}
          </span>
          {openInTab ? (
            <button
              type="button"
              className="dp-card-btn"
              title={t('card.openTab')}
              aria-label={t('card.openTab')}
              onClick={openInTab}
            >
              <Icon name="external" size={13} />
            </button>
          ) : null}
          <button
            type="button"
            className="dp-card-btn"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            <Icon name={expanded ? 'minus' : 'plus'} size={13} />
            <span>{expanded ? t('card.collapse') : t('card.expand')}</span>
          </button>
        </figcaption>
        <DesignSurface
          ctx={ctx}
          sessionId={props.sessionId}
          title={title}
          document={document}
          enabled={enabled}
          annotate={annotate}
          onAnnotate={setAnnotate}
          updateAvailable={false}
          commentKey={commentKey}
          legacyCommentKey={commentKeyOf(absolutePath, `fence:${path}`)}
          feedbackPath={absolutePath ?? parsed.path}
          workspacePath={parsed.path}
          scheme={scheme}
          seat="card"
          onOpenHtmlPreview={openInHtmlPreview}
        />
      </figure>
    )
  }
}
