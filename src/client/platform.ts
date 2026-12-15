/**
 * The only module that names DSH client services.
 *
 * Every shape here mirrors the published types of the installed DSH version
 * (0.3.0-rc.2). Declaring the narrow slice we use keeps the rest of the client
 * independent of package-internal types, and makes a DSH upgrade a change to
 * this file plus one test.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { ColorScheme } from '../shared/types.ts'

/** Minimal observable contract shared by `dsh-client-store` sources. */
export interface ObservableSnapshot<T> {
  getSnapshot(): T
  subscribe(listener: () => void): () => void
}

export type Translate = (key: string, params?: Record<string, unknown>) => string

/** Minimal theme snapshot exposed by the `useTheme` standard slot prop. */
export interface ThemeSnapshotLike {
  readonly active: { readonly colorScheme: ColorScheme }
}

/** Standard `useTheme(selector, isEqual?)` prop every slot component receives. */
export type UseTheme = <T>(
  selector: (snapshot: ThemeSnapshotLike) => T,
  isEqual?: (previous: T, next: T) => boolean,
) => T

export interface TabTypeDefinition {
  readonly id: string
  readonly kind: string
  readonly patterns?: readonly string[]
  readonly priority?: 'extension' | 'builtin' | 'fallback'
  readonly multiple?: boolean
  readonly keepMounted?: boolean
  readonly title: (address: string) => string
  readonly canOpen?: (address: string) => boolean
}

export interface TabRegistry {
  register(definition: TabTypeDefinition): () => void
  get(kind: string): TabTypeDefinition | undefined
}

export interface OpenResourceOptions {
  readonly kind?: string
  readonly params?: unknown
  readonly revealIfOpened?: boolean
  readonly replaceTab?: boolean
  readonly preferNewPane?: boolean
}

export interface SidebarRight {
  openResource(address: string, options?: OpenResourceOptions): void
  readonly mounted: ObservableSnapshot<string | undefined>
}

/** The slot registry face: registration options are validated by the framework. */
export interface SlotRegistry {
  register(options: Record<string, unknown>, component: unknown): () => void
  inject(name: string, callback: () => (() => void) | Iterable<() => void>): () => void
}

export interface LocaleService {
  register(ns: string, dictionaries: { en: Record<string, string>; zh: Record<string, string> }): () => void
  bind(ns: string): Translate
}

export type RemoteResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: { readonly code: string; readonly message: string; readonly details?: unknown } }

export interface WorkspaceFileBytes {
  readonly data: Uint8Array
  readonly absolutePath: string
  readonly version: string
  readonly bytes?: number
  readonly eof: boolean
}

export interface WorkspaceFilesRemote {
  readBytes(
    sessionId: string,
    path: string,
    options: { baseFile?: string },
    signal: AbortSignal,
  ): Promise<RemoteResult<WorkspaceFileBytes>>
}

/** The effective CommandResult a session command returns. */
export interface CommandResultLike {
  readonly kind: 'success' | 'error'
  readonly text?: string
}

/** The command execution envelope; the browser reads `.result`. */
export interface CommandExecutionLike {
  readonly result?: CommandResultLike
}

export interface CommandsRemote {
  /** Run a session command; the review UI uses `design-preview` for its state. */
  execute(
    sessionId: string,
    line: string,
    submittedAttachments?: readonly unknown[],
    signal?: AbortSignal,
  ): Promise<RemoteResult<CommandExecutionLike | undefined>>
}

export interface RemoteService {
  readonly workspaceFiles?: WorkspaceFilesRemote
  readonly commands?: CommandsRemote
}

export interface FileStat {
  readonly absolutePath?: string
  readonly version?: string
  readonly bytes?: number
}

export interface FileResourceSnapshot {
  readonly status: 'none' | 'loading' | 'live' | 'failed'
  readonly value?: FileStat
  readonly failure?: unknown
}

export interface SessionReference {
  readonly ready: Promise<{ readonly ctx: unknown }>
  release(): void
}

export interface SessionsService {
  retain(target: string, options: { source: string; signal?: AbortSignal }): SessionReference
}

export interface ConversationInput {
  requestDraftInitialization?(
    binding: unknown,
    options: { prompt: string; whenDraftExists?: 'replace' | 'append' | 'keep' },
  ): 'applied' | 'preserved' | 'blocked'
  for(actx: unknown): { focus(): void }
}

export interface ConversationService {
  readonly input: ConversationInput
}

export interface ConfigFormsService {
  readonly developerTools?: { readonly enabled: ObservableSnapshot<boolean> }
}

export interface DesignContext extends Context {
  readonly sidebarRightTabs: TabRegistry
  readonly sidebarRight: SidebarRight
  readonly slots: SlotRegistry
  readonly locale: LocaleService
  readonly remote: RemoteService
  readonly configForms?: ConfigFormsService
}

/** Narrow an arbitrary Cordis context to the services this plugin requires. */
export function asDesignContext(ctx: Context): DesignContext {
  return ctx as unknown as DesignContext
}

/** Read the workspace-files Remote when its service is mounted. */
export function workspaceFilesOf(ctx: DesignContext): WorkspaceFilesRemote | undefined {
  return ctx.remote?.workspaceFiles
}

/** Read the shared developer-tools preference, when the settings service is mounted. */
export function developerToolsOf(ctx: DesignContext): ObservableSnapshot<boolean> | undefined {
  return ctx.configForms?.developerTools?.enabled
}

/** Read the optional sessions service. */
export function sessionsOf(ctx: DesignContext): SessionsService | undefined {
  return ctx.get('sessions') as SessionsService | undefined
}

/** Read the optional conversation service. */
export function conversationOf(ctx: DesignContext): ConversationService | undefined {
  return ctx.get('conversation') as ConversationService | undefined
}

/** Read the color scheme the application currently applies to `body`. */
export function domColorScheme(): ColorScheme {
  if (typeof document === 'undefined') return 'light'
  return document.body?.hasAttribute('data-ds-dark-theme') === true ? 'dark' : 'light'
}
