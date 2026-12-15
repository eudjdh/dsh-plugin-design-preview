/**
 * Frame bridge entry.
 *
 * Runs as the first script in the sandboxed document. It installs the theme
 * patch, `Tweak`, `window.openai`, the annotation overlay, the carousel
 * controls and the design-depth controllers (screens, prototypes, tokens and
 * component states) before the design's own scripts execute, then connects to
 * the host.
 */
import { isRelativeAssetUrl } from '../csp'
import { isWidgetState } from '../../shared/protocol.ts'
import type { PinTarget } from '../../shared/protocol.ts'
import type { AnnotateMode, ColorScheme, CommentInteraction, Language } from '../../shared/types.ts'
import { createAnnotation } from './annotate'
import { setupCarousel } from './carousel'
import { createChannel } from './messaging'
import { installOpenAI } from './openai'
import { createOverlay } from './overlay'
import { createPins } from './pins'
import { setupScreens } from './screens'
import type { Screens } from './screens'
import { setupStates } from './states'
import type { States } from './states'
import { setupTokens } from './tokens'
import type { Tokens } from './tokens'
import { installSchemeQueries, applyScheme, currentScheme } from './scheme'
import { installTweak, setTweakLanguage } from './tweak'
import { rectOf, resolveElement } from './selector'

interface BridgePayload {
  readonly v: 1
  readonly scheme: ColorScheme
  readonly language: Language
  readonly mode: AnnotateMode
  readonly comments: readonly PinTarget[]
  readonly widgetState?: Record<string, unknown> | null
}

declare global {
  interface Window {
    __DSH_DESIGN_PAYLOAD__?: BridgePayload
  }
}

const payload: BridgePayload = window.__DSH_DESIGN_PAYLOAD__ ?? {
  v: 1,
  scheme: 'light',
  language: 'zh',
  mode: 'browse',
  comments: [],
  widgetState: null,
}
let language: Language = payload.language === 'en' ? 'en' : 'zh'

installSchemeQueries(currentScheme)
applyScheme(payload.scheme)

const overlay = createOverlay()
const channel = createChannel()

let tweakTimer = 0
let depthTimer = 0
let tokens: Tokens | null = null
let states: States | null = null
let screens: Screens | null = null
let depthObserver: MutationObserver | null = null
let scriptError: string | null = null
let initialized = false

const capabilities = () => ({
  tweaks: tweaks.groups().length > 0,
  carousel: carousel !== null,
  screens: screens !== null && screens.state() !== null,
  tokens: (tokens?.state().length ?? 0) > 0,
  states: states !== null && states.state() !== null,
})

const scheduleTweaks = (): void => {
  window.clearTimeout(tweakTimer)
  tweakTimer = window.setTimeout(() => {
    channel.post({ v: 1, type: 'tweaks', groups: tweaks.groups() })
    tokens?.refresh()
  }, 40)
}

const scheduleDepth = (): void => {
  window.clearTimeout(depthTimer)
  depthTimer = window.setTimeout(() => {
    states?.refresh()
    screens?.refresh()
    tokens?.refresh()
  }, 120)
}

const tweaks = installTweak(scheduleTweaks)
const openai = installOpenAI(channel.post, payload.widgetState ?? null)
openai.sync(payload.scheme)

let carousel: ReturnType<typeof setupCarousel> = null
const variantOf = () => carousel?.state()?.name
let returnToPreview: (() => void) | undefined
const annotate = createAnnotation({
  overlay,
  post(message) {
    if (message.type !== 'pick') {
      channel.post(message)
      return
    }
    const state = openai.state()
    const depth = screens?.state()
    channel.post({
      ...message,
      variant: variantOf(),
      interaction: { controls: tweaks.capture(), widgetState: isWidgetState(state) ? state : null },
      ...(depth?.active == null ? {} : { screen: depth.active }),
      ...(states?.state() == null ? {} : { state: states.state()!.active }),
    })
  },
})
const pins = createPins(overlay, channel.post, variantOf, {
  screenOf: () => screens?.state()?.active ?? undefined,
  hasScreen: (id) => screens?.has(id) === true,
})
let commentTargets: readonly PinTarget[] = payload.comments

const onVariantChange = (): void => {
  screens?.syncVariant()
  pins.refresh()
  scheduleTweaks()
}

setTweakLanguage(language)

const applyLanguage = (next: Language): void => {
  language = next
  setTweakLanguage(next)
  carousel?.setLanguage(next)
}

const startCarousel = (): void => {
  carousel = setupCarousel(channel.post, language, onVariantChange)
  if (carousel) scheduleTweaks()
}

const watchDepth = (): void => {
  if (depthObserver || typeof MutationObserver === 'undefined' || !document.body) return
  depthObserver = new MutationObserver((records) => {
    for (const record of records) {
      const target = record.target
      if (
        target instanceof Element &&
        target.closest('[data-dsh-design-overlay], [data-dsh-design-carousel], [data-dsh-design-tokens]')
      ) {
        continue
      }
      if (record.type === 'attributes' || record.type === 'childList') {
        scheduleDepth()
        return
      }
    }
  })
  depthObserver.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['data-dp-screen', 'data-dp-screen-label', 'data-dp-states', 'data-dp-tokens'],
  })
}

const announceDepth = (): void => {
  states?.announce()
  if (screens?.state() != null) screens.announce()
  tokens?.announce()
  pins.refresh()
}

const locateComment = (id: string, interaction?: CommentInteraction): void => {
  const target = commentTargets.find((comment) => comment.id === id)
  if (!target) return
  const targetScreen = target.screen
  const targetState = target.state
  const currentScreen = screens?.state()?.active ?? undefined
  const currentState = states?.state()?.active ?? undefined
  const needsRestore =
    !returnToPreview &&
    (interaction !== undefined ||
      target.variant !== undefined ||
      (targetScreen !== undefined && targetScreen !== currentScreen) ||
      (targetState !== undefined && targetState !== currentState))
  if (needsRestore) {
    const variant = variantOf()
    const widget = structuredClone(openai.state())
    const restoreControls = tweaks.checkpoint()
    const restoreScreen = screens?.checkpoint()
    const restoreState = states?.state()?.active
    returnToPreview = () => {
      if (variant !== undefined) carousel?.select(variant)
      restoreScreen?.()
      if (restoreState !== undefined) states?.set(restoreState)
      openai.restore(widget)
      restoreControls()
      pins.refresh()
    }
  }
  if (target.variant !== undefined && !carousel?.select(target.variant)) {
    channel.post({ v: 1, type: 'resolved', results: [{ id, ok: false }] })
    return
  }
  if (targetScreen !== undefined && screens !== null && targetScreen !== screens.state()?.active) {
    // A comment on another screen: switch (and pick its variant) before
    // resolving so the pin/locate highlight lands on the right artboard.
    screens.show(targetScreen, { push: false, source: 'locate' })
  }
  if (targetState !== undefined && states !== null) {
    states.set(targetState)
  }
  if (interaction) {
    // Design listeners handle their widget state. The registered controls then
    // render the captured values for this variant.
    openai.restore(interaction.widgetState)
    tweaks.restore(interaction.controls)
    pins.refresh()
  }
  window.requestAnimationFrame(() => {
    const element = resolveElement(target.selector, target.snapshot)
    if (!element || (element.getClientRects().length === 0)) {
      channel.post({ v: 1, type: 'resolved', results: [{ id, ok: false }] })
      return
    }
    element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' })
    overlay.flash(rectOf(element))
  })
}

const reportRelativeAssets = (): void => {
  const nodes = document.querySelectorAll<HTMLElement>('script[src],link[href],img[src],source[src],video[src],audio[src]')
  const samples = new Set<string>()
  let count = 0
  for (const node of nodes) {
    const url = node.getAttribute('src') ?? node.getAttribute('href')
    if (!url || !isRelativeAssetUrl(url)) continue
    count += 1
    if (samples.size < 8) samples.add(url.slice(0, 300))
  }
  if (count > 0) channel.post({ v: 1, type: 'relative-assets', count, samples: [...samples] })
}

const start = (): void => {
  startCarousel()
  states = setupStates({
    post: channel.post,
    onChange: () => {
      pins.refresh()
    },
  })
  screens = setupScreens({
    post: channel.post,
    mode: () => annotate.mode(),
    variantOf,
    selectVariant: (name) => carousel?.select(name) === true,
    onChange: () => {
      pins.refresh()
    },
  })
  tokens = setupTokens({ post: channel.post, tweaks })
  watchDepth()
  reportRelativeAssets()
  pins.refresh()
  if (initialized) {
    // Controllers are only discoverable once the body is parsed; refresh the
    // capability flags the host saw during the early handshake.
    channel.post({ v: 1, type: 'ready', capabilities: capabilities() })
    announceDepth()
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start, { once: true })
} else {
  start()
}

const reportError = (message: string): void => {
  if (scriptError !== null) return
  scriptError = message.slice(0, 2_000)
  if (initialized) channel.post({ v: 1, type: 'error', message: scriptError })
}

window.addEventListener('error', (event) => {
  if (event.target instanceof HTMLScriptElement && event.target.src) {
    if (!isRelativeAssetUrl(event.target.getAttribute('src') ?? '')) {
      reportError(`Could not load script: ${event.target.src}`)
    }
  } else if (event instanceof ErrorEvent) {
    reportError(event.message || 'Script error')
  }
}, true)
window.addEventListener('dsh-design-tweak-error', (event) => {
  const detail = (event as CustomEvent<unknown>).detail
  reportError(`Tweak onChange failed: ${detail instanceof Error ? detail.message : String(detail)}`)
})
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason
  reportError(reason instanceof Error ? reason.message : String(reason))
})
window.addEventListener('load', () => {
  reportRelativeAssets()
  states?.refresh()
  screens?.refresh()
  tokens?.refresh()
  pins.refresh()
})

channel.connect({
  capabilities,
  init(message) {
    initialized = true
    if (scriptError !== null) channel.post({ v: 1, type: 'error', message: scriptError })
    applyScheme(message.scheme)
    openai.sync(message.scheme)
    applyLanguage(message.language)
    annotate.setMode(message.mode)
    commentTargets = message.comments
    pins.set(message.comments)
    // The design may have registered controls or the carousel before the port
    // existed, so replay the current state once the host is listening.
    channel.post({ v: 1, type: 'tweaks', groups: tweaks.groups() })
    const variant = carousel?.state()
    if (variant) channel.post({ v: 1, type: 'variant', variant })
    announceDepth()
    reportRelativeAssets()
  },
  message(message) {
    switch (message.type) {
      case 'mode':
        annotate.setMode(message.mode)
        break
      case 'theme':
        applyScheme(message.scheme)
        openai.sync(message.scheme)
        break
      case 'comments':
        commentTargets = message.comments
        pins.set(message.comments)
        break
      case 'scroll-to':
        locateComment(message.id, message.interaction)
        break
      case 'return-to-preview':
        returnToPreview?.()
        returnToPreview = undefined
        break
      case 'flash': {
        const element = resolveElement(message.selector)
        if (element) overlay.flash(rectOf(element))
        break
      }
      case 'tweak-set':
        tweaks.handleSet(message.groupId, message.controlId, message.value)
        break
      case 'tweak-reset':
        tweaks.handleReset(message.groupId)
        break
      case 'variant-select':
        carousel?.select(message.variant)
        break
      case 'screen-show':
        screens?.show(message.screen, { push: true, source: 'host' })
        break
      case 'screen-back':
        screens?.back()
        break
      case 'state-set':
        states?.set(message.state)
        break
      case 'token-set':
        tokens?.set(message.id, message.value)
        break
      case 'tokens-apply':
        tokens?.apply(message.tokens)
        break
      case 'token-reset':
        tokens?.reset(message.id)
        break
      case 'tokens-request':
        states?.refresh()
        screens?.refresh()
        states?.announce()
        if (screens?.state() != null) screens.announce()
        tokens?.announce()
        break
      case 'language':
        applyLanguage(message.language)
        break
      default:
        break
    }
  },
})
