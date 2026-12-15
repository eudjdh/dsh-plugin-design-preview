/** Turn comments and control values into a compact instruction for the model. */
import type { Translate } from './platform.ts'
import type { CapturedControl, ColorScheme, CommentView, DesignComment, TweakGroup, VariantState } from '../shared/types.ts'
import type { ReviewComment } from '../shared/review.ts'
import { describeShapeGeometry, shapeKindKey } from './annotation.ts'

export interface FeedbackInput {
  readonly t: Translate
  readonly path: string
  /** Content revision tag, when known; lets the agent match the review version. */
  readonly revision?: string
  readonly viewport: string
  readonly scheme: ColorScheme
  readonly variant: VariantState | null
  readonly tweaks: readonly TweakGroup[]
  readonly comments: readonly (DesignComment | ReviewComment)[]
  /** Comment id to selector-resolution result; false means the element is gone. */
  readonly resolution: Readonly<Record<string, boolean>>
}

function controlValue(group: TweakGroup, control: TweakGroup['controls'][number]): string {
  const label = control.label || control.id
  switch (control.kind) {
    case 'slider':
      return `${label}=${control.value}${control.unit ?? ''}`
    case 'color':
      return `${label}=${control.value}`
    case 'toggle':
      return `${label}=${control.value ? 'on' : 'off'}`
    case 'select':
      return `${label}=${control.value}`
  }
}

export function describeCommentView(t: Translate, view: CommentView): string {
  const viewport = `${view.width}×${view.height} (${Math.round(view.scale * 100)}%)`
  const theme = t(`theme.${view.scheme}`)
  return view.variant ? `${viewport} · ${theme} · ${view.variant}` : `${viewport} · ${theme}`
}

function formatCapturedControl(control: CapturedControl): string {
  const value = typeof control.value === 'boolean' ? (control.value ? 'on' : 'off') : control.value
  return `${control.label}=${value}${control.unit ?? ''}`
}

/**
 * Build the Markdown inserted into the composer.
 * @param input - current preview state and comments.
 * @returns the message body.
 */
export function buildFeedback(input: FeedbackInput): string {
  const { t, path, viewport, scheme, variant, tweaks, comments, resolution } = input
  const header =
    comments.length === 1 ? t('feedback.headerOne') : t('feedback.headerMany', { count: comments.length })
  const lines: string[] = [header, '', `${t('feedback.file')}: \`${path}\``]
  if (input.revision !== undefined && input.revision.length > 0) {
    lines.push(`${t('feedback.revision')}: ${input.revision}`)
  }
  if (comments.some((comment) => comment.view === undefined)) {
    lines.push(`${t('feedback.viewport')}: ${viewport}, ${t('feedback.theme')}: ${scheme}`)
    if (variant && variant.count > 1) lines.push(`${t('feedback.variant')}: ${variant.name}`)
  }

  const visibleGroups = tweaks.filter((group) => group.visible && group.controls.length > 0)
  if (visibleGroups.length > 0 && comments.some((comment) => comment.interaction === undefined)) {
    const values = visibleGroups.flatMap((group) => group.controls.map((control) => controlValue(group, control)))
    lines.push(`${t('feedback.controlsAtSend')}: ${values.join('; ')}`)
  }

  const settingsByComment = comments.map((comment) =>
    (comment.interaction?.controls ?? []).map(formatCapturedControl).sort(),
  )
  const settingsKeys = settingsByComment.map((settings) => settings.length > 0 ? JSON.stringify(settings) : null)
  const occurrences = new Map<string, number>()
  for (const key of settingsKeys) {
    if (key !== null) occurrences.set(key, (occurrences.get(key) ?? 0) + 1)
  }
  const sharedSettings = new Map<string, string>()
  for (const [index, key] of settingsKeys.entries()) {
    if (key === null || (occurrences.get(key) ?? 0) < 2 || sharedSettings.has(key)) continue
    const label = t('feedback.controlSet', { number: sharedSettings.size + 1 })
    sharedSettings.set(key, label)
    lines.push(`${t('feedback.capturedControls')} (${label}): ${settingsByComment[index]!.join('; ')}`)
  }

  lines.push('')
  comments.forEach((comment, index) => {
    const stale = resolution[comment.id] === false
    const name = comment.snapshot.accessibleName || comment.snapshot.text
    const label = name ? ` ("${name}")` : ''
    lines.push(`${index + 1}. \`${comment.selector}\`${label}${stale ? ' ⚠' : ''}`)
    if (comment.view) lines.push(`   - ${t('feedback.commentView')}: ${describeCommentView(t, comment.view)}`)
    const settingsKey = settingsKeys[index]
    if (settingsKey != null) {
      const settings = sharedSettings.get(settingsKey) ?? settingsByComment[index]!.join('; ')
      lines.push(`   - ${t('feedback.capturedControls')}: ${settings}`)
    }
    lines.push(`   - ${t('feedback.comment')}: ${comment.note.trim().length > 0 ? comment.note.trim() : t('feedback.noNote')}`)
    const review = comment as ReviewComment
    if (review.resolved === true) {
      const who = review.resolvedBy === 'agent' ? t('thread.agent') : t('thread.user')
      const note = review.resolvedNote ? ` — ${t('resolve.note', { note: review.resolvedNote })}` : ''
      lines.push(`   - ${t('feedback.status')}: ${t('resolve.resolvedBy', { who })}${note}`)
    }
    if (review.shapes !== undefined && review.shapes.length > 0) {
      const described = review.shapes
        .map((shape) => `${t(shapeKindKey(shape.kind))} ${describeShapeGeometry(shape)}`)
        .join('; ')
      lines.push(`   - ${t('feedback.shapes')}: ${described}`)
    }
    if (review.thread !== undefined && review.thread.length > 0) {
      lines.push(`   - ${t('feedback.replies')}:`)
      for (const reply of review.thread) {
        const author = reply.author === 'agent' ? t('thread.agent') : t('thread.user')
        lines.push(`     - ${author}: ${reply.text}`)
      }
    }
    const styles = Object.entries(comment.snapshot.styles)
      .slice(0, 6)
      .map(([key, value]) => `${key}=${value}`)
      .join('; ')
    if (styles.length > 0) lines.push(`   - ${t('feedback.styles')}: ${styles}`)
    lines.push('')
  })

  return lines.join('\n').trim()
}
