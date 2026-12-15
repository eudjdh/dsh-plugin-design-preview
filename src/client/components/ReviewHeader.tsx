/**
 * Compact review-first header: title, version, device/theme context, review
 * state, host sync state, latest agent note, Review/Interaction mode switch and
 * the comments/versions/agent-notes surface buttons.
 *
 * The mode switch carries the legacy accessible names (`标注` / `返回交互`) so
 * the existing annotation flows and keyboard labels keep working, while the
 * English UI names the modes Review and Interaction.
 */
import type { ReactElement } from 'react'
import type { Translate } from '../platform.ts'
import type { ColorScheme, DeviceId } from '../../shared/types.ts'
import type { ReviewAgentNote } from '../../shared/review.ts'
import type { ReviewStatus } from '../review-model.ts'
import type { SyncStatus } from '../review-sync.ts'
import { SHORTCUT_HINTS } from '../keyboard.ts'
import { Icon } from './Icon.tsx'

export type ReviewSurface = 'comments' | 'versions' | 'notes'
export type ReviewPanelKind = ReviewSurface | 'tweaks' | null

const DEVICE_LABEL: Record<DeviceId, string> = {
  fill: 'device.fill',
  mobile: 'device.mobile',
  tablet: 'device.tablet',
  desktop: 'device.desktop',
}

export interface ReviewHeaderProps {
  readonly t: Translate
  readonly title: string
  /** Inline cards already show the title in their figcaption. */
  readonly showTitle: boolean
  readonly device: DeviceId
  readonly scheme: ColorScheme
  readonly versionLabel: string | null
  readonly revisionLabel: string | null
  readonly reviewStatus: ReviewStatus
  readonly syncStatus: SyncStatus
  readonly syncError: string | undefined
  readonly agentNote: { readonly note: ReviewAgentNote; readonly matchesRevision: boolean } | undefined
  readonly unreadNote: boolean
  readonly annotate: boolean
  /** False while the frame bridge is disconnected; Review mode then cannot start. */
  readonly canReview: boolean
  readonly panel: ReviewPanelKind
  readonly commentCount: number
  readonly versionCount: number
  readonly noteCount: number
  readonly onMode: (review: boolean) => void
  readonly onToggleComments: () => void
  readonly onOpenVersions: () => void
  readonly onOpenNotes: () => void
  readonly onRetrySync: () => void
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, Math.max(0, max - 1))}…` : clean
}

function revisionShort(revision: string | undefined): string {
  if (!revision) return ''
  return revision.length > 8 ? revision.slice(0, 8) : revision
}

/**
 * Render the compact review header.
 * @param props - current review, mode and sync state plus handlers.
 * @returns the header element.
 */
export function ReviewHeader(props: ReviewHeaderProps): ReactElement {
  const { t, reviewStatus, syncStatus, panel, agentNote } = props
  return (
    <header className="dp-header" data-dp-header="">
      <div className="dp-header-info">
        {props.showTitle && props.title.length > 0 ? (
          <span className="dp-header-title" title={props.title}>
            {props.title}
          </span>
        ) : null}
        <span
          className="dp-version-chip"
          data-dp-version-chip=""
          data-version={props.versionLabel ?? ''}
          title={props.revisionLabel ? t('versions.revisionLabel', { revision: props.revisionLabel }) : t('versions.title')}
        >
          <Icon name="history" size={12} />
          <span>{props.versionLabel ?? (props.revisionLabel ? `rev ${props.revisionLabel}` : '—')}</span>
        </span>
        <span className="dp-header-context" data-dp-context="">
          {t(DEVICE_LABEL[props.device])} · {t(`theme.${props.scheme}`)}
        </span>
        <button
          type="button"
          className="dp-review-state"
          data-dp-state={reviewStatus.kind}
          data-state={syncStatus}
          aria-label={`${t('review.statusLabel')}: ${t(reviewStatus.key)}`}
          title={`${t('review.statusLabel')}: ${t(reviewStatus.key)}${reviewStatus.total > 0 ? ` · ${t('review.state.openCount', { open: reviewStatus.open, resolved: reviewStatus.resolved })}` : ''}`}
          onClick={props.onToggleComments}
        >
          <span className="dp-state-dot" aria-hidden="true" />
          <span className="dp-state-label">{t(reviewStatus.key)}</span>
          {reviewStatus.total > 0 ? (
            <span className="dp-state-counts" data-dp-state-counts="">
              {t('review.state.openCount', { open: reviewStatus.open, resolved: reviewStatus.resolved })}
            </span>
          ) : null}
        </button>
        {syncStatus === 'online' ? (
          <span className="dp-sync-status is-online" data-dp-sync="online" title={t('review.online')}>
            <Icon name="sync" size={12} />
            <span className="dp-sync-label">{t('review.online')}</span>
          </span>
        ) : syncStatus === 'connecting' ? (
          <span className="dp-sync-status is-connecting" data-dp-sync="connecting" role="status">
            <span className="dp-spinner dp-spinner-sm" aria-hidden="true" />
            <span className="dp-sync-label">{t('review.connecting')}</span>
          </span>
        ) : (
          <span
            className="dp-sync-status is-offline"
            data-dp-sync="offline"
            data-dp-offline=""
            title={props.syncError ?? t('review.offlineHint')}
          >
            <Icon name="offline" size={12} />
            <span className="dp-sync-label">{t('review.offline')}</span>
            <button
              type="button"
              className="dp-link-btn dp-sync-retry"
              data-dp-action="retry-sync"
              aria-label={t('review.retry')}
              onClick={props.onRetrySync}
            >
              {t('review.retry')}
            </button>
          </span>
        )}
        {agentNote ? (
          <button
            type="button"
            className={`dp-note-snippet${props.unreadNote ? ' is-unread' : ''}`}
            data-dp-agent-note-latest=""
            aria-label={t('review.latestNote')}
            title={agentNote.note.text}
            onClick={props.onOpenNotes}
          >
            <Icon name="note" size={12} />
            {!agentNote.matchesRevision ? (
              <span className="dp-note-rev">{revisionShort(agentNote.note.revision)}</span>
            ) : null}
            <span className="dp-note-text">{truncate(agentNote.note.text, 96)}</span>
            {props.unreadNote ? <span className="dp-unread-dot" aria-label={t('review.unreadNote')} /> : null}
          </button>
        ) : (
          <span className="dp-note-empty" data-dp-agent-note-empty="">
            {t('review.noAgentNote')}
          </span>
        )}
      </div>
      <div className="dp-header-actions">
        <div className="dp-mode-switch" role="group" aria-label={t('review.modeLabel')} data-dp-mode-switch="">
          <button
            type="button"
            className="dp-mode-btn"
            data-dp-mode="review"
            aria-pressed={props.annotate}
            aria-label={t('mode.review')}
            aria-keyshortcuts={SHORTCUT_HINTS.review}
            title={`${t('mode.review')} (${SHORTCUT_HINTS.review}) — ${t('mode.reviewHint')}`}
            disabled={!props.canReview && !props.annotate}
            onClick={() => props.onMode(true)}
          >
            <Icon name="annotate" size={13} />
            <span>{t('mode.review')}</span>
          </button>
          <button
            type="button"
            className="dp-mode-btn"
            data-dp-mode="interaction"
            aria-pressed={!props.annotate}
            aria-label={t('mode.interaction')}
            title={t('mode.interactionHint')}
            onClick={() => props.onMode(false)}
          >
            <Icon name="cursor" size={13} />
            <span>{t('mode.interaction')}</span>
          </button>
        </div>
        <div className="dp-surfaces" role="group" aria-label={t('review.title')}>
          <button
            type="button"
            className="dp-icon-btn dp-surface-btn"
            data-dp-surface-button="comments"
            aria-label={t('comments.title')}
            aria-pressed={panel === 'comments'}
            aria-expanded={panel === 'comments'}
            aria-keyshortcuts={SHORTCUT_HINTS.comments}
            title={`${t('comments.title')} (${SHORTCUT_HINTS.comments})`}
            onClick={props.onToggleComments}
          >
            <Icon name="comment" />
            <span className="dp-surface-label">{t('comments.title')}</span>
            {props.commentCount > 0 ? <span className="dp-badge">{props.commentCount}</span> : null}
          </button>
          <button
            type="button"
            className="dp-icon-btn dp-surface-btn"
            data-dp-surface-button="versions"
            aria-label={t('versions.title')}
            aria-pressed={panel === 'versions'}
            aria-expanded={panel === 'versions'}
            aria-keyshortcuts={SHORTCUT_HINTS.versions}
            title={`${t('versions.title')} (${SHORTCUT_HINTS.versions})`}
            onClick={props.onOpenVersions}
          >
            <Icon name="history" />
            <span className="dp-surface-label">{t('versions.title')}</span>
            {props.versionCount > 0 ? <span className="dp-badge">{props.versionCount}</span> : null}
          </button>
          <button
            type="button"
            className="dp-icon-btn dp-surface-btn"
            data-dp-surface-button="notes"
            aria-label={t('notes.title')}
            aria-pressed={panel === 'notes'}
            aria-expanded={panel === 'notes'}
            aria-keyshortcuts={SHORTCUT_HINTS.notes}
            title={`${t('notes.title')} (${SHORTCUT_HINTS.notes})`}
            onClick={props.onOpenNotes}
          >
            <Icon name="note" />
            <span className="dp-surface-label">{t('notes.title')}</span>
            {props.noteCount > 0 ? <span className="dp-badge">{props.noteCount}</span> : null}
            {props.unreadNote ? <span className="dp-unread-dot" aria-label={t('review.unreadNote')} /> : null}
          </button>
        </div>
      </div>
    </header>
  )
}
