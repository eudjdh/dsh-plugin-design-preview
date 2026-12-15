/**
 * Browser half: register the design tab type, its body, and the tab-menu entry.
 *
 * The type claims `*.design.html` at the extension band, so a design file opens
 * here while every other HTML file keeps the built-in preview. The menu entry
 * forces this kind for any other HTML file through `openResource`.
 */
import type { Context } from '@deepseek-ai/cordis'
import { addressBasename } from '../shared/address'
import { DESIGN_KIND, PACKAGE_NAME } from '../shared/constants'
import { makeDesignFence } from './DesignCard'
import { makeDesignTab } from './DesignTab'
import { makeMenuItem } from './MenuItem'
import { asDesignContext } from './platform'
import type { DesignContext } from './platform'
import { DESIGN_CSS } from './styles'

/** Required services; all are core to the Web client. */
export const inject = [
  'slots',
  'sidebarRightTabs',
  'sidebarRight',
  'resources',
  'remote',
  'remote.workspaceFiles',
  'remote.commands',
  'configForms',
  'theme',
]

function installStyles(ctx: DesignContext): void {
  for (const existing of Array.from(document.querySelectorAll('style[data-dsh-design-preview]'))) existing.remove()
  const style = document.createElement('style')
  style.setAttribute('data-dsh-design-preview', '')
  style.textContent = DESIGN_CSS
  document.head.appendChild(style)
  ctx.effect(
    () => () => {
      style.remove()
    },
    'design-preview: styles',
  )
}

/**
 * Client plugin body.
 * @param ctx - client root context.
 */
export function apply(ctx: Context): void {
  const design = asDesignContext(ctx)
  installStyles(design)

  design.effect(
    () =>
      design.sidebarRightTabs.register({
        id: PACKAGE_NAME,
        kind: DESIGN_KIND,
        patterns: ['*.design.html'],
        priority: 'extension',
        keepMounted: true,
        title: (address) => addressBasename(address),
        canOpen: (address) => address.startsWith('dsh-resource://file/'),
      }),
    'design-preview: tab type',
  )

  design.slots.inject('sidebar.right.pane.tab', () =>
    design.slots.register(
      { name: 'sidebar.right.pane.tab', key: PACKAGE_NAME },
      makeDesignTab(design),
    ),
  )

  design.slots.inject('sidebar.right.tab.menu.item', () =>
    design.slots.register(
      { name: 'sidebar.right.tab.menu.item', id: 'design-preview.open', order: 50 },
      makeMenuItem(design),
    ),
  )

  // Inline card: a `design-preview` fence in the assistant's reply, rendered by
  // the Chat view's language-keyed fence layer. The slot exists on DSH 0.2.2+.
  design.slots.inject('conversation.chat.markdown.fence', () =>
    design.slots.register(
      { name: 'conversation.chat.markdown.fence', key: 'design-preview', id: `${PACKAGE_NAME}/fence` },
      makeDesignFence(design),
    ),
  )
}
