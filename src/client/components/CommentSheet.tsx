/** Comment list as a bottom sheet inside the preview pane. */
import { useEffect, useRef } from 'react'
import type { ReactElement } from 'react'
import { mergeArchivedComments } from '../comments.ts'
import { describeCommentView } from '../feedback.ts'
import type { Translate } from '../platform.ts'
import type { DesignComment } from '../../shared/types.ts'
import { Icon } from './Icon.tsx'

export interface CommentSheetProps {
  readonly t: Translate
  readonly comments: readonly DesignComment[]
  readonly archivedComments: readonly DesignComment[]
  readonly resolution: Readonly<Record<string, boolean>>
  readonly activeId: string | null
  readonly canSend: boolean
  readonly sending: boolean
  readonly canLocate: boolean
  readonly manualExport: string | null
  readonly onSend: () => void
  readonly onCopy: () => void
  readonly onNote: (id: string, note: string) => void
  readonly onDelete: (id: string) => void
  readonly onLocate: (id: string) => void
  readonly onReselect: (id: string) => void
  readonly onImportArchive: () => void
  readonly onClose: () => void
}

/**
 * Render the comment sheet.
 * @param props - comments and handlers.
 * @returns the sheet element.
 */
export function CommentSheet(props: CommentSheetProps): ReactElement {
  const { t, comments, archivedComments, resolution, activeId } = props
  const importCount = mergeArchivedComments(comments, archivedComments).length - comments.length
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
        <button type="button" className="dp-icon-btn" aria-label={t('common.close')} onClick={props.onClose}>
          <Icon name="close" size={14} />
        </button>
      </header>
      <div className="dp-sheet-content">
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
                    disabled={!props.canLocate}
                    onClick={() => props.onLocate(comment.id)}
                  >
                    {index + 1}
                  </button>
                  <div className="dp-comment-main">
                    <div className="dp-comment-meta">
                      <code>{comment.selector}</code>
                      {comment.snapshot.text.length > 0 ? <span className="dp-comment-text">{comment.snapshot.text}</span> : null}
                    </div>
                    {comment.view ? <p className="dp-comment-text">{describeCommentView(t, comment.view)}</p> : null}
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
                      <button type="button" className="dp-link-btn" disabled={!props.canLocate} onClick={() => props.onLocate(comment.id)}>
                        {t('comments.locate')}
                      </button>
                      {stale ? (
                        <button type="button" className="dp-link-btn" disabled={!props.canLocate} onClick={() => props.onReselect(comment.id)}>
                          {t('comments.reselect')}
                        </button>
                      ) : null}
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
        {archivedComments.length > 0 ? (
          <details className="dp-comment-archive">
            <summary>{t('comments.archive', { count: archivedComments.length })}</summary>
            <p>{t('comments.archiveHint')}</p>
            <ul>
              {archivedComments.map((comment, index) => (
                <li key={`${comment.id}-${index}`}>
                  <code>{comment.selector}</code>
                  <p>{comment.note || t('feedback.noNote')}</p>
                </li>
              ))}
            </ul>
            {importCount > 0 ? (
              <button type="button" className="dp-secondary" onClick={props.onImportArchive}>
                {t('comments.importArchive', { count: importCount })}
              </button>
            ) : null}
          </details>
        ) : null}
        {props.manualExport !== null ? (
          <div className="dp-comment-archive">
            <p>{t('comments.copyManually')}</p>
            <textarea
              className="dp-comment-note"
              aria-label={t('comments.markdown')}
              value={props.manualExport}
              rows={4}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
            />
          </div>
        ) : null}
      </div>
      <footer className="dp-sheet-foot">
        {comments.length > 0 ? (
          <span className="dp-foot-hint">{t('send.countHint', { count: comments.length })}</span>
        ) : null}
        {comments.length > 0 ? (
          <button type="button" className="dp-link-btn" onClick={props.onCopy}>
            {t('comments.copyMarkdown')}
          </button>
        ) : null}
        <button
          type="button"
          className="dp-send dp-send-block"
          disabled={!props.canSend || props.sending}
          title={t('send.hint')}
          onClick={props.onSend}
        >
          <Icon name="send" size={14} />
          <span>{t('send.action')}</span>
        </button>
      </footer>
    </section>
  )
}
