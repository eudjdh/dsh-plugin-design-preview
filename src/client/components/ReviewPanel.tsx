/** Shared frame for the comments, versions and agent-notes surfaces. */
import type { ReactElement, ReactNode } from 'react'
import type { Translate } from '../platform.ts'
import { Icon } from './Icon.tsx'

export interface ReviewPanelProps {
  readonly t: Translate
  readonly surface: 'comments' | 'versions' | 'notes'
  readonly title: string
  readonly count?: string
  readonly closeLabel?: string
  readonly onClose: () => void
  readonly footer?: ReactNode
  readonly children: ReactNode
}

/**
 * Render one review surface as a `.dp-sheet` (bottom sheet on narrow panes,
 * right rail on wide ones). The legacy `.dp-sheet` class and close button are
 * kept so existing review flows keep working.
 */
export function ReviewPanel({ t, surface, title, count, closeLabel, onClose, footer, children }: ReviewPanelProps): ReactElement {
  return (
    <section
      className={`dp-sheet dp-review-panel dp-review-panel-${surface}`}
      aria-label={title}
      data-dp-surface={surface}
    >
      <header className="dp-sheet-head">
        <span className="dp-sheet-title">{title}</span>
        {count !== undefined && count.length > 0 ? <span className="dp-sheet-count">{count}</span> : null}
        <button
          type="button"
          className="dp-icon-btn"
          aria-label={closeLabel ?? t('common.close')}
          data-dp-action="close-panel"
          onClick={onClose}
        >
          <Icon name="close" size={14} />
        </button>
      </header>
      <div className="dp-sheet-content">{children}</div>
      {footer}
    </section>
  )
}
