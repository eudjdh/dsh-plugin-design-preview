/**
 * Frame bridge entry.
 *
 * Runs as the first script in the sandboxed document. It installs the theme
 * patch, `Tweak`, `window.openai`, the annotation overlay and the carousel
 * controls before the design's own scripts execute, then connects to the host.
 */
import { isRelativeAssetUrl } from '../csp'
import type { PinTarget } from '../../shared/protocol.ts'
import type { AnnotateMode, ColorScheme, Language } from '../../shared/types.ts'
import { createAnnotation } from './annotate'
import { setupCarousel } from './carousel'
import { createChannel } from './messaging'
import { installOpenAI } from './openai'
import { createOverlay } from './overlay'
import { createPins } from './pins'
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
const scheduleTweaks = (): void => {
  window.clearTimeout(tweakTimer)
  tweakTimer = window.setTimeout(() => {
    channel.post({ v: 1, type: 'tweaks', groups: tweaks.groups() })
  }, 40)
}

const tweaks = installTweak(scheduleTweaks)
const openai = installOpenAI(channel.post, payload.widgetState ?? null)
openai.sync(payload.scheme)

const annotate = createAnnotation({ overlay, post: channel.post })
const pins = createPins(overlay, channel.post)

let carousel: ReturnType<typeof setupCarousel> = null
let commentTargets: readonly PinTarget[] = payload.comments

const onVariantChange = (): void => {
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

const start = (): void => {
  startCarousel()
  reportRelativeAssets()
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start, { once: true })
} else {
  start()
}

const locateComment = (id: string): void => {
  const target = commentTargets.find((comment) => comment.id === id)
  if (!target) return
  const element = resolveElement(target.selector, target.snapshot)
  if (!element) return
  element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' })
  overlay.flash(rectOf(element))
}

const reportRelativeAssets = (): void => {
  const nodes = document.querySelectorAll<HTMLElement>('script[src],link[href],img[src],source[src],video[src],audio[src]')
  const samples: string[] = []
  let count = 0
  for (const node of nodes) {
    const url = node.getAttribute('src') ?? node.getAttribute('href')
    if (!url || !isRelativeAssetUrl(url)) continue
    count += 1
    if (samples.length < 8) samples.push(url)
  }
  if (count > 0) channel.post({ v: 1, type: 'relative-assets', count, samples })
}

let reportedError = false
const reportError = (message: string): void => {
  if (reportedError) return
  reportedError = true
  channel.post({ v: 1, type: 'error', message: message.slice(0, 2_000) })
}

window.addEventListener('error', (event) => reportError(event.message || 'Script error'))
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
  pins.refresh()
})

channel.connect({
  capabilities: () => ({ tweaks: tweaks.groups().length > 0, carousel: carousel !== null }),
  init(message) {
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
        locateComment(message.id)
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
      case 'language':
        applyLanguage(message.language)
        break
      default:
        break
    }
  },
})
