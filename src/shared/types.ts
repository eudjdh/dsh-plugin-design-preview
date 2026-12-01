/** Shared view-model types for the design preview. */

export type ColorScheme = 'light' | 'dark'

/** The plugin UI's own language, independent of the DSH locale. */
export type Language = 'zh' | 'en'

export type DeviceId = 'fill' | 'mobile' | 'tablet' | 'desktop'

export interface DevicePreset {
  readonly id: DeviceId
  /** CSS pixels; 0 in both dimensions means "fill the pane". */
  readonly width: number
  readonly height: number
}

export const DEVICE_PRESETS: readonly DevicePreset[] = [
  { id: 'fill', width: 0, height: 0 },
  { id: 'mobile', width: 390, height: 844 },
  { id: 'tablet', width: 768, height: 1024 },
  { id: 'desktop', width: 1280, height: 800 },
]

/** A rectangle in the frame's viewport CSS pixels. */
export interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** The stable, human-readable facts about a selected element. */
export interface ElementSnapshot {
  readonly tag: string
  readonly text: string
  readonly classes: readonly string[]
  /** A curated set of computed styles, for feedback and stale re-anchoring. */
  readonly styles: Readonly<Record<string, string>>
}

export interface DesignComment {
  readonly id: string
  readonly kind: 'element'
  /** CSS selector that uniquely identified the element when picked. */
  readonly selector: string
  readonly snapshot: ElementSnapshot
  readonly note: string
  readonly createdAt: number
}

export interface CommentStore {
  readonly v: 1
  readonly comments: readonly DesignComment[]
}

export type TweakControl =
  | {
      readonly id: string
      readonly kind: 'slider'
      readonly label: string
      readonly value: number
      readonly min: number
      readonly max: number
      readonly step: number
      readonly unit?: string
    }
  | { readonly id: string; readonly kind: 'color'; readonly label: string; readonly value: string }
  | { readonly id: string; readonly kind: 'toggle'; readonly label: string; readonly value: boolean }
  | {
      readonly id: string
      readonly kind: 'select'
      readonly label: string
      readonly value: string
      readonly options: readonly { readonly label: string; readonly value: string }[]
    }

export interface TweakGroup {
  readonly id: string
  readonly label: string
  /** Controls bound inside a hidden carousel variant are not shown. */
  readonly visible: boolean
  readonly controls: readonly TweakControl[]
}

export interface VariantState {
  readonly count: number
  readonly index: number
  readonly name: string
}

export interface FrameCapabilities {
  readonly tweaks: boolean
  readonly carousel: boolean
}

export type AnnotateMode = 'browse' | 'annotate'
