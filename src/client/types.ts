/** Structural types for the slot props this plugin consumes. */
import type { FileResourceSnapshot, UseTheme } from './platform.ts'
import type { UseSessionsLike } from './design-path.ts'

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
  /** Standard theme hook supplied by the DSH 0.3 slot runtime. */
  readonly useTheme?: UseTheme
  /**
   * Standard session-list selector hook supplied by the DSH slot runtime; used
   * only to derive the Session's workspace root for the review mirror path.
   */
  readonly useSessions?: UseSessionsLike
}

/** The composed props of a `sidebar.right.tab.menu.item` entry. */
export interface MenuItemProps {
  readonly sessionId: string
  readonly tab: TabRecordLike
  readonly dismiss: () => void
}
