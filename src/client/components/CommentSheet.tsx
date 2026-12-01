/** Comment list as a bottom sheet inside the preview pane. */
import { useEffect, useRef } from 'react'
import type { ReactElement } from 'react'
import type { Translate } from '../platform.ts'
import type { DesignComment } from '../../shared/types.ts'
import { Icon } from './Icon.tsx'

export interface CommentSheetProps {
  readonly t: Translate
  readonly comments: readonly DesignComment[]
  readonly resolution: Readonly<Record<string, boolean>>
  readonly activeId: string | null
  readonly onNote: (id: string, note: string) => void
  readonly onDelete: (id: string) => void
  readonly onLocate: (id: string) => void
  readonly onClose: () => void
}

/**
 * Render the comment sheet.
 * @param props - comments and handlers.
 * @returns the sheet element.
 */
export function CommentSheet(props: CommentSheetProps): ReactElement {
  const { t, comments, resolution, activeId } = props
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    if (!activeId) return
    const container = listRef.current?.querySelector<HTMLTextAreaElement>(`[data-comment-id="${CSS.escape(activeId)}"] textarea`)
    container?.focus()
    container?.closest('li')?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  return (
    <section className="dp-sheet" aria-label={t('comments.title')}>
      <header className="dp-sheet-head">
        <span className="dp-sheet-title">{t('comments.title')}</span>
        <span className="dp-sheet-count">{comments.length === 1 ? t('comments.countOne') : t('comments.countMany', { count: comments.length })}</span>
        <button type="button" className="dp-icon-btn" aria-label={t('comments.title')} onClick={props.onClose}>
          <Icon name="close" size={14} />
        </button>
      </header>
      {comments.length === 0 ? (
        <p className="dp-empty-hint">{t('comments.empty')}</p>
      ) : (
        <ul className="dp-comments" ref={listRef}>
          {comments.map((comment, index) => {
            const stale = resolution[comment.id] === false
            return (
              <li
                key={comment.id}
                className={`dp-comment${comment.id === activeId ? ' is-active' : ''}${stale ? ' is-stale' : ''}`}
                data-comment-id={comment.id}
              >
                <button
                  type="button"
                  className="dp-comment-index"
                  title={t('comments.locate')}
                  aria-label={t('comments.locate')}
                  onClick={() => props.onLocate(comment.id)}
                >
                  {index + 1}
                </button>
                <div className="dp-comment-main">
                  <div className="dp-comment-meta">
                    <code>{comment.selector}</code>
                    {comment.snapshot.text.length > 0 ? <span className="dp-comment-text">{comment.snapshot.text}</span> : null}
                  </div>
                  <textarea
                    className="dp-comment-note"
                    rows={2}
                    value={comment.note}
                    placeholder={t('comments.placeholder')}
                    aria-label={t('comments.placeholder')}
                    onChange={(event) => props.onNote(comment.id, event.target.value)}
                  />
                  {stale ? <p className="dp-stale">{t('comments.stale')}</p> : null}
                  <div className="dp-comment-actions">
                    <button type="button" className="dp-link-btn" onClick={() => props.onLocate(comment.id)}>
                      {t('comments.locate')}
                    </button>
                    <button type="button" className="dp-link-btn is-danger" onClick={() => props.onDelete(comment.id)}>
                      {t('comments.delete')}
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
