/** Copy the bridge draws itself (carousel chrome, Tweak fallback group names). */
import type { Language } from '../../shared/types.ts'

export interface BridgeLabels {
  readonly previous: string
  readonly next: string
  readonly variants: string
  readonly designVariants: string
  readonly design: string
}

const LABELS: Record<Language, BridgeLabels> = {
  zh: {
    previous: '上一个变体',
    next: '下一个变体',
    variants: '变体',
    designVariants: '设计变体',
    design: '设计',
  },
  en: {
    previous: 'Previous variant',
    next: 'Next variant',
    variants: 'Variant',
    designVariants: 'Design variants',
    design: 'Design',
  },
}

/** Labels for one language. */
export function bridgeLabels(language: Language): BridgeLabels {
  return LABELS[language]
}
