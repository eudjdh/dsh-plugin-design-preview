/**
 * Annotated evidence: a per-comment thumbnail and the screenshot/annotated-image
 * dialog.
 *
 * The image is generated from the comment's stored geometry (element box and
 * drawn shapes in the captured viewport's CSS pixels). When the host provides a
 * rendered attachment id (`ReviewComment.image`), that image is shown instead.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import type { ColorScheme } from '../../shared/types.ts'
import type { Translate } from '../platform.ts'
import { describeCommentView } from '../feedback.ts'
import { buildAnnotatedSvg, copyEvidenceImage, downloadPngEvidence, downloadSvgEvidence, evidenceFileStem, svgDataUrl } from '../evidence.ts'
import type { EditableReviewComment } from '../review-model.ts'
import { hasEvidence } from '../review-model.ts'
import { Icon } from './Icon.tsx'

export interface EvidenceDocument {
  readonly svg: string
  readonly width: number
  readonly height: number
  readonly title: string
  readonly subtitle: string
}

/** Build the annotated evidence document for one comment. */
export function evidenceDocumentFor(
  comment: EditableReviewComment,
  options: { readonly t: Translate; readonly title: string; readonly scheme: ColorScheme },
): EvidenceDocument {
  const { t, title, scheme } = options
  const view = comment.view
  let width: number
  let height: number
  let subtitle: string
  if (view !== undefined) {
    width = view.width
    height = view.height
    subtitle = describeCommentView(t, view)
  } else {
    const rect = comment.anchorRect
    width = Math.max(320, rect ? rect.x + rect.w + 24 : 320)
    height = Math.max(240, rect ? rect.y + rect.h + 24 : 240)
    subtitle = t('evidence.meta', { viewport: `${width}×${height}`, theme: t(`theme.${scheme}`) })
  }
  const isElement = comment.anchorKind !== 'viewport' && comment.selector !== 'body'
  const name = comment.snapshot.accessibleName || comment.snapshot.text
  const elementLabel = isElement
    ? `${t('evidence.element', { selector: comment.selector })}${name ? ` · "${name}"` : ''}`
    : undefined
  const svg = buildAnnotatedSvg({
    width,
    height,
    shapes: comment.shapes ?? [],
    ...(comment.anchorRect === undefined ? {} : { anchorRect: comment.anchorRect }),
    scheme: view?.scheme ?? scheme,
    title,
    subtitle,
    ...(elementLabel === undefined ? {} : { elementLabel }),
    footer: t('evidence.footer'),
  })
  return { svg, width, height, title, subtitle }
}

/** Whether a stored `image` value can be rendered directly as an image URL. */
export function renderableImage(image: string | undefined): string | undefined {
  if (!image) return undefined
  return /^(https?:|data:image\/|blob:|\/)/i.test(image) ? image : undefined
}

export interface EvidenceThumbProps {
  readonly t: Translate
  readonly comment: EditableReviewComment
  readonly title: string
  readonly scheme: ColorScheme
  readonly onOpen: (comment: EditableReviewComment) => void
}

/** Small annotated-evidence preview rendered inside a comment card. */
export function EvidenceThumb({ t, comment, title, scheme, onOpen }: EvidenceThumbProps): ReactElement | null {
  const hostImage = renderableImage(comment.image)
  const evidence = hasEvidence(comment)
  const document = useMemo(
    () => (evidence ? evidenceDocumentFor(comment, { t, title, scheme }) : undefined),
    [comment, t, title, scheme, evidence],
  )
  if (!evidence && hostImage === undefined) return null
  const src = hostImage ?? (document ? svgDataUrl(document.svg) : undefined)
  if (src === undefined) return null
  const shapeCount = comment.shapes?.length ?? 0
  return (
    <button
      type="button"
      className="dp-evidence-thumb"
      data-dp-evidence=""
      aria-label={t('shape.evidenceOpen')}
      title={t('shape.evidence')}
      onClick={() => onOpen(comment)}
    >
      <img src={src} alt="" loading="lazy" />
      <span className="dp-evidence-thumb-label">
        <Icon name="image" size={11} />
        {shapeCount > 0 ? t('shape.count', { count: shapeCount }) : t('shape.evidence')}
      </span>
    </button>
  )
}

export interface EvidencePreviewProps {
  readonly t: Translate
  readonly document: EvidenceDocument
  readonly comment: EditableReviewComment
  readonly onClose: () => void
  readonly onToast?: (text: string, tone?: 'info' | 'error') => void
}

/**
 * Screenshot / annotated-image dialog. Offers SVG/PNG export and image copy; a
 * host-provided rendered image (`ReviewComment.image`) is shown when present.
 */
export function EvidencePreview({ t, document, comment, onClose, onToast }: EvidencePreviewProps): ReactElement {
  const [busy, setBusy] = useState<'png' | 'copy' | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const hostImage = renderableImage(comment.image)
  const src = hostImage ?? svgDataUrl(document.svg)
  const stem = evidenceFileStem(document.title || comment.selector)

  useEffect(() => {
    const previous = typeof document === 'undefined' ? null : (globalThis.document.activeElement as HTMLElement | null)
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      previous?.focus?.()
    }
  }, [onClose])

  const downloadSvg = (): void => {
    const name = `${stem}-annotated.svg`
    if (downloadSvgEvidence(name, document.svg)) {
      setMessage(null)
      onToast?.(t('evidence.downloaded', { name }))
    } else {
      setMessage(t('evidence.copyFailed'))
    }
  }

  const downloadPng = async (): Promise<void> => {
    if (busy !== null) return
    setBusy('png')
    try {
      const name = `${stem}-annotated.png`
      const ok = await downloadPngEvidence(name, document.svg, document.width, document.height)
      if (ok) {
        setMessage(null)
        onToast?.(t('evidence.downloaded', { name }))
      } else {
        setMessage(t('evidence.pngUnavailable'))
      }
    } finally {
      setBusy(null)
    }
  }

  const copyImage = async (): Promise<void> => {
    if (busy !== null) return
    setBusy('copy')
    try {
      const ok = await copyEvidenceImage(document.svg, document.width, document.height)
      if (ok) {
        setMessage(null)
        onToast?.(t('evidence.copied'))
      } else {
        setMessage(t('evidence.copyFailed'))
      }
    } finally {
      setBusy(null)
    }
  }

  const isElement = comment.anchorKind !== 'viewport' && comment.selector !== 'body'
  return (
    <div
      className="dp-evidence-backdrop"
      data-dp-evidence-backdrop
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="dp-evidence-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t('evidence.title')}
        data-dp-evidence-dialog
      >
        <header className="dp-evidence-head">
          <span className="dp-evidence-title">
            <Icon name="camera" size={15} />
            {t('evidence.title')}
          </span>
          <button
            type="button"
            ref={closeRef}
            className="dp-icon-btn"
            aria-label={t('evidence.close')}
            onClick={onClose}
          >
            <Icon name="close" size={14} />
          </button>
        </header>
        <div className="dp-evidence-body">
          <img className="dp-evidence-image" data-dp-evidence-image src={src} alt={t('evidence.previewLabel')} />
          <p className="dp-evidence-meta">
            {document.subtitle}
            {isElement ? ` · ${t('evidence.element', { selector: comment.selector })}` : ` · ${t('comments.viewport')}`}
          </p>
          <p className="dp-evidence-note">{t('evidence.note')}</p>
          {message !== null ? (
            <p className="dp-evidence-message" role="status">
              {message}
            </p>
          ) : null}
        </div>
        <footer className="dp-evidence-foot">
          <button type="button" className="dp-secondary dp-evidence-download-svg" onClick={downloadSvg}>
            <Icon name="download" size={13} />
            {t('evidence.downloadSvg')}
          </button>
          <button
            type="button"
            className="dp-secondary dp-evidence-download-png"
            disabled={busy !== null}
            onClick={() => void downloadPng()}
          >
            <Icon name="download" size={13} />
            {t('evidence.downloadPng')}
          </button>
          <button
            type="button"
            className="dp-secondary dp-evidence-copy"
            disabled={busy !== null}
            onClick={() => void copyImage()}
          >
            <Icon name="copy" size={13} />
            {t('evidence.copy')}
          </button>
          <span className="dp-evidence-spacer" />
          <button type="button" className="dp-secondary dp-evidence-close" onClick={onClose}>
            {t('evidence.close')}
          </button>
        </footer>
      </div>
    </div>
  )
}
