/**
 * Annotation geometry for the review UI.
 *
 * Shapes are stored in the captured preview viewport's CSS pixels (see
 * `ReviewShape` in `shared/review.ts`), independent of how the host scales the
 * frame on screen. These helpers convert pointer positions to that coordinate
 * space, build and bound shapes, and describe them for the list/Markdown
 * evidence.
 */
import type { Translate } from './platform.ts'
import type { Point, ReviewShape } from '../shared/review.ts'
import type { CommentView, Rect } from '../shared/types.ts'

/** Default evidence color; readable on light and dark design backgrounds. */
export const SHAPE_COLOR = '#e05d5d'

/** The host sanitizer keeps at most 40 shapes per comment. */
export const MAX_SHAPES = 40
/** The host sanitizer keeps at most 500 freehand points. */
export const MAX_FREEHAND_POINTS = 500
/** A drag shorter than this is treated as a click, not a shape. */
export const MIN_DRAW_SIZE = 4

export type ShapeTool = 'point' | 'box' | 'arrow' | 'freehand'
export type DrawTool = Exclude<ShapeTool, 'point'>

export interface Viewport {
  readonly width: number
  readonly height: number
}

export interface ScreenRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** The viewport a comment's shapes were drawn in. */
export function viewportOf(view: CommentView | null | undefined): Viewport {
  return {
    width: Math.max(1, Math.round(view?.width ?? 1)),
    height: Math.max(1, Math.round(view?.height ?? 1)),
  }
}

/** Stable identity for one captured preview view (device, size, zoom, theme, variant). */
export function viewKey(view: CommentView | null | undefined): string {
  if (!view) return ''
  return [
    view.device,
    view.width,
    view.height,
    view.scale,
    view.fit,
    view.scheme,
    view.variant ?? '',
    view.screen ?? '',
    view.state ?? '',
  ].join('|')
}

/** Whether two captured views can share overlay coordinates. */
export function sameView(
  left: CommentView | null | undefined,
  right: CommentView | null | undefined,
): boolean {
  return viewKey(left) === viewKey(right)
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Clamp a point to the viewport rectangle, rounded to whole CSS pixels. */
export function clampPoint(point: Point, viewport: Viewport): Point {
  return {
    x: Math.round(clamp(point.x, 0, viewport.width)),
    y: Math.round(clamp(point.y, 0, viewport.height)),
  }
}

/**
 * Map a pointer position on the rendered overlay to the preview viewport's CSS
 * pixels. The overlay may be scaled by the device zoom or fit-to-width, so the
 * mapping divides by the rendered rectangle and multiplies by the viewport.
 */
export function pointFromClient(
  clientX: number,
  clientY: number,
  rect: ScreenRect,
  viewport: Viewport,
): Point {
  const width = rect.width > 0 ? rect.width : viewport.width
  const height = rect.height > 0 ? rect.height : viewport.height
  return clampPoint(
    {
      x: ((clientX - rect.left) / width) * viewport.width,
      y: ((clientY - rect.top) / height) * viewport.height,
    },
    viewport,
  )
}

function normalizeRect(start: Point, end: Point): Rect {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    w: Math.abs(end.x - start.x),
    h: Math.abs(end.y - start.y),
  }
}

export function makeBox(start: Point, end: Point): Extract<ReviewShape, { kind: 'box' }> {
  return { kind: 'box', rect: normalizeRect(start, end), color: SHAPE_COLOR }
}

export function makeArrow(start: Point, end: Point): Extract<ReviewShape, { kind: 'arrow' }> {
  return { kind: 'arrow', from: start, to: end, color: SHAPE_COLOR }
}

export function makeFreehand(points: readonly Point[]): Extract<ReviewShape, { kind: 'freehand' }> {
  return {
    kind: 'freehand',
    points: points.slice(0, MAX_FREEHAND_POINTS).map((point) => ({ x: Math.round(point.x), y: Math.round(point.y) })),
    color: SHAPE_COLOR,
  }
}

/** Bounding box of one shape in viewport CSS pixels. */
export function shapeBounds(shape: ReviewShape): Rect {
  switch (shape.kind) {
    case 'box':
      return {
        x: Math.min(shape.rect.x, shape.rect.x + shape.rect.w),
        y: Math.min(shape.rect.y, shape.rect.y + shape.rect.h),
        w: Math.abs(shape.rect.w),
        h: Math.abs(shape.rect.h),
      }
    case 'arrow':
      return normalizeRect(shape.from, shape.to)
    case 'freehand': {
      const xs = shape.points.map((point) => point.x)
      const ys = shape.points.map((point) => point.y)
      if (xs.length === 0) return { x: 0, y: 0, w: 0, h: 0 }
      const minX = Math.min(...xs)
      const minY = Math.min(...ys)
      return { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY }
    }
  }
}

/** Keep a shape inside the viewport so evidence never points off-canvas. */
export function clampShape(shape: ReviewShape, viewport: Viewport): ReviewShape {
  switch (shape.kind) {
    case 'box': {
      const start = clampPoint({ x: shape.rect.x, y: shape.rect.y }, viewport)
      const end = clampPoint({ x: shape.rect.x + shape.rect.w, y: shape.rect.y + shape.rect.h }, viewport)
      return { ...shape, rect: normalizeRect(start, end) }
    }
    case 'arrow':
      return { ...shape, from: clampPoint(shape.from, viewport), to: clampPoint(shape.to, viewport) }
    case 'freehand':
      return { ...shape, points: shape.points.slice(0, MAX_FREEHAND_POINTS).map((point) => clampPoint(point, viewport)) }
  }
}

/** A shape is only recorded once the drag is visible. */
export function isDrawableShape(shape: ReviewShape): boolean {
  switch (shape.kind) {
    case 'box':
      return shape.rect.w >= MIN_DRAW_SIZE && shape.rect.h >= MIN_DRAW_SIZE
    case 'arrow':
      return Math.hypot(shape.to.x - shape.from.x, shape.to.y - shape.from.y) >= MIN_DRAW_SIZE
    case 'freehand':
      if (shape.points.length < 2) return false
      let length = 0
      for (let index = 1; index < shape.points.length; index += 1) {
        const previous = shape.points[index - 1]!
        const current = shape.points[index]!
        length += Math.hypot(current.x - previous.x, current.y - previous.y)
      }
      return length >= MIN_DRAW_SIZE
  }
}

/** Append a shape, keeping the host's 40-shape bound. */
export function appendShape(
  shapes: readonly ReviewShape[] | undefined,
  shape: ReviewShape,
  max = MAX_SHAPES,
): ReviewShape[] {
  return [...(shapes ?? []), shape].slice(-max)
}

/** The color a shape is drawn with; older shapes may omit it. */
export function shapeColor(shape: ReviewShape): string {
  return shape.color ?? SHAPE_COLOR
}

export function shapeKindKey(kind: ReviewShape['kind']): string {
  switch (kind) {
    case 'box':
      return 'shape.box'
    case 'arrow':
      return 'shape.arrow'
    case 'freehand':
      return 'shape.freehand'
  }
}

/** One-line description of a shape's geometry, for evidence/Markdown. */
export function describeShapeGeometry(shape: ReviewShape): string {
  switch (shape.kind) {
    case 'box':
      return `box (${shape.rect.x},${shape.rect.y},${shape.rect.w},${shape.rect.h})`
    case 'arrow':
      return `arrow (${shape.from.x},${shape.from.y})->(${shape.to.x},${shape.to.y})`
    case 'freehand':
      return `freehand (${shape.points.length} points)`
  }
}

/** Localized summary used by the comment list and Markdown export. */
export function describeShapes(t: Translate, shapes: readonly ReviewShape[] | undefined): string {
  if (!shapes || shapes.length === 0) return ''
  const counts = new Map<ReviewShape['kind'], number>()
  for (const shape of shapes) counts.set(shape.kind, (counts.get(shape.kind) ?? 0) + 1)
  return [...counts.entries()]
    .map(([kind, count]) => `${t(shapeKindKey(kind))} ×${count}`)
    .join(' · ')
}

/** The most recent shape in a list, used for overlay previews. */
export function lastShape(shapes: readonly ReviewShape[] | undefined): ReviewShape | undefined {
  return shapes && shapes.length > 0 ? shapes[shapes.length - 1] : undefined
}
