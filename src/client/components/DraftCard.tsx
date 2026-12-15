/** The in-progress comment card: an element pick or drawn shapes not yet added. */
import type { ReactElement } from 'react'
import type { ColorScheme } from '../../shared/types.ts'
import type { Translate } from '../platform.ts'
import { describeCommentView } from '../feedback.ts'
import { describeShapes } from '../annotation.ts'
import type { EditableReviewComment } from '../review-model.ts'
import { VIEWPORT_SELECTOR, hasEvidence } from '../review-model.ts'
import { EvidenceThumb } from './EvidencePreview.tsx'
import { Icon } from './Icon.tsx'

export interface DraftCardProps {
  readonly t: Translate
  readonly comment: EditableReviewComment
  readonly anchor: 'element' | 'viewport'
  readonly index: number
  readonly active: boolean
  readonly canLocate: boolean
  readonly title: string
  readonly scheme: ColorScheme
  readonly onNote: (id: string, note: string) => void
  readonly onLocate: (id: string) => void
  readonly onAdd: () => void
  readonly onDiscard: () => void
  readonly onPickElement: () => void
  readonly onEvidence: (comment: EditableReviewComment) => void
}

/**
 * Render the draft card. It deliberately keeps the `.dp-comment` and
 * `.dp-comment-note` classes so the comment sheet's list, locate and note flows
 * treat a draft like any other pending comment; "Add" commits it to the review
 * without sending it to chat.
 */
export function DraftCard(props: DraftCardProps): ReactElement {
  const { t, comment, anchor } = props
  const viewportAnchor = anchor === 'viewport' || comment.selector === VIEWPORT_SELECTOR
  const shapes = comment.shapes ?? []
  const evidence = hasEvidence(comment)
  return (
    <li
      className={`dp-comment dp-draft is-draft${props.active ? ' is-active' : ''}`}
      data-comment-id={comment.id}
      data-dp-draft=""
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
          <span className="dp-chip dp-chip-draft">
            <Icon name="plus" size={10} />
            {t('comments.draft')}
          </span>
        </div>
        {comment.view ? <p className="dp-comment-text">{describeCommentView(t, comment.view)}</p> : null}
        {shapes.length > 0 ? (
          <p className="dp-shape-summary" data-dp-shapes={shapes.length}>
            {describeShapes(t, shapes)}
          </p>
        ) : null}
        {evidence ? (
          <EvidenceThumb
            t={t}
            comment={comment}
            title={props.title}
            scheme={props.scheme}
            onOpen={props.onEvidence}
          />
        ) : null}
        <textarea
          className="dp-comment-note"
          rows={2}
          value={comment.note}
          placeholder={t('comments.placeholder')}
          aria-label={t('comments.placeholder')}
          data-dp-draft-note=""
          onChange={(event) => props.onNote(comment.id, event.target.value)}
        />
        <p className="dp-draft-hint">{t('draft.hint')}</p>
        <div className="dp-comment-actions dp-draft-actions">
          {viewportAnchor ? (
            <button
              type="button"
              className="dp-link-btn"
              data-dp-action="pick-element"
              onClick={props.onPickElement}
            >
              {t('draft.pickElement')}
            </button>
          ) : null}
          <button
            type="button"
            className="dp-link-btn"
            disabled={!props.canLocate}
            onClick={() => props.onLocate(comment.id)}
          >
            {t('comments.locate')}
          </button>
          <span className="dp-actions-spacer" />
          <button
            type="button"
            className="dp-link-btn is-danger dp-draft-discard"
            data-dp-action="discard-draft"
            onClick={props.onDiscard}
          >
            {t('draft.discard')}
          </button>
          <button
            type="button"
            className="dp-secondary dp-draft-add"
            data-dp-action="add-draft"
            onClick={props.onAdd}
          >
            <Icon name="plus" size={12} />
            {t('draft.add')}
          </button>
        </div>
      </div>
    </li>
  )
}
