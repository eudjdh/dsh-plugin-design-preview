/**
 * One committed review comment: note, drawn evidence, thread replies and
 * resolve/reopen controls.
 *
 * Existing 0.4.0 affordances (`.dp-comment`, `.dp-comment-note`,
 * `.dp-comment-index`, locate, Pick a new element, delete) are preserved; the
 * review loop adds `.dp-thread`, `.dp-reply-input`, `.dp-resolve`,
 * `.dp-reopen` and evidence thumbnails.
 */
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactElement } from 'react'
import type { ColorScheme } from '../../shared/types.ts'
import type { Translate } from '../platform.ts'
import { describeCommentView } from '../feedback.ts'
import { describeShapes } from '../annotation.ts'
import type { EditableReviewComment } from '../review-model.ts'
import { hasEvidence } from '../review-model.ts'
import { EvidenceThumb, renderableImage } from './EvidencePreview.tsx'
import { Icon } from './Icon.tsx'

/** Short local time for thread replies; the full timestamp stays in `title`. */
export function formatCommentTime(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

export interface CommentCardProps {
  readonly t: Translate
  readonly comment: EditableReviewComment
  readonly index: number
  readonly active: boolean
  readonly stale: boolean
  readonly canLocate: boolean
  readonly title: string
  readonly scheme: ColorScheme
  readonly onNote: (id: string, note: string) => void
  readonly onDelete: (id: string) => void
  readonly onLocate: (id: string) => void
  readonly onReselect: (id: string) => void
  readonly onEvidence: (comment: EditableReviewComment) => void
  readonly onReply: (id: string, text: string) => Promise<boolean>
  readonly onResolve: (id: string, note: string, reopen: boolean) => Promise<boolean>
}

/**
 * Render one review comment card.
 * @param props - comment, state and action handlers.
 * @returns the list item element.
 */
export function CommentCard(props: CommentCardProps): ReactElement {
  const { t, comment } = props
  const [replyText, setReplyText] = useState('')
  const [replyBusy, setReplyBusy] = useState(false)
  const [resolveMode, setResolveMode] = useState<'resolve' | 'reopen' | null>(null)
  const [resolveNote, setResolveNote] = useState('')
  const [resolveBusy, setResolveBusy] = useState(false)
  const resolveRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (resolveMode !== null) resolveRef.current?.focus()
  }, [resolveMode])

  const resolved = comment.resolved === true
  const thread = comment.thread ?? []
  const agentReplies = thread.filter((reply) => reply.author === 'agent').length
  const shapes = comment.shapes ?? []
  const evidence = hasEvidence(comment)
  const hostImage = renderableImage(comment.image)
  const showEvidence = evidence || hostImage !== undefined
  const viewportAnchor = comment.anchorKind === 'viewport' || (comment.anchorKind === undefined && comment.selector === 'body' && comment.snapshot.text === '' && shapes.length > 0)
  const attachment = comment.image && hostImage === undefined ? comment.image : undefined

  const submitReply = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const text = replyText.trim()
    if (text.length === 0 || replyBusy) return
    setReplyBusy(true)
    try {
      const ok = await props.onReply(comment.id, text)
      if (ok) setReplyText('')
    } finally {
      setReplyBusy(false)
    }
  }

  const submitResolve = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (resolveMode === null || resolveBusy) return
    setResolveBusy(true)
    try {
      const ok = await props.onResolve(comment.id, resolveNote, resolveMode === 'reopen')
      if (ok) {
        setResolveMode(null)
        setResolveNote('')
      }
    } finally {
      setResolveBusy(false)
    }
  }

  const who = comment.resolvedBy === 'agent' ? t('thread.agent') : t('thread.user')
  return (
    <li
      className={`dp-comment${props.active ? ' is-active' : ''}${props.stale ? ' is-stale' : ''}${resolved ? ' is-resolved' : ''}`}
      data-comment-id={comment.id}
      data-dp-comment=""
      data-resolved={resolved ? 'true' : 'false'}
    >
      <button
        type="button"
        className="dp-comment-index"
        title={t('comments.locate')}
        aria-label={t('comments.locate')}
        disabled={!props.canLocate}
        onClick={() => props.onLocate(comment.id)}
      >
        {props.index + 1}
      </button>
      <div className="dp-comment-main">
        <div className="dp-comment-meta">
          {viewportAnchor ? (
            <span className="dp-comment-text">{t('comments.viewport')}</span>
          ) : (
            <>
              <code>{comment.selector}</code>
              {comment.snapshot.text.length > 0 ? <span className="dp-comment-text">{comment.snapshot.text}</span> : null}
            </>
          )}
          {resolved ? (
            <span className="dp-chip dp-chip-resolved">
              <Icon name="check" size={10} />
              {t('resolve.statusResolved')}
            </span>
          ) : null}
          {agentReplies > 0 ? (
            <span className="dp-chip dp-chip-agent" title={t('comments.agentReply')}>
              <Icon name="reply" size={10} />
              {t('comments.agentReply')}
            </span>
          ) : null}
        </div>
        {comment.view ? <p className="dp-comment-text">{describeCommentView(t, comment.view)}</p> : null}
        {shapes.length > 0 ? (
          <p className="dp-shape-summary" data-dp-shapes={shapes.length}>
            {describeShapes(t, shapes)}
          </p>
        ) : null}
        {showEvidence ? (
          <EvidenceThumb
            t={t}
            comment={comment}
            title={props.title}
            scheme={props.scheme}
            onOpen={props.onEvidence}
          />
        ) : null}
        {attachment !== undefined ? (
          <p className="dp-comment-text dp-comment-attachment">
            {t('comments.image')}: <code>{attachment}</code>
          </p>
        ) : null}
        <textarea
          className="dp-comment-note"
          rows={2}
          value={comment.note}
          placeholder={t('comments.placeholder')}
          aria-label={t('comments.placeholder')}
          onChange={(event) => props.onNote(comment.id, event.target.value)}
        />
        {props.stale ? <p className="dp-stale">{t('comments.stale')}</p> : null}
        {resolved ? (
          <p className="dp-resolved-info" data-dp-resolved="">
            <Icon name="check" size={12} />
            <span>{t('resolve.resolvedBy', { who })}</span>
            {comment.resolvedNote ? (
              <span className="dp-resolved-note">{t('resolve.note', { note: comment.resolvedNote })}</span>
            ) : null}
          </p>
        ) : null}
        {thread.length > 0 ? (
          <ul className="dp-thread" data-dp-thread="" aria-label={t('thread.title')}>
            {thread.map((reply) => (
              <li key={reply.id} className="dp-thread-reply" data-author={reply.author}>
                <span className="dp-reply-head">
                  <span className="dp-reply-author">{reply.author === 'agent' ? t('thread.agent') : t('thread.user')}</span>
                  <time
                    className="dp-reply-time"
                    dateTime={new Date(reply.createdAt).toISOString()}
                    title={new Date(reply.createdAt).toLocaleString()}
                  >
                    {formatCommentTime(reply.createdAt)}
                  </time>
                </span>
                <span className="dp-reply-text">{reply.text}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <form className="dp-reply-form" onSubmit={(event) => void submitReply(event)}>
          <input
            className="dp-reply-input"
            type="text"
            value={replyText}
            placeholder={t('thread.replyPlaceholder')}
            aria-label={t('thread.replyPlaceholder')}
            maxLength={8_000}
            onChange={(event) => setReplyText(event.target.value)}
          />
          <button
            type="submit"
            className="dp-secondary dp-reply-send"
            disabled={replyBusy || replyText.trim().length === 0}
            aria-label={t('thread.send')}
            title={t('thread.send')}
          >
            <Icon name="reply" size={12} />
            <span>{t('thread.reply')}</span>
          </button>
        </form>
        {resolveMode !== null ? (
          <form
            className="dp-resolve-form"
            onSubmit={(event) => void submitResolve(event)}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return
              event.stopPropagation()
              setResolveMode(null)
              setResolveNote('')
            }}
          >
            <input
              ref={resolveRef}
              className="dp-resolve-note"
              type="text"
              value={resolveNote}
              placeholder={t('resolve.notePlaceholder')}
              aria-label={t('resolve.notePlaceholder')}
              maxLength={2_000}
              onChange={(event) => setResolveNote(event.target.value)}
            />
            <div className="dp-resolve-actions">
              <button
                type="submit"
                className="dp-secondary dp-resolve-confirm"
                data-dp-action={resolveMode === 'reopen' ? 'confirm-reopen' : 'confirm-resolve'}
                disabled={resolveBusy}
              >
                {resolveMode === 'reopen' ? t('resolve.reopenConfirm') : t('resolve.confirm')}
              </button>
              <button
                type="button"
                className="dp-link-btn dp-resolve-cancel"
                onClick={() => {
                  setResolveMode(null)
                  setResolveNote('')
                }}
              >
                {t('resolve.cancel')}
              </button>
            </div>
          </form>
        ) : null}
        <div className="dp-comment-actions">
          <button type="button" className="dp-link-btn" disabled={!props.canLocate} onClick={() => props.onLocate(comment.id)}>
            {t('comments.locate')}
          </button>
          {props.stale ? (
            <button type="button" className="dp-link-btn" disabled={!props.canLocate} onClick={() => props.onReselect(comment.id)}>
              {t('comments.reselect')}
            </button>
          ) : null}
          <span className="dp-actions-spacer" />
          {resolved ? (
            <button
              type="button"
              className="dp-link-btn dp-reopen"
              data-dp-action="reopen"
              onClick={() => setResolveMode((mode) => (mode === 'reopen' ? null : 'reopen'))}
            >
              <Icon name="reopen" size={11} />
              {t('resolve.reopen')}
            </button>
          ) : (
            <button
              type="button"
              className="dp-link-btn dp-resolve"
              data-dp-action="resolve"
              onClick={() => setResolveMode((mode) => (mode === 'resolve' ? null : 'resolve'))}
            >
              <Icon name="check" size={11} />
              {t('resolve.action')}
            </button>
          )}
          <button type="button" className="dp-link-btn is-danger" onClick={() => props.onDelete(comment.id)}>
            {t('comments.delete')}
          </button>
        </div>
      </div>
    </li>
  )
}
