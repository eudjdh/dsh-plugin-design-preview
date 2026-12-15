/**
 * Floating annotation dock shown over the preview in Review mode.
 *
 * Tools: Point at element, Box, Arrow, Freehand and Screenshot/annotated image.
 * The dock is the review-first replacement for a toolbar-only annotation mode;
 * the existing toolbar controls stay available in the compact header/toolbar.
 */
import type { ReactElement } from 'react'
import type { Translate } from '../platform.ts'
import type { ShapeTool } from '../annotation.ts'
import { SHORTCUT_HINTS } from '../keyboard.ts'
import { Icon } from './Icon.tsx'
import type { IconName } from './Icon.tsx'

interface ToolSpec {
  readonly id: ShapeTool
  readonly icon: IconName
  readonly labelKey: string
  readonly hintKey: string
  readonly shortcut: string
}

const TOOLS: readonly ToolSpec[] = [
  { id: 'point', icon: 'annotate', labelKey: 'dock.point', hintKey: 'dock.hint.point', shortcut: SHORTCUT_HINTS.point },
  { id: 'box', icon: 'box', labelKey: 'dock.box', hintKey: 'dock.hint.box', shortcut: SHORTCUT_HINTS.box },
  { id: 'arrow', icon: 'arrow', labelKey: 'dock.arrow', hintKey: 'dock.hint.arrow', shortcut: SHORTCUT_HINTS.arrow },
  { id: 'freehand', icon: 'freehand', labelKey: 'dock.freehand', hintKey: 'dock.hint.freehand', shortcut: SHORTCUT_HINTS.freehand },
]

export interface AnnotationDockProps {
  readonly t: Translate
  readonly tool: ShapeTool
  readonly onTool: (tool: ShapeTool) => void
  /** False while the frame bridge is not connected. */
  readonly canDraw: boolean
  readonly shapeCount: number
  readonly onUndo: () => void
  readonly onScreenshot: () => void
  readonly screenshotDisabled: boolean
}

/**
 * Render the floating annotation dock.
 * @param props - active tool, shape count and callbacks.
 * @returns the dock element.
 */
export function AnnotationDock(props: AnnotationDockProps): ReactElement {
  const { t, tool } = props
  return (
    <div
      className="dp-dock"
      role="toolbar"
      aria-label={t('dock.label')}
      data-dp-dock=""
      data-tool={tool}
    >
      <div className="dp-dock-group" role="group" aria-label={t('dock.label')}>
        {TOOLS.map((spec) => (
          <button
            key={spec.id}
            type="button"
            className={`dp-dock-btn${tool === spec.id ? ' is-active' : ''}`}
            data-dp-tool={spec.id}
            aria-pressed={tool === spec.id}
            aria-label={t(spec.labelKey)}
            aria-keyshortcuts={spec.shortcut}
            title={`${t(spec.labelKey)} (${spec.shortcut}) — ${t(spec.hintKey)}`}
            disabled={!props.canDraw}
            onClick={() => props.onTool(spec.id)}
          >
            <Icon name={spec.icon} size={15} />
            <span className="dp-dock-label">{t(spec.labelKey)}</span>
          </button>
        ))}
      </div>
      <span className="dp-dock-sep" aria-hidden="true" />
      <button
        type="button"
        className="dp-dock-btn dp-dock-icon"
        data-dp-action="undo-shape"
        aria-label={t('dock.undo')}
        title={t('dock.undo')}
        disabled={!props.canDraw || props.shapeCount === 0}
        onClick={props.onUndo}
      >
        <Icon name="undo" size={15} />
      </button>
      <button
        type="button"
        className="dp-dock-btn dp-dock-screenshot"
        data-dp-tool="screenshot"
        aria-label={t('dock.screenshot')}
        aria-keyshortcuts={SHORTCUT_HINTS.screenshot}
        title={`${t('dock.screenshot')} (${SHORTCUT_HINTS.screenshot})`}
        disabled={props.screenshotDisabled || !props.canDraw}
        onClick={props.onScreenshot}
      >
        <Icon name="camera" size={15} />
        <span className="dp-dock-label">{t('dock.screenshotShort')}</span>
      </button>
    </div>
  )
}
