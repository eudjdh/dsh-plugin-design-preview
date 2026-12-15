/**
 * Host-side design-depth helpers: pure derivations and typed protocol message
 * builders for screens, prototypes, component states and tokens.
 *
 * The frame bridge owns the live DOM; this module only turns host state into
 * the messages the bridge accepts and derives the view fields a review comment
 * records (`view.screen` / `view.state`) so locating restores them.
 */
import { MAX_TOKEN_APPLY, PROTOCOL_VERSION } from '../shared/protocol.ts'
import type { HostMessage } from '../shared/protocol.ts'
import type {
  DesignComment,
  DesignStatesState,
  DesignToken,
  Language,
  ScreensState,
  TokenValue,
} from '../shared/types.ts'

export {
  DESIGN_SETTINGS_VERSION,
  exportTokensJson,
  isTweakTokenId,
  mergeDesignSettings,
  parseDesignSettings,
  parseTokensJson,
  serializeDesignSettings,
  TOKEN_VAR_PREFIX,
} from '../shared/tokens.ts'
export type { DesignSettings, ParsedTokens, TokenEntry, TokenParseError } from '../shared/tokens.ts'

/** The screen/state fields every review view snapshot can carry. */
export interface DepthViewFields {
  readonly screen?: string
  readonly state?: string
}

export interface DepthStateSlice {
  readonly screens?: ScreensState | null
  readonly states?: DesignStatesState | null
}

/** Comment view fields for the bridge's current screen and component state. */
export function viewDepthFields(bridge: DepthStateSlice): DepthViewFields {
  const screen = bridge.screens?.active
  const state = bridge.states?.active
  return {
    ...(screen === undefined || screen === null || screen.length === 0 ? {} : { screen }),
    ...(state === undefined || state === null || state.length === 0 ? {} : { state }),
  }
}

/** Screen/state fields carried by a comment's view snapshot, for `PinTarget`. */
export function commentDepthFields(comment: Pick<DesignComment, 'view'> | { view?: DepthViewFields }): DepthViewFields {
  const view = comment.view
  const screen = view?.screen
  const state = view?.state
  return {
    ...(typeof screen === 'string' && screen.length > 0 ? { screen } : {}),
    ...(typeof state === 'string' && state.length > 0 ? { state } : {}),
  }
}

export interface ScreenNavigation {
  readonly index: number
  readonly count: number
  readonly active: string | null
  readonly canBack: boolean
  readonly previous: string | null
  readonly next: string | null
}

/** Derived navigation facts for the screens bar and the depth hook. */
export function screenNavigation(screens: ScreensState | null): ScreenNavigation {
  if (screens === null || screens.screens.length === 0) {
    return { index: -1, count: 0, active: null, canBack: false, previous: null, next: null }
  }
  const count = screens.screens.length
  const index = screens.screens.findIndex((screen) => screen.id === screens.active)
  const resolvedIndex = index < 0 ? 0 : index
  return {
    index: resolvedIndex,
    count,
    active: index < 0 ? screens.screens[resolvedIndex]!.id : (screens.active ?? screens.screens[resolvedIndex]!.id),
    canBack: screens.history.length > 1,
    previous: resolvedIndex > 0 ? screens.screens[resolvedIndex - 1]!.id : null,
    next: resolvedIndex < count - 1 ? screens.screens[resolvedIndex + 1]!.id : null,
  }
}

/** Screen label for an id, falling back to the id itself. */
export function screenLabel(screens: ScreensState | null, id: string | null | undefined): string | null {
  if (screens === null || id === null || id === undefined) return null
  return screens.screens.find((screen) => screen.id === id)?.label ?? id
}

// ---- Typed host → frame message builders -----------------------------------

export function screenShowMessage(screen: string): HostMessage {
  return { v: PROTOCOL_VERSION, type: 'screen-show', screen }
}

export function screenBackMessage(): HostMessage {
  return { v: PROTOCOL_VERSION, type: 'screen-back' }
}

export function stateSetMessage(state: string): HostMessage {
  return { v: PROTOCOL_VERSION, type: 'state-set', state }
}

export function tokenSetMessage(id: string, value: string): HostMessage {
  return { v: PROTOCOL_VERSION, type: 'token-set', id, value }
}

export function tokensApplyMessage(tokens: readonly TokenValue[]): HostMessage {
  return { v: PROTOCOL_VERSION, type: 'tokens-apply', tokens: tokens.slice(0, MAX_TOKEN_APPLY) }
}

export function tokenResetMessage(id?: string): HostMessage {
  return id === undefined
    ? { v: PROTOCOL_VERSION, type: 'token-reset' }
    : { v: PROTOCOL_VERSION, type: 'token-reset', id }
}

export function tokensRequestMessage(): HostMessage {
  return { v: PROTOCOL_VERSION, type: 'tokens-request' }
}

export function variantSelectMessage(variant: string): HostMessage {
  return { v: PROTOCOL_VERSION, type: 'variant-select', variant }
}

// ---- Token view helpers -----------------------------------------------------

/** Tokens the tokens panel can edit (everything not derived from Tweak). */
export function editableTokens(tokens: readonly DesignToken[]): DesignToken[] {
  return tokens.filter((token) => token.source !== 'tweak')
}

/** Tweak-derived tokens shown read-only in the design-system view. */
export function tweakTokens(tokens: readonly DesignToken[]): DesignToken[] {
  return tokens.filter((token) => token.source === 'tweak')
}

export interface TokenGroup {
  readonly group: string
  readonly tokens: readonly DesignToken[]
}

/** Group tokens by their heading, preserving first-seen order. */
export function groupedTokens(tokens: readonly DesignToken[]): TokenGroup[] {
  const groups = new Map<string, DesignToken[]>()
  for (const token of tokens) {
    const key = token.group !== undefined && token.group.length > 0 ? token.group : 'general'
    const list = groups.get(key)
    if (list) list.push(token)
    else groups.set(key, [token])
  }
  return [...groups].map(([group, list]) => ({ group, tokens: list }))
}

/** Whether a frame exposes any design-depth data worth rendering controls for. */
export function hasDesignDepth(state: {
  readonly screens: ScreensState | null
  readonly states: DesignStatesState | null
  readonly tokens: readonly DesignToken[]
}): boolean {
  return (
    (state.screens !== null && state.screens.screens.length > 0) ||
    state.states !== null ||
    state.tokens.length > 0
  )
}

/** Source label for a token row (`CSS`, `data-dp-tokens`, `Tweak`). */
export function tokenSourceLabel(source: DesignToken['source']): string {
  switch (source) {
    case 'attribute':
      return 'data-dp-tokens'
    case 'tweak':
      return 'Tweak'
    default:
      return 'CSS'
  }
}

/** Copy for the design-depth components (kept local so locales.ts stays untouched). */
export interface DepthLabels {
  readonly screens: string
  readonly back: string
  readonly previous: string
  readonly next: string
  readonly state: string
  readonly tokens: string
  readonly designSystem: string
  readonly json: string
  readonly copyJson: string
  readonly applyJson: string
  readonly exportJson: string
  readonly resetTokens: string
  readonly refresh: string
  readonly close: string
  readonly empty: string
  readonly tweakValues: string
  readonly statusCopied: string
  readonly statusApplied: string
  readonly statusInvalid: string
  readonly statusUnsafeValue: string
  readonly copyFailed: string
  readonly statusReset: string
  readonly statusUpdated: string
  readonly statusRefreshed: string
  readonly jsonLabel: string
  readonly tokenValue: string
}

const DEPTH_LABELS: Record<Language, DepthLabels> = {
  zh: {
    screens: '屏幕',
    back: '返回上一个屏幕',
    previous: '上一个屏幕',
    next: '下一个屏幕',
    state: '组件状态',
    tokens: '设计令牌',
    designSystem: '设计系统',
    json: 'JSON',
    copyJson: '复制 JSON',
    applyJson: '应用 JSON',
    exportJson: '读取当前令牌',
    resetTokens: '重置令牌',
    refresh: '重新读取',
    close: '关闭',
    empty: '这个设计没有声明设计令牌。',
    tweakValues: 'Tweak 当前值',
    statusCopied: '已复制 JSON',
    statusApplied: '已应用 {count} 个令牌',
    statusInvalid: 'JSON 无效：{detail}',
    statusUnsafeValue: '令牌值不能包含分号、花括号或换行',
    copyFailed: '复制失败，请手动复制文本框内容',
    statusReset: '已重置令牌',
    statusUpdated: '已更新令牌',
    statusRefreshed: '已刷新令牌',
    jsonLabel: '令牌 JSON',
    tokenValue: '值',
  },
  en: {
    screens: 'Screens',
    back: 'Back to previous screen',
    previous: 'Previous screen',
    next: 'Next screen',
    state: 'Component state',
    tokens: 'Design tokens',
    designSystem: 'Design system',
    json: 'JSON',
    copyJson: 'Copy JSON',
    applyJson: 'Apply JSON',
    exportJson: 'Export current tokens',
    resetTokens: 'Reset tokens',
    refresh: 'Refresh',
    close: 'Close',
    empty: 'This design declares no design tokens.',
    tweakValues: 'Tweak values',
    statusCopied: 'Copied JSON',
    statusApplied: 'Applied {count} tokens',
    statusInvalid: 'Invalid JSON: {detail}',
    statusUnsafeValue: 'Token values cannot contain semicolons, braces or newlines',
    copyFailed: 'Copy failed; copy the textarea contents manually',
    statusReset: 'Tokens reset',
    statusUpdated: 'Token updated',
    statusRefreshed: 'Tokens refreshed',
    jsonLabel: 'Tokens JSON',
    tokenValue: 'Value',
  },
}

/** Design-depth component copy for one language. */
export function depthLabels(language: Language = 'zh'): DepthLabels {
  return DEPTH_LABELS[language] ?? DEPTH_LABELS.zh
}
