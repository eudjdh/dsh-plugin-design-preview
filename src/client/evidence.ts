/**
 * Annotated evidence images, generated entirely in the browser.
 *
 * The preview runs in a sandboxed, opaque-origin frame, so its rendered pixels
 * cannot be read back into a canvas. What the browser *can* preserve exactly is
 * the annotation geometry in the captured viewport's CSS pixels: the element
 * box and every drawn shape. These helpers render that evidence as an SVG (and
 * optionally a PNG via canvas) so a comment can show, download or copy a
 * self-contained annotated image. Real rendered screenshots come from the
 * agent's visual QA tool; a host attachment id arrives on `ReviewComment.image`
 * when one exists.
 */
import type { ColorScheme, Rect } from '../shared/types.ts'
import type { ReviewShape } from '../shared/review.ts'
import { SHAPE_COLOR, shapeColor } from './annotation.ts'

export interface EvidenceInput {
  /** Captured viewport width in CSS pixels. */
  readonly width: number
  /** Captured viewport height in CSS pixels. */
  readonly height: number
  readonly shapes: readonly ReviewShape[]
  /** Bounding box of the pointed element, when it was captured. */
  readonly anchorRect?: Rect
  readonly scheme?: ColorScheme
  /** Header title (usually the design title). */
  readonly title?: string
  /** Header subtitle (usually viewport/theme). */
  readonly subtitle?: string
  /** Optional label for the element outline. */
  readonly elementLabel?: string
  /** Footer note; defaults to the plugin credit. */
  readonly footer?: string
}

const LIGHT = {
  background: '#f6f7fb',
  grid: 'rgba(27, 29, 34, 0.06)',
  border: 'rgba(27, 29, 34, 0.18)',
  text: '#1b1d22',
  textMuted: '#5b616e',
  band: 'rgba(255, 255, 255, 0.86)',
  element: '#5b8def',
  elementFill: 'rgba(91, 141, 239, 0.14)',
} as const

const DARK = {
  background: '#15171c',
  grid: 'rgba(255, 255, 255, 0.06)',
  border: 'rgba(255, 255, 255, 0.2)',
  text: '#f4f5f7',
  textMuted: '#b6bcc8',
  band: 'rgba(21, 23, 28, 0.86)',
  element: '#7da2ff',
  elementFill: 'rgba(125, 162, 255, 0.16)',
} as const

const HEADER_H = 44
const FOOTER_H = 28
const GRID_STEP = 40

/** Escape text for XML/SVG insertion. */
export function xmlEscape(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, Math.max(0, max - 1))}…` : value
}

function number(value: number): string {
  return Number.isFinite(value) ? String(Math.round(value * 10) / 10) : '0'
}

function arrowHead(shape: Extract<ReviewShape, { kind: 'arrow' }>, color: string): string {
  const angle = Math.atan2(shape.to.y - shape.from.y, shape.to.x - shape.from.x)
  const size = Math.max(8, Math.min(16, Math.hypot(shape.to.x - shape.from.x, shape.to.y - shape.from.y) * 0.35))
  const left = { x: shape.to.x + Math.cos(angle + Math.PI * 0.82) * size, y: shape.to.y + Math.sin(angle + Math.PI * 0.82) * size }
  const right = { x: shape.to.x + Math.cos(angle - Math.PI * 0.82) * size, y: shape.to.y + Math.sin(angle - Math.PI * 0.82) * size }
  return `<polygon points="${number(shape.to.x)},${number(shape.to.y)} ${number(left.x)},${number(left.y)} ${number(right.x)},${number(right.y)}" fill="${xmlEscape(color)}"/>`
}

/**
 * Render one annotated evidence image as an SVG string. Coordinates are the
 * captured viewport's CSS pixels, so the image has the same aspect ratio as the
 * review view.
 */
export function buildAnnotatedSvg(input: EvidenceInput): string {
  const width = Math.max(1, Math.round(input.width))
  const height = Math.max(1, Math.round(input.height))
  const palette = input.scheme === 'dark' ? DARK : LIGHT
  const title = input.title?.trim() ?? ''
  const subtitle = input.subtitle?.trim() ?? ''
  const footer = input.footer?.trim() ?? `DSH Design Preview · ${width}×${height}`
  const parts: string[] = []

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${xmlEscape(title || 'Annotated evidence')}">`,
  )
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${palette.background}"/>`)

  // Subtle viewport grid; skipped for very small captures to avoid noise.
  if (width >= 160 && height >= 120) {
    for (let x = GRID_STEP; x < width; x += GRID_STEP) {
      parts.push(`<line x1="${x}" y1="${HEADER_H}" x2="${x}" y2="${height - FOOTER_H}" stroke="${palette.grid}" stroke-width="1"/>`)
    }
    for (let y = HEADER_H + GRID_STEP; y < height - FOOTER_H; y += GRID_STEP) {
      parts.push(`<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="${palette.grid}" stroke-width="1"/>`)
    }
  }

  // Element anchor box (the picked element's bounding rectangle).
  if (input.anchorRect) {
    const rect = input.anchorRect
    parts.push(
      `<rect x="${number(rect.x)}" y="${number(rect.y)}" width="${number(rect.w)}" height="${number(rect.h)}" rx="3" fill="${palette.elementFill}" stroke="${palette.element}" stroke-width="2" stroke-dasharray="6 4"/>`,
    )
    if (input.elementLabel) {
      const label = truncate(input.elementLabel, 72)
      const top = rect.y > 28 ? rect.y - 8 : rect.y + rect.h + 18
      const left = Math.max(8, Math.min(width - 12, rect.x))
      parts.push(
        `<text x="${number(left)}" y="${number(top)}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" fill="${palette.element}" text-anchor="start">${xmlEscape(label)}</text>`,
      )
    }
  }

  // Drawn shapes.
  for (const shape of input.shapes) {
    const color = shapeColor(shape) || SHAPE_COLOR
    switch (shape.kind) {
      case 'box':
        parts.push(
          `<rect x="${number(shape.rect.x)}" y="${number(shape.rect.y)}" width="${number(shape.rect.w)}" height="${number(shape.rect.h)}" rx="3" fill="${xmlEscape(color)}" fill-opacity="0.12" stroke="${xmlEscape(color)}" stroke-width="2.5"/>`,
        )
        break
      case 'arrow':
        parts.push(
          `<line x1="${number(shape.from.x)}" y1="${number(shape.from.y)}" x2="${number(shape.to.x)}" y2="${number(shape.to.y)}" stroke="${xmlEscape(color)}" stroke-width="2.5" stroke-linecap="round"/>`,
        )
        parts.push(arrowHead(shape, color))
        break
      case 'freehand': {
        const points = shape.points.map((point) => `${number(point.x)},${number(point.y)}`).join(' ')
        if (points.length > 0) {
          parts.push(
            `<polyline points="${points}" fill="none" stroke="${xmlEscape(color)}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
          )
        }
        break
      }
    }
  }

  // Header band and text.
  parts.push(
    `<rect x="0" y="0" width="${width}" height="${HEADER_H}" fill="${palette.band}"/>`,
    `<line x1="0" y1="${HEADER_H}" x2="${width}" y2="${HEADER_H}" stroke="${palette.border}" stroke-width="1"/>`,
  )
  if (title) {
    parts.push(
      `<text x="14" y="27" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="14" font-weight="600" fill="${palette.text}">${xmlEscape(truncate(title, Math.max(12, Math.floor(width / 9))))}</text>`,
    )
  }
  if (subtitle) {
    parts.push(
      `<text x="${width - 14}" y="27" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" fill="${palette.textMuted}" text-anchor="end">${xmlEscape(truncate(subtitle, 48))}</text>`,
    )
  }

  // Footer band; drawn after shapes so it always stays legible.
  parts.push(
    `<rect x="0" y="${height - FOOTER_H}" width="${width}" height="${FOOTER_H}" fill="${palette.band}"/>`,
    `<line x1="0" y1="${height - FOOTER_H}" x2="${width}" y2="${height - FOOTER_H}" stroke="${palette.border}" stroke-width="1"/>`,
    `<text x="${width / 2}" y="${height - 10}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="10" fill="${palette.textMuted}" text-anchor="middle">${xmlEscape(truncate(footer, 96))}</text>`,
  )

  parts.push(`</svg>`)
  return parts.join('')
}

/** Data URL for inline SVG images and downloads. */
export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** Trigger a browser download for a data URL; returns false when unavailable. */
export function downloadDataUrl(filename: string, href: string): boolean {
  if (typeof document === 'undefined' || !document.body) return false
  try {
    const link = document.createElement('a')
    link.href = href
    link.download = filename
    link.rel = 'noopener'
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    link.remove()
    return true
  } catch {
    return false
  }
}

/** Download the SVG evidence directly. */
export function downloadSvgEvidence(filename: string, svg: string): boolean {
  return downloadDataUrl(filename, svgDataUrl(svg))
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Image is unavailable'))
      return
    }
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not rasterize the evidence SVG'))
    image.src = src
  })
}

/**
 * Rasterize the evidence SVG to a PNG data URL through a canvas. Returns null
 * when the environment cannot rasterize (e.g. a headless test DOM without
 * canvas support); callers keep the SVG download available.
 */
export async function renderAnnotatedPng(svg: string, width: number, height: number): Promise<string | null> {
  if (typeof document === 'undefined' || typeof HTMLCanvasElement === 'undefined') return null
  try {
    const image = await loadImage(svgDataUrl(svg))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width))
    canvas.height = Math.max(1, Math.round(height))
    const context = canvas.getContext('2d')
    if (!context) return null
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

/** Rasterize and download the evidence as a PNG; returns false when unsupported. */
export async function downloadPngEvidence(
  filename: string,
  svg: string,
  width: number,
  height: number,
): Promise<boolean> {
  const png = await renderAnnotatedPng(svg, width, height)
  if (!png) return false
  return downloadDataUrl(filename, png)
}

/** Copy the rasterized evidence image to the clipboard when the browser allows it. */
export async function copyEvidenceImage(svg: string, width: number, height: number): Promise<boolean> {
  if (typeof navigator === 'undefined' || typeof navigator.clipboard === 'undefined') return false
  if (typeof ClipboardItem === 'undefined' || typeof navigator.clipboard.write !== 'function') return false
  const png = await renderAnnotatedPng(svg, width, height)
  if (!png) return false
  try {
    const response = await fetch(png)
    const blob = await response.blob()
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    return true
  } catch {
    return false
  }
}

/** A safe file stem from a design title or path. */
export function evidenceFileStem(title: string): string {
  const stem = title
    .replace(/\.design\.html?$/i, '')
    .replace(/[/\\?#%:]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/[^\w.-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return stem.length > 0 ? stem : 'design-evidence'
}
