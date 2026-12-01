/** Turn comments and control values into a compact instruction for the model. */
import type { Translate } from './platform.ts'
import type { ColorScheme, DesignComment, TweakGroup, VariantState } from '../shared/types.ts'

export interface FeedbackInput {
  readonly t: Translate
  readonly path: string
  readonly viewport: string
  readonly scheme: ColorScheme
  readonly variant: VariantState | null
  readonly tweaks: readonly TweakGroup[]
  readonly comments: readonly DesignComment[]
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

/**
 * Build the Markdown inserted into the composer.
 * @param input - current preview state and comments.
 * @returns the message body.
 */
export function buildFeedback(input: FeedbackInput): string {
  const { t, path, viewport, scheme, variant, tweaks, comments, resolution } = input
  const header =
    comments.length === 1 ? t('feedback.headerOne') : t('feedback.headerMany', { count: comments.length })
  const lines: string[] = [header, '', `${t('feedback.file')}: \`${path}\``, `${t('feedback.viewport')}: ${viewport}, ${t('feedback.theme')}: ${scheme}`]
  if (variant && variant.count > 1) lines.push(`${t('feedback.variant')}: ${variant.name}`)

  const visibleGroups = tweaks.filter((group) => group.visible && group.controls.length > 0)
  if (visibleGroups.length > 0) {
    const values = visibleGroups.flatMap((group) => group.controls.map((control) => controlValue(group, control)))
    lines.push(`${t('feedback.controls')}: ${values.join('; ')}`)
  }

  lines.push('')
  comments.forEach((comment, index) => {
    const stale = resolution[comment.id] === false
    const label = comment.snapshot.text.length > 0 ? ` ("${comment.snapshot.text}")` : ''
    lines.push(`${index + 1}. \`${comment.selector}\`${label}${stale ? ' ⚠' : ''}`)
    lines.push(`   - ${t('feedback.comment')}: ${comment.note.trim().length > 0 ? comment.note.trim() : t('feedback.noNote')}`)
    const styles = Object.entries(comment.snapshot.styles)
      .slice(0, 6)
      .map(([key, value]) => `${key}=${value}`)
      .join('; ')
    if (styles.length > 0) lines.push(`   - ${t('feedback.styles')}: ${styles}`)
    lines.push('')
  })

  return lines.join('\n').trim()
}
