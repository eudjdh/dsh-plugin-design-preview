/**
 * React controller for design depth (screens, prototypes, component states and
 * tokens). It wraps the frame bridge's state and typed host→frame messages so a
 * surface only needs one hook call:
 *
 * ```tsx
 * const depth = useDesignDepth(bridge)
 * <ScreensNavigator screens={depth.screens} states={depth.states} onShow={depth.showScreen} onBack={depth.back} onState={depth.setState} />
 * ```
 */
import { useCallback, useMemo } from 'react'
import type { HostMessage } from '../../shared/protocol.ts'
import type { DesignStatesState, DesignToken, ScreensState, TokenValue } from '../../shared/types.ts'
import type { BridgeState } from './useBridge.ts'
import {
  screenBackMessage,
  screenNavigation,
  screenShowMessage,
  stateSetMessage,
  tokenResetMessage,
  tokenSetMessage,
  tokensApplyMessage,
  tokensRequestMessage,
  variantSelectMessage,
  viewDepthFields,
} from '../screens.ts'
import type { DepthViewFields, ScreenNavigation } from '../screens.ts'

export interface DesignDepthBridge {
  readonly state: BridgeState
  readonly send: (message: HostMessage) => void
}

export interface DesignDepthController {
  readonly screens: ScreensState | null
  readonly states: DesignStatesState | null
  readonly tokens: readonly DesignToken[]
  readonly navigation: ScreenNavigation
  /** True when the design exposes screens, states or tokens. */
  readonly hasDepth: boolean
  /** Move to a screen; pushes prototype history. */
  showScreen(id: string): void
  /** Pop prototype history. */
  back(): void
  next(): void
  previous(): void
  /** Switch the design component state (`data-dp-state`). */
  setState(state: string): void
  /** Override one token (`--dp-token-*` or a Tweak token id). */
  setToken(id: string, value: string): void
  /** Apply several token overrides (JSON import). */
  applyTokens(tokens: readonly TokenValue[]): void
  /** Clear one token override, or all when omitted. */
  resetTokens(id?: string): void
  /** Re-collect tokens/screens/states in the frame. */
  refresh(): void
  /** Switch the carousel variant (side-by-side compare). */
  selectVariant(variant: string): void
  /** Current screen/state fields to merge into a captured `CommentView`. */
  viewFields(): DepthViewFields
}

/**
 * Bind design-depth state and actions to one bridge.
 * @param bridge - the bridge returned by {@link useBridge}.
 * @returns stable controller with state and typed actions.
 */
export function useDesignDepth(bridge: DesignDepthBridge): DesignDepthController {
  const { state } = bridge
  const send = bridge.send
  const { screens, states, tokens } = state

  const showScreen = useCallback(
    (id: string) => {
      send(screenShowMessage(id))
    },
    [send],
  )

  const back = useCallback(() => {
    send(screenBackMessage())
  }, [send])

  const previous = useCallback(() => {
    const navigation = screenNavigation(screens)
    if (navigation.previous !== null) send(screenShowMessage(navigation.previous))
  }, [screens, send])

  const next = useCallback(() => {
    const navigation = screenNavigation(screens)
    if (navigation.next !== null) send(screenShowMessage(navigation.next))
  }, [screens, send])

  const setState = useCallback(
    (nextState: string) => {
      send(stateSetMessage(nextState))
    },
    [send],
  )

  const setToken = useCallback(
    (id: string, value: string) => {
      send(tokenSetMessage(id, value))
    },
    [send],
  )

  const applyTokens = useCallback(
    (values: readonly TokenValue[]) => {
      send(tokensApplyMessage(values))
    },
    [send],
  )

  const resetTokens = useCallback(
    (id?: string) => {
      send(tokenResetMessage(id))
    },
    [send],
  )

  const refresh = useCallback(() => {
    send(tokensRequestMessage())
  }, [send])

  const selectVariant = useCallback(
    (variant: string) => {
      send(variantSelectMessage(variant))
    },
    [send],
  )

  const navigation = useMemo(() => screenNavigation(screens), [screens])

  const viewFields = useCallback((): DepthViewFields => viewDepthFields({ screens, states }), [screens, states])

  const hasDepth =
    (screens !== null && screens.screens.length > 0) || states !== null || tokens.length > 0

  return useMemo(
    () => ({
      screens,
      states,
      tokens,
      navigation,
      hasDepth,
      showScreen,
      back,
      next,
      previous,
      setState,
      setToken,
      applyTokens,
      resetTokens,
      refresh,
      selectVariant,
      viewFields,
    }),
    [
      screens,
      states,
      tokens,
      navigation,
      hasDepth,
      showScreen,
      back,
      next,
      previous,
      setState,
      setToken,
      applyTokens,
      resetTokens,
      refresh,
      selectVariant,
      viewFields,
    ],
  )
}
