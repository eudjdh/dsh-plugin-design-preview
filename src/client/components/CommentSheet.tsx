/**
 * Review comments surface: committed comments (with threads, resolve/reopen and
 * evidence), the in-progress draft card, archived 0.4.0 comments, manual
 * Markdown export and the send/markdown footer.
 *
 * The `.dp-sheet`, `.dp-comment`, `.dp-comment-note`, `.dp-comment-index`,
 * `.dp-comment-archive` and footer classes/labels are preserved for the
 * existing review flows.
 */
import { useEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { mergeArchivedComments } from '../comments.ts'
import type { Translate } from '../platform.ts'
import type { ColorScheme } from '../../shared/types.ts'
import type { EditableReviewComment } from '../review-model.ts'
import { CommentCard } from './CommentCard.tsx'
import { DraftCard } from './DraftCard.tsx'
import { Icon } from './Icon.tsx'
import { ReviewPanel } from './ReviewPanel.tsx'

type Filter = 'all' | 'open' | 'resolved'

export interface DraftView {
  readonly comment: EditableReviewComment
  readonly anchor: 'element' | 'viewport'
}

export interface CommentSheetProps {
  readonly t: Translate
  readonly comments: readonly EditableReviewComment[]
  readonly archivedComments: readonly EditableReviewComment[]
  readonly resolution: Readonly<Record<string, boolean>>
  readonly activeId: string | null
  readonly canSend: boolean
  readonly sending: boolean
  readonly canLocate: boolean
  readonly manualExport: string | null
  readonly draft: DraftView | null
  readonly title: string
  readonly scheme: ColorScheme
  readonly listening: boolean
  readonly onSend: () => void
  readonly onCopy: () => void
  readonly onNote: (id: string, note: string) => void
  readonly onDelete: (id: string) => void
  readonly onLocate: (id: string) => void
  readonly onReselect: (id: string) => void
  readonly onImportArchive: () => void
  readonly onClose: () => void
  readonly onDraftNote: (note: string) => void
  readonly onDraftAdd: () => void
  readonly onDraftDiscard: () => void
  readonly onDraftPickElement: () => void
  readonly onEvidence: (comment: EditableReviewComment) => void
  readonly onReply: (id: string, text: string) => Promise<boolean>
  readonly onResolve: (id: string, note: string, reopen: boolean) => Promise<boolean>
}

function attrSelector(id: string): string {
  const escaped =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(id)
      : id.replace(/["\\\]]/g, '\\$&')
  return `[data-comment-id="${escaped}"]`
}

/**
 * Render the comments surface.
 * @param props - comments, draft, archive and handlers.
 * @returns the review panel element.
 */
export function CommentSheet(props: CommentSheetProps): ReactElement {
  const { t, comments, archivedComments, resolution, activeId, draft } = props
  const [filter, setFilter] = useState<Filter>('all')
  const listRef = useRef<HTMLUListElement>(null)

  const openCount = comments.reduce((count, comment) => count + (comment.resolved === true ? 0 : 1), 0)
  const resolvedCount = comments.length - openCount
  const totalCount = comments.length + (draft !== null ? 1 : 0)
  const sendable = openCount + (draft !== null ? 1 : 0)
  const importCount = mergeArchivedComments<EditableReviewComment>(comments, archivedComments).length - comments.length
  const entries = comments
    .map((comment, index) => ({ comment, index }))
    .filter(({ comment }) => (filter === 'all' ? true : filter === 'open' ? comment.resolved !== true : comment.resolved === true))
  const showDraft = draft !== null && filter !== 'resolved'
  const showList = entries.length > 0 || showDraft

  useEffect(() => {
    if (!activeId) return
    const container = listRef.current?.querySelector<HTMLElement>(`${attrSelector(activeId)} textarea`)
    if (!container) return
    container.focus()
    container.closest('li')?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  return (
    <ReviewPanel
      t={t}
      surface="comments"
      title={t('comments.title')}
      count={totalCount === 1 ? t('comments.countOne') : t('comments.countMany', { count: totalCount })}
      onClose={props.onClose}
      footer={
        <footer className="dp-sheet-foot">
          {comments.length > 0 || draft !== null ? (
            <span className="dp-foot-hint">
              {sendable > 0
                ? t('comments.sendableCount', { count: sendable })
                : t('comments.allResolvedSend')}
              {draft !== null && sendable > 0 ? ` · ${t('comments.sendDraftHint')}` : ''}
            </span>
          ) : null}
          {comments.length > 0 || draft !== null ? (
            <button type="button" className="dp-link-btn" onClick={props.onCopy}>
              {t('comments.copyMarkdown')}
            </button>
          ) : null}
          <button
            type="button"
            className="dp-send dp-send-block"
            disabled={!props.canSend || props.sending}
            title={t('send.feedbackHint')}
            onClick={props.onSend}
          >
            <Icon name="send" size={14} />
            <span>{t('send.action')}</span>
          </button>
        </footer>
      }
    >
      {props.listening ? (
        <div className="dp-agent-waiting-inline" data-dp-agent-waiting="">
          <span className="dp-pulse-dot" aria-hidden="true" />
          <span>{t('review.agentWaiting')}</span>
        </div>
      ) : null}
      {comments.length > 0 ? (
        <div className="dp-filters" role="group" aria-label={t('comments.filterLabel')}>
          {(['all', 'open', 'resolved'] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={`dp-filter${filter === value ? ' is-active' : ''}`}
              aria-pressed={filter === value}
              data-dp-filter={value}
              onClick={() => setFilter(value)}
            >
              {value === 'all'
                ? t('comments.filterAll')
                : value === 'open'
                  ? `${t('comments.filterOpen')} (${openCount})`
                  : `${t('comments.filterResolved')} (${resolvedCount})`}
            </button>
          ))}
        </div>
      ) : null}
      {!showList ? (
        <p className="dp-empty-hint">
          {comments.length === 0
            ? t('comments.empty')
            : filter === 'open'
              ? t('comments.openEmpty')
              : filter === 'resolved'
                ? t('comments.resolvedEmpty')
                : t('comments.empty')}
        </p>
      ) : (
        <ul className="dp-comments" ref={listRef}>
          {entries.map(({ comment, index }) => (
            <CommentCard
              key={comment.id}
              t={t}
              comment={comment}
              index={index}
              active={comment.id === activeId}
              stale={resolution[comment.id] === false}
              canLocate={props.canLocate}
              title={props.title}
              scheme={props.scheme}
              onNote={props.onNote}
              onDelete={props.onDelete}
              onLocate={props.onLocate}
              onReselect={props.onReselect}
              onEvidence={props.onEvidence}
              onReply={props.onReply}
              onResolve={props.onResolve}
            />
          ))}
          {showDraft && draft !== null ? (
            <DraftCard
              key={draft.comment.id}
              t={t}
              comment={draft.comment}
              anchor={draft.anchor}
              index={comments.length}
              active={draft.comment.id === activeId}
              canLocate={props.canLocate}
              title={props.title}
              scheme={props.scheme}
              onNote={(_id, note) => props.onDraftNote(note)}
              onLocate={props.onLocate}
              onAdd={props.onDraftAdd}
              onDiscard={props.onDraftDiscard}
              onPickElement={props.onDraftPickElement}
              onEvidence={props.onEvidence}
            />
          ) : null}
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
    </ReviewPanel>
  )
}
