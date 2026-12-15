/**
 * Design-depth chrome: the screens/artboard navigator (list, active, next/prev
 * and prototype back), the component-state selector and a composite
 * {@link DesignDepth} bar that also opens the tokens panel.
 *
 * Every control is a plain button/select with stable `data-dp-*` selectors so
 * the host surface and its e2e checks do not depend on visual styling.
 */
import { useState } from 'react'
import type { ReactElement } from 'react'
import type { HostMessage } from '../../shared/protocol.ts'
import type { DesignStatesState, Language, ScreensState } from '../../shared/types.ts'
import type { BridgeState } from '../hooks/useBridge.ts'
import { useDesignDepth } from '../hooks/useDesignDepth.ts'
import { depthLabels, screenNavigation } from '../screens.ts'
import type { DepthLabels } from '../screens.ts'
import { DesignTokens } from './DesignTokens.tsx'

export interface StateSelectorProps {
  readonly states: DesignStatesState | null
  readonly language?: Language
  readonly labels?: DepthLabels
  readonly onState: (state: string) => void
}

/**
 * Compact component-state picker (`data-dp-states`).
 * Renders nothing when the design declares no states or no handler is given.
 */
export function StateSelector(props: StateSelectorProps): ReactElement | null {
  const { states, onState } = props
  const labels = props.labels ?? depthLabels(props.language ?? 'zh')
  if (states === null || states.states.length === 0) return null
  const active = states.states.includes(states.active) ? states.active : states.states[0]!
  return (
    <label className="dp-state-select" data-dp-states-selector="" data-dp-state-active={active}>
      <span className="dp-state-label">{labels.state}</span>
      <select
        className="dp-state-select-input"
        data-dp-state-select=""
        value={active}
        aria-label={labels.state}
        onChange={(event) => onState(event.target.value)}
      >
        {states.states.map((state) => (
          <option key={state} value={state}>
            {state}
          </option>
        ))}
      </select>
    </label>
  )
}

export interface ScreensNavigatorProps {
  readonly screens: ScreensState | null
  /** Optional component states; when present and `onState` is given, a state selector is included. */
  readonly states?: DesignStatesState | null
  readonly language?: Language
  readonly labels?: DepthLabels
  /** Show a screen (host navigation pushes prototype history, like a link click). */
  readonly onShow: (screen: string) => void
  /** Pop prototype history. */
  readonly onBack: () => void
  readonly onState?: (state: string) => void
}

/**
 * Screens/artboards navigator: back, previous/next, named screen list, count
 * and the optional state selector. Renders nothing for designs without screens
 * and states.
 */
export function ScreensNavigator(props: ScreensNavigatorProps): ReactElement | null {
  const { screens, states, onShow, onBack, onState } = props
  const labels = props.labels ?? depthLabels(props.language ?? 'zh')
  const screenState = screens !== null && screens.screens.length > 0 ? screens : null
  const hasScreens = screenState !== null
  const showStates = states !== null && states !== undefined && states.states.length > 0 && onState !== undefined
  if (!hasScreens && !showStates) return null
  const navigation = screenNavigation(screenState)
  return (
    <div
      className="dp-screens"
      data-dp-depth-bar=""
      {...(screenState !== null
        ? {
            'data-dp-screens': '',
            'data-dp-screen-active': navigation.active ?? '',
            'data-dp-screens-layout': screenState.layout,
          }
        : {})}
      role="group"
      aria-label={labels.screens}
    >
      {screenState !== null ? (
        <>
          <button
            type="button"
            className="dp-icon-btn dp-screen-nav"
            data-dp-screen-back=""
            disabled={!navigation.canBack}
            aria-label={labels.back}
            title={labels.back}
            onClick={onBack}
          >
            ←
          </button>
          <button
            type="button"
            className="dp-icon-btn dp-screen-nav"
            data-dp-screen-prev=""
            disabled={navigation.previous === null}
            aria-label={labels.previous}
            title={labels.previous}
            onClick={() => {
              if (navigation.previous !== null) onShow(navigation.previous)
            }}
          >
            ‹
          </button>
          <div className="dp-screen-list" data-dp-screen-list="" role="group" aria-label={labels.screens}>
            {screenState.screens.map((screen) => {
              const active = screen.id === navigation.active
              return (
                <button
                  key={screen.id}
                  type="button"
                  className={`dp-screen-item${active ? ' is-active' : ''}`}
                  data-dp-screen-item={screen.id}
                  data-dp-screen-active={active ? 'true' : 'false'}
                  aria-pressed={active}
                  title={screen.label}
                  onClick={() => onShow(screen.id)}
                >
                  {screen.label}
                </button>
              )
            })}
          </div>
          <span className="dp-screen-count" data-dp-screen-count="">
            {navigation.index + 1} / {navigation.count}
          </span>
          <button
            type="button"
            className="dp-icon-btn dp-screen-nav"
            data-dp-screen-next=""
            disabled={navigation.next === null}
            aria-label={labels.next}
            title={labels.next}
            onClick={() => {
              if (navigation.next !== null) onShow(navigation.next)
            }}
          >
            ›
          </button>
        </>
      ) : null}
      {showStates && states !== null && states !== undefined && onState !== undefined ? (
        <StateSelector states={states} labels={labels} onState={onState} />
      ) : null}
    </div>
  )
}

export interface DesignDepthProps {
  /** The bridge returned by `useBridge`; supplies state and the message sender. */
  readonly bridge: { readonly state: BridgeState; readonly send: (message: HostMessage) => void }
  readonly language?: Language
  readonly className?: string
}

/**
 * One-line integration for a preview surface: screens/state bar, a tokens
 * trigger (`data-dp-action="tokens"`) and the tokens panel when open.
 */
export function DesignDepth(props: DesignDepthProps): ReactElement | null {
  const depth = useDesignDepth(props.bridge)
  const [tokensOpen, setTokensOpen] = useState(false)
  const language = props.language ?? 'zh'
  const labels = depthLabels(language)
  const hasScreens = depth.screens !== null && depth.screens.screens.length > 0
  const hasStates = depth.states !== null && depth.states.states.length > 0
  const hasTokens = depth.tokens.length > 0
  if (!hasScreens && !hasStates && !hasTokens) return null
  return (
    <div className={`dp-depth${props.className === undefined ? '' : ` ${props.className}`}`} data-dp-depth="">
      <ScreensNavigator
        screens={depth.screens}
        states={depth.states}
        language={language}
        onShow={depth.showScreen}
        onBack={depth.back}
        onState={depth.setState}
      />
      {hasTokens ? (
        <button
          type="button"
          className="dp-secondary dp-depth-tokens"
          data-dp-action="tokens"
          aria-expanded={tokensOpen}
          aria-haspopup="dialog"
          onClick={() => setTokensOpen((open) => !open)}
        >
          {labels.tokens}
        </button>
      ) : null}
      {tokensOpen ? (
        <DesignTokens
          tokens={depth.tokens}
          language={language}
          onSet={depth.setToken}
          onApply={depth.applyTokens}
          onReset={depth.resetTokens}
          onRefresh={depth.refresh}
          onClose={() => setTokensOpen(false)}
        />
      ) : null}
    </div>
  )
}
