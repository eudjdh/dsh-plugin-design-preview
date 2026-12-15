/**
 * Host side of the frame channel.
 *
 * The host never calls into the frame directly: it answers the frame's
 * `hello` with one MessagePort, then exchanges validated messages. Connection
 * state is reset whenever the frame document is replaced.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

import { isFrameMessage, PROTOCOL_VERSION } from '../../shared/protocol.ts'
import type { FrameMessage, HostMessage, PinTarget } from '../../shared/protocol.ts'
import type {
  AnnotateMode,
  ColorScheme,
  CommentInteraction,
  DesignStatesState,
  DesignToken,
  ElementSnapshot,
  FrameCapabilities,
  Language,
  Rect,
  ScreensState,
  TweakGroup,
  VariantState,
  WidgetState,
} from '../../shared/types.ts'

export interface BridgePick {
  readonly selector: string
  readonly snapshot: ElementSnapshot
  readonly rect: Rect
  readonly variant?: string
  readonly interaction?: CommentInteraction
  readonly screen?: string
  readonly state?: string
}

export interface BridgeState {
  readonly connected: boolean
  readonly capabilities: FrameCapabilities
  readonly tweaks: readonly TweakGroup[]
  readonly variant: VariantState | null
  /** Screens/artboards declared with `data-dp-screen`; null when none. */
  readonly screens: ScreensState | null
  /** Component states declared with `data-dp-states`; null when none. */
  readonly states: DesignStatesState | null
  /** Design tokens (CSS `--dp-token-*`, `data-dp-tokens`, and live Tweak values). */
  readonly tokens: readonly DesignToken[]
  readonly relativeAssets: { readonly count: number; readonly samples: readonly string[] } | null
  readonly scriptError: string | null
  /** Per-comment selector resolution; absent means "not reported yet". */
  readonly resolution: Readonly<Record<string, boolean>>
}

export interface BridgeInput {
  readonly scheme: ColorScheme
  readonly language: Language
  readonly mode: AnnotateMode
  readonly comments: readonly PinTarget[]
}

export interface BridgeCallbacks {
  onPick(pick: BridgePick): void
  onEscape(): void
  onFollowUp(prompt: string): void
  onOpenExternal(href: string): void
  onWidgetState(state: WidgetState): void
}

const EMPTY_CAPABILITIES: FrameCapabilities = {
  tweaks: false,
  carousel: false,
  screens: false,
  tokens: false,
  states: false,
}

const INITIAL_STATE: BridgeState = {
  connected: false,
  capabilities: EMPTY_CAPABILITIES,
  tweaks: [],
  variant: null,
  screens: null,
  states: null,
  tokens: [],
  relativeAssets: null,
  scriptError: null,
  resolution: {},
}

/**
 * Connect to the framed design.
 * @param iframeRef - the sandboxed iframe.
 * @param input - current host state to replay on connect.
 * @param callbacks - handlers for messages the host acts on.
 * @returns the live state, a sender, and a reset for document replacement.
 */
export function useBridge(
  iframeRef: RefObject<HTMLIFrameElement | null>,
  input: BridgeInput,
  callbacks: BridgeCallbacks,
): { state: BridgeState; send: (message: HostMessage) => void; reset: () => void } {
  const [state, setState] = useState<BridgeState>(INITIAL_STATE)
  const portRef = useRef<MessagePort | null>(null)
  const inputRef = useRef(input)
  const callbacksRef = useRef(callbacks)
  inputRef.current = input
  callbacksRef.current = callbacks

  const reset = useCallback(() => {
    portRef.current?.close()
    portRef.current = null
    setState(INITIAL_STATE)
  }, [])

  const send = useCallback((message: HostMessage) => {
    portRef.current?.postMessage(message)
  }, [])

  useEffect(() => {
    const onMessage = (event: MessageEvent): void => {
      const frame = iframeRef.current
      if (!frame || event.source !== frame.contentWindow) return
      const data: unknown = event.data
      if (!isFrameMessage(data) || data.type !== 'hello') return
      if (portRef.current) return
      const channel = new MessageChannel()
      portRef.current = channel.port1
      channel.port1.onmessage = (messageEvent: MessageEvent) => {
        if (portRef.current !== channel.port1) return
        const message: unknown = messageEvent.data
        if (!isFrameMessage(message)) return
        handleFrameMessage(message, setState, callbacksRef.current)
      }
      channel.port1.start()
      const initial = inputRef.current
      frame.contentWindow?.postMessage(
        {
          v: PROTOCOL_VERSION,
          type: 'init',
          scheme: initial.scheme,
          language: initial.language,
          mode: initial.mode,
          comments: initial.comments,
        },
        '*',
        [channel.port2],
      )
    }
    window.addEventListener('message', onMessage)
    return () => {
      window.removeEventListener('message', onMessage)
      portRef.current?.close()
      portRef.current = null
    }
  }, [iframeRef])

  useEffect(() => {
    if (!state.connected) return
    send({ v: PROTOCOL_VERSION, type: 'mode', mode: input.mode })
  }, [input.mode, state.connected, send])

  useEffect(() => {
    if (!state.connected) return
    send({ v: PROTOCOL_VERSION, type: 'theme', scheme: input.scheme })
  }, [input.scheme, state.connected, send])

  useEffect(() => {
    if (!state.connected) return
    send({ v: PROTOCOL_VERSION, type: 'comments', comments: input.comments })
  }, [input.comments, state.connected, send])

  useEffect(() => {
    if (!state.connected) return
    send({ v: PROTOCOL_VERSION, type: 'language', language: input.language })
  }, [input.language, state.connected, send])

  return { state, send, reset }
}

function handleFrameMessage(
  message: FrameMessage,
  setState: (updater: (previous: BridgeState) => BridgeState) => void,
  callbacks: BridgeCallbacks,
): void {
  switch (message.type) {
    case 'ready':
      setState((previous) => ({ ...previous, connected: true, capabilities: message.capabilities }))
      break
    case 'pick':
      callbacks.onPick(message)
      break
    case 'escape':
      callbacks.onEscape()
      break
    case 'tweaks':
      setState((previous) => ({
        ...previous,
        tweaks: message.groups,
        capabilities: { ...previous.capabilities, tweaks: message.groups.length > 0 },
      }))
      break
    case 'variant':
      setState((previous) => ({ ...previous, variant: message.variant }))
      break
    case 'screens':
      setState((previous) => ({
        ...previous,
        screens:
          message.screens.length === 0
            ? null
            : { layout: message.layout, screens: message.screens, active: message.active, history: message.history },
      }))
      break
    case 'states':
      setState((previous) => ({
        ...previous,
        states: message.states.length === 0 ? null : { states: message.states, active: message.active },
      }))
      break
    case 'tokens':
      setState((previous) => ({ ...previous, tokens: message.tokens }))
      break
    case 'relative-assets':
      setState((previous) => ({
        ...previous,
        relativeAssets: { count: message.count, samples: message.samples },
      }))
      break
    case 'error':
      setState((previous) => ({ ...previous, scriptError: message.message }))
      break
    case 'follow-up':
      callbacks.onFollowUp(message.prompt)
      break
    case 'open-external':
      callbacks.onOpenExternal(message.href)
      break
    case 'widget-state':
      callbacks.onWidgetState(message.state)
      break
    case 'resolved':
      setState((previous) => {
        const resolution = { ...previous.resolution }
        for (const result of message.results) resolution[result.id] = result.ok
        return { ...previous, resolution }
      })
      break
    default:
      break
  }
}
