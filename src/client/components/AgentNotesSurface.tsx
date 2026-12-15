/**
 * Agent notes surface: every note the agent attached to a revision, newest
 * first, with the latest note and any resolved comments highlighted.
 */
import type { ReactElement } from 'react'
import type { ReviewAgentNote, ReviewComment, ReviewVersion } from '../../shared/review.ts'
import type { Translate } from '../platform.ts'
import { Icon } from './Icon.tsx'
import { ReviewPanel } from './ReviewPanel.tsx'

function shortRevision(revision: string): string {
  return revision.length > 8 ? revision.slice(0, 8) : revision
}

function timeLabel(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleString()
  } catch {
    return ''
  }
}

function revisionTag(revision: string, versions: readonly ReviewVersion[]): string {
  const match = versions.find((entry) => entry.revision === revision)
  return match && match.version > 0 ? `v${match.version}` : `rev ${shortRevision(revision)}`
}

export interface AgentNotesSurfaceProps {
  readonly t: Translate
  readonly notes: readonly ReviewAgentNote[]
  readonly currentRevision: string
  readonly versions: readonly ReviewVersion[]
  readonly comments: readonly ReviewComment[]
  readonly latestId: string | undefined
  readonly loading: boolean
  readonly offline: boolean
  readonly onClose: () => void
  readonly onRetry: () => void
}

/**
 * Render the agent notes surface.
 * @param props - notes, revision context and close/retry callbacks.
 * @returns the review panel element.
 */
export function AgentNotesSurface(props: AgentNotesSurfaceProps): ReactElement {
  const { t } = props
  const notes = [...props.notes].sort(
    (left, right) => right.createdAt - left.createdAt || right.id.localeCompare(left.id),
  )
  const byId = new Map(props.comments.map((comment) => [comment.id, comment]))
  return (
    <ReviewPanel
      t={t}
      surface="notes"
      title={t('notes.title')}
      count={notes.length > 0 ? String(notes.length) : undefined}
      onClose={props.onClose}
    >
      {props.offline ? (
        <div className="dp-offline-note" role="status">
          <Icon name="offline" size={13} />
          <span>{t('notes.offline')}</span>
          <button type="button" className="dp-link-btn" onClick={props.onRetry}>
            {t('notes.retry')}
          </button>
        </div>
      ) : null}
      {props.loading && notes.length === 0 ? (
        <div className="dp-notes-loading" role="status">
          <span className="dp-spinner" aria-hidden="true" />
          <span>{t('notes.loading')}</span>
        </div>
      ) : notes.length === 0 ? (
        <p className="dp-empty-hint">{t('notes.empty')}</p>
      ) : (
        <ul className="dp-notes" data-dp-notes="">
          {notes.map((note) => {
            const isCurrent = note.revision === props.currentRevision
            const latest = note.id === props.latestId
            const resolved = (note.resolvedCommentIds ?? []).map((id) => byId.get(id)?.selector ?? id)
            return (
              <li
                key={note.id}
                className={`dp-agent-note${isCurrent ? ' is-current' : ''}${latest ? ' is-latest' : ''}`}
                data-note-id={note.id}
                data-current-revision={isCurrent ? 'true' : 'false'}
                data-dp-agent-note=""
              >
                <div className="dp-agent-note-head">
                  <span className="dp-chip dp-chip-revision" title={t('notes.revision', { revision: note.revision })}>
                    {revisionTag(note.revision, props.versions)}
                  </span>
                  {!isCurrent ? <span className="dp-agent-note-old">{t('notes.revision', { revision: shortRevision(note.revision) })}</span> : null}
                  {latest ? <span className="dp-chip dp-chip-latest">{t('notes.latest')}</span> : null}
                  <time className="dp-agent-note-time" dateTime={new Date(note.createdAt).toISOString()}>
                    {timeLabel(note.createdAt)}
                  </time>
                </div>
                <p className="dp-agent-note-text">{note.text}</p>
                {resolved.length > 0 ? (
                  <p className="dp-agent-note-resolved">
                    <Icon name="check" size={12} />
                    <span>{t('notes.resolved', { count: resolved.length })}</span>
                    <code>{resolved.join(', ').slice(0, 160)}</code>
                  </p>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </ReviewPanel>
  )
}
