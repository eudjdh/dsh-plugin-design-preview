/**
 * Window/port handshake for the sandboxed frame.
 *
 * The frame is the first to speak: it posts `hello` to its parent and retries
 * until the host answers with an `init` message carrying one MessagePort.
 * Everything after that travels over the port with schema validation on both
 * ends. Window messages are ignored once the port is established.
 */
import { HELLO_MAX_ATTEMPTS, HELLO_RETRY_MS } from '../../shared/constants.ts'
import { isHostMessage, isInitMessage, PROTOCOL_VERSION, type FrameMessage, type HostMessage, type InitMessage, type PostFrame } from '../../shared/protocol.ts'
import type { FrameCapabilities } from '../../shared/types.ts'

export interface BridgeHandlers {
  /** Describe capabilities for the ready message. */
  capabilities(): FrameCapabilities
  /** Apply the first host state. */
  init(message: InitMessage): void
  /** Apply one host command. */
  message(message: HostMessage): void
}

export interface Channel {
  post: PostFrame
  connect(handlers: BridgeHandlers): void
}

/**
 * Create the frame channel. `post` is inert until `connect` establishes the port.
 * @returns the channel handle.
 */
export function createChannel(): Channel {
  let port: MessagePort | null = null
  let attempts = 0
  let timer = 0
  let handlers: BridgeHandlers | null = null

  const post: PostFrame = (message) => {
    if (!port) return
    try {
      port.postMessage(message)
    } catch {
      // Structured clone failures are programming errors; drop the update.
    }
  }

  const hello = (): void => {
    if (port || attempts >= HELLO_MAX_ATTEMPTS) {
      if (timer) window.clearInterval(timer)
      return
    }
    attempts += 1
    window.parent.postMessage({ v: PROTOCOL_VERSION, type: 'hello' } satisfies FrameMessage, '*')
  }

  const connect = (next: BridgeHandlers): void => {
    handlers = next
    window.addEventListener(
      'message',
      (event: MessageEvent) => {
        if (port) return
        if (event.source !== window.parent) return
        if (!isInitMessage(event.data)) return
        const candidate = event.ports[0]
        if (!candidate) return
        event.stopImmediatePropagation()
        port = candidate
        if (timer) window.clearInterval(timer)
        candidate.addEventListener('message', (messageEvent: MessageEvent) => {
          if (isHostMessage(messageEvent.data)) handlers?.message(messageEvent.data)
        })
        candidate.start()
        handlers?.init(event.data)
        post({ v: PROTOCOL_VERSION, type: 'ready', capabilities: handlers?.capabilities() ?? { tweaks: false, carousel: false } })
      },
      true,
    )
    timer = window.setInterval(hello, HELLO_RETRY_MS)
    hello()
  }

  return { post, connect }
}
