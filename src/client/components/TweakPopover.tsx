/**
 * Legacy name for the design-controls panel.
 *
 * The panel grew into {@link TweakStudio}; this wrapper keeps the original
 * `TweakPopover` import/props working for any consumer (and for tests) while
 * DesignSurface renders the studio directly with the extra capture/share
 * props. `.dp-tweaks`, `.dp-control`, range/color/checkbox/select order and the
 * `复位` / close labels are preserved by the studio.
 */
import type { ReactElement } from 'react'
import type { TweakGroup, VariantState } from '../../shared/types.ts'
import type { Translate } from '../platform.ts'
import type { TweakValue } from '../tweak-studio.ts'
import { TweakStudio } from './TweakStudio.tsx'

export interface TweakPopoverProps {
  readonly t: Translate
  readonly groups: readonly TweakGroup[]
  readonly onSet: (groupId: string, controlId: string, value: TweakValue) => void
  readonly onReset: (groupId: string) => void
  readonly onClose: () => void
  readonly designKey?: string
  readonly variant?: VariantState | null
  readonly captureTarget?: string | null
  readonly onCapture?: () => void
  readonly onToast?: (text: string, tone?: 'info' | 'error') => void
  readonly copyText?: (text: string) => Promise<boolean>
}

/**
 * Render the design-controls studio (legacy entry point).
 * @param props - groups and handlers.
 * @returns the studio element.
 */
export function TweakPopover(props: TweakPopoverProps): ReactElement {
  return <TweakStudio {...props} />
}
