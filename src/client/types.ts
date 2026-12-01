/** Structural types for the slot props this plugin consumes. */
import type { FileResourceSnapshot } from './platform.ts'

export interface TabRecordLike {
  readonly id: string
  readonly kind: string
  readonly contentId: string
  readonly title: string
  readonly navigation: {
    readonly address: string
    readonly params?: unknown
    readonly revision: number
  }
  readonly signal: AbortSignal
  readonly actions: {
    bindCommands(commands: { refresh?: () => void }): () => void
  }
}

export interface TabInfo {
  readonly tab: TabRecordLike
}

/** The composed props of a `sidebar.right.pane.tab` body. */
export interface DesignTabProps {
  readonly sessionId: string
  readonly useTabInfo: () => TabInfo
  readonly useResource: (address: string) => FileResourceSnapshot
}

/** The composed props of a `sidebar.right.tab.menu.item` entry. */
export interface MenuItemProps {
  readonly sessionId: string
  readonly tab: TabRecordLike
  readonly dismiss: () => void
}
