/**
 * Version history, diff and reopen surface.
 *
 * Lists the host's known revisions (newest first) with the current revision
 * marked, opens one revision read-only, diffs it against the current review,
 * lets resolved comments be reopened in that revision and lets unresolved
 * comments be reopened into the current version.
 */
import { useState } from 'react'
import type { ReactElement } from 'react'
import type { ReviewAgentNote, ReviewComment, ReviewState, ReviewVersion } from '../../shared/review.ts'
import type { Translate } from '../platform.ts'
import { countResolved, diffReviews, restoreVersionComments } from '../review-model.ts'
import type { EditableReviewComment } from '../review-model.ts'
import type { ReviewDiff } from '../review-model.ts'
import { Icon } from './Icon.tsx'
import { ReviewPanel } from './ReviewPanel.tsx'

function shortRevision(revision: string): string {
  return revision.length > 8 ? revision.slice(0, 8) : revision
}

function versionLabel(entry: Pick<ReviewVersion, 'version' | 'revision'>): string {
  return entry.version > 0 ? `v${entry.version}` : `rev ${shortRevision(entry.revision)}`
}

function timeLabel(timestamp: number): string {
  if (timestamp <= 0) return ''
  try {
    return new Date(timestamp).toLocaleString()
  } catch {
    return ''
  }
}

function commentTitle(comment: ReviewComment): string {
  const name = comment.snapshot.accessibleName || comment.snapshot.text
  return name.length > 0 ? `${comment.selector} ("${name.slice(0, 40)}")` : comment.selector
}

function DiffGroup({
  t,
  kind,
  label,
  items,
}: {
  readonly t: Translate
  readonly kind: string
  readonly label: string
  readonly items: readonly string[]
}): ReactElement | null {
  if (items.length === 0) return null
  return (
    <div className="dp-diff-group" data-diff-group={kind}>
      <h5 className="dp-diff-title">{label}</h5>
      <ul className="dp-diff-items">
        {items.map((item, index) => (
          <li key={`${kind}-${index}`} className="dp-diff-item" data-diff-kind={kind}>
            {item}
          </li>
        ))}
      </ul>
    </div>
  )
}

function DiffView({
  t,
  diff,
  baseLabel,
}: {
  readonly t: Translate
  readonly diff: ReviewDiff
  readonly baseLabel: string
}): ReactElement {
  if (diff.empty) {
    return (
      <div className="dp-version-diff" data-dp-diff="">
        <p className="dp-diff-same">{t('versions.diffSame')}</p>
      </div>
    )
  }
  return (
    <div className="dp-version-diff" data-dp-diff="">
      <h4 className="dp-version-section-title">{t('versions.diffTitle', { version: baseLabel })}</h4>
      <DiffGroup
        t={t}
        kind="added"
        label={t('versions.diffAdded', { count: diff.added.length })}
        items={diff.added.map((comment) => `${commentTitle(comment)} — ${comment.note || t('feedback.noNote')}`)}
      />
      <DiffGroup
        t={t}
        kind="removed"
        label={t('versions.diffRemoved', { count: diff.removed.length })}
        items={diff.removed.map((comment) => `${commentTitle(comment)} — ${comment.note || t('feedback.noNote')}`)}
      />
      <DiffGroup
        t={t}
        kind="resolved"
        label={t('versions.diffResolved', { count: diff.resolved.length })}
        items={diff.resolved.map((comment) => commentTitle(comment))}
      />
      <DiffGroup
        t={t}
        kind="reopened"
        label={t('versions.diffReopened', { count: diff.reopened.length })}
        items={diff.reopened.map((comment) => commentTitle(comment))}
      />
      <DiffGroup
        t={t}
        kind="replied"
        label={t('versions.diffThread', { count: diff.replied.reduce((sum, entry) => sum + entry.replies, 0) })}
        items={diff.replied.map((entry) => `${commentTitle(entry.comment)} (+${entry.replies})`)}
      />
      <DiffGroup
        t={t}
        kind="edited"
        label={t('versions.diffEdited', { count: diff.edited.length })}
        items={diff.edited.map((comment) => commentTitle(comment))}
      />
      <DiffGroup
        t={t}
        kind="notes"
        label={t('versions.diffNotes', { count: diff.notes.length })}
        items={diff.notes.map((note) => note.text.slice(0, 120))}
      />
    </div>
  )
}

export interface VersionsSurfaceProps {
  readonly t: Translate
  readonly currentRevision: string
  readonly currentComments: readonly EditableReviewComment[]
  readonly currentAgentNotes: readonly ReviewAgentNote[]
  readonly currentVersion: number | undefined
  readonly versions: readonly ReviewVersion[]
  readonly offline: boolean
  readonly viewRevision: string | null
  readonly versionState: ReviewState | null
  readonly versionLoading: boolean
  readonly versionError: string | null
  readonly onOpenVersion: (revision: string) => void
  readonly onBack: () => void
  readonly onRestore: (state: ReviewState) => void
  readonly onReopenComment: (commentId: string) => Promise<boolean>
  readonly onClose: () => void
  readonly onRetryVersion: () => void
}

/**
 * Render the version history / diff / reopen surface.
 * @param props - version list, selected version state and handlers.
 * @returns the review panel element.
 */
export function VersionsSurface(props: VersionsSurfaceProps): ReactElement {
  const { t } = props
  const [reopening, setReopening] = useState<string | null>(null)

  const rows: ReviewVersion[] = props.versions.map((entry) => ({ ...entry }))
  const currentIndex = rows.findIndex((entry) => entry.revision === props.currentRevision)
  const currentEntry: ReviewVersion = {
    revision: props.currentRevision,
    version: props.currentVersion ?? 0,
    designPath: '',
    createdAt: 0,
    commentCount: props.currentComments.length,
    resolvedCount: countResolved(props.currentComments),
  }
  if (currentIndex >= 0) {
    rows[currentIndex] = {
      ...rows[currentIndex]!,
      commentCount: props.currentComments.length,
      resolvedCount: countResolved(props.currentComments),
    }
  } else if (props.currentRevision.length > 0) {
    rows.push(currentEntry)
  }
  rows.sort((left, right) => right.version - left.version || right.createdAt - left.createdAt)

  const selected = props.viewRevision === null ? undefined : rows.find((entry) => entry.revision === props.viewRevision)
  const selectedVersionText = selected
    ? selected.version > 0
      ? String(selected.version)
      : shortRevision(selected.revision)
    : props.viewRevision
      ? shortRevision(props.viewRevision)
      : ''
  const viewingCurrent = props.viewRevision !== null && props.viewRevision === props.currentRevision

  const reopen = async (commentId: string): Promise<void> => {
    if (reopening !== null) return
    setReopening(commentId)
    try {
      await props.onReopenComment(commentId)
    } finally {
      setReopening(null)
    }
  }

  const body = ((): ReactElement => {
    if (props.viewRevision !== null) {
      const state = props.versionState
      if (props.versionLoading && state === null) {
        return (
          <div className="dp-version-loading" role="status">
            <span className="dp-spinner" aria-hidden="true" />
            <span>{t('versions.loading')}</span>
          </div>
        )
      }
      if (state === null) {
        return (
          <div className="dp-version-error" role="status">
            <p>{props.versionError ?? t('error.version')}</p>
            <button type="button" className="dp-secondary dp-version-retry" onClick={props.onRetryVersion}>
              {t('versions.retry')}
            </button>
          </div>
        )
      }
      const diff = diffReviews(
        { comments: state.comments, agentNotes: state.agentNotes },
        { comments: props.currentComments, agentNotes: props.currentAgentNotes },
      )
      const restore = viewingCurrent
        ? { restored: 0, comments: [] }
        : restoreVersionComments(props.currentComments, state.comments, props.currentRevision)
      const versionNotes = state.agentNotes
      return (
        <div className="dp-version-detail" data-dp-version-detail={props.viewRevision}>
          <div className="dp-version-banner">
            <button type="button" className="dp-link-btn dp-version-back" onClick={props.onBack}>
              <Icon name="history" size={12} />
              {t('review.backToCurrent')}
            </button>
            <span className="dp-version-banner-label">
              {t('review.viewingVersion', { version: selectedVersionText })}
            </span>
          </div>
          <p className="dp-version-counts">
            {t('versions.counts', {
              comments: state.comments.length,
              resolved: countResolved(state.comments),
            })}
            {state.updatedAt > 0 ? ` · ${timeLabel(state.updatedAt)}` : ''}
          </p>
          {viewingCurrent ? (
            <p className="dp-version-readonly">{t('versions.readOnly')}</p>
          ) : (
            <>
              <DiffView t={t} diff={diff} baseLabel={selectedVersionText} />
              {restore.restored > 0 ? (
                <button
                  type="button"
                  className="dp-secondary dp-version-restore"
                  data-dp-action="restore-version"
                  onClick={() => props.onRestore(state)}
                >
                  <Icon name="reopen" size={13} />
                  {t('versions.restore')}
                </button>
              ) : null}
            </>
          )}
          <ul className="dp-version-comments">
            {state.comments.map((comment, index) => (
              <li
                key={comment.id}
                className={`dp-version-comment${comment.resolved === true ? ' is-resolved' : ''}`}
                data-comment-id={comment.id}
                data-resolved={comment.resolved === true ? 'true' : 'false'}
              >
                <div className="dp-version-comment-head">
                  <span className="dp-version-comment-index">{index + 1}</span>
                  <code>{comment.selector}</code>
                  <span className={`dp-chip${comment.resolved === true ? ' dp-chip-resolved' : ''}`}>
                    {comment.resolved === true ? t('resolve.statusResolved') : t('resolve.statusOpen')}
                  </span>
                  {comment.resolved === true ? (
                    <button
                      type="button"
                      className="dp-link-btn dp-version-reopen"
                      data-dp-action="reopen-in-version"
                      disabled={reopening !== null}
                      onClick={() => void reopen(comment.id)}
                    >
                      <Icon name="reopen" size={11} />
                      {t('versions.reopenComment')}
                    </button>
                  ) : null}
                </div>
                <p className="dp-version-comment-note">{comment.note || t('feedback.noNote')}</p>
                {comment.thread !== undefined && comment.thread.length > 0 ? (
                  <p className="dp-version-comment-meta">
                    {t('thread.replyCount', { count: comment.thread.length })}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
          {versionNotes.length > 0 ? (
            <div className="dp-version-notes">
              <h4 className="dp-version-section-title">{t('notes.title')}</h4>
              {versionNotes.map((note) => (
                <div key={note.id} className="dp-agent-note is-compact" data-note-id={note.id}>
                  <p className="dp-agent-note-text">{note.text}</p>
                </div>
              ))}
            </div>
          ) : null}
          <p className="dp-version-readonly">{t('versions.readOnly')}</p>
        </div>
      )
    }

    if (rows.length === 0) {
      return <p className="dp-empty-hint">{t('versions.empty')}</p>
    }
    return (
      <>
        {props.offline ? (
          <div className="dp-offline-note" role="status">
            <Icon name="offline" size={13} />
            <span>{t('versions.offline')}</span>
          </div>
        ) : null}
        <ul className="dp-versions" data-dp-versions="">
          {rows.map((entry) => {
            const isCurrent = entry.revision === props.currentRevision
            return (
              <li
                key={entry.revision}
                className={`dp-version-row${isCurrent ? ' is-current' : ''}`}
                data-dp-version-row={entry.revision}
                data-current={isCurrent ? 'true' : 'false'}
              >
                <button
                  type="button"
                  className="dp-version-open"
                  data-dp-version-open={entry.revision}
                  aria-label={`${t('versions.open')} ${versionLabel(entry)}`}
                  onClick={() => props.onOpenVersion(entry.revision)}
                >
                  <span className="dp-version-row-head">
                    <span className="dp-version-number">{versionLabel(entry)}</span>
                    {isCurrent ? <span className="dp-chip dp-chip-current">{t('versions.current')}</span> : null}
                    <span className="dp-version-time">{timeLabel(entry.createdAt)}</span>
                  </span>
                  <span className="dp-version-row-meta">
                    <code>{shortRevision(entry.revision)}</code>
                    <span>{t('versions.counts', { comments: entry.commentCount, resolved: entry.resolvedCount })}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </>
    )
  })()

  return (
    <ReviewPanel
      t={t}
      surface="versions"
      title={t('versions.title')}
      count={rows.length > 0 ? String(rows.length) : undefined}
      onClose={props.onClose}
    >
      {body}
    </ReviewPanel>
  )
}
