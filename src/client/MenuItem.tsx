/** The tab-menu entry that opens any HTML file as a design preview. */
import type { ReactElement } from 'react'
import { DESIGN_KIND } from '../shared/constants'
import { isHtmlFileAddress } from '../shared/address'
import { useTranslate } from './i18n'
import type { DesignContext } from './platform'
import type { MenuItemProps } from './types'
import { Icon } from './components/Icon'

/**
 * Build the menu component for one plugin context.
 * @param ctx - client context.
 * @returns the slot component.
 */
export function makeMenuItem(ctx: DesignContext): (props: MenuItemProps) => ReactElement | null {
  return function OpenAsDesignItem({ tab, dismiss, sessionId }: MenuItemProps): ReactElement | null {
    const t = useTranslate()
    if (!isHtmlFileAddress(tab.contentId) || tab.kind === DESIGN_KIND) return null
    const mounted = ctx.sidebarRight.mounted.getSnapshot()
    if (mounted !== undefined && mounted !== sessionId) return null
    return (
      <button
        type="button"
        role="menuitem"
        className="dp-menu-item"
        title={t('menu.openAsDesignHint')}
        onClick={() => {
          ctx.sidebarRight.openResource(tab.contentId, { kind: DESIGN_KIND })
          dismiss()
        }}
      >
        <Icon name="annotate" size={15} />
        <span>{t('menu.openAsDesign')}</span>
      </button>
    )
  }
}
